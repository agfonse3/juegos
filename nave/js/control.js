import { AppControl } from '../../comun/control-app.js?v=1';
import { guardado } from '../../comun/cargar.js?v=1';

const $ = (id) => document.getElementById(id);
const app = new AppControl({
  prefijo: 'rutaestelar-',
  rangoX: 30,
  rangoY: 22,
  avisos: {
    menu: 'Esperando a que elijan la canción…',
    esperando: '¡Listo! Apunta al centro y toca CENTRAR',
    cuenta: '¡Prepárate! Apunta al centro de la pantalla',
    jugando: '¡Atraviesa los aros! 🚀',
  },
});

let modoDedo = guardado.leer('rutaestelar-modo') === 'dedo';
let autoDedo = false;
let dedo = { x: 0, y: 0 };

function textos() {
  app.modoDedo = modoDedo;
  $('modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
  $('zonaTitulo').textContent = modoDedo ? '✋ PILOTA CON EL DEDO' : '🎯 CENTRAR';
  $('zonaAyuda').textContent = modoDedo ? 'Arrastra el dedo para mover la nave' : 'Apunta el celular al centro de la pantalla y toca aquí';
}

function posicionDedo(e) {
  const r = $('zona').getBoundingClientRect();
  dedo = {
    x: (((e.clientX - r.left) / r.width) * 2 - 1) * 1.1,
    y: -(((e.clientY - r.top) / r.height) * 2 - 1) * 1.1,
  };
}

const zona = $('zona');
zona.addEventListener('pointerdown', (e) => {
  if (modoDedo) {
    zona.setPointerCapture(e.pointerId);
    posicionDedo(e);
    return;
  }
  if (app.pidePermiso && !app.hayySensor()) {
    $('permisoBtn').click();
    return;
  }
  app.apuntador.centrar();
  app.vib(15);
  app.toast('🎯 Centrado');
});
zona.addEventListener('pointermove', (e) => {
  if (modoDedo && e.buttons) posicionDedo(e);
});

$('modoBtn').addEventListener('click', () => {
  modoDedo = !modoDedo;
  guardado.escribir('rutaestelar-modo', modoDedo ? 'dedo' : 'sensor');
  if (!modoDedo) app.apuntador.centrar();
  textos();
});

app.on('mensaje', (msg) => {
  if (msg.t !== 'fx') return;
  if (msg.k === 'aro') {
    app.vib(18);
    app.efecto(zona, 'destello');
  } else if (msg.k === 'roca') {
    app.vib([90, 40, 90]);
    app.efecto($('pControl'), 'sacudida');
    app.toast('☄️ ¡Asteroide!');
  }
});

app.on('cuadro', () => {
  const v = modoDedo ? dedo : app.apuntador.valor();
  const mira = $('puntoMira');
  mira.style.left = 50 + (v.x / 1.5) * 46 + '%';
  mira.style.top = 50 - (v.y / 1.5) * 46 + '%';
  app.enviarPosicion(v);
  if (!modoDedo && !autoDedo && app.sinSensor()) {
    autoDedo = true;
    modoDedo = true;
    textos();
    app.toast(window.isSecureContext ? 'No detecto el sensor: usa el dedo' : 'El sensor necesita https: usa el dedo');
  }
});

textos();
app.arrancar();
