import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla } from '../../comun/dibujo.js?v=2';

const VENTANA = 0.17;
const DIF = { facil: { viaje: 1.4, robot: 0.45 }, normal: { viaje: 1.1, robot: 0.6 }, dificil: { viaje: 0.85, robot: 0.8 } };

class JuegoTenis extends JuegoBase {
  nuevoJugador() {
    return { devoluciones: 0, puntosGanados: 0, swing: 0 };
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.bola = null;
    this.espera = 1.5;
    this.turno = 0;
    this.robot = { x: 0, meta: 0, swing: 0 };
    this.marcadorRobot = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  pos(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const n = Math.max(1, lista.length);
    return n === 1 ? 0 : -0.75 + (1.5 * i) / (n - 1);
  }

  cancha(x, z) {
    const s = 0.45 + 0.55 * z;
    return { x: this.w / 2 + x * this.w * 0.38 * s, y: this.h * 0.24 + z * this.h * 0.64, s };
  }

  sacar() {
    const lista = this.activos();
    if (!lista.length) return;
    const j = lista[this.turno++ % lista.length];
    this.bola = { de: this.robot.x, a: this.pos(j), t: 0, viaje: this.dif.viaje * azar(0.9, 1.15), hacia: 'jugador', token: j.token, color: j.color };
    this.robot.swing = 0.3;
    this.sonido.tono(700, 0.05, { tipo: 'square', vol: 0.1 });
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    j.swing = 0.3;
    const b = this.bola;
    if (!b || b.hacia !== 'jugador' || b.token !== j.token || b.golpeada) return;
    const error = Math.abs(b.t - 0.08 - b.viaje);
    if (error > VENTANA) return;
    b.golpeada = true;
    const destino = limitar(j.sx * 0.9, -0.85, 0.85);
    const llega = Math.abs(destino - this.robot.x) / this.dif.robot;
    const viaje = this.dif.viaje * (1.1 - limitar(Number(m.fuerza) || 0.6, 0.2, 1) * 0.35);
    this.bola = { de: this.pos(j), a: destino, t: 0, viaje, hacia: 'robot', token: j.token, color: j.color, gana: llega > viaje * 0.92 };
    this.robot.meta = destino;
    j.devoluciones++;
    this.sumar(j, 20, this.cancha(this.pos(j), 1).x, this.h * 0.7);
    this.sonido.tono(900, 0.05, { tipo: 'square', vol: 0.12 });
    this.sonido.ruido(0.06, { tipo: 'highpass', frec: 2500, vol: 0.25 });
  }

  demo(k) {
    if (k === 30) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.8 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 14);
    for (const j of this.jugadores.values()) j.swing = Math.max(0, j.swing - dt);
    const r = this.robot;
    r.swing = Math.max(0, r.swing - dt);
    const paso = this.dif.robot * dt;
    r.x += limitar(r.meta - r.x, -paso, paso);
    if (!this.jugando) return;
    if (!this.bola) {
      this.espera -= dt;
      if (this.espera <= 0) this.sacar();
      return;
    }
    const b = this.bola;
    b.t += dt;
    if (b.hacia === 'jugador' && b.t > b.viaje + VENTANA + 0.1) {
      const j = this.jugadores.get(b.token);
      this.marcadorRobot++;
      if (j) {
        this.texto(this.cancha(b.a, 1).x, this.h * 0.75, '¡FALLASTE!', '#e84a3c');
        this.avisar(j, 'malo');
      }
      this.bola = null;
      this.espera = 1.2;
    } else if (b.hacia === 'robot' && b.t >= b.viaje) {
      const j = this.jugadores.get(b.token);
      if (b.gana) {
        if (j) {
          j.puntosGanados++;
          this.sumar(j, 100, this.w / 2, this.h * 0.22, 'bueno', { fuerte: true });
        }
        this.texto(this.w / 2, this.h * 0.32, '¡PUNTO!', '#f2a516', 1.2, Math.round(this.h * 0.06));
        this.sonido.moneda(2);
        this.bola = null;
        this.espera = 1.4;
        r.meta = 0;
      } else {
        const lista = this.activos();
        const otro = lista[this.turno++ % Math.max(1, lista.length)];
        if (!otro) return (this.bola = null);
        this.bola = { de: r.x, a: this.pos(otro), t: 0, viaje: this.dif.viaje * azar(0.85, 1.1), hacia: 'jugador', token: otro.token, color: otro.color };
        r.swing = 0.3;
        this.sonido.tono(700, 0.05, { tipo: 'square', vol: 0.1 });
      }
    }
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('cancha', (x) => {
        x.fillStyle = '#2b6b4a';
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#3a3550';
        x.fillRect(0, 0, w, h * 0.17);
        const P = (a, z) => this.cancha(a, z);
        const esquinas = [P(-1.15, -0.05), P(1.15, -0.05), P(1.15, 1.08), P(-1.15, 1.08)];
        x.fillStyle = '#2f6fd6';
        x.beginPath();
        esquinas.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p.x, p.y));
        x.closePath();
        x.fill();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 3;
        const linea = (a, b) => {
          x.beginPath();
          x.moveTo(a.x, a.y);
          x.lineTo(b.x, b.y);
          x.stroke();
        };
        linea(P(-1, 0), P(1, 0));
        linea(P(-1, 1), P(1, 1));
        linea(P(-1, 0), P(-1, 1));
        linea(P(1, 0), P(1, 1));
        linea(P(0, 0.22), P(0, 0.78));
        linea(P(-1, 0.22), P(1, 0.22));
        linea(P(-1, 0.78), P(1, 0.78));
        const red = [P(-1.12, 0.5), P(1.12, 0.5)];
        x.fillStyle = 'rgba(255,255,255,0.35)';
        x.fillRect(red[0].x, red[0].y - h * 0.06, red[1].x - red[0].x, h * 0.06);
        x.strokeStyle = TINTA;
        x.lineWidth = 3;
        x.strokeRect(red[0].x, red[0].y - h * 0.06, red[1].x - red[0].x, h * 0.06);
        x.fillStyle = '#fffaf0';
        x.fillRect(red[0].x, red[0].y - h * 0.065, red[1].x - red[0].x, h * 0.01);
      }),
      0,
      0,
      w,
      h,
    );
    const rp = this.cancha(this.robot.x, 0.02);
    const s = h * 0.05;
    c.lineWidth = 3;
    c.strokeStyle = TINTA;
    c.fillStyle = '#d7dde5';
    c.beginPath();
    c.roundRect(rp.x - s * 0.6, rp.y - s * 1.4, s * 1.2, s * 1.1, s * 0.3);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.beginPath();
    c.roundRect(rp.x - s * 0.42, rp.y - s * 1.22, s * 0.84, s * 0.4, s * 0.12);
    c.fill();
    c.fillStyle = '#13a8b8';
    c.beginPath();
    c.arc(rp.x - s * 0.18, rp.y - s * 1.02, s * 0.08, 0, Math.PI * 2);
    c.arc(rp.x + s * 0.18, rp.y - s * 1.02, s * 0.08, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(rp.x + s * 0.6, rp.y - s * 0.9);
    c.rotate(this.robot.swing > 0 ? 1.4 : 0.3);
    c.strokeStyle = TINTA;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(s * 0.5, -s * 0.2);
    c.stroke();
    c.fillStyle = '#e84a3c';
    c.beginPath();
    c.ellipse(s * 0.75, -s * 0.3, s * 0.28, s * 0.22, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
    for (const j of this.activos()) {
      const p = this.cancha(this.pos(j), 1);
      const turno = this.bola && this.bola.hacia === 'jugador' && this.bola.token === j.token;
      if (turno) {
        c.strokeStyle = j.color;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(p.x, p.y, h * 0.06, h * 0.02, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = j.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(p.x - s * 0.3, p.y - s * 1.2, s * 0.6, s * 0.9, s * 0.2);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffd9b0';
      c.beginPath();
      c.arc(p.x, p.y - s * 1.45, s * 0.28, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.save();
      c.translate(p.x + s * 0.3, p.y - s * 0.8);
      c.rotate(j.swing > 0 ? -1.6 + (j.swing / 0.3) * 1.2 : 0.4);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(s * 0.5, -s * 0.3);
      c.stroke();
      c.fillStyle = '#fffaf0';
      c.beginPath();
      c.ellipse(s * 0.8, -s * 0.45, s * 0.32, s * 0.25, -0.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
      pastilla(c, p.x, p.y + s * 0.2, j.nombre, { tam: Math.max(11, Math.round(h * 0.02)), alinear: 'center', fondo: j.color, color: '#fffaf0' });
      const mira = this.cancha(limitar(j.sx * 0.9, -0.85, 0.85), 0.05);
      c.globalAlpha = 0.6;
      c.strokeStyle = j.color;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(mira.x, mira.y, h * 0.018, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
    const b = this.bola;
    if (b) {
      const k = limitar(b.t / b.viaje, 0, 1.3);
      const z = b.hacia === 'jugador' ? k : 1 - k;
      const p = this.cancha(b.de + (b.a - b.de) * k, z);
      const alto = Math.sin(limitar(k, 0, 1) * Math.PI) * h * 0.18 * p.s;
      const r = h * 0.016 * p.s;
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(p.x, p.y, r * 1.2, r * 0.45, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e6f53b';
      c.strokeStyle = TINTA;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(p.x, p.y - alto - r, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = b.color;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(p.x, p.y - alto - r, r * 1.7, 0, Math.PI * 2);
      c.stroke();
    }
    this.dibujarComun(c);
    this.marcador(c, ['TENIS', `ROBOT ${this.marcadorRobot}`]);
  }

  detalle(j) {
    return `${j.devoluciones} devoluciones · ${j.puntosGanados} puntos ganados`;
  }
}

export default {
  id: 'tenis',
  nombre: 'Tenis Robot',
  color: '#13a8b8',
  resumen: 'Devuélvele la bola al robot y mándala lejos de él.',
  como: 'Cuando la bola venga hacia ti (tiene un aro de tu color), haz el raquetazo con el celular. Apunta a la izquierda o derecha para mandarla lejos del robot.',
  control: { tipo: 'golpe', apuntar: true, clave: 'tenis', boton: '🎾 ¡RAQUETAZO!' },
  crear: (canvas, audio) => new JuegoTenis(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 118, melodia: [76, null, 74, 72, 74, null, 76, 79, 76, null, 72, null, 74, null, null, null], bajo: [48, null, 52, null, 53, null, 55, null], timbre: 'triangle', vol: 0.04 }),
};
