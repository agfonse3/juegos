import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { barra, pastilla } from '../../comun/dibujo.js?v=2';
import { PREGUNTAS } from './preguntas.js?v=2';

const OPCIONES = [
  { color: '#e84a3c', forma: '▲' },
  { color: '#2f6fd6', forma: '●' },
  { color: '#f2a516', forma: '■' },
  { color: '#2fa86a', forma: '◆' },
];
const REVELAR = 3.5;

function barajar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function partirTexto(c, texto, ancho) {
  const palabras = texto.split(' ');
  const lineas = [];
  let linea = '';
  for (const p of palabras) {
    const prueba = linea ? linea + ' ' + p : p;
    if (c.measureText(prueba).width > ancho && linea) {
      lineas.push(linea);
      linea = p;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

class JuegoTrivia extends JuegoBase {
  nuevoJugador() {
    return { correctas: 0, respondidas: 0 };
  }

  preparar(opc) {
    this.limite = { facil: 15, normal: 12, dificil: 9 }[opc.dif] || 12;
    this.mazo = barajar(PREGUNTAS);
    this.numero = 0;
    this.pregunta = null;
    this.espera = 0.5;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  siguiente() {
    const [texto, ...resp] = this.mazo[this.numero++ % this.mazo.length];
    const orden = barajar([0, 1, 2, 3]);
    this.pregunta = { texto, opciones: orden.map((i) => resp[i]), correcta: orden.indexOf(0), t: 0, fase: 'pregunta', respuestas: new Map() };
    this.difundir({ t: 'fx', k: 'pregunta' });
    this.sonido.tono(660, 0.1, { tipo: 'triangle', vol: 0.1 });
    this.sonido.tono(990, 0.15, { tipo: 'triangle', vol: 0.1, cuando: 0.1 });
  }

  alMensaje(j, m) {
    const p = this.pregunta;
    if (m.t !== 'opcion' || !p || p.fase !== 'pregunta' || p.respuestas.has(j.token)) return;
    p.respuestas.set(j.token, { i: limitar(Number(m.i) | 0, 0, 3), t: p.t });
    this.sonido.click();
    if (this.activos().every((x) => p.respuestas.has(x.token))) p.t = Math.max(p.t, this.limite - 0.6);
  }

  demo(k) {
    if (k === 3) {
      this.siguiente();
      let i = 0;
      for (const j of this.jugadores.values()) this.pregunta.respuestas.set(j.token, { i: i++, t: 1 });
    }
  }

  revelar() {
    const p = this.pregunta;
    p.fase = 'revela';
    p.t = 0;
    for (const j of this.activos()) {
      const r = p.respuestas.get(j.token);
      if (r) j.respondidas++;
      if (r && r.i === p.correcta) {
        j.correctas++;
        this.sumar(j, 100 + Math.round(100 * (1 - r.t / this.limite)), null, null, 'bueno', { fuerte: true });
      } else this.avisar(j, 'malo');
    }
    this.sonido.moneda(0);
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (!this.jugando) return;
    if (!this.pregunta) {
      this.espera -= dt;
      if (this.espera <= 0) this.siguiente();
      return;
    }
    const p = this.pregunta;
    p.t += dt;
    if (p.fase === 'pregunta' && p.t >= this.limite) this.revelar();
    else if (p.fase === 'revela' && p.t >= REVELAR) this.siguiente();
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    c.drawImage(
      this.capa('estudio', (x) => {
        const g = x.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, h);
        g.addColorStop(0, '#4a2f8a');
        g.addColorStop(1, '#1d1a2b');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < 16; i++) {
          x.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(242,165,22,0.06)';
          x.beginPath();
          x.moveTo(w / 2, h * 0.4);
          x.arc(w / 2, h * 0.4, h * 1.4, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8);
          x.fill();
        }
      }),
      0,
      0,
      w,
      h,
    );
    const p = this.pregunta;
    if (!p) {
      rotulo(c, '¡PREPÁRENSE!', w / 2, h * 0.5, { tam: Math.round(h * 0.08), color: '#f2a516' });
      this.marcador(c, ['TRIVIA']);
      return;
    }
    const margen = w * 0.06;
    const ancho = w - margen * 2;
    const tam = Math.max(16, Math.round(Math.min(h * 0.05, w * 0.04)));
    c.font = `900 ${tam}px Nunito, sans-serif`;
    const lineas = partirTexto(c, p.texto, ancho - tam * 2);
    const altoCarta = tam * 1.4 * lineas.length + tam * 1.6;
    const y0 = h * 0.14;
    c.fillStyle = TINTA;
    c.beginPath();
    c.roundRect(margen + 6, y0 + 6, ancho, altoCarta, 18);
    c.fill();
    c.fillStyle = '#fffaf0';
    c.strokeStyle = TINTA;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(margen, y0, ancho, altoCarta, 18);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lineas.forEach((l, i) => c.fillText(l, w / 2, y0 + tam * 1.1 + i * tam * 1.4));
    c.textBaseline = 'alphabetic';
    const frac = p.fase === 'pregunta' ? 1 - p.t / this.limite : 0;
    barra(c, margen, y0 + altoCarta + 14, ancho, Math.max(10, h * 0.018), frac, frac > 0.3 ? '#2fa86a' : '#e84a3c');
    const top = y0 + altoCarta + 40;
    const altoOp = (h * 0.86 - top) / 2 - 10;
    const anchoOp = ancho / 2 - 8;
    p.opciones.forEach((texto, i) => {
      const x = margen + (i % 2) * (anchoOp + 16);
      const y = top + Math.floor(i / 2) * (altoOp + 14);
      const o = OPCIONES[i];
      const apagada = p.fase === 'revela' && i !== p.correcta;
      c.globalAlpha = apagada ? 0.35 : 1;
      const brinco = p.fase === 'revela' && i === p.correcta ? Math.sin(p.t * 8) * 3 : 0;
      c.fillStyle = TINTA;
      c.beginPath();
      c.roundRect(x + 5, y + 5 + brinco, anchoOp, altoOp, 14);
      c.fill();
      c.fillStyle = o.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(x, y + brinco, anchoOp, altoOp, 14);
      c.fill();
      c.stroke();
      const t2 = Math.max(13, Math.round(Math.min(altoOp * 0.3, tam * 0.9)));
      c.fillStyle = '#fffaf0';
      c.font = `${t2 * 1.3}px Nunito, sans-serif`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(o.forma, x + t2 * 0.7, y + altoOp / 2 + brinco);
      c.font = `900 ${t2}px Nunito, sans-serif`;
      const ls = partirTexto(c, texto, anchoOp - t2 * 3.2).slice(0, 2);
      ls.forEach((l, k) => c.fillText(l, x + t2 * 2.4, y + altoOp / 2 + brinco + (k - (ls.length - 1) / 2) * t2 * 1.2));
      c.textBaseline = 'alphabetic';
      if (p.fase === 'revela') {
        const quienes = this.activos().filter((j) => (p.respuestas.get(j.token) || {}).i === i);
        quienes.forEach((j, k) => pastilla(c, x + anchoOp - 10 - k * 4, y + altoOp - t2 * 1.6 - k * t2 * 1.7, j.nombre, { tam: Math.max(10, Math.round(t2 * 0.6)), alinear: 'right', fondo: j.color, color: '#fffaf0', sombra: 2 }));
      }
      c.globalAlpha = 1;
    });
    const lista = this.activos();
    let x = margen;
    const tChip = Math.max(10, Math.round(h * 0.02));
    for (const j of lista) {
      const listo = p.respuestas.has(j.token);
      x += pastilla(c, x, h * 0.93 - tChip, `${listo ? '✓ ' : '… '}${j.nombre}`, { tam: tChip, fondo: listo ? j.color : '#fffaf0', color: listo ? '#fffaf0' : TINTA, sombra: 3 }) + 8;
    }
    this.dibujarComun(c);
    this.marcador(c, [`PREGUNTA ${this.numero}`]);
  }

  detalle(j) {
    return `${j.correctas} correctas de ${j.respondidas}`;
  }
}

export default {
  id: 'trivia',
  nombre: 'Trivia',
  color: '#8a4fd6',
  resumen: 'Responde rápido con los botones de colores.',
  como: 'Lee la pregunta en la pantalla y toca en tu celular el botón con el mismo color y figura de la respuesta. ¡Mientras más rápido, más puntos!',
  control: { tipo: 'botones' },
  crear: (canvas, audio) => new JuegoTrivia(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 120, melodia: [72, null, 76, null, 79, null, 76, null, 74, null, 77, null, 81, null, 77, null], bajo: [48, null, 52, null, 50, null, 53, null], timbre: 'triangle', vol: 0.025 }),
};
