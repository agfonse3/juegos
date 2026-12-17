import { Sala } from './sala.js?v=3';
import { guardado } from './cargar.js?v=3';
import { Sonido } from './sonido.js?v=3';
import { Musica } from '../corte/js/musica.js?v=3';

const COLORES = ['#e84a3c', '#2f6fd6', '#f2a516', '#2fa86a', '#8a4fd6', '#e8579a', '#13a8b8', '#7a5a2b'];
const PUNTOS_NIVEL = [10, 8, 6, 5, 4, 3, 2, 1];
const ESPERA_SIGUIENTE = 12;
const ANCHO_MINI = 640;
const ALTO_MINI = 360;
// cómo se juega cada tipo de control, para las etiquetas del menú
const CONTROLES = {
  pistola: ['🎯', 'Apunta y dispara'],
  apuntar: ['📱', 'Apunta el celular'],
  golpe: ['💥', 'Haz el movimiento'],
  salto: ['⬆️', 'Levanta para saltar'],
  agitar: ['🔥', 'Agita el celular'],
  inclinar: ['🎚️', 'Inclina el celular'],
  botones: ['🔘', 'Toca los botones'],
  tambor: ['🥁', 'Al ritmo'],
};
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);
export const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function audioMudo(reloj) {
  const nada = new Proxy({}, { get: () => () => {} });
  const techno = new Proxy({}, { get: (_, k) => (k === 'tiempo' ? () => reloj.t : () => {}) });
  return { sonido: nada, techno };
}

export class Maraton {
  constructor(juegos) {
    this.juegos = juegos;
    this.audio = { sonido: new Sonido(), techno: new Musica() };
    this.lienzo = $('lienzo');
    this.juego = null;
    this.def = null;
    this.nivel = 0;
    this.inicio = Math.max(0, juegos.findIndex((j) => j.id === new URLSearchParams(location.search).get('juego')));
    this.estado = 'menu';
    this.tiempo = 0;
    this.limite = 90;
    this.marca = 0;
    this.cuenta = 0;
    this.pendiente = false;
    this.ultimo = performance.now();
    this.total = new Map();
    this.opciones = {
      tiempo: Number(guardado.leer('maraton-tiempo')) || 90,
      dif: guardado.leer('maraton-dif') || 'normal',
    };

    this.sala = new Sala({
      prefijo: 'juegoscel-',
      control: 'control.html',
      max: 8,
      bienvenida: (j) => ({ color: j.datos.color, estado: this.estado, juego: this.mensajeJuego() }),
    });
    this.conectarSala();
    this.pintarMenu();
    this.eventos();
    this.sala.iniciar();
    const cuadro = (t) => {
      this.paso(t);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
    setInterval(() => {
      if (performance.now() - this.ultimo > 250) this.paso(performance.now());
    }, 50);
    setInterval(() => this.pendiente && this.pintarRanking(), 300);
    window.addEventListener('resize', () => this.juego && this.juego.ajustar());
    this.miniaturas();
  }

  conectarSala() {
    const s = this.sala;
    s.on('estado', (texto, tipo) => {
      for (const el of $$('.estadoRed')) {
        el.textContent = texto;
        el.className = 'estado estadoRed ' + tipo;
      }
    });
    s.on('codigo', (codigo, url) => {
      for (const el of $$('.codigoSala')) el.textContent = codigo;
      for (const a of $$('.enlaceControl')) a.href = url;
      for (const el of $$('[data-qr]')) s.dibujarQr(el, '#1d1a2b');
    });
    s.on('nuevo', (j) => {
      const usados = new Set([...s.jugadores.values()].map((x) => x.datos.color));
      j.datos.color = COLORES.find((c) => !usados.has(c)) || COLORES[s.jugadores.size % COLORES.length];
    });
    s.on('entra', (j) => {
      if (this.juego) this.juego.jugador(j.token, { nombre: j.nombre, color: j.datos.color, activo: true });
      this.pintarRanking();
      if (this.estado === 'esperando') {
        $('espera').classList.add('oculto');
        this.presentar();
      }
    });
    s.on('sale', (j) => {
      if (this.juego) this.juego.jugador(j.token, { activo: false });
      this.pintarRanking();
    });
    s.on('olvidado', (j) => this.juego && this.juego.quitar(j.token));
    s.on('nombre', (j) => {
      if (this.juego) this.juego.jugador(j.token, { nombre: j.nombre });
      this.pintarRanking();
    });
    s.on('mensaje', (j, m) => this.juego && this.estado !== 'resultados' && this.juego.mensaje(j.token, m));
  }

  eventos() {
    $('opciones').addEventListener('click', (e) => {
      const b = e.target.closest('[data-op]');
      if (!b) return;
      const v = b.dataset.op === 'tiempo' ? Number(b.dataset.v) : b.dataset.v;
      this.opciones[b.dataset.op] = v;
      guardado.escribir('maraton-' + b.dataset.op, String(v));
      this.pintarOpciones();
    });
    $('niveles').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      this.inicio = Number(b.dataset.i);
      this.pintarMenu();
      document.querySelector('.destacado').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('niveles').addEventListener('dblclick', (e) => e.target.closest('[data-i]') && this.empezar());
    $('empezar').addEventListener('click', () => this.empezar());
    $('siguiente').addEventListener('click', () => this.siguiente());
    $('repetir').addEventListener('click', () => this.cargarNivel(this.nivel));
    $('terminar').addEventListener('click', () => this.volverMenu());
    $('salir').addEventListener('click', () => this.volverMenu());
    $('completa').addEventListener('click', () => this.pantallaCompleta(!document.fullscreenElement));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.estado !== 'menu') this.volverMenu();
      if ((e.key === 'f' || e.key === 'F') && this.estado !== 'menu') this.pantallaCompleta(!document.fullscreenElement);
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) b.blur();
      this.audio.sonido.desbloquear();
    });
  }

  pintarOpciones() {
    const grupo = (id, titulo, valores) => `<div class="grupo"><span class="etiqueta">${titulo}</span><div class="segmentos">${valores
      .map(([v, t]) => `<button data-op="${id}" data-v="${v}" class="${String(this.opciones[id]) === String(v) ? 'activo' : ''}">${t}</button>`)
      .join('')}</div></div>`;
    $('opciones').innerHTML =
      grupo('tiempo', 'Tiempo por nivel', [[60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min']]) +
      grupo('dif', 'Dificultad', [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']]);
  }

  pintarMenu() {
    this.pintarOpciones();
    $('niveles').innerHTML = this.juegos
      .map((d, i) => {
        const [ico, txt] = CONTROLES[d.control.tipo] || ['📱', 'Celular'];
        return `<button class="nivel${i === this.inicio ? ' elegido' : ''}" data-i="${i}" style="--c:${d.color}">
          <span class="arte"><canvas class="mini" width="${ANCHO_MINI}" height="${ALTO_MINI}" data-mini="${i}"></canvas>
            <span class="titulo-arte">${esc(d.nombre)}</span><span class="resumen-arte">${esc(d.resumen)}</span></span>
          <span class="pie-nivel"><span class="control" title="${txt}">${ico} ${txt}</span>
            <span class="insignia"><i>#${String(i + 1).padStart(2, '0')}</i><em>${i === this.inicio ? 'ELEGIDO' : 'JUGAR'}</em></span></span>
        </button>`;
      })
      .join('');
    $('cuantos').textContent = `TODOS LOS JUEGOS · ${this.juegos.length}`;
    this.pintarDestacado();
    for (const [i, img] of this.fotos || []) {
      const c = document.querySelector(`[data-mini="${i}"]`);
      if (c) c.getContext('2d').drawImage(img, 0, 0, ANCHO_MINI, ALTO_MINI);
    }
  }

  // el juego elegido se ve en grande arriba, con las opciones y el botón para empezar
  pintarDestacado() {
    const d = this.juegos[this.inicio];
    const [ico, txt] = CONTROLES[d.control.tipo] || ['📱', 'Celular'];
    document.querySelector('.destacado').style.setProperty('--c', d.color);
    $('destNivel').textContent = this.inicio + 1;
    $('destNombre').textContent = d.nombre;
    $('destResumen').textContent = d.resumen;
    $('destComo').textContent = d.como;
    $('destChips').innerHTML = [`${ico} ${txt}`, '👥 1 a 8 jugadores', '📺 Pantalla compartida'].map((t) => `<span>${esc(t)}</span>`).join('');
    $('empezar').textContent = this.inicio ? `▶ JUGAR DESDE EL NIVEL ${this.inicio + 1}` : '▶ JUGAR LA MARATÓN';
    const foto = (this.fotos || []).find(([i]) => i === this.inicio);
    const c = $('portada').getContext('2d');
    if (foto) c.drawImage(foto[1], 0, 0, ANCHO_MINI, ALTO_MINI);
    else {
      c.fillStyle = d.color;
      c.fillRect(0, 0, ANCHO_MINI, ALTO_MINI);
    }
  }

  async miniaturas() {
    try {
      await document.fonts.ready;
    } catch {}
    this.fotos = [];
    for (let i = 0; i < this.juegos.length; i++) {
      const d = this.juegos[i];
      try {
        const c = document.createElement('canvas');
        const reloj = { t: 6 };
        const audio = audioMudo(reloj);
        const juego = d.crear(c, audio);
        juego.enviar = () => {};
        juego.difundir = () => {};
        juego.ajustar(ANCHO_MINI, ALTO_MINI);
        juego.portada = true;
        juego.preparar({ dif: 'normal', tiempo: 90, demo: true });
        juego.jugador('demo1', { nombre: 'Ana', color: COLORES[0], activo: true });
        juego.jugador('demo2', { nombre: 'Leo', color: COLORES[1], activo: true });
        juego.jugando = true;
        for (let k = 0; k < 90; k++) {
          reloj.t += 1 / 30;
          if (juego.demo) juego.demo(k);
          juego.actualizar(1 / 30);
        }
        juego.render();
        if (juego.destruir) juego.destruir();
        this.fotos.push([i, c]);
        const destino = document.querySelector(`[data-mini="${i}"]`);
        if (destino) destino.getContext('2d').drawImage(c, 0, 0, ANCHO_MINI, ALTO_MINI);
        if (i === this.inicio) this.pintarDestacado();
      } catch (err) {
        console.warn('miniatura', d.id, err);
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  mensajeJuego() {
    if (!this.def) return null;
    return { t: 'juego', id: this.def.id, nombre: this.def.nombre, como: this.def.como, color: this.def.color, control: this.def.control, nivel: this.nivel + 1 };
  }

  ranking() {
    const datos = new Map(this.juego ? this.juego.puntajes().map((p) => [p.token, p]) : []);
    return [...this.sala.jugadores.values()]
      .map((j) => ({ j, p: datos.get(j.token) || { puntos: 0, detalle: '' }, total: this.total.get(j.token) || 0 }))
      .sort((a, b) => b.p.puntos - a.p.puntos || b.total - a.total);
  }

  pintarRanking() {
    this.pendiente = false;
    const lista = this.ranking();
    $('jugadores').innerHTML = lista.length
      ? lista
          .map(
            ({ j, p, total }, i) => `<li class="${j.conectado ? '' : 'fuera'}" style="--c:${j.datos.color}">
              <span class="pos">${i + 1}</span><span class="nom">${esc(j.nombre)}</span>
              <span class="total" title="Puntos de la maratón">★${total}</span><b>${p.puntos}</b></li>`,
          )
          .join('')
      : '<p class="vacio">Nadie todavía. ¡Escanea el código!</p>';
  }

  fijarEstado(estado) {
    this.estado = estado;
    const lista = this.ranking();
    this.sala.difundir((j) => ({ t: 'estado', estado, puesto: lista.findIndex((x) => x.j === j) + 1, nivel: this.nivel + 1 }));
  }

  mostrar(nombre) {
    $('menu').classList.toggle('oculto', nombre !== 'menu');
    $('juego').classList.toggle('oculto', nombre !== 'juego');
  }

  capas(visible) {
    for (const id of ['espera', 'cuenta', 'intro', 'resultados']) $(id).classList.toggle('oculto', id !== visible);
  }

  async empezar() {
    this.audio.sonido.desbloquear();
    this.audio.techno.desbloquear();
    this.total = new Map();
    this.pantallaCompleta(true);
    this.mostrar('juego');
    await new Promise((r) => requestAnimationFrame(r));
    this.cargarNivel(this.inicio);
  }

  detenerAudio() {
    this.audio.sonido.detenerMusica();
    this.audio.techno.detener(0.6);
  }

  cargarNivel(n) {
    this.detenerAudio();
    if (this.juego && this.juego.destruir) this.juego.destruir();
    this.nivel = n;
    this.def = this.juegos[n];
    const lienzo = this.lienzo.cloneNode(false);
    this.lienzo.replaceWith(lienzo);
    this.lienzo = lienzo;
    this.juego = this.def.crear(lienzo, this.audio);
    this.juego.enviar = (token, msg) => {
      this.sala.enviar(this.sala.jugadores.get(token), msg);
      this.pendiente = true;
    };
    this.juego.difundir = (msg) => this.sala.difundir(msg);
    this.juego.ajustar();
    this.juego.preparar({ ...this.opciones });
    for (const j of this.sala.jugadores.values()) this.juego.jugador(j.token, { nombre: j.nombre, color: j.datos.color, activo: j.conectado });
    this.juego.jugando = false;
    this.limite = this.def.duracion ? this.def.duracion(this.opciones) : this.opciones.tiempo;
    this.juego.restante = this.limite;
    this.tiempo = 0;
    $('nivelNum').textContent = `Nivel ${n + 1} de ${this.juegos.length}`;
    $('nivelNombre').textContent = this.def.nombre;
    document.documentElement.style.setProperty('--nivel', this.def.color);
    const msg = this.mensajeJuego();
    this.sala.difundir(msg);
    this.pintarRanking();
    if (this.sala.conectados().length) this.presentar();
    else {
      this.capas('espera');
      this.fijarEstado('esperando');
    }
  }

  presentar() {
    $('introNivel').textContent = `NIVEL ${this.nivel + 1}`;
    $('introNombre').textContent = this.def.nombre;
    $('introComo').textContent = this.def.como;
    this.capas('intro');
    this.fijarEstado('intro');
    this.marca = performance.now();
  }

  empezarCuenta() {
    this.capas('cuenta');
    this.fijarEstado('cuenta');
    this.cuenta = 4;
    this.marca = performance.now();
  }

  mostrarCuenta(texto) {
    const el = $('cuenta');
    el.textContent = texto;
    el.classList.remove('oculto', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  arrancar() {
    this.tiempo = 0;
    this.juego.jugando = true;
    if (this.def.musica) this.def.musica(this.audio, this.opciones);
    this.fijarEstado('jugando');
  }

  terminarNivel(titulo) {
    this.juego.jugando = false;
    this.detenerAudio();
    const lista = this.ranking();
    let k = 0;
    for (const { j, p } of lista) {
      if (p.puntos > 0) this.total.set(j.token, (this.total.get(j.token) || 0) + (PUNTOS_NIVEL[k++] || 1));
    }
    const ultimo = this.nivel >= this.juegos.length - 1;
    const medallas = ['🥇', '🥈', '🥉'];
    $('tituloResultados').textContent = ultimo ? '🏁 ¡Fin de la maratón!' : titulo || `Fin del nivel ${this.nivel + 1}`;
    $('podio').innerHTML =
      lista
        .map(
          ({ j, p }, i) => `<li style="--c:${j.datos.color}">
            <span class="medalla">${medallas[i] || i + 1}</span>
            <span class="nom">${esc(j.nombre)}${p.detalle ? `<small>${esc(p.detalle)}</small>` : ''}</span>
            <b>${p.puntos}</b><span class="total">★${this.total.get(j.token) || 0}</span></li>`,
        )
        .join('') || '<p class="vacio">Nadie jugó este nivel.</p>';
    $('siguiente').classList.toggle('oculto', ultimo);
    $('proximo').textContent = ultimo ? 'Gracias por jugar 🎉' : `Siguiente: ${this.juegos[this.nivel + 1].nombre}`;
    this.capas('resultados');
    this.fijarEstado('resultados');
    this.marca = performance.now();
    this.pintarRanking();
  }

  siguiente() {
    if (this.nivel < this.juegos.length - 1) this.cargarNivel(this.nivel + 1);
  }

  // el juego ocupa toda la pantalla del televisor o proyector
  pantallaCompleta(si) {
    try {
      if (si && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!si && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch {}
  }

  volverMenu() {
    this.pantallaCompleta(false);
    this.detenerAudio();
    if (this.juego) {
      this.juego.jugando = false;
      if (this.juego.destruir) this.juego.destruir();
    }
    this.juego = null;
    this.def = null;
    this.capas(null);
    this.fijarEstado('menu');
    this.sala.difundir({ t: 'juego', id: null });
    this.sala.olvidarDesconectados();
    this.mostrar('menu');
    this.pintarMenu();
  }

  paso(ahora) {
    const real = Math.max(0, (ahora - this.ultimo) / 1000);
    this.ultimo = ahora;
    if (this.estado === 'menu' || !this.juego) return;
    const pasado = (ahora - this.marca) / 1000;
    if (this.estado === 'intro' && pasado > 4.5) this.empezarCuenta();
    if (this.estado === 'cuenta') {
      const n = 3 - Math.floor(pasado);
      if (n !== this.cuenta) {
        this.cuenta = n;
        if (n > 0) {
          this.mostrarCuenta(n);
          this.audio.sonido.tic(false);
        } else {
          this.mostrarCuenta('¡YA!');
          this.audio.sonido.tic(true);
          this.arrancar();
          setTimeout(() => this.estado === 'jugando' && this.capas(null), 700);
        }
      }
    }
    if (this.estado === 'resultados' && this.nivel < this.juegos.length - 1) {
      const resta = Math.ceil(ESPERA_SIGUIENTE - pasado);
      $('siguiente').textContent = `Siguiente nivel ▶ (${Math.max(0, resta)})`;
      if (resta <= 0) this.siguiente();
    }
    if (this.estado === 'jugando') {
      this.tiempo += Math.min(real, 2);
      this.juego.restante = Math.max(0, this.limite - this.tiempo);
    }
    let resto = Math.min(real, 0.5);
    do {
      const paso = Math.min(0.05, resto);
      this.juego.actualizar(paso);
      resto -= paso;
    } while (resto > 1e-4);
    this.juego.render();
    if (this.estado === 'jugando') {
      const fin = this.juego.terminado && this.juego.terminado();
      if (fin) this.terminarNivel(typeof fin === 'string' ? fin : undefined);
      else if (this.tiempo >= this.limite) this.terminarNivel();
    }
  }
}
