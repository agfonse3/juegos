import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla } from '../../comun/dibujo.js?v=2';

const VENTANA = 0.16;
const DIF = { facil: { viaje: 1.5, pausa: 2.6 }, normal: { viaje: 1.15, pausa: 2.2 }, dificil: { viaje: 0.9, pausa: 1.9 } };

class JuegoBeisbol extends JuegoBase {
  nuevoJugador() {
    return { jonrones: 0, hits: 0, ultimo: null, swing: 0 };
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.lanzamiento = null;
    this.proximo = 1.5;
    this.vuelos = [];
    this.lanzador = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    j.swing = 0.35;
    const l = this.lanzamiento;
    if (!l || l.bateo.has(j.token)) return;
    l.bateo.add(j.token);
    const t = l.t - 0.08;
    const error = Math.abs(t - l.viaje);
    if (error > VENTANA) {
      this.avisar(j, 'malo');
      this.texto(this.xBateador(j), this.h * 0.62, '¡STRIKE!', '#e84a3c', 0.9);
      return;
    }
    const calidad = 1 - error / VENTANA;
    const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
    const metros = Math.round(30 + calidad * fuerza * 110 + azar(-5, 5));
    const jonron = metros >= 105;
    j.hits++;
    if (jonron) j.jonrones++;
    const pts = metros + (jonron ? 150 : 0);
    const temprano = t < l.viaje;
    this.vuelos.push({ x0: this.xBateador(j), dir: (temprano ? -1 : 1) * azar(0.1, 0.6) * (1 - calidad * 0.5), metros, t: 0, color: j.color, jonron });
    this.sumar(j, pts, this.xBateador(j), this.h * 0.55, 'bueno', { fuerte: jonron });
    this.texto(this.xBateador(j), this.h * 0.47, jonron ? '¡JONRÓN!' : `${metros} m`, jonron ? '#f2a516' : '#fffaf0', 1.3, Math.round(this.h * (jonron ? 0.06 : 0.04)));
    this.sonido.tono(1400, 0.06, { tipo: 'square', vol: 0.12 });
    this.sonido.ruido(0.08, { tipo: 'highpass', frec: 2000, vol: 0.3 });
    if (jonron) this.sonido.moneda(4);
  }

  demo(k) {
    if (k === 40) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.9 });
  }

  xBateador(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    return this.w * ((i + 0.5) / Math.max(1, lista.length)) * 0.8 + this.w * 0.1;
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    for (const j of this.jugadores.values()) j.swing = Math.max(0, j.swing - dt);
    if (this.jugando) {
      if (!this.lanzamiento) {
        this.proximo -= dt;
        this.lanzador = Math.min(1, this.lanzador + dt * 2);
        if (this.proximo <= 0) {
          this.lanzamiento = { t: 0, viaje: this.dif.viaje * azar(0.85, 1.2), curva: azar(-0.3, 0.3), bateo: new Set() };
          this.lanzador = 0;
          this.sonido.ruido(0.25, { tipo: 'bandpass', frec: 500, hasta: 1500, vol: 0.15 });
        }
      } else {
        const l = this.lanzamiento;
        l.t += dt;
        if (l.t > l.viaje + 0.5) {
          for (const j of this.activos()) {
            if (!l.bateo.has(j.token)) {
              this.texto(this.xBateador(j), this.h * 0.62, '¡STRIKE!', '#e84a3c', 0.9);
              this.avisar(j, 'malo');
            }
          }
          this.lanzamiento = null;
          this.proximo = this.dif.pausa * azar(0.8, 1.2);
        }
      }
    }
    for (const v of this.vuelos) v.t += dt;
    this.vuelos = this.vuelos.filter((v) => v.t < 2.2);
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('estadio', (x) => {
        const cielo = x.createLinearGradient(0, 0, 0, h * 0.4);
        cielo.addColorStop(0, '#2c4f8a');
        cielo.addColorStop(1, '#8fb9e8');
        x.fillStyle = cielo;
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#3a3550';
        x.fillRect(0, h * 0.16, w, h * 0.2);
        const colores = ['#e84a3c', '#f2a516', '#2f6fd6', '#fffaf0', '#2fa86a', '#e8579a'];
        for (let i = 0; i < 420; i++) {
          x.fillStyle = colores[i % colores.length];
          x.globalAlpha = 0.75;
          x.beginPath();
          x.arc(Math.random() * w, h * 0.18 + Math.random() * h * 0.16, h * 0.007, 0, Math.PI * 2);
          x.fill();
        }
        x.globalAlpha = 1;
        x.fillStyle = '#2b8a4a';
        x.fillRect(0, h * 0.35, w, h);
        x.fillStyle = '#c98d52';
        x.beginPath();
        x.moveTo(w * 0.5, h * 0.4);
        x.lineTo(w * 0.92, h * 0.72);
        x.lineTo(w * 0.5, h * 1.02);
        x.lineTo(w * 0.08, h * 0.72);
        x.closePath();
        x.fill();
        x.fillStyle = '#35a35a';
        x.beginPath();
        x.moveTo(w * 0.5, h * 0.47);
        x.lineTo(w * 0.8, h * 0.72);
        x.lineTo(w * 0.5, h * 0.93);
        x.lineTo(w * 0.2, h * 0.72);
        x.closePath();
        x.fill();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(w * 0.5, h * 0.95);
        x.lineTo(0, h * 0.55);
        x.moveTo(w * 0.5, h * 0.95);
        x.lineTo(w, h * 0.55);
        x.stroke();
        x.fillStyle = '#c98d52';
        x.beginPath();
        x.ellipse(w * 0.5, h * 0.55, w * 0.05, h * 0.025, 0, 0, Math.PI * 2);
        x.fill();
      }),
      0,
      0,
      w,
      h,
    );
    const px = w * 0.5;
    const py = h * 0.5;
    const s = h * 0.05;
    c.lineWidth = 3;
    c.strokeStyle = TINTA;
    c.fillStyle = '#fffaf0';
    c.beginPath();
    c.roundRect(px - s * 0.35, py - s * 0.9, s * 0.7, s * 0.9, s * 0.2);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffd9b0';
    c.beginPath();
    c.arc(px, py - s * 1.15, s * 0.3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#2f6fd6';
    c.beginPath();
    c.arc(px, py - s * 1.25, s * 0.3, Math.PI, 0);
    c.fill();
    c.stroke();
    const brazo = this.lanzamiento ? Math.min(1, this.lanzamiento.t * 5) : 0;
    c.beginPath();
    c.moveTo(px + s * 0.3, py - s * 0.7);
    c.lineTo(px + s * (0.6 - brazo * 0.9), py - s * (1.3 - brazo * 0.8));
    c.stroke();
    const l = this.lanzamiento;
    if (l) {
      const k = limitar(l.t / l.viaje, 0, 1.4);
      const z = 1 - k;
      const sc = 1 / (0.25 + Math.max(z, 0) * 3);
      const bx = px + l.curva * w * 0.08 * k * k;
      const by = py - s * 0.8 + (h * 0.82 - (py - s * 0.8)) * Math.pow(k, 1.6);
      const r = h * 0.006 * sc;
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(bx, by + r * 3, r, r * 0.35, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(bx, by, r, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.strokeStyle = '#e84a3c';
      c.beginPath();
      c.arc(bx - r * 0.6, by, r * 0.6, -0.8, 0.8);
      c.arc(bx + r * 0.6, by, r * 0.6, Math.PI - 0.8, Math.PI + 0.8);
      c.stroke();
    }
    for (const v of this.vuelos) {
      const k = v.t / 2;
      const x = v.x0 + v.dir * w * 0.5 * k;
      const y = h * 0.8 - Math.sin(k * Math.PI) * h * 0.65 * (v.metros / 140) - k * h * 0.35;
      c.fillStyle = v.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, h * 0.014 * (1 - k * 0.6), 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    for (const j of this.activos()) {
      const x = this.xBateador(j);
      const y = h * 0.88;
      const giro = j.swing > 0 ? -2.6 + (j.swing / 0.35) * 2.6 : 0;
      c.save();
      c.translate(x, y);
      c.rotate(-0.9 + giro * -0.6);
      c.fillStyle = '#c98d52';
      c.strokeStyle = TINTA;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(-h * 0.008, -h * 0.17, h * 0.016, h * 0.17, h * 0.008);
      c.fill();
      c.stroke();
      c.restore();
      c.fillStyle = j.color;
      c.beginPath();
      c.arc(x, y, h * 0.022, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      pastilla(c, x, h - Math.max(11, h * 0.024) * 2.4, j.nombre, { tam: Math.max(11, Math.round(h * 0.022)), alinear: 'center', fondo: j.color, color: '#fffaf0' });
    }
    this.dibujarComun(c);
    this.marcador(c, ['BÉISBOL']);
  }

  detalle(j) {
    return `${j.hits} hits · ${j.jonrones} jonrones`;
  }
}

export default {
  id: 'beisbol',
  nombre: 'Jonrón',
  color: '#2f6fd6',
  resumen: 'Batea en el momento justo para sacarla del estadio.',
  como: 'Sostén el celular como un bate y haz el swing justo cuando llegue la bola (o toca ¡BATEA!). Golpe a tiempo y fuerte = jonrón.',
  control: { tipo: 'golpe', titulo: '⚾ ¡HAZ EL SWING!', ayuda: 'Mueve el celular como un bate cuando llegue la bola', boton: '⚾ ¡BATEA!' },
  crear: (canvas, audio) => new JuegoBeisbol(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 126, melodia: [67, 72, 76, 79, null, 76, 79, null, 67, 72, 76, 79, 81, null, null, null], bajo: [48, null, 55, null, 53, null, 55, null], timbre: 'square', vol: 0.03 }),
};
