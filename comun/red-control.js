import { asegurar, PEER_URLS, guardado } from './cargar.js?v=2';

const NOMBRES = ['Rayo', 'Nova', 'Pixel', 'Cometa', 'Turbo', 'Luna', 'Zafiro', 'Ninja', 'Eco', 'Chispa'];

export const limpiarCodigo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

export class Control {
  constructor({ prefijo }) {
    this.prefijo = prefijo;
    this.sala = limpiarCodigo(new URLSearchParams(location.search).get('sala'));
    this.token = guardado.leer('juegos-token');
    if (!this.token) {
      this.token = Math.random().toString(36).slice(2) + Date.now().toString(36);
      guardado.escribir('juegos-token', this.token);
    }
    this.nombre = guardado.leer('juegos-nombre') || '';
    this.peer = null;
    this.conn = null;
    this.unido = false;
    this.conectado = false;
    this.conectando = false;
    this.bienvenido = false;
    this.ultimoEnvio = 0;
    this.eventos = {};
    this.temporizador = null;
    this.reintento = null;

    setInterval(() => {
      if (this.conectado && performance.now() - this.ultimoEnvio > 1500) this.enviar({ t: 'ping' });
    }, 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.unido && !this.conectado) this.conectar();
    });
  }

  on(ev, fn) {
    (this.eventos[ev] ||= []).push(fn);
    return this;
  }

  emitir(ev, ...args) {
    for (const fn of this.eventos[ev] || []) fn(...args);
  }

  preparar() {
    return asegurar('Peer', PEER_URLS);
  }

  guardarNombre(nombre) {
    this.nombre = String(nombre || '').trim().slice(0, 14);
    guardado.escribir('juegos-nombre', this.nombre);
  }

  unirse(sala, nombre) {
    this.sala = limpiarCodigo(sala);
    if (nombre) this.guardarNombre(nombre);
    if (!this.nombre) this.guardarNombre(NOMBRES[(Math.random() * NOMBRES.length) | 0] + ((Math.random() * 90 + 10) | 0));
    this.unido = true;
    this.conectar();
  }

  renombrar(nombre) {
    this.guardarNombre(nombre);
    this.enviar({ t: 'nombre', nombre: this.nombre });
  }

  conectar() {
    clearTimeout(this.reintento);
    if (this.conectando || this.conectado) return;
    this.conectando = true;
    if (!this.bienvenido) this.emitir('cargando', `Entrando a la sala ${this.sala}…`);
    if (!this.peer || this.peer.destroyed) {
      this.peer = new Peer({ debug: 1 });
      this.peer.on('open', () => this.abrirConexion());
      this.peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') this.fallo(`No encontré la sala ${this.sala}. Revisa el código o que el juego siga abierto.`);
        else if (err.type === 'browser-incompatible') this.fallo('Tu navegador no soporta este control.');
        else this.fallo('Problema de red (' + err.type + ')');
      });
      this.peer.on('disconnected', () => {
        setTimeout(() => {
          if (this.peer && !this.peer.destroyed && this.peer.disconnected) this.peer.reconnect();
        }, 1000);
      });
    } else if (this.peer.open) {
      this.abrirConexion();
    } else if (this.peer.disconnected) {
      this.peer.reconnect();
    }
  }

  abrirConexion() {
    if (!this.unido || this.conectado || (this.conn && this.conn.open)) return;
    const c = this.peer.connect(this.prefijo + this.sala.toLowerCase(), { serialization: 'json', reliable: true });
    this.conn = c;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      if (this.conn === c && !c.open) {
        try {
          c.close();
        } catch {}
        this.fallo('La sala no responde. ¿Sigue abierta la pantalla del juego?');
      }
    }, 12000);
    c.on('open', () => {
      clearTimeout(this.temporizador);
      c.send({ t: 'hola', nombre: this.nombre, token: this.token });
    });
    c.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'lleno') {
        this.unido = false;
        this.fallo('La sala está llena.');
        return;
      }
      if (msg.t === 'bienvenida') {
        this.conectado = true;
        this.conectando = false;
        this.bienvenido = true;
        if (msg.nombre) this.guardarNombre(msg.nombre);
        this.emitir('conectado', msg);
      }
      this.emitir('mensaje', msg);
    });
    c.on('close', () => this.perdida(c));
    c.on('error', () => this.perdida(c));
  }

  fallo(texto) {
    this.conectando = false;
    this.conectado = false;
    clearTimeout(this.temporizador);
    if (!this.bienvenido) {
      this.unido = false;
      this.emitir('error', texto);
      return;
    }
    this.emitir('reconectando', texto);
    clearTimeout(this.reintento);
    if (this.unido) this.reintento = setTimeout(() => this.conectar(), 3000);
  }

  perdida(c) {
    if (c !== this.conn) return;
    this.conn = null;
    const estaba = this.conectado;
    this.conectado = false;
    this.conectando = false;
    if (!this.unido) return;
    if (estaba) this.emitir('reconectando', 'Reconectando…');
    clearTimeout(this.reintento);
    this.reintento = setTimeout(() => this.conectar(), 1500);
  }

  enviar(msg) {
    if (!this.conn || !this.conn.open) return;
    try {
      this.conn.send(msg);
      this.ultimoEnvio = performance.now();
    } catch {}
  }
}

export function vibrar(patron) {
  const ua = navigator.userActivation;
  if (ua && !ua.hasBeenActive) return;
  try {
    navigator.vibrate && navigator.vibrate(patron);
  } catch {}
}

export async function mantenerPantalla() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') await navigator.wakeLock.request('screen');
  } catch {}
}
