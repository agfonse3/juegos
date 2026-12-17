// Motor 3D común (Three.js). Un solo WebGLRenderer compartido dibuja la escena
// y el resultado se copia al lienzo 2D del juego, donde encima va el HUD.
// Así la maratón, el cambio de nivel y las miniaturas siguen igual que antes.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { JuegoBase, limitar, azar, rotulo } from './base.js?v=3';

export { THREE, limitar, azar };

let renderer = null;
let entornoTex = null;

export function motor() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
  }
  return renderer;
}

// Mapa de entorno para reflejos (bola brillante, carros, cristales). Se comparte.
export function entorno() {
  if (!entornoTex) {
    const pm = new THREE.PMREMGenerator(motor());
    entornoTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    entornoTex.userData.compartido = true;
    pm.dispose();
  }
  return entornoTex;
}

// Textura dibujada con canvas 2D (madera, asfalto, cielo, letreros…).
export function texturaCanvas(ancho, alto, dibujar, { repetir = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  dibujar(c.getContext('2d'), ancho, alto);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repetir[0], repetir[1]);
  }
  t.anisotropy = 4;
  return t;
}

// Color brillante (sin tone mapping) para que el bloom lo haga resplandecer.
export function neon(color, fuerza = 2, extra = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(fuerza), toneMapped: false, ...extra });
  return m;
}

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

// Partículas: cubitos instanciados, muy baratos. Brillan si `brillo` > 1.
export class Chispas {
  constructor(escena, { max = 700, aditivo = false } = {}) {
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: aditivo, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !aditivo });
    this.malla = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, max);
    this.malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.malla.setColorAt(0, _c.set('#ffffff'));
    this.malla.frustumCulled = false;
    this.malla.count = 0;
    escena.add(this.malla);
    this.max = max;
    this.lista = [];
  }

  emitir(pos, color, n = 16, { vel = 3, vida = 0.7, tam = 0.07, grav = 9, arriba = 0.6, dir = null, abre = 1, brillo = 1.5, frena = 0 } = {}) {
    for (let i = 0; i < n && this.lista.length < this.max; i++) {
      const v = new THREE.Vector3(azar(-1, 1), azar(-1, 1), azar(-1, 1)).normalize();
      if (dir) v.multiplyScalar(abre).add(dir).normalize();
      v.multiplyScalar(vel * azar(0.35, 1));
      v.y += arriba * vel * 0.5;
      const t = azar(0.6, 1.2) * tam;
      const d = azar(0.5, 1) * vida;
      this.lista.push({ p: pos.clone(), v, vida: d, max: d, t, g: grav, frena, rot: new THREE.Euler(azar(0, 6), azar(0, 6), 0), col: _c.set(color).multiplyScalar(brillo).clone() });
    }
  }

  actualizar(dt) {
    const L = this.lista;
    let k = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.vida -= dt;
      if (p.vida <= 0) continue;
      p.v.y -= p.g * dt;
      if (p.frena) p.v.multiplyScalar(Math.exp(-p.frena * dt));
      p.p.addScaledVector(p.v, dt);
      p.rot.x += dt * 8;
      p.rot.y += dt * 6;
      L[k++] = p;
    }
    L.length = k;
    for (let i = 0; i < k; i++) {
      const p = L[i];
      const e = p.t * limitar(p.vida / p.max, 0, 1) ** 0.5;
      _m.compose(p.p, _q.setFromEuler(p.rot), _s.set(e, e, e));
      this.malla.setMatrixAt(i, _m);
      this.malla.setColorAt(i, p.col);
    }
    this.malla.count = k;
    this.malla.instanceMatrix.needsUpdate = true;
    if (this.malla.instanceColor) this.malla.instanceColor.needsUpdate = true;
  }

  limpiar() {
    this.lista.length = 0;
    this.malla.count = 0;
  }
}

export class Juego3D extends JuegoBase {
  constructor(canvas, audio, { brillo = null, fov = 55, cerca = 0.1, lejos = 500 } = {}) {
    super(canvas, audio);
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(fov, 16 / 9, cerca, lejos);
    this.brillo = brillo;
    this.composer = null;
    this.pase = null;
    this.chispas3d = new Chispas(this.escena);
    this.textos3d = [];
    this.temblor = 0;
    this.vistas = null;
    this.pw = 1;
    this.ph = 1;
  }

  ajustar(ancho, alto) {
    super.ajustar(ancho, alto);
    this.pw = this.canvas.width;
    this.ph = this.canvas.height;
    this.camara.aspect = this.w / this.h;
    this.camara.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(this.pw, this.ph);
  }

  // Convierte un punto del mundo a píxeles del lienzo (CSS).
  aPantalla(pos, cam = this.camara, vista = null) {
    _v.copy(pos).project(cam);
    const r = vista || { x: 0, y: 0, w: 1, h: 1 };
    return {
      x: (r.x + ((_v.x + 1) / 2) * r.w) * this.w,
      y: (r.y + ((1 - _v.y) / 2) * r.h) * this.h,
      detras: _v.z > 1,
    };
  }

  // Rayo desde un punto de la pantalla (en píxeles CSS).
  rayo(px, py, cam = this.camara) {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1), cam);
    return r;
  }

  texto3D(pos, txt, color = '#ffffff', vida = 0.9, tam = null, vista = null) {
    this.textos3d.push({ p: pos.clone(), txt, color, vida, max: vida, tam, vista });
  }

  actualizarComun(dt) {
    super.actualizarComun(dt);
    this.chispas3d.actualizar(dt);
    for (const t of this.textos3d) {
      t.p.y += dt * 0.6;
      t.vida -= dt;
    }
    this.textos3d = this.textos3d.filter((t) => t.vida > 0);
    this.temblor *= Math.exp(-dt * 7);
  }

  asegurarComposer(r) {
    if (!this.brillo) return null;
    if (!this.composer) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(this.escena, this.camara));
      this.pase = new UnrealBloomPass(new THREE.Vector2(this.pw, this.ph), this.brillo.fuerza ?? 0.8, this.brillo.radio ?? 0.5, this.brillo.umbral ?? 0.85);
      this.composer.addPass(this.pase);
      this.composer.addPass(new OutputPass());
      this.composer.setSize(this.pw, this.ph);
    }
    return this.composer;
  }

  // Ganchos que cada juego puede redefinir.
  antesDeDibujar() {}
  dibujar2D() {}

  render() {
    const r = motor();
    const tam = r.getSize(new THREE.Vector2());
    if (tam.x !== this.pw || tam.y !== this.ph) r.setSize(this.pw, this.ph, false);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.pw, this.ph);
    this.antesDeDibujar();
    const original = this.camara.position.clone();
    if (this.temblor > 0.01) this.camara.position.add(_v.set(azar(-1, 1), azar(-1, 1), 0).multiplyScalar(this.temblor * 0.12));
    if (this.vistas && this.vistas.length) {
      r.setClearColor(0x000000, 1);
      r.clear();
      r.setScissorTest(true);
      for (const v of this.vistas) {
        const x = Math.round(v.x * this.pw);
        const ancho = Math.round((v.x + v.w) * this.pw) - x;
        const y = Math.round((1 - v.y - v.h) * this.ph);
        const alto = Math.round((1 - v.y) * this.ph) - y;
        r.setViewport(x, y, ancho, alto);
        r.setScissor(x, y, ancho, alto);
        v.camara.aspect = ancho / Math.max(1, alto);
        v.camara.updateProjectionMatrix();
        r.render(this.escena, v.camara);
      }
      r.setScissorTest(false);
      r.setViewport(0, 0, this.pw, this.ph);
    } else {
      const comp = this.asegurarComposer(r);
      if (comp) comp.render();
      else r.render(this.escena, this.camara);
    }
    this.camara.position.copy(original);
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.drawImage(r.domElement, 0, 0, this.canvas.width, this.canvas.height);
    const c2 = this.empezarCuadro();
    if (!this.portada) this.dibujar2D(c2); // en las portadas del menú va sin marcador
    const base = Math.max(14, Math.round(this.h * 0.04));
    for (const t of this.textos3d) {
      const p = this.aPantalla(t.p, t.vista ? t.vista.camara : this.camara, t.vista);
      if (p.detras) continue;
      rotulo(c2, t.txt, p.x, p.y, { tam: t.tam || base, color: t.color, alfa: limitar((t.vida / t.max) * 2, 0, 1) });
    }
    this.dibujarComun(c2);
  }

  destruir() {
    const texturas = new Set();
    this.escena.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture) texturas.add(v);
        m.dispose();
      }
    });
    if (this.escena.background && this.escena.background.isTexture) texturas.add(this.escena.background);
    for (const t of texturas) if (!t.userData.compartido) t.dispose();
    if (this.composer) {
      this.pase.dispose();
      this.composer.dispose();
    }
    this.composer = null;
  }
}

// --- Piezas de construcción reutilizables ---

export function caja(ancho, alto, fondo, material, { x = 0, y = 0, z = 0, sombra = true, recibe = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  m.position.set(x, y, z);
  m.castShadow = sombra;
  m.receiveShadow = recibe;
  return m;
}

export function cielo(arriba, abajo, { medio = null, estrellas = 0 } = {}) {
  return texturaCanvas(16, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, arriba);
    if (medio) g.addColorStop(0.55, medio);
    g.addColorStop(1, abajo);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

// Fondo con degradado y estrellas para escenas nocturnas o de neón.
export function fondoEstrellado(escena, { n = 900, radio = 200, color = '#ffffff', tam = 0.6, mitad = false } = {}) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(azar(-1, 1), mitad ? azar(0.05, 1) : azar(-1, 1), azar(-1, 1)).normalize().multiplyScalar(radio);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: tam, sizeAttenuation: true, fog: false, toneMapped: false }));
  escena.add(p);
  return p;
}

// Halo suave (sprite) para luna, faroles, focos.
let haloTex = null;
export function halo(color, escala = 1, opacidad = 1) {
  if (!haloTex) {
    haloTex = texturaCanvas(128, 128, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    });
    haloTex.userData.compartido = true;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity: opacidad, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(escala);
  return s;
}

// Reparte la pantalla en vistas (pantalla dividida) para n jugadores.
export function repartir(n) {
  if (n <= 0) return [];
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  const filas = n <= 4 ? 1 : 2;
  const lista = [];
  for (let i = 0; i < n; i++) {
    const fila = Math.floor(i / cols);
    const enFila = fila === filas - 1 ? n - cols * (filas - 1) : cols;
    const col = i - fila * cols;
    lista.push({ x: col / enFila, y: fila / filas, w: 1 / enFila, h: 1 / filas });
  }
  return lista;
}

// Público animado en gradas (cubitos instanciados que saltan).
export class Publico {
  constructor(escena, { x = 0, y = 0, z = 0, ancho = 20, filas = 6, giro = 0, paso = 0.7, colores = ['#e84a3c', '#2f6fd6', '#f2a516', '#2fa86a', '#8a4fd6', '#e8579a', '#13a8b8', '#fffaf0'] } = {}) {
    const n = Math.floor(ancho / paso) * filas;
    this.grupo = new THREE.Group();
    this.grupo.position.set(x, y, z);
    this.grupo.rotation.y = giro;
    const grada = new THREE.MeshStandardMaterial({ color: '#4a4560', roughness: 0.9 });
    for (let f = 0; f < filas; f++) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(ancho + 1, 0.5, 0.9), grada);
      g.position.set(0, f * 0.5 + 0.25, -f * 0.9);
      g.receiveShadow = true;
      this.grupo.add(g);
    }
    this.malla = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.7, 0.32), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    this.base = [];
    const c = new THREE.Color();
    let i = 0;
    for (let f = 0; f < filas; f++) {
      for (let k = 0; k < Math.floor(ancho / paso); k++) {
        const p = new THREE.Vector3(-ancho / 2 + (k + 0.5) * paso + azar(-0.1, 0.1), f * 0.5 + 0.85, -f * 0.9);
        this.base.push({ p, fase: Math.random() * 6, rapidez: azar(5, 9) });
        this.malla.setColorAt(i++, c.set(colores[(Math.random() * colores.length) | 0]));
      }
    }
    this.grupo.add(this.malla);
    escena.add(this.grupo);
    this.animar(0, 0.3);
  }

  animar(t, euforia = 0.3) {
    this.base.forEach((b, i) => {
      const salto = Math.max(0, Math.sin(t * b.rapidez + b.fase)) * 0.25 * euforia;
      _m.makeTranslation(b.p.x, b.p.y + salto, b.p.z);
      this.malla.setMatrixAt(i, _m);
    });
    this.malla.instanceMatrix.needsUpdate = true;
  }
}
