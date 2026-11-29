import { AppControl } from '../../comun/control-app.js?v=1';
import { guardado } from '../../comun/cargar.js?v=1';

const $ = (id) => document.getElementById(id);
const app = new AppControl({
  prefijo: 'circo-',
  avisos: {
    menu: 'Esperando a que empiece la función…',
    esperando: '¡Listo! La función empieza enseguida',
    cuenta: '¡Prepárate para saltar!',
    jugando: '¡Salta los aros! 🎪',
  },
});

const UMBRAL = 5;
let gesto = guardado.leer('circo-gesto') !== 'no';
let ultimoSalto = 0;
let gravedad = null;

function textos() {
  $('gestoBtn').textContent = gesto ? '📱 Gesto: sí' : '📱 Gesto: no';
  $('saltoAyuda').textContent = gesto ? 'o levanta el celular de golpe' : 'toca para saltar';
}

function saltar() {
  const ahora = performance.now();
  if (!app.control.conectado || ahora - ultimoSalto < 250) return;
  ultimoSalto = ahora;
  app.enviar({ t: 'salto' });
  app.vib(20);
  app.efecto($('salto'), 'destello');
}

window.addEventListener('devicemotion', (e) => {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x == null) return;
  if (!gravedad) gravedad = { x: g.x, y: g.y, z: g.z };
  gravedad.x += (g.x - gravedad.x) * 0.08;
  gravedad.y += (g.y - gravedad.y) * 0.08;
  gravedad.z += (g.z - gravedad.z) * 0.08;
  if (!gesto || app.estado !== 'jugando') return;
  const a = e.acceleration && e.acceleration.x != null ? e.acceleration : { x: g.x - gravedad.x, y: g.y - gravedad.y, z: g.z - gravedad.z };
  const n = Math.hypot(gravedad.x, gravedad.y, gravedad.z) || 1;
  const arriba = (a.x * gravedad.x + a.y * gravedad.y + a.z * gravedad.z) / n;
  if (arriba > UMBRAL && performance.now() - ultimoSalto > 380) saltar();
});

$('salto').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  saltar();
});

$('gestoBtn').addEventListener('click', () => {
  gesto = !gesto;
  guardado.escribir('circo-gesto', gesto ? 'si' : 'no');
  textos();
});

app.on('mensaje', (msg) => {
  if (msg.t !== 'fx') return;
  if (msg.k === 'caida') {
    app.vib([100, 50, 100]);
    app.efecto($('pControl'), 'sacudida');
  } else if (msg.k === 'aro') {
    app.vib(35);
  }
});

textos();
app.arrancar();
