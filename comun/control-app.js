import { Control, vibrar, mantenerPantalla, limpiarCodigo } from './red-control.js?v=1';
import { Apuntador, Movimiento, necesitaPermiso, pedirPermisos } from './sensor.js?v=1';
import { guardado } from './cargar.js?v=1';

const $ = (id) => document.getElementById(id);

const AVISOS = {
  menu: 'Esperando a que elijan el juego…',
  esperando: '¡Listo! La partida empieza enseguida',
  cuenta: '¡Prepárate!',
  jugando: '¡A jugar!',
};

export class AppControl {
  constructor({ prefijo, avisos = {}, rangoX = 30, rangoY = 22 }) {
    this.control = new Control({ prefijo });
    this.apuntador = new Apuntador({ rangoX, rangoY });
    this.movimiento = new Movimiento();
    this.avisos = { ...AVISOS, ...avisos };
    this.pidePermiso = necesitaPermiso();
    this.estado = 'menu';
    this.vibra = guardado.leer('juegos-vibra') !== 'no';
    this.eventos = {};
    this.unidoEn = 0;
    this.toastTimer = null;
    this.enviado = { t: 0 };

    const c = this.control;
    c.on('cargando', (texto) => {
      $('msgCarga').textContent = texto;
      this.pantalla('carga');
    });
    c.on('error', (texto) => this.formulario(texto));
    c.on('reconectando', (texto) => this.aviso(texto + ' 📡'));
    c.on('conectado', (msg) => {
      if (msg.color) document.documentElement.style.setProperty('--color', msg.color);
      $('nombreTxt').textContent = c.nombre;
      if (msg.estado) this.estado = msg.estado;
      this.avisoEstado();
      this.pantalla('control');
      this.emitir('conectado', msg);
    });
    c.on('mensaje', (msg) => {
      if (msg.t === 'estado') {
        this.estado = msg.estado;
        this.avisoEstado(msg.puesto);
        if (msg.estado === 'jugando') this.puntos(0);
        if (msg.estado === 'cuenta') this.vib(30);
      }
      if (typeof msg.puntos === 'number') this.puntos(msg.puntos);
      this.emitir('mensaje', msg);
    });

    $('unirseBtn').addEventListener('click', () => {
      const sala = limpiarCodigo($('codigoInput').value);
      if (sala.length !== 4) {
        $('msgUnirse').textContent = 'El código tiene 4 letras o números.';
        return;
      }
      this.empezar(sala, $('nombreInput').value);
    });
    $('nombreBtn').addEventListener('click', () => {
      const n = prompt('¿Cómo te llamas?', c.nombre);
      if (!n || !n.trim()) return;
      c.renombrar(n);
      $('nombreTxt').textContent = c.nombre;
    });
    $('permisoBtn').addEventListener('click', async () => {
      if (await pedirPermisos()) {
        this.escucharSensores();
        $('permisoBtn').hidden = true;
      } else {
        this.toast('Sin permiso para el sensor');
      }
      this.emitir('permiso');
    });
    const vibraBtn = $('vibraBtn');
    if (vibraBtn) {
      const texto = () => (vibraBtn.textContent = this.vibra ? '📳 Vibrar: sí' : '📳 Vibrar: no');
      texto();
      vibraBtn.addEventListener('click', () => {
        this.vibra = !this.vibra;
        guardado.escribir('juegos-vibra', this.vibra ? 'si' : 'no');
        texto();
        this.vib(20);
      });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') mantenerPantalla();
    });
  }

  on(ev, fn) {
    (this.eventos[ev] ||= []).push(fn);
    return this;
  }

  emitir(ev, ...args) {
    for (const fn of this.eventos[ev] || []) fn(...args);
  }

  pantalla(nombre) {
    $('pCarga').hidden = nombre !== 'carga';
    $('pUnirse').hidden = nombre !== 'unirse';
    $('pControl').hidden = nombre !== 'control';
  }

  formulario(msg) {
    $('nombreInput').value = this.control.nombre;
    $('codigoInput').value = this.control.sala;
    $('msgUnirse').textContent = msg || '';
    this.pantalla('unirse');
  }

  aviso(texto, vivo = false) {
    $('aviso').textContent = texto;
    $('aviso').classList.toggle('vivo', vivo);
  }

  avisoEstado(puesto) {
    if (this.estado === 'resultados') this.aviso(puesto ? `¡Terminó! Quedaste en el puesto #${puesto}` : '¡Terminó la partida!', true);
    else this.aviso(this.avisos[this.estado] || '', this.estado === 'jugando');
  }

  puntos(n) {
    const el = $('puntos');
    if (el) el.textContent = n;
  }

  toast(texto) {
    const el = $('toast');
    el.textContent = texto;
    el.classList.add('ver');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('ver'), 1300);
  }

  vib(p) {
    if (this.vibra) vibrar(p);
  }

  efecto(el, clase) {
    el.classList.remove(clase);
    void el.offsetWidth;
    el.classList.add(clase);
  }

  enviar(msg) {
    this.control.enviar(msg);
  }

  enviarPosicion(v, extra = {}) {
    const ahora = performance.now();
    if (!this.control.conectado || ahora - this.enviado.t < 15) return;
    const cambio = Math.abs(v.x - (this.enviado.x ?? 9)) + Math.abs(v.y - (this.enviado.y ?? 9));
    if (cambio < 0.004 && ahora - this.enviado.t < 250) return;
    const x = Math.round(v.x * 1000) / 1000;
    const y = Math.round(v.y * 1000) / 1000;
    this.control.enviar({ t: 'p', x, y, ...extra });
    this.enviado = { x, y, t: ahora };
  }

  escucharSensores() {
    this.apuntador.escuchar();
    this.movimiento.escuchar();
  }

  hayySensor() {
    return this.apuntador.hay || this.movimiento.hay;
  }

  sinSensor() {
    return this.control.unido && !this.hayySensor() && performance.now() - this.unidoEn > 2500 && !(this.pidePermiso && !$('permisoBtn').hidden);
  }

  empezar(sala, nombre) {
    this.escucharSensores();
    $('permisoBtn').hidden = !this.pidePermiso || this.hayySensor();
    mantenerPantalla();
    this.unidoEn = performance.now();
    this.control.unirse(sala, nombre);
  }

  async arrancar() {
    const ok = await this.control.preparar();
    if (!ok) {
      this.formulario('No se pudo cargar el control. ¿Tienes internet?');
      return;
    }
    if (this.control.sala.length === 4) this.empezar(this.control.sala);
    else this.formulario('');
    const bucle = () => {
      if ((this.hayySensor() || this.modoDedo) && !$('permisoBtn').hidden) $('permisoBtn').hidden = true;
      this.emitir('cuadro');
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
  }
}
