import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla, mezclar } from '../../comun/dibujo.js?v=2';

const CARRILES = 4;
const COLORES_TRAFICO = ['#9aa3ad', '#6b4a8a', '#3f8f6a', '#c98d52', '#5a6b8a'];

class JuegoCarros extends JuegoBase {
  nuevoJugador() {
    return { cx: 0, choque: 0, distancia: 0, choques: 0, acumulado: 0 };
  }

  preparar(opc) {
    this.base = { facil: 0.55, normal: 0.7, dificil: 0.85 }[opc.dif] || 0.7;
    this.vel = this.base;
    this.avance = 0;
    this.cosas = [];
    this.siguiente = 1;
    this.cuenta = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  via() {
    const ancho = Math.min(this.w * 0.62, this.h * 1.1);
    return { izq: (this.w - ancho) / 2, ancho, carril: ancho / CARRILES };
  }

  demo() {
    let i = 0;
    for (const j of this.jugadores.values()) j.x = i++ ? 0.5 : -0.4;
  }

  generar() {
    while (this.siguiente < this.avance + 3) {
      const r = Math.random();
      const carril = (Math.random() * CARRILES) | 0;
      if (r < 0.55) this.cosas.push({ tipo: 'carro', carril, pos: this.siguiente, vel: azar(0.2, 0.45), color: COLORES_TRAFICO[(Math.random() * 5) | 0] });
      else if (r < 0.75) this.cosas.push({ tipo: 'cono', carril, pos: this.siguiente, vel: 0 });
      else if (r < 0.85) this.cosas.push({ tipo: 'aceite', carril, pos: this.siguiente, vel: 0 });
      else for (let k = 0; k < 4; k++) this.cosas.push({ tipo: 'moneda', carril, pos: this.siguiente + k * 0.12, vel: 0 });
      this.siguiente += azar(0.35, 0.7) / (1 + this.avance * 0.004);
    }
  }

  yDe(cosa) {
    return this.h * 0.82 - (cosa.pos - this.avance) * this.h;
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    const { izq, ancho, carril } = this.via();
    for (const j of this.jugadores.values()) {
      const meta = izq + ancho / 2 + limitar(j.x, -1.1, 1.1) * (ancho / 2 - carril * 0.35);
      if (!j.cx) j.cx = izq + ancho / 2;
      j.cx += (meta - j.cx) * Math.min(1, dt * (j.choque > 0 ? 2 : 9));
      j.choque = Math.max(0, j.choque - dt);
    }
    if (!this.jugando) return;
    this.vel = this.base + this.avance * 0.004;
    this.avance += this.vel * dt;
    for (const o of this.cosas) o.pos += o.vel * dt;
    this.generar();
    this.cosas = this.cosas.filter((o) => this.yDe(o) < this.h * 1.2 && !o.tomada);
    const largo = this.h * 0.11;
    const anchoCarro = carril * 0.5;
    for (const j of this.activos()) {
      if (j.choque <= 0) {
        j.distancia += this.vel * dt * 100;
        j.acumulado += this.vel * dt * 20;
      }
      for (const o of this.cosas) {
        const ox = izq + carril * (o.carril + 0.5);
        const oy = this.yDe(o);
        const alto = o.tipo === 'carro' ? largo : this.h * 0.04;
        if (Math.abs(ox - j.cx) > (anchoCarro + (o.tipo === 'carro' ? anchoCarro : carril * 0.3)) / 2) continue;
        if (Math.abs(oy - this.h * 0.82) > (largo + alto) / 2) continue;
        if (o.tipo === 'moneda') {
          o.tomada = true;
          this.sumar(j, 25, ox, oy);
          this.sonido.moneda(2);
        } else if (j.choque <= 0) {
          j.choque = o.tipo === 'aceite' ? 0.9 : 1.3;
          j.choques++;
          this.sumar(j, o.tipo === 'aceite' ? -20 : -60, j.cx, this.h * 0.75, 'malo');
          this.chispas(j.cx, this.h * 0.8, o.tipo === 'aceite' ? '#3a3550' : '#f2a516', 14, 0.4);
          if (o.tipo === 'aceite') this.sonido.tono(400, 0.5, { tipo: 'sawtooth', vol: 0.05, hasta: 150 });
          else this.sonido.golpe();
        }
      }
      if (j.acumulado >= 10) {
        const pts = Math.floor(j.acumulado);
        j.acumulado -= pts;
        this.sumar(j, pts);
      }
    }
  }

  carro(c, x, y, ancho, largo, color, giro = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(giro);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath();
    c.roundRect(-ancho / 2 + 4, -largo / 2 + 5, ancho, largo, ancho * 0.3);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = TINTA;
    c.fillStyle = TINTA;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.fillRect(dx * ancho * 0.5 - ancho * 0.1 + (dx > 0 ? -2 : 2), dy * largo * 0.3 - largo * 0.08, ancho * 0.2, largo * 0.16);
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(-ancho / 2, -largo / 2, ancho, largo, ancho * 0.3);
    c.fill();
    c.stroke();
    c.fillStyle = mezclar(color, '#ffffff', 0.35);
    c.fillRect(-ancho * 0.08, -largo * 0.48, ancho * 0.16, largo * 0.96);
    c.fillStyle = '#bfe6ff';
    c.beginPath();
    c.roundRect(-ancho * 0.36, -largo * 0.25, ancho * 0.72, largo * 0.2, 4);
    c.fill();
    c.stroke();
    c.fillStyle = mezclar(color, '#000000', 0.25);
    c.beginPath();
    c.roundRect(-ancho * 0.36, -largo * 0.02, ancho * 0.72, largo * 0.28, 4);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffe14d';
    c.fillRect(-ancho * 0.4, -largo * 0.5 + 2, ancho * 0.18, largo * 0.06);
    c.fillRect(ancho * 0.22, -largo * 0.5 + 2, ancho * 0.18, largo * 0.06);
    c.restore();
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    const { izq, ancho, carril } = this.via();
    c.fillStyle = '#5fae4f';
    c.fillRect(0, 0, w, h);
    const desp = (this.avance * h) % (h * 0.25);
    c.fillStyle = '#4d9a40';
    for (let y = -h * 0.25 + desp; y < h; y += h * 0.25) {
      c.fillRect(0, y, izq, h * 0.12);
      c.fillRect(izq + ancho, y + h * 0.12, w - izq - ancho, h * 0.12);
    }
    const arbol = (x, y, r) => {
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.beginPath();
      c.arc(x + 6, y + 8, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2f7a3a';
      c.strokeStyle = TINTA;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#4aa34f';
      c.beginPath();
      c.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
      c.fill();
    };
    const paso = h * 0.33;
    const d2 = (this.avance * h) % paso;
    for (let y = -paso + d2, k = Math.floor(this.avance * 3); y < h + paso; y += paso, k--) {
      arbol(izq * (0.3 + ((k * 37) % 5) * 0.08), y, h * 0.05);
      arbol(izq + ancho + (w - izq - ancho) * (0.4 + ((k * 23) % 5) * 0.08), y + paso * 0.5, h * 0.045);
    }
    c.fillStyle = '#4a4655';
    c.fillRect(izq, 0, ancho, h);
    c.fillStyle = '#fffaf0';
    c.fillRect(izq - 8, 0, 8, h);
    c.fillRect(izq + ancho, 0, 8, h);
    c.strokeStyle = TINTA;
    c.lineWidth = 3;
    c.strokeRect(izq - 8, -5, ancho + 16, h + 10);
    const raya = h * 0.12;
    const d3 = (this.avance * h) % (raya * 2);
    c.fillStyle = '#f2d36b';
    for (let k = 1; k < CARRILES; k++) {
      for (let y = -raya * 2 + d3; y < h; y += raya * 2) c.fillRect(izq + k * carril - 3, y, 6, raya);
    }
    const anchoCarro = carril * 0.5;
    const largo = h * 0.11;
    for (const o of this.cosas) {
      const x = izq + carril * (o.carril + 0.5);
      const y = this.yDe(o);
      if (y < -largo || y > h + largo) continue;
      if (o.tipo === 'carro') this.carro(c, x, y, anchoCarro, largo, o.color);
      else if (o.tipo === 'cono') {
        c.fillStyle = '#ff7b2f';
        c.strokeStyle = TINTA;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(x, y - h * 0.035);
        c.lineTo(x + h * 0.025, y + h * 0.02);
        c.lineTo(x - h * 0.025, y + h * 0.02);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#fffaf0';
        c.fillRect(x - h * 0.012, y - h * 0.008, h * 0.024, h * 0.008);
      } else if (o.tipo === 'aceite') {
        c.fillStyle = '#1d1a2b';
        c.beginPath();
        c.ellipse(x, y, carril * 0.32, h * 0.025, 0.3, 0, Math.PI * 2);
        c.ellipse(x + carril * 0.12, y + h * 0.01, carril * 0.18, h * 0.02, -0.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(150,120,255,0.35)';
        c.beginPath();
        c.ellipse(x - carril * 0.08, y - h * 0.006, carril * 0.1, h * 0.006, 0.3, 0, Math.PI * 2);
        c.fill();
      } else if (o.tipo === 'moneda') {
        c.fillStyle = '#f2a516';
        c.strokeStyle = TINTA;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(x, y, h * 0.018, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }
    for (const j of this.activos()) {
      const giro = j.choque > 0 ? j.choque * 12 : 0;
      c.globalAlpha = j.choque > 0 && Math.floor(this.reloj * 14) % 2 ? 0.5 : 1;
      this.carro(c, j.cx, h * 0.82, anchoCarro, largo, j.color, giro);
      c.globalAlpha = 1;
      rotulo(c, j.nombre, j.cx, h * 0.82 + largo * 0.85, { tam: Math.max(11, Math.round(h * 0.022)), color: j.color });
    }
    this.dibujarComun(c);
    this.marcador(c, [`${Math.round(this.vel * 140)} KM/H`]);
  }

  detalle(j) {
    return `${Math.round(j.distancia)} m · ${j.choques} choques`;
  }
}

export default {
  id: 'carros',
  nombre: 'Autopista',
  color: '#4a4655',
  resumen: 'Maneja esquivando el tráfico y recoge monedas.',
  como: 'Usa el celular como volante: apunta a la izquierda o la derecha para cambiar de carril. Esquiva carros, conos y manchas de aceite. Recoge monedas.',
  control: { tipo: 'apuntar', clave: 'volante', titulo: '🚗 CENTRAR', ayuda: 'Apunta al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new JuegoCarros(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 140, melodia: [64, 64, 67, 64, 69, 67, 64, 62, 64, 64, 67, 69, 71, 69, 67, null], bajo: [40, 40, 47, 40, 45, 45, 43, 43], timbre: 'sawtooth', vol: 0.022, bombo: true }),
};
