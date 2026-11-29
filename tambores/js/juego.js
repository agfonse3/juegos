import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { mezclar } from '../../comun/dibujo.js?v=2';

const BPM = 104;
const BEAT = 60 / BPM;
const VIAJE = 1.8;
const VENTANA = 0.2;
const RETRASO = 0.12;
const TAMBORES = [
  { color: '#e84a3c', nombre: 'IZQUIERDA' },
  { color: '#f2a516', nombre: 'CENTRO' },
  { color: '#2f6fd6', nombre: 'DERECHA' },
];
const DENSIDAD = { facil: 0.45, normal: 0.65, dificil: 0.85 };

class JuegoTambores extends JuegoBase {
  nuevoJugador() {
    return { aciertos: 0, perfectos: 0, racha: 0, mejor: 0, golpe: -1, golpeT: 0 };
  }

  preparar(opc) {
    this.densidad = DENSIDAD[opc.dif] || DENSIDAD.normal;
    this.t = 0;
    this.notas = [];
    let ultima = 1;
    for (let b = 4; b < 400; b++) {
      const t = b * BEAT;
      if (Math.random() < this.densidad || b % 4 === 0) {
        let tambor = (Math.random() * 3) | 0;
        if (tambor === ultima && Math.random() < 0.5) tambor = (tambor + 1) % 3;
        ultima = tambor;
        this.notas.push({ t, tambor, golpes: new Set() });
      }
      if (this.densidad > 0.6 && Math.random() < this.densidad - 0.55) this.notas.push({ t: t + BEAT / 2, tambor: (Math.random() * 3) | 0, golpes: new Set() });
    }
    this.flash = [0, 0, 0];
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  carril(x) {
    return x < -0.33 ? 0 : x > 0.33 ? 2 : 1;
  }

  xTambor(i) {
    return this.w * (0.22 + i * 0.28);
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    const tambor = this.carril(j.sx);
    j.golpe = tambor;
    j.golpeT = 0.25;
    this.flash[tambor] = 0.2;
    this.sonido.tono([110, 150, 200][tambor], 0.2, { vol: 0.25, hasta: [60, 80, 110][tambor] });
    const ahora = this.t - RETRASO;
    let mejor = null;
    for (const n of this.notas) {
      if (n.tambor !== tambor || n.golpes.has(j.token)) continue;
      const e = Math.abs(n.t - ahora);
      if (e < VENTANA && (!mejor || e < Math.abs(mejor.t - ahora))) mejor = n;
      if (n.t > ahora + VENTANA) break;
    }
    const y = this.h * 0.72;
    if (!mejor) {
      j.racha = 0;
      return;
    }
    mejor.golpes.add(j.token);
    const perfecto = Math.abs(mejor.t - ahora) < 0.07;
    j.racha++;
    j.mejor = Math.max(j.mejor, j.racha);
    j.aciertos++;
    if (perfecto) j.perfectos++;
    const pts = (perfecto ? 150 : 100) * Math.min(4, 1 + Math.floor(j.racha / 10));
    this.sumar(j, pts, this.xTambor(tambor) + azar(-20, 20), y - this.h * 0.1);
    if (perfecto) this.texto(this.xTambor(tambor), y - this.h * 0.2, '¡PERFECTO!', '#fffaf0', 0.6, Math.round(this.h * 0.03));
  }

  demo(k) {
    if (k % 12 === 0) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.7 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 18);
    if (this.jugando) this.t += dt;
    this.flash = this.flash.map((f) => Math.max(0, f - dt));
    for (const j of this.jugadores.values()) j.golpeT = Math.max(0, j.golpeT - dt);
    while (this.notas.length && this.notas[0].t < this.t - 1) this.notas.shift();
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('escenario', (x) => {
        x.fillStyle = '#2b1f3a';
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < 12; i++) {
          x.fillStyle = i % 2 ? '#9e2a2b' : '#b8383a';
          x.beginPath();
          x.moveTo((i * w) / 12, 0);
          x.quadraticCurveTo(((i + 0.5) * w) / 12, h * 0.1, ((i + 1) * w) / 12, 0);
          x.lineTo(((i + 1) * w) / 12, h * 0.06);
          x.lineTo((i * w) / 12, h * 0.06);
          x.fill();
        }
        x.fillStyle = '#7a4a26';
        x.fillRect(0, h * 0.84, w, h * 0.16);
        x.fillStyle = '#5a3520';
        for (let i = 0; i < 10; i++) x.fillRect((i * w) / 10, h * 0.84, 3, h * 0.16);
        TAMBORES.forEach((t, i) => {
          const cx = this.xTambor(i);
          x.fillStyle = 'rgba(255,255,255,0.05)';
          x.beginPath();
          x.moveTo(cx - w * 0.04, h * 0.1);
          x.lineTo(cx + w * 0.04, h * 0.1);
          x.lineTo(cx + w * 0.1, h * 0.72);
          x.lineTo(cx - w * 0.1, h * 0.72);
          x.fill();
        });
      }),
      0,
      0,
      w,
      h,
    );
    const linea = h * 0.72;
    for (const n of this.notas) {
      const k = 1 - (n.t - this.t) / VIAJE;
      if (k < 0 || k > 1.15) continue;
      const cx = this.xTambor(n.tambor);
      const y = h * 0.1 + k * (linea - h * 0.1);
      const r = h * (0.018 + k * 0.022);
      const color = TAMBORES[n.tambor].color;
      c.globalAlpha = k > 1 ? limitar(1 - (k - 1) / 0.15, 0, 1) : 1;
      c.lineWidth = 3;
      c.strokeStyle = TINTA;
      c.fillStyle = n.golpes.size ? '#fffaf0' : color;
      c.beginPath();
      c.arc(cx + (n.tambor - 1) * (k - 1) * w * 0.06, y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.globalAlpha = 1;
    }
    TAMBORES.forEach((t, i) => {
      const cx = this.xTambor(i);
      const ancho = w * 0.11;
      const alto = h * 0.12;
      const golpe = this.flash[i] > 0 ? 1 - this.flash[i] / 0.2 : 1;
      const sy = linea + h * 0.02 + (1 - golpe) * h * 0.01;
      c.lineWidth = 4;
      c.strokeStyle = TINTA;
      c.fillStyle = mezclar(t.color, '#000000', 0.2);
      c.beginPath();
      c.moveTo(cx - ancho, sy);
      c.lineTo(cx - ancho * 0.85, sy + alto);
      c.lineTo(cx + ancho * 0.85, sy + alto);
      c.lineTo(cx + ancho, sy);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = '#f2a516';
      c.lineWidth = 3;
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.moveTo(cx + k * ancho * 0.4, sy + 4);
        c.lineTo(cx + k * ancho * 0.36, sy + alto - 4);
        c.stroke();
      }
      c.fillStyle = this.flash[i] > 0 ? '#ffffff' : '#f4e3c3';
      c.strokeStyle = TINTA;
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(cx, sy, ancho, alto * 0.28, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = t.color;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(cx, sy, ancho * 0.6, alto * 0.16, 0, 0, Math.PI * 2);
      c.stroke();
      rotulo(c, t.nombre, cx, h * 0.97, { tam: Math.max(11, Math.round(h * 0.022)), color: t.color });
    });
    const lista = this.activos();
    lista.forEach((j, idx) => {
      const tambor = this.carril(j.sx);
      const cx = this.xTambor(tambor) + (idx - (lista.length - 1) / 2) * w * 0.025;
      const y = linea - h * 0.1 - (j.golpeT > 0 ? -h * 0.05 : 0);
      c.save();
      c.translate(cx, y);
      c.rotate(j.golpeT > 0 ? 0.6 : -0.3);
      c.lineWidth = 3;
      c.strokeStyle = TINTA;
      c.fillStyle = '#e8c38c';
      c.beginPath();
      c.roundRect(-h * 0.006, -h * 0.1, h * 0.012, h * 0.1, h * 0.006);
      c.fill();
      c.stroke();
      c.fillStyle = j.color;
      c.beginPath();
      c.arc(0, 0, h * 0.016, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    });
    this.dibujarComun(c);
    const lider = lista.reduce((m, j) => (j.racha > (m ? m.racha : 0) ? j : m), null);
    this.marcador(c, ['TAMBORES', lider && lider.racha > 4 ? `RACHA ${lider.racha}` : null]);
  }

  detalle(j) {
    return `${j.aciertos} golpes · ${j.perfectos} perfectos · racha ${j.mejor}`;
  }
}

export default {
  id: 'tambores',
  nombre: 'Tambores',
  color: '#b8383a',
  resumen: 'Toca el tambor correcto al ritmo de la música.',
  como: 'Apunta a la izquierda, al centro o a la derecha para elegir tambor y golpea con el celular cuando la nota llegue abajo (o toca ¡PUM!).',
  control: { tipo: 'golpe', apuntar: true, clave: 'tambores', boton: '🥁 ¡PUM!', umbral: 11 },
  crear: (canvas, audio) => new JuegoTambores(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: BPM, melodia: [64, null, 67, null, 69, null, 67, 64, 62, null, 64, null, 60, null, null, null], bajo: [40, null, null, null, 43, null, null, null], timbre: 'triangle', vol: 0.035, bombo: true }),
};
