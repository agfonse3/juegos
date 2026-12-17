import * as CANNON from 'cannon-es';
import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { pastilla, rotulo } from '../../comun/dibujo.js?v=3';

// Medidas en metros (más o menos reales, con la pista acortada).
const CARRILES = 8;
const SEP = 2.2;
const ANCHO = 1.05;
const CANAL = 0.24;
const INICIO = 2;
const FIN = -13.2;
const LARGO = INICIO - FIN;
const CABEZA = -12;
const RB = 0.108;
const SALIDA = 0.6;
const CARRIL_JUEGO = 3; // todos juegan por turnos en este carril

const xCarril = (k) => (k - (CARRILES - 1) / 2) * SEP;

function lugares() {
  const lista = [];
  for (let fila = 0; fila < 4; fila++) for (let k = 0; k <= fila; k++) lista.push({ x: (k - fila / 2) * 0.305, z: CABEZA - fila * 0.264 });
  return lista;
}

function texturaPista() {
  return texturaCanvas(256, 2048, (c, w, h) => {
    const f = (z) => ((z - FIN) / LARGO) * h;
    const yz = (z) => f(z);
    for (let i = 0; i < 39; i++) {
      const tono = 200 + ((i * 37) % 23);
      c.fillStyle = `rgb(${tono + 25},${tono - 25},${tono - 95})`;
      c.fillRect((i / 39) * w, 0, w / 39 + 1, h);
    }
    c.globalAlpha = 0.07;
    for (let i = 0; i < 400; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#5a3010' : '#fff3d0';
      c.fillRect(Math.random() * w, Math.random() * h, 1, 20 + Math.random() * 80);
    }
    c.globalAlpha = 1;
    // zona de aproximación (más oscura)
    c.fillStyle = 'rgba(120,60,20,0.25)';
    c.fillRect(0, yz(0), w, h - yz(0));
    // línea de falta
    c.fillStyle = '#d0202a';
    c.fillRect(0, yz(0) - 5, w, 10);
    // puntos guía y flechas
    c.fillStyle = '#3a1c0c';
    for (let k = -2; k <= 2; k++) {
      c.beginPath();
      c.arc(w / 2 + k * w * 0.16, yz(-2), 6, 0, Math.PI * 2);
      c.fill();
    }
    for (let k = -3; k <= 3; k++) {
      const x = w / 2 + k * w * 0.13;
      const y = yz(-4.6 - Math.abs(k) * 0.35);
      c.beginPath();
      c.moveTo(x, y - 34);
      c.lineTo(x + 10, y + 12);
      c.lineTo(x - 10, y + 12);
      c.closePath();
      c.fill();
    }
    // lugares de los pinos
    c.fillStyle = 'rgba(60,20,10,0.5)';
    for (const p of lugares()) {
      c.beginPath();
      c.arc(w / 2 + (p.x / ANCHO) * w, yz(p.z), 7, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function geometriaPino() {
  const perfil = [
    [0, -0.15], [0.028, -0.15], [0.045, -0.1], [0.058, -0.03], [0.06, 0.0], [0.055, 0.04], [0.042, 0.08],
    [0.029, 0.115], [0.026, 0.145], [0.031, 0.18], [0.031, 0.205], [0.022, 0.224], [0, 0.23],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(perfil, 24);
}

function texturaLetrero(n, color) {
  return texturaCanvas(256, 128, (c, w, h) => {
    c.fillStyle = '#120d1c';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = color;
    c.lineWidth = 8;
    c.shadowColor = color;
    c.shadowBlur = 20;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#ffffff';
    c.font = "bold 80px 'Bungee', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), w / 2, h / 2 + 4);
  });
}

class JuegoBolos extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50 });
    this.vistas = [];
    this.armarFisica();
    this.armarEscena();
    this.carriles = [];
    for (let k = 0; k < CARRILES; k++) this.carriles.push(this.armarCarril(k));
  }

  armarFisica() {
    const m = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    m.allowSleep = true;
    m.broadphase = new CANNON.NaiveBroadphase();
    m.solver.iterations = 12;
    this.mundo = m;
    this.mCarril = new CANNON.Material('carril');
    this.mBola = new CANNON.Material('bola');
    this.mPino = new CANNON.Material('pino');
    const cm = (a, b, friction, restitution) => m.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }));
    cm(this.mBola, this.mCarril, 0.02, 0.05);
    cm(this.mPino, this.mCarril, 0.3, 0.1);
    cm(this.mBola, this.mPino, 0.05, 0.35);
    cm(this.mPino, this.mPino, 0.15, 0.45);
    const fijo = (medio, pos) => {
      const b = new CANNON.Body({ mass: 0, material: this.mCarril, shape: new CANNON.Box(new CANNON.Vec3(...medio)) });
      b.position.set(...pos);
      m.addBody(b);
    };
    this.fijo = fijo;
    const ancho = (CARRILES * SEP) / 2 + 1;
    fijo([ancho, 0.1, 1.2], [0, -0.7, FIN - 1.2]);
    fijo([ancho, 1, 0.1], [0, 0, FIN - 2.3]);
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#140d22');
    e.fog = new THREE.Fog('#140d22', 18, 42);
    e.environment = entorno();
    e.environmentIntensity = 0.35;
    e.add(new THREE.HemisphereLight('#ffe9d0', '#2a1838', 0.9));
    const sol = new THREE.DirectionalLight('#fff2dd', 2.2);
    sol.position.set(3, 9, -6);
    sol.target.position.set(0, 0, -11);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 1024);
    const s = sol.shadow.camera;
    s.left = -10;
    s.right = 10;
    s.top = 4;
    s.bottom = -4;
    s.near = 1;
    s.far = 25;
    sol.shadow.bias = -0.0005;
    e.add(sol, sol.target);
    const frente = new THREE.DirectionalLight('#c9b6ff', 0.6);
    frente.position.set(0, 4, 6);
    e.add(frente);

    this.matMadera = new THREE.MeshStandardMaterial({ map: texturaPista(), roughness: 0.22, metalness: 0 });
    this.matCanal = new THREE.MeshStandardMaterial({ color: '#2c2838', roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide });
    this.matDivisor = new THREE.MeshStandardMaterial({ color: '#3b2f52', roughness: 0.6 });
    this.geoPino = geometriaPino();
    this.matPino = new THREE.MeshPhysicalMaterial({ color: '#fbf7ef', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
    this.matRaya = new THREE.MeshStandardMaterial({ color: '#d7192a', roughness: 0.3 });
    this.geoRaya = new THREE.CylinderGeometry(0.0285, 0.0285, 0.009, 24, 1, true);

    const piso = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshStandardMaterial({ color: '#241a33', roughness: 0.9 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set(0, -0.25, -6);
    piso.receiveShadow = true;
    e.add(piso);
    // fondo del foso y cortina
    const ancho = CARRILES * SEP + 2;
    e.add(caja(ancho, 0.1, 2.4, new THREE.MeshStandardMaterial({ color: '#0b0812' }), { y: -0.65, z: FIN - 1.2 }));
    e.add(caja(ancho, 1.6, 0.1, new THREE.MeshStandardMaterial({ color: '#0b0812', roughness: 1 }), { y: 0.2, z: FIN - 2.3 }));
    // pared decorativa sobre los pinos
    const pared = caja(ancho, 1.3, 0.3, new THREE.MeshStandardMaterial({ color: '#1d1530', roughness: 0.8 }), { y: 1.45, z: FIN - 0.6, sombra: false });
    e.add(pared);
    const franja = caja(ancho, 0.05, 0.05, neon('#ff4fb0', 2.4), { y: 0.78, z: FIN - 0.44, sombra: false });
    e.add(franja);
    // aproximación y piso de atrás
    e.add(caja(ancho, 0.2, 4, new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 0.5 }), { y: -0.1, z: INICIO + 2, sombra: false }));
    // focos de colores sobre la pista
    const colores = ['#ff4fb0', '#4fd3ff', '#ffd24f', '#8a6bff'];
    for (let i = 0; i < 6; i++) {
      const h = halo(colores[i % 4], 3.5, 0.55);
      h.position.set((i - 2.5) * 3.2, 2.6, FIN - 0.4);
      e.add(h);
    }
    this.matFlecha = new THREE.MeshBasicMaterial({ map: this.texFlecha(), transparent: true, depthWrite: false });
  }

  texFlecha() {
    return texturaCanvas(128, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(w / 2, 0);
      c.lineTo(w * 0.85, h * 0.18);
      c.lineTo(w * 0.62, h * 0.18);
      c.lineTo(w * 0.62, h);
      c.lineTo(w * 0.38, h);
      c.lineTo(w * 0.38, h * 0.18);
      c.lineTo(w * 0.15, h * 0.18);
      c.closePath();
      c.fill();
    });
  }

  armarCarril(k) {
    const x = xCarril(k);
    const e = this.escena;
    const zc = (INICIO + FIN) / 2;
    const pista = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO, LARGO), this.matMadera);
    pista.rotation.x = -Math.PI / 2;
    pista.position.set(x, 0, zc);
    pista.receiveShadow = true;
    e.add(pista);
    for (const lado of [-1, 1]) {
      const canal = new THREE.Mesh(new THREE.CylinderGeometry(CANAL / 2, CANAL / 2, LARGO, 16, 1, true, -Math.PI / 2, Math.PI), this.matCanal);
      canal.rotation.x = Math.PI / 2;
      canal.rotation.y = 0;
      canal.position.set(x + lado * (ANCHO / 2 + CANAL / 2), 0, zc);
      canal.receiveShadow = true;
      e.add(canal);
      e.add(caja(0.12, 0.22, LARGO, this.matDivisor, { x: x + lado * (ANCHO / 2 + CANAL + 0.06), y: 0.0, z: zc }));
    }
    this.fijo([ANCHO / 2, 0.05, LARGO / 2], [x, -0.05, zc]);
    for (const lado of [-1, 1]) {
      this.fijo([CANAL / 2, 0.05, LARGO / 2], [x + lado * (ANCHO / 2 + CANAL / 2), -0.16, zc]);
      this.fijo([0.06, 0.3, LARGO / 2 + 1.2], [x + lado * (ANCHO / 2 + CANAL + 0.06), 0.1, zc - 1.2]);
    }
    // letrero con el número de carril
    const color = ['#ff4fb0', '#4fd3ff', '#ffd24f', '#8a6bff'][k % 4];
    const letrero = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: texturaLetrero(k + 1, color), toneMapped: false }));
    letrero.position.set(x, 1.55, FIN - 0.44);
    e.add(letrero);
    // pinos
    const pinos = lugares().map((l) => {
      const cuerpo = new CANNON.Body({ mass: 1.5, material: this.mPino, linearDamping: 0.05, angularDamping: 0.15 });
      cuerpo.addShape(new CANNON.Cylinder(0.06, 0.028, 0.2, 10), new CANNON.Vec3(0, -0.05, 0));
      cuerpo.addShape(new CANNON.Cylinder(0.031, 0.06, 0.18, 10), new CANNON.Vec3(0, 0.14, 0));
      cuerpo.sleepSpeedLimit = 0.15;
      cuerpo.sleepTimeLimit = 0.4;
      const malla = new THREE.Group();
      const m = new THREE.Mesh(this.geoPino, this.matPino);
      m.castShadow = true;
      m.receiveShadow = true;
      malla.add(m);
      for (const y of [0.128, 0.148]) {
        const r = new THREE.Mesh(this.geoRaya, this.matRaya);
        r.position.y = y;
        malla.add(r);
      }
      e.add(malla);
      return { cuerpo, malla, x: x + l.x, z: l.z, activo: false };
    });
    const carril = { k, x, pinos, color };
    this.rack(carril);
    return carril;
  }

  // Pone los diez pinos de pie.
  rack(carril) {
    for (const p of carril.pinos) {
      const b = p.cuerpo;
      b.position.set(p.x, 0.15 + 0.002, p.z);
      b.quaternion.set(0, 0, 0, 1);
      b.velocity.set(0, 0, 0);
      b.angularVelocity.set(0, 0, 0);
      if (!p.activo) this.mundo.addBody(b);
      p.activo = true;
      p.malla.visible = true;
      b.sleep();
      this.copiar(p);
    }
  }

  copiar(p) {
    p.malla.position.copy(p.cuerpo.position);
    p.malla.quaternion.copy(p.cuerpo.quaternion);
  }

  caido(p) {
    if (!p.activo) return true;
    const q = p.cuerpo.quaternion;
    const arriba = 1 - 2 * (q.x * q.x + q.z * q.z);
    return arriba < 0.8 || p.cuerpo.position.y < 0.05;
  }

  nuevoJugador() {
    return { carril: -1, fase: 'listo', t: 0, tiro: 1, bola: null, malla: null, chuzas: 0, derribados: 0, previos: 0, rastro: [], cartel: null, linea: 0 };
  }

  alEntrar(j) {
    j.carril = CARRIL_JUEGO;
    this.armarJugador(j);
  }

  armarJugador(j) {
    const c = this.carriles[j.carril];
    const bola = new THREE.Group();
    const esfera = new THREE.Mesh(new THREE.SphereGeometry(RB, 40, 28), new THREE.MeshPhysicalMaterial({ color: j.color, roughness: 0.12, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }));
    esfera.castShadow = true;
    bola.add(esfera);
    const hoyo = new THREE.MeshStandardMaterial({ color: '#111' });
    for (const [a, b] of [[-0.3, 0.2], [0.3, 0.2], [0, -0.35]]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), hoyo);
      h.position.set(Math.sin(a) * RB * 0.97, Math.cos(a) * Math.cos(b) * RB * 0.97, Math.sin(b) * RB * 0.97);
      bola.add(h);
    }
    this.escena.add(bola);
    const flecha = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.6), this.matFlecha.clone());
    flecha.material.color.set(j.color);
    flecha.rotation.x = -Math.PI / 2;
    this.escena.add(flecha);
    j.malla = bola;
    j.flecha = flecha;
    j.bola = new CANNON.Body({ mass: 6.5, material: this.mBola, shape: new CANNON.Sphere(RB), linearDamping: 0.04, angularDamping: 0.05 });
    j.bola.allowSleep = false;
    j.enMundo = false;
    bola.position.set(c.x, RB, SALIDA);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j) {
      if (j.enMundo) this.mundo.removeBody(j.bola);
      for (const o of [j.malla, j.flecha]) if (o) this.escena.remove(o);
    }
    super.quitar(token);
  }

  preparar() {
    for (const c of this.carriles) this.rack(c);
    this.turno = 0;
    this.turnoDe = null;
    for (const j of this.jugadores.values()) {
      if (j.enMundo) this.mundo.removeBody(j.bola);
      Object.assign(j, { fase: 'listo', t: 0, tiro: 1, chuzas: 0, derribados: 0, previos: 0, puntos: 0, cartel: null, enMundo: false, rastro: [] });
    }
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando || j.fase !== 'listo' || this.actual() !== j) return;
    this.lanzar(j, limitar(Number(m.fuerza) || 0.6, 0.2, 1));
  }

  // Jugador al que le toca: cada quien tira su cuadro completo y pasa al siguiente.
  actual() {
    const lista = this.activos().filter((j) => j.malla);
    return lista.length ? lista[(this.turno || 0) % lista.length] : null;
  }

  // Si cambió el turno (porque terminó un cuadro o porque alguien se fue), se paran los pinos y se avisa.
  revisarTurno() {
    const a = this.actual();
    if (!a || a.token === this.turnoDe) return;
    const anterior = this.turnoDe && this.jugadores.get(this.turnoDe);
    if (anterior && anterior.enMundo) {
      this.mundo.removeBody(anterior.bola);
      anterior.enMundo = false;
    }
    if (anterior) anterior.fase = 'listo';
    this.turnoDe = a.token;
    this.rack(this.carriles[CARRIL_JUEGO]);
    a.tiro = 1;
    a.fase = 'listo';
    if (this.jugando) {
      this.avisar(a, 'aviso', { texto: '🎳 ¡Te toca tirar!' });
      if (this.activos().length > 1) this.anuncio = { txt: `TURNO DE ${a.nombre.toUpperCase()}`, color: a.color, vida: 1.8 };
    }
  }

  // Posición de la bola según hacia dónde apuntaba el celular un instante antes del movimiento.
  apuntado(j) {
    const antes = j.rastro.find((r) => this.reloj - r.t < 0.35) || { x: j.sx };
    return limitar(antes.x * 0.42, -0.42, 0.42);
  }

  lanzar(j, fuerza) {
    const c = this.carriles[j.carril];
    const x0 = this.apuntado(j);
    const vel = 5.8 + fuerza * 4.4;
    const b = j.bola;
    b.position.set(c.x + x0, RB + 0.005, SALIDA);
    b.quaternion.set(0, 0, 0, 1);
    const vx = -x0 * 0.045 * vel + azar(-0.04, 0.04);
    b.velocity.set(vx, 0, -vel);
    b.angularVelocity.set(-vel / RB, 0, 0);
    this.mundo.addBody(b);
    j.enMundo = true;
    j.fase = 'rodando';
    j.t = 0;
    j.previos = c.pinos.filter((p) => this.caido(p)).length;
    this.sonido.tono(80, 1.4, { tipo: 'triangle', vol: 0.12, hasta: 55 });
    this.sonido.ruido(1.3, { frec: 300, vol: 0.06 });
  }

  demo(k) {
    const a = this.actual();
    if (k % 8 === 0 && a && a.fase === 'listo') this.lanzar(a, 0.85);
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 10);
    for (const j of this.jugadores.values()) {
      if (j.carril < 0 || !j.malla) continue;
      j.rastro.push({ t: this.reloj, x: j.sx });
      while (j.rastro.length && this.reloj - j.rastro[0].t > 1) j.rastro.shift();
    }
    this.revisarTurno();
    if (this.anuncio) {
      this.anuncio.vida -= dt;
      if (this.anuncio.vida <= 0) this.anuncio = null;
    }
    this.mundo.step(1 / 120, dt, 10);
    for (const c of this.carriles) for (const p of c.pinos) if (p.activo) this.copiar(p);
    const enTurno = this.actual();
    for (const j of this.jugadores.values()) {
      if (!j.malla) continue;
      j.malla.visible = j.activo && (j === enTurno || j.fase !== 'listo');
      const c = this.carriles[j.carril];
      const b = j.bola;
      if (j.cartel) {
        j.cartel.vida -= dt;
        if (j.cartel.vida <= 0) j.cartel = null;
      }
      if (j.fase === 'listo') {
        const x = c.x + limitar(j.sx * 0.42, -0.42, 0.42);
        j.malla.position.set(x, RB + Math.abs(Math.sin(this.reloj * 3)) * 0.01, SALIDA);
        j.malla.rotation.set(0, this.reloj * 0.5, 0);
        j.flecha.visible = j.activo && j === enTurno;
        j.flecha.position.set(x - (x - c.x) * 0.05, 0.004, SALIDA - 1.2);
        j.flecha.rotation.z = (x - c.x) * 0.06;
        j.flecha.material.opacity = 0.55 + Math.sin(this.reloj * 6) * 0.25;
      } else {
        j.flecha.visible = false;
      }
      if (j.fase === 'rodando' || j.fase === 'espera') {
        if (j.enMundo) {
          j.malla.position.copy(b.position);
          j.malla.quaternion.copy(b.quaternion);
        }
      }
      if (j.fase === 'rodando') {
        j.t += dt;
        const lenta = b.velocity.length() < 0.25;
        if (b.position.z < FIN - 0.3 || b.position.y < -0.4 || j.t > 7 || (lenta && j.t > 1.5)) {
          j.fase = 'espera';
          j.t = 0;
        }
        if (b.position.y < 0 && !j.canalAvisado && b.position.z > FIN) {
          j.canalAvisado = true;
          this.sonido.tono(200, 0.4, { tipo: 'square', vol: 0.03, hasta: 120 });
        }
      } else if (j.fase === 'espera') {
        j.t += dt;
        if (j.t > 1.8) this.contar(j);
      }
    }
    this.moverCamara(dt);
  }

  // Una sola cámara para todos: encuadra los carriles ocupados, de punta a punta.
  // Una sola cámara detrás de quien tira, mirando por el carril de juego.
  moverCamara(dt) {
    const cx = this.carriles[CARRIL_JUEGO].x;
    const estrecho = Math.max(1, 1.3 / Math.max(0.4, this.camara.aspect));
    const meta = new THREE.Vector3(cx, 2.1 + estrecho * 0.4, INICIO + 3.2 + estrecho * 1.2);
    const mira = new THREE.Vector3(cx, 0, -8.5);
    const k = 1 - Math.exp(-dt * 2.5);
    if (!this.camLista) {
      this.camara.position.copy(meta);
      this.camMira = mira.clone();
      this.camLista = true;
    }
    this.camara.position.lerp(meta, k);
    this.camMira.lerp(mira, k);
    this.camara.lookAt(this.camMira);
  }

  contar(j) {
    const c = this.carriles[j.carril];
    const caidos = c.pinos.filter((p) => this.caido(p)).length;
    const nuevos = Math.max(0, caidos - j.previos);
    j.derribados += nuevos;
    let pts = nuevos * 10;
    let titulo = nuevos ? `${nuevos} ${nuevos === 1 ? 'PINO' : 'PINOS'}` : '¡AL CANAL!';
    let color = '#fffaf0';
    const centro = new THREE.Vector3(c.x, 0.55, CABEZA);
    if (caidos === 10 && j.tiro === 1) {
      pts += 50;
      j.chuzas++;
      titulo = '¡CHUZA!';
      color = '#ffd24f';
      this.sonido.moneda(0);
      this.sonido.moneda(4);
      this.sonido.moneda(7);
      for (let i = 0; i < 3; i++) this.chispas3d.emitir(centro, ['#ffd24f', j.color, '#ffffff'][i], 30, { vel: 4, vida: 1.2, tam: 0.05, grav: 4, arriba: 1.2 });
    } else if (caidos === 10) {
      pts += 25;
      titulo = '¡SPARE!';
      color = '#7fe0ff';
      this.sonido.moneda(2);
      this.chispas3d.emitir(centro, j.color, 40, { vel: 3, vida: 1, tam: 0.05, grav: 4, arriba: 1 });
    }
    j.cartel = { txt: titulo, color, vida: 1.6, max: 1.6 };
    if (pts) this.sumar(j, pts, null, null, 'bueno', { fuerte: caidos === 10 });
    else this.avisar(j, 'malo');
    if (j.enMundo) this.mundo.removeBody(j.bola);
    j.enMundo = false;
    j.canalAvisado = false;
    if (caidos === 10 || j.tiro === 2) {
      this.rack(c);
      j.tiro = 1;
      // terminó su cuadro: le toca al siguiente
      this.turno = (this.turno || 0) + 1;
    } else {
      j.tiro = 2;
      for (const p of c.pinos) {
        if (!p.activo) continue;
        if (this.caido(p)) {
          this.mundo.removeBody(p.cuerpo);
          p.activo = false;
          p.malla.visible = false;
        } else {
          p.cuerpo.velocity.set(0, 0, 0);
          p.cuerpo.angularVelocity.set(0, 0, 0);
          p.cuerpo.sleep();
        }
      }
    }
    j.fase = 'listo';
    j.t = 0;
  }

  dibujar2D(c) {
    const { w, h } = this;
    const lista = this.activos().filter((j) => j.malla);
    if (!lista.length) rotulo(c, 'Escanea el código para tomar un carril', w / 2, h * 0.88, { tam: Math.round(h * 0.035), color: '#fffaf0' });
    const enTurno = this.actual();
    // fila de turnos abajo
    if (lista.length > 1) {
      const t = Math.max(11, Math.round(h * 0.022));
      let x = 16;
      for (const j of lista) {
        const yo = j === enTurno;
        x += pastilla(c, x, h - t * 1.9, yo ? `▶ ${j.nombre}` : j.nombre, { tam: yo ? Math.round(t * 1.15) : t, fondo: yo ? j.color : '#fffaf0', color: yo ? '#fffaf0' : '#1d1a2b', sombra: 3 }) + 8;
      }
    }
    if (this.anuncio) rotulo(c, this.anuncio.txt, w / 2, h * 0.3, { tam: Math.round(h * 0.06), color: this.anuncio.color, alfa: Math.min(1, this.anuncio.vida * 2) });
    for (const j of lista) {
      if (j !== enTurno && !j.cartel) continue;
      const carril = this.carriles[j.carril];
      const a = this.aPantalla(new THREE.Vector3(carril.x - SEP / 2, 0, INICIO));
      const b = this.aPantalla(new THREE.Vector3(carril.x + SEP / 2, 0, INICIO));
      const ancho = Math.abs(b.x - a.x);
      const tam = Math.max(10, Math.round(Math.min(h * 0.03, ancho * 0.11)));
      const base = this.aPantalla(new THREE.Vector3(carril.x, 0, INICIO + 0.2));
      if (j === enTurno) pastilla(c, base.x, Math.min(h - tam * 4.2, base.y + tam * 1.2), `${j.nombre} · ${j.fase === 'listo' ? `TIRO ${j.tiro}` : '…'}`, { tam, alinear: 'center', fondo: j.color, color: '#fffaf0' });
      if (j === enTurno && j.fase === 'listo' && this.jugando) {
        const al = 0.6 + Math.sin(this.reloj * 5) * 0.4;
        rotulo(c, '¡Balancea!', base.x, Math.min(h - tam * 4, base.y - tam * 1.5), { tam: Math.round(tam * 0.9), color: '#fffaf0', alfa: al });
      }
      if (j.cartel) {
        const k = j.cartel.vida / j.cartel.max;
        const escala = 1 + Math.max(0, k - 0.8) * 2.5;
        const p = this.aPantalla(new THREE.Vector3(carril.x, 1.2, CABEZA + 1));
        const pa = this.aPantalla(new THREE.Vector3(carril.x - SEP / 2, 1.2, CABEZA + 1));
        const anchoPinos = Math.abs(p.x - pa.x) * 2;
        const txt = j.cartel.txt;
        rotulo(c, txt, p.x, p.y, { tam: Math.round(Math.max(12, Math.min((anchoPinos * 1.6) / Math.max(3, txt.length), h * 0.08)) * escala), color: j.cartel.color, alfa: Math.min(1, k * 3) });
      }
    }
    this.marcador(c, ['🎳 BOLOS']);
  }

  detalle(j) {
    return `${j.derribados} pinos · ${j.chuzas} chuzas`;
  }
}

export default {
  id: 'bolos',
  nombre: 'Bolos',
  color: '#e8579a',
  resumen: 'Boliche en 3D: balancea el brazo y tumba los pinos.',
  como: 'Apunta a la izquierda o a la derecha para colocar la bola y lánzala balanceando el celular de atrás hacia adelante (o toca ¡LANZA!). Más fuerza, más velocidad. Tienes dos tiros por ronda.',
  control: { tipo: 'golpe', apuntar: true, clave: 'bolos', boton: '🎳 ¡LANZA!' },
  crear: (canvas, audio) => new JuegoBolos(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 112, melodia: [64, null, 67, null, 71, 69, 67, null, 64, null, 62, 64, 67, null, null, null], bajo: [40, null, 47, null, 45, null, 43, null], timbre: 'triangle', vol: 0.04 }),
};
