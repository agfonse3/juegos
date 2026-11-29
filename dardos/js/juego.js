import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla } from '../../comun/dibujo.js?v=2';

const SECTORES = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const VUELO = 0.3;

class JuegoDardos extends JuegoBase {
  nuevoJugador() {
    return { dardos: [], quedan: 3, recoger: 0, centros: 0, lanzados: 0 };
  }

  preparar(opc) {
    this.temblor = { facil: 0.01, normal: 0.018, dificil: 0.028 }[opc.dif] || 0.018;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  tablero() {
    return { x: this.w / 2, y: this.h * 0.53, r: Math.min(this.h * 0.4, this.w * 0.3) };
  }

  apunta(j) {
    const t = this.reloj + j.token.length;
    const a = this.temblor * this.h;
    return {
      x: this.w / 2 + j.sx * this.w * 0.45 + Math.sin(t * 2.1) * a + Math.sin(t * 5.3) * a * 0.4,
      y: this.h * 0.5 - j.sy * this.h * 0.45 + Math.cos(t * 1.7) * a + Math.sin(t * 4.1) * a * 0.4,
    };
  }

  valor(x, y) {
    const { x: cx, y: cy, r } = this.tablero();
    const d = Math.hypot(x - cx, y - cy) / r;
    if (d > 1) return { pts: 0, txt: 'FUERA' };
    if (d < 0.05) return { pts: 50, txt: '¡CENTRO!' };
    if (d < 0.11) return { pts: 25, txt: '25' };
    const ang = (Math.atan2(y - cy, x - cx) + Math.PI / 2 + Math.PI / 20 + Math.PI * 4) % (Math.PI * 2);
    const sector = SECTORES[Math.floor(ang / (Math.PI / 10)) % 20];
    if (d > 0.55 && d < 0.62) return { pts: sector * 3, txt: `TRIPLE ${sector}` };
    if (d > 0.92) return { pts: sector * 2, txt: `DOBLE ${sector}` };
    return { pts: sector, txt: String(sector) };
  }

  alMensaje(j, m) {
    if (m.t !== 'disparo' || !this.jugando || j.quedan <= 0) return;
    const p = this.apunta(j);
    j.quedan--;
    j.lanzados++;
    j.dardos.push({ x: p.x + azar(-1, 1) * this.h * 0.008, y: p.y + azar(-1, 1) * this.h * 0.008, t: 0, desdeX: this.w / 2 + (j.sx * this.w) / 3, clavado: false });
    this.sonido.ruido(0.2, { tipo: 'bandpass', frec: 1200, hasta: 3000, vol: 0.12 });
  }

  demo(k) {
    if (k === 5 || k === 20 || k === 35) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'disparo' });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 12);
    for (const j of this.activos()) {
      for (const d of j.dardos) {
        if (d.clavado) continue;
        d.t += dt;
        if (d.t >= VUELO) {
          d.clavado = true;
          const v = this.valor(d.x, d.y);
          if (v.pts === 50) j.centros++;
          this.sonido.tono(v.pts ? 300 : 150, 0.08, { tipo: 'square', vol: 0.1, hasta: 120 });
          if (v.pts) this.sumar(j, v.pts, d.x, d.y - this.h * 0.05, 'bueno', { fuerte: v.pts >= 40 });
          else this.avisar(j, 'malo');
          this.texto(d.x, d.y - this.h * 0.1, v.txt, '#fffaf0', 0.8, Math.round(this.h * 0.03));
        }
      }
      if (j.quedan <= 0 && j.dardos.every((d) => d.clavado)) {
        j.recoger += dt;
        if (j.recoger > 1.4) {
          j.dardos = [];
          j.quedan = 3;
          j.recoger = 0;
        }
      }
    }
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    const { x: cx, y: cy, r } = this.tablero();
    c.drawImage(
      this.capa('pared', (x) => {
        x.fillStyle = '#3d5a4a';
        x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(0,0,0,0.12)';
        x.lineWidth = 2;
        for (let i = 0; i < w; i += 46) {
          x.beginPath();
          x.moveTo(i, 0);
          x.lineTo(i, h);
          x.stroke();
        }
        x.fillStyle = 'rgba(0,0,0,0.3)';
        x.beginPath();
        x.arc(cx + 10, cy + 12, r * 1.16, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#2b2338';
        x.strokeStyle = TINTA;
        x.lineWidth = 4;
        x.beginPath();
        x.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
        x.fill();
        x.stroke();
        for (let i = 0; i < 20; i++) {
          const a0 = -Math.PI / 2 - Math.PI / 20 + (i * Math.PI) / 10;
          const a1 = a0 + Math.PI / 10;
          const anillos = [
            [1, 0.92, i % 2 ? '#e84a3c' : '#2fa86a'],
            [0.92, 0.62, i % 2 ? '#f4e3c3' : '#1d1a2b'],
            [0.62, 0.55, i % 2 ? '#e84a3c' : '#2fa86a'],
            [0.55, 0.11, i % 2 ? '#f4e3c3' : '#1d1a2b'],
          ];
          for (const [ra, rb, color] of anillos) {
            x.fillStyle = color;
            x.beginPath();
            x.arc(cx, cy, r * ra, a0, a1);
            x.arc(cx, cy, r * rb, a1, a0, true);
            x.closePath();
            x.fill();
          }
          x.fillStyle = '#fffaf0';
          x.font = `${Math.round(r * 0.09)}px Bungee, sans-serif`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          const am = (a0 + a1) / 2;
          x.fillText(String(SECTORES[i]), cx + Math.cos(am) * r * 1.08, cy + Math.sin(am) * r * 1.08);
        }
        x.fillStyle = '#2fa86a';
        x.beginPath();
        x.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#e84a3c';
        x.beginPath();
        x.arc(cx, cy, r * 0.05, 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = '#b8b0a0';
        x.lineWidth = 1.5;
        for (const ra of [1, 0.92, 0.62, 0.55, 0.11, 0.05]) {
          x.beginPath();
          x.arc(cx, cy, r * ra, 0, Math.PI * 2);
          x.stroke();
        }
      }),
      0,
      0,
      w,
      h,
    );
    const lista = this.activos();
    for (const j of lista) {
      for (const d of j.dardos) {
        const k = d.clavado ? 1 : d.t / VUELO;
        const x = d.desdeX + (d.x - d.desdeX) * k;
        const y = h * 1.05 + (d.y - h * 1.05) * k - Math.sin(k * Math.PI) * h * 0.1;
        const s = h * (0.07 - k * 0.035);
        c.save();
        c.translate(x, y);
        c.rotate(-0.5);
        c.strokeStyle = TINTA;
        c.lineWidth = 2;
        c.fillStyle = '#9aa3ad';
        c.fillRect(0, -s * 0.06, s * 1.2, s * 0.12);
        c.strokeRect(0, -s * 0.06, s * 1.2, s * 0.12);
        c.fillStyle = j.color;
        c.beginPath();
        c.moveTo(s * 1.0, 0);
        c.lineTo(s * 1.5, -s * 0.3);
        c.lineTo(s * 1.4, 0);
        c.lineTo(s * 1.5, s * 0.3);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
      const p = this.apunta(j);
      this.mira(c, j, p.x, p.y, h * 0.035);
    }
    lista.forEach((j, i) => {
      const tam = Math.max(11, Math.round(h * 0.022));
      pastilla(c, 14, h - (i + 1) * tam * 2.3 - 6, `${j.nombre} ${'➶'.repeat(j.quedan)}`, { tam, fondo: j.color, color: '#fffaf0' });
    });
    this.dibujarComun(c);
    this.marcador(c, ['DARDOS']);
  }

  detalle(j) {
    return `${j.lanzados} dardos · ${j.centros} al centro`;
  }
}

export default {
  id: 'dardos',
  nombre: 'Dardos',
  color: '#2fa86a',
  resumen: 'Apunta al centro y lanza con un movimiento de muñeca.',
  como: 'Apunta con el celular (la mira tiembla un poco, ¡como de verdad!) y lanza con un movimiento rápido hacia la pantalla o tocando ¡LANZA! Tienes 3 dardos por turno.',
  control: { tipo: 'pistola', clave: 'dardos', boton: '🎯 ¡LANZA!', gesto: true },
  crear: (canvas, audio) => new JuegoDardos(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 100, melodia: [69, null, 72, null, 76, 74, 72, null, 71, null, 74, null, 72, null, null, null], bajo: [45, null, 52, null, 50, null, 52, null], timbre: 'triangle', vol: 0.035 }),
};
