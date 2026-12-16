import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { rotulo } from '../../comun/dibujo.js?v=3';

const COLS = 64;
const FILAS = 36;
const MURO_W = 16;
const MURO_H = 9;
const TW = 1024;
const TH = 576;

function texturaLadrillo() {
  return texturaCanvas(1024, 576, (c, w, h) => {
    c.fillStyle = '#6a6460';
    c.fillRect(0, 0, w, h);
    const alto = h / 18;
    const ancho = alto * 2.2;
    for (let fila = 0; fila < 19; fila++) {
      const off = fila % 2 ? ancho / 2 : 0;
      for (let col = -1; col < w / ancho + 1; col++) {
        const tono = 0.85 + Math.random() * 0.25;
        c.fillStyle = `rgb(${Math.round(160 * tono)},${Math.round(82 * tono)},${Math.round(62 * tono)})`;
        c.fillRect(col * ancho + off + 2, fila * alto + 2, ancho - 4, alto - 4);
        c.fillStyle = 'rgba(0,0,0,0.12)';
        c.fillRect(col * ancho + off + 2, fila * alto + alto - 7, ancho - 4, 5);
      }
    }
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
}

function texturaAsfalto() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#2a2a30';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#232328' : '#34343a';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, { repetir: [8, 4] });
}

class JuegoGrafiti extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 45 });
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = TW;
    this.lienzo.height = TH;
    this.pc = this.lienzo.getContext('2d');
    this.texPintura = new THREE.CanvasTexture(this.lienzo);
    this.texPintura.colorSpace = THREE.SRGBColorSpace;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#0d0f1c');
    e.environment = entorno();
    e.environmentIntensity = 0.25;
    e.fog = new THREE.Fog('#0d0f1c', 20, 45);
    e.add(new THREE.HemisphereLight('#a8b0ff', '#1a1420', 0.6));
    const farol = new THREE.SpotLight('#ffd9a0', 90, 30, 0.9, 0.6, 1.3);
    farol.position.set(0, 12, 8);
    farol.target.position.set(0, 4, 0);
    farol.castShadow = true;
    farol.shadow.mapSize.set(1024, 1024);
    e.add(farol, farol.target);
    for (const [x, color] of [[-9, '#ff4fa0'], [9, '#4fd0ff']]) {
      const l = new THREE.PointLight(color, 25, 14, 1.5);
      l.position.set(x, 6, 3);
      e.add(l);
    }
    // muro, pintura encima y esquinas
    const muro = new THREE.Mesh(new THREE.PlaneGeometry(MURO_W, MURO_H), new THREE.MeshStandardMaterial({ map: texturaLadrillo(), roughness: 0.9 }));
    muro.position.set(0, MURO_H / 2, 0);
    muro.receiveShadow = true;
    e.add(muro);
    const pintura = new THREE.Mesh(new THREE.PlaneGeometry(MURO_W, MURO_H), new THREE.MeshStandardMaterial({ map: this.texPintura, transparent: true, roughness: 0.55, metalness: 0.05 }));
    pintura.position.set(0, MURO_H / 2, 0.01);
    e.add(pintura);
    const concreto = new THREE.MeshStandardMaterial({ color: '#4a4a52', roughness: 1 });
    e.add(caja(MURO_W + 1, 0.5, 0.6, concreto, { y: MURO_H + 0.25, z: 0.1 }));
    for (const l of [-1, 1]) {
      const lado = caja(0.6, MURO_H + 1, 12, new THREE.MeshStandardMaterial({ color: '#3a3438', roughness: 1 }), { x: l * (MURO_W / 2 + 0.3), y: (MURO_H + 1) / 2, z: 5.5 });
      e.add(lado);
    }
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: texturaAsfalto(), roughness: 0.7, metalness: 0.1 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.z = 10;
    piso.receiveShadow = true;
    e.add(piso);
    for (let i = 0; i < 3; i++) {
      const charco = new THREE.Mesh(new THREE.CircleGeometry(azar(0.6, 1.2), 24), new THREE.MeshStandardMaterial({ color: '#1a1e30', roughness: 0.05, metalness: 0.6 }));
      charco.rotation.x = -Math.PI / 2;
      charco.position.set(azar(-6, 6), 0.01, azar(2, 7));
      e.add(charco);
    }
    // contenedor y botes
    e.add(caja(2.4, 1.4, 1.2, new THREE.MeshStandardMaterial({ color: '#2f6a4a', roughness: 0.6, metalness: 0.3 }), { x: -6.2, y: 0.7, z: 1.2 }));
    for (let i = 0; i < 5; i++) {
      const bote = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 12), new THREE.MeshStandardMaterial({ color: ['#e84a3c', '#2f6fd6', '#f2a516', '#2fa86a', '#8a4fd6'][i], metalness: 0.6, roughness: 0.3 }));
      bote.position.set(4.5 + i * 0.35, 0.21, 1 + (i % 2) * 0.3);
      if (i === 3) {
        bote.rotation.z = Math.PI / 2;
        bote.position.y = 0.12;
      }
      bote.castShadow = true;
      e.add(bote);
    }
    const lampara = halo('#ffd9a0', 3, 0.7);
    lampara.position.set(0, 11.6, 7.8);
    e.add(lampara);
    // rodillo
    const rod = new THREE.Group();
    const cilindro = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, MURO_H * 0.9, 20), new THREE.MeshStandardMaterial({ color: '#e8eef8', roughness: 0.8 }));
    cilindro.position.z = 0.45;
    const mango = caja(0.12, 0.12, 2.5, new THREE.MeshStandardMaterial({ color: '#2f6fd6' }), { z: 1.7 });
    rod.add(cilindro, mango);
    rod.position.y = MURO_H / 2;
    rod.visible = false;
    rod.traverse((o) => o.isMesh && (o.castShadow = true));
    e.add(rod);
    this.rodilloM = rod;
    this.camara.position.set(0, 4.6, 14);
    this.camara.lookAt(0, 4.4, 0);
  }

  crearBote(color) {
    const g = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 16), new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.3 }));
    const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.12, 16), new THREE.MeshStandardMaterial({ color: '#d0d4dc', metalness: 0.9, roughness: 0.2 }));
    tapa.position.y = 0.36;
    const boquilla = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), new THREE.MeshStandardMaterial({ color: '#111' }));
    boquilla.position.y = 0.46;
    g.add(cuerpo, tapa, boquilla);
    g.rotation.x = -Math.PI / 2;
    const pivote = new THREE.Group();
    pivote.add(g);
    this.escena.add(pivote);
    return pivote;
  }

  nuevoJugador() {
    return { pinta: false, celdas: 0, enviado: 0, bote: null };
  }

  alEntrar(j) {
    j.bote = this.crearBote(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.bote) this.escena.remove(j.bote);
    super.quitar(token);
  }

  preparar() {
    this.dueno = new Array(COLS * FILAS).fill(null);
    this.pc.clearRect(0, 0, TW, TH);
    this.texPintura.needsUpdate = true;
    this.rodillo = null;
    this.proximoRodillo = 14;
    this.cuenta = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { pinta: false, celdas: 0, enviado: 0, puntos: 0 });
  }

  alMensaje(j, m) {
    if (m.t === 'gatillo') {
      j.pinta = !!m.on;
      if (j.pinta) this.sonido.ruido(0.3, { tipo: 'highpass', frec: 3000, vol: 0.08 });
    }
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) {
      i++;
      j.pinta = true;
      j.x = Math.sin(k * 0.08 + i * 2.1) * 0.9;
      j.y = Math.cos(k * 0.11 + i * 1.3) * 0.6;
      j.sx = j.x;
      j.sy = j.y;
    }
  }

  // Punto del muro en píxeles de la textura de pintura.
  punto(j) {
    return { x: TW / 2 + j.sx * TW * 0.5, y: TH * 0.52 - j.sy * TH * 0.5 };
  }

  enMuro(px, py) {
    return new THREE.Vector3((px / TW - 0.5) * MURO_W, MURO_H * (1 - py / TH), 0.02);
  }

  rociar(j) {
    const p = this.punto(j);
    const r = TH * 0.07;
    const c = this.pc;
    c.fillStyle = j.color;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.pow(Math.random(), 0.6) * r;
      const s = azar(1.5, 4.5);
      c.globalAlpha = azar(0.5, 1);
      c.beginPath();
      c.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 0.25;
    c.beginPath();
    c.arc(p.x, p.y, r * 0.75, 0, Math.PI * 2);
    c.fill();
    if (Math.random() < 0.04) {
      // chorrito que escurre
      c.globalAlpha = 0.7;
      c.fillRect(p.x + azar(-r * 0.5, r * 0.5), p.y, 3, azar(r * 0.5, r * 1.4));
    }
    c.globalAlpha = 1;
    const cw = TW / COLS;
    const ch = TH / FILAS;
    const x0 = Math.floor((p.x - r * 0.75) / cw);
    const x1 = Math.floor((p.x + r * 0.75) / cw);
    const y0 = Math.floor((p.y - r * 0.75) / ch);
    const y1 = Math.floor((p.y + r * 0.75) / ch);
    for (let y = Math.max(0, y0); y <= Math.min(FILAS - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x++) {
        if (Math.hypot((x + 0.5) * cw - p.x, (y + 0.5) * ch - p.y) < r * 0.75) this.dueno[y * COLS + x] = j.token;
      }
    }
    this.pintado = true;
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 16);
    if (!this.dueno) return;
    if (this.jugando) {
      for (const j of this.activos()) {
        if (!j.pinta) continue;
        this.rociar(j);
        if (j.bote && Math.random() < 0.7) {
          const de = j.bote.position.clone();
          const p = this.punto(j);
          const a = this.enMuro(p.x, p.y);
          this.chispas3d.emitir(de, j.color, 2, { vel: 7, vida: 0.3, tam: 0.06, grav: 0, dir: a.sub(de).normalize(), abre: 0.12, brillo: 1 });
        }
      }
      if (this.rodillo) {
        const r = this.rodillo;
        r.x += r.v * dt;
        const ancho = TW * 0.08;
        this.pc.clearRect(r.x - ancho / 2, 0, ancho, TH);
        this.pintado = true;
        const cw = TW / COLS;
        for (let x = Math.floor((r.x - ancho / 2) / cw); x <= Math.floor((r.x + ancho / 2) / cw); x++) {
          if (x < 0 || x >= COLS) continue;
          for (let y = 0; y < FILAS; y++) this.dueno[y * COLS + x] = null;
        }
        if (r.x > TW + ancho || r.x < -ancho) this.rodillo = null;
      } else {
        this.proximoRodillo -= dt;
        if (this.proximoRodillo <= 0) {
          const izq = Math.random() < 0.5;
          this.rodillo = { x: izq ? -TW * 0.05 : TW * 1.05, v: (izq ? 1 : -1) * TW * 0.12 };
          this.proximoRodillo = azar(12, 18);
          this.sonido.tono(120, 0.6, { tipo: 'sawtooth', vol: 0.05, hasta: 90 });
        }
      }
    }
    if (this.pintado) {
      this.texPintura.needsUpdate = true;
      this.pintado = false;
    }
    const v = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2));
    const dist = Math.max((MURO_W / 2 + 0.8) / (v * Math.max(0.4, this.camara.aspect)), (MURO_H / 2 + 1.2) / v);
    this.camara.position.set(0, 4.6, dist);
    this.camara.lookAt(0, 4.4, 0);
    const rod = this.rodilloM;
    rod.visible = !!this.rodillo;
    if (this.rodillo) {
      rod.position.x = this.enMuro(this.rodillo.x, 0).x;
      rod.children[0].rotation.y += dt * 4;
      rod.position.y = MURO_H / 2 + Math.sin(this.reloj * 6) * 0.1;
    }
    for (const j of this.jugadores.values()) {
      if (!j.bote) continue;
      j.bote.visible = j.activo;
      const p = this.punto(j);
      const a = this.enMuro(p.x, p.y);
      const de = new THREE.Vector3(a.x * 0.8, a.y * 0.75 + 0.4, 3.2);
      j.bote.position.copy(de);
      j.bote.lookAt(a);
      if (j.pinta) j.bote.position.add(new THREE.Vector3(azar(-0.02, 0.02), azar(-0.02, 0.02), 0));
    }
    this.cuenta += dt;
    if (this.cuenta > 0.4) {
      this.cuenta = 0;
      const total = new Map();
      for (const t of this.dueno) if (t) total.set(t, (total.get(t) || 0) + 1);
      for (const j of this.jugadores.values()) {
        j.celdas = total.get(j.token) || 0;
        j.puntos = j.celdas * 2;
        if (j.puntos !== j.enviado) {
          j.enviado = j.puntos;
          this.enviar(j.token, { t: 'fx', k: 'puntos', puntos: j.puntos });
        }
      }
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    for (const j of this.activos()) {
      const p = this.punto(j);
      const s = this.aPantalla(this.enMuro(p.x, p.y));
      const borde = this.aPantalla(this.enMuro(p.x + TH * 0.07 * 0.75, p.y));
      const r = Math.max(8, Math.abs(borde.x - s.x));
      c.strokeStyle = j.color;
      c.lineWidth = 3;
      c.setLineDash(j.pinta ? [] : [6, 6]);
      c.beginPath();
      c.arc(s.x, s.y, r, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      rotulo(c, j.nombre, s.x, s.y - r - h * 0.02, { tam: Math.max(11, Math.round(h * 0.022)), color: j.color });
    }
    if (this.rodillo) {
      const p = this.aPantalla(this.enMuro(this.rodillo.x, TH * 0.08));
      rotulo(c, '¡LIMPIANDO!', p.x, p.y, { tam: Math.round(h * 0.03), color: '#4fa0ff' });
    }
    // barra de cuánto muro tiene cada quien
    const lista = this.activos().slice().sort((a, b) => b.celdas - a.celdas);
    const ancho = Math.min(w * 0.5, 420);
    const alto = Math.max(10, h * 0.022);
    let x = w / 2 - ancho / 2;
    const y = h * 0.1;
    c.fillStyle = 'rgba(29,26,43,0.7)';
    c.fillRect(x - 3, y - 3, ancho + 6, alto + 6);
    for (const j of lista) {
      const parte = (j.celdas / (COLS * FILAS)) * ancho;
      c.fillStyle = j.color;
      c.fillRect(x, y, parte, alto);
      x += parte;
    }
    this.marcador(c, ['🎨 GRAFITI']);
  }

  detalle(j) {
    return `${Math.round((j.celdas / (COLS * FILAS)) * 100)}% del muro`;
  }

  destruir() {
    this.texPintura.dispose();
    super.destruir();
  }
}

export default {
  id: 'grafiti',
  nombre: 'Grafiti',
  color: '#b5654a',
  resumen: 'Pinta la mayor parte del muro con tu color.',
  como: 'Apunta al muro y mantén presionado ¡PINTA! para rociar tu color. Pinta encima de los demás. ¡Cuidado con el rodillo que limpia!',
  control: { tipo: 'pistola', clave: 'grafiti', boton: '🎨 ¡PINTA!<small>mantén presionado</small>', mantener: true },
  crear: (canvas, audio) => new JuegoGrafiti(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 92, melodia: [62, null, 65, 67, null, 65, 62, null, 60, null, 62, null, 65, 62, null, null], bajo: [38, null, 38, 41, null, 43, null, 41], timbre: 'square', vol: 0.025, bombo: true }),
};
