import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla, barra } from '../../comun/dibujo.js?v=2';

const COLS = 64;
const FILAS = 36;

class JuegoGrafiti extends JuegoBase {
  nuevoJugador() {
    return { pinta: false, celdas: 0, enviado: 0 };
  }

  preparar() {
    this.dueno = new Array(COLS * FILAS).fill(null);
    this.pintura = null;
    this.rodillo = null;
    this.proximoRodillo = 14;
    this.cuenta = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  alAjustar() {
    this.pintura = null;
  }

  lienzoPintura() {
    if (!this.pintura) {
      this.pintura = document.createElement('canvas');
      this.pintura.width = Math.round(this.w * Math.min(this.dpr, 1.5));
      this.pintura.height = Math.round(this.h * Math.min(this.dpr, 1.5));
      this.pc = this.pintura.getContext('2d');
      this.pc.setTransform(this.pintura.width / this.w, 0, 0, this.pintura.height / this.h, 0, 0);
      if (this.dueno) {
        const cw = this.w / COLS;
        const ch = this.h / FILAS;
        this.dueno.forEach((t, i) => {
          const j = t && this.jugadores.get(t);
          if (!j) return;
          this.pc.fillStyle = j.color;
          this.pc.fillRect((i % COLS) * cw, Math.floor(i / COLS) * ch, cw + 1, ch + 1);
        });
      }
    }
    return this.pintura;
  }

  alMensaje(j, m) {
    if (m.t === 'gatillo') {
      j.pinta = !!m.on;
      if (j.pinta) this.sonido.ruido(0.3, { tipo: 'highpass', frec: 3000, vol: 0.08 });
    }
  }

  demo(k) {
    for (const j of this.jugadores.values()) {
      j.pinta = true;
      j.x = Math.sin(k * 0.08 + j.token.length) * 0.9;
      j.y = Math.cos(k * 0.11 + j.token.length * 2) * 0.6;
      j.sx = j.x;
      j.sy = j.y;
    }
  }

  punto(j) {
    return { x: this.w / 2 + j.sx * this.w * 0.5, y: this.h * 0.52 - j.sy * this.h * 0.5 };
  }

  rociar(j, dt) {
    const p = this.punto(j);
    const r = this.h * 0.07;
    const c = this.pc;
    c.fillStyle = j.color;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.pow(Math.random(), 0.6) * r;
      const s = azar(1.5, 4.5);
      c.globalAlpha = azar(0.5, 1);
      c.beginPath();
      c.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 0.25;
    c.beginPath();
    c.arc(p.x, p.y, r * 0.75, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    const cw = this.w / COLS;
    const ch = this.h / FILAS;
    const x0 = Math.floor((p.x - r * 0.75) / cw);
    const x1 = Math.floor((p.x + r * 0.75) / cw);
    const y0 = Math.floor((p.y - r * 0.75) / ch);
    const y1 = Math.floor((p.y + r * 0.75) / ch);
    for (let y = Math.max(0, y0); y <= Math.min(FILAS - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x++) {
        if (Math.hypot((x + 0.5) * cw - p.x, (y + 0.5) * ch - p.y) < r * 0.75) this.dueno[y * COLS + x] = j.token;
      }
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 16);
    if (!this.dueno) return;
    this.lienzoPintura();
    if (this.jugando) {
      for (const j of this.activos()) if (j.pinta) this.rociar(j, dt);
      if (this.rodillo) {
        const r = this.rodillo;
        r.x += r.v * dt;
        const ancho = this.w * 0.08;
        this.pc.clearRect(r.x - ancho / 2, 0, ancho, this.h);
        const cw = this.w / COLS;
        for (let x = Math.floor((r.x - ancho / 2) / cw); x <= Math.floor((r.x + ancho / 2) / cw); x++) {
          if (x < 0 || x >= COLS) continue;
          for (let y = 0; y < FILAS; y++) this.dueno[y * COLS + x] = null;
        }
        if (r.x > this.w + ancho || r.x < -ancho) this.rodillo = null;
      } else {
        this.proximoRodillo -= dt;
        if (this.proximoRodillo <= 0) {
          const izq = Math.random() < 0.5;
          this.rodillo = { x: izq ? -this.w * 0.05 : this.w * 1.05, v: (izq ? 1 : -1) * this.w * 0.12 };
          this.proximoRodillo = azar(12, 18);
          this.sonido.tono(120, 0.6, { tipo: 'sawtooth', vol: 0.05, hasta: 90 });
        }
      }
    }
    this.cuenta += dt;
    if (this.cuenta > 0.4) {
      this.cuenta = 0;
      const total = new Map();
      for (const t of this.dueno) if (t) total.set(t, (total.get(t) || 0) + 1);
      for (const j of this.jugadores.values()) {
        j.celdas = total.get(j.token) || 0;
        j.puntos = j.celdas * 2;
        if (j.puntos !== j.enviado) {
          j.enviado = j.puntos;
          this.enviar(j.token, { t: 'fx', k: 'puntos', puntos: j.puntos });
        }
      }
    }
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('muro', (x) => {
        x.fillStyle = '#b5654a';
        x.fillRect(0, 0, w, h);
        const alto = h / 18;
        const ancho = alto * 2.2;
        x.strokeStyle = '#8a4a36';
        x.lineWidth = 3;
        for (let fila = 0; fila < 19; fila++) {
          const off = fila % 2 ? ancho / 2 : 0;
          for (let col = -1; col < w / ancho + 1; col++) {
            const tono = 0.9 + Math.random() * 0.2;
            x.fillStyle = `rgb(${Math.round(181 * tono)},${Math.round(101 * tono)},${Math.round(74 * tono)})`;
            x.fillRect(col * ancho + off, fila * alto, ancho, alto);
            x.strokeRect(col * ancho + off, fila * alto, ancho, alto);
          }
        }
        x.fillStyle = 'rgba(0,0,0,0.15)';
        x.fillRect(0, h * 0.92, w, h * 0.08);
      }),
      0,
      0,
      w,
      h,
    );
    if (this.dueno) c.drawImage(this.lienzoPintura(), 0, 0, w, h);
    if (this.rodillo) {
      const r = this.rodillo;
      const ancho = w * 0.08;
      c.fillStyle = '#fffaf0';
      c.strokeStyle = TINTA;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(r.x - ancho / 2, h * 0.02, ancho, h * 0.96, ancho * 0.3);
      c.fill();
      c.stroke();
      c.fillStyle = '#9aa3ad';
      for (let y = h * 0.06; y < h * 0.95; y += h * 0.06) c.fillRect(r.x - ancho * 0.35, y, ancho * 0.7, 4);
      rotulo(c, '¡LIMPIANDO!', r.x, h * 0.5, { tam: Math.round(h * 0.03), color: '#2f6fd6' });
    }
    for (const j of this.activos()) {
      const p = this.punto(j);
      const s = h * 0.045;
      c.save();
      c.translate(p.x + s * 0.9, p.y + s * 0.9);
      c.rotate(-0.6);
      c.fillStyle = j.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(-s * 0.35, -s * 0.4, s * 0.7, s * 1.5, s * 0.2);
      c.fill();
      c.stroke();
      c.fillStyle = '#d7dde5';
      c.beginPath();
      c.roundRect(-s * 0.2, -s * 0.75, s * 0.4, s * 0.35, s * 0.08);
      c.fill();
      c.stroke();
      c.restore();
      c.strokeStyle = j.pinta ? j.color : TINTA;
      c.lineWidth = 3;
      c.setLineDash(j.pinta ? [] : [6, 6]);
      c.beginPath();
      c.arc(p.x, p.y, h * 0.05, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      rotulo(c, j.nombre, p.x, p.y - h * 0.07, { tam: Math.max(11, Math.round(h * 0.022)), color: j.color });
    }
    const lista = this.activos().slice().sort((a, b) => b.celdas - a.celdas);
    const ancho = Math.min(w * 0.5, 420);
    let x = w / 2 - ancho / 2;
    c.fillStyle = 'rgba(29,26,43,0.4)';
    c.fillRect(x, h - 26, ancho, 14);
    for (const j of lista) {
      const parte = (j.celdas / (COLS * FILAS)) * ancho;
      c.fillStyle = j.color;
      c.fillRect(x, h - 26, parte, 14);
      x += parte;
    }
    c.strokeStyle = TINTA;
    c.lineWidth = 3;
    c.strokeRect(w / 2 - ancho / 2, h - 26, ancho, 14);
    this.dibujarComun(c);
    this.marcador(c, ['GRAFITI']);
  }

  detalle(j) {
    return `${Math.round((j.celdas / (COLS * FILAS)) * 100)}% del muro`;
  }
}

export default {
  id: 'grafiti',
  nombre: 'Grafiti',
  color: '#b5654a',
  resumen: 'Pinta la mayor parte del muro con tu color.',
  como: 'Apunta al muro y mantén presionado ¡PINTA! para rociar tu color. Pinta encima de los demás. ¡Cuidado con el rodillo que limpia!',
  control: { tipo: 'pistola', clave: 'grafiti', boton: '🎨 ¡PINTA!<small>mantén presionado</small>', mantener: true },
  crear: (canvas, audio) => new JuegoGrafiti(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 92, melodia: [62, null, 65, 67, null, 65, 62, null, 60, null, 62, null, 65, 62, null, null], bajo: [38, null, 38, 41, null, 43, null, 41], timbre: 'square', vol: 0.025, bombo: true }),
};
