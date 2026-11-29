import { ajustarLienzo, rgba } from '../../comun/partida.js?v=1';

const TIPOS = {
  comun: { puntos: 100, vel: 0.24, vida: 6, cuerpo: '#9a6534', pecho: '#c48a55', cabeza: '#1f7a3a', ala: '#6e4522', tam: 1 },
  azul: { puntos: 200, vel: 0.36, vida: 4.6, cuerpo: '#3d5a99', pecho: '#7f9ad6', cabeza: '#2fa8ff', ala: '#2b3f70', tam: 0.85 },
  dorado: { puntos: 500, vel: 0.46, vida: 4, cuerpo: '#e0a800', pecho: '#ffe27a', cabeza: '#ffd84a', ala: '#b37f00', tam: 0.8 },
};

export const DIFICULTADES = {
  facil: { vel: 0.8, ritmo: 0.75, dorado: 0.03 },
  normal: { vel: 1, ritmo: 1, dorado: 0.05 },
  dificil: { vel: 1.3, ritmo: 1.35, dorado: 0.07 },
};

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);

export class JuegoPatos {
  constructor(canvas, sonido) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sonido = sonido;
    this.jugadores = new Map();
    this.patos = [];
    this.plumas = [];
    this.textos = [];
    this.disparos = [];
    this.jugando = false;
    this.reloj = 0;
    this.t = 0;
    this.dif = DIFICULTADES.normal;
    this.cazados = 0;
    this.escapados = 0;
    this.proximo = 1;
    this.restante = null;
    this.fondo = null;
    this.frente = null;
    window.addEventListener('resize', () => this.ajustar());
  }

  ajustar() {
    Object.assign(this, ajustarLienzo(this.canvas));
    this.suelo = this.h * 0.74;
    this.fondo = null;
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.patos = [];
    this.plumas = [];
    this.textos = [];
    this.disparos = [];
    this.t = 0;
    this.cazados = 0;
    this.escapados = 0;
    this.proximo = 1;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, aciertos: 0, tiros: 0, racha: 0 });
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#fff', activo: true, x: 0, y: 0, sx: 0, sy: 0, puntos: 0, aciertos: 0, tiros: 0, racha: 0, ultimo: 0, visto: 0 };
      this.jugadores.set(token, j);
    }
    Object.assign(j, datos);
    return j;
  }

  quitar(token) {
    this.jugadores.delete(token);
  }

  aPantalla(x, y) {
    return {
      x: limitar(this.w / 2 + x * this.w * 0.5, 0, this.w),
      y: limitar(this.h * 0.42 - y * this.h * 0.55, 0, this.h),
    };
  }

  mensaje(token, m) {
    const j = this.jugadores.get(token);
    if (!j) return;
    j.visto = performance.now();
    if (m.t === 'p') {
      j.x = limitar(Number(m.x) || 0, -1.5, 1.5);
      j.y = limitar(Number(m.y) || 0, -1.5, 1.5);
    } else if (m.t === 'disparo') {
      this.disparar(j, Number(m.x) || 0, Number(m.y) || 0);
    }
  }

  disparar(j, x, y) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 220) return;
    j.ultimo = ahora;
    j.tiros++;
    const p = this.aPantalla(x, y);
    this.disparos.push({ x: p.x, y: p.y, color: j.color, vida: 0.3 });
    this.sonido.disparo();
    let mejor = null;
    let dist = Infinity;
    for (const d of this.patos) {
      if (d.estado !== 'vuela' && d.estado !== 'escapa') continue;
      const r = this.h * 0.065 * d.tipo.tam;
      const dd = Math.hypot(d.x - p.x, d.y - p.y);
      if (dd < r && dd < dist) {
        dist = dd;
        mejor = d;
      }
    }
    if (!mejor) {
      j.racha = 0;
      this.enviar(j.token, { t: 'fx', k: 'fallo', puntos: j.puntos });
      return;
    }
    mejor.estado = 'herido';
    mejor.espera = 0.35;
    mejor.color = j.color;
    j.racha++;
    j.aciertos++;
    const bono = j.racha >= 3 ? 50 * Math.min(4, j.racha - 2) : 0;
    const pts = mejor.tipo.puntos + bono;
    j.puntos += pts;
    this.cazados++;
    this.texto(mejor.x, mejor.y - this.h * 0.05, `+${pts}`, j.color);
    if (bono) this.texto(mejor.x, mejor.y - this.h * 0.1, `¡racha ${j.racha}!`, '#ffffff', 0.7);
    for (let i = 0; i < 14; i++) {
      this.plumas.push({ x: mejor.x, y: mejor.y, vx: azar(-1, 1) * this.h * 0.25, vy: azar(-1, 0.3) * this.h * 0.25, giro: azar(0, 6), vg: azar(-6, 6), vida: azar(0.8, 1.5), color: i % 3 ? mejor.tipo.cuerpo : '#ffffff' });
    }
    this.sonido.impacto();
    this.sonido.tono(720, 0.07, { tipo: 'sawtooth', vol: 0.08, hasta: 520 });
    this.sonido.tono(560, 0.1, { tipo: 'sawtooth', vol: 0.07, hasta: 380, cuando: 0.09 });
    this.enviar(j.token, { t: 'fx', k: 'acierto', puntos: j.puntos, grande: mejor.tipo === TIPOS.dorado });
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({
      token: j.token,
      puntos: j.puntos,
      extra: j.aciertos ? `🦆 ${j.aciertos}` : '',
      detalle: `${j.aciertos} patos · ${j.tiros ? Math.round((j.aciertos / j.tiros) * 100) : 0}% de puntería`,
    }));
  }

  texto(x, y, txt, color, vida = 0.9) {
    this.textos.push({ x, y, txt, color, vida, max: vida });
  }

  nuevoPato() {
    const r = Math.random();
    const tipo = r < this.dif.dorado ? TIPOS.dorado : r < this.dif.dorado + Math.min(0.45, 0.2 + this.t * 0.003) ? TIPOS.azul : TIPOS.comun;
    const d = {
      tipo,
      x: azar(0.15, 0.85) * this.w,
      y: this.suelo + this.h * 0.03,
      vx: 0,
      vy: 0,
      vida: tipo.vida / this.dif.vel,
      cambio: 0,
      aleteo: Math.random() * 6,
      estado: 'vuela',
      giro: 0,
      espera: 0,
      dir: 1,
    };
    this.rumbo(d, true);
    this.patos.push(d);
  }

  rumbo(d, inicio = false) {
    const tx = azar(0.06, 0.94) * this.w;
    const ty = azar(0.08, inicio ? 0.4 : 0.62) * this.h;
    const v = d.tipo.vel * this.dif.vel * this.h * (1 + Math.min(0.5, this.t * 0.004));
    const a = Math.atan2(ty - d.y, tx - d.x);
    d.vx = Math.cos(a) * v;
    d.vy = Math.sin(a) * v;
    d.cambio = azar(0.7, 1.6);
  }

  actualizar(dt) {
    this.reloj += dt;
    const k = 1 - Math.exp(-dt * 25);
    for (const j of this.jugadores.values()) {
      j.sx += (j.x - j.sx) * k;
      j.sy += (j.y - j.sy) * k;
    }
    if (this.jugando) {
      this.t += dt;
      this.proximo -= dt;
      const activos = [...this.jugadores.values()].filter((j) => j.activo).length;
      const max = Math.min(10, 2 + Math.floor(this.t / 20) + activos);
      const vivos = this.patos.filter((d) => d.estado === 'vuela').length;
      if (this.proximo <= 0 && vivos < max) {
        this.nuevoPato();
        this.proximo = Math.max(0.45, 1.7 - this.t * 0.01) / this.dif.ritmo;
      }
    }
    for (const d of this.patos) {
      d.aleteo += dt * (d.estado === 'cae' ? 0 : 14);
      if (d.estado === 'vuela') {
        d.vida -= dt;
        d.cambio -= dt;
        if (d.cambio <= 0) this.rumbo(d);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < this.w * 0.04 || d.x > this.w * 0.96) {
          d.vx = -d.vx;
          d.x = limitar(d.x, this.w * 0.04, this.w * 0.96);
        }
        if (d.y < this.h * 0.06 || (d.y > this.h * 0.64 && d.vy > 0)) d.vy = -Math.abs(d.vy) * (d.y < this.h * 0.06 ? -1 : 1);
        if (d.vida <= 0 && this.jugando) {
          d.estado = 'escapa';
          d.vx *= 0.3;
          d.vy = -d.tipo.vel * this.h * 1.6;
          this.escapados++;
          this.texto(d.x, d.y, '¡se escapó!', '#ffffff', 0.8);
        }
      } else if (d.estado === 'escapa') {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      } else if (d.estado === 'herido') {
        d.espera -= dt;
        if (d.espera <= 0) {
          d.estado = 'cae';
          d.vy = 0;
          this.sonido.caida();
        }
      } else if (d.estado === 'cae') {
        d.vy += this.h * 2.2 * dt;
        d.y += d.vy * dt;
        d.giro += dt * 10;
      }
      if (Math.abs(d.vx) > 1) d.dir = d.vx > 0 ? 1 : -1;
    }
    if (!this.jugando) for (const d of this.patos) if (d.estado === 'vuela') { d.estado = 'escapa'; d.vy = -this.h * 0.5; }
    this.patos = this.patos.filter((d) => d.y > -this.h * 0.2 && d.y < this.h * 1.2);
    for (const p of this.plumas) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      p.vy += this.h * 0.25 * dt;
      p.giro += p.vg * dt;
      p.vida -= dt;
    }
    this.plumas = this.plumas.filter((p) => p.vida > 0);
    for (const s of this.disparos) s.vida -= dt;
    this.disparos = this.disparos.filter((s) => s.vida > 0);
    for (const t of this.textos) {
      t.y -= this.h * 0.06 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
  }

  capa(dibujar) {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const x = c.getContext('2d');
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    dibujar(x);
    return c;
  }

  colinas(c, base, alto, color, frec, fase) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, this.h);
    for (let x = 0; x <= this.w; x += 10) {
      const y = base - alto * (0.6 + 0.4 * Math.sin(x * frec + fase)) - alto * 0.3 * Math.sin(x * frec * 2.3 + fase * 2);
      c.lineTo(x, y);
    }
    c.lineTo(this.w, this.h);
    c.fill();
  }

  arbol(c, x, base, alto) {
    c.fillStyle = '#5b3a24';
    c.fillRect(x - alto * 0.05, base - alto * 0.55, alto * 0.1, alto * 0.55);
    const copas = [[0, -0.75, 0.3], [-0.2, -0.6, 0.22], [0.2, -0.62, 0.24], [0, -0.95, 0.22]];
    for (const [dx, dy, r] of copas) {
      c.fillStyle = '#2f7d43';
      c.beginPath();
      c.arc(x + dx * alto, base + dy * alto, r * alto, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.beginPath();
      c.arc(x + dx * alto - r * alto * 0.3, base + dy * alto - r * alto * 0.3, r * alto * 0.45, 0, Math.PI * 2);
      c.fill();
    }
  }

  asegurarCapas() {
    if (this.fondo) return;
    const { w, h } = this;
    this.fondo = this.capa((c) => {
      const cielo = c.createLinearGradient(0, 0, 0, this.suelo);
      cielo.addColorStop(0, '#5fb4ea');
      cielo.addColorStop(0.65, '#bfe3f5');
      cielo.addColorStop(1, '#ffe0b0');
      c.fillStyle = cielo;
      c.fillRect(0, 0, w, h);
      const sol = c.createRadialGradient(w * 0.82, h * 0.18, 0, w * 0.82, h * 0.18, h * 0.2);
      sol.addColorStop(0, 'rgba(255,250,220,1)');
      sol.addColorStop(0.3, 'rgba(255,236,170,0.9)');
      sol.addColorStop(1, 'rgba(255,236,170,0)');
      c.fillStyle = sol;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [cx, cy, s] of [[0.15, 0.14, 1], [0.45, 0.08, 0.7], [0.62, 0.24, 0.9], [0.3, 0.33, 0.6]]) {
        for (const [dx, dy, r] of [[0, 0, 0.05], [0.04, 0.01, 0.04], [-0.04, 0.012, 0.035], [0.075, 0.02, 0.028]]) {
          c.beginPath();
          c.arc((cx + dx * s) * w, (cy + dy * s) * h, r * s * h, 0, Math.PI * 2);
          c.fill();
        }
      }
      this.colinas(c, this.suelo - h * 0.06, h * 0.12, '#8fbfa6', 0.006, 1);
      this.colinas(c, this.suelo - h * 0.03, h * 0.08, '#5f9f72', 0.009, 3);
      const lago = c.createLinearGradient(0, this.suelo - h * 0.06, 0, this.suelo);
      lago.addColorStop(0, '#6ab8e0');
      lago.addColorStop(1, '#3a7fb0');
      c.fillStyle = lago;
      c.beginPath();
      c.ellipse(w * 0.5, this.suelo - h * 0.01, w * 0.32, h * 0.045, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const x = w * (0.28 + i * 0.08);
        c.beginPath();
        c.moveTo(x, this.suelo - h * 0.015 + (i % 2) * 6);
        c.lineTo(x + w * 0.03, this.suelo - h * 0.015 + (i % 2) * 6);
        c.stroke();
      }
      this.arbol(c, w * 0.08, this.suelo, h * 0.42);
      this.arbol(c, w * 0.93, this.suelo + h * 0.02, h * 0.3);
    });
    this.frente = this.capa((c) => {
      const pasto = c.createLinearGradient(0, this.suelo, 0, h);
      pasto.addColorStop(0, '#4fa64a');
      pasto.addColorStop(1, '#2d6b2e');
      c.fillStyle = pasto;
      c.fillRect(0, this.suelo, w, h - this.suelo);
      const tonos = ['#3f8f3a', '#5bb653', '#357a32', '#6cc35f'];
      for (let i = 0; i < w / 5; i++) {
        const x = Math.random() * w;
        const alto = h * (0.03 + Math.random() * 0.07);
        const base = this.suelo + h * 0.02 + Math.random() * h * 0.05;
        c.fillStyle = tonos[i % tonos.length];
        c.beginPath();
        c.moveTo(x - 4, base);
        c.quadraticCurveTo(x + azar(-6, 6), base - alto * 0.6, x + azar(-10, 10), base - alto);
        c.lineTo(x + 4, base);
        c.fill();
      }
      for (let i = 0; i < 9; i++) {
        const x = w * (0.05 + i * 0.11 + azar(-0.02, 0.02));
        const alto = h * azar(0.1, 0.16);
        c.strokeStyle = '#3d7a34';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x, this.suelo + h * 0.05);
        c.lineTo(x + 4, this.suelo + h * 0.05 - alto);
        c.stroke();
        c.fillStyle = '#7a4a26';
        c.beginPath();
        c.ellipse(x + 4, this.suelo + h * 0.05 - alto, 5, h * 0.022, 0, 0, Math.PI * 2);
        c.fill();
      }
    });
  }

  dibujarPato(c, d) {
    const s = this.h * 0.045 * d.tipo.tam;
    const T = d.tipo;
    c.save();
    c.translate(d.x, d.y);
    if (d.estado === 'cae') {
      c.rotate(Math.PI + Math.sin(d.giro) * 0.4);
    } else {
      c.scale(d.dir, 1);
      c.rotate(limitar(d.vy / (this.h * 1.5), -0.5, 0.5));
    }
    c.lineWidth = Math.max(1.5, s * 0.08);
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.fillStyle = T.cuerpo;
    c.beginPath();
    c.moveTo(-0.9 * s, -0.15 * s);
    c.lineTo(-1.4 * s, -0.45 * s);
    c.lineTo(-1.25 * s, 0.1 * s);
    c.closePath();
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, s, s * 0.6, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = T.pecho;
    c.beginPath();
    c.ellipse(0.25 * s, 0.18 * s, s * 0.6, s * 0.32, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = T.cabeza;
    c.beginPath();
    c.arc(0.95 * s, -0.55 * s, 0.42 * s, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (T === TIPOS.comun) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = s * 0.1;
      c.beginPath();
      c.arc(0.95 * s, -0.55 * s, 0.4 * s, 1.6, 2.6);
      c.stroke();
    }
    c.fillStyle = '#ff9a1f';
    c.beginPath();
    c.moveTo(1.28 * s, -0.58 * s);
    c.lineTo(1.78 * s, -0.46 * s);
    c.lineTo(1.28 * s, -0.36 * s);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(1.06 * s, -0.66 * s, 0.13 * s, 0, Math.PI * 2);
    c.fill();
    if (d.estado === 'herido' || d.estado === 'cae') {
      c.strokeStyle = '#000';
      c.lineWidth = s * 0.06;
      c.beginPath();
      c.moveTo(1.0 * s, -0.72 * s);
      c.lineTo(1.12 * s, -0.6 * s);
      c.moveTo(1.12 * s, -0.72 * s);
      c.lineTo(1.0 * s, -0.6 * s);
      c.stroke();
    } else {
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(1.09 * s, -0.66 * s, 0.065 * s, 0, Math.PI * 2);
      c.fill();
    }
    const ala = d.estado === 'herido' ? -1.2 : d.estado === 'cae' ? 0.6 : Math.sin(d.aleteo) * 0.9 - 0.2;
    c.save();
    c.translate(-0.05 * s, -0.25 * s);
    c.rotate(-ala);
    c.fillStyle = T.ala;
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = Math.max(1.5, s * 0.08);
    c.beginPath();
    c.ellipse(-0.35 * s, -0.2 * s, s * 0.7, s * 0.28, -0.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
    if (T === TIPOS.dorado && d.estado === 'vuela') {
      c.fillStyle = 'rgba(255,255,255,0.9)';
      const a = this.reloj * 6;
      for (let i = 0; i < 3; i++) {
        const r = s * (1.3 + 0.2 * Math.sin(a + i));
        c.fillRect(Math.cos(a + i * 2.1) * r - 2, Math.sin(a + i * 2.1) * r * 0.7 - 2, 4, 4);
      }
    }
    c.restore();
  }

  dibujarMira(c, j) {
    const p = this.aPantalla(j.sx, j.sy);
    const r = this.h * 0.04;
    const fuera = performance.now() - j.visto > 3000;
    c.globalAlpha = fuera ? 0.35 : 1;
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(0,0,0,0.4)';
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = j.color;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.moveTo(p.x + dx * r * 0.45, p.y + dy * r * 0.45);
      c.lineTo(p.x + dx * r * 1.4, p.y + dy * r * 1.4);
    }
    c.stroke();
    c.fillStyle = j.color;
    c.beginPath();
    c.arc(p.x, p.y, 3, 0, Math.PI * 2);
    c.fill();
    const fs = Math.max(12, Math.round(this.h * 0.022));
    c.font = `700 ${fs}px Rajdhani, sans-serif`;
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.strokeText(j.nombre, p.x, p.y + r * 1.4 + fs);
    c.fillText(j.nombre, p.x, p.y + r * 1.4 + fs);
    c.globalAlpha = 1;
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.asegurarCapas();
    c.drawImage(this.fondo, 0, 0, this.w, this.h);
    for (const d of this.patos) this.dibujarPato(c, d);
    c.drawImage(this.frente, 0, 0, this.w, this.h);
    for (const p of this.plumas) {
      c.save();
      c.globalAlpha = limitar(p.vida, 0, 1);
      c.translate(p.x, p.y);
      c.rotate(p.giro);
      c.fillStyle = p.color;
      c.beginPath();
      c.ellipse(0, 0, this.h * 0.012, this.h * 0.004, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    for (const s of this.disparos) {
      const k = 1 - s.vida / 0.3;
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(s.x, s.y, this.h * (0.02 + k * 0.05), 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = 'rgba(255,240,180,0.8)';
      c.beginPath();
      c.arc(s.x, s.y, this.h * 0.02 * (1 - k), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    const fs = Math.max(14, Math.round(this.h * 0.04));
    c.textAlign = 'center';
    for (const t of this.textos) {
      c.globalAlpha = limitar((t.vida / t.max) * 2, 0, 1);
      c.font = `900 ${fs}px Orbitron, sans-serif`;
      c.lineWidth = 5;
      c.strokeStyle = 'rgba(0,0,0,0.45)';
      c.strokeText(t.txt, t.x, t.y);
      c.fillStyle = t.color;
      c.fillText(t.txt, t.x, t.y);
    }
    c.globalAlpha = 1;
    for (const j of this.jugadores.values()) if (j.activo) this.dibujarMira(c, j);
    this.hud(c);
  }

  hud(c) {
    const fs = Math.max(13, Math.round(this.h * 0.03));
    c.font = `700 ${fs}px Orbitron, sans-serif`;
    c.fillStyle = 'rgba(10,30,50,0.55)';
    const alto = fs * 1.9;
    c.beginPath();
    c.roundRect(12, 12, this.w - 24, alto, 12);
    c.fill();
    c.fillStyle = '#ffffff';
    c.textAlign = 'left';
    c.fillText(`🦆 ${this.cazados} cazados · ${this.escapados} escapados`, 26, 12 + alto * 0.68);
    if (this.restante != null) {
      c.textAlign = 'right';
      const s = Math.ceil(this.restante);
      c.fillText(`⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, this.w - 26, 12 + alto * 0.68);
    }
  }
}

export { rgba };
