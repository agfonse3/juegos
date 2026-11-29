import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla } from '../../comun/dibujo.js?v=2';

const LARGO = 6;
const RB = 0.11;
const RP = 0.06;

function pinosNuevos() {
  const lista = [];
  for (let fila = 0; fila < 4; fila++) {
    for (let k = 0; k <= fila; k++) lista.push({ u: (k - fila / 2) * 0.24, v: 1.0 - fila * 0.2, vu: 0, vv: 0, caido: false, giro: 0 });
  }
  return lista;
}

class JuegoBolos extends JuegoBase {
  nuevoJugador() {
    return { bola: null, pinos: pinosNuevos(), tiro: 1, espera: 0, chuzas: 0, derribados: 0, previos: 0 };
  }

  preparar() {
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando || j.bola || j.espera > 0) return;
    this.lanzar(j, limitar(Number(m.fuerza) || 0.6, 0.2, 1));
  }

  lanzar(j, fuerza) {
    const u0 = limitar(j.sx * 0.4, -0.42, 0.42);
    const vel = 3.2 + fuerza * 4.2;
    j.bola = { u: u0, v: LARGO - 0.3, vu: azar(-0.06, 0.06) - u0 * 0.06, vv: -vel, canal: false, giro: 0 };
    j.previos = j.pinos.filter((p) => p.caido).length;
    this.sonido.tono(90, 0.9, { tipo: 'triangle', vol: 0.12, hasta: 60 });
  }

  demo(k) {
    if (k === 8) for (const j of this.jugadores.values()) this.lanzar(j, 0.8);
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 12);
    for (const j of this.activos()) {
      const b = j.bola;
      if (b) {
        b.u += b.vu * dt;
        b.v += b.vv * dt;
        b.giro += dt * 12;
        if (!b.canal && Math.abs(b.u) > 0.5) {
          b.canal = true;
          b.u = Math.sign(b.u) * 0.56;
          b.vu = 0;
        }
        if (!b.canal) {
          for (const p of j.pinos) {
            const du = p.u - b.u;
            const dv = p.v - b.v;
            const d = Math.hypot(du, dv);
            if (d < RB + RP && d > 0) {
              const nu = du / d;
              const nv = dv / d;
              const empuje = Math.max(0.5, -(b.vu * nu + b.vv * nv)) * 1.3;
              p.vu += nu * empuje;
              p.vv += nv * empuje;
              if (!p.caido) this.sonido.golpe();
              p.caido = true;
              b.vv *= 0.93;
              b.u -= nu * (RB + RP - d);
            }
          }
        }
        if (b.v < -0.3) {
          j.bola = null;
          j.espera = 1.2;
        }
      }
      for (const p of j.pinos) {
        p.u += p.vu * dt;
        p.v += p.vv * dt;
        const v = Math.hypot(p.vu, p.vv);
        if (v > 0) {
          const nv = Math.max(0, v - 2.2 * dt);
          p.vu *= nv / v;
          p.vv *= nv / v;
        }
        if (p.caido) p.giro = Math.min(1, p.giro + dt * 4);
      }
      for (let a = 0; a < j.pinos.length; a++) {
        for (let k = a + 1; k < j.pinos.length; k++) {
          const p = j.pinos[a];
          const q = j.pinos[k];
          const du = q.u - p.u;
          const dv = q.v - p.v;
          const d = Math.hypot(du, dv);
          if (d < RP * 2 && d > 0) {
            const nu = du / d;
            const nv = dv / d;
            const rel = (p.vu - q.vu) * nu + (p.vv - q.vv) * nv;
            if (rel > 0) {
              p.vu -= rel * nu;
              p.vv -= rel * nv;
              q.vu += rel * nu;
              q.vv += rel * nv;
              if (rel > 0.25) {
                p.caido = true;
                q.caido = true;
              }
            }
            const sep = (RP * 2 - d) / 2;
            p.u -= nu * sep;
            p.v -= nv * sep;
            q.u += nu * sep;
            q.v += nv * sep;
          }
        }
      }
      if (j.espera > 0) {
        j.espera -= dt;
        if (j.espera <= 0) this.contar(j);
      }
    }
  }

  contar(j) {
    const caidos = j.pinos.filter((p) => p.caido).length;
    const nuevos = caidos - j.previos;
    const centro = this.carril(j);
    const y = this.h * 0.3;
    j.derribados += nuevos;
    let pts = nuevos * 10;
    let titulo = nuevos ? `${nuevos} PINOS` : '¡CANAL!';
    if (caidos === 10 && j.tiro === 1) {
      pts += 50;
      j.chuzas++;
      titulo = '¡CHUZA!';
      this.sonido.moneda(0);
      this.sonido.moneda(4);
    } else if (caidos === 10) {
      pts += 25;
      titulo = '¡SPARE!';
      this.sonido.moneda(2);
    }
    this.texto(centro, y, titulo, caidos === 10 ? '#f2a516' : '#fffaf0', 1.4, Math.round(this.h * 0.05));
    if (pts) this.sumar(j, pts, centro, y + this.h * 0.08, 'bueno', { fuerte: caidos === 10 });
    else this.avisar(j, 'malo');
    if (caidos === 10 || j.tiro === 2) {
      j.pinos = pinosNuevos();
      j.tiro = 1;
    } else {
      j.tiro = 2;
      j.pinos = j.pinos.filter((p) => !p.caido);
    }
  }

  carril(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const ancho = this.w / Math.max(1, lista.length);
    return ancho * (i + 0.5);
  }

  proyectar(cx, ancho, u, v) {
    const k = limitar(v / LARGO, -0.1, 1.05);
    const arriba = this.h * 0.17;
    const abajo = this.h * 0.95;
    const s = 0.55 + 0.45 * k;
    return { x: cx + u * ancho * 0.72 * s, y: arriba + k * (abajo - arriba), s };
  }

  dibujarCarril(c, cx, ancho) {
    const P = (u, v) => this.proyectar(cx, ancho, u, v);
    const borde = [P(-0.62, 0), P(0.62, 0), P(0.62, LARGO), P(-0.62, LARGO)];
    c.fillStyle = '#3a3550';
    c.beginPath();
    borde.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    c.closePath();
    c.fill();
    const madera = [P(-0.5, 0), P(0.5, 0), P(0.5, LARGO), P(-0.5, LARGO)];
    const g = c.createLinearGradient(0, madera[0].y, 0, madera[2].y);
    g.addColorStop(0, '#c98d52');
    g.addColorStop(1, '#efc48c');
    c.fillStyle = g;
    c.beginPath();
    madera.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(120,70,30,0.25)';
    c.lineWidth = 1;
    for (let k = -4; k <= 4; k++) {
      const a = P(k * 0.11, 0);
      const b = P(k * 0.11, LARGO);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.fillStyle = '#8a3b1f';
    for (let k = -2; k <= 2; k++) {
      const p = P(k * 0.15, LARGO * 0.62 + Math.abs(k) * 0.12);
      c.beginPath();
      c.moveTo(p.x, p.y - 6 * p.s);
      c.lineTo(p.x + 4 * p.s, p.y + 4 * p.s);
      c.lineTo(p.x - 4 * p.s, p.y + 4 * p.s);
      c.closePath();
      c.fill();
    }
    const falta = [P(-0.5, LARGO - 0.55), P(0.5, LARGO - 0.55)];
    c.strokeStyle = '#e84a3c';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(falta[0].x, falta[0].y);
    c.lineTo(falta[1].x, falta[1].y);
    c.stroke();
    c.strokeStyle = TINTA;
    c.lineWidth = 3;
    c.beginPath();
    borde.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    c.closePath();
    c.stroke();
  }

  pino(c, x, y, s, giro, lado) {
    const r = this.h * 0.034 * s;
    c.save();
    c.translate(x, y);
    c.rotate(giro * 1.4 * lado);
    c.lineWidth = 2;
    c.strokeStyle = TINTA;
    c.fillStyle = '#fffaf0';
    c.beginPath();
    c.moveTo(-r * 0.55, 0);
    c.bezierCurveTo(-r * 1.2, -r * 1.5, -r * 0.2, -r * 2, -r * 0.35, -r * 2.6);
    c.arc(0, -r * 2.9, r * 0.5, Math.PI * 0.8, Math.PI * 0.2);
    c.bezierCurveTo(r * 0.2, -r * 2, r * 1.2, -r * 1.5, r * 0.55, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#e84a3c';
    c.fillRect(-r * 0.42, -r * 2.45, r * 0.84, r * 0.18);
    c.fillRect(-r * 0.38, -r * 2.15, r * 0.76, r * 0.14);
    c.restore();
  }

  render() {
    const c = this.empezarCuadro();
    const fondo = this.capa('pared', (x) => {
      const g = x.createLinearGradient(0, 0, 0, this.h);
      g.addColorStop(0, '#2b2338');
      g.addColorStop(0.2, '#4a2f5c');
      g.addColorStop(1, '#1d1a2b');
      x.fillStyle = g;
      x.fillRect(0, 0, this.w, this.h);
      x.fillStyle = '#f2a516';
      for (let i = 0; i < 14; i++) {
        x.beginPath();
        x.arc(((i + 0.5) * this.w) / 14, this.h * 0.11, this.h * 0.012, 0, Math.PI * 2);
        x.fill();
      }
    });
    c.drawImage(fondo, 0, 0, this.w, this.h);
    const lista = this.activos();
    const n = Math.max(1, lista.length);
    const ancho = this.w / n;
    if (!lista.length) this.dibujarCarril(c, this.w / 2, ancho);
    lista.forEach((j, i) => {
      const cx = ancho * (i + 0.5);
      this.dibujarCarril(c, cx, ancho);
      const objetos = j.pinos.map((p) => ({ v: p.v, p }));
      if (j.bola) objetos.push({ v: j.bola.v, b: j.bola });
      objetos.sort((a, b) => a.v - b.v);
      for (const o of objetos) {
        if (o.p) {
          const q = this.proyectar(cx, ancho, o.p.u, o.p.v);
          this.pino(c, q.x, q.y, q.s, o.p.giro, o.p.u >= 0 ? 1 : -1);
        } else {
          const q = this.proyectar(cx, ancho, o.b.u, o.b.v);
          const r = this.h * 0.042 * q.s;
          c.fillStyle = 'rgba(0,0,0,0.25)';
          c.beginPath();
          c.ellipse(q.x, q.y + r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2);
          c.fill();
          this.bola(c, q.x, q.y, r, j.color, o.b.giro);
        }
      }
      if (!j.bola && j.espera <= 0) {
        const q = this.proyectar(cx, ancho, limitar(j.sx * 0.4, -0.42, 0.42), LARGO - 0.3);
        this.bola(c, q.x, q.y, this.h * 0.042 * q.s, j.color, 0);
        c.strokeStyle = j.color;
        c.lineWidth = 4;
        c.setLineDash([8, 8]);
        const meta = this.proyectar(cx, ancho, limitar(j.sx * 0.4, -0.42, 0.42), 1.2);
        c.beginPath();
        c.moveTo(q.x, q.y - this.h * 0.05);
        c.lineTo(meta.x, meta.y);
        c.stroke();
        c.setLineDash([]);
      }
      const tam = Math.max(11, Math.round(Math.min(this.h * 0.024, ancho * 0.06)));
      pastilla(c, cx, this.h - tam * 2.6, `${j.nombre} · TIRO ${j.tiro}`, { tam, alinear: 'center', fondo: j.color, color: '#fffaf0' });
    });
    this.dibujarComun(c);
    this.marcador(c, ['BOLOS']);
  }

  bola(c, x, y, r, color, giro) {
    c.fillStyle = color;
    c.strokeStyle = TINTA;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath();
    c.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = TINTA;
    for (let k = 0; k < 3; k++) {
      const a = giro + k * 0.5;
      c.beginPath();
      c.arc(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.2 - r * 0.1, r * 0.1, 0, Math.PI * 2);
      c.fill();
    }
  }

  detalle(j) {
    return `${j.derribados} pinos · ${j.chuzas} chuzas`;
  }
}

export default {
  id: 'bolos',
  nombre: 'Bolos',
  color: '#e8579a',
  resumen: 'Lanza la bola con un movimiento de brazo y tumba los pinos.',
  como: 'Apunta a la izquierda o derecha para mover la bola y lánzala balanceando el celular de atrás hacia adelante (o toca ¡LANZA!). Más fuerza, más velocidad.',
  control: { tipo: 'golpe', apuntar: true, clave: 'bolos', boton: '🎳 ¡LANZA!' },
  crear: (canvas, audio) => new JuegoBolos(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 112, melodia: [64, null, 67, null, 71, 69, 67, null, 64, null, 62, 64, 67, null, null, null], bajo: [40, null, 47, null, 45, null, 43, null], timbre: 'triangle', vol: 0.04 }),
};
