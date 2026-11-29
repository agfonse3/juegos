import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { mezclar } from '../../comun/dibujo.js?v=2';

const R = 0.27;
const PREMIOS = [300, 220, 160, 120, 100, 80, 60, 50];

function generar(cols, filas) {
  const celdas = Array.from({ length: cols * filas }, () => ({ n: true, s: true, e: true, o: true, v: false }));
  const pila = [0];
  celdas[0].v = true;
  while (pila.length) {
    const i = pila[pila.length - 1];
    const x = i % cols;
    const y = (i / cols) | 0;
    const vecinos = [];
    if (y > 0 && !celdas[i - cols].v) vecinos.push(['n', i - cols, 's']);
    if (y < filas - 1 && !celdas[i + cols].v) vecinos.push(['s', i + cols, 'n']);
    if (x < cols - 1 && !celdas[i + 1].v) vecinos.push(['e', i + 1, 'o']);
    if (x > 0 && !celdas[i - 1].v) vecinos.push(['o', i - 1, 'e']);
    if (!vecinos.length) {
      pila.pop();
      continue;
    }
    const [lado, j, opuesto] = vecinos[(Math.random() * vecinos.length) | 0];
    celdas[i][lado] = false;
    celdas[j][opuesto] = false;
    celdas[j].v = true;
    pila.push(j);
  }
  for (let k = 0; k < cols * filas * 0.06; k++) {
    const x = 1 + ((Math.random() * (cols - 2)) | 0);
    const y = 1 + ((Math.random() * (filas - 2)) | 0);
    const i = y * cols + x;
    celdas[i].e = false;
    celdas[i + 1].o = false;
  }
  return celdas;
}

class JuegoLaberinto extends JuegoBase {
  nuevoJugador() {
    return { bx: 0.5, by: 0.5, vx: 0, vy: 0, llego: false, llegadas: 0, monedas: 0 };
  }

  preparar(opc) {
    this.vel = { facil: 9, normal: 12, dificil: 15 }[opc.dif] || 12;
    this.ronda = 0;
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
    this.nuevo();
  }

  nuevo() {
    this.ronda++;
    this.cols = Math.min(19, 9 + this.ronda * 2);
    this.filas = Math.round(this.cols * 0.56);
    this.celdas = generar(this.cols, this.filas);
    this.llegados = 0;
    this.cambio = 0;
    this.monedas = [];
    for (let k = 0; k < this.cols; k++) this.monedas.push({ x: ((Math.random() * this.cols) | 0) + 0.5, y: ((Math.random() * this.filas) | 0) + 0.5 });
    let k = 0;
    for (const j of this.jugadores.values()) {
      Object.assign(j, { bx: 0.5 + (k % 2) * 0.1, by: 0.5 + ((k >> 1) % 2) * 0.1, vx: 0, vy: 0, llego: false });
      k++;
    }
    this.capas.clear();
  }

  alEntrar(j) {
    if (this.celdas) Object.assign(j, { bx: 0.5, by: 0.5 });
  }

  celda(x, y) {
    return this.celdas[limitar(Math.floor(y), 0, this.filas - 1) * this.cols + limitar(Math.floor(x), 0, this.cols - 1)];
  }

  demo() {
    for (const j of this.jugadores.values()) {
      j.x = 1;
      j.y = -0.3;
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (!this.celdas) return;
    this.medidas();
    for (const j of this.activos()) {
      if (j.llego) continue;
      if (this.jugando) {
        j.vx += j.x * this.vel * dt;
        j.vy += -j.y * this.vel * dt;
      }
      const roce = Math.exp(-dt * 1.6);
      j.vx *= roce;
      j.vy *= roce;
      const maxV = 7;
      const v = Math.hypot(j.vx, j.vy);
      if (v > maxV) {
        j.vx *= maxV / v;
        j.vy *= maxV / v;
      }
      const pasos = Math.ceil((v * dt) / 0.2) || 1;
      for (let p = 0; p < pasos; p++) {
        j.bx += (j.vx * dt) / pasos;
        let c = this.celda(j.bx, j.by);
        let cx = Math.floor(j.bx);
        if (c.e && j.bx > cx + 1 - R) {
          j.bx = cx + 1 - R;
          j.vx = -j.vx * 0.3;
        }
        if (c.o && j.bx < cx + R) {
          j.bx = cx + R;
          j.vx = -j.vx * 0.3;
        }
        j.by += (j.vy * dt) / pasos;
        c = this.celda(j.bx, j.by);
        const cy = Math.floor(j.by);
        if (c.s && j.by > cy + 1 - R) {
          j.by = cy + 1 - R;
          j.vy = -j.vy * 0.3;
        }
        if (c.n && j.by < cy + R) {
          j.by = cy + R;
          j.vy = -j.vy * 0.3;
        }
        j.bx = limitar(j.bx, R, this.cols - R);
        j.by = limitar(j.by, R, this.filas - R);
      }
      const pt = this.pantalla(j.bx, j.by);
      this.monedas = this.monedas.filter((m) => {
        if (Math.hypot(m.x - j.bx, m.y - j.by) < 0.5) {
          j.monedas++;
          const q = this.pantalla(m.x, m.y);
          this.sumar(j, 25, q.x, q.y);
          this.sonido.moneda(j.monedas);
          return false;
        }
        return true;
      });
      if (this.jugando && Math.floor(j.bx) === this.cols - 1 && Math.floor(j.by) === this.filas - 1) {
        j.llego = true;
        j.llegadas++;
        const pts = PREMIOS[this.llegados++] || 40;
        this.sumar(j, pts, pt.x, pt.y - this.u, 'bueno', { fuerte: true });
        this.texto(pt.x, pt.y - this.u * 2, this.llegados === 1 ? '¡PRIMERO!' : `#${this.llegados}`, '#f2a516', 1.2);
        this.sonido.moneda(0);
        this.sonido.moneda(4);
        if (this.llegados === 1) this.cambio = 12;
      }
    }
    if (this.cambio > 0) {
      this.cambio -= dt;
      if (this.cambio <= 0 || this.activos().every((j) => j.llego)) {
        this.cambio = 0;
        this.nuevo();
      }
    }
  }

  medidas() {
    const margen = this.h * 0.12;
    this.u = Math.min((this.w - margen) / this.cols, (this.h - margen * 1.3) / this.filas);
    this.ox = (this.w - this.u * this.cols) / 2;
    this.oy = margen * 0.85 + (this.h - margen * 1.1 - this.u * this.filas) / 2;
  }

  pantalla(x, y) {
    return { x: this.ox + x * this.u, y: this.oy + y * this.u };
  }

  render() {
    const c = this.empezarCuadro();
    if (!this.celdas) return;
    this.medidas();
    const u = this.u;
    c.drawImage(
      this.capa('tablero' + this.ronda, (x) => {
        x.fillStyle = '#5a3a24';
        x.fillRect(0, 0, this.w, this.h);
        x.fillStyle = 'rgba(0,0,0,0.12)';
        for (let i = 0; i < this.h; i += 14) x.fillRect(0, i, this.w, 2);
        x.fillStyle = TINTA;
        x.fillRect(this.ox - u * 0.25 + 6, this.oy - u * 0.25 + 6, u * (this.cols + 0.5), u * (this.filas + 0.5));
        x.fillStyle = '#e9c891';
        x.strokeStyle = TINTA;
        x.lineWidth = 3;
        x.fillRect(this.ox - u * 0.25, this.oy - u * 0.25, u * (this.cols + 0.5), u * (this.filas + 0.5));
        x.strokeRect(this.ox - u * 0.25, this.oy - u * 0.25, u * (this.cols + 0.5), u * (this.filas + 0.5));
        x.fillStyle = TINTA;
        const meta = this.pantalla(this.cols - 0.5, this.filas - 0.5);
        x.beginPath();
        x.arc(meta.x, meta.y, u * 0.36, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#e84a3c';
        x.beginPath();
        x.moveTo(meta.x + u * 0.05, meta.y - u * 0.9);
        x.lineTo(meta.x + u * 0.45, meta.y - u * 0.75);
        x.lineTo(meta.x + u * 0.05, meta.y - u * 0.6);
        x.fill();
        x.strokeStyle = TINTA;
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(meta.x + u * 0.05, meta.y);
        x.lineTo(meta.x + u * 0.05, meta.y - u * 0.9);
        x.stroke();
        const grosor = Math.max(4, u * 0.16);
        x.lineCap = 'round';
        for (const [color, ancho, dx] of [['rgba(0,0,0,0.35)', grosor, 3], ['#7a4a26', grosor, 0], ['#a8693a', grosor * 0.35, -grosor * 0.15]]) {
          x.strokeStyle = color;
          x.lineWidth = ancho;
          x.beginPath();
          for (let fy = 0; fy < this.filas; fy++) {
            for (let fx = 0; fx < this.cols; fx++) {
              const cel = this.celdas[fy * this.cols + fx];
              const a = this.pantalla(fx, fy);
              if (cel.n) {
                x.moveTo(a.x + dx, a.y + dx);
                x.lineTo(a.x + u + dx, a.y + dx);
              }
              if (cel.o) {
                x.moveTo(a.x + dx, a.y + dx);
                x.lineTo(a.x + dx, a.y + u + dx);
              }
              if (fy === this.filas - 1 && cel.s) {
                x.moveTo(a.x + dx, a.y + u + dx);
                x.lineTo(a.x + u + dx, a.y + u + dx);
              }
              if (fx === this.cols - 1 && cel.e) {
                x.moveTo(a.x + u + dx, a.y + dx);
                x.lineTo(a.x + u + dx, a.y + u + dx);
              }
            }
          }
          x.stroke();
        }
      }),
      0,
      0,
      this.w,
      this.h,
    );
    for (const m of this.monedas) {
      const p = this.pantalla(m.x, m.y);
      const ancho = Math.abs(Math.sin(this.reloj * 3 + m.x)) * u * 0.18 + u * 0.04;
      c.fillStyle = '#f2a516';
      c.strokeStyle = TINTA;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(p.x, p.y, ancho, u * 0.2, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    for (const j of this.activos()) {
      if (j.llego) continue;
      const p = this.pantalla(j.bx, j.by);
      const r = u * R;
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.arc(p.x + r * 0.25, p.y + r * 0.3, r, 0, Math.PI * 2);
      c.fill();
      const g = c.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, mezclar(j.color, '#ffffff', 0.3));
      g.addColorStop(1, mezclar(j.color, '#000000', 0.3));
      c.fillStyle = g;
      c.strokeStyle = TINTA;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    this.dibujarComun(c);
    this.marcador(c, [`LABERINTO ${this.ronda}`, this.cambio > 0 ? `CIERRA EN ${Math.ceil(this.cambio)}` : null]);
  }

  detalle(j) {
    return `${j.llegadas} salidas · ${j.monedas} monedas`;
  }
}

export default {
  id: 'laberinto',
  nombre: 'Laberinto',
  color: '#a8693a',
  resumen: 'Inclina el celular para llevar tu bolita a la bandera.',
  como: 'Sostén el celular plano, como una bandeja, y inclínalo para rodar tu bolita. Llega a la bandera antes que los demás y recoge monedas en el camino.',
  control: { tipo: 'inclinar' },
  crear: (canvas, audio) => new JuegoLaberinto(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 108, melodia: [72, 74, 76, null, 79, null, 76, 74, 72, null, 69, null, 71, 72, null, null], bajo: [48, null, 55, null, 45, null, 52, null], timbre: 'square', vol: 0.025 }),
};
