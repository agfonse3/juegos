import * as CANNON from 'cannon-es';
import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno } from '../../comun/tres.js?v=4';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=4';

const ROBOT = 500;
const RB = 0.36; // radio de la piedra
const RR = 0.42; // radio del robotito
// vista de lado: la resortera a la izquierda, las torres a la derecha
const ORIGEN = new THREE.Vector3(-9, 2.2, 0);
const G = 9.82;
const PUNTOS_TRAYECTORIA = 26;
const rad = (g) => (g * Math.PI) / 180;
const velocidad = (fuerza) => 8.5 + 8.5 * fuerza;
// el ángulo y la fuerza suben y bajan solos; cada jugador va a su propio ritmo
const PERIODO_ANG = 2.8;
const PERIODO_FUERZA = 1.7;
const LATENCIA = 0.12; // lo que tarda en llegar el empujón desde el celular
function mira(j, t) {
  const f = j.fase || 0;
  return {
    ang: 42 + 24 * Math.sin((t / PERIODO_ANG) * Math.PI * 2 + f),
    fuerza: 0.6 + 0.4 * Math.sin((t / PERIODO_FUERZA) * Math.PI * 2 + f * 1.7 + 1),
  };
}

const MATERIALES = {
  madera: { vida: 60, puntos: 20, masa: 1.2 },
  piedra: { vida: 140, puntos: 40, masa: 3 },
  vidrio: { vida: 25, puntos: 10, masa: 0.8 },
};

function texturaMadera() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#c98b4a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      c.strokeStyle = `rgba(110,60,20,${azar(0.15, 0.4)})`;
      c.lineWidth = azar(1, 3);
      c.beginPath();
      const y = Math.random() * h;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + azar(-8, 8), w * 0.7, y + azar(-8, 8), w, y + azar(-4, 4));
      c.stroke();
    }
    c.strokeStyle = '#7a4a1e';
    c.lineWidth = 10;
    c.strokeRect(0, 0, w, h);
  });
}

function texturaPiedra() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#9aa3ad';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(60,66,74,0.25)' : 'rgba(230,235,240,0.25)';
      c.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    c.strokeStyle = '#5a626b';
    c.lineWidth = 8;
    c.strokeRect(0, 0, w, h);
  });
}

function texturaPasto() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#5bb653';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#4ea347' : '#6cc463';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 4);
    }
  }, { repetir: [20, 10] });
}

class JuegoResortera extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 45 });
    this.nivel = 0;
    this.cambio = 0;
    this.bloques = [];
    this.robots = [];
    this.bolas = [];
    this.armarMundo();
    this.armarEscena();
  }

  armarMundo() {
    const m = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
    m.broadphase = new CANNON.NaiveBroadphase();
    m.allowSleep = true;
    m.solver.iterations = 15;
    this.mBloque = new CANNON.Material('bloque');
    this.mSuelo = new CANNON.Material('suelo');
    this.mBola = new CANNON.Material('bola');
    const cm = (a, b, friction, restitution) => m.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }));
    cm(this.mBloque, this.mBloque, 0.6, 0.05);
    cm(this.mBloque, this.mSuelo, 0.7, 0.05);
    cm(this.mBola, this.mSuelo, 0.5, 0.3);
    cm(this.mBola, this.mBloque, 0.3, 0.25);
    const suelo = new CANNON.Body({ mass: 0, material: this.mSuelo, shape: new CANNON.Plane() });
    suelo.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    m.addBody(suelo);
    this.mundo = m;
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a6fb0');
      g.addColorStop(0.65, '#8ec5ea');
      g.addColorStop(1, '#ffd9a0');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.environment = entorno();
    e.environmentIntensity = 0.5;
    e.fog = new THREE.Fog('#cfe6f5', 70, 160);
    e.add(new THREE.HemisphereLight('#ffffff', '#4a7a3a', 1.3));
    const sol = new THREE.DirectionalLight('#fff2d8', 2.6);
    sol.position.set(-10, 22, 8);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
    e.add(sol);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(200, 100), new THREE.MeshStandardMaterial({ map: texturaPasto(), roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.receiveShadow = true;
    e.add(pasto);
    // colinas y nubes
    const colina = new THREE.MeshStandardMaterial({ color: '#3f8a4a', roughness: 1, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(azar(8, 16), 12, 8), colina);
      m.position.set(-60 + i * 15 + azar(-3, 3), -azar(5, 9), -azar(65, 80));
      e.add(m);
    }
    const nube = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(azar(1.2, 2.2), 14, 10), nube);
        s.position.set(k * 1.6, azar(-0.3, 0.5), azar(-0.5, 0.5));
        g.add(s);
      }
      g.position.set(-30 + i * 12, azar(12, 18), -azar(40, 55));
      e.add(g);
    }
    // resortera vista de lado: una punta adelante y otra atrás
    const palo = new THREE.MeshStandardMaterial({ color: '#6b3f1d', roughness: 0.8 });
    const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, ORIGEN.y - 0.6, 10), palo);
    tronco.position.set(ORIGEN.x, (ORIGEN.y - 0.6) / 2, ORIGEN.z);
    tronco.castShadow = true;
    e.add(tronco);
    this.puntas = [];
    for (const l of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.3, 8), palo);
      b.position.set(ORIGEN.x, ORIGEN.y - 0.1, ORIGEN.z + l * 0.45);
      b.rotation.x = l * 0.45;
      b.castShadow = true;
      e.add(b);
      this.puntas.push(new THREE.Vector3(ORIGEN.x, ORIGEN.y + 0.45, ORIGEN.z + l * 0.72));
    }
    // montículo donde está la resortera
    const monte = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4f9a48', roughness: 1 }));
    monte.scale.y = 0.35;
    monte.position.set(ORIGEN.x, 0, ORIGEN.z);
    monte.receiveShadow = true;
    e.add(monte);
    this.liga = new THREE.Line(new THREE.BufferGeometry().setFromPoints([this.puntas[0], ORIGEN, this.puntas[1]]), new THREE.LineBasicMaterial({ color: '#3a1f0c' }));
    e.add(this.liga);
    this.bolsa = new THREE.Mesh(new THREE.SphereGeometry(RB, 20, 14), new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.5 }));
    e.add(this.bolsa);
    // texturas y piezas comunes
    this.tex = { madera: texturaMadera(), piedra: texturaPiedra() };
    this.geoBola = new THREE.SphereGeometry(RB, 24, 16);
    this.geoPunto = new THREE.SphereGeometry(0.08, 8, 6);
  }

  matBloque(mat) {
    if (mat === 'vidrio') return new THREE.MeshPhysicalMaterial({ color: '#aee1ff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1 });
    return new THREE.MeshStandardMaterial({ map: this.tex[mat], roughness: mat === 'piedra' ? 0.9 : 0.7 });
  }

  // ---------- niveles ----------
  preparar() {
    this.nivel = 0;
    for (const b of this.bolas) this.quitarBola(b);
    this.bolas = [];
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, robots: 0, tiros: 0 });
    this.siguienteNivel();
  }

  limpiarTorre() {
    for (const b of this.bloques) this.quitarCuerpo(b);
    for (const r of this.robots) this.quitarCuerpo(r);
    this.bloques = [];
    this.robots = [];
  }

  quitarCuerpo(o) {
    if (o.enMundo) this.mundo.removeBody(o.cuerpo);
    o.enMundo = false;
    this.escena.remove(o.malla);
  }

  siguienteNivel() {
    this.nivel++;
    this.semilla = Math.random();
    this.limpiarTorre();
    this.construir();
    this.cambio = 0;
  }

  construir() {
    const inicio = 2;
    const fin = 14;
    const torres = Math.min(3, 1 + Math.ceil(this.nivel / 2));
    const ancho = (fin - inicio) / torres;
    const mats = ['madera', 'piedra', 'vidrio'];
    let r = this.semilla * 1000;
    const azarFijo = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    for (let t = 0; t < torres; t++) {
      const cx = torres === 1 ? 0 : inicio + ancho * (t + 0.5);
      const cz = 0;
      const pisos = Math.min(4, 1 + Math.floor(azarFijo() * (1 + this.nivel * 0.6)) + (t === torres - 1 ? 1 : 0));
      const mitad = Math.min(1.2, ancho * 0.3);
      let base = 0;
      for (let p = 0; p < pisos; p++) {
        const mat = mats[Math.floor(azarFijo() * (this.nivel > 1 ? 3 : 2))];
        this.bloque(cx - mitad, base + 1, 0.5, 2, mat, cz);
        this.bloque(cx + mitad, base + 1, 0.5, 2, mat, cz);
        this.robot(cx, base + RR, ['#ff5d7a', '#ffb020', '#5dff9a', '#9d7bff'][p % 4], cz);
        base += 2;
        this.bloque(cx, base + 0.225, mitad * 2 + 0.9, 0.45, mats[Math.floor(azarFijo() * 2)], cz);
        base += 0.45;
      }
      this.robot(cx, base + RR, '#ffd400', cz);
    }
  }

  bloque(x, y, w, h, mat, z = 0) {
    const M = MATERIALES[mat];
    const fondo = 1.4;
    const cuerpo = new CANNON.Body({ mass: M.masa * w * h, material: this.mBloque, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, fondo / 2)) });
    cuerpo.position.set(x, y, z);
    cuerpo.allowSleep = true;
    cuerpo.sleepSpeedLimit = 0.15;
    cuerpo.sleep();
    const malla = new THREE.Mesh(new THREE.BoxGeometry(w, h, fondo), this.matBloque(mat));
    malla.castShadow = malla.receiveShadow = true;
    malla.position.set(x, y, z);
    this.escena.add(malla);
    this.mundo.addBody(cuerpo);
    const b = { tipo: 'bloque', mat, vida: M.vida, cuerpo, malla, enMundo: true, golpe: 0, ultimo: null };
    cuerpo.addEventListener('collide', (e) => this.choque(b, e));
    this.bloques.push(b);
  }

  robot(x, y, color, z = 0) {
    const cuerpo = new CANNON.Body({ mass: 0.8, material: this.mBloque, shape: new CANNON.Sphere(RR), angularDamping: 0.4 });
    cuerpo.position.set(x, y, z);
    cuerpo.allowSleep = true;
    cuerpo.sleep();
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#d7dde5', metalness: 0.6, roughness: 0.3 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(RR * 2, RR * 1.6, RR * 1.6), metal);
    cab.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(RR * 1.5, RR * 0.7, 0.05), new THREE.MeshStandardMaterial({ color: '#1d2330', roughness: 0.2 }));
    visor.position.set(0, RR * 0.1, RR * 0.8);
    const ojoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false });
    const ojos = [-1, 1].map((l) => {
      const o = new THREE.Mesh(new THREE.SphereGeometry(RR * 0.15, 10, 8), ojoMat);
      o.position.set(l * RR * 0.35, RR * 0.1, RR * 0.83);
      g.add(o);
      return o;
    });
    const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, RR * 0.6), metal);
    antena.position.y = RR * 1.05;
    const bolita = new THREE.Mesh(new THREE.SphereGeometry(RR * 0.15, 10, 8), ojoMat);
    bolita.position.y = RR * 1.4;
    g.add(cab, visor, antena, bolita);
    g.position.set(x, y, z);
    this.escena.add(g);
    this.mundo.addBody(cuerpo);
    const rb = { tipo: 'robot', vivo: true, cuerpo, malla: g, ojos, enMundo: true, y0: y, z0: z, ultimo: null, fase: Math.random() * 3 };
    cuerpo.addEventListener('collide', (e) => this.choque(rb, e));
    this.robots.push(rb);
  }

  // Cada choque reparte daño según la velocidad del impacto y recuerda quién lo provocó.
  choque(o, e) {
    const otro = e.body.userData;
    if (otro && otro.token) o.ultimo = otro.token;
    else if (otro && otro.ref && otro.ref.ultimo && !o.ultimo) o.ultimo = otro.ref.ultimo;
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v < 1.5) return;
    (this.pendientes ||= []).push({ o, v, deBola: !!(otro && otro.token) });
  }

  procesarChoques() {
    const lista = this.pendientes || [];
    this.pendientes = [];
    for (const { o, v, deBola } of lista) {
      if (o.tipo === 'robot') {
        if (o.vivo && (v > (deBola ? 2 : 3.2))) this.matarRobot(o);
        continue;
      }
      if (!o.enMundo) continue;
      const dano = v * (deBola ? 9 : 6);
      o.vida -= dano;
      o.golpe = 0.15;
      if (o.vida <= 0) this.romper(o);
      else if (dano > 10) this.sonido.golpe();
    }
  }

  romper(b) {
    const M = MATERIALES[b.mat];
    const color = b.mat === 'vidrio' ? '#bfe9ff' : b.mat === 'piedra' ? '#9aa3ad' : '#c98b4a';
    const pos = b.malla.position.clone();
    this.chispas3d.emitir(pos, color, 22, { vel: 4, vida: 0.9, tam: 0.12, grav: 9, brillo: 1 });
    this.quitarCuerpo(b);
    this.bloques = this.bloques.filter((x) => x !== b);
    for (const o of this.bloques) o.cuerpo.wakeUp();
    for (const o of this.robots) o.cuerpo.wakeUp();
    const j = this.culpable(b);
    if (j) {
      this.sumar(j, M.puntos, null, null, 'bueno');
      this.texto3D(pos, `+${M.puntos}`, j.color, 0.8);
    }
    this.sonido.golpe();
  }

  matarRobot(rb) {
    if (!rb.vivo) return;
    rb.vivo = false;
    const pos = rb.malla.position.clone();
    this.chispas3d.emitir(pos, '#e8eef5', 20, { vel: 5, vida: 0.8, tam: 0.1, grav: 6, brillo: 1.2 });
    this.chispas3d.emitir(pos, '#ffd400', 20, { vel: 4, vida: 0.6, tam: 0.08, grav: 3, brillo: 2.5 });
    this.quitarCuerpo(rb);
    for (const o of this.bloques) o.cuerpo.wakeUp();
    this.temblor = 0.5;
    this.sonido.explosion();
    const j = this.culpable(rb);
    if (j) {
      j.robots++;
      this.sumar(j, ROBOT, null, null, 'bueno', { fuerte: true });
      this.texto3D(pos.add(new THREE.Vector3(0, 0.8, 0)), `+${ROBOT}`, j.color, 1.1, Math.round(this.h * 0.05));
    }
  }

  // Quién se lleva los puntos: el último que lo tocó o, si cayó por el derrumbe, quien tiró la última piedra.
  culpable(o) {
    if (o.ultimo && this.jugadores.get(o.ultimo)) return this.jugadores.get(o.ultimo);
    const u = this.ultimoTiro;
    return u && this.reloj - u.t < 5 ? this.jugadores.get(u.token) : null;
  }

  // ---------- jugadores ----------
  nuevoJugador() {
    return { robots: 0, tiros: 0, ultimo: 0, disparo: 0, puntos3d: null, tiro: null };
  }

  alEntrar(j) {
    // cada quien empieza en otro punto del vaivén para que no se encimen
    j.fase = (this.jugadores.size - 1) * 2.1;
    const mat = new THREE.MeshBasicMaterial({ color: j.color, transparent: true, opacity: 0.8 });
    j.puntos3d = [];
    for (let i = 0; i < PUNTOS_TRAYECTORIA; i++) {
      const p = new THREE.Mesh(this.geoPunto, mat);
      p.visible = false;
      this.escena.add(p);
      j.puntos3d.push(p);
    }
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.puntos3d) for (const p of j.puntos3d) this.escena.remove(p);
    super.quitar(token);
  }

  alMensaje(j, m) {
    // basta un empujón: el ángulo y la fuerza son los que marcaba la trayectoria en ese momento
    if (m.t === 'golpe') this.lanzar(j);
  }

  lanzar(j) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 600) return;
    j.ultimo = ahora;
    j.tiros++;
    j.disparo = 0.35;
    this.ultimoTiro = { token: j.token, t: this.reloj };
    const { ang, fuerza } = mira(j, this.reloj - LATENCIA);
    j.tiro = ang;
    const v = velocidad(fuerza);
    const a = rad(ang);
    const cuerpo = new CANNON.Body({ mass: 4, material: this.mBola, shape: new CANNON.Sphere(RB), linearDamping: 0.01, angularDamping: 0.2 });
    cuerpo.position.set(ORIGEN.x, ORIGEN.y, ORIGEN.z);
    cuerpo.velocity.set(Math.cos(a) * v, Math.sin(a) * v, 0);
    cuerpo.userData = { token: j.token };
    this.mundo.addBody(cuerpo);
    const malla = new THREE.Mesh(this.geoBola, new THREE.MeshStandardMaterial({ color: j.color, roughness: 0.35, metalness: 0.1 }));
    malla.castShadow = true;
    this.escena.add(malla);
    this.bolas.push({ cuerpo, malla, vida: 6, quieta: 0 });
    this.sonido.lanzar();
  }

  quitarBola(b) {
    this.mundo.removeBody(b.cuerpo);
    this.escena.remove(b.malla);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) if (k % 6 === i++) this.lanzar(j);
  }

  // ---------- ciclo ----------
  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 12);
    this.mundo.step(1 / 120, dt, 10);
    this.procesarChoques();
    for (const b of this.bloques) {
      b.malla.position.copy(b.cuerpo.position);
      b.malla.quaternion.copy(b.cuerpo.quaternion);
      b.golpe = Math.max(0, b.golpe - dt);
      const dano = 1 - Math.max(0, b.vida) / MATERIALES[b.mat].vida;
      const m = b.malla.material;
      if (m.emissive) m.emissive.setScalar(b.golpe > 0 ? 0.6 : 0);
      if (b.mat !== 'vidrio') m.color.setScalar(1 - dano * 0.45);
      else m.opacity = 0.55 - dano * 0.25;
    }
    for (const rb of this.robots) {
      if (!rb.vivo) continue;
      rb.malla.position.copy(rb.cuerpo.position);
      rb.malla.quaternion.copy(rb.cuerpo.quaternion);
      const parpadeo = (this.reloj + rb.fase) % 3 < 0.12;
      for (const o of rb.ojos) o.scale.y = parpadeo ? 0.15 : 1;
      // si se cae de su piso o se voltea mucho, se rompe
      const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(rb.malla.quaternion).y;
      if (rb.cuerpo.position.y < rb.y0 - 1.2 || rb.cuerpo.position.y < 0 || arriba < 0.2 || Math.abs(rb.cuerpo.position.z - rb.z0) > 2) this.matarRobot(rb);
    }
    this.robots = this.robots.filter((rb) => rb.vivo);
    for (const b of this.bolas) {
      b.vida -= dt;
      b.malla.position.copy(b.cuerpo.position);
      b.malla.quaternion.copy(b.cuerpo.quaternion);
      if (b.cuerpo.velocity.length() < 0.6) b.quieta += dt;
    }
    const quedan = [];
    for (const b of this.bolas) {
      if (b.vida <= 0 || b.quieta > 1 || b.cuerpo.position.x > 40 || b.cuerpo.position.x < -25 || Math.abs(b.cuerpo.position.z) > 20 || b.cuerpo.position.y < -5) this.quitarBola(b);
      else quedan.push(b);
    }
    this.bolas = quedan;
    if (this.jugando && !this.robots.length) {
      if (this.cambio === 0) {
        this.cambio = 2.2;
        this.texto3D(new THREE.Vector3(3, 8, 0), '¡TORRE DERRIBADA!', '#ffd400', 2, Math.round(this.h * 0.07));
        this.sonido.moneda(0);
        this.sonido.moneda(4);
      } else {
        this.cambio -= dt;
        if (this.cambio <= 0) this.siguienteNivel();
      }
    }
    this.moverResortera();
    this.moverCamara();
  }

  moverResortera() {
    // la liga se estira hacia atrás un instante después de cada tiro
    const activos = this.activos();
    const ultimo = activos.reduce((m, j) => ((j.disparo || 0) > (m ? m.disparo || 0 : 0) ? j : m), null);
    const jalon = ultimo ? Math.sin((ultimo.disparo / 0.35) * Math.PI) * 0.9 : 0;
    const a = rad(ultimo && ultimo.tiro != null ? ultimo.tiro : 40);
    const p = ORIGEN.clone().add(new THREE.Vector3(-Math.cos(a) * jalon, -Math.sin(a) * jalon, 0));
    this.liga.geometry.setFromPoints([this.puntas[0], p, this.puntas[1]]);
    this.bolsa.position.copy(p);
    this.bolsa.visible = activos.length > 0;
    this.bolsa.material.color.set(ultimo ? ultimo.color : activos[0] ? activos[0].color : '#888');
    for (const j of this.jugadores.values()) {
      j.disparo = Math.max(0, (j.disparo || 0) - 1 / 60);
      if (!j.puntos3d) continue;
      const ver = this.jugando && j.activo;
      const { ang, fuerza } = mira(j, this.reloj);
      const v = velocidad(fuerza);
      const vx = Math.cos(rad(ang)) * v;
      const vy = Math.sin(rad(ang)) * v;
      j.punta = null;
      j.puntos3d.forEach((pt, i) => {
        const t = (i + 1) * 0.06;
        const y = ORIGEN.y + vy * t - 0.5 * G * t * t;
        pt.visible = ver && y > 0;
        pt.position.set(ORIGEN.x + vx * t, y, ORIGEN.z + 0.5);
        pt.scale.setScalar(1.5 - (i / PUNTOS_TRAYECTORIA) * 0.9);
        if (pt.visible) j.punta = pt.position;
      });
      j.medidor = { ang, fuerza };
    }
  }

  moverCamara() {
    // encuadra desde la resortera hasta la última torre
    const izq = -12;
    const der = 16.5;
    const abajo = -0.3;
    const arriba = 10.5;
    const vfov = rad(this.camara.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camara.aspect);
    const d = Math.max((der - izq) / 2 / Math.tan(hfov / 2), (arriba - abajo) / 2 / Math.tan(vfov / 2));
    const cx = (izq + der) / 2;
    const cy = (abajo + arriba) / 2;
    this.camara.position.set(cx, cy + 1.5, d);
    this.camara.lookAt(cx, cy, 0);
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fn = Math.max(12, Math.round(h * 0.022));
    const lista = this.activos();
    // nombre de cada quien al final de su trayectoria
    for (const j of lista) {
      if (!j.punta || !this.jugando) continue;
      const p = this.aPantalla(j.punta);
      rotulo(c, j.nombre, p.x, p.y - fn * 1.1, { tam: Math.round(fn * 0.9), color: j.color });
    }
    // medidor de fuerza de cada jugador junto a la resortera
    const base = this.aPantalla(ORIGEN.clone().add(new THREE.Vector3(0, -2.2, 0)));
    const ancho = Math.max(70, w * 0.09);
    const alto = Math.max(7, fn * 0.55);
    lista.forEach((j, i) => {
      if (!j.medidor) return;
      const x = Math.max(8, base.x - ancho / 2);
      const y = Math.min(h - alto - 6, base.y + 8 + i * (alto + 5));
      c.fillStyle = 'rgba(20,20,30,0.55)';
      c.fillRect(x - 2, y - 2, ancho + 4, alto + 4);
      c.fillStyle = j.color;
      c.fillRect(x, y, ancho * j.medidor.fuerza, alto);
    });
    hud(c, w, h, [`🪃 TORRE ${this.nivel}`, `🤖 ${this.robots.length}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  detalle(j) {
    return `${j.robots} robotitos · ${j.tiros} lanzamientos`;
  }

  extra(j) {
    return j.robots ? `🤖 ${j.robots}` : '';
  }

  destruir() {
    for (const g of [this.geoBola, this.geoPunto]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'resortera',
  nombre: 'Resortera Loca',
  color: '#f2a516',
  resumen: 'Tu tiro sube y baja solo: empuja el celular en el momento justo y derriba las torres de robotitos.',
  como: 'Mira tu trayectoria de color: sube, baja, se alarga y se acorta sola. Cuando apunte a la torre, dale un empujón al celular hacia adelante (o toca ¡LANZA!).',
  control: { tipo: 'golpe', titulo: '🪃 ¡EMPUJA HACIA ADELANTE!', ayuda: 'Mira tu trayectoria en la pantalla y empuja el celular cuando apunte a la torre', boton: '🪃 ¡LANZA!', umbral: 10, pausa: 600, inmediato: true },
  crear: (canvas, audio) => new JuegoResortera(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 120,
      melodia: [67, 71, 74, null, 72, 71, 69, null, 67, 69, 71, 72, 74, null, null, null, 76, 74, 72, null, 71, 69, 67, null, 69, 71, 69, 67, 66, null, 67, null],
      bajo: [43, null, 50, null, 48, null, 50, null, 43, null, 50, null, 45, null, 50, null],
      timbre: 'triangle',
      vol: 0.04,
    }),
};
