import { Control, vibrar, mantenerPantalla, limpiarCodigo } from '../../comun/red-control.js?v=1';
import { Apuntador, necesitaPermiso, pedirPermisos } from '../../comun/sensor.js?v=1';
import { guardado } from '../../comun/cargar.js?v=1';

const $ = (id) => document.getElementById(id);
const control = new Control({ prefijo: 'corteneon-' });
const apuntador = new Apuntador({ rangoX: 34, rangoY: 24 });
const pidePermiso = necesitaPermiso();

let modoDedo = guardado.leer('corte-modo') === 'dedo';
let vibra = guardado.leer('corte-vibra') !== 'no';
let estado = 'menu';
let dedo = { x: 0, y: 0 };
let enviado = { x: 9, y: 9, t: 0 };
let unidoEn = 0;
let avisoSinSensor = false;
let toastTimer = null;

const AVISOS = {
  menu: 'Esperando a que elijan la canción…',
  esperando: '¡Listo! Apunta al centro y toca CENTRAR',
  cuenta: '¡Prepárate! Apunta al centro de la pantalla',
  jugando: '¡A cortar! 🎵',
};

function pantalla(nombre) {
  $('pCarga').hidden = nombre !== 'carga';
  $('pUnirse').hidden = nombre !== 'unirse';
  $('pControl').hidden = nombre !== 'control';
}

function formulario(msg) {
  $('nombreInput').value = control.nombre;
  $('codigoInput').value = control.sala;
  $('msgUnirse').textContent = msg || '';
  pantalla('unirse');
}

function toast(texto) {
  const el = $('toast');
  el.textContent = texto;
  el.classList.add('ver');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('ver'), 1300);
}

function vib(p) {
  if (vibra) vibrar(p);
}

function aviso(texto, vivo = false) {
  $('aviso').textContent = texto;
  $('aviso').classList.toggle('vivo', vivo);
}

function avisoEstado(puesto) {
  if (estado === 'resultados') aviso(puesto ? `¡Terminó! Quedaste en el puesto #${puesto}` : '¡Terminó la canción!', true);
  else aviso(AVISOS[estado] || '', estado === 'jugando');
}

function textos() {
  $('modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
  $('vibraBtn').textContent = vibra ? '📳 Vibrar: sí' : '📳 Vibrar: no';
  $('permisoBtn').hidden = modoDedo || !pidePermiso || apuntador.hay || !control.unido;
  if (modoDedo) {
    $('zonaTitulo').textContent = '✋ MODO DEDO';
    $('zonaAyuda').textContent = 'Desliza el dedo rápido por aquí para cortar';
  } else {
    $('zonaTitulo').textContent = '🎯 CENTRAR';
    $('zonaAyuda').textContent = 'Apunta el celular al centro de la pantalla y toca aquí';
  }
}

function valor() {
  return modoDedo ? dedo : apuntador.valor();
}

function posicionDedo(e) {
  const r = $('zona').getBoundingClientRect();
  dedo = {
    x: (((e.clientX - r.left) / r.width) * 2 - 1) * 1.2,
    y: -(((e.clientY - r.top) / r.height) * 2 - 1) * 1.2,
  };
}

control.on('cargando', (texto) => {
  $('msgCarga').textContent = texto;
  pantalla('carga');
});

control.on('error', (texto) => formulario(texto));

control.on('reconectando', (texto) => aviso(texto + ' 📡'));

control.on('conectado', (msg) => {
  if (msg.color) document.documentElement.style.setProperty('--color', msg.color);
  $('nombreTxt').textContent = control.nombre;
  if (msg.estado) estado = msg.estado;
  avisoEstado();
  pantalla('control');
});

control.on('mensaje', (msg) => {
  if (msg.t === 'estado') {
    estado = msg.estado;
    avisoEstado(msg.puesto);
    if (estado === 'jugando') {
      $('puntos').textContent = '0';
      $('racha').textContent = 'racha 0';
    }
    if (estado === 'cuenta') vib(30);
  } else if (msg.t === 'fx') {
    $('puntos').textContent = msg.puntos;
    $('racha').textContent = 'racha ' + msg.combo;
    const zona = $('zona');
    if (msg.k === 'corte') {
      vib(msg.oro ? [20, 30, 20] : 18);
      zona.classList.remove('destello');
      void zona.offsetWidth;
      zona.classList.add('destello');
    } else if (msg.k === 'mina') {
      vib([90, 40, 90]);
      $('pControl').classList.remove('sacudida');
      void zona.offsetWidth;
      $('pControl').classList.add('sacudida');
      toast('💥 ¡Mina!');
    } else if (msg.k === 'fallo') {
      vib(8);
    }
  }
});

function empezar(sala, nombre) {
  apuntador.escuchar();
  mantenerPantalla();
  unidoEn = performance.now();
  control.unirse(sala, nombre);
  textos();
}

$('unirseBtn').addEventListener('click', () => {
  const sala = limpiarCodigo($('codigoInput').value);
  if (sala.length !== 4) {
    $('msgUnirse').textContent = 'El código tiene 4 letras o números.';
    return;
  }
  empezar(sala, $('nombreInput').value);
});

$('nombreBtn').addEventListener('click', () => {
  const n = prompt('¿Cómo te llamas? (usa el mismo nombre en tus dos celulares para jugar con dos espadas)', control.nombre);
  if (!n || !n.trim()) return;
  control.renombrar(n);
  $('nombreTxt').textContent = control.nombre;
});

$('permisoBtn').addEventListener('click', async () => {
  const ok = await pedirPermisos();
  if (ok) {
    $('permisoBtn').hidden = true;
    apuntador.escuchar();
  } else {
    toast('Sin permiso: usa el dedo');
    modoDedo = true;
    textos();
  }
});

$('modoBtn').addEventListener('click', () => {
  modoDedo = !modoDedo;
  guardado.escribir('corte-modo', modoDedo ? 'dedo' : 'sensor');
  if (!modoDedo) apuntador.centrar();
  textos();
});

$('vibraBtn').addEventListener('click', () => {
  vibra = !vibra;
  guardado.escribir('corte-vibra', vibra ? 'si' : 'no');
  textos();
  vib(20);
});

const zona = $('zona');
zona.addEventListener('pointerdown', (e) => {
  if (modoDedo) {
    zona.setPointerCapture(e.pointerId);
    posicionDedo(e);
    return;
  }
  if (pidePermiso && !apuntador.hay) {
    $('permisoBtn').click();
    return;
  }
  apuntador.centrar();
  vib(15);
  toast('🎯 Centrado');
});
zona.addEventListener('pointermove', (e) => {
  if (modoDedo && e.buttons) posicionDedo(e);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') mantenerPantalla();
});

function bucle() {
  const v = valor();
  const mira = $('puntoMira');
  mira.style.left = 50 + (v.x / 1.5) * 46 + '%';
  mira.style.top = 50 - (v.y / 1.5) * 46 + '%';
  const ahora = performance.now();
  if (apuntador.hay && !$('permisoBtn').hidden) $('permisoBtn').hidden = true;
  if (control.conectado && ahora - enviado.t > 15) {
    const cambio = Math.abs(v.x - enviado.x) + Math.abs(v.y - enviado.y);
    if (cambio > 0.004 || ahora - enviado.t > 250) {
      const x = Math.round(v.x * 1000) / 1000;
      const y = Math.round(v.y * 1000) / 1000;
      control.enviar({ t: 'p', x, y });
      enviado = { x, y, t: ahora };
    }
  }
  if (!modoDedo && !apuntador.hay && !avisoSinSensor && control.unido && ahora - unidoEn > 2500 && !(pidePermiso && !$('permisoBtn').hidden)) {
    avisoSinSensor = true;
    modoDedo = true;
    textos();
    toast(window.isSecureContext ? 'No detecto el sensor: usa el dedo' : 'El sensor necesita https: usa el dedo');
  }
  requestAnimationFrame(bucle);
}

async function arrancar() {
  textos();
  const ok = await control.preparar();
  if (!ok) {
    formulario('No se pudo cargar el control. ¿Tienes internet?');
    return;
  }
  if (control.sala.length === 4) empezar(control.sala);
  else formulario('');
  requestAnimationFrame(bucle);
}

arrancar();
