import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=4';
import { hud, rotulo } from '../../comun/dibujo.js?v=4';

const CARRIL = 3.5;
const CARRILES = 4;
const BORDE = (CARRIL * CARRILES) / 2;
const LIMITE_X = BORDE - 1.1;
const ORIGEN = -190;
const COLORES_TRAFICO = ['#c9ced6', '#6b4a8a', '#3f8f6a', '#c98d52', '#5a6b8a', '#e8e3d3', '#2a2a33', '#9c2f2f'];
const TAMANOS = {
  carro: { ancho: 1.9, largo: 4.2 },
  camion: { ancho: 2.5, largo: 9 },
  cono: { ancho: 0.6, largo: 0.6 },
  aceite: { ancho: 2.2, largo: 2.6 },
  moneda: { ancho: 1.2, largo: 1.2 },
  estrella: { ancho: 1.4, largo: 1.4 },
};
const xCarril = (c) => (c - (CARRILES - 1) / 2) * CARRIL;

function texturaAsfalto() {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = '#3b3a42';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 45 + Math.random() * 35;
      c.fillStyle = `rgb(${v},${v},${v + 6})`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    const carril = w / CARRILES;
    c.fillStyle = '#f4f1e6';
    c.fillRect(6, 0, 10, h);
    c.fillRect(w - 16, 0, 10, h);
    c.fillStyle = '#f2d36b';
    for (let k = 1; k < CARRILES; k++) {
      c.fillRect(k * carril - 5, 0, 10, h * 0.45);
    }
  }, { repetir: [1, 20] });
}

function texturaPasto() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#5c9a45';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#4f8a3c' : '#6dab52';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 3);
    }
    c.fillStyle = 'rgba(0,0,0,0.06)';
    c.fillRect(0, 0, w, h / 2);
  }, { repetir: [40, 40] });
}

function texturaCielo() {
  return texturaCanvas(16, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2b3a8a');
    g.addColorStop(0.35, '#7a5bb0');
    g.addColorStop(0.5, '#f0789a');
    g.addColorStop(0.58, '#ffb46a');
    g.addColorStop(1, '#ffd9a0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

class JuegoCarros extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { brillo: { fuerza: 0.45, radio: 0.4, umbral: 0.9 }, fov: 58, lejos: 600 });
    this.cosas = [];
    this.vel = 30;
    this.avance = 0;
    this.siguiente = 30;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCielo();
    e.fog = new THREE.Fog('#f6a97e', 90, 260);
    e.environment = entorno();
    e.environmentIntensity = 0.5;
    this.camara.position.set(0, 5.4, 10);
    this.camara.lookAt(0, 1, -16);
    e.add(new THREE.HemisphereLight('#ffe2c4', '#4f6a3a', 1.3));
    const sol = new THREE.DirectionalLight('#ffd2a0', 2.6);
    sol.position.set(-18, 22, -30);
    sol.target.position.set(0, 0, -12);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 40, bottom: -30, near: 1, far: 90 });
    sol.shadow.bias = -0.0006;
    e.add(sol, sol.target);
    const disco = halo('#fff0c0', 90, 0.9);
    disco.material.fog = false;
    disco.position.set(-40, 18, -420);
    e.add(disco);

    this.texAsfalto = texturaAsfalto();
    const via = new THREE.Mesh(new THREE.PlaneGeometry(CARRIL * CARRILES + 1, 420), new THREE.MeshStandardMaterial({ map: this.texAsfalto, roughness: 0.85 }));
    via.rotation.x = -Math.PI / 2;
    via.position.set(0, 0.01, -180);
    via.receiveShadow = true;
    e.add(via);
    this.texPasto = texturaPasto();
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ map: this.texPasto, roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.position.set(0, 0, -200);
    pasto.receiveShadow = true;
    e.add(pasto);
    const hombro = new THREE.MeshStandardMaterial({ color: '#8b8579', roughness: 1 });
    for (const lado of [-1, 1]) {
      e.add(caja(1.6, 0.04, 420, hombro, { x: lado * (BORDE + 1.3), y: 0.0, z: -180, sombra: false }));
      e.add(caja(0.12, 0.3, 420, new THREE.MeshStandardMaterial({ color: '#d8dde3', metalness: 0.8, roughness: 0.3 }), { x: lado * (BORDE + 2.2), y: 0.75, z: -180 }));
    }
    // montañas lejanas
    const roca = new THREE.MeshStandardMaterial({ color: '#7b6a9a', roughness: 1, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const alto = azar(30, 80);
      const m = new THREE.Mesh(new THREE.ConeGeometry(azar(40, 80), alto, 5), roca);
      m.position.set((i - 7.5) * 45 + azar(-15, 15), alto / 2 - 2, -380 + azar(-40, 20));
      m.rotation.y = azar(0, 6);
      e.add(m);
    }
    // decorado que se recicla: árboles, postes y luces
    this.decorado = [];
    const tronco = new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 1 });
    const hojas = [new THREE.MeshStandardMaterial({ color: '#2f7a3a', roughness: 0.9, flatShading: true }), new THREE.MeshStandardMaterial({ color: '#4aa34f', roughness: 0.9, flatShading: true })];
    for (let i = 0; i < 70; i++) {
      const g = new THREE.Group();
      const alto = azar(2, 4);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, alto, 6), tronco);
      t.position.y = alto / 2;
      t.castShadow = true;
      g.add(t);
      const pino = Math.random() < 0.5;
      const copa = new THREE.Mesh(pino ? new THREE.ConeGeometry(azar(1.4, 2.2), azar(4, 6), 7) : new THREE.IcosahedronGeometry(azar(1.6, 2.4), 0), hojas[i % 2]);
      copa.position.y = alto + (pino ? 2 : 1.2);
      copa.castShadow = true;
      g.add(copa);
      const lado = i % 2 ? 1 : -1;
      g.position.set(lado * azar(BORDE + 5, BORDE + 45), 0, azar(ORIGEN, 15));
      g.scale.setScalar(azar(0.8, 1.4));
      g.userData.largo = 15 - ORIGEN + 3;
      e.add(g);
      this.decorado.push(g);
    }
    const metal = new THREE.MeshStandardMaterial({ color: '#9aa1ab', metalness: 0.7, roughness: 0.4 });
    const foco = neon('#fff1c4', 1.8);
    for (let i = 0; i < 14; i++) {
      for (const lado of [-1, 1]) {
        const g = new THREE.Group();
        g.add(caja(0.18, 7, 0.18, metal, { y: 3.5 }));
        g.add(caja(2.4, 0.14, 0.18, metal, { x: -lado * 1.1, y: 7 }));
        g.add(caja(0.7, 0.12, 0.35, foco, { x: -lado * 2.1, y: 6.9, sombra: false }));
        g.position.set(lado * (BORDE + 2.8), 0, 15 - i * 15);
        g.userData.largo = 14 * 15;
        e.add(g);
        this.decorado.push(g);
      }
    }
    // piezas compartidas
    this.geo = {
      rueda: new THREE.CylinderGeometry(0.36, 0.36, 0.3, 16).rotateZ(Math.PI / 2),
      moneda: new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24).rotateX(Math.PI / 2),
      cono: new THREE.ConeGeometry(0.28, 0.8, 12),
      estrella: this.geoEstrella(),
    };
    this.mat = {
      llanta: new THREE.MeshStandardMaterial({ color: '#1b1b20', roughness: 0.8 }),
      vidrio: new THREE.MeshPhysicalMaterial({ color: '#1d2a38', roughness: 0.05, metalness: 0.9, clearcoat: 1 }),
      faro: neon('#fff6d8', 2),
      cola: neon('#ff2a2a', 2.2),
      oro: new THREE.MeshStandardMaterial({ color: '#ffc93a', emissive: '#ff9a00', emissiveIntensity: 0.45, metalness: 1, roughness: 0.2 }),
      cono: new THREE.MeshStandardMaterial({ color: '#ff6a1a', roughness: 0.6 }),
      blanco: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
      aceite: new THREE.MeshPhysicalMaterial({ color: '#0b0a10', roughness: 0.05, metalness: 0.3, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6 }),
      estrella: neon('#ffe04a', 2.2),
      remolque: new THREE.MeshStandardMaterial({ color: '#e7e2d6', roughness: 0.7 }),
    };
  }

  geoEstrella() {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.32 : 0.75;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
    g.center();
    return g;
  }

  crearCarro(color, { jugador = false, camion = false } = {}) {
    const g = new THREE.Group();
    const cuerpo = new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    const ruedas = [];
    const rueda = (x, z) => {
      const r = new THREE.Mesh(this.geo.rueda, this.mat.llanta);
      r.position.set(x, 0.36, z);
      r.castShadow = true;
      g.add(r);
      ruedas.push(r);
    };
    if (camion) {
      g.add(caja(2.4, 1.9, 2.4, cuerpo, { y: 1.45, z: -3.2 }));
      g.add(caja(2.2, 0.7, 0.1, this.mat.vidrio, { y: 1.9, z: -4.42, sombra: false }));
      g.add(caja(2.5, 3, 6.3, this.mat.remolque, { y: 2.05, z: 1.2 }));
      for (const z of [-3.4, 0.5, 3.4]) for (const l of [-1, 1]) rueda(l * 1.05, z);
      for (const l of [-1, 1]) g.add(caja(0.35, 0.2, 0.06, this.mat.cola, { x: l * 0.95, y: 0.75, z: 4.36, sombra: false }));
    } else {
      g.add(caja(1.9, 0.6, 4.2, cuerpo, { y: 0.62 }));
      g.add(caja(1.55, 0.55, 2.1, this.mat.vidrio, { y: 1.18, z: 0.25 }));
      g.add(caja(1.6, 0.08, 1.9, cuerpo, { y: 1.48, z: 0.25 }));
      for (const [x, z] of [[-0.85, -1.35], [0.85, -1.35], [-0.85, 1.35], [0.85, 1.35]]) rueda(x, z);
      for (const l of [-1, 1]) {
        g.add(caja(0.42, 0.16, 0.06, this.mat.faro, { x: l * 0.62, y: 0.72, z: -2.12, sombra: false }));
        g.add(caja(0.42, 0.16, 0.06, this.mat.cola, { x: l * 0.62, y: 0.72, z: 2.12, sombra: false }));
      }
      if (jugador) {
        g.add(caja(1.8, 0.08, 0.4, cuerpo, { y: 1.25, z: 2.0 }));
        for (const l of [-1, 1]) g.add(caja(0.08, 0.3, 0.08, cuerpo, { x: l * 0.7, y: 1.05, z: 2.0 }));
        const brillo = halo(color, 5.5, 0.55);
        brillo.position.y = 0.05;
        brillo.scale.set(3.4, 5.2, 1);
        g.add(brillo);
      }
    }
    this.escena.add(g);
    return { g, ruedas, cuerpo };
  }

  preparar(opc) {
    this.base = { facil: 24, normal: 30, dificil: 36 }[opc.dif] || 30;
    this.vel = this.base;
    this.avance = 0;
    for (const o of this.cosas) this.borrar(o);
    this.cosas = [];
    this.siguiente = 40;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, choque: 0, distancia: 0, choques: 0, monedas: 0, acumulado: 0, escudo: 0, giro: 0 });
  }

  nuevoJugador() {
    return { cx: 0, choque: 0, distancia: 0, choques: 0, monedas: 0, acumulado: 0, escudo: 0, giro: 0, carro: null };
  }

  alEntrar(j) {
    j.carro = this.crearCarro(j.color, { jugador: true });
    j.cx = 0;
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.carro) this.escena.remove(j.carro.g);
    super.quitar(token);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) j.x = i++ ? 0.5 : -0.4;
    if (k === 0) {
      this.agregar('carro', xCarril(1), -30);
      this.agregar('camion', xCarril(3), -60);
      for (let n = 0; n < 4; n++) this.agregar('moneda', xCarril(0), -25 - n * 4);
      this.agregar('cono', xCarril(2), -18);
    }
  }

  agregar(tipo, x, z) {
    const o = { tipo, x, z, vz: 0, giro: 0, vuela: null, ...TAMANOS[tipo] };
    if (tipo === 'carro' || tipo === 'camion') {
      o.vz = tipo === 'camion' ? azar(9, 13) : azar(12, 20);
      o.m = this.crearCarro(COLORES_TRAFICO[(Math.random() * COLORES_TRAFICO.length) | 0], { camion: tipo === 'camion' });
    } else {
      const g = new THREE.Group();
      if (tipo === 'moneda') {
        const m = new THREE.Mesh(this.geo.moneda, this.mat.oro);
        m.position.y = 1;
        m.castShadow = true;
        g.add(m);
      } else if (tipo === 'cono') {
        const m = new THREE.Mesh(this.geo.cono, this.mat.cono);
        m.position.y = 0.4;
        m.castShadow = true;
        g.add(m, caja(0.62, 0.06, 0.62, this.mat.cono, { y: 0.03 }));
        const franja = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.12, 12), this.mat.blanco);
        franja.position.y = 0.45;
        g.add(franja);
      } else if (tipo === 'aceite') {
        const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), this.mat.aceite);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(1.1, 1.4, 1);
        m.position.y = 0.03;
        g.add(m);
      } else if (tipo === 'estrella') {
        const m = new THREE.Mesh(this.geo.estrella, this.mat.estrella);
        m.position.y = 1.3;
        g.add(m);
        const h = halo('#ffe04a', 4, 0.7);
        h.position.y = 1.3;
        g.add(h);
      }
      this.escena.add(g);
      o.m = { g, ruedas: [] };
    }
    o.m.g.position.set(x, 0, z);
    this.cosas.push(o);
    return o;
  }

  borrar(o) {
    this.escena.remove(o.m.g);
  }

  generar(dt) {
    this.siguiente -= this.vel * dt;
    while (this.siguiente <= 0) {
      const r = Math.random();
      const carril = (Math.random() * CARRILES) | 0;
      const x = xCarril(carril);
      if (r < 0.42) this.agregar('carro', x, ORIGEN);
      else if (r < 0.52) this.agregar('camion', x, ORIGEN);
      else if (r < 0.68) {
        this.agregar('cono', x - 0.8, ORIGEN);
        this.agregar('cono', x + 0.8, ORIGEN - 3);
      } else if (r < 0.77) this.agregar('aceite', x, ORIGEN);
      else if (r < 0.97) for (let k = 0; k < 5; k++) this.agregar('moneda', x, ORIGEN - k * 4);
      else this.agregar('estrella', x, ORIGEN);
      this.siguiente += azar(14, 28) / (1 + this.avance * 0.00012);
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    for (const j of this.jugadores.values()) {
      if (!j.carro) continue;
      const meta = limitar(j.x, -1.1, 1.1) * LIMITE_X;
      const antes = j.cx;
      j.cx += (meta - j.cx) * Math.min(1, dt * (j.choque > 0 ? 2 : 7));
      j.cx = limitar(j.cx, -LIMITE_X, LIMITE_X);
      const lateral = (j.cx - antes) / Math.max(dt, 1e-3);
      j.choque = Math.max(0, j.choque - dt);
      j.escudo = Math.max(0, j.escudo - dt);
      j.giro = j.choque > 0 ? j.giro + dt * 14 * j.choque : j.giro * Math.exp(-dt * 8);
      const g = j.carro.g;
      g.position.set(j.cx, 0, 0);
      g.rotation.set(0, -limitar(lateral * 0.03, -0.35, 0.35) + j.giro, limitar(lateral * 0.008, -0.08, 0.08));
      g.visible = j.activo && !(j.choque > 0 && Math.floor(this.reloj * 14) % 2);
      for (const r of j.carro.ruedas) r.rotation.x -= (this.vel / 0.36) * dt;
    }
    if (this.jugando) {
      this.vel = this.base + this.avance * 0.004;
      this.avance += this.vel * dt;
      this.generar(dt);
    }
    const mover = this.jugando ? this.vel : 0;
    this.texAsfalto.offset.y += (mover * dt) / 21;
    this.texPasto.offset.y += (mover * dt) / 12.5;
    for (const d of this.decorado) {
      d.position.z += mover * dt;
      if (d.position.z > 18) d.position.z -= d.userData.largo;
    }
    for (const o of this.cosas) {
      if (o.vuela) {
        o.vuela.v.y -= 20 * dt;
        o.m.g.position.addScaledVector(o.vuela.v, dt);
        o.m.g.rotation.x += o.vuela.r.x * dt;
        o.m.g.rotation.z += o.vuela.r.z * dt;
        o.m.g.position.z += mover * dt;
        o.z = o.m.g.position.z;
        continue;
      }
      o.z += this.jugando ? (mover - o.vz) * dt : 0;
      o.m.g.position.z = o.z;
      for (const r of o.m.ruedas) r.rotation.x -= (o.vz / 0.36) * dt;
      if (o.tipo === 'moneda' || o.tipo === 'estrella') o.m.g.children[0].rotation.y += dt * 4;
    }
    const quedan = [];
    for (const o of this.cosas) {
      if (o.z > 16 || o.tomada || (o.vuela && o.m.g.position.y < -5)) this.borrar(o);
      else quedan.push(o);
    }
    this.cosas = quedan;
    if (this.jugando) this.choques(dt);
    // cámara
    const lista = this.activos().filter((j) => j.carro);
    const medio = lista.length ? lista.reduce((s, j) => s + j.cx, 0) / lista.length : 0;
    this.camara.position.x += (medio * 0.35 - this.camara.position.x) * Math.min(1, dt * 3);
    const angosta = limitar(1.6 - this.camara.aspect, 0, 1);
    this.camara.position.y = 5.4 + angosta * 4;
    this.camara.position.z = 10 + angosta * 9;
    this.camara.fov = 58 + limitar((this.vel - 24) * 0.35, 0, 12);
    this.camara.updateProjectionMatrix();
    this.camara.lookAt(this.camara.position.x * 0.6, 1, -16);
  }

  choques(dt) {
    for (const j of this.activos()) {
      if (!j.carro) continue;
      if (j.choque <= 0) {
        j.distancia += this.vel * dt;
      }
      for (const o of this.cosas) {
        if (o.tomada || o.vuela) continue;
        if (Math.abs(o.x - j.cx) > (o.ancho + 1.9) / 2 - 0.15) continue;
        if (Math.abs(o.z) > (o.largo + 4.2) / 2 - 0.2) continue;
        const pos = new THREE.Vector3(o.x, 1.2, o.z);
        if (o.tipo === 'moneda') {
          o.tomada = true;
          j.monedas++;
          this.sumar(j, 25);
          this.texto3D(pos, '+25', '#ffd24f', 0.7);
          this.chispas3d.emitir(pos, '#ffd24f', 12, { vel: 3, vida: 0.5, tam: 0.12, grav: 6, brillo: 2 });
          this.sonido.moneda(2);
        } else if (o.tipo === 'estrella') {
          o.tomada = true;
          j.escudo = 4;
          this.sumar(j, 100);
          this.texto3D(pos, '¡INVENCIBLE!', '#ffe04a', 1.2);
          this.chispas3d.emitir(pos, '#ffe04a', 40, { vel: 5, vida: 0.8, tam: 0.12, grav: 4, brillo: 2.5 });
          this.sonido.moneda(0);
          this.sonido.moneda(4);
          this.sonido.moneda(7);
        } else if (o.tipo === 'cono' || j.escudo > 0) {
          o.vuela = { v: new THREE.Vector3(Math.sign(o.x - j.cx || 1) * azar(4, 9), azar(6, 11), -azar(5, 15)), r: new THREE.Vector3(azar(-8, 8), 0, azar(-8, 8)) };
          if (j.escudo > 0 && o.tipo !== 'cono' && o.tipo !== 'aceite') {
            this.sumar(j, 50);
            this.texto3D(pos, '¡PUM! +50', j.color, 0.8);
            this.sonido.explosion();
          } else if (o.tipo === 'cono') {
            this.sumar(j, -15, null, null, 'malo');
            this.sonido.golpe();
          }
          this.chispas3d.emitir(pos, '#ff9a3c', 14, { vel: 4, vida: 0.5, tam: 0.1, brillo: 2 });
        } else if (j.choque <= 0) {
          j.choque = o.tipo === 'aceite' ? 0.9 : 1.3;
          j.choques++;
          const pts = o.tipo === 'aceite' ? -20 : -60;
          this.sumar(j, pts, null, null, 'malo');
          this.texto3D(new THREE.Vector3(j.cx, 2, 0), String(pts), '#e84a3c', 0.9);
          if (o.tipo === 'aceite') this.sonido.tono(400, 0.5, { tipo: 'sawtooth', vol: 0.05, hasta: 150 });
          else {
            this.temblor = 0.8;
            this.sonido.golpe();
            this.sonido.explosion();
            this.chispas3d.emitir(new THREE.Vector3(j.cx, 0.8, -2), '#ffb020', 26, { vel: 5, vida: 0.6, tam: 0.1, brillo: 2.5 });
            o.vuela = { v: new THREE.Vector3(Math.sign(o.x - j.cx || 1) * 6, 7, -12), r: new THREE.Vector3(azar(-3, 3), 0, azar(-4, 4)) };
          }
        }
      }
      j.acumulado += this.vel * dt * 0.4;
      if (j.acumulado >= 10) {
        const pts = Math.floor(j.acumulado);
        j.acumulado -= pts;
        this.sumar(j, pts);
      }
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.024));
    for (const j of this.activos()) {
      if (!j.carro) continue;
      const p = this.aPantalla(new THREE.Vector3(j.cx, 2.4, 0));
      rotulo(c, j.nombre, p.x, p.y, { tam: fs, color: j.color });
      if (j.escudo > 0) rotulo(c, `⭐ ${Math.ceil(j.escudo)}`, p.x, p.y - fs * 1.3, { tam: Math.round(fs * 0.85), color: '#ffe04a' });
    }
    hud(c, w, h, [`🚗 ${Math.round(this.vel * 3.6)} KM/H`, `${(this.avance / 1000).toFixed(1)} KM`], [this.restante != null ? `⏱ ${Math.floor(Math.ceil(this.restante) / 60)}:${String(Math.ceil(this.restante) % 60).padStart(2, '0')}` : null]);
  }

  detalle(j) {
    return `${Math.round(j.distancia)} m · ${j.monedas} monedas · ${j.choques} choques`;
  }
}

export default {
  id: 'carros',
  nombre: 'Autopista',
  color: '#4a4655',
  resumen: 'Maneja en 3D esquivando el tráfico y recoge monedas.',
  como: 'Usa el celular como volante: apunta a la izquierda o la derecha para moverte. Esquiva carros, camiones, conos y manchas de aceite. Recoge monedas; la estrella te hace invencible.',
  control: { tipo: 'apuntar', clave: 'volante', titulo: '🚗 CENTRAR', ayuda: 'Apunta al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new JuegoCarros(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 140, melodia: [64, 64, 67, 64, 69, 67, 64, 62, 64, 64, 67, 69, 71, 69, 67, null], bajo: [40, 40, 47, 40, 45, 45, 43, 43], timbre: 'sawtooth', vol: 0.022, bombo: true }),
};
