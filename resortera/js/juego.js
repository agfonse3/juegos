import * as CANNON from 'cannon-es';
import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=3';

const ROBOT = 500;
const RB = 0.36; // radio de la piedra
const RR = 0.42; // radio del robotito
const ORIGEN = new THREE.Vector3(-11, 2.6, 0);
const G = 9.82;
const PUNTOS_TRAYECTORIA = 16;
const rad = (g) => (g * Math.PI) / 180;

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
    sol.position.set(-8, 20, 14);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 16, bottom: -6, near: 1, far: 60 });
    e.add(sol);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(200, 100), new THREE.MeshStandardMaterial({ map: texturaPasto(), roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.receiveShadow = true;
    e.add(pasto);
    // colinas y nubes
    const colina = new THREE.MeshStandardMaterial({ color: '#3f8a4a', roughness: 1, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(azar(8, 16), 12, 8), colina);
      m.position.set(-60 + i * 15 + azar(-3, 3), -azar(5, 9), -azar(60, 75));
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
      g.position.set(-30 + i * 12, azar(14, 20), -azar(25, 40));
      e.add(g);
    }
    // resortera
    const palo = new THREE.MeshStandardMaterial({ color: '#6b3f1d', roughness: 0.8 });
    const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, ORIGEN.y - 0.6, 10), palo);
    tronco.position.set(ORIGEN.x, (ORIGEN.y - 0.6) / 2, 0);
    tronco.castShadow = true;
    e.add(tronco);
    this.puntas = [];
    for (const l of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.3, 8), palo);
      b.position.set(ORIGEN.x, ORIGEN.y - 0.1, l * 0.45);
      b.rotation.x = l * 0.45;
      b.castShadow = true;
      e.add(b);
      this.puntas.push(new THREE.Vector3(ORIGEN.x, ORIGEN.y + 0.45, l * 0.72));
    }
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
    const inicio = 0.5;
    const fin = 13;
    const torres = Math.min(3, 1 + Math.ceil(this.nivel / 2));
    const ancho = (fin - inicio) / torres;
    const mats = ['madera', 'piedra', 'vidrio'];
    let r = this.semilla * 1000;
    const azarFijo = () => {
      r = (r * 9301 + 49297) % 233280;
      return r / 233280;
    };
    for (let t = 0; t < torres; t++) {
      const cx = inicio + ancho * (t + 0.5);
      const pisos = Math.min(4, 1 + Math.floor(azarFijo() * (1 + this.nivel * 0.6)) + (t === torres - 1 ? 1 : 0));
      const mitad = Math.min(1.3, ancho * 0.36);
      let base = 0;
      for (let p = 0; p < pisos; p++) {
        const mat = mats[Math.floor(azarFijo() * (this.nivel > 1 ? 3 : 2))];
        this.bloque(cx - mitad, base + 1, 0.5, 2, mat);
        this.bloque(cx + mitad, base + 1, 0.5, 2, mat);
        this.robot(cx, base + RR, ['#ff5d7a', '#ffb020', '#5dff9a', '#9d7bff'][p % 4]);
        base += 2;
        this.bloque(cx, base + 0.225, mitad * 2 + 0.9, 0.45, mats[Math.floor(azarFijo() * 2)]);
        base += 0.45;
      }
      this.robot(cx, base + RR, '#ffd400');
    }
  }

  bloque(x, y, w, h, mat) {
    const M = MATERIALES[mat];
    const fondo = 1.4;
    const cuerpo = new CANNON.Body({ mass: M.masa * w * h, material: this.mBloque, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, fondo / 2)) });
    cuerpo.position.set(x, y, 0);
    cuerpo.allowSleep = true;
    cuerpo.sleepSpeedLimit = 0.15;
    cuerpo.sleep();
    const malla = new THREE.Mesh(new THREE.BoxGeometry(w, h, fondo), this.matBloque(mat));
    malla.castShadow = malla.receiveShadow = true;
    malla.position.set(x, y, 0);
    this.escena.add(malla);
    this.mundo.addBody(cuerpo);
    const b = { tipo: 'bloque', mat, vida: M.vida, cuerpo, malla, enMundo: true, golpe: 0, ultimo: null };
    cuerpo.addEventListener('collide', (e) => this.choque(b, e));
    this.bloques.push(b);
  }

  robot(x, y, color) {
    const cuerpo = new CANNON.Body({ mass: 0.8, material: this.mBloque, shape: new CANNON.Sphere(RR), angularDamping: 0.4 });
    cuerpo.position.set(x, y, 0);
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
    g.position.set(x, y, 0);
    this.escena.add(g);
    this.mundo.addBody(cuerpo);
    const rb = { tipo: 'robot', vivo: true, cuerpo, malla: g, ojos, enMundo: true, y0: y, ultimo: null, fase: Math.random() * 3 };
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
    const j = b.ultimo && this.jugadores.get(b.ultimo);
    if (j) {
      this.sumar(j, M.puntos, null, null, 'puntos');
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
    const j = rb.ultimo && this.jugadores.get(rb.ultimo);
    if (j) {
      j.robots++;
      this.sumar(j, ROBOT, null, null, 'robot');
      this.texto3D(pos.add(new THREE.Vector3(0, 0.8, 0)), `+${ROBOT}`, j.color, 1.1, Math.round(this.h * 0.05));
    }
  }

  // ---------- jugadores ----------
  nuevoJugador() {
    return { ang: 40, tension: 0, robots: 0, tiros: 0, ultimo: 0, puntos3d: null };
  }

  alEntrar(j) {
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
    if (m.t === 'apunta') {
      j.ang = limitar(Number(m.ang) || 40, 0, 85);
      j.tension = limitar(Number(m.tension) || 0, 0, 1);
    } else if (m.t === 'lanza') {
      this.lanzar(j, limitar(Number(m.ang) || 40, 0, 85), limitar(Number(m.fuerza) || 0.5, 0.15, 1));
    }
  }

  velocidad(fuerza) {
    return 7.5 + 9 * fuerza;
  }

  lanzar(j, ang, fuerza) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 600) return;
    j.ultimo = ahora;
    j.tiros++;
    j.tension = 0;
    const v = this.velocidad(fuerza);
    const cuerpo = new CANNON.Body({ mass: 4, material: this.mBola, shape: new CANNON.Sphere(RB), linearDamping: 0.01, angularDamping: 0.2 });
    cuerpo.position.set(ORIGEN.x, ORIGEN.y, 0);
    cuerpo.velocity.set(Math.cos(rad(ang)) * v, Math.sin(rad(ang)) * v, 0);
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
    if (k === 5) {
      let i = 0;
      for (const j of this.jugadores.values()) this.lanzar(j, 28 + i * 6, 0.75 + 0.1 * i++);
    }
  }

  // ---------- ciclo ----------
  actualizar(dt) {
    this.actualizarComun(dt);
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
      if (rb.cuerpo.position.y < rb.y0 - 1.2 || rb.cuerpo.position.y < 0 || arriba < 0.2 || Math.abs(rb.cuerpo.position.z) > 2) this.matarRobot(rb);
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
      if (b.vida <= 0 || b.quieta > 1 || b.cuerpo.position.x > 30 || b.cuerpo.position.y < -5) this.quitarBola(b);
      else quedan.push(b);
    }
    this.bolas = quedan;
    if (this.jugando && !this.robots.length) {
      if (this.cambio === 0) {
        this.cambio = 2.2;
        this.texto3D(new THREE.Vector3(6, 7, 0), '¡TORRE DERRIBADA!', '#ffd400', 2, Math.round(this.h * 0.07));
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
    const activos = this.activos();
    const tenso = activos.reduce((m, j) => (j.tension > (m ? m.tension : 0) ? j : m), null);
    const jalon = tenso ? tenso.tension * 1.3 : 0;
    const a = tenso ? rad(tenso.ang) : 0;
    const p = ORIGEN.clone().add(new THREE.Vector3(-Math.cos(a) * jalon, -Math.sin(a) * jalon, 0));
    this.liga.geometry.setFromPoints([this.puntas[0], p, this.puntas[1]]);
    this.bolsa.position.copy(p);
    this.bolsa.visible = !!(tenso && tenso.tension > 0.05);
    if (this.bolsa.visible) this.bolsa.material.color.set(tenso.color);
    for (const j of this.jugadores.values()) {
      if (!j.puntos3d) continue;
      const ver = this.jugando && j.activo;
      const v = this.velocidad(Math.max(0.15, j.tension));
      const vx = Math.cos(rad(j.ang)) * v;
      const vy = Math.sin(rad(j.ang)) * v;
      j.puntos3d[0].material.opacity = j.tension > 0.05 ? 0.9 : 0.35;
      j.puntos3d.forEach((pt, i) => {
        const t = (i + 1) * 0.08;
        const y = ORIGEN.y + vy * t - 0.5 * G * t * t;
        pt.visible = ver && y > 0;
        pt.position.set(ORIGEN.x + vx * t, y, 0);
        pt.scale.setScalar(1 - (i / PUNTOS_TRAYECTORIA) * 0.6);
      });
    }
  }

  moverCamara() {
    const estrecho = Math.max(1, 1.7 / Math.max(0.4, this.camara.aspect));
    this.camara.position.set(1, 4.5 + estrecho * 1.5, 14 * estrecho + 4);
    this.camara.lookAt(1, 3.2, 0);
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fn = Math.max(12, Math.round(h * 0.022));
    const lista = this.activos();
    lista.forEach((j, i) => {
      rotulo(c, `● ${j.nombre}${j.tension > 0.05 ? ' 💪' : ''}`, 16, h - fn * 1.2 - (lista.length - 1 - i) * fn * 1.4, { tam: fn, color: j.color, alinear: 'left' });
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
  resumen: 'Jala y lanza para derribar las torres de robotitos.',
  como: 'Apunta a la pantalla e inclina para la altura. Jala el celular hacia ti para tensar y empújalo hacia la pantalla para lanzar.',
  control: { tipo: 'resortera' },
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
