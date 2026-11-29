import { ajustarLienzo, hud, reloj, rotulo } from '../../comun/dibujo.js?v=2';

const MATERIALES = {
  madera: { vida: 60, color: '#c98b4a', borde: '#7a4a1e', puntos: 20 },
  piedra: { vida: 140, color: '#9aa3ad', borde: '#5a626b', puntos: 40 },
  vidrio: { vida: 25, color: 'rgba(170,225,255,0.75)', borde: '#6fb8e0', puntos: 10 },
};
const ROBOT = 500;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);
const rad = (g) => (g * Math.PI) / 180;

export class JuegoResortera {
  constructor(canvas, sonido) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sonido = sonido;
    this.jugadores = new Map();
    this.bloques = [];
    this.robots = [];
    this.bolas = [];
    this.trozos = [];
    this.textos = [];
    this.jugando = false;
    this.reloj = 0;
    this.nivel = 0;
    this.cambio = 0;
    this.restante = null;
    this.fondo = null;
  }

  ajustar(ancho, alto) {
    const viejo = this.u;
    Object.assign(this, ajustarLienzo(this.canvas, ancho, alto));
    this.suelo = this.h * 0.86;
    this.u = this.h * 0.07;
    this.g = this.h * 1.4;
    this.origen = { x: this.w * 0.13, y: this.suelo - this.h * 0.2 };
    this.fondo = null;
    if (viejo && viejo !== this.u && this.bloques.length) this.construir();
  }

  preparar() {
    this.nivel = 0;
    this.bolas = [];
    this.trozos = [];
    this.textos = [];
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, robots: 0, tiros: 0 });
    this.siguienteNivel();
  }

  siguienteNivel() {
    this.nivel++;
    this.semilla = Math.random();
    this.construir();
    this.cambio = 0;
  }

  construir() {
    const u = this.u;
    this.bloques = [];
    this.robots = [];
    const inicio = this.w * 0.5;
    const espacio = this.w * 0.95 - inicio;
    const torres = Math.max(1, Math.min(3, 1 + Math.ceil(this.nivel / 2), Math.floor(espacio / (u * 3.4))));
    const ancho = espacio / torres;
    const mats = ['madera', 'piedra', 'vidrio'];
    let r = this.semilla * 1000;
    const azarFijo = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    for (let t = 0; t < torres; t++) {
      const cx = inicio + ancho * (t + 0.5);
      const pisos = Math.min(4, 1 + Math.floor(azarFijo() * (1 + this.nivel * 0.6)) + (t === torres - 1 ? 1 : 0));
      let base = this.suelo;
      const mitad = Math.max(u * 0.75, Math.min(1.6 * u, ancho * 0.44 - u * 0.45));
      for (let p = 0; p < pisos; p++) {
        const mat = mats[Math.floor(azarFijo() * (this.nivel > 1 ? 3 : 2))];
        const alto = 2 * u;
        this.bloque(cx - mitad - u * 0.25, base - alto, u * 0.5, alto, mat);
        this.bloque(cx + mitad - u * 0.25, base - alto, u * 0.5, alto, mat);
        this.robots.push({ x: cx, y: base - u * 0.45, vy: 0, vivo: true, caida: 0, giro: 0, color: ['#ff5d7a', '#ffb020', '#5dff9a', '#9d7bff'][p % 4] });
        base -= alto;
        this.bloque(cx - mitad - u * 0.45, base - u * 0.45, mitad * 2 + u * 0.9, u * 0.45, mats[Math.floor(azarFijo() * 2)]);
        base -= u * 0.45;
      }
      this.robots.push({ x: cx, y: base - u * 0.45, vy: 0, vivo: true, caida: 0, giro: 0, color: '#ffd400' });
    }
  }

  bloque(x, y, w, h, mat) {
    this.bloques.push({ x, y, w, h, mat, vida: MATERIALES[mat].vida, vy: 0, golpe: 0 });
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#fff', activo: true, ang: 40, tension: 0, puntos: 0, robots: 0, tiros: 0, visto: 0, ultimo: 0 };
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
    if (!j) return;
    j.visto = performance.now();
    if (m.t === 'apunta') {
      j.ang = limitar(Number(m.ang) || 40, 0, 85);
      j.tension = limitar(Number(m.tension) || 0, 0, 1);
    } else if (m.t === 'lanza') {
      this.lanzar(j, limitar(Number(m.ang) || 40, 0, 85), limitar(Number(m.fuerza) || 0.5, 0.15, 1));
    }
  }

  velocidad(fuerza) {
    return this.h * (0.6 + 1.05 * fuerza);
  }

  lanzar(j, ang, fuerza) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 600) return;
    j.ultimo = ahora;
    j.tiros++;
    j.tension = 0;
    const v = this.velocidad(fuerza);
    this.bolas.push({ x: this.origen.x, y: this.origen.y, vx: Math.cos(rad(ang)) * v, vy: -Math.sin(rad(ang)) * v, r: this.u * 0.36, color: j.color, token: j.token, vida: 6, quieta: 0 });
    this.sonido.lanzar();
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({
      token: j.token,
      puntos: j.puntos,
      extra: j.robots ? `🤖 ${j.robots}` : '',
      detalle: `${j.robots} robotitos · ${j.tiros} lanzamientos`,
    }));
  }

  texto(x, y, txt, color, vida = 1) {
    this.textos.push({ x, y, txt, color, vida, max: vida });
  }

  sumar(token, pts, x, y) {
    const j = this.jugadores.get(token);
    if (!j) return;
    j.puntos += pts;
    this.texto(x, y, `+${pts}`, j.color, 0.8);
    this.enviar(token, { t: 'fx', k: 'puntos', puntos: j.puntos });
  }

  romper(b, token) {
    b.roto = true;
    const M = MATERIALES[b.mat];
    for (let i = 0; i < 10; i++) {
      this.trozos.push({ x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h, vx: azar(-1, 1) * this.h * 0.3, vy: azar(-1.2, 0) * this.h * 0.3, vida: azar(0.5, 1), color: M.color, t: this.u * azar(0.12, 0.25) });
    }
    if (token) this.sumar(token, M.puntos, b.x + b.w / 2, b.y);
    this.sonido.golpe();
  }

  matarRobot(rb, token) {
    if (!rb.vivo) return;
    rb.vivo = false;
    rb.caida = 0;
    for (let i = 0; i < 16; i++) {
      this.trozos.push({ x: rb.x, y: rb.y, vx: azar(-1, 1) * this.h * 0.4, vy: azar(-1.3, 0.2) * this.h * 0.4, vida: azar(0.5, 1.1), color: i % 2 ? rb.color : '#e8eef5', t: this.u * azar(0.08, 0.18) });
    }
    this.sonido.explosion();
    const j = token && this.jugadores.get(token);
    if (j) {
      j.robots++;
      this.sumar(token, ROBOT, rb.x, rb.y - this.u);
      this.enviar(token, { t: 'fx', k: 'robot', puntos: j.puntos });
    }
  }

  soporte(x1, x2, abajo, excluir) {
    let tope = this.suelo;
    for (const b of this.bloques) {
      if (b === excluir || b.roto) continue;
      const solape = Math.min(x2, b.x + b.w) - Math.max(x1, b.x);
      if (solape < Math.min(x2 - x1, b.w) * 0.2) continue;
      if (b.y >= abajo - 2 && b.y < tope) tope = b.y;
    }
    return tope;
  }

  actualizar(dt) {
    this.reloj += dt;
    const g = this.g;
    const orden = this.bloques.filter((b) => !b.roto).sort((a, b) => b.y + b.h - (a.y + a.h));
    for (const b of orden) {
      b.golpe = Math.max(0, b.golpe - dt);
      const tope = this.soporte(b.x, b.x + b.w, b.y + b.h, b);
      if (b.y + b.h < tope - 0.5) {
        b.vy += g * dt;
        b.y = Math.min(b.y + b.vy * dt, tope - b.h);
        if (b.y + b.h >= tope - 0.5) {
          if (b.vy > this.h * 0.5) {
            b.vida -= b.vy / this.h * 25;
            if (b.vida <= 0) this.romper(b, b.ultimo);
          }
          b.vy = 0;
        }
      } else {
        b.vy = 0;
      }
    }
    this.bloques = this.bloques.filter((b) => !b.roto);
    for (const rb of this.robots) {
      if (!rb.vivo) {
        rb.caida += dt;
        continue;
      }
      const r = this.u * 0.42;
      const tope = this.soporte(rb.x - r * 0.6, rb.x + r * 0.6, rb.y + r, null);
      if (rb.y + r < tope - 0.5) {
        rb.vy += g * dt;
        rb.y = Math.min(rb.y + rb.vy * dt, tope - r);
        rb.giro += dt * 4;
        if (rb.y + r >= tope - 0.5) {
          if (rb.vy > this.h * 0.55) this.matarRobot(rb, rb.ultimo);
          rb.vy = 0;
        }
      } else {
        rb.vy = 0;
      }
    }
    this.robots = this.robots.filter((rb) => rb.vivo || rb.caida < 0.6);

    for (const p of this.bolas) {
      p.vida -= dt;
      p.vy += g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y + p.r > this.suelo) {
        p.y = this.suelo - p.r;
        p.vy = -p.vy * 0.35;
        p.vx *= 0.8;
        if (Math.abs(p.vy) < this.h * 0.1) p.vy = 0;
      }
      const vel = Math.hypot(p.vx, p.vy);
      for (const b of this.bloques) {
        if (b.roto) continue;
        const cx = limitar(p.x, b.x, b.x + b.w);
        const cy = limitar(p.y, b.y, b.y + b.h);
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.hypot(dx, dy);
        if (d >= p.r) continue;
        let nx = dx / (d || 1);
        let ny = dy / (d || 1);
        if (!d) {
          nx = -Math.sign(p.vx) || -1;
          ny = 0;
        }
        const dano = (vel / this.h) * 70;
        b.vida -= dano;
        b.golpe = 0.15;
        b.ultimo = p.token;
        if (b.vida <= 0) {
          this.romper(b, p.token);
          p.vx *= 0.6;
          p.vy *= 0.6;
        } else {
          p.x = cx + nx * p.r;
          p.y = cy + ny * p.r;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 1.4 * vn * nx;
            p.vy -= 1.4 * vn * ny;
          }
          p.vx *= 0.7;
          p.vy *= 0.7;
          if (dano > 8) this.sonido.golpe();
        }
      }
      for (const rb of this.robots) {
        if (!rb.vivo) continue;
        if (Math.hypot(p.x - rb.x, p.y - rb.y) < p.r + this.u * 0.42 && vel > this.h * 0.15) this.matarRobot(rb, p.token);
      }
      for (const rb of this.robots) {
        if (!rb.vivo) continue;
        for (const b of this.bloques) if (b.ultimo && Math.abs(b.x + b.w / 2 - rb.x) < b.w) rb.ultimo = b.ultimo;
      }
      if (Math.hypot(p.vx, p.vy) < this.h * 0.05) p.quieta += dt;
    }
    this.bolas = this.bolas.filter((p) => p.vida > 0 && p.quieta < 1 && p.x < this.w + 50 && p.x > -50);

    if (this.jugando) {
      if (!this.robots.some((rb) => rb.vivo)) {
        if (this.cambio === 0) {
          this.cambio = 2.2;
          this.texto(this.w * 0.7, this.h * 0.3, '¡TORRE DERRIBADA!', '#ffd400', 2);
          this.sonido.moneda(0);
          this.sonido.moneda(4);
        } else {
          this.cambio -= dt;
          if (this.cambio <= 0) this.siguienteNivel();
        }
      }
    }
    for (const t of this.trozos) {
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy += g * dt;
      t.vida -= dt;
    }
    this.trozos = this.trozos.filter((t) => t.vida > 0);
    for (const t of this.textos) {
      t.y -= this.h * 0.05 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
  }

  asegurarFondo() {
    if (this.fondo) return;
    const f = document.createElement('canvas');
    f.width = this.canvas.width;
    f.height = this.canvas.height;
    const c = f.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { w, h } = this;
    const cielo = c.createLinearGradient(0, 0, 0, this.suelo);
    cielo.addColorStop(0, '#3a6fb0');
    cielo.addColorStop(0.7, '#8ec5ea');
    cielo.addColorStop(1, '#ffd9a0');
    c.fillStyle = cielo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (const [x, y, s] of [[0.2, 0.15, 1], [0.55, 0.1, 0.8], [0.8, 0.22, 1.1]]) {
      for (const [dx, dy, r] of [[0, 0, 0.05], [0.045, 0.01, 0.04], [-0.04, 0.01, 0.035]]) {
        c.beginPath();
        c.arc((x + dx * s) * w, (y + dy * s) * h, r * h * s, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = '#6aa96a';
    c.beginPath();
    c.moveTo(0, this.suelo);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, this.suelo - h * 0.08 - Math.sin(x * 0.008) * h * 0.04);
    c.lineTo(w, this.suelo);
    c.fill();
    const tierra = c.createLinearGradient(0, this.suelo, 0, h);
    tierra.addColorStop(0, '#5bb653');
    tierra.addColorStop(0.15, '#3f8f3a');
    tierra.addColorStop(0.16, '#7a5230');
    tierra.addColorStop(1, '#4e321c');
    c.fillStyle = tierra;
    c.fillRect(0, this.suelo, w, h - this.suelo);
    const o = this.origen;
    c.lineCap = 'round';
    c.strokeStyle = '#6b3f1d';
    c.lineWidth = this.u * 0.35;
    c.beginPath();
    c.moveTo(o.x, this.suelo);
    c.lineTo(o.x, o.y + this.u * 0.9);
    c.lineTo(o.x - this.u * 0.6, o.y - this.u * 0.2);
    c.moveTo(o.x, o.y + this.u * 0.9);
    c.lineTo(o.x + this.u * 0.6, o.y - this.u * 0.2);
    c.stroke();
    this.fondo = f;
  }

  trayectoria(c, j) {
    const v = this.velocidad(Math.max(0.15, j.tension));
    const vx = Math.cos(rad(j.ang)) * v;
    const vy = -Math.sin(rad(j.ang)) * v;
    c.fillStyle = j.color;
    for (let i = 1; i < 14; i++) {
      const t = i * 0.06;
      const x = this.origen.x + vx * t;
      const y = this.origen.y + vy * t + 0.5 * this.g * t * t;
      if (y > this.suelo) break;
      c.globalAlpha = (1 - i / 14) * (j.tension > 0.05 ? 0.9 : 0.35);
      c.beginPath();
      c.arc(x, y, this.u * 0.08, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  dibujarRobot(c, rb) {
    const r = this.u * 0.42;
    c.save();
    c.translate(rb.x, rb.y);
    if (!rb.vivo) {
      c.globalAlpha = limitar(1 - rb.caida / 0.6, 0, 1);
      c.scale(1 + rb.caida, 1 + rb.caida);
    }
    c.rotate(Math.sin(rb.giro) * 0.3);
    c.fillStyle = '#d7dde5';
    c.strokeStyle = '#4a5260';
    c.lineWidth = Math.max(1.5, r * 0.1);
    c.beginPath();
    c.roundRect(-r, -r * 0.8, r * 2, r * 1.6, r * 0.4);
    c.fill();
    c.stroke();
    c.fillStyle = '#1d2330';
    c.beginPath();
    c.roundRect(-r * 0.75, -r * 0.5, r * 1.5, r * 0.7, r * 0.2);
    c.fill();
    const parpadeo = (this.reloj + rb.x) % 3 < 0.12;
    c.fillStyle = rb.color;
    if (!parpadeo) {
      c.beginPath();
      c.arc(-r * 0.35, -r * 0.15, r * 0.16, 0, Math.PI * 2);
      c.arc(r * 0.35, -r * 0.15, r * 0.16, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = '#4a5260';
    c.beginPath();
    c.moveTo(0, -r * 0.8);
    c.lineTo(0, -r * 1.2);
    c.stroke();
    c.fillStyle = rb.color;
    c.beginPath();
    c.arc(0, -r * 1.25, r * 0.14, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.asegurarFondo();
    c.drawImage(this.fondo, 0, 0, this.w, this.h);
    for (const b of this.bloques) {
      const M = MATERIALES[b.mat];
      c.fillStyle = b.golpe > 0 ? '#ffffff' : M.color;
      c.strokeStyle = M.borde;
      c.lineWidth = 2;
      c.fillRect(b.x, b.y, b.w, b.h);
      c.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      const dano = 1 - b.vida / M.vida;
      if (dano > 0.3) {
        c.beginPath();
        c.moveTo(b.x + b.w * 0.2, b.y + b.h * 0.1);
        c.lineTo(b.x + b.w * 0.5, b.y + b.h * 0.5);
        c.lineTo(b.x + b.w * 0.3, b.y + b.h * 0.9);
        if (dano > 0.6) {
          c.moveTo(b.x + b.w * 0.8, b.y + b.h * 0.2);
          c.lineTo(b.x + b.w * 0.5, b.y + b.h * 0.5);
        }
        c.stroke();
      }
    }
    for (const rb of this.robots) this.dibujarRobot(c, rb);
    const o = this.origen;
    const activos = [...this.jugadores.values()].filter((j) => j.activo);
    if (this.jugando) for (const j of activos) this.trayectoria(c, j);
    const tenso = activos.reduce((m, j) => (j.tension > (m ? m.tension : 0) ? j : m), null);
    const jalon = tenso ? tenso.tension * this.u * 1.2 : 0;
    const angT = tenso ? rad(tenso.ang) : 0;
    const px = o.x - Math.cos(angT) * jalon;
    const py = o.y + Math.sin(angT) * jalon;
    c.strokeStyle = '#3a1f0c';
    c.lineWidth = this.u * 0.12;
    c.beginPath();
    c.moveTo(o.x - this.u * 0.6, o.y - this.u * 0.2);
    c.lineTo(px, py);
    c.lineTo(o.x + this.u * 0.6, o.y - this.u * 0.2);
    c.stroke();
    if (tenso && tenso.tension > 0.05) {
      c.fillStyle = tenso.color;
      c.beginPath();
      c.arc(px, py, this.u * 0.36, 0, Math.PI * 2);
      c.fill();
    }
    for (const p of this.bolas) {
      c.fillStyle = p.color;
      c.strokeStyle = 'rgba(0,0,0,0.35)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.beginPath();
      c.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.3, 0, Math.PI * 2);
      c.fill();
    }
    for (const t of this.trozos) {
      c.globalAlpha = limitar(t.vida * 2, 0, 1);
      c.fillStyle = t.color;
      c.fillRect(t.x, t.y, t.t, t.t);
    }
    c.globalAlpha = 1;
    const fs = Math.max(14, Math.round(this.h * 0.035));
    for (const t of this.textos) rotulo(c, t.txt, t.x, t.y, { tam: fs, color: t.color, alfa: limitar((t.vida / t.max) * 2, 0, 1) });
    c.globalAlpha = 1;
    const fn = Math.max(12, Math.round(this.h * 0.02));
    c.font = `700 ${fn}px Nunito, sans-serif`;
    activos.forEach((j, i) => {
      c.fillStyle = j.color;
      c.textAlign = 'left';
      c.fillText(`● ${j.nombre}${j.tension > 0.05 ? ' 💪' : ''}`, 16, this.suelo + fn * 1.6 + i * fn * 1.3);
    });
    this.hud(c);
  }

  hud(c) {
    const s = this.restante != null ? reloj(this.restante) : null;
    hud(c, this.w, this.h, [`TORRE ${this.nivel}`, `ROBOTS ${this.robots.filter((r) => r.vivo).length}`], [s && `⏱ ${s}`]);
  }
}

export default {
  id: 'resortera',
  nombre: 'Resortera Loca',
  color: '#f2a516',
  resumen: 'Jala y lanza para derribar las torres de robotitos.',
  como: 'Apunta a la pantalla e inclina para la altura. Jala el celular hacia ti para tensar y empújalo hacia la pantalla para lanzar.',
  control: { tipo: 'resortera' },
  crear: (canvas, audio) => new JuegoResortera(canvas, audio.sonido),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 120,
      melodia: [67, 71, 74, null, 72, 71, 69, null, 67, 69, 71, 72, 74, null, null, null, 76, 74, 72, null, 71, 69, 67, null, 69, 71, 69, 67, 66, null, 67, null],
      bajo: [43, null, 50, null, 48, null, 50, null, 43, null, 50, null, 45, null, 50, null],
      timbre: 'triangle',
      vol: 0.04,
    }),
};
