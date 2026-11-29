import { compases } from './canciones.js?v=2';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const ADELANTO = 0.15;

const SECCIONES = {
  intro: { bombo: 1, hat: 0.6, abierto: 0, clap: 0, bajo: 0.25, arp: 0, pad: 1, stab: 0 },
  sube: { bombo: 1, hat: 1, abierto: 1, clap: 1, bajo: 0.5, arp: 0.5, pad: 0, stab: 0 },
  drop: { bombo: 1, hat: 1, abierto: 1, clap: 1, bajo: 1, arp: 1, pad: 0, stab: 1 },
  pausa: { bombo: 0, hat: 0.4, abierto: 0, clap: 0, bajo: 0, arp: 0.45, pad: 1, stab: 0 },
  final: { bombo: 1, hat: 0.6, abierto: 0, clap: 0, bajo: 0.3, arp: 0.2, pad: 1, stab: 0 },
};

const PENTA = [0, 3, 5, 7, 10];

export class Musica {
  constructor() {
    this.ctx = null;
    this.n = null;
    this.timer = null;
    this.cancion = null;
    this.inicio = 0;
  }

  desbloquear() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      comp.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(comp);
      this.efectos = ctx.createGain();
      this.efectos.gain.value = 0.9;
      this.efectos.connect(this.master);
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ruido = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  get sonando() {
    return !!this.timer;
  }

  tocar(cancion, { desde = 0, cuantos = Infinity } = {}) {
    this.desbloquear();
    if (!this.ctx) return 0;
    this.detener(0.05);
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.connect(this.master);
    const duck = ctx.createGain();
    duck.connect(bus);
    const eco = ctx.createDelay(1);
    eco.delayTime.value = (60 / cancion.bpm) * 0.75;
    const retro = ctx.createGain();
    retro.gain.value = 0.32;
    const filtroEco = ctx.createBiquadFilter();
    filtroEco.type = 'lowpass';
    filtroEco.frequency.value = 3200;
    eco.connect(retro).connect(eco);
    eco.connect(filtroEco).connect(bus);
    const envio = ctx.createGain();
    envio.gain.value = 0.28;
    envio.connect(eco);
    this.n = { bus, duck, envio };

    this.cancion = cancion;
    this.lista = compases(cancion);
    this.pasoDur = 60 / cancion.bpm / 4;
    this.paso = desde * 16;
    this.ultimo = Math.min(this.lista.length, desde + cuantos) * 16;
    const t0 = ctx.currentTime + 0.12;
    this.inicio = t0 - this.paso * this.pasoDur;
    this.proximo = t0;
    this.timer = setInterval(() => this.programar(), 25);
    this.programar();
    return this.inicio;
  }

  tiempo() {
    if (!this.ctx) return 0;
    return this.ctx.currentTime - this.inicio - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
  }

  detener(fade = 0.3) {
    clearInterval(this.timer);
    this.timer = null;
    if (!this.n || !this.ctx) return;
    const viejo = this.n;
    this.n = null;
    const t = this.ctx.currentTime;
    const g = viejo.bus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => viejo.bus.disconnect(), fade * 1000 + 600);
  }

  programar() {
    const ctx = this.ctx;
    while (this.proximo < ctx.currentTime + ADELANTO && this.paso < this.ultimo) {
      if (this.proximo > ctx.currentTime - 0.05) this.tocarPaso(this.paso, this.proximo);
      this.paso++;
      this.proximo += this.pasoDur;
    }
    if (this.paso >= this.ultimo) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tocarPaso(paso, t) {
    const c = this.cancion;
    const P = c.patrones;
    const compas = Math.floor(paso / 16);
    const s = paso % 16;
    const info = this.lista[compas];
    const sig = this.lista[compas + 1];
    const ant = this.lista[compas - 1];
    const F = SECCIONES[info.seccion];
    const [raizAc, tipo] = c.acordes[compas % c.acordes.length];
    const tercera = tipo === 'm' ? 3 : 4;
    const tonos = [0, tercera, 7, 12, 12 + tercera, 19].map((x) => x + raizAc);
    const R = c.raiz;
    const antesDelDrop = info.seccion === 'sube' && sig && sig.seccion === 'drop' && info.i === info.n - 1;
    const progreso = (info.i + s / 16) / info.n;

    if (s === 0 && info.seccion === 'drop' && (!ant || ant.seccion !== 'drop')) this.golpe(t);
    if (s === 0 && info.seccion === 'sube' && info.i === 0) this.subida(t, info.n * this.pasoDur * 16);

    if (F.bombo && !antesDelDrop && P.bombo[s] === 'x') this.bombo(t);
    if (F.hat && P.hat[s] === 'x') this.hat(t, false, 0.11 * F.hat);
    if (F.abierto && s % 4 === 2) this.hat(t, true, 0.07);
    if (antesDelDrop) this.clap(t, 0.15 + (s / 16) * 0.5);
    else if (info.seccion === 'sube' && info.i >= info.n - 2 && s % 2 === 0) this.clap(t, 0.2);
    else if (F.clap && (s === 4 || s === 12)) this.clap(t, 0.45);

    if (F.bajo && P.bajo[s] !== '.') {
      const nota = R + raizAc + (P.bajo[s] === 'o' ? 12 : 0);
      const corte = info.seccion === 'sube' ? 300 + progreso * 1400 : 250 + F.bajo * 1300;
      this.bajo(t, nota, this.pasoDur * 0.9, corte);
    }
    if (F.arp && P.arp[s] !== '.') {
      const brillo = info.seccion === 'sube' ? 600 + progreso * 3500 : 900 + F.arp * 2600;
      this.arp(t, R + 24 + tonos[Number(P.arp[s]) % tonos.length], this.pasoDur * 0.9, brillo, 0.07 * F.arp + 0.02);
    }
    if (F.pad && s === 0) this.pad(t, [R + 12 + tonos[0], R + 12 + tonos[1], R + 12 + tonos[2]], this.pasoDur * 16);
    if (F.stab && P.stab[s] === 'x') this.stab(t, [R + 24 + tonos[0], R + 24 + tonos[1], R + 24 + tonos[2]]);
  }

  fuenteRuido(t, dur, loop = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.ruido;
    src.loop = loop;
    src.start(t, loop ? 0 : Math.random() * 0.5);
    src.stop(t + dur);
    return src;
  }

  env(g, t, pico, ataque, caida) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + caida);
  }

  bombo(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    this.env(g, t, 1, 0.004, 0.42);
    o.connect(g).connect(this.n.bus);
    o.start(t);
    o.stop(t + 0.5);
    const d = this.n.duck.gain;
    d.cancelScheduledValues(t);
    d.setValueAtTime(0.3, t);
    d.linearRampToValueAtTime(1, t + 0.22);
  }

  hat(t, abierto, v) {
    const ctx = this.ctx;
    const src = this.fuenteRuido(t, abierto ? 0.3 : 0.06);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = abierto ? 6500 : 8000;
    const g = ctx.createGain();
    this.env(g, t, v, 0.002, abierto ? 0.22 : 0.04);
    src.connect(f).connect(g).connect(this.n.bus);
  }

  clap(t, v) {
    const ctx = this.ctx;
    const src = this.fuenteRuido(t, 0.25);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(v, t + i * 0.011);
      g.gain.exponentialRampToValueAtTime(v * 0.2, t + i * 0.011 + 0.01);
    }
    g.gain.setValueAtTime(v * 0.8, t + 0.034);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(f).connect(g).connect(this.n.bus);
  }

  bajo(t, nota, dur, corte) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(nota);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = mtof(nota);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 7;
    f.frequency.setValueAtTime(corte * 3, t);
    f.frequency.exponentialRampToValueAtTime(corte, t + 0.1);
    const g = ctx.createGain();
    this.env(g, t, 0.28, 0.005, dur);
    o.connect(f);
    sub.connect(f);
    f.connect(g).connect(this.n.duck);
    o.start(t);
    sub.start(t);
    o.stop(t + dur + 0.05);
    sub.stop(t + dur + 0.05);
  }

  arp(t, nota, dur, brillo, v) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = brillo;
    f.Q.value = 4;
    const g = ctx.createGain();
    this.env(g, t, v, 0.004, dur);
    for (const [tipo, det] of [['square', 0], ['sawtooth', 8]]) {
      const o = ctx.createOscillator();
      o.type = tipo;
      o.frequency.value = mtof(nota);
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    f.connect(g);
    g.connect(this.n.duck);
    g.connect(this.n.envio);
  }

  pad(t, notas, dur) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const n of notas) {
      for (const det of [-9, 9]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(n);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
    f.connect(g);
    g.connect(this.n.duck);
    g.connect(this.n.envio);
  }

  stab(t, notas) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(600, t + 0.16);
    const g = ctx.createGain();
    this.env(g, t, 0.05, 0.003, 0.2);
    for (const n of notas) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(n);
      o.connect(f);
      o.start(t);
      o.stop(t + 0.25);
    }
    f.connect(g);
    g.connect(this.n.duck);
    g.connect(this.n.envio);
  }

  subida(t, dur) {
    const ctx = this.ctx;
    const src = this.fuenteRuido(t, dur + 0.1, true);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(8000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08);
    src.connect(f).connect(g).connect(this.n.bus);
  }

  golpe(t) {
    const ctx = this.ctx;
    const src = this.fuenteRuido(t, 1.6, true);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3000;
    const g = ctx.createGain();
    this.env(g, t, 0.2, 0.003, 1.5);
    src.connect(f).connect(g).connect(this.n.bus);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(35, t + 0.8);
    const g2 = ctx.createGain();
    this.env(g2, t, 0.6, 0.005, 0.8);
    o.connect(g2).connect(this.n.bus);
    o.start(t);
    o.stop(t + 0.9);
  }

  corte(combo = 0, oro = false) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = this.fuenteRuido(t, 0.16);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + 0.12);
    const g = ctx.createGain();
    this.env(g, t, 0.22, 0.003, 0.13);
    src.connect(f).connect(g).connect(this.efectos);
    const raiz = this.cancion ? this.cancion.raiz : 45;
    const i = combo % PENTA.length;
    const oct = Math.floor(combo / PENTA.length) % 2;
    const nota = raiz + 36 + PENTA[i] + oct * 12;
    for (const [mult, v] of oro ? [[1, 0.1], [1.5, 0.07], [2, 0.06]] : [[1, 0.1]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = mtof(nota) * mult;
      const g2 = ctx.createGain();
      this.env(g2, t, v, 0.003, 0.3);
      o.connect(g2).connect(this.efectos);
      o.start(t);
      o.stop(t + 0.35);
    }
  }

  mina() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = this.fuenteRuido(t, 0.6);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    this.env(g, t, 0.55, 0.003, 0.5);
    src.connect(f).connect(g).connect(this.efectos);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(80, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    const g2 = ctx.createGain();
    this.env(g2, t, 0.6, 0.004, 0.5);
    o.connect(g2).connect(this.efectos);
    o.start(t);
    o.stop(t + 0.6);
  }

  fallo() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(200, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.15);
    const g = ctx.createGain();
    this.env(g, t, 0.05, 0.003, 0.15);
    o.connect(g).connect(this.efectos);
    o.start(t);
    o.stop(t + 0.2);
  }

  tic(alto = false) {
    this.desbloquear();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = alto ? 1320 : 880;
    const g = ctx.createGain();
    this.env(g, t, 0.2, 0.003, alto ? 0.4 : 0.15);
    o.connect(g).connect(this.efectos);
    o.start(t);
    o.stop(t + 0.5);
  }
}
