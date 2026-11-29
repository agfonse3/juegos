import { compases, duracionCompas, cancionPorId, DIFICULTADES } from './canciones.js?v=2';
import { generarMapa } from './mapa.js?v=2';
import { ajustarLienzo, hud, reloj } from '../../comun/dibujo.js?v=2';

const PROF = 4;
const ANTES = 0.16;
const DESPUES = -0.1;
const VEL_CORTE = 0.9;
const MAX_PARTICULAS = 500;
const SPRITE = 200;

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = limitar(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function enTriangulo(p, a, b, c) {
  const d1 = (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
  const d2 = (p.x - c.x) * (b.y - c.y) - (b.x - c.x) * (p.y - c.y);
  const d3 = (p.x - a.x) * (c.y - a.y) - (c.x - a.x) * (p.y - a.y);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function poligono(ctx, n, r, giro = 0) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = giro + (i / n) * Math.PI * 2;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

export class Juego {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.espadas = new Map();
    this.notas = [];
    this.idx = 0;
    this.activos = [];
    this.mitades = [];
    this.particulas = [];
    this.textos = [];
    this.sprites = new Map();
    this.capa = null;
    this.claveCapa = '';
    this.cancion = null;
    this.lista = [];
    this.compasDur = 2;
    this.duracion = 0;
    this.viaje = 2;
    this.t = 0;
    this.reloj = 0;
    this.temblor = 0;
    this.destello = 0;
    this.colorDestello = '#ff2050';
    this.jugando = false;
    this.alEvento = () => {};
    this.w = 1;
    this.h = 1;
  }

  ajustar(ancho, alto) {
    const { w: cw, h: ch, dpr } = ajustarLienzo(this.canvas, ancho, alto);
    this.w = cw;
    this.h = ch;
    this.dpr = dpr;
    this.cx = cw / 2;
    this.cy = ch * 0.47;
    this.r0 = Math.min(ch, cw * 0.62) * 0.075;
    this.capa = null;
  }

  preparar(cancion, dif, notas = []) {
    this.cancion = cancion;
    this.lista = compases(cancion);
    this.compasDur = duracionCompas(cancion);
    this.duracion = this.lista.length * this.compasDur;
    this.viaje = dif.viaje;
    this.notas = notas;
    this.idx = 0;
    this.activos = [];
    this.mitades = [];
    this.textos = [];
    this.t = 0;
    this.total = notas.filter((n) => n.tipo !== 'mina').length;
    this.capa = null;
    for (const e of this.espadas.values()) {
      e.combo = 0;
      e.maxCombo = 0;
      e.puntos = 0;
      e.cortes = 0;
    }
  }

  espada(token, datos = {}) {
    let e = this.espadas.get(token);
    if (!e) {
      e = { token, nombre: '', color: '#ffffff', x: 0, y: 0, tx: 0, ty: 0, punta: null, previa: null, empu: null, empuPrev: null, estela: [], vel: 0, combo: 0, maxCombo: 0, puntos: 0, cortes: 0, activa: true, visto: 0 };
      this.espadas.set(token, e);
    }
    Object.assign(e, datos);
    return e;
  }

  quitar(token) {
    this.espadas.delete(token);
  }

  apuntar(token, x, y) {
    const e = this.espadas.get(token);
    if (!e) return;
    e.tx = limitar(x, -1.5, 1.5);
    e.ty = limitar(y, -1.5, 1.5);
    e.visto = performance.now();
  }

  colores() {
    return this.cancion ? this.cancion.colores : ['#21f0ff', '#ff2fd6'];
  }

  seccion() {
    if (!this.jugando) return 'pausa';
    const b = Math.floor(this.t / this.compasDur);
    return (this.lista[b] && this.lista[b].seccion) || 'final';
  }

  proyectar(x, y, z) {
    const s = 1 / (1 + z * PROF);
    return { x: this.cx + x * this.w * 0.3 * s, y: this.cy - y * this.h * 0.3 * s, s };
  }

  activas() {
    return [...this.espadas.values()].filter((e) => e.activa);
  }

  actualizar(dt, t) {
    this.reloj += dt;
    if (this.jugando && t != null) this.t = t;

    if (this.jugando) {
      while (this.idx < this.notas.length && this.notas[this.idx].t - this.t <= this.viaje) {
        const n = this.notas[this.idx++];
        const [c1, c2] = this.colores();
        this.activos.push({
          ...n,
          z: 1,
          rot: Math.random() * Math.PI * 2,
          giro: (Math.random() - 0.5) * 3,
          color: n.tipo === 'oro' ? '#ffd84a' : n.tipo === 'mina' ? '#ff2050' : n.x < 0 ? c1 : c2,
          hecho: false,
          fallada: false,
        });
      }
    }
    for (const a of this.activos) {
      a.z = (a.t - this.t) / this.viaje;
      a.rot += a.giro * dt;
    }

    const lista = this.activas();
    const n = lista.length;
    const sep = Math.min(0.22, 0.8 / Math.max(1, n));
    const k = 1 - Math.exp(-dt * 30);
    lista.forEach((e, i) => {
      e.base = { x: this.w * (0.5 + (i - (n - 1) / 2) * sep), y: this.h * 1.1 };
      e.x += (e.tx - e.x) * k;
      e.y += (e.ty - e.y) * k;
      const punta = { x: this.cx + e.x * this.w * 0.42, y: this.cy - e.y * this.h * 0.42 };
      const empu = { x: e.base.x + (punta.x - e.base.x) * 0.4, y: e.base.y + (punta.y - e.base.y) * 0.4 };
      e.punta = punta;
      e.empu = empu;
      if (!e.previa) {
        e.previa = punta;
        e.empuPrev = empu;
      }
      const v = Math.hypot(punta.x - e.previa.x, punta.y - e.previa.y) / Math.max(dt, 1 / 240) / this.h;
      e.vel = Math.max(v, e.vel - dt * 7);
      e.estela.push({ px: punta.x, py: punta.y, ex: empu.x, ey: empu.y, t: this.reloj });
      while (e.estela.length && this.reloj - e.estela[0].t > 0.12) e.estela.shift();
    });

    for (const a of this.activos) {
      if (a.hecho || a.z > ANTES || a.z < DESPUES) continue;
      const p = this.proyectar(a.x, a.y, a.z);
      const r = this.r0 * p.s;
      for (const e of lista) {
        if (!e.punta) continue;
        if (a.tipo === 'mina') {
          if (this.toca(e, p, r * 0.7, false)) {
            this.explotar(a, e, p);
            break;
          }
        } else if (e.vel > VEL_CORTE && this.toca(e, p, r, true)) {
          this.cortar(a, e, p, r);
          break;
        }
      }
    }

    for (const a of this.activos) {
      if (!a.hecho && a.tipo !== 'mina' && a.z < DESPUES) {
        a.hecho = true;
        a.fallada = true;
        this.fallar(a, lista);
      }
    }
    this.activos = this.activos.filter((a) => (!a.hecho || a.fallada) && a.z > -0.2);

    for (const e of lista) {
      e.previa = e.punta;
      e.empuPrev = e.empu;
    }

    const g = this.h * 1.6;
    for (const p of this.particulas) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += g * 0.5 * dt;
      p.vida -= dt;
    }
    this.particulas = this.particulas.filter((p) => p.vida > 0);
    for (const m of this.mitades) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vy += g * dt;
      m.giroAc += m.giro * dt;
      m.vida -= dt;
    }
    this.mitades = this.mitades.filter((m) => m.vida > 0);
    for (const tx of this.textos) {
      tx.y -= this.h * 0.06 * dt;
      tx.vida -= dt;
    }
    this.textos = this.textos.filter((tx) => tx.vida > 0);
    this.temblor *= Math.exp(-dt * 8);
    this.destello = Math.max(0, this.destello - dt * 2.5);
  }

  toca(e, p, r, barrido) {
    if (distSeg(p.x, p.y, e.previa.x, e.previa.y, e.punta.x, e.punta.y) < r) return true;
    if (distSeg(p.x, p.y, e.empu.x, e.empu.y, e.punta.x, e.punta.y) < r * 0.8) return true;
    if (barrido && (enTriangulo(p, e.empuPrev, e.previa, e.punta) || enTriangulo(p, e.empuPrev, e.punta, e.empu))) return true;
    return false;
  }

  cortar(a, e, p, r) {
    a.hecho = true;
    let ang = Math.atan2(e.punta.y - e.previa.y, e.punta.x - e.previa.x);
    if (Math.hypot(e.punta.x - e.previa.x, e.punta.y - e.previa.y) < 2) ang = Math.atan2(e.punta.y - e.empu.y, e.punta.x - e.empu.x);
    const perfecto = Math.abs(a.z) < 0.06;
    const oro = a.tipo === 'oro';
    e.combo++;
    e.maxCombo = Math.max(e.maxCombo, e.combo);
    e.cortes++;
    const mult = Math.min(5, 1 + Math.floor(e.combo / 8));
    const base = (oro ? 300 : 100) + (perfecto ? 50 : 0) + Math.round(limitar((e.vel - VEL_CORTE) / 2, 0, 1) * 30);
    const pts = base * mult;
    e.puntos += pts;

    const sprite = this.sprite(a.tipo, a.color);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const vx = Math.cos(ang) * this.h * 0.35;
    const vy = Math.sin(ang) * this.h * 0.35;
    for (const lado of [-1, 1]) {
      this.mitades.push({
        sprite, x: p.x, y: p.y, tam: r, rot: a.rot, ang, lado, giroAc: 0,
        giro: (Math.random() - 0.5) * 5 + lado * 2,
        vx: vx * 0.5 + nx * lado * this.h * 0.45,
        vy: vy * 0.5 + ny * lado * this.h * 0.45 - this.h * 0.15,
        vida: 0.75, max: 0.75,
      });
    }
    this.chispas(p.x, p.y, a.color, oro ? 40 : 22, ang);
    this.texto(p.x, p.y - r * 1.2, `+${pts}`, a.color, 0.9, Math.round(this.r0 * 0.5));
    if (perfecto) this.texto(p.x, p.y - r * 2.1, '¡PERFECTO!', '#ffffff', 0.7, Math.round(this.r0 * 0.32));
    this.alEvento('corte', e, { puntos: pts, combo: e.combo, oro, perfecto });
  }

  explotar(a, e, p) {
    a.hecho = true;
    e.combo = 0;
    e.puntos = Math.max(0, e.puntos - 150);
    this.chispas(p.x, p.y, '#ff2050', 45, null);
    this.chispas(p.x, p.y, '#ffb020', 20, null);
    this.temblor = 1;
    this.destello = 0.45;
    this.colorDestello = '#ff2050';
    this.texto(p.x, p.y - this.r0, '-150', '#ff4d6d', 0.9, Math.round(this.r0 * 0.5));
    this.alEvento('mina', e, {});
  }

  fallar(a, lista) {
    const p = this.proyectar(a.x, a.y, 0);
    let cercana = null;
    let mejor = Infinity;
    for (const e of lista) {
      if (!e.punta) continue;
      const d = Math.hypot(e.punta.x - p.x, e.punta.y - p.y);
      if (d < mejor) {
        mejor = d;
        cercana = e;
      }
    }
    this.texto(p.x, p.y, 'FALLO', '#9a9ab8', 0.6, Math.round(this.r0 * 0.36));
    if (cercana) {
      cercana.combo = 0;
      this.alEvento('fallo', cercana, {});
    }
  }

  chispas(x, y, color, n, ang) {
    for (let i = 0; i < n && this.particulas.length < MAX_PARTICULAS; i++) {
      const dir = ang == null ? Math.random() * Math.PI * 2 : ang + (Math.random() - 0.5) * 2.4;
      const v = this.h * (0.3 + Math.random() * 1.1);
      const vida = 0.25 + Math.random() * 0.45;
      this.particulas.push({ x, y, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, vida, max: vida, color });
    }
  }

  texto(x, y, txt, color, vida, tam) {
    this.textos.push({ x, y, txt, color, vida, max: vida, tam: Math.max(12, tam) });
  }

  sprite(tipo, color) {
    const clave = tipo + color;
    let sp = this.sprites.get(clave);
    if (sp) return sp;
    sp = document.createElement('canvas');
    sp.width = sp.height = SPRITE;
    const c = sp.getContext('2d');
    const m = SPRITE / 2;
    const rb = m / 1.8;
    c.translate(m, m);
    const glow = c.createRadialGradient(0, 0, rb * 0.4, 0, 0, m);
    glow.addColorStop(0, rgba(color, 0.55));
    glow.addColorStop(1, rgba(color, 0));
    c.fillStyle = glow;
    c.fillRect(-m, -m, SPRITE, SPRITE);
    c.lineJoin = 'round';
    if (tipo === 'brillo') {
      const centro = c.createRadialGradient(0, 0, 0, 0, 0, rb * 0.5);
      centro.addColorStop(0, 'rgba(255,255,255,0.9)');
      centro.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = centro;
      c.fillRect(-m, -m, SPRITE, SPRITE);
    } else if (tipo === 'mina') {
      c.fillStyle = '#ff2050';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.beginPath();
        c.moveTo(Math.cos(a - 0.25) * rb * 0.6, Math.sin(a - 0.25) * rb * 0.6);
        c.lineTo(Math.cos(a) * rb * 1.05, Math.sin(a) * rb * 1.05);
        c.lineTo(Math.cos(a + 0.25) * rb * 0.6, Math.sin(a + 0.25) * rb * 0.6);
        c.fill();
      }
      c.beginPath();
      c.arc(0, 0, rb * 0.68, 0, Math.PI * 2);
      c.fillStyle = '#1c0010';
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = '#ff4d6d';
      c.stroke();
      const nucleo = c.createRadialGradient(0, 0, 0, 0, 0, rb * 0.35);
      nucleo.addColorStop(0, '#ffffff');
      nucleo.addColorStop(0.4, '#ff4d6d');
      nucleo.addColorStop(1, 'rgba(255,32,80,0)');
      c.fillStyle = nucleo;
      c.beginPath();
      c.arc(0, 0, rb * 0.35, 0, Math.PI * 2);
      c.fill();
    } else {
      const lados = tipo === 'oro' ? 12 : 6;
      if (tipo === 'oro') {
        c.beginPath();
        for (let i = 0; i < lados; i++) {
          const a = (i / lados) * Math.PI * 2 - Math.PI / 2;
          const rr = i % 2 ? rb * 0.6 : rb;
          c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
        }
        c.closePath();
      } else {
        poligono(c, 6, rb, Math.PI / 6);
      }
      const relleno = c.createRadialGradient(-rb * 0.3, -rb * 0.35, rb * 0.05, 0, 0, rb);
      relleno.addColorStop(0, '#ffffff');
      relleno.addColorStop(0.35, color);
      relleno.addColorStop(1, rgba(color, 0.55));
      c.fillStyle = relleno;
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = '#ffffff';
      c.stroke();
      if (tipo !== 'oro') {
        c.lineWidth = 2;
        c.strokeStyle = 'rgba(255,255,255,0.45)';
        poligono(c, 6, rb * 0.5, Math.PI / 6);
        c.stroke();
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
          c.moveTo(Math.cos(a) * rb * 0.5, Math.sin(a) * rb * 0.5);
          c.lineTo(Math.cos(a) * rb, Math.sin(a) * rb);
        }
        c.stroke();
      }
    }
    this.sprites.set(clave, sp);
    return sp;
  }

  brillo(color) {
    return this.sprite('brillo', color);
  }

  asegurarCapa() {
    const clave = `${this.w}x${this.h}:${this.dpr}:${this.cancion ? this.cancion.id : ''}`;
    if (this.capa && this.claveCapa === clave) return;
    const capa = document.createElement('canvas');
    capa.width = this.canvas.width;
    capa.height = this.canvas.height;
    const c = capa.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const [c1, c2] = this.colores();
    const fondo = c.createLinearGradient(0, 0, 0, this.h);
    fondo.addColorStop(0, '#04010c');
    fondo.addColorStop(0.5, '#0b0320');
    fondo.addColorStop(1, '#14052c');
    c.fillStyle = fondo;
    c.fillRect(0, 0, this.w, this.h);
    const halo = c.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, this.h * 0.7);
    halo.addColorStop(0, rgba(c1, 0.25));
    halo.addColorStop(0.5, rgba(c2, 0.07));
    halo.addColorStop(1, rgba(c2, 0));
    c.fillStyle = halo;
    c.fillRect(0, 0, this.w, this.h);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 140; i++) {
      const s = Math.random() * 1.6 + 0.3;
      c.globalAlpha = Math.random() * 0.5 + 0.1;
      c.fillRect(Math.random() * this.w, Math.random() * this.h, s, s);
    }
    c.globalAlpha = 1;
    c.lineWidth = 1.5;
    const destinos = [];
    for (let i = 0; i <= 10; i++) destinos.push([(this.w * i) / 10, this.h]);
    for (let i = 0; i <= 10; i++) destinos.push([(this.w * i) / 10, 0]);
    for (const [x, y] of destinos) {
      const g = c.createLinearGradient(this.cx, this.cy, x, y);
      g.addColorStop(0, rgba(c1, 0));
      g.addColorStop(1, rgba(y > this.cy ? c1 : c2, 0.35));
      c.strokeStyle = g;
      c.beginPath();
      c.moveTo(this.cx, this.cy);
      c.lineTo(x, y);
      c.stroke();
    }
    this.capa = capa;
    this.claveCapa = clave;
  }

  pulso() {
    const sec = this.seccion();
    if (!this.jugando || !this.cancion) return 0.15 + 0.15 * Math.exp(-((this.reloj * 1.2) % 1) * 4);
    const beat = 60 / this.cancion.bpm;
    const frac = (((this.t / beat) % 1) + 1) % 1;
    return Math.exp(-frac * 5) * (sec === 'pausa' ? 0.25 : sec === 'intro' || sec === 'final' ? 0.6 : 1);
  }

  fase() {
    if (!this.jugando || !this.cancion) return this.reloj * 0.6;
    return this.t / (60 / this.cancion.bpm);
  }

  linea(c, x1, y1, x2, y2, color, ancho, alfa) {
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (const [w, a] of [[ancho * 4, 0.12], [ancho * 2, 0.28], [ancho, 1]]) {
      c.globalAlpha = alfa * a;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    this.asegurarCapa();
    c.fillStyle = '#04010c';
    c.fillRect(0, 0, this.w, this.h);
    c.save();
    if (this.temblor > 0.02) c.translate((Math.random() - 0.5) * this.temblor * 16, (Math.random() - 0.5) * this.temblor * 16);
    c.drawImage(this.capa, 0, 0, this.w, this.h);
    const pulso = this.pulso();
    const sec = this.seccion();
    c.globalCompositeOperation = 'lighter';
    this.dibujarTunel(c, pulso);
    if (sec === 'drop' || sec === 'sube') this.dibujarLaseres(c, pulso, sec === 'drop' ? 1 : 0.45);
    if (sec === 'drop') {
      c.globalAlpha = 0.07 * pulso;
      c.fillStyle = this.colores()[1];
      c.fillRect(0, 0, this.w, this.h);
    }
    c.globalCompositeOperation = 'source-over';
    this.dibujarObjetos(c);
    this.dibujarMitades(c);
    this.dibujarEspadas(c);
    c.globalCompositeOperation = 'lighter';
    this.dibujarParticulas(c);
    c.globalCompositeOperation = 'source-over';
    this.dibujarTextos(c);
    c.restore();
    this.dibujarHud(c);
    if (this.destello > 0) {
      c.globalAlpha = this.destello * 0.5;
      c.fillStyle = this.colorDestello;
      c.fillRect(0, 0, this.w, this.h);
      c.globalAlpha = 1;
    }
  }

  dibujarTunel(c, pulso) {
    const [c1, c2] = this.colores();
    const N = 12;
    const fondo = 2.4;
    const f = this.fase();
    const fr = ((f % 1) + 1) % 1;
    const fi = Math.floor(f);
    for (let k = 0; k < N; k++) {
      const z = ((k + 1 - fr) / N) * fondo;
      const s = 1 / (1 + z * PROF);
      const hw = this.w * 0.62 * s;
      const hh = this.h * 0.62 * s;
      c.globalAlpha = limitar((fondo - z) / 1.2, 0, 1) * (0.16 + pulso * 0.4);
      c.strokeStyle = (((k - fi) % 2) + 2) % 2 ? c1 : c2;
      c.lineWidth = 1 + 4 * s;
      c.strokeRect(this.cx - hw, this.cy - hh, hw * 2, hh * 2);
    }
    c.globalAlpha = 1;
  }

  dibujarLaseres(c, pulso, fuerza) {
    const [c1, c2] = this.colores();
    const origenes = [[0, this.h], [this.w, this.h], [0, 0], [this.w, 0]];
    origenes.forEach(([x, y], i) => {
      const a = Math.sin(this.reloj * 0.8 + i * 1.7);
      const tx = this.cx + a * this.w * 0.45;
      const ty = this.cy + Math.cos(this.reloj * 0.6 + i) * this.h * 0.2;
      this.linea(c, x, y, tx, ty, i % 2 ? c1 : c2, 2.5, (0.25 + pulso * 0.5) * fuerza);
    });
    c.globalAlpha = 1;
  }

  dibujarObjetos(c) {
    for (let i = this.activos.length - 1; i >= 0; i--) {
      const a = this.activos[i];
      if (a.z > 1.05) continue;
      const p = this.proyectar(a.x, a.y, a.z);
      const r = this.r0 * p.s;
      let alfa = limitar((1 - a.z) / 0.15, 0, 1);
      if (a.fallada) alfa *= limitar((a.z + 0.2) / 0.1, 0, 1) * 0.4;
      if (!a.hecho && a.z < 0.55 && a.z > 0) {
        const q = this.proyectar(a.x, a.y, 0);
        c.globalAlpha = (1 - a.z / 0.55) * 0.35;
        c.strokeStyle = a.color;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(q.x, q.y, this.r0 * 1.05, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = alfa;
      const sp = this.sprite(a.tipo, a.color);
      let tam = r * 1.8;
      if (a.tipo === 'mina') tam *= 1 + Math.sin(this.reloj * 10) * 0.06;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(a.rot);
      c.drawImage(sp, -tam, -tam, tam * 2, tam * 2);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  dibujarMitades(c) {
    for (const m of this.mitades) {
      c.save();
      c.globalAlpha = limitar((m.vida / m.max) * 1.6, 0, 1);
      c.translate(m.x, m.y);
      c.rotate(m.ang + m.giroAc);
      const big = m.tam * 2;
      c.beginPath();
      if (m.lado < 0) c.rect(-big, -big, big * 2, big);
      else c.rect(-big, 0, big * 2, big);
      c.clip();
      c.rotate(m.rot - m.ang);
      const tam = m.tam * 1.8;
      c.drawImage(m.sprite, -tam, -tam, tam * 2, tam * 2);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  dibujarEspadas(c) {
    const ahora = performance.now();
    for (const e of this.activas()) {
      if (!e.punta) continue;
      const alfa = ahora - e.visto > 2500 ? 0.3 : 1;
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = e.color;
      for (let i = 1; i < e.estela.length; i++) {
        const a = e.estela[i - 1];
        const b = e.estela[i];
        c.globalAlpha = 0.22 * (i / e.estela.length) * alfa;
        c.beginPath();
        c.moveTo(a.ex, a.ey);
        c.lineTo(a.px, a.py);
        c.lineTo(b.px, b.py);
        c.lineTo(b.ex, b.ey);
        c.closePath();
        c.fill();
      }
      this.linea(c, e.empu.x, e.empu.y, e.punta.x, e.punta.y, e.color, Math.max(4, this.h * 0.008), alfa);
      c.globalAlpha = alfa;
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(2, this.h * 0.003);
      c.beginPath();
      c.moveTo(e.empu.x, e.empu.y);
      c.lineTo(e.punta.x, e.punta.y);
      c.stroke();
      const tb = this.h * 0.05;
      c.drawImage(this.brillo(e.color), e.punta.x - tb, e.punta.y - tb, tb * 2, tb * 2);
      c.globalCompositeOperation = 'source-over';

      const dx = e.punta.x - e.empu.x;
      const dy = e.punta.y - e.empu.y;
      const l = Math.hypot(dx, dy) || 1;
      const mx = e.empu.x - (dx / l) * this.h * 0.09;
      const my = e.empu.y - (dy / l) * this.h * 0.09;
      c.globalAlpha = alfa;
      c.lineCap = 'round';
      c.strokeStyle = '#2b2b3d';
      c.lineWidth = this.h * 0.018;
      c.beginPath();
      c.moveTo(mx, my);
      c.lineTo(e.empu.x, e.empu.y);
      c.stroke();
      c.strokeStyle = e.color;
      c.lineWidth = this.h * 0.024;
      c.beginPath();
      c.moveTo(e.empu.x - (dx / l) * 3, e.empu.y - (dy / l) * 3);
      c.lineTo(e.empu.x + (dx / l) * 3, e.empu.y + (dy / l) * 3);
      c.stroke();

      const fs = Math.max(12, Math.round(this.h * 0.022));
      c.font = `700 ${fs}px Bungee, sans-serif`;
      c.textAlign = 'center';
      c.fillStyle = e.color;
      const ly = Math.min(this.h - fs * 2.2, my + fs * 1.4);
      c.fillText(e.nombre, mx, ly);
      if (e.combo > 1) {
        c.fillStyle = '#ffffff';
        c.fillText(`x${Math.min(5, 1 + Math.floor(e.combo / 8))} · ${e.combo}`, mx, ly + fs * 1.2);
      }
    }
    c.globalAlpha = 1;
  }

  dibujarParticulas(c) {
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (const p of this.particulas) {
      c.globalAlpha = limitar(p.vida / p.max, 0, 1);
      c.strokeStyle = p.color;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  dibujarTextos(c) {
    c.textAlign = 'center';
    for (const t of this.textos) {
      c.globalAlpha = limitar((t.vida / t.max) * 2, 0, 1);
      c.font = `900 ${t.tam}px Bungee, sans-serif`;
      c.fillStyle = t.color;
      c.fillText(t.txt, t.x, t.y);
    }
    c.globalAlpha = 1;
  }

  dibujarHud(c) {
    if (!this.cancion) return;
    const resto = this.restante != null ? this.restante : this.duracion - this.t;
    hud(c, this.w, this.h, [`♪ ${this.cancion.nombre}`], [`⏱ ${reloj(resto)}`], { fondo: '#fffaf0' });
  }
}

const CANCION_POR_DIF = { facil: 'pulso', normal: 'ciudad', dificil: 'turbo' };

class NivelCorte {
  constructor(canvas, audio) {
    this.juego = new Juego(canvas);
    this.audio = audio;
    this.juego.alEvento = (tipo, e, d) => this.evento(tipo, e, d);
  }

  get jugando() {
    return this.juego.jugando;
  }

  set jugando(v) {
    this.juego.jugando = v;
  }

  set restante(v) {
    this.juego.restante = v;
  }

  ajustar(ancho, alto) {
    this.juego.ajustar(ancho, alto);
  }

  preparar(opc) {
    const cancion = cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad');
    const dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.juego.preparar(cancion, dif, generarMapa(cancion, dif, Math.max(1, this.juego.espadas.size)));
  }

  jugador(token, d) {
    const e = this.juego.espada(token);
    if (d.nombre != null) e.nombre = d.nombre;
    if (d.color) e.color = d.color;
    if (d.activo != null) e.activa = d.activo;
    if (d.activo) e.visto = performance.now();
  }

  quitar(token) {
    this.juego.quitar(token);
  }

  mensaje(token, m) {
    if (m.t === 'p') this.juego.apuntar(token, Number(m.x) || 0, Number(m.y) || 0);
  }

  demo(k) {
    this.juego.apuntar('demo1', Math.sin(k * 0.35) * 0.9, Math.cos(k * 0.21) * 0.4);
    this.juego.apuntar('demo2', Math.cos(k * 0.3) * 0.8, Math.sin(k * 0.17) * 0.5);
  }

  actualizar(dt) {
    this.juego.actualizar(dt, this.juego.jugando ? this.audio.techno.tiempo() : null);
  }

  render() {
    this.juego.render();
  }

  puntajes() {
    return [...this.juego.espadas.values()].map((e) => ({ token: e.token, puntos: e.puntos, detalle: `racha máx. ${e.maxCombo} · ${e.cortes} cortes` }));
  }

  evento(tipo, e, d) {
    const t = this.audio.techno;
    if (tipo === 'corte') {
      t.corte(d.combo, d.oro);
      this.enviar(e.token, { t: 'fx', k: 'bueno', puntos: e.puntos });
    } else if (tipo === 'mina') {
      t.mina();
      this.enviar(e.token, { t: 'fx', k: 'malo', puntos: e.puntos });
    } else {
      t.fallo();
      this.enviar(e.token, { t: 'fx', k: 'fallo', puntos: e.puntos });
    }
  }
}

export default {
  id: 'corte',
  nombre: 'Corte Neón',
  color: '#8a4fd6',
  resumen: 'Corta cristales al ritmo de la música techno.',
  como: 'Sostén el celular como el mango de una espada y muévelo rápido a través de los cristales. Esquiva las minas rojas.',
  control: { tipo: 'apuntar', clave: 'espada', titulo: '⚔️ CENTRAR', ayuda: 'Apunta la espada al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new NivelCorte(canvas, audio),
  musica: (audio, opc) => audio.techno.tocar(cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad')),
};
