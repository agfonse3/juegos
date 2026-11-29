import { Sala } from '../../comun/sala.js?v=1';
import { guardado } from '../../comun/cargar.js?v=1';
import { Juego } from './juego.js?v=1';
import { Musica } from './musica.js?v=1';
import { CANCIONES, DIFICULTADES, cancionPorId, duracion, primerDrop } from './canciones.js?v=1';
import { generarMapa } from './mapa.js?v=1';

const COLORES = ['#21f0ff', '#ff2fd6', '#ffd400', '#5dff7a', '#ff7b2f', '#9d7bff', '#ff4d6d', '#2fa8ff'];
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const ajustes = {
  cancion: cancionPorId(guardado.leer('corte-cancion')).id,
  dif: DIFICULTADES[guardado.leer('corte-dif')] ? guardado.leer('corte-dif') : 'normal',
};
const ronda = { estado: 'menu', cuenta: 0, inicioCuenta: 0, fin: 0 };
const musica = new Musica();
const juego = new Juego($('lienzo'));
let escuchando = null;

const sala = new Sala({
  prefijo: 'corteneon-',
  control: 'control.html',
  max: 8,
  bienvenida: (j) => ({ color: j.datos.color, estado: ronda.estado }),
});

function colorLibre() {
  const usados = new Set([...sala.jugadores.values()].map((j) => j.datos.color));
  return COLORES.find((c) => !usados.has(c)) || COLORES[sala.jugadores.size % COLORES.length];
}

sala.on('estado', (texto, tipo) => {
  for (const el of $$('.estadoRed')) {
    el.textContent = texto;
    el.className = 'estado estadoRed ' + tipo;
  }
});

sala.on('codigo', (codigo, url) => {
  for (const el of $$('.codigoSala')) el.textContent = codigo;
  for (const a of $$('.enlaceControl')) a.href = url;
  for (const el of $$('[data-qr]')) sala.dibujarQr(el, '#14052c');
});

sala.on('nuevo', (j) => {
  j.datos.color = colorLibre();
});

sala.on('entra', (j) => {
  juego.espada(j.token, { nombre: j.nombre, color: j.datos.color, activa: true, visto: performance.now() });
  pintarJugadores();
  if (ronda.estado === 'esperando') {
    $('espera').classList.add('hidden');
    empezarCuenta();
  }
});

sala.on('sale', (j) => {
  const e = juego.espadas.get(j.token);
  if (e) e.activa = false;
  pintarJugadores();
});

sala.on('olvidado', (j) => juego.quitar(j.token));

sala.on('nombre', (j) => {
  juego.espada(j.token, { nombre: j.nombre });
  pintarJugadores();
});

sala.on('mensaje', (j, m) => {
  if (m.t === 'p') juego.apuntar(j.token, Number(m.x) || 0, Number(m.y) || 0);
});

juego.alEvento = (tipo, e, datos) => {
  const j = sala.jugadores.get(e.token);
  if (tipo === 'corte') {
    musica.corte(datos.combo, datos.oro);
    sala.enviar(j, { t: 'fx', k: 'corte', puntos: e.puntos, combo: e.combo, oro: datos.oro, perfecto: datos.perfecto });
  } else if (tipo === 'mina') {
    musica.mina();
    sala.enviar(j, { t: 'fx', k: 'mina', puntos: e.puntos, combo: 0 });
  } else if (tipo === 'fallo') {
    musica.fallo();
    sala.enviar(j, { t: 'fx', k: 'fallo', puntos: e.puntos, combo: 0 });
  }
  pendienteRanking = true;
};

function personas() {
  const grupos = new Map();
  for (const j of sala.jugadores.values()) {
    const e = juego.espadas.get(j.token);
    if (!e) continue;
    const clave = j.nombre.toLowerCase();
    let g = grupos.get(clave);
    if (!g) {
      g = { nombre: j.nombre, color: j.datos.color, puntos: 0, combo: 0, maxCombo: 0, cortes: 0, espadas: 0, conectado: false, tokens: [] };
      grupos.set(clave, g);
    }
    g.puntos += e.puntos;
    g.combo = Math.max(g.combo, e.combo);
    g.maxCombo = Math.max(g.maxCombo, e.maxCombo);
    g.cortes += e.cortes;
    g.espadas++;
    g.conectado ||= j.conectado;
    g.tokens.push(j.token);
  }
  return [...grupos.values()].sort((a, b) => b.puntos - a.puntos);
}

let pendienteRanking = false;

function pintarJugadores() {
  pendienteRanking = false;
  const lista = personas();
  $('jugadores').innerHTML = lista.length
    ? lista
        .map(
          (g, i) => `<li class="${g.conectado ? '' : 'fuera'}" style="--c:${g.color}">
            <span class="pos">${i + 1}</span>
            <span class="nom">${esc(g.nombre)}${g.espadas > 1 ? ' ⚔️⚔️' : ''}</span>
            ${g.combo > 1 ? `<span class="extra">racha ${g.combo}</span>` : ''}
            <b>${g.puntos}</b></li>`,
        )
        .join('')
    : '<p class="vacio">Nadie todavía. ¡Escanea el QR!</p>';
}

setInterval(() => {
  if (pendienteRanking) pintarJugadores();
}, 300);

function fijarEstado(estado) {
  ronda.estado = estado;
  const lista = personas();
  sala.difundir((j) => {
    const puesto = lista.findIndex((g) => g.tokens.includes(j.token)) + 1;
    return { t: 'estado', estado, puesto };
  });
}

function mostrar(nombre) {
  $('menu').classList.toggle('hidden', nombre !== 'menu');
  $('juego').classList.toggle('hidden', nombre !== 'juego');
}

function pararEscucha() {
  if (!escuchando) return;
  escuchando = null;
  musica.detener();
  pintarCanciones();
}

async function empezar() {
  pararEscucha();
  musica.desbloquear();
  try {
    await document.fonts.load('700 20px Orbitron');
  } catch {}
  mostrar('juego');
  juego.ajustar();
  nuevaRonda();
}

function nuevaRonda() {
  $('resultados').classList.add('hidden');
  musica.detener();
  juego.jugando = false;
  juego.preparar(cancionPorId(ajustes.cancion), DIFICULTADES[ajustes.dif], []);
  pintarJugadores();
  if (sala.conectados().length) {
    $('espera').classList.add('hidden');
    empezarCuenta();
  } else {
    $('espera').classList.remove('hidden');
    fijarEstado('esperando');
  }
}

function empezarCuenta() {
  fijarEstado('cuenta');
  ronda.cuenta = 4;
  ronda.inicioCuenta = performance.now();
}

function mostrarCuenta(texto) {
  const el = $('cuenta');
  el.textContent = texto;
  el.classList.remove('hidden', 'pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function arrancar() {
  const cancion = cancionPorId(ajustes.cancion);
  const dif = DIFICULTADES[ajustes.dif];
  const notas = generarMapa(cancion, dif, sala.conectados().length);
  juego.preparar(cancion, dif, notas);
  musica.tocar(cancion);
  juego.jugando = true;
  ronda.fin = duracion(cancion);
  fijarEstado('jugando');
  pintarJugadores();
}

function terminar() {
  juego.jugando = false;
  musica.detener(1.5);
  fijarEstado('resultados');
  const medallas = ['🥇', '🥈', '🥉'];
  const total = juego.total || 1;
  $('podio').innerHTML =
    personas()
      .map(
        (g, i) => `<li style="--c:${g.color}">
          <span class="medalla">${medallas[i] || i + 1}</span>
          <span class="nom">${esc(g.nombre)}<br><small>racha máx. ${g.maxCombo} · ${Math.round((g.cortes / total) * 100)}% cortados</small></span>
          <b>${g.puntos}</b></li>`,
      )
      .join('') || '<p class="vacio">Nadie jugó esta vez.</p>';
  $('resultados').classList.remove('hidden');
}

function volverMenu() {
  musica.detener();
  juego.jugando = false;
  $('espera').classList.add('hidden');
  $('cuenta').classList.add('hidden');
  $('resultados').classList.add('hidden');
  fijarEstado('menu');
  sala.olvidarDesconectados();
  mostrar('menu');
  pintarJugadores();
}

function pintarCanciones() {
  $('canciones').innerHTML = CANCIONES.map((c) => {
    const activa = c.id === ajustes.cancion ? ' activa' : '';
    const sonando = escuchando === c.id;
    return `<div class="opcion cancion${activa}" role="button" tabindex="0" data-id="${c.id}" style="--c1:${c.colores[0]};--c2:${c.colores[1]}">
      <b>${esc(c.nombre)}</b>
      <small>${esc(c.estilo)} · ${c.bpm} BPM · ${mmss(duracion(c))}</small>
      <div class="fila"><small>${c.id === 'pulso' ? 'Ideal para empezar' : c.id === 'turbo' ? 'Para expertos' : 'La clásica'}</small>
      <button class="escuchar${sonando ? ' sonando' : ''}" data-escuchar="${c.id}">${sonando ? '■ Parar' : '▶ Escuchar'}</button></div>
    </div>`;
  }).join('');
}

function pintarDificultades() {
  $('dificultades').innerHTML = Object.values(DIFICULTADES)
    .map((d) => `<button class="opcion${d.id === ajustes.dif ? ' activa' : ''}" data-dif="${d.id}"><b>${d.nombre}</b><small>${d.detalle}</small></button>`)
    .join('');
}

$('canciones').addEventListener('click', (e) => {
  const b = e.target.closest('[data-escuchar]');
  if (b) {
    const c = cancionPorId(b.dataset.escuchar);
    if (escuchando === c.id) {
      pararEscucha();
    } else {
      escuchando = c.id;
      musica.tocar(c, { desde: primerDrop(c), cuantos: 4 });
      const id = c.id;
      setTimeout(() => {
        if (escuchando === id && !musica.sonando) pararEscucha();
      }, ((60 / c.bpm) * 16 + 1) * 1000);
    }
    pintarCanciones();
    return;
  }
  const card = e.target.closest('.cancion');
  if (!card) return;
  ajustes.cancion = card.dataset.id;
  guardado.escribir('corte-cancion', ajustes.cancion);
  pintarCanciones();
});

$('canciones').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList.contains('cancion')) e.target.click();
});

$('dificultades').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dif]');
  if (!b) return;
  ajustes.dif = b.dataset.dif;
  guardado.escribir('corte-dif', ajustes.dif);
  pintarDificultades();
});

$('empezar').addEventListener('click', empezar);
$('otraVez').addEventListener('click', nuevaRonda);
$('aMenu').addEventListener('click', volverMenu);
$('salir').addEventListener('click', volverMenu);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('juego').classList.contains('hidden')) volverMenu();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) b.blur();
});

let ultimo = performance.now();

function paso(ahora) {
  const dt = Math.min(0.05, Math.max(0, (ahora - ultimo) / 1000));
  ultimo = ahora;
  if (ronda.estado === 'menu') return;
  if (ronda.estado === 'cuenta') {
    const n = 3 - Math.floor((ahora - ronda.inicioCuenta) / 1000);
    if (n !== ronda.cuenta) {
      ronda.cuenta = n;
      if (n > 0) {
        mostrarCuenta(n);
        musica.tic(false);
      } else {
        mostrarCuenta('¡YA!');
        musica.tic(true);
        arrancar();
        setTimeout(() => $('cuenta').classList.add('hidden'), 700);
      }
    }
  }
  const t = juego.jugando ? musica.tiempo() : null;
  juego.actualizar(dt, t);
  juego.render();
  if (ronda.estado === 'jugando' && t > ronda.fin + 1) terminar();
}

function cuadro(ahora) {
  paso(ahora);
  requestAnimationFrame(cuadro);
}

setInterval(() => {
  const ahora = performance.now();
  if (ahora - ultimo > 250) paso(ahora);
}, 50);

pintarCanciones();
pintarDificultades();
pintarJugadores();
sala.iniciar();
requestAnimationFrame(cuadro);
