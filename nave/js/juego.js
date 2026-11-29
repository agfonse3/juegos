import { ajustarLienzo, rgba, hud, reloj, rotulo, mezclar, TINTA } from '../../comun/dibujo.js?v=2';
import { compases, duracionCompas, cancionPorId } from '../../corte/js/canciones.js?v=2';

const CANCION_POR_DIF = { facil: 'pulso', normal: 'ciudad', dificil: 'turbo' };

const PROF = 4;
const INTENSIDAD = { intro: 0.4, sube: 0.6, drop: 1, pausa: 0.35, final: 0.3 };
export const DIFICULTADES = {
  facil: { id: 'facil', viaje: 2.6, cada: 2, rocas: 0, mover: 0.35 },
  normal: { id: 'normal', viaje: 2.2, cada: 1, rocas: 0.12, mover: 0.45 },
  dificil: { id: 'dificil', viaje: 1.8, cada: 1, rocas: 0.22, mover: 0.6 },
};

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);

export function generarRuta(cancion, dif) {
  const lista = compases(cancion);
  const beat = 60 / cancion.bpm;
  const cosas = [];
  let x = 0;
  let y = 0;
  let ultimo = -10;
  for (let b = 2; b < lista.length - 2; b++) {
    const sec = lista[b].seccion;
    const intens = INTENSIDAD[sec];
    for (let k = 0; k < 4; k++) {
      const t = (b * 4 + k) * beat;
      const paso = sec === 'drop' ? dif.cada : dif.cada * 2;
      if (k % paso !== 0 || Math.random() > 0.55 + intens * 0.45 || t - ultimo < 0.35) {
        if (dif.rocas && intens > 0.5 && Math.random() < dif.rocas) {
          const lado = x > 0 ? -1 : 1;
          cosas.push({ t, x: limitar(x + lado * azar(0.6, 1), -0.9, 0.9), y: azar(-0.6, 0.6), tipo: 'roca' });
        }
        continue;
      }
      const lejos = Math.min(1, (t - ultimo) / 0.6);
      x = limitar(x + azar(-1, 1) * dif.mover * lejos * 1.6, -0.85, 0.85);
      y = limitar(y + azar(-1, 1) * dif.mover * lejos, -0.6, 0.6);
      cosas.push({ t, x, y, tipo: Math.random() < 0.07 ? 'oro' : 'aro' });
      ultimo = t;
    }
  }
  return cosas.sort((a, b) => a.t - b.t);
}

export class JuegoNave {
  constructor(canvas, musica) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.musica = musica;
    this.jugadores = new Map();
    this.cosas = [];
    this.activos = [];
    this.chispas = [];
    this.textos = [];
    this.estrellas = [];
    this.idx = 0;
    this.t = 0;
    this.reloj = 0;
    this.jugando = false;
    this.cancion = null;
    this.viaje = 2.2;
    this.temblor = 0;
    this.restante = null;
    for (let i = 0; i < 260; i++) this.estrellas.push({ x: azar(-1, 1), y: azar(-1, 1), z: Math.random() * 3 });
  }

  ajustar(ancho, alto) {
    Object.assign(this, ajustarLienzo(this.canvas, ancho, alto));
    this.cx = this.w / 2;
    this.cy = this.h * 0.5;
    this.r0 = Math.min(this.h, this.w * 0.6) * 0.17;
  }

  preparar(opc) {
    const cancion = cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad');
    this.cancion = cancion;
    this.fondo = null;
    const dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.viaje = dif.viaje;
    this.cosas = generarRuta(cancion, dif);
    this.lista = compases(cancion);
    this.compasDur = duracionCompas(cancion);
    this.idx = 0;
    this.activos = [];
    this.chispas = [];
    this.textos = [];
    this.t = 0;
    this.total = this.cosas.filter((c) => c.tipo !== 'roca').length;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, racha: 0, mejor: 0, aros: 0 });
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#fff', activo: true, tx: 0, ty: 0, x: 0, y: 0, vx: 0, puntos: 0, racha: 0, mejor: 0, aros: 0, visto: 0, golpe: 0 };
      this.jugadores.set(token, j);
    }
    Object.assign(j, datos);
    return j;
  }

  quitar(token) {
    this.jugadores.delete(token);
  }

  mensaje(token, m) {
    const j = this.jugadores.get(token);
    if (!j || m.t !== 'p') return;
    j.visto = performance.now();
    j.tx = limitar((Number(m.x) || 0) * 1.1, -1.1, 1.1);
    j.ty = limitar((Number(m.y) || 0) * 1.1, -1, 1);
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({
      token: j.token,
      puntos: j.puntos,
      extra: j.racha > 1 ? `racha ${j.racha}` : '',
      detalle: `${j.aros} aros · mejor racha ${j.mejor} · ${this.total ? Math.round((j.aros / this.total) * 100) : 0}%`,
    }));
  }

  proyectar(x, y, z) {
    const s = 1 / (1 + z * PROF);
    return { x: this.cx + x * this.w * 0.36 * s, y: this.cy - y * this.h * 0.36 * s, s };
  }

  seccion() {
    if (!this.jugando || !this.cancion) return 'pausa';
    const b = Math.floor(this.t / this.compasDur);
    return (this.lista[b] && this.lista[b].seccion) || 'final';
  }

  actualizar(dt) {
    this.reloj += dt;
    if (this.jugando) this.t = this.musica.tiempo();
    const k = 1 - Math.exp(-dt * 10);
    for (const j of this.jugadores.values()) {
      const nx = j.x + (j.tx - j.x) * k;
      j.vx = (nx - j.x) / Math.max(dt, 1e-3);
      j.x = nx;
      j.y += (j.ty - j.y) * k;
      j.golpe = Math.max(0, j.golpe - dt);
    }
    if (this.jugando) {
      while (this.idx < this.cosas.length && this.cosas[this.idx].t - this.t <= this.viaje) {
        this.activos.push({ ...this.cosas[this.idx++], hecho: false, giro: Math.random() * 6 });
      }
    }
    const naves = [...this.jugadores.values()].filter((j) => j.activo);
    for (const a of this.activos) {
      a.z = (a.t - this.t) / this.viaje;
      a.giro += dt;
      if (a.hecho || a.z > 0) continue;
      a.hecho = true;
      if (a.tipo === 'roca') {
        for (const j of naves) {
          if (Math.hypot(j.x - a.x, j.y - a.y) < 0.28 && j.golpe <= 0) {
            j.golpe = 1;
            j.racha = 0;
            j.puntos = Math.max(0, j.puntos - 100);
            this.temblor = 1;
            this.explosion(a, '#ff7b2f');
            this.musica.mina();
            this.enviar(j.token, { t: 'fx', k: 'roca', puntos: j.puntos });
          }
        }
        continue;
      }
      let alguno = false;
      for (const j of naves) {
        if (Math.hypot((j.x - a.x) * 1.0, (j.y - a.y) * 1.25) < 0.42) {
          alguno = true;
          j.racha++;
          j.mejor = Math.max(j.mejor, j.racha);
          j.aros++;
          const pts = (a.tipo === 'oro' ? 300 : 100) * Math.min(5, 1 + Math.floor(j.racha / 8));
          j.puntos += pts;
          const p = this.proyectar(j.x, j.y, 0);
          this.textos.push({ x: p.x, y: p.y - this.r0 * 0.6, txt: `+${pts}`, color: j.color, vida: 0.8 });
          this.enviar(j.token, { t: 'fx', k: 'aro', puntos: j.puntos, racha: j.racha });
        } else if (j.racha) {
          j.racha = 0;
          this.enviar(j.token, { t: 'fx', k: 'fallo', puntos: j.puntos });
        }
      }
      if (alguno) {
        const mejor = Math.max(...naves.map((j) => j.racha));
        this.musica.corte(mejor, a.tipo === 'oro');
        this.explosion(a, a.tipo === 'oro' ? '#ffd84a' : this.colores()[0]);
      }
      a.paso = alguno;
    }
    this.activos = this.activos.filter((a) => a.z > -0.18);
    const vel = this.jugando ? 1.2 + (this.seccion() === 'drop' ? 0.8 : 0) : 0.4;
    for (const e of this.estrellas) {
      e.z -= dt * vel;
      if (e.z <= 0.02) {
        e.z = 3;
        e.x = azar(-1, 1);
        e.y = azar(-1, 1);
      }
    }
    for (const c of this.chispas) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vida -= dt;
    }
    this.chispas = this.chispas.filter((c) => c.vida > 0);
    for (const t of this.textos) {
      t.y -= this.h * 0.05 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
    this.temblor *= Math.exp(-dt * 7);
  }

  explosion(a, color) {
    const p = this.proyectar(a.x, a.y, 0);
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const v = this.h * azar(0.3, 1);
      this.chispas.push({ x: p.x, y: p.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vida: azar(0.3, 0.6), color });
    }
  }

  colores() {
    return this.cancion ? this.cancion.colores : ['#9d7bff', '#21f0ff'];
  }

  pulso() {
    if (!this.jugando || !this.cancion) return 0.2;
    const beat = 60 / this.cancion.bpm;
    const f = (((this.t / beat) % 1) + 1) % 1;
    return Math.exp(-f * 5) * (this.seccion() === 'pausa' ? 0.3 : 1);
  }

  modelo(j) {
    let h = 0;
    for (const ch of j.token) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return Math.abs(h) % 3;
  }

  dibujarNave(c, j) {
    const p = this.proyectar(j.x, j.y, 0);
    const s = this.r0 * 0.6;
    const banco = limitar(j.vx * 0.22, -0.55, 0.55);
    const fuera = performance.now() - j.visto > 3000;
    const parpadeo = j.golpe > 0 && Math.floor(this.reloj * 14) % 2;
    const color = j.color;
    const claro = mezclar(color, '#ffffff', 0.45);
    const oscuro = mezclar(color, '#000000', 0.35);
    const m = this.modelo(j);
    const motores = m === 1 ? [-0.32, 0.32] : m === 2 ? [0] : [-0.22, 0.22];
    c.save();
    c.globalAlpha = fuera ? 0.35 : parpadeo ? 0.3 : 1;
    c.translate(p.x, p.y);
    c.rotate(banco);
    c.scale(1 - Math.abs(banco) * 0.25, 1);
    c.globalCompositeOperation = 'lighter';
    for (const mx of motores) {
      const largo = s * (0.55 + Math.random() * 0.25);
      const g = c.createLinearGradient(0, s * 0.55, 0, s * 0.55 + largo);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, '#ffd84a');
      g.addColorStop(1, 'rgba(255,90,40,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(mx * s - s * 0.12, s * 0.55);
      c.quadraticCurveTo(mx * s, s * 0.55 + largo * 1.2, mx * s + s * 0.12, s * 0.55);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    c.lineJoin = 'round';
    c.lineWidth = Math.max(2, s * 0.07);
    c.strokeStyle = TINTA;
    c.fillStyle = oscuro;
    const ala = {
      0: [[-0.2, -0.1], [-1.15, 0.45], [-1.05, 0.62], [-0.25, 0.45]],
      1: [[-0.25, -0.35], [-0.95, -0.05], [-0.95, 0.55], [-0.3, 0.5]],
      2: [[-0.15, -0.5], [-1.2, 0.2], [-0.9, 0.35], [-0.2, 0.3]],
    }[m];
    c.beginPath();
    ala.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * s, y * s));
    for (let i = ala.length - 1; i >= 0; i--) c.lineTo(-ala[i][0] * s, ala[i][1] * s);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = claro;
    for (const lado of [-1, 1]) {
      c.beginPath();
      c.moveTo(lado * s * 0.5, s * 0.15);
      c.lineTo(lado * s * 0.82, s * 0.34);
      c.lineTo(lado * s * 0.82, s * 0.44);
      c.lineTo(lado * s * 0.5, s * 0.26);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#3a3550';
    for (const mx of motores) {
      c.beginPath();
      c.roundRect(mx * s - s * 0.13, s * 0.22, s * 0.26, s * 0.38, s * 0.08);
      c.fill();
      c.stroke();
    }
    const casco = c.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
    casco.addColorStop(0, oscuro);
    casco.addColorStop(0.45, claro);
    casco.addColorStop(1, color);
    c.fillStyle = casco;
    c.beginPath();
    c.moveTo(0, -s * 1.1);
    c.bezierCurveTo(s * 0.32, -s * 0.6, s * 0.3, s * 0.3, s * 0.2, s * 0.55);
    c.lineTo(-s * 0.2, s * 0.55);
    c.bezierCurveTo(-s * 0.3, s * 0.3, -s * 0.32, -s * 0.6, 0, -s * 1.1);
    c.closePath();
    c.fill();
    c.stroke();
    const vidrio = c.createLinearGradient(0, -s * 0.7, 0, -s * 0.1);
    vidrio.addColorStop(0, '#e9fbff');
    vidrio.addColorStop(1, '#2a7fa8');
    c.fillStyle = vidrio;
    c.beginPath();
    c.ellipse(0, -s * 0.38, s * 0.13, s * 0.3, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.ellipse(-s * 0.04, -s * 0.48, s * 0.035, s * 0.1, 0, 0, Math.PI * 2);
    c.fill();
    const luz = Math.sin(this.reloj * 6) > 0;
    const punta = ala[1];
    c.fillStyle = luz ? '#ff4d4d' : '#5a1a1a';
    c.beginPath();
    c.arc(punta[0] * s, punta[1] * s, s * 0.07, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = luz ? '#1a5a2a' : '#4dff88';
    c.beginPath();
    c.arc(-punta[0] * s, punta[1] * s, s * 0.07, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.globalAlpha = 1;
    rotulo(c, j.nombre, p.x, p.y + s * 1.6, { tam: Math.max(12, Math.round(this.h * 0.022)), color: j.color });
  }

  dibujarFondo(c) {
    if (!this.fondo) {
      const f = document.createElement('canvas');
      f.width = this.canvas.width;
      f.height = this.canvas.height;
      const x = f.getContext('2d');
      x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const [c1, c2] = this.colores();
      for (let i = 0; i < 3; i++) {
        const nx = this.w * (0.15 + 0.32 * i + Math.random() * 0.1);
        const ny = this.h * (0.3 + Math.random() * 0.4);
        const r = this.h * (0.35 + Math.random() * 0.2);
        const g = x.createRadialGradient(nx, ny, 0, nx, ny, r);
        g.addColorStop(0, rgba(i % 2 ? c1 : c2, 0.2));
        g.addColorStop(1, rgba(i % 2 ? c1 : c2, 0));
        x.fillStyle = g;
        x.fillRect(0, 0, this.w, this.h);
      }
      x.fillStyle = '#ffffff';
      for (let i = 0; i < 180; i++) {
        x.globalAlpha = Math.random() * 0.7 + 0.1;
        const t = Math.random() * 1.6 + 0.4;
        x.fillRect(Math.random() * this.w, Math.random() * this.h, t, t);
      }
      x.globalAlpha = 1;
      const px = this.w * 0.83;
      const py = this.h * 0.24;
      const pr = this.h * 0.11;
      const pg = x.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
      pg.addColorStop(0, mezclar(c1, '#ffffff', 0.4));
      pg.addColorStop(1, mezclar(c1, '#000000', 0.6));
      x.fillStyle = pg;
      x.beginPath();
      x.arc(px, py, pr, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.45)';
      x.lineWidth = 3;
      x.beginPath();
      x.ellipse(px, py, pr * 1.7, pr * 0.35, -0.35, 0, Math.PI * 2);
      x.stroke();
      this.fondo = f;
    }
    c.drawImage(this.fondo, 0, 0, this.w, this.h);
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    const [c1, c2] = this.colores();
    const fondo = c.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, this.h);
    fondo.addColorStop(0, '#1a0b3a');
    fondo.addColorStop(1, '#02010a');
    c.fillStyle = fondo;
    c.fillRect(0, 0, this.w, this.h);
    this.dibujarFondo(c);
    c.save();
    if (this.temblor > 0.02) c.translate(azar(-1, 1) * this.temblor * 14, azar(-1, 1) * this.temblor * 14);
    const pulso = this.pulso();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#ffffff';
    for (const e of this.estrellas) {
      const s1 = 1 / e.z;
      const s2 = 1 / (e.z + 0.12);
      const x1 = this.cx + e.x * this.w * 0.5 * s1;
      const y1 = this.cy + e.y * this.h * 0.5 * s1;
      if (x1 < 0 || x1 > this.w || y1 < 0 || y1 > this.h) continue;
      c.globalAlpha = limitar(1 - e.z / 3, 0, 1) * 0.8;
      c.lineWidth = Math.min(3, s1 * 0.6);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(this.cx + e.x * this.w * 0.5 * s2, this.cy + e.y * this.h * 0.5 * s2);
      c.stroke();
    }
    for (let i = this.activos.length - 1; i >= 0; i--) {
      const a = this.activos[i];
      if (a.z > 1.05) continue;
      const p = this.proyectar(a.x, a.y, Math.max(a.z, -0.15));
      let alfa = limitar((1 - a.z) / 0.15, 0, 1);
      if (a.z < 0) alfa *= limitar(1 + a.z / 0.18, 0, 1) * (a.paso ? 1 : 0.4);
      if (a.tipo === 'roca') {
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = alfa;
        const r = this.r0 * 0.45 * p.s;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(a.giro);
        c.fillStyle = '#6b5a4a';
        c.strokeStyle = '#ff7b2f';
        c.lineWidth = 2;
        c.beginPath();
        for (let k = 0; k < 9; k++) {
          const ang = (k / 9) * Math.PI * 2;
          const rr = r * (0.75 + ((k * 37) % 10) / 40);
          c[k ? 'lineTo' : 'moveTo'](Math.cos(ang) * rr, Math.sin(ang) * rr);
        }
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
        c.globalCompositeOperation = 'lighter';
        continue;
      }
      const color = a.tipo === 'oro' ? '#ffd84a' : i % 2 ? c1 : c2;
      const r = this.r0 * p.s;
      for (const [ancho, al] of [[r * 0.22, 0.12], [r * 0.1, 0.35], [Math.max(2, r * 0.04), 1]]) {
        c.globalAlpha = alfa * al * (0.7 + pulso * 0.3);
        c.strokeStyle = color;
        c.lineWidth = ancho;
        c.beginPath();
        c.ellipse(p.x, p.y, r, r * 0.8, 0, 0, Math.PI * 2);
        c.stroke();
      }
      if (a.z > 0 && a.z < 0.5) {
        const q = this.proyectar(a.x, a.y, 0);
        c.globalAlpha = (1 - a.z / 0.5) * 0.25;
        c.strokeStyle = color;
        c.lineWidth = 1.5;
        c.setLineDash([6, 6]);
        c.beginPath();
        c.ellipse(q.x, q.y, this.r0, this.r0 * 0.8, 0, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
      }
    }
    for (const ch of this.chispas) {
      c.globalAlpha = limitar(ch.vida * 2, 0, 1);
      c.strokeStyle = ch.color;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ch.x, ch.y);
      c.lineTo(ch.x - ch.vx * 0.03, ch.y - ch.vy * 0.03);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    for (const j of this.jugadores.values()) if (j.activo) this.dibujarNave(c, j);
    const fs = Math.max(14, Math.round(this.h * 0.035));
    for (const t of this.textos) rotulo(c, t.txt, t.x, t.y, { tam: fs, color: t.color, alfa: limitar(t.vida * 2, 0, 1) });
    c.globalAlpha = 1;
    c.restore();
    if (this.cancion) {
      const resto = this.restante != null ? this.restante : this.lista.length * this.compasDur - this.t;
      hud(c, this.w, this.h, [`♪ ${this.cancion.nombre}`], [`⏱ ${reloj(resto)}`]);
    }
  }
}

export default {
  id: 'nave',
  nombre: 'Ruta Estelar',
  color: '#13a8b8',
  resumen: 'Pilota tu nave y atraviesa los aros al ritmo.',
  como: 'Apunta el celular hacia donde quieres que vaya tu nave. Pasa por el centro de los aros y esquiva los asteroides.',
  control: { tipo: 'apuntar', clave: 'nave', titulo: '🚀 CENTRAR', ayuda: 'Apunta al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new JuegoNave(canvas, audio.techno),
  musica: (audio, opc) => audio.techno.tocar(cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad')),
};
