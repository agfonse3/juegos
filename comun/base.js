import { ajustarLienzo, hud, reloj, rotulo, limitar, azar, TINTA } from './dibujo.js?v=2';

export class JuegoBase {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.sonido = audio.sonido;
    this.jugadores = new Map();
    this.textos = [];
    this.particulas = [];
    this.jugando = false;
    this.reloj = 0;
    this.restante = null;
    this.capas = new Map();
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
  }

  ajustar(ancho, alto) {
    Object.assign(this, ajustarLienzo(this.canvas, ancho, alto));
    this.capas.clear();
    if (this.alAjustar) this.alAjustar();
  }

  nuevoJugador() {
    return {};
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#ffffff', activo: true, puntos: 0, visto: 0, x: 0, y: 0, sx: 0, sy: 0, ...this.nuevoJugador(token) };
      this.jugadores.set(token, j);
      Object.assign(j, datos);
      if (this.alEntrar) this.alEntrar(j);
      return j;
    }
    Object.assign(j, datos);
    return j;
  }

  quitar(token) {
    this.jugadores.delete(token);
  }

  activos() {
    return [...this.jugadores.values()].filter((j) => j.activo);
  }

  mensaje(token, m) {
    const j = this.jugadores.get(token);
    if (!j) return;
    j.visto = performance.now();
    if (m.t === 'p' || m.t === 'i') {
      j.x = limitar(Number(m.x) || 0, -1.5, 1.5);
      j.y = limitar(Number(m.y) || 0, -1.5, 1.5);
    }
    if (this.alMensaje) this.alMensaje(j, m);
  }

  suavizar(dt, rapidez = 22) {
    const k = 1 - Math.exp(-dt * rapidez);
    for (const j of this.jugadores.values()) {
      j.sx += (j.x - j.sx) * k;
      j.sy += (j.y - j.sy) * k;
    }
  }

  sumar(j, pts, x, y, k = 'bueno', extra = {}) {
    j.puntos = Math.max(0, Math.round(j.puntos + pts));
    if (x != null) this.texto(x, y, (pts >= 0 ? '+' : '') + Math.round(pts), pts >= 0 ? j.color : '#e84a3c');
    this.enviar(j.token, { t: 'fx', k, puntos: j.puntos, ...extra });
  }

  avisar(j, k, extra = {}) {
    this.enviar(j.token, { t: 'fx', k, puntos: j.puntos, ...extra });
  }

  texto(x, y, txt, color = '#ffffff', vida = 0.9, tam = null) {
    this.textos.push({ x, y, txt, color, vida, max: vida, tam });
  }

  chispas(x, y, color, n = 14, fuerza = 0.5, gravedad = 1) {
    for (let i = 0; i < n && this.particulas.length < 400; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = this.h * fuerza * azar(0.3, 1);
      const vida = azar(0.35, 0.8);
      this.particulas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.h * 0.2 * gravedad, vida, max: vida, color, t: azar(3, 7), g: gravedad });
    }
  }

  actualizarComun(dt) {
    this.reloj += dt;
    for (const p of this.particulas) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += this.h * 1.4 * p.g * dt;
      p.vida -= dt;
    }
    this.particulas = this.particulas.filter((p) => p.vida > 0);
    for (const t of this.textos) {
      t.y -= this.h * 0.06 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
  }

  dibujarComun(c) {
    for (const p of this.particulas) {
      c.globalAlpha = limitar(p.vida / p.max, 0, 1);
      c.fillStyle = p.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 1.5;
      c.beginPath();
      c.rect(p.x - p.t / 2, p.y - p.t / 2, p.t, p.t);
      c.fill();
      c.stroke();
    }
    c.globalAlpha = 1;
    const base = Math.max(14, Math.round(this.h * 0.038));
    for (const t of this.textos) rotulo(c, t.txt, t.x, t.y, { tam: t.tam || base, color: t.color, alfa: limitar((t.vida / t.max) * 2, 0, 1) });
  }

  capa(clave, dibujar) {
    const k = `${clave}:${this.w}x${this.h}`;
    let lienzo = this.capas.get(k);
    if (!lienzo) {
      lienzo = document.createElement('canvas');
      lienzo.width = this.canvas.width;
      lienzo.height = this.canvas.height;
      const c = lienzo.getContext('2d');
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      dibujar(c);
      this.capas.set(k, lienzo);
    }
    return lienzo;
  }

  empezarCuadro() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.textBaseline = 'alphabetic';
    return c;
  }

  marcador(c, izquierda = []) {
    hud(c, this.w, this.h, izquierda, [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  mira(c, j, x, y, r = this.h * 0.04) {
    const fuera = performance.now() - j.visto > 3000;
    c.globalAlpha = fuera ? 0.35 : 1;
    c.lineCap = 'round';
    for (const [ancho, color] of [[7, TINTA], [3.5, j.color]]) {
      c.lineWidth = ancho;
      c.strokeStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        c.moveTo(x + dx * r * 0.45, y + dy * r * 0.45);
        c.lineTo(x + dx * r * 1.35, y + dy * r * 1.35);
      }
      c.stroke();
    }
    rotulo(c, j.nombre, x, y + r * 1.5 + Math.max(12, this.h * 0.022), { tam: Math.max(11, Math.round(this.h * 0.022)), color: j.color });
    c.globalAlpha = 1;
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({ token: j.token, puntos: Math.round(j.puntos), detalle: this.detalle ? this.detalle(j) : '' }));
  }
}

export function figura(c, dibujar, { relleno, borde = TINTA, ancho = 3 } = {}) {
  c.beginPath();
  dibujar(c);
  if (relleno) {
    c.fillStyle = relleno;
    c.fill();
  }
  if (ancho) {
    c.lineWidth = ancho;
    c.strokeStyle = borde;
    c.lineJoin = 'round';
    c.stroke();
  }
}

export { limitar, azar, TINTA, rotulo, reloj };
