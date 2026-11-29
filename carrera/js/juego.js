import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla } from '../../comun/dibujo.js?v=2';

const PREMIOS = [300, 200, 150, 100, 80, 60, 50, 40];

class JuegoCarrera extends JuegoBase {
  nuevoJugador() {
    return { d: 0, v: 0, energia: 0, lugar: 0, victorias: 0, paso: 0 };
  }

  preparar(opc) {
    this.factor = { facil: 1.25, normal: 1, dificil: 0.8 }[opc.dif] || 1;
    this.carrera = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
    this.nueva();
  }

  nueva() {
    this.carrera++;
    this.lugares = 0;
    this.fin = 0;
    this.salida = 2.2;
    this.corriendo = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { d: 0, v: 0, lugar: 0 });
  }

  alMensaje(j, m) {
    if (m.t === 'agita') j.energia = Math.min(1.6, Number(m.e) || 0);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) j.energia = 0.9 + 0.3 * i++;
    if (k === 0) this.salida = 0;
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (!this.jugando) return;
    if (this.salida > 0) {
      const antes = Math.ceil(this.salida);
      this.salida -= dt;
      if (Math.ceil(this.salida) !== antes && this.salida > 0) this.sonido.tic(false);
      if (this.salida <= 0) this.sonido.tic(true);
      return;
    }
    this.corriendo += dt;
    for (const j of this.activos()) {
      if (j.lugar) continue;
      const meta = j.energia * 0.11 * this.factor;
      j.v += (meta - j.v) * Math.min(1, dt * 4);
      j.d = Math.min(1, j.d + j.v * dt);
      j.paso += j.v * dt * 60;
      j.energia *= Math.exp(-dt * 2);
      if (j.v > 0.02 && Math.random() < dt * 20) this.particulas.push({ x: this.xPista(j.d) - 10, y: this.yCarril(j) + this.h * 0.02, vx: -this.h * 0.2, vy: -this.h * 0.1, vida: 0.4, max: 0.4, color: '#d9b77a', t: 6, g: 0.3 });
      if (j.d >= 1) {
        j.lugar = ++this.lugares;
        if (j.lugar === 1) {
          j.victorias++;
          this.fin = 6;
          this.sonido.moneda(0);
          this.sonido.moneda(4);
        }
        this.sumar(j, PREMIOS[j.lugar - 1] || 30, this.xPista(1), this.yCarril(j) - this.h * 0.05, 'bueno', { fuerte: j.lugar === 1 });
      }
    }
    if (this.fin > 0) {
      this.fin -= dt;
      if (this.fin <= 0 || this.activos().every((j) => j.lugar)) {
        this.fin = 0;
        this.nueva();
      }
    }
  }

  xPista(d) {
    return this.w * (0.1 + d * 0.78);
  }

  yCarril(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const alto = (this.h * 0.7) / Math.max(1, lista.length);
    return this.h * 0.25 + alto * (i + 0.75);
  }

  pollito(c, x, y, s, j) {
    const p = Math.sin(j.paso);
    c.lineWidth = Math.max(2, s * 0.08);
    c.strokeStyle = TINTA;
    c.lineCap = 'round';
    c.strokeStyle = '#e8862f';
    c.lineWidth = s * 0.12;
    c.beginPath();
    c.moveTo(x - s * 0.15, y - s * 0.3);
    c.lineTo(x - s * 0.15 + p * s * 0.35, y);
    c.moveTo(x + s * 0.15, y - s * 0.3);
    c.lineTo(x + s * 0.15 - p * s * 0.35, y);
    c.stroke();
    c.strokeStyle = TINTA;
    c.lineWidth = Math.max(2, s * 0.08);
    const by = y - s * 0.75 - Math.abs(p) * s * 0.1;
    c.fillStyle = '#ffd84a';
    c.beginPath();
    c.ellipse(x, by, s * 0.55, s * 0.48, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#f2c22e';
    c.beginPath();
    c.ellipse(x - s * 0.15, by + s * 0.05, s * 0.28, s * 0.18, 0.6 + p * 0.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffd84a';
    c.beginPath();
    c.arc(x + s * 0.35, by - s * 0.45, s * 0.32, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = j.color;
    c.beginPath();
    c.roundRect(x + s * 0.05, by - s * 0.7, s * 0.62, s * 0.14, s * 0.05);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.beginPath();
    c.arc(x + s * 0.45, by - s * 0.48, s * 0.06, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#e8862f';
    c.beginPath();
    c.moveTo(x + s * 0.62, by - s * 0.45);
    c.lineTo(x + s * 0.85, by - s * 0.38);
    c.lineTo(x + s * 0.62, by - s * 0.32);
    c.closePath();
    c.fill();
    c.stroke();
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('pista', (x) => {
        x.fillStyle = '#8fd0f0';
        x.fillRect(0, 0, w, h * 0.25);
        x.fillStyle = '#5fae4f';
        x.fillRect(0, h * 0.18, w, h * 0.08);
        x.fillStyle = '#3a3550';
        x.fillRect(0, h * 0.09, w, h * 0.1);
        const colores = ['#e84a3c', '#f2a516', '#2f6fd6', '#fffaf0', '#2fa86a'];
        for (let i = 0; i < 260; i++) {
          x.fillStyle = colores[i % 5];
          x.beginPath();
          x.arc(Math.random() * w, h * 0.1 + Math.random() * h * 0.08, h * 0.008, 0, Math.PI * 2);
          x.fill();
        }
        x.fillStyle = '#d9643a';
        x.fillRect(0, h * 0.25, w, h * 0.75);
        x.fillStyle = 'rgba(0,0,0,0.06)';
        for (let i = 0; i < 40; i++) x.fillRect(Math.random() * w, h * 0.25 + Math.random() * h * 0.75, 30, 3);
        const meta = this.xPista(1);
        const cuadro = h * 0.025;
        for (let y = h * 0.25; y < h; y += cuadro) {
          for (let k = 0; k < 2; k++) {
            x.fillStyle = (Math.floor((y - h * 0.25) / cuadro) + k) % 2 ? '#1d1a2b' : '#fffaf0';
            x.fillRect(meta + k * cuadro, y, cuadro, cuadro);
          }
        }
        x.fillStyle = '#fffaf0';
        x.fillRect(this.xPista(0), h * 0.25, 4, h * 0.75);
      }),
      0,
      0,
      w,
      h,
    );
    const lista = this.activos();
    const alto = (h * 0.7) / Math.max(1, lista.length);
    lista.forEach((j, i) => {
      const y = this.yCarril(j);
      c.strokeStyle = 'rgba(255,255,255,0.7)';
      c.lineWidth = 3;
      c.setLineDash([16, 12]);
      c.beginPath();
      c.moveTo(0, y + alto * 0.25);
      c.lineTo(w, y + alto * 0.25);
      c.stroke();
      c.setLineDash([]);
      this.pollito(c, this.xPista(j.d), y, Math.min(alto * 0.6, h * 0.1), j);
      pastilla(c, 12, y - alto * 0.55, `${j.nombre}${j.lugar ? ' · #' + j.lugar : ''}`, { tam: Math.max(10, Math.round(Math.min(alto * 0.16, h * 0.022))), fondo: j.color, color: '#fffaf0' });
    });
    this.dibujarComun(c);
    this.marcador(c, [`CARRERA ${this.carrera}`]);
    if (this.jugando && this.salida > 0) rotulo(c, this.salida > 0.4 ? String(Math.ceil(this.salida)) : '¡YA!', w / 2, h * 0.6, { tam: Math.round(h * 0.15), color: '#f2a516' });
    else if (this.jugando && this.corriendo < 0.8) rotulo(c, '¡AGITA!', w / 2, h * 0.6, { tam: Math.round(h * 0.12), color: '#f2a516' });
  }

  detalle(j) {
    return `${j.victorias} carreras ganadas`;
  }
}

export default {
  id: 'carrera',
  nombre: 'Carrera de Pollitos',
  color: '#f2c22e',
  resumen: 'Agita el celular lo más rápido que puedas para correr.',
  como: '¡Agita el celular con todas tus fuerzas! Mientras más rápido lo muevas, más rápido corre tu pollito. También puedes tocar muy rápido el botón.',
  control: { tipo: 'agitar' },
  crear: (canvas, audio) => new JuegoCarrera(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 168, melodia: [72, 74, 76, 77, 79, null, 79, null, 81, 81, 81, 81, 79, null, null, null], bajo: [48, 55, 48, 55, 53, 60, 55, 62], timbre: 'square', vol: 0.03 }),
};
