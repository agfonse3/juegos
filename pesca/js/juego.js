import { JuegoBase, limitar, azar, TINTA, rotulo } from '../../comun/base.js?v=2';
import { pastilla, mezclar } from '../../comun/dibujo.js?v=2';

const PECES = [
  { nombre: 'Sardina', puntos: 50, color: '#9ab6d6', tam: 0.6, vel: 0.16, fuerza: 0.5, prob: 0.35 },
  { nombre: 'Pargo', puntos: 120, color: '#e8735a', tam: 0.9, vel: 0.12, fuerza: 0.9, prob: 0.3 },
  { nombre: 'Atún', puntos: 250, color: '#3f5f8a', tam: 1.3, vel: 0.09, fuerza: 1.5, prob: 0.18 },
  { nombre: 'Pez dorado', puntos: 500, color: '#f2a516', tam: 0.8, vel: 0.2, fuerza: 1.1, prob: 0.06 },
  { nombre: 'Bota vieja', puntos: 5, color: '#6b4a2b', tam: 0.8, vel: 0.03, fuerza: 0.3, prob: 0.11, bota: true },
];

class JuegoPesca extends JuegoBase {
  nuevoJugador() {
    return { estado: 'listo', anzuelo: null, pez: null, linea: 0, pica: 0, capturas: 0, mejor: '' };
  }

  preparar() {
    this.peces = [];
    this.burbujas = [];
    for (const j of this.jugadores.values()) Object.assign(j, this.nuevoJugador(), { puntos: 0 });
  }

  alAjustar() {
    this.superficie = this.h * 0.3;
    this.fondoAgua = this.h * 0.95;
  }

  muelle(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const n = Math.max(1, lista.length);
    return { x: this.w * ((i + 0.5) / n), y: this.superficie - this.h * 0.02 };
  }

  nuevoPez() {
    let r = Math.random();
    let tipo = PECES[0];
    for (const p of PECES) {
      if (r < p.prob) {
        tipo = p;
        break;
      }
      r -= p.prob;
    }
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.peces.push({ tipo, x: dir > 0 ? -50 : this.w + 50, y: azar(this.superficie + this.h * 0.12, this.fondoAgua - this.h * 0.08), dir, cola: 0, presa: null });
  }

  alMensaje(j, m) {
    if (!this.jugando) return;
    if (m.t === 'golpe') {
      if (j.estado === 'listo') {
        const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
        const p = this.muelle(j);
        const lado = p.x < this.w / 2 ? 1 : -1;
        const destino = limitar(p.x + lado * this.w * (0.08 + fuerza * 0.3), 20, this.w - 20);
        j.anzuelo = { x: p.x, y: p.y - this.h * 0.12, desde: { x: p.x, y: p.y - this.h * 0.12 }, hasta: destino, t: 0 };
        j.estado = 'lanzando';
        this.sonido.lanzar();
      } else if (j.estado === 'pica') {
        j.estado = 'pelea';
        j.pez.presa = j.token;
        this.avisar(j, 'aviso', { texto: '¡Enganchado! Toca RECOGER rápido' });
        this.sonido.tono(500, 0.15, { tipo: 'square', vol: 0.08, hasta: 900 });
      } else if (j.estado === 'pelea') {
        this.recoger(j, 2);
      }
    } else if (m.t === 'boton' && m.id === 'recoger') {
      this.recoger(j, 1);
    }
  }

  recoger(j, cuanto) {
    if (j.estado === 'pelea') {
      j.anzuelo.y -= (this.h * 0.022 * cuanto) / j.pez.tipo.fuerza;
      this.sonido.click();
    } else if (j.estado === 'hundiendo') {
      j.anzuelo.y -= this.h * 0.04 * cuanto;
    }
  }

  demo(k) {
    if (k === 2) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.7 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (!this.superficie) this.alAjustar();
    while (this.peces.length < 9) this.nuevoPez();
    for (const p of this.peces) {
      p.cola += dt * 8;
      if (p.presa) continue;
      p.x += p.dir * p.tipo.vel * this.w * dt;
      p.y += Math.sin(this.reloj * 1.5 + p.x * 0.01) * this.h * 0.01 * dt;
    }
    this.peces = this.peces.filter((p) => p.presa || (p.x > -80 && p.x < this.w + 80));
    if (Math.random() < dt * 3) this.burbujas.push({ x: Math.random() * this.w, y: this.fondoAgua, r: azar(2, 6) });
    for (const b of this.burbujas) b.y -= this.h * 0.12 * dt;
    this.burbujas = this.burbujas.filter((b) => b.y > this.superficie);

    for (const j of this.activos()) {
      const a = j.anzuelo;
      if (j.estado === 'lanzando') {
        a.t += dt / 0.6;
        const k = Math.min(1, a.t);
        a.x = a.desde.x + (a.hasta - a.desde.x) * k;
        a.y = a.desde.y + (this.superficie - a.desde.y) * k - Math.sin(k * Math.PI) * this.h * 0.12;
        if (k >= 1) {
          j.estado = 'hundiendo';
          this.chispas(a.x, this.superficie, '#bfe6ff', 8, 0.25);
        }
      } else if (j.estado === 'hundiendo') {
        a.y = Math.min(this.fondoAgua - 10, a.y + this.h * 0.1 * dt);
        if (a.y < this.superficie - 5) {
          j.estado = 'listo';
          j.anzuelo = null;
          continue;
        }
        for (const p of this.peces) {
          if (p.presa || p.tipo.bota) continue;
          if (Math.hypot(p.x - a.x, p.y - a.y) < this.h * 0.09 && Math.random() < dt * 1.2) {
            j.estado = 'pica';
            j.pez = p;
            j.pica = 1.3;
            p.presa = 'pica';
            this.avisar(j, 'pica');
            this.sonido.tono(1200, 0.08, { tipo: 'square', vol: 0.08, cuando: 0 });
            this.sonido.tono(1200, 0.08, { tipo: 'square', vol: 0.08, cuando: 0.15 });
            break;
          }
        }
        if (j.estado === 'hundiendo') {
          for (const p of this.peces) {
            if (p.presa || !p.tipo.bota) continue;
            if (Math.hypot(p.x - a.x, p.y - a.y) < this.h * 0.06) {
              j.estado = 'pelea';
              j.pez = p;
              p.presa = j.token;
            }
          }
        }
      } else if (j.estado === 'pica') {
        j.pica -= dt;
        j.pez.x = a.x + Math.sin(this.reloj * 30) * 4;
        j.pez.y = a.y + this.h * 0.02;
        if (j.pica <= 0) {
          j.pez.presa = null;
          j.pez.dir *= -1;
          j.pez = null;
          j.estado = 'hundiendo';
          this.texto(a.x, a.y, 'se escapó…', '#fffaf0', 0.8);
        }
      } else if (j.estado === 'pelea') {
        const p = j.pez;
        a.y += this.h * 0.05 * p.tipo.fuerza * dt;
        a.x += Math.sin(this.reloj * 3 + p.tipo.fuerza) * this.w * 0.05 * dt;
        p.x = a.x;
        p.y = a.y + this.h * 0.02;
        if (a.y >= this.fondoAgua - 5) {
          p.presa = null;
          j.pez = null;
          j.estado = 'hundiendo';
          this.texto(a.x, a.y - 30, '¡se soltó!', '#e84a3c');
          this.avisar(j, 'malo');
        } else if (a.y <= this.superficie) {
          j.capturas++;
          j.mejor = p.tipo.nombre;
          this.sumar(j, p.tipo.puntos, a.x, this.superficie - this.h * 0.08, 'bueno', { fuerte: p.tipo.puntos > 200 });
          this.texto(a.x, this.superficie - this.h * 0.15, p.tipo.bota ? '¡Una bota! 🥾' : `¡${p.tipo.nombre}!`, p.tipo.color, 1.3);
          this.chispas(a.x, this.superficie, '#bfe6ff', 16, 0.4);
          this.sonido.moneda(2);
          this.peces = this.peces.filter((x) => x !== p);
          j.pez = null;
          j.anzuelo = null;
          j.estado = 'listo';
        }
      }
    }
  }

  pez(c, p) {
    const s = this.h * 0.045 * p.tipo.tam;
    c.save();
    c.translate(p.x, p.y);
    c.scale(p.presa && p.presa !== 'pica' ? 1 : p.dir, 1);
    if (p.presa && p.presa !== 'pica') c.rotate(-Math.PI / 2 + Math.sin(this.reloj * 20) * 0.3);
    c.lineWidth = 2.5;
    c.strokeStyle = TINTA;
    if (p.tipo.bota) {
      c.fillStyle = p.tipo.color;
      c.beginPath();
      c.moveTo(-s * 0.4, -s * 0.9);
      c.lineTo(s * 0.2, -s * 0.9);
      c.lineTo(s * 0.2, 0);
      c.lineTo(s * 0.9, s * 0.1);
      c.lineTo(s * 0.9, s * 0.45);
      c.lineTo(-s * 0.4, s * 0.45);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      return;
    }
    const cola = Math.sin(p.cola) * 0.35;
    c.fillStyle = mezclar(p.tipo.color, '#000000', 0.2);
    c.beginPath();
    c.moveTo(-s * 0.8, 0);
    c.lineTo(-s * 1.4, -s * 0.5 + cola * s);
    c.lineTo(-s * 1.4, s * 0.5 + cola * s);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = p.tipo.color;
    c.beginPath();
    c.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = mezclar(p.tipo.color, '#ffffff', 0.45);
    c.beginPath();
    c.ellipse(s * 0.1, s * 0.2, s * 0.6, s * 0.22, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(s * 0.55, -s * 0.12, s * 0.16, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.beginPath();
    c.arc(s * 0.6, -s * 0.12, s * 0.07, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  render() {
    const c = this.empezarCuadro();
    const { w, h } = this;
    if (!this.superficie) this.alAjustar();
    c.drawImage(
      this.capa('lago', (x) => {
        const cielo = x.createLinearGradient(0, 0, 0, this.superficie);
        cielo.addColorStop(0, '#f6b46b');
        cielo.addColorStop(1, '#ffe2b0');
        x.fillStyle = cielo;
        x.fillRect(0, 0, w, this.superficie);
        x.fillStyle = '#fff2c9';
        x.beginPath();
        x.arc(w * 0.75, this.superficie * 0.55, h * 0.07, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#7a9a6a';
        x.beginPath();
        x.moveTo(0, this.superficie);
        for (let i = 0; i <= 20; i++) x.lineTo((i * w) / 20, this.superficie - h * (0.03 + 0.03 * Math.sin(i * 1.3)));
        x.lineTo(w, this.superficie);
        x.fill();
        const agua = x.createLinearGradient(0, this.superficie, 0, h);
        agua.addColorStop(0, '#3aa6c9');
        agua.addColorStop(1, '#14425e');
        x.fillStyle = agua;
        x.fillRect(0, this.superficie, w, h - this.superficie);
        x.fillStyle = 'rgba(255,255,255,0.06)';
        for (let i = 0; i < 6; i++) {
          x.beginPath();
          x.moveTo(w * (0.1 + i * 0.17), this.superficie);
          x.lineTo(w * (0.15 + i * 0.17), this.superficie);
          x.lineTo(w * (0.05 + i * 0.17), h);
          x.lineTo(w * (-0.02 + i * 0.17), h);
          x.fill();
        }
        x.fillStyle = '#d8c08a';
        x.fillRect(0, this.fondoAgua, w, h - this.fondoAgua);
        for (let i = 0; i < 14; i++) {
          const bx = Math.random() * w;
          x.strokeStyle = '#2f7a4a';
          x.lineWidth = 5;
          x.beginPath();
          x.moveTo(bx, this.fondoAgua);
          x.quadraticCurveTo(bx + 15, this.fondoAgua - h * 0.06, bx - 5, this.fondoAgua - h * azar(0.08, 0.16));
          x.stroke();
        }
      }),
      0,
      0,
      w,
      h,
    );
    c.fillStyle = 'rgba(255,255,255,0.35)';
    for (const b of this.burbujas) {
      c.beginPath();
      c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      c.fill();
    }
    for (const p of this.peces) this.pez(c, p);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 2;
    for (let x = 0; x < w; x += 30) {
      c.beginPath();
      c.arc(x + ((this.reloj * 20) % 30), this.superficie, 10, Math.PI * 0.15, Math.PI * 0.85);
      c.stroke();
    }
    for (const j of this.activos()) {
      const m = this.muelle(j);
      const s = h * 0.045;
      c.fillStyle = '#8a5a30';
      c.strokeStyle = TINTA;
      c.lineWidth = 3;
      c.fillRect(m.x - s * 1.6, m.y, s * 3.2, s * 0.35);
      c.strokeRect(m.x - s * 1.6, m.y, s * 3.2, s * 0.35);
      c.fillRect(m.x - s * 1.3, m.y + s * 0.35, s * 0.3, s * 1.5);
      c.fillRect(m.x + s * 1.0, m.y + s * 0.35, s * 0.3, s * 1.5);
      c.fillStyle = j.color;
      c.beginPath();
      c.roundRect(m.x - s * 0.35, m.y - s * 1.2, s * 0.7, s * 1.2, s * 0.2);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffd9b0';
      c.beginPath();
      c.arc(m.x, m.y - s * 1.5, s * 0.33, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#f2d36b';
      c.beginPath();
      c.ellipse(m.x, m.y - s * 1.72, s * 0.6, s * 0.14, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      const lado = m.x < w / 2 ? 1 : -1;
      const punta = { x: m.x + lado * s * 2.2, y: m.y - s * 2.6 };
      c.strokeStyle = '#5a3520';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(m.x + lado * s * 0.3, m.y - s * 0.7);
      c.lineTo(punta.x, punta.y);
      c.stroke();
      if (j.anzuelo) {
        c.strokeStyle = 'rgba(255,255,255,0.85)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(punta.x, punta.y);
        c.lineTo(j.anzuelo.x, j.anzuelo.y);
        c.stroke();
        c.fillStyle = '#e84a3c';
        c.strokeStyle = TINTA;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(j.anzuelo.x, j.anzuelo.y, 5, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      const estado = { listo: '¡LANZA!', lanzando: '…', hundiendo: 'esperando', pica: '¡JALA YA!', pelea: '¡RECOGE!' }[j.estado];
      pastilla(c, m.x, m.y - s * 3.6, `${j.nombre} · ${estado}`, { tam: Math.max(10, Math.round(h * 0.019)), alinear: 'center', fondo: j.estado === 'pica' ? '#f2a516' : j.color, color: j.estado === 'pica' ? TINTA : '#fffaf0' });
    }
    this.dibujarComun(c);
    this.marcador(c, ['PESCA']);
  }

  detalle(j) {
    return `${j.capturas} capturas${j.mejor ? ' · última: ' + j.mejor : ''}`;
  }
}

export default {
  id: 'pesca',
  nombre: 'Pesca',
  color: '#3aa6c9',
  resumen: 'Lanza el anzuelo, espera que piquen y recoge rápido.',
  como: 'Lanza con un latigazo del celular. Cuando vibre (¡picó!), jala hacia arriba de golpe y luego toca RECOGER muy rápido hasta sacar el pez.',
  control: { tipo: 'golpe', titulo: '🎣 ¡LANZA LA CAÑA!', ayuda: 'Latigazo para lanzar · jalón cuando vibre', boton: '🎣 LANZAR / JALAR', extra: { id: 'recoger', texto: '🔄 ¡RECOGER!' } },
  crear: (canvas, audio) => new JuegoPesca(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 96, melodia: [67, null, 69, 71, null, 74, 71, null, 69, null, 67, 64, null, 62, null, null], bajo: [43, null, 50, null, 48, null, 47, null], timbre: 'triangle', vol: 0.04 }),
};
