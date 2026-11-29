import { Sala } from './sala.js?v=1';
import { guardado } from './cargar.js?v=1';

const COLORES = ['#21f0ff', '#ff2fd6', '#ffd400', '#5dff7a', '#ff7b2f', '#9d7bff', '#ff4d6d', '#2fa8ff'];
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);
export const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export class Partida {
  constructor({ prefijo, juego, sonido, opciones = [], duracion = () => null, max = 8, colores = COLORES, qrColor = '#14052c', alEmpezar = () => {}, alTerminar = () => {} }) {
    this.prefijo = prefijo;
    this.juego = juego;
    this.sonido = sonido;
    this.grupos = opciones;
    this.duracion = duracion;
    this.colores = colores;
    this.alEmpezar = alEmpezar;
    this.alTerminar = alTerminar;
    this.estado = 'menu';
    this.cuenta = 0;
    this.inicioCuenta = 0;
    this.tiempo = 0;
    this.limite = null;
    this.pendiente = false;
    this.ultimo = performance.now();
    this.opciones = {};
    for (const g of opciones) {
      const guardada = guardado.leer(prefijo + g.id);
      this.opciones[g.id] = g.valores.some((v) => String(v.id) === guardada) ? g.valores.find((v) => String(v.id) === guardada).id : g.porDefecto;
    }

    this.sala = new Sala({ prefijo, max, bienvenida: (j) => ({ color: j.datos.color, estado: this.estado }) });
    juego.enviar = (token, msg) => {
      this.sala.enviar(this.sala.jugadores.get(token), msg);
      this.pendiente = true;
    };
    juego.difundir = (msg) => this.sala.difundir(msg);

    this.sala.on('estado', (texto, tipo) => {
      for (const el of $$('.estadoRed')) {
        el.textContent = texto;
        el.className = 'estado estadoRed ' + tipo;
      }
    });
    this.sala.on('codigo', (codigo, url) => {
      for (const el of $$('.codigoSala')) el.textContent = codigo;
      for (const a of $$('.enlaceControl')) a.href = url;
      for (const el of $$('[data-qr]')) this.sala.dibujarQr(el, qrColor);
    });
    this.sala.on('nuevo', (j) => {
      const usados = new Set([...this.sala.jugadores.values()].map((x) => x.datos.color));
      j.datos.color = this.colores.find((c) => !usados.has(c)) || this.colores[this.sala.jugadores.size % this.colores.length];
    });
    this.sala.on('entra', (j) => {
      juego.jugador(j.token, { nombre: j.nombre, color: j.datos.color, activo: true });
      this.pintarJugadores();
      if (this.estado === 'esperando') {
        $('espera').classList.add('hidden');
        this.empezarCuenta();
      }
    });
    this.sala.on('sale', (j) => {
      juego.jugador(j.token, { activo: false });
      this.pintarJugadores();
    });
    this.sala.on('olvidado', (j) => juego.quitar(j.token));
    this.sala.on('nombre', (j) => {
      juego.jugador(j.token, { nombre: j.nombre });
      this.pintarJugadores();
    });
    this.sala.on('mensaje', (j, m) => juego.mensaje(j.token, m));

    this.pintarOpciones();
    $('opciones').addEventListener('click', (e) => {
      const b = e.target.closest('[data-grupo]');
      if (!b) return;
      const g = this.grupos.find((x) => x.id === b.dataset.grupo);
      const v = g.valores.find((x) => String(x.id) === b.dataset.valor);
      this.opciones[g.id] = v.id;
      guardado.escribir(prefijo + g.id, String(v.id));
      this.pintarOpciones();
    });
    $('empezar').addEventListener('click', () => this.empezar());
    $('otraVez').addEventListener('click', () => this.nuevaRonda());
    $('aMenu').addEventListener('click', () => this.volverMenu());
    $('salir').addEventListener('click', () => this.volverMenu());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('juego').classList.contains('hidden')) this.volverMenu();
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) b.blur();
    });
    setInterval(() => {
      if (this.pendiente) this.pintarJugadores();
    }, 300);
    setInterval(() => {
      const ahora = performance.now();
      if (ahora - this.ultimo > 250) this.paso(ahora);
    }, 50);

    this.pintarJugadores();
    this.sala.iniciar();
    const cuadro = (ahora) => {
      this.paso(ahora);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }

  pintarOpciones() {
    $('opciones').innerHTML = this.grupos
      .map(
        (g, i) => `<h2><span class="paso">${i + 1}</span> ${esc(g.titulo)}</h2>
        <div class="opciones">${g.valores
          .map(
            (v) => `<button class="opcion${v.id === this.opciones[g.id] ? ' activa' : ''}" data-grupo="${g.id}" data-valor="${v.id}">
              <b>${esc(v.nombre)}</b>${v.detalle ? `<small>${esc(v.detalle)}</small>` : ''}</button>`,
          )
          .join('')}</div>`,
      )
      .join('');
  }

  ranking() {
    const datos = new Map(this.juego.puntajes().map((p) => [p.token, p]));
    return [...this.sala.jugadores.values()]
      .map((j) => ({ j, p: datos.get(j.token) || { puntos: 0, detalle: '' } }))
      .sort((a, b) => b.p.puntos - a.p.puntos);
  }

  pintarJugadores() {
    this.pendiente = false;
    const lista = this.ranking();
    $('jugadores').innerHTML = lista.length
      ? lista
          .map(
            ({ j, p }, i) => `<li class="${j.conectado ? '' : 'fuera'}" style="--c:${j.datos.color}">
              <span class="pos">${i + 1}</span><span class="nom">${esc(j.nombre)}</span>
              ${p.extra ? `<span class="extra">${esc(p.extra)}</span>` : ''}<b>${p.puntos}</b></li>`,
          )
          .join('')
      : '<p class="vacio">Nadie todavía. ¡Escanea el QR!</p>';
  }

  fijarEstado(estado) {
    this.estado = estado;
    const lista = this.ranking();
    this.sala.difundir((j) => ({ t: 'estado', estado, puesto: lista.findIndex((x) => x.j === j) + 1 }));
  }

  mostrar(nombre) {
    $('menu').classList.toggle('hidden', nombre !== 'menu');
    $('juego').classList.toggle('hidden', nombre !== 'juego');
  }

  async empezar() {
    this.sonido.desbloquear();
    try {
      await document.fonts.ready;
    } catch {}
    this.mostrar('juego');
    this.juego.ajustar();
    this.nuevaRonda();
  }

  nuevaRonda() {
    $('resultados').classList.add('hidden');
    this.alTerminar(this.opciones);
    this.juego.jugando = false;
    this.juego.preparar(this.opciones);
    this.limite = this.duracion(this.opciones);
    this.juego.restante = this.limite;
    this.pintarJugadores();
    if (this.sala.conectados().length) {
      $('espera').classList.add('hidden');
      this.empezarCuenta();
    } else {
      $('espera').classList.remove('hidden');
      this.fijarEstado('esperando');
    }
  }

  empezarCuenta() {
    this.fijarEstado('cuenta');
    this.cuenta = 4;
    this.inicioCuenta = performance.now();
  }

  mostrarCuenta(texto) {
    const el = $('cuenta');
    el.textContent = texto;
    el.classList.remove('hidden', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  arrancar() {
    this.tiempo = 0;
    this.juego.jugando = true;
    this.alEmpezar(this.opciones);
    this.fijarEstado('jugando');
  }

  terminar(titulo = '🏆 Resultados') {
    this.juego.jugando = false;
    this.alTerminar(this.opciones);
    this.fijarEstado('resultados');
    const medallas = ['🥇', '🥈', '🥉'];
    $('tituloResultados').textContent = titulo;
    $('podio').innerHTML =
      this.ranking()
        .map(
          ({ j, p }, i) => `<li style="--c:${j.datos.color}">
            <span class="medalla">${medallas[i] || i + 1}</span>
            <span class="nom">${esc(j.nombre)}${p.detalle ? `<br><small>${esc(p.detalle)}</small>` : ''}</span>
            <b>${p.puntos}</b></li>`,
        )
        .join('') || '<p class="vacio">Nadie jugó esta vez.</p>';
    $('resultados').classList.remove('hidden');
  }

  volverMenu() {
    this.juego.jugando = false;
    this.alTerminar(this.opciones);
    $('espera').classList.add('hidden');
    $('cuenta').classList.add('hidden');
    $('resultados').classList.add('hidden');
    this.fijarEstado('menu');
    this.sala.olvidarDesconectados();
    this.mostrar('menu');
    this.pintarJugadores();
  }

  paso(ahora) {
    const real = Math.max(0, (ahora - this.ultimo) / 1000);
    const dt = Math.min(0.05, real);
    this.ultimo = ahora;
    if (this.estado === 'menu') return;
    if (this.estado === 'cuenta') {
      const n = 3 - Math.floor((ahora - this.inicioCuenta) / 1000);
      if (n !== this.cuenta) {
        this.cuenta = n;
        if (n > 0) {
          this.mostrarCuenta(n);
          this.sonido.tic(false);
        } else {
          this.mostrarCuenta('¡YA!');
          this.sonido.tic(true);
          this.arrancar();
          setTimeout(() => $('cuenta').classList.add('hidden'), 700);
        }
      }
    }
    if (this.estado === 'jugando') {
      this.tiempo += Math.min(real, 2);
      if (this.limite) this.juego.restante = Math.max(0, this.limite - this.tiempo);
    }
    this.juego.actualizar(dt);
    this.juego.render();
    if (this.estado === 'jugando') {
      const fin = this.juego.terminado && this.juego.terminado();
      if (fin) this.terminar(typeof fin === 'string' ? fin : undefined);
      else if (this.limite && this.tiempo >= this.limite) this.terminar();
    }
  }
}

export function ajustarLienzo(canvas, maxPixeles = 2.4e6) {
  const p = canvas.parentElement;
  const w = Math.max(1, p.clientWidth);
  const h = Math.max(1, p.clientHeight);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (w * h * dpr * dpr > maxPixeles) dpr = Math.sqrt(maxPixeles / (w * h));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  return { w, h, dpr };
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
