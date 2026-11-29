import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { barra, mezclar } from '../../comun/dibujo.js?v=2';

const ALMOHADAS = [[-0.78, 0.28], [0.78, 0.28], [-0.78, -0.42], [0.78, -0.42]];
const DIF = { facil: { vida: 1500, cada: 1.3 }, normal: { vida: 2200, cada: 1.0 }, dificil: { vida: 3000, cada: 0.8 } };
const COLORES_ROBOT = ['#e84a3c', '#2f6fd6', '#8a4fd6', '#2fa86a', '#f2a516'];

class JuegoBoxeo extends JuegoBase {
  nuevoJugador() {
    return { racha: 0, golpes: 0, kos: 0, puno: 0 };
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.ronda = 0;
    this.nuevoRobot();
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  nuevoRobot() {
    this.ronda++;
    this.robot = { vida: this.dif.vida * (1 + (this.ronda - 1) * 0.3), max: this.dif.vida * (1 + (this.ronda - 1) * 0.3), color: COLORES_ROBOT[(this.ronda - 1) % COLORES_ROBOT.length], escudo: 0, proximoEscudo: azar(6, 9), ko: 0, temblor: 0, luces: [0, 0, 0, 0], proxima: 1, golpeadores: new Set() };
  }

  centro() {
    return { x: this.w / 2, y: this.h * 0.52, s: Math.min(this.h * 0.28, this.w * 0.2) };
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando || this.robot.ko > 0) return;
    const { x, y, s } = this.centro();
    const px = this.w / 2 + j.sx * this.w * 0.42;
    const py = this.h * 0.5 - j.sy * this.h * 0.42;
    j.puno = 0.2;
    j.golpes++;
    let mejor = -1;
    let dist = Infinity;
    ALMOHADAS.forEach(([ax, ay], i) => {
      const d = Math.hypot(px - (x + ax * s * 1.6), py - (y - ay * s * 1.6));
      if (d < dist) {
        dist = d;
        mejor = i;
      }
    });
    const r = this.robot;
    const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
    const ax = x + ALMOHADAS[mejor][0] * s * 1.6;
    const ay = y - ALMOHADAS[mejor][1] * s * 1.6;
    if (r.escudo > 0) {
      j.racha = 0;
      this.sumar(j, -20, ax, ay, 'malo');
      this.texto(x, y - s * 1.4, '¡BLOQUEADO!', '#13a8b8');
      this.sonido.tono(300, 0.15, { tipo: 'square', vol: 0.08, hasta: 200 });
      return;
    }
    if (dist > s * 0.9) return;
    const encendida = r.luces[mejor] > 0;
    r.temblor = 0.25;
    r.golpeadores.add(j.token);
    if (encendida) {
      r.luces[mejor] = 0;
      j.racha++;
      const pts = Math.round((50 + fuerza * 100) * Math.min(3, 1 + j.racha / 6));
      r.vida -= pts;
      this.sumar(j, pts, ax, ay, 'bueno', { fuerte: fuerza > 0.8 });
      this.chispas(ax, ay, j.color, 16, 0.6);
      this.sonido.golpe();
      this.sonido.tono(160 + fuerza * 80, 0.12, { tipo: 'square', vol: 0.1, hasta: 80 });
    } else {
      r.vida -= 10;
      j.racha = 0;
      this.sumar(j, 5, ax, ay);
      this.sonido.ruido(0.08, { frec: 700, vol: 0.2 });
    }
    if (r.vida <= 0) {
      r.ko = 2.5;
      for (const t of r.golpeadores) {
        const g = this.jugadores.get(t);
        if (g) {
          g.kos++;
          this.sumar(g, 200, null, null, 'bueno', { fuerte: true });
        }
      }
      this.texto(x, y - s * 0.5, '¡K.O.!', '#f2a516', 2, Math.round(this.h * 0.12));
      this.sonido.explosion();
      this.sonido.moneda(0);
    }
  }

  demo(k) {
    const r = this.robot;
    if (k === 20) r.luces = [1, 0, 0, 1];
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 20);
    for (const j of this.jugadores.values()) j.puno = Math.max(0, j.puno - dt);
    const r = this.robot;
    r.temblor = Math.max(0, r.temblor - dt);
    if (!this.jugando) return;
    if (r.ko > 0) {
      r.ko -= dt;
      if (r.ko <= 0) this.nuevoRobot();
      return;
    }
    r.luces = r.luces.map((l) => Math.max(0, l - dt));
    if (r.escudo > 0) {
      r.escudo -= dt;
    } else {
      r.proximoEscudo -= dt;
      if (r.proximoEscudo <= 0) {
        r.escudo = 1.6;
        r.proximoEscudo = azar(6, 10);
        r.luces = [0, 0, 0, 0];
        this.sonido.tono(500, 0.3, { tipo: 'sawtooth', vol: 0.06, hasta: 900 });
      }
      r.proxima -= dt;
      if (r.proxima <= 0) {
        const libres = [0, 1, 2, 3].filter((i) => r.luces[i] <= 0);
        const i = libres[(Math.random() * libres.length) | 0];
        if (i != null) r.luces[i] = 1.3;
        if (this.activos().length > 2 && Math.random() < 0.5 && libres.length > 1) r.luces[libres.find((k) => k !== i)] = 1.3;
        r.proxima = this.dif.cada * azar(0.7, 1.2);
      }
    }
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('ring', (x) => {
        const g = x.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, h);
        g.addColorStop(0, '#5a3d6e');
        g.addColorStop(1, '#1d1a2b');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(255,255,255,0.08)';
        for (let i = 0; i < 4; i++) {
          x.beginPath();
          x.moveTo(w * (0.2 + i * 0.2), 0);
          x.lineTo(w * (0.1 + i * 0.27), h);
          x.lineTo(w * (0.25 + i * 0.27), h);
          x.closePath();
          x.fill();
        }
        x.fillStyle = '#c94a4a';
        x.fillRect(0, h * 0.82, w, h * 0.18);
        x.strokeStyle = TINTA;
        x.lineWidth = 3;
        for (const [y, color] of [[0.6, '#e84a3c'], [0.68, '#fffaf0'], [0.76, '#2f6fd6']]) {
          x.strokeStyle = TINTA;
          x.lineWidth = 9;
          x.beginPath();
          x.moveTo(0, h * y);
          x.lineTo(w, h * y);
          x.stroke();
          x.strokeStyle = color;
          x.lineWidth = 5;
          x.stroke();
        }
      }),
      0,
      0,
      w,
      h,
    );
    const r = this.robot;
    const { x, y, s } = this.centro();
    const sac = r.temblor > 0 ? Math.sin(this.reloj * 60) * s * 0.03 : 0;
    const caida = r.ko > 0 ? Math.min(1, (2.5 - r.ko) * 2) : 0;
    c.save();
    c.translate(x + sac, y + caida * s * 0.6);
    c.rotate(caida * 0.5);
    c.lineWidth = 4;
    c.strokeStyle = TINTA;
    const cuerpo = mezclar(r.color, '#ffffff', 0.15);
    c.fillStyle = mezclar(r.color, '#000000', 0.25);
    c.beginPath();
    c.roundRect(-s * 0.7, s * 0.1, s * 1.4, s * 1.2, s * 0.25);
    c.fill();
    c.stroke();
    c.fillStyle = cuerpo;
    c.beginPath();
    c.roundRect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.1, s * 0.35);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.beginPath();
    c.roundRect(-s * 0.6, -s * 0.62, s * 1.2, s * 0.5, s * 0.15);
    c.fill();
    c.fillStyle = r.ko > 0 ? '#6b6478' : '#ffe14d';
    if (r.ko > 0) {
      c.font = `${Math.round(s * 0.3)}px Bungee, sans-serif`;
      c.textAlign = 'center';
      c.fillText('X  X', 0, -s * 0.27);
    } else {
      c.beginPath();
      c.roundRect(-s * 0.42, -s * 0.47, s * 0.26, s * 0.18, s * 0.06);
      c.roundRect(s * 0.16, -s * 0.47, s * 0.26, s * 0.18, s * 0.06);
      c.fill();
    }
    c.fillStyle = '#9aa3ad';
    c.beginPath();
    c.roundRect(-s * 0.08, -s * 1.15, s * 0.16, s * 0.3, s * 0.05);
    c.fill();
    c.stroke();
    c.fillStyle = r.color;
    c.beginPath();
    c.arc(0, -s * 1.18, s * 0.12, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
    c.lineCap = 'round';
    for (const [ax, ay] of ALMOHADAS) {
      for (const [ancho, color] of [[s * 0.22, TINTA], [s * 0.14, '#9aa3ad']]) {
        c.strokeStyle = color;
        c.lineWidth = ancho;
        c.beginPath();
        c.moveTo(x + Math.sign(ax) * s * 0.75 + sac, y - ay * s * 0.6);
        c.lineTo(x + ax * s * 1.6 + sac, y - ay * s * 1.6);
        c.stroke();
      }
    }
    ALMOHADAS.forEach(([ax, ay], i) => {
      const px = x + ax * s * 1.6 + sac;
      const py = y - ay * s * 1.6;
      const luz = r.luces[i] > 0 && r.ko <= 0;
      c.lineWidth = 4;
      c.strokeStyle = TINTA;
      c.fillStyle = luz ? '#f2a516' : '#fffaf0';
      c.beginPath();
      c.arc(px, py, s * 0.42, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = luz ? '#e84a3c' : '#d7d0c2';
      c.beginPath();
      c.arc(px, py, s * 0.24, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      if (luz) {
        c.strokeStyle = '#f2a516';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(px, py, s * (0.5 + (1 - r.luces[i] / 1.3) * 0.25), 0, Math.PI * 2);
        c.stroke();
      }
    });
    if (r.escudo > 0) {
      c.globalAlpha = 0.35 + Math.sin(this.reloj * 20) * 0.1;
      c.fillStyle = '#13a8b8';
      c.beginPath();
      c.ellipse(x, y - s * 0.1, s * 2.4, s * 1.9, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = TINTA;
      c.lineWidth = 4;
      c.stroke();
      rotulo(c, '¡ESCUDO! NO PEGUES', x, y - s * 2, { tam: Math.round(h * 0.04), color: '#13a8b8' });
    }
    for (const j of this.activos()) {
      const px = w / 2 + j.sx * w * 0.42;
      const py = h * 0.5 - j.sy * h * 0.42;
      const k = j.puno > 0 ? 1 - j.puno / 0.2 : 1;
      const tam = h * 0.05 * (1.3 - k * 0.3);
      c.lineWidth = 4;
      c.strokeStyle = TINTA;
      c.fillStyle = j.color;
      c.beginPath();
      c.roundRect(px - tam * 0.8, py - tam * 0.7, tam * 1.6, tam * 1.3, tam * 0.5);
      c.fill();
      c.stroke();
      c.fillStyle = mezclar(j.color, '#ffffff', 0.35);
      c.beginPath();
      c.roundRect(px - tam * 1.0, py - tam * 0.2, tam * 0.5, tam * 0.7, tam * 0.2);
      c.fill();
      c.stroke();
      c.fillStyle = '#fffaf0';
      c.fillRect(px - tam * 0.7, py + tam * 0.45, tam * 1.4, tam * 0.25);
      c.strokeRect(px - tam * 0.7, py + tam * 0.45, tam * 1.4, tam * 0.25);
      rotulo(c, j.nombre, px, py + tam * 1.4, { tam: Math.max(11, Math.round(h * 0.022)), color: j.color });
    }
    this.dibujarComun(c);
    this.marcador(c, [`ROBOT ${this.ronda}`]);
    const ancho = Math.min(w * 0.4, 360);
    barra(c, w / 2 - ancho / 2, h * 0.1, ancho, Math.max(12, h * 0.025), r.vida / r.max, r.color);
  }

  detalle(j) {
    return `${j.golpes} golpes · ${j.kos} nocauts`;
  }
}

export default {
  id: 'boxeo',
  nombre: 'Robo Box',
  color: '#c94a4a',
  resumen: 'Golpea las almohadillas que se encienden.',
  como: 'Apunta tu guante a la almohadilla amarilla y lanza el puño con el celular (o toca ¡PUÑO!). Cuando sale el escudo azul, no pegues.',
  control: { tipo: 'golpe', apuntar: true, clave: 'boxeo', boton: '🥊 ¡PUÑO!', umbral: 12 },
  crear: (canvas, audio) => new JuegoBoxeo(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 128, melodia: [52, null, 52, 55, null, 52, 57, null, 52, null, 52, 55, null, 59, 57, null], bajo: [28, null, 28, null, 31, null, 33, null], timbre: 'sawtooth', vol: 0.02, bombo: true }),
};
