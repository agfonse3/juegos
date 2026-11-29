import { ajustarLienzo, hud, reloj, rotulo, barra } from '../../comun/dibujo.js?v=2';

const BALAS = 8;
const CASA = 100;
const TIPOS = {
  comun: { vida: 2, vel: 0.07, puntos: 100, piel: '#7fae5a', ropa: ['#6b4a8a', '#3f6f8f', '#8a4a3a'], tam: 1, dano: 10 },
  corredor: { vida: 1, vel: 0.13, puntos: 150, piel: '#a3c46a', ropa: ['#c0392b', '#d35400'], tam: 0.9, dano: 8 },
  grande: { vida: 6, vel: 0.045, puntos: 400, piel: '#5f8a4a', ropa: ['#2c3e50', '#4a3a2a'], tam: 1.35, dano: 25 },
};
export const DIFICULTADES = {
  facil: { vel: 0.75, cantidad: 0.8, grandes: 0.03 },
  normal: { vel: 1, cantidad: 1, grandes: 0.07 },
  dificil: { vel: 1.3, cantidad: 1.3, grandes: 0.12 },
};

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);

export class JuegoZombis {
  constructor(canvas, sonido) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sonido = sonido;
    this.jugadores = new Map();
    this.zombis = [];
    this.manchas = [];
    this.textos = [];
    this.disparos = [];
    this.jugando = false;
    this.reloj = 0;
    this.dif = DIFICULTADES.normal;
    this.restante = null;
    this.fondo = null;
    this.casa = CASA;
    this.oleada = 0;
    this.porSalir = 0;
    this.proximo = 0;
    this.pausa = 0;
    this.temblor = 0;
    this.rojo = 0;
    this.cartel = null;
  }

  ajustar(ancho, alto) {
    Object.assign(this, ajustarLienzo(this.canvas, ancho, alto));
    this.horizonte = this.h * 0.42;
    this.fondo = null;
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.zombis = [];
    this.manchas = [];
    this.textos = [];
    this.disparos = [];
    this.casa = CASA;
    this.oleada = 0;
    this.porSalir = 0;
    this.pausa = 1.5;
    this.cartel = null;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, bajas: 0, cabezas: 0, tiros: 0, balas: BALAS, recargando: 0 });
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#fff', activo: true, x: 0, y: 0, sx: 0, sy: 0, puntos: 0, bajas: 0, cabezas: 0, tiros: 0, balas: BALAS, recargando: 0, ultimo: 0, visto: 0 };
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
      y: limitar(this.h * 0.55 - y * this.h * 0.5, 0, this.h),
    };
  }

  proyectar(x, z) {
    const s = 1 / (1 + z * 3);
    return { x: this.w / 2 + x * this.w * 0.48 * s, y: this.horizonte + (this.h - this.horizonte) * 0.97 * s, s };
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
    } else if (m.t === 'recargar') {
      this.recargar(j);
    }
  }

  recargar(j) {
    if (j.recargando > 0 || j.balas === BALAS) return;
    j.recargando = 0.9;
    this.sonido.recarga();
  }

  caja(zb) {
    const p = this.proyectar(zb.x, zb.z);
    const alto = this.h * 0.5 * p.s * zb.tipo.tam;
    const ancho = alto * 0.42;
    const bob = Math.abs(Math.sin(zb.paso)) * alto * 0.03;
    return { x: p.x, pie: p.y, alto, ancho, cabezaY: p.y - alto * 0.86 - bob, cabezaR: alto * 0.13, cuerpoY: p.y - alto * 0.7 - bob, s: p.s };
  }

  disparar(j, x, y) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 180 || j.recargando > 0) return;
    j.ultimo = ahora;
    if (j.balas <= 0) {
      this.sonido.click();
      this.enviar(j.token, { t: 'fx', k: 'vacio', balas: 0, puntos: j.puntos });
      return;
    }
    j.balas--;
    j.tiros++;
    const p = this.aPantalla(x, y);
    this.disparos.push({ x: p.x, y: p.y, vida: 0.25 });
    this.sonido.disparo();
    const orden = [...this.zombis].filter((z) => z.vida > 0).sort((a, b) => a.z - b.z);
    for (const zb of orden) {
      const c = this.caja(zb);
      const cabeza = Math.hypot(p.x - c.x, p.y - c.cabezaY) < c.cabezaR * 1.25;
      const cuerpo = Math.abs(p.x - c.x) < c.ancho * 0.55 && p.y > c.cabezaY + c.cabezaR * 0.6 && p.y < c.pie;
      if (!cabeza && !cuerpo) continue;
      const dano = cabeza ? 2 : 1;
      zb.vida -= dano;
      zb.golpe = 0.15;
      zb.z += 0.015;
      for (let i = 0; i < 8; i++) this.manchas.push({ x: p.x, y: p.y, vx: azar(-1, 1) * this.h * 0.2, vy: azar(-1, 0.2) * this.h * 0.2, vida: azar(0.3, 0.6), r: azar(2, 5) * c.s + 1 });
      let pts = 10;
      if (zb.vida <= 0) {
        pts = zb.tipo.puntos * (cabeza ? 1.5 : 1);
        j.bajas++;
        if (cabeza) j.cabezas++;
        zb.muerte = 0;
        this.texto(c.x, c.cabezaY - c.cabezaR * 2, cabeza ? `¡A LA CABEZA! +${pts}` : `+${pts}`, j.color);
        this.sonido.tono(160, 0.35, { tipo: 'sawtooth', vol: 0.08, hasta: 60 });
      } else if (cabeza) {
        this.texto(c.x, c.cabezaY - c.cabezaR * 2, '¡cabeza!', '#ffffff', 0.5);
      }
      j.puntos += pts;
      this.sonido.impacto();
      this.enviar(j.token, { t: 'fx', k: 'acierto', grande: zb.vida <= 0, balas: j.balas, puntos: j.puntos });
      return;
    }
    this.enviar(j.token, { t: 'fx', k: 'fallo', balas: j.balas, puntos: j.puntos });
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({
      token: j.token,
      puntos: Math.round(j.puntos),
      extra: j.bajas ? `🧟 ${j.bajas}` : '',
      detalle: `${j.bajas} zombis · ${j.cabezas} a la cabeza · ${j.tiros ? Math.round(((j.bajas + j.cabezas) / j.tiros) * 100) : 0}% puntería`,
    }));
  }

  terminado() {
    return this.casa <= 0 ? '🏚️ ¡Los zombis entraron a la casa!' : false;
  }

  texto(x, y, txt, color, vida = 0.9) {
    this.textos.push({ x, y, txt, color, vida, max: vida });
  }

  nuevaOleada() {
    this.oleada++;
    const jugadores = Math.max(1, [...this.jugadores.values()].filter((j) => j.activo).length);
    this.porSalir = Math.round((4 + this.oleada * 2 + (jugadores - 1) * 2) * this.dif.cantidad);
    this.proximo = 0.5;
    this.cartel = { texto: `OLEADA ${this.oleada}`, vida: 2 };
    this.sonido.tono(110, 0.8, { tipo: 'sawtooth', vol: 0.1, hasta: 70 });
  }

  nuevoZombi() {
    const r = Math.random();
    const grande = this.oleada >= 2 && r < this.dif.grandes + this.oleada * 0.01;
    const corredor = !grande && this.oleada >= 2 && r < 0.25 + this.oleada * 0.02;
    const tipo = grande ? TIPOS.grande : corredor ? TIPOS.corredor : TIPOS.comun;
    this.zombis.push({
      tipo,
      x: azar(-0.85, 0.85),
      z: 1,
      vida: tipo.vida,
      paso: Math.random() * 6,
      ropa: tipo.ropa[(Math.random() * tipo.ropa.length) | 0],
      vel: tipo.vel * this.dif.vel * (1 + this.oleada * 0.04) * azar(0.85, 1.15),
      deriva: azar(-0.05, 0.05),
      golpe: 0,
      muerte: -1,
    });
  }

  actualizar(dt) {
    this.reloj += dt;
    const k = 1 - Math.exp(-dt * 25);
    for (const j of this.jugadores.values()) {
      j.sx += (j.x - j.sx) * k;
      j.sy += (j.y - j.sy) * k;
      if (j.recargando > 0) {
        j.recargando -= dt;
        if (j.recargando <= 0) {
          j.recargando = 0;
          j.balas = BALAS;
          this.enviar(j.token, { t: 'fx', k: 'recarga', balas: j.balas, puntos: Math.round(j.puntos) });
        }
      }
    }
    if (this.jugando) {
      if (this.porSalir > 0) {
        this.proximo -= dt;
        if (this.proximo <= 0) {
          this.nuevoZombi();
          this.porSalir--;
          this.proximo = azar(0.6, 1.6) / (1 + this.oleada * 0.08);
        }
      } else if (!this.zombis.some((z) => z.muerte < 0)) {
        this.pausa -= dt;
        if (this.pausa <= 0) {
          this.nuevaOleada();
          this.pausa = 3;
        }
      }
    }
    for (const zb of this.zombis) {
      zb.golpe = Math.max(0, zb.golpe - dt);
      if (zb.muerte >= 0) {
        zb.muerte += dt;
        continue;
      }
      if (!this.jugando) continue;
      zb.z -= zb.vel * dt * (zb.golpe > 0 ? 0.2 : 1);
      zb.x = limitar(zb.x + zb.deriva * dt, -0.9, 0.9);
      zb.paso += dt * (zb.tipo === TIPOS.corredor ? 12 : 6);
      if (zb.z <= 0) {
        zb.muerte = 1;
        this.casa = Math.max(0, this.casa - zb.tipo.dano);
        this.temblor = 1;
        this.rojo = 0.6;
        this.sonido.explosion();
        this.difundir({ t: 'fx', k: 'dano' });
      }
    }
    this.zombis = this.zombis.filter((zb) => zb.muerte < 0.8);
    for (const m of this.manchas) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vy += this.h * 0.8 * dt;
      m.vida -= dt;
    }
    this.manchas = this.manchas.filter((m) => m.vida > 0);
    for (const s of this.disparos) s.vida -= dt;
    this.disparos = this.disparos.filter((s) => s.vida > 0);
    for (const t of this.textos) {
      t.y -= this.h * 0.05 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
    if (this.cartel) {
      this.cartel.vida -= dt;
      if (this.cartel.vida <= 0) this.cartel = null;
    }
    this.temblor *= Math.exp(-dt * 6);
    this.rojo = Math.max(0, this.rojo - dt);
  }

  asegurarFondo() {
    if (this.fondo) return;
    const f = document.createElement('canvas');
    f.width = this.canvas.width;
    f.height = this.canvas.height;
    const c = f.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { w, h } = this;
    const hz = this.horizonte;
    const cielo = c.createLinearGradient(0, 0, 0, hz);
    cielo.addColorStop(0, '#07040f');
    cielo.addColorStop(1, '#2a1640');
    c.fillStyle = cielo;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 120; i++) {
      c.globalAlpha = Math.random() * 0.7 + 0.1;
      c.fillRect(Math.random() * w, Math.random() * hz, 1.5, 1.5);
    }
    c.globalAlpha = 1;
    const luna = c.createRadialGradient(w * 0.75, h * 0.14, 0, w * 0.75, h * 0.14, h * 0.18);
    luna.addColorStop(0, '#fffbe8');
    luna.addColorStop(0.35, '#f3e9c0');
    luna.addColorStop(0.36, 'rgba(243,233,192,0.35)');
    luna.addColorStop(1, 'rgba(243,233,192,0)');
    c.fillStyle = luna;
    c.fillRect(0, 0, w, hz);
    c.fillStyle = '#120a1f';
    c.beginPath();
    c.moveTo(0, hz);
    for (let x = 0; x <= w; x += w / 30) c.lineTo(x, hz - h * (0.03 + 0.05 * Math.abs(Math.sin(x * 0.013) * Math.cos(x * 0.007))));
    c.lineTo(w, hz);
    c.fill();
    for (const [x, alto] of [[0.08, 0.2], [0.2, 0.14], [0.88, 0.22], [0.96, 0.16]]) {
      c.strokeStyle = '#0c0616';
      c.lineWidth = h * 0.012;
      c.beginPath();
      c.moveTo(w * x, hz);
      c.lineTo(w * x, hz - h * alto);
      for (let i = 0; i < 4; i++) {
        const y = hz - h * alto * (0.5 + i * 0.13);
        c.moveTo(w * x, y);
        c.lineTo(w * x + (i % 2 ? 1 : -1) * h * 0.05, y - h * 0.04);
      }
      c.stroke();
    }
    const suelo = c.createLinearGradient(0, hz, 0, h);
    suelo.addColorStop(0, '#1a1426');
    suelo.addColorStop(1, '#2e2a1f');
    c.fillStyle = suelo;
    c.fillRect(0, hz, w, h - hz);
    const camino = c.createLinearGradient(0, hz, 0, h);
    camino.addColorStop(0, '#2a2433');
    camino.addColorStop(1, '#4a4038');
    c.fillStyle = camino;
    c.beginPath();
    c.moveTo(w * 0.47, hz);
    c.lineTo(w * 0.53, hz);
    c.lineTo(w * 0.85, h);
    c.lineTo(w * 0.15, h);
    c.fill();
    for (let i = 0; i < 14; i++) {
      const x = azar(-1, 1);
      const z = azar(0.15, 1.6);
      if (Math.abs(x) < 0.35) continue;
      const p = this.proyectar(x, z);
      const alto = this.h * 0.12 * p.s;
      c.fillStyle = '#3d3a48';
      c.beginPath();
      c.moveTo(p.x - alto * 0.35, p.y);
      c.lineTo(p.x - alto * 0.35, p.y - alto * 0.7);
      c.arc(p.x, p.y - alto * 0.7, alto * 0.35, Math.PI, 0);
      c.lineTo(p.x + alto * 0.35, p.y);
      c.fill();
      c.fillStyle = '#54506a';
      c.fillRect(p.x - alto * 0.04, p.y - alto * 0.8, alto * 0.08, alto * 0.4);
      c.fillRect(p.x - alto * 0.16, p.y - alto * 0.7, alto * 0.32, alto * 0.07);
    }
    this.fondo = f;
  }

  dibujarZombi(c, zb) {
    const b = this.caja(zb);
    const a = b.alto;
    const alfa = zb.muerte >= 0 ? limitar(1 - zb.muerte / 0.8, 0, 1) : 1;
    c.save();
    c.globalAlpha = alfa;
    c.translate(b.x, b.pie);
    if (zb.muerte >= 0) c.rotate(Math.min(1.4, zb.muerte * 3) * (zb.x > 0 ? 1 : -1));
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.ellipse(0, 0, a * 0.22, a * 0.04, 0, 0, Math.PI * 2);
    c.fill();
    const piel = zb.golpe > 0 ? '#ffffff' : zb.tipo.piel;
    const paso = Math.sin(zb.paso);
    const bob = Math.abs(paso) * a * 0.03;
    c.lineCap = 'round';
    c.strokeStyle = '#2b2233';
    c.lineWidth = a * 0.09;
    c.beginPath();
    c.moveTo(-a * 0.07, -a * 0.42);
    c.lineTo(-a * 0.07 + paso * a * 0.08, 0);
    c.moveTo(a * 0.07, -a * 0.42);
    c.lineTo(a * 0.07 - paso * a * 0.08, 0);
    c.stroke();
    c.fillStyle = zb.ropa;
    c.beginPath();
    c.moveTo(-a * 0.17, -a * 0.76 - bob);
    c.lineTo(a * 0.17, -a * 0.76 - bob);
    c.lineTo(a * 0.15, -a * 0.4);
    c.lineTo(a * 0.05, -a * 0.36);
    c.lineTo(0, -a * 0.42);
    c.lineTo(-a * 0.08, -a * 0.35);
    c.lineTo(-a * 0.15, -a * 0.4);
    c.closePath();
    c.fill();
    c.strokeStyle = piel;
    c.lineWidth = a * 0.065;
    const brazo = Math.sin(zb.paso + 1) * a * 0.03;
    c.beginPath();
    c.moveTo(-a * 0.15, -a * 0.7 - bob);
    c.lineTo(-a * 0.13, -a * 0.62 - bob + brazo);
    c.lineTo(-a * 0.08, -a * 0.6 - bob + brazo);
    c.moveTo(a * 0.15, -a * 0.7 - bob);
    c.lineTo(a * 0.17, -a * 0.6 - bob - brazo);
    c.lineTo(a * 0.12, -a * 0.58 - bob - brazo);
    c.stroke();
    c.fillStyle = piel;
    c.beginPath();
    c.arc(0, -a * 0.86 - bob, a * 0.13, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2b2233';
    c.fillRect(-a * 0.07, -a * 0.8 - bob, a * 0.14, a * 0.025);
    c.fillStyle = zb.muerte >= 0 ? '#333' : '#ffef5a';
    c.beginPath();
    c.arc(-a * 0.05, -a * 0.88 - bob, a * 0.025, 0, Math.PI * 2);
    c.arc(a * 0.05, -a * 0.88 - bob, a * 0.025, 0, Math.PI * 2);
    c.fill();
    if (zb.tipo.vida > 2 && zb.muerte < 0) {
      const ancho = a * 0.3;
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(-ancho / 2, -a * 1.05, ancho, a * 0.03);
      c.fillStyle = '#8aff5d';
      c.fillRect(-ancho / 2, -a * 1.05, ancho * (zb.vida / zb.tipo.vida), a * 0.03);
    }
    c.restore();
  }

  dibujarMira(c, j) {
    const p = this.aPantalla(j.sx, j.sy);
    const r = this.h * 0.035;
    c.globalAlpha = performance.now() - j.visto > 3000 ? 0.35 : 1;
    c.lineWidth = 3;
    c.strokeStyle = j.color;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.moveTo(p.x + dx * r * 0.4, p.y + dy * r * 0.4);
      c.lineTo(p.x + dx * r * 1.4, p.y + dy * r * 1.4);
    }
    c.stroke();
    const fs = Math.max(12, Math.round(this.h * 0.02));
    c.font = `700 ${fs}px Nunito, sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = j.color;
    const estado = j.recargando > 0 ? 'recargando…' : j.balas === 0 ? '¡recarga!' : '•'.repeat(j.balas);
    c.fillText(`${j.nombre} ${estado}`, p.x, p.y + r * 1.5 + fs);
    c.globalAlpha = 1;
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.asegurarFondo();
    c.save();
    if (this.temblor > 0.02) c.translate(azar(-1, 1) * this.temblor * 14, azar(-1, 1) * this.temblor * 14);
    c.drawImage(this.fondo, 0, 0, this.w, this.h);
    c.globalAlpha = 0.12;
    c.fillStyle = '#b9a8d8';
    for (let i = 0; i < 5; i++) {
      const x = ((this.reloj * 20 * (i + 1) + i * 300) % (this.w + 600)) - 300;
      c.beginPath();
      c.ellipse(x, this.horizonte + this.h * (0.04 + i * 0.05), this.w * 0.25, this.h * 0.035, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    const orden = [...this.zombis].sort((a, b) => b.z - a.z);
    for (const zb of orden) this.dibujarZombi(c, zb);
    c.fillStyle = '#8a1c2b';
    for (const m of this.manchas) {
      c.globalAlpha = limitar(m.vida * 2, 0, 1);
      c.beginPath();
      c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    this.baranda(c);
    for (const s of this.disparos) {
      c.globalAlpha = s.vida / 0.25;
      c.fillStyle = '#fff3b0';
      c.beginPath();
      c.arc(s.x, s.y, this.h * 0.025 * (s.vida / 0.25) + 2, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    const fs = Math.max(14, Math.round(this.h * 0.032));
    for (const t of this.textos) rotulo(c, t.txt, t.x, t.y, { tam: fs, color: t.color, alfa: limitar((t.vida / t.max) * 2, 0, 1) });
    c.globalAlpha = 1;
    for (const j of this.jugadores.values()) if (j.activo) this.dibujarMira(c, j);
    c.restore();
    const vi = c.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.35, this.w / 2, this.h / 2, this.h * 0.95);
    vi.addColorStop(0, 'rgba(0,0,0,0)');
    vi.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = vi;
    c.fillRect(0, 0, this.w, this.h);
    if (this.rojo > 0) {
      c.fillStyle = `rgba(200,0,30,${this.rojo * 0.4})`;
      c.fillRect(0, 0, this.w, this.h);
    }
    this.hud(c);
  }

  baranda(c) {
    const y = this.h * 0.93;
    c.fillStyle = '#3b2616';
    c.fillRect(0, y, this.w, this.h - y);
    c.fillStyle = '#5a3a22';
    c.fillRect(0, y - this.h * 0.02, this.w, this.h * 0.025);
    for (let x = 0; x < this.w; x += this.w / 16) c.fillRect(x, y - this.h * 0.08, this.w * 0.012, this.h * 0.08);
    c.fillRect(0, y - this.h * 0.09, this.w, this.h * 0.015);
  }

  hud(c) {
    const s = this.restante != null ? reloj(this.restante) : null;
    hud(c, this.w, this.h, [`OLEADA ${this.oleada}`], [s && `⏱ ${s}`]);
    const tam = Math.max(12, Math.round(Math.min(this.h * 0.028, this.w * 0.03)));
    const y = 12 + tam * 3.1;
    rotulo(c, 'CASA', 16, y + tam, { tam, alinear: 'left', color: '#fffaf0' });
    barra(c, 16 + tam * 4.6, y + tam * 0.1, Math.min(this.w * 0.32, 280), tam, this.casa / CASA, this.casa > 50 ? '#2fa86a' : this.casa > 25 ? '#f2a516' : '#e84a3c');
    if (this.cartel) rotulo(c, this.cartel.texto, this.w / 2, this.h * 0.3, { tam: Math.round(this.h * 0.09), color: '#8aff5d', alfa: limitar(this.cartel.vida, 0, 1) });
  }
}

export default {
  id: 'zombis',
  nombre: 'Noche de Zombis',
  color: '#2fa86a',
  resumen: 'Defiendan la casa de los zombis. A la cabeza vale más.',
  como: 'Apunta y toca ¡DISPARA! Tienes 8 balas: para recargar apunta el celular al piso. Si destruyen la casa, se acaba el nivel.',
  control: { tipo: 'pistola', clave: 'zombis', recarga: 8 },
  crear: (canvas, audio) => new JuegoZombis(canvas, audio.sonido),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 104,
      melodia: [57, null, 60, null, 64, null, 63, null, 57, null, 60, null, 65, 64, 63, null, 57, null, 60, null, 64, null, 67, null, 66, null, 63, null, 60, null, null, null],
      bajo: [33, null, 33, null, 33, null, 36, null, 31, null, 31, null, 32, null, 32, null],
      timbre: 'sawtooth',
      vol: 0.025,
      bombo: true,
    }),
};
