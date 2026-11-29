const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Sonido {
  constructor() {
    this.ctx = null;
    this.musicaTimer = null;
  }

  desbloquear() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.connect(ctx.destination);
      this.salida = ctx.createGain();
      this.salida.gain.value = 0.8;
      this.salida.connect(comp);
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.blanco = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  listo() {
    return this.ctx && this.ctx.state === 'running';
  }

  env(g, t, pico, ataque, caida) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + caida);
  }

  tono(frec, dur, { tipo = 'sine', vol = 0.15, hasta = null, cuando = 0, destino = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + cuando;
    const o = this.ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(frec, t);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, vol, 0.004, dur);
    o.connect(g).connect(destino || this.salida);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  ruido(dur, { tipo = 'lowpass', frec = 1200, hasta = null, vol = 0.2, q = 1, cuando = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + cuando;
    const src = this.ctx.createBufferSource();
    src.buffer = this.blanco;
    const f = this.ctx.createBiquadFilter();
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(frec, t);
    if (hasta) f.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, vol, 0.003, dur);
    src.connect(f).connect(g).connect(this.salida);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  disparo() {
    this.ruido(0.18, { frec: 2500, hasta: 300, vol: 0.35 });
    this.tono(180, 0.12, { tipo: 'square', vol: 0.08, hasta: 60 });
  }

  impacto() {
    this.ruido(0.1, { tipo: 'bandpass', frec: 900, vol: 0.25, q: 2 });
    this.tono(520, 0.12, { tipo: 'triangle', vol: 0.12, hasta: 880 });
  }

  moneda(n = 0) {
    const base = 880 * Math.pow(2, (n % 5) / 12);
    this.tono(base, 0.08, { tipo: 'square', vol: 0.07 });
    this.tono(base * 1.5, 0.2, { tipo: 'square', vol: 0.07, cuando: 0.07 });
  }

  explosion() {
    this.ruido(0.6, { frec: 900, hasta: 80, vol: 0.5 });
    this.tono(90, 0.5, { vol: 0.4, hasta: 30 });
  }

  salto() {
    this.tono(300, 0.22, { tipo: 'square', vol: 0.07, hasta: 900 });
  }

  caida() {
    this.tono(600, 0.5, { tipo: 'triangle', vol: 0.12, hasta: 90 });
  }

  fallo() {
    this.tono(200, 0.18, { tipo: 'square', vol: 0.06, hasta: 90 });
  }

  click() {
    this.tono(1200, 0.03, { tipo: 'square', vol: 0.05 });
  }

  recarga() {
    this.ruido(0.05, { tipo: 'highpass', frec: 3000, vol: 0.2 });
    this.ruido(0.07, { tipo: 'highpass', frec: 2000, vol: 0.25, cuando: 0.12 });
  }

  tension(nivel) {
    this.tono(200 + nivel * 500, 0.06, { tipo: 'sawtooth', vol: 0.04 });
  }

  lanzar() {
    this.ruido(0.35, { tipo: 'bandpass', frec: 400, hasta: 3000, vol: 0.25, q: 1.5 });
  }

  golpe() {
    this.ruido(0.2, { frec: 600, vol: 0.4 });
    this.tono(110, 0.18, { vol: 0.25, hasta: 50 });
  }

  aro(n = 0) {
    const base = 660 * Math.pow(2, ((n % 8) * 2) / 12);
    this.tono(base, 0.25, { tipo: 'triangle', vol: 0.12 });
    this.tono(base * 2, 0.2, { tipo: 'sine', vol: 0.06, cuando: 0.05 });
  }

  tic(alto = false) {
    this.desbloquear();
    this.tono(alto ? 1320 : 880, alto ? 0.4 : 0.15, { vol: 0.2 });
  }

  musica({ bpm = 120, melodia = [], bajo = [], timbre = 'square', vol = 0.05, bombo = false }) {
    this.desbloquear();
    if (!this.ctx) return;
    this.detenerMusica();
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.salida);
    this.bus = bus;
    const paso = 60 / bpm / 2;
    const largo = Math.max(melodia.length, bajo.length, 1);
    let i = 0;
    let proximo = this.ctx.currentTime + 0.1;
    const programar = () => {
      while (proximo < this.ctx.currentTime + 0.2) {
        const m = melodia[i % (melodia.length || 1)];
        const b = bajo[i % (bajo.length || 1)];
        const cuando = proximo - this.ctx.currentTime;
        if (m != null) this.tono(mtof(m), paso * 0.9, { tipo: timbre, vol, cuando, destino: bus });
        if (b != null) this.tono(mtof(b), paso * 0.8, { tipo: 'triangle', vol: vol * 2.2, cuando, destino: bus });
        if (bombo && i % 2 === 0) this.tono(140, 0.15, { vol: vol * 6, hasta: 45, cuando, destino: bus });
        i = (i + 1) % largo;
        proximo += paso;
      }
    };
    programar();
    this.musicaTimer = setInterval(programar, 50);
  }

  detenerMusica() {
    clearInterval(this.musicaTimer);
    this.musicaTimer = null;
    if (this.bus && this.ctx) {
      const b = this.bus;
      const t = this.ctx.currentTime;
      b.gain.setValueAtTime(b.gain.value, t);
      b.gain.linearRampToValueAtTime(0, t + 0.3);
      setTimeout(() => b.disconnect(), 800);
      this.bus = null;
    }
  }
}
