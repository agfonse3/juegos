import { ajustarLienzo, hud, reloj, rotulo } from '../../comun/dibujo.js?v=2';

const G = 30;
const ALTURA = 2.4;
const V0 = Math.sqrt(2 * G * ALTURA);
const ACROBATA_X = 0.2;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);

export const DIFICULTADES = {
  facil: { vel: 4.2, acel: 0.025, hueco: 1.25 },
  normal: { vel: 5, acel: 0.035, hueco: 1 },
  dificil: { vel: 6, acel: 0.05, hueco: 0.82 },
};

export class JuegoCirco {
  constructor(canvas, sonido) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sonido = sonido;
    this.jugadores = new Map();
    this.obstaculos = [];
    this.chispas = [];
    this.textos = [];
    this.jugando = false;
    this.reloj = 0;
    this.distancia = 0;
    this.vel = 5;
    this.dif = DIFICULTADES.normal;
    this.restante = null;
    this.fondo = null;
    this.siguiente = 8;
  }

  ajustar(ancho, alto) {
    Object.assign(this, ajustarLienzo(this.canvas, ancho, alto));
    this.fondo = null;
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.vel = this.dif.vel;
    this.distancia = 0;
    this.obstaculos = [];
    this.chispas = [];
    this.textos = [];
    this.siguiente = 10;
    for (const j of this.jugadores.values()) this.reiniciar(j);
  }

  reiniciar(j) {
    Object.assign(j, { puntos: 0, racha: 0, mejor: 0, saltos: 0, caidas: 0, h: 0, vy: 0, aire: false, aturdido: 0, pedido: 0 });
  }

  jugador(token, datos) {
    let j = this.jugadores.get(token);
    if (!j) {
      j = { token, nombre: '', color: '#fff', activo: true, visto: 0 };
      this.reiniciar(j);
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
    if (m.t === 'salto') j.pedido = 0.15;
  }

  puntajes() {
    return [...this.jugadores.values()].map((j) => ({
      token: j.token,
      puntos: j.puntos,
      extra: j.racha > 1 ? `racha ${j.racha}` : '',
      detalle: `mejor racha ${j.mejor} · ${j.caidas} caídas`,
    }));
  }

  carriles() {
    const lista = [...this.jugadores.values()].filter((j) => j.activo);
    const arriba = this.h * 0.2;
    const alto = (this.h - arriba) / Math.max(1, lista.length);
    return lista.map((j, i) => ({ j, top: arriba + i * alto, alto, suelo: arriba + (i + 1) * alto - alto * 0.12, u: Math.min(alto * 0.25, this.h * 0.1) }));
  }

  generar() {
    while (this.siguiente < this.distancia + 40) {
      const r = Math.random();
      const tipo = r < 0.45 ? 'valla' : r < 0.85 ? 'aro' : 'doble';
      if (tipo === 'doble') {
        this.obstaculos.push({ x: this.siguiente, tipo: 'aro', fase: Math.random() * 6 });
        this.obstaculos.push({ x: this.siguiente + 0.4, tipo: 'valla', fase: 0 });
      } else {
        this.obstaculos.push({ x: this.siguiente, tipo, fase: Math.random() * 6 });
      }
      if (Math.random() < 0.35) this.obstaculos.push({ x: this.siguiente + azar(3, 4.5), tipo: 'estrella', alto: azar(1.6, 2.8), tomada: new Set() });
      this.siguiente += azar(7, 12) * this.dif.hueco * (this.vel / 5);
    }
  }

  actualizar(dt) {
    this.reloj += dt;
    const antes = this.distancia;
    if (this.jugando) {
      this.vel += this.dif.acel * dt;
      this.distancia += this.vel * dt;
      this.generar();
    }
    for (const j of this.jugadores.values()) {
      j.pedido = Math.max(0, j.pedido - dt);
      j.aturdido = Math.max(0, j.aturdido - dt);
      if (j.pedido > 0 && !j.aire && this.jugando) {
        j.aire = true;
        j.vy = V0;
        j.pedido = 0;
        j.saltos++;
        this.sonido.salto();
      }
      if (j.aire) {
        j.vy -= G * dt;
        j.h += j.vy * dt;
        if (j.h <= 0) {
          j.h = 0;
          j.vy = 0;
          j.aire = false;
        }
      }
    }
    if (this.jugando) {
      for (const o of this.obstaculos) {
        const xa = o.x - antes;
        const xd = o.x - this.distancia;
        for (const j of this.jugadores.values()) {
          if (!j.activo) continue;
          if (o.tipo === 'estrella') {
            if (!o.tomada.has(j.token) && Math.abs(xd) < 0.5 && Math.abs(j.h + 1.1 - o.alto) < 0.9) {
              o.tomada.add(j.token);
              this.sumar(j, 50, 'moneda');
            }
            continue;
          }
          if (!(xa > 0 && xd <= 0)) continue;
          if (j.aturdido > 0) continue;
          const ok = o.tipo === 'valla' ? j.h > 0.95 : j.h > 0.85 && j.h < 2.7;
          if (ok) {
            j.racha++;
            j.mejor = Math.max(j.mejor, j.racha);
            this.sumar(j, (o.tipo === 'aro' ? 150 : 100) * (1 + Math.floor(j.racha / 5)), o.tipo === 'aro' ? 'aro' : 'valla');
          } else {
            this.caer(j);
          }
        }
      }
      this.obstaculos = this.obstaculos.filter((o) => o.x - this.distancia > -6);
    }
    for (const c of this.chispas) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += this.h * 0.6 * dt;
      c.vida -= dt;
    }
    this.chispas = this.chispas.filter((c) => c.vida > 0);
    for (const t of this.textos) {
      t.dy -= this.h * 0.05 * dt;
      t.vida -= dt;
    }
    this.textos = this.textos.filter((t) => t.vida > 0);
  }

  sumar(j, pts, tipo) {
    j.puntos += pts;
    this.textos.push({ token: j.token, txt: `+${pts}`, color: j.color, vida: 0.8, dy: 0 });
    if (tipo === 'aro') this.sonido.aro(j.racha);
    else this.sonido.moneda(j.racha);
    this.enviar(j.token, { t: 'fx', k: tipo, puntos: j.puntos, racha: j.racha });
  }

  caer(j) {
    j.racha = 0;
    j.caidas++;
    j.aturdido = 1.4;
    this.sonido.caida();
    this.textos.push({ token: j.token, txt: '¡AY!', color: '#ff5d5d', vida: 0.9, dy: 0 });
    this.enviar(j.token, { t: 'fx', k: 'caida', puntos: j.puntos, racha: 0 });
  }

  asegurarFondo() {
    if (this.fondo) return;
    const f = document.createElement('canvas');
    f.width = this.canvas.width;
    f.height = this.canvas.height;
    const c = f.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { w, h } = this;
    const base = c.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#3a0a14');
    base.addColorStop(1, '#16040a');
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    const franja = w / 14;
    for (let i = 0; i < 15; i++) {
      c.fillStyle = i % 2 ? '#c8202c' : '#f5efe0';
      c.beginPath();
      c.moveTo(w / 2, -h * 0.4);
      c.lineTo(i * franja - franja / 2, h * 0.14);
      c.lineTo(i * franja + franja / 2, h * 0.14);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#ffd400';
    for (let i = 0; i <= 28; i++) {
      c.beginPath();
      c.arc((i * w) / 28, h * 0.14, h * 0.012, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#240610';
    for (let i = 0; i < w / 18; i++) {
      const x = i * 18 + azar(-4, 4);
      const y = h * 0.19 + Math.sin(i) * 3;
      c.beginPath();
      c.arc(x, y, h * 0.018, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x - h * 0.022, y + h * 0.012, h * 0.044, h * 0.04);
    }
    this.fondo = f;
  }

  dibujarAcrobata(c, j, x, suelo, u) {
    const y = suelo - j.h * u;
    const parpadeo = j.aturdido > 0 && Math.floor(this.reloj * 12) % 2 === 0;
    if (parpadeo) return;
    c.save();
    c.translate(x, y);
    if (j.aturdido > 0) c.rotate(Math.sin(this.reloj * 20) * 0.3);
    const rueda = 0.35 * u;
    const giro = this.distancia * 3;
    c.strokeStyle = '#222';
    c.lineWidth = Math.max(2, u * 0.08);
    c.beginPath();
    c.arc(0, -rueda, rueda, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = giro + (i * Math.PI) / 2;
      c.moveTo(0, -rueda);
      c.lineTo(Math.cos(a) * rueda, -rueda + Math.sin(a) * rueda);
    }
    c.stroke();
    c.strokeStyle = '#9aa3ad';
    c.beginPath();
    c.moveTo(0, -rueda);
    c.lineTo(0, -1.0 * u);
    c.stroke();
    const piernas = Math.sin(giro) * 0.15 * u;
    c.strokeStyle = '#2b2b3d';
    c.lineWidth = u * 0.12;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, -1.05 * u);
    c.lineTo(0.1 * u + piernas, -rueda - piernas * 0.5);
    c.moveTo(0, -1.05 * u);
    c.lineTo(-0.1 * u - piernas, -rueda + piernas * 0.5);
    c.stroke();
    c.fillStyle = j.color;
    c.beginPath();
    c.roundRect(-0.22 * u, -1.65 * u, 0.44 * u, 0.65 * u, 0.12 * u);
    c.fill();
    c.strokeStyle = '#ffe9b0';
    c.lineWidth = u * 0.09;
    const brazos = j.aire ? -0.5 : 0.15;
    c.beginPath();
    c.moveTo(-0.2 * u, -1.5 * u);
    c.lineTo(-0.55 * u, (-1.5 + brazos) * u);
    c.moveTo(0.2 * u, -1.5 * u);
    c.lineTo(0.55 * u, (-1.5 + brazos) * u);
    c.stroke();
    c.fillStyle = '#ffe0bd';
    c.beginPath();
    c.arc(0, -1.88 * u, 0.22 * u, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#222';
    c.beginPath();
    c.arc(0.08 * u, -1.92 * u, 0.03 * u, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = j.color;
    c.beginPath();
    c.moveTo(-0.2 * u, -2.02 * u);
    c.lineTo(0.2 * u, -2.02 * u);
    c.lineTo(0.02 * u, -2.45 * u);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(0.02 * u, -2.45 * u, 0.06 * u, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  fuego(c, x, y, r, fase) {
    for (let i = 0; i < 3; i++) {
      const a = Math.sin(this.reloj * 14 + fase + i * 2) * 0.25;
      c.fillStyle = ['#ff3b1f', '#ff9a1f', '#ffe14d'][i];
      const k = 1 - i * 0.28;
      c.beginPath();
      c.moveTo(x - r * k, y);
      c.quadraticCurveTo(x - r * k * 0.6, y - r * 1.6 * k, x + a * r, y - r * 2.4 * k);
      c.quadraticCurveTo(x + r * k * 0.6, y - r * 1.6 * k, x + r * k, y);
      c.fill();
    }
  }

  dibujarObstaculo(c, o, x, suelo, u, atras) {
    if (o.tipo === 'valla') {
      if (!atras) return;
      c.fillStyle = '#7a3b12';
      c.fillRect(x - 0.3 * u, suelo - 0.55 * u, 0.6 * u, 0.55 * u);
      c.fillStyle = '#c8202c';
      c.fillRect(x - 0.34 * u, suelo - 0.62 * u, 0.68 * u, 0.12 * u);
      this.fuego(c, x, suelo - 0.62 * u, 0.22 * u, o.fase + x * 0.01);
    } else if (o.tipo === 'aro') {
      const cy = suelo - 2.75 * u;
      const r = 1.05 * u;
      c.lineWidth = 0.16 * u;
      c.strokeStyle = '#ff9a1f';
      c.beginPath();
      if (atras) c.ellipse(x, cy, r * 0.35, r, 0, Math.PI / 2, (Math.PI * 3) / 2);
      else c.ellipse(x, cy, r * 0.35, r, 0, -Math.PI / 2, Math.PI / 2);
      c.stroke();
      if (!atras) {
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i / 4) * Math.PI;
          this.fuego(c, x + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r, 0.1 * u, o.fase + i);
        }
      } else {
        c.strokeStyle = '#555';
        c.lineWidth = 0.05 * u;
        c.beginPath();
        c.moveTo(x, cy - r);
        c.lineTo(x, cy - r - 2 * u);
        c.stroke();
      }
    } else if (o.tipo === 'estrella' && atras) {
      c.fillStyle = '#ffd400';
      c.beginPath();
      const cy = suelo - o.alto * u - 1.1 * u + u;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5 + this.reloj;
        const rr = (i % 2 ? 0.14 : 0.32) * u;
        c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      c.fill();
    }
  }

  render() {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.asegurarFondo();
    c.drawImage(this.fondo, 0, 0, this.w, this.h);
    const ax = this.w * ACROBATA_X;
    for (const k of this.carriles()) {
      const { j, top, alto, suelo, u } = k;
      c.fillStyle = 'rgba(255,255,255,0.04)';
      c.fillRect(0, top, this.w, alto);
      const piso = c.createLinearGradient(0, suelo, 0, top + alto);
      piso.addColorStop(0, '#7a1020');
      piso.addColorStop(1, '#3d0610');
      c.fillStyle = piso;
      c.fillRect(0, suelo, this.w, top + alto - suelo);
      c.fillStyle = '#ffd400';
      const paso = u * 2;
      const desp = (this.distancia * u) % paso;
      for (let x = -desp; x < this.w; x += paso) c.fillRect(x, suelo, u * 0.9, 3);
      c.save();
      c.beginPath();
      c.rect(0, top, this.w, alto);
      c.clip();
      const visibles = this.obstaculos.filter((o) => {
        const x = ax + (o.x - this.distancia) * u;
        return x > -u * 3 && x < this.w + u * 3;
      });
      for (const o of visibles) {
        if (o.tipo === 'estrella' && o.tomada.has(j.token)) continue;
        this.dibujarObstaculo(c, o, ax + (o.x - this.distancia) * u, suelo, u, true);
      }
      this.dibujarAcrobata(c, j, ax, suelo, u);
      for (const o of visibles) this.dibujarObstaculo(c, o, ax + (o.x - this.distancia) * u, suelo, u, false);
      c.restore();
      const fs = Math.max(12, Math.round(Math.min(alto * 0.16, this.h * 0.03)));
      c.font = `700 ${fs}px Bungee, sans-serif`;
      c.textAlign = 'left';
      c.fillStyle = j.color;
      c.fillText(j.nombre, 12, top + fs * 1.3);
      c.textAlign = 'right';
      c.fillStyle = '#ffffff';
      c.fillText(`${j.puntos}${j.racha > 1 ? ` · racha ${j.racha}` : ''}`, this.w - 12, top + fs * 1.3);
      for (const t of this.textos) {
        if (t.token !== j.token) continue;
        c.globalAlpha = limitar(t.vida * 2, 0, 1);
        rotulo(c, t.txt, ax, suelo - 3 * u + t.dy, { tam: Math.round(fs * 1.3), color: t.color, alfa: limitar(t.vida * 2, 0, 1) });
      }
      c.strokeStyle = 'rgba(255,255,255,0.08)';
      c.beginPath();
      c.moveTo(0, top + alto);
      c.lineTo(this.w, top + alto);
      c.stroke();
    }
    if (!this.carriles().length) {
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.textAlign = 'center';
      c.font = `700 ${Math.round(this.h * 0.04)}px Bungee, sans-serif`;
      c.fillText('Esperando acróbatas…', this.w / 2, this.h * 0.6);
    }
    const s = this.restante != null ? reloj(this.restante) : null;
    hud(c, this.w, this.h, [`${Math.floor(this.distancia)} METROS`], [s && `⏱ ${s}`]);
  }
}

export default {
  id: 'circo',
  nombre: 'Gran Circo',
  color: '#e84a3c',
  resumen: 'Salta los aros de fuego en monociclo.',
  como: 'Levanta el celular de golpe (o toca ¡SALTA!) para saltar las vallas y pasar por el centro de los aros de fuego.',
  control: { tipo: 'salto' },
  crear: (canvas, audio) => new JuegoCirco(canvas, audio.sonido),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 150,
      melodia: [72, 71, 72, 76, 79, null, 76, null, 77, 76, 77, 81, 84, null, 81, null, 79, 78, 79, 83, 86, 84, 83, 81, 79, 77, 76, 74, 72, null, null, null],
      bajo: [48, 55, 52, 55, 48, 55, 52, 55, 53, 60, 57, 60, 55, 62, 59, 62],
      timbre: 'square',
      vol: 0.03,
    }),
};
