import { asegurar, PEER_URLS, QR_URLS } from './cargar.js?v=1';

const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TIEMPO_SIN_SENAL = 8000;

export const crearCodigo = () => Array.from({ length: 4 }, () => CHARS[(Math.random() * CHARS.length) | 0]).join('');
export const limpiarNombre = (n) => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);

export class Sala {
  constructor({ prefijo, control = 'control.html', max = 8, bienvenida = () => ({}) }) {
    this.prefijo = prefijo;
    this.control = control;
    this.max = max;
    this.bienvenida = bienvenida;
    this.jugadores = new Map();
    this.codigo = '';
    this.url = '';
    this.peer = null;
    this.eventos = {};
    this.reintento = null;
    setInterval(() => this.revisar(), 1000);
  }

  on(ev, fn) {
    (this.eventos[ev] ||= []).push(fn);
    return this;
  }

  emitir(ev, ...args) {
    for (const fn of this.eventos[ev] || []) fn(...args);
  }

  estado(texto, tipo = '') {
    this.emitir('estado', texto, tipo);
  }

  async iniciar() {
    this.estado('Cargando conexión…', 'warn');
    const [hayPeer] = await Promise.all([asegurar('Peer', PEER_URLS), asegurar('QRCode', QR_URLS)]);
    if (!hayPeer) {
      this.estado('No se pudo cargar la conexión. Revisa el internet o desactiva bloqueadores y recarga.', 'err');
      return;
    }
    let code = '';
    try {
      code = sessionStorage.getItem(this.prefijo + 'sala') || '';
    } catch {}
    this.abrir(/^[A-Z2-9]{4}$/.test(code) ? code : crearCodigo());
  }

  abrir(code) {
    this.codigo = code;
    try {
      sessionStorage.setItem(this.prefijo + 'sala', code);
    } catch {}
    const url = new URL(this.control, location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('sala', code);
    this.url = url.href;
    this.emitir('codigo', code, this.url);
    this.estado('Conectando con el servidor de salas…', 'warn');

    let abierto = false;
    const actual = new Peer(this.prefijo + code.toLowerCase(), { debug: 1 });
    this.peer = actual;
    const espera = setTimeout(() => {
      if (!abierto && this.peer === actual) {
        this.estado('El servidor de salas no responde. Reintentando…', 'err');
        this.reintentar(code, 0);
      }
    }, 12000);

    actual.on('open', () => {
      abierto = true;
      clearTimeout(espera);
      const h = location.hostname;
      if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]') {
        this.estado('Sala lista ✓ · En localhost el celular no puede abrir el QR: publica el juego para usar celulares.', 'warn');
      } else if (!window.isSecureContext) {
        this.estado('Sala lista ✓ · Sin https el sensor del celular no funciona.', 'warn');
      } else {
        this.estado('Sala lista ✓', 'ok');
      }
    });
    actual.on('connection', (c) => this.conectar(c));
    actual.on('disconnected', () => {
      if (this.peer !== actual || !abierto) return;
      this.estado('Reconectando con el servidor…', 'warn');
      setTimeout(() => {
        if (this.peer === actual && !actual.destroyed && actual.disconnected) actual.reconnect();
      }, 1500);
    });
    actual.on('error', (err) => {
      if (this.peer !== actual || err.type === 'peer-unavailable') return;
      clearTimeout(espera);
      if (err.type === 'unavailable-id') {
        this.reintentar(crearCodigo(), 0);
        return;
      }
      this.estado('Problema de red (' + err.type + '). Reintentando…', 'err');
      if (!abierto || actual.destroyed) this.reintentar(code, 3000);
      else
        setTimeout(() => {
          if (this.peer === actual && !actual.destroyed && actual.disconnected) actual.reconnect();
        }, 3000);
    });
  }

  reintentar(code, ms) {
    clearTimeout(this.reintento);
    this.reintento = setTimeout(() => {
      try {
        this.peer && this.peer.destroy();
      } catch {}
      this.abrir(code);
    }, ms);
  }

  dibujarQr(el, oscuro = '#000000') {
    if (typeof QRCode === 'undefined' || !this.url) return;
    el.innerHTML = '';
    new QRCode(el, {
      text: this.url,
      width: 220,
      height: 220,
      colorDark: oscuro,
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M,
    });
  }

  conectar(conn) {
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hola') return this.hola(conn, msg);
      const j = conn.jugador;
      if (!j || j.conn !== conn) return;
      j.visto = performance.now();
      if (msg.t === 'ping') return;
      if (msg.t === 'nombre') {
        const nombre = limpiarNombre(msg.nombre);
        if (!nombre) return;
        j.nombre = nombre;
        this.enviar(j, { t: 'bienvenida', nombre: j.nombre, ...this.bienvenida(j) });
        this.emitir('nombre', j);
        return;
      }
      this.emitir('mensaje', j, msg);
    });
    const cerrada = () => {
      const j = conn.jugador;
      if (j && j.conn === conn) this.desconectar(j);
    };
    conn.on('close', cerrada);
    conn.on('error', cerrada);
  }

  hola(conn, msg) {
    const token = String(msg.token || conn.peer).slice(0, 48);
    const nombre = limpiarNombre(msg.nombre) || 'Jugador';
    let j = this.jugadores.get(token);
    if (j) {
      if (j.conn && j.conn !== conn) {
        const vieja = j.conn;
        j.conn = null;
        try {
          vieja.close();
        } catch {}
      }
      j.conn = conn;
      j.nombre = nombre;
    } else {
      if (this.conectados().length >= this.max) {
        try {
          conn.send({ t: 'lleno' });
        } catch {}
        setTimeout(() => conn.close(), 500);
        return;
      }
      j = { token, nombre, conn, conectado: false, visto: 0, datos: {} };
      this.jugadores.set(token, j);
      this.emitir('nuevo', j);
    }
    j.conectado = true;
    j.visto = performance.now();
    conn.jugador = j;
    this.enviar(j, { t: 'bienvenida', nombre: j.nombre, ...this.bienvenida(j) });
    this.emitir('entra', j);
  }

  enviar(j, msg) {
    if (!j || !j.conn || !j.conectado) return;
    try {
      j.conn.send(msg);
    } catch {}
  }

  difundir(msg) {
    for (const j of this.jugadores.values()) this.enviar(j, typeof msg === 'function' ? msg(j) : msg);
  }

  conectados() {
    return [...this.jugadores.values()].filter((j) => j.conectado);
  }

  desconectar(j) {
    if (!j.conectado) return;
    j.conectado = false;
    this.emitir('sale', j);
  }

  olvidarDesconectados() {
    for (const [token, j] of this.jugadores) {
      if (!j.conectado) {
        this.jugadores.delete(token);
        this.emitir('olvidado', j);
      }
    }
  }

  revisar() {
    const ahora = performance.now();
    for (const j of this.jugadores.values()) {
      if (!j.conectado || ahora - j.visto < TIEMPO_SIN_SENAL) continue;
      const c = j.conn;
      this.desconectar(j);
      try {
        c && c.close();
      } catch {}
    }
  }
}
