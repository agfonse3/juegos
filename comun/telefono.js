import { Control, vibrar, mantenerPantalla, limpiarCodigo } from './red-control.js?v=2';
import { Apuntador, Movimiento, necesitaPermiso, pedirPermisos } from './sensor.js?v=2';
import { guardado } from './cargar.js?v=2';
import { MANDOS } from './controles.js?v=2';

const $ = (id) => document.getElementById(id);

const AVISOS = {
  menu: 'Esperando a que empiece la partida…',
  esperando: '¡Listo! Ya casi empieza',
  intro: 'Mira la pantalla: así se juega este nivel 👀',
  cuenta: '¡Prepárate!',
  jugando: '¡A jugar!',
};

class Telefono {
  constructor() {
    this.control = new Control({ prefijo: 'juegoscel-' });
    this.apuntador = new Apuntador({ rangoX: 30, rangoY: 22 });
    this.movimiento = new Movimiento();
    this.pidePermiso = necesitaPermiso();
    this.estado = 'menu';
    this.vibra = guardado.leer('juegos-vibra') !== 'no';
    this.eventos = {};
    this.mando = null;
    this.juegoId = undefined;
    this.enviado = { t: 0 };
    this.unidoEn = 0;
    this.toastTimer = null;
    this.modoDedo = false;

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
      this.pantalla('juego');
      if (msg.estado) this.estado = msg.estado;
      this.avisoEstado();
      if (msg.juego !== undefined) this.cambiarJuego(msg.juego);
    });
    c.on('mensaje', (msg) => {
      if (msg.t === 'estado') {
        this.estado = msg.estado;
        this.avisoEstado(msg.puesto);
        if (msg.estado === 'intro') this.puntos(0);
        if (msg.estado === 'cuenta') this.vib(30);
      } else if (msg.t === 'juego') {
        this.cambiarJuego(msg);
      }
      if (typeof msg.puntos === 'number') this.puntos(msg.puntos);
      this.emitir('mensaje', msg);
    });

    $('entrarBtn').addEventListener('click', () => this.entrar());
    $('nombreInput').addEventListener('keydown', (e) => e.key === 'Enter' && this.entrar());
    $('nombreBtn').addEventListener('click', () => {
      const n = prompt('¿Cómo te llamas?', c.nombre);
      if (!n || !n.trim()) return;
      c.renombrar(n);
      $('nombreTxt').textContent = c.nombre;
    });
    $('permisoBtn').addEventListener('click', () => this.pedirSensor());
    $('vibraBtn').addEventListener('click', () => {
      this.vibra = !this.vibra;
      guardado.escribir('juegos-vibra', this.vibra ? 'si' : 'no');
      this.textoVibra();
      this.vib(20);
    });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && mantenerPantalla());
    this.textoVibra();
  }

  on(ev, fn) {
    (this.eventos[ev] ||= new Set()).add(fn);
    return () => this.eventos[ev].delete(fn);
  }

  emitir(ev, ...args) {
    for (const fn of this.eventos[ev] || []) fn(...args);
  }

  pantalla(nombre) {
    for (const p of ['entrar', 'carga', 'juego']) $('p-' + p).hidden = p !== nombre;
  }

  formulario(msg) {
    $('nombreInput').value = this.control.nombre;
    $('codigoInput').value = this.control.sala;
    $('codigoCaja').hidden = this.control.sala.length === 4 && !msg;
    $('msgEntrar').textContent = msg || '';
    this.pantalla('entrar');
    setTimeout(() => $('nombreInput').focus(), 100);
  }

  entrar() {
    const nombre = $('nombreInput').value.trim();
    if (!nombre) {
      $('msgEntrar').textContent = 'Escribe tu nombre para entrar 🙂';
      $('nombreInput').focus();
      return;
    }
    const sala = limpiarCodigo($('codigoInput').value || this.control.sala);
    if (sala.length !== 4) {
      $('codigoCaja').hidden = false;
      $('msgEntrar').textContent = 'Falta el código de la sala (4 letras).';
      return;
    }
    if (this.pidePermiso) this.pedirSensor();
    this.escuchar();
    mantenerPantalla();
    this.unidoEn = performance.now();
    this.control.unirse(sala, nombre);
  }

  escuchar() {
    this.apuntador.escuchar();
    this.movimiento.escuchar();
  }

  async pedirSensor() {
    if (await pedirPermisos()) this.escuchar();
    else this.toast('Sin permiso: usa el modo dedo');
  }

  hayySensor() {
    return this.apuntador.hay || this.movimiento.hay;
  }

  sinSensor() {
    return this.control.unido && !this.hayySensor() && performance.now() - this.unidoEn > 3000;
  }

  textoVibra() {
    $('vibraBtn').textContent = this.vibra ? '📳 Vibrar: sí' : '📳 Vibrar: no';
  }

  cambiarJuego(msg) {
    const id = msg && msg.id ? msg.id : null;
    if (id === this.juegoId) return;
    this.juegoId = id;
    if (this.mando) this.mando.fin();
    this.mando = null;
    this.movimiento.alCambiar = null;
    this.modoDedo = false;
    const caja = $('mando');
    caja.innerHTML = '';
    if (!id) {
      $('juegoNombre').textContent = 'Esperando juego…';
      $('juegoComo').textContent = 'La pantalla grande elegirá el primer nivel.';
      document.documentElement.style.removeProperty('--juego');
      return;
    }
    $('juegoNombre').textContent = `Nivel ${msg.nivel} · ${msg.nombre}`;
    $('juegoComo').textContent = msg.como;
    document.documentElement.style.setProperty('--juego', msg.color);
    const fabrica = MANDOS[msg.control.tipo];
    if (fabrica) this.mando = fabrica(caja, this, msg.control);
    this.vib([20, 40, 20]);
  }

  aviso(texto, vivo = false) {
    $('aviso').textContent = texto;
    $('aviso').classList.toggle('vivo', vivo);
  }

  avisoEstado(puesto) {
    if (this.estado === 'resultados') this.aviso(puesto ? `Quedaste #${puesto} en este nivel 🏅` : '¡Terminó el nivel!', true);
    else this.aviso(AVISOS[this.estado] || '', this.estado === 'jugando');
  }

  puntos(n) {
    $('puntos').textContent = n;
  }

  toast(texto) {
    const el = $('toast');
    el.textContent = texto;
    el.classList.add('ver');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('ver'), 1400);
  }

  vib(p) {
    if (this.vibra) vibrar(p);
  }

  efecto(el, clase) {
    if (!el) return;
    el.classList.remove(clase);
    void el.offsetWidth;
    el.classList.add(clase);
  }

  enviar(msg) {
    this.control.enviar(msg);
  }

  enviarPosicion(v, t = 'p') {
    const ahora = performance.now();
    if (!this.control.conectado || ahora - this.enviado.t < 15) return;
    const cambio = Math.abs(v.x - (this.enviado.x ?? 9)) + Math.abs(v.y - (this.enviado.y ?? 9));
    if (cambio < 0.004 && ahora - this.enviado.t < 250) return;
    const x = Math.round(v.x * 1000) / 1000;
    const y = Math.round(v.y * 1000) / 1000;
    this.control.enviar({ t, x, y });
    this.enviado = { x, y, t: ahora };
  }

  async arrancar() {
    const ok = await this.control.preparar();
    this.formulario(ok ? '' : 'No se pudo cargar la conexión. ¿Tienes internet?');
    const bucle = () => {
      $('permisoBtn').hidden = !this.pidePermiso || this.hayySensor() || this.modoDedo || !this.control.unido;
      this.emitir('cuadro');
      requestAnimationFrame(bucle);
    };
    requestAnimationFrame(bucle);
  }
}

new Telefono().arrancar();
