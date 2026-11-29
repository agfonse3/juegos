import { AppControl } from '../../comun/control-app.js?v=1';
import { guardado } from '../../comun/cargar.js?v=1';

const $ = (id) => document.getElementById(id);
const app = new AppControl({
  prefijo: 'resortera-',
  avisos: {
    menu: 'Esperando a que empiece la partida…',
    esperando: '¡Listo! Apunta al centro y toca la zona',
    cuenta: '¡Prepárate!',
    jugando: '¡Derriba a los robotitos! 🤖',
  },
});

const UMBRAL_JALAR = 6;
const UMBRAL_LANZAR = 7;
let modoDedo = guardado.leer('resortera-modo') === 'dedo';
let autoDedo = false;
let estado = 'libre';
let desde = 0;
let tension = 0;
let ang = 40;
let ultimoEnvio = 0;
let ultimoAviso = 0;
let arrastre = null;

function textos() {
  app.modoDedo = modoDedo;
  $('modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
  $('zonaTitulo').textContent = modoDedo ? '✋ JALA CON EL DEDO' : '⬅ JALA · LANZA ➡';
  $('zonaAyuda').textContent = modoDedo
    ? 'Arrastra hacia abajo y a la izquierda, y suelta para lanzar'
    : 'Apunta a la pantalla y toca aquí para centrar. Inclina para cambiar la altura.';
}

function lanzar(fuerza) {
  app.enviar({ t: 'lanza', ang: Math.round(ang), fuerza: Math.round(fuerza * 100) / 100 });
  app.vib([30, 20, 60]);
  app.efecto($('zona'), 'destello');
  estado = 'espera';
  desde = performance.now();
  tension = 0;
}

app.movimiento.alCambiar = (a) => {
  if (modoDedo || !app.control.conectado || app.estado !== 'jugando') return;
  const ahora = performance.now();
  if (estado === 'libre' && a.y < -UMBRAL_JALAR) {
    estado = 'tenso';
    desde = ahora;
    ultimoAviso = 0;
    app.vib(20);
  } else if (estado === 'tenso' && ahora - desde > 400 && a.y > UMBRAL_LANZAR) {
    lanzar(Math.max(tension, 0.35 + Math.min(0.3, (a.y - UMBRAL_LANZAR) / 30)));
  }
};

const zona = $('zona');
zona.addEventListener('pointerdown', (e) => {
  if (modoDedo) {
    zona.setPointerCapture(e.pointerId);
    arrastre = { x: e.clientX, y: e.clientY };
    estado = 'tenso';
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
  if (!modoDedo || !arrastre) return;
  const r = zona.getBoundingClientRect();
  const px = arrastre.x - e.clientX;
  const py = arrastre.y - e.clientY;
  tension = Math.min(1, Math.hypot(px, py) / (r.height * 0.5));
  if (tension > 0.1) ang = Math.max(0, Math.min(85, (Math.atan2(-py, px) * 180) / Math.PI));
});

const soltar = () => {
  if (!modoDedo || !arrastre) return;
  arrastre = null;
  if (tension > 0.15 && app.control.conectado) lanzar(tension);
  else {
    estado = 'libre';
    tension = 0;
  }
};
zona.addEventListener('pointerup', soltar);
zona.addEventListener('pointercancel', soltar);

$('modoBtn').addEventListener('click', () => {
  modoDedo = !modoDedo;
  guardado.escribir('resortera-modo', modoDedo ? 'dedo' : 'sensor');
  estado = 'libre';
  tension = 0;
  textos();
});

app.on('mensaje', (msg) => {
  if (msg.t === 'fx' && msg.k === 'robot') {
    app.vib([40, 40, 80]);
    app.toast('🤖 ¡Robotito derribado!');
  }
});

app.on('cuadro', () => {
  const ahora = performance.now();
  if (!modoDedo) {
    const v = app.apuntador.valor();
    ang = Math.max(5, Math.min(80, 40 + v.y * 45));
    if (estado === 'tenso') {
      tension = Math.min(1, 0.35 + ((ahora - desde) / 1000) * 0.65);
      const nivel = Math.floor(tension * 4);
      if (nivel > ultimoAviso) {
        ultimoAviso = nivel;
        app.vib(10 + nivel * 5);
      }
      if (ahora - desde > 5000) {
        estado = 'libre';
        tension = 0;
      }
    }
    if (!autoDedo && app.sinSensor()) {
      autoDedo = true;
      modoDedo = true;
      textos();
      app.toast(window.isSecureContext ? 'No detecto el sensor: usa el dedo' : 'El sensor necesita https: usa el dedo');
    }
  }
  if (estado === 'espera' && ahora - desde > 600) estado = 'libre';
  $('tensionBarra').style.width = Math.round(tension * 100) + '%';
  $('anguloFlecha').style.transform = `rotate(${-ang}deg)`;
  if (app.control.conectado && ahora - ultimoEnvio > 60) {
    ultimoEnvio = ahora;
    app.enviar({ t: 'apunta', ang: Math.round(ang), tension: Math.round(tension * 100) / 100 });
  }
});

textos();
app.arrancar();
