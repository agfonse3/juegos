import { Juego3D, THREE, limitar, azar, texturaCanvas, entorno, halo, cielo } from '../../comun/tres.js?v=4';
import { hud, reloj, rotulo, pastilla } from '../../comun/dibujo.js?v=4';

// Carrera de delfines vista desde atrás: cada delfín nada en su carril hacia el fondo.
// Se salta moviendo el celular hacia arriba (o con el botón) para pasar por los aros,
// librar los troncos y atrapar peces. Al llegar a la meta empieza otra carrera.
const G = 20;
const ALTURA = 2.7;
const V0 = Math.sqrt(2 * G * ALTURA);
const LARGO = 240; // metros de cada carrera
const ARO_Y = 2.05;
const ARO_R = 0.85;
const PREMIOS = [500, 350, 250, 150];

const DIF = {
  facil: { vel: 9, hueco: 1.25 },
  normal: { vel: 10.5, hueco: 1 },
  dificil: { vel: 12, hueco: 0.85 },
};

function texturaAgua() {
  return texturaCanvas(512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1f8fc4');
    g.addColorStop(1, '#167bb0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const l = azar(10, 40);
      c.strokeStyle = `rgba(255,255,255,${azar(0.08, 0.3)})`;
      c.lineWidth = azar(1, 3);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + l / 2, y - azar(2, 6), x + l, y);
      c.stroke();
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(0,40,80,${azar(0.04, 0.12)})`;
      c.fillRect(Math.random() * w, Math.random() * h, azar(2, 8), 2);
    }
  }, { repetir: [40, 40] });
}

class CarreraDelfines extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 55, brillo: { fuerza: 0.3, radio: 0.4, umbral: 0.92 }, lejos: 400 });
    this.obstaculos = [];
    this.numero = 0;
    this.carrera = null;
    this.camZ = 0;
    this.dif = DIF.normal;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = cielo('#4aa3e8', '#ffe2b0', { medio: '#9fd3f5' });
    e.environment = entorno();
    e.environmentIntensity = 0.7;
    e.fog = new THREE.Fog('#bfe3f5', 60, 190);
    e.add(new THREE.HemisphereLight('#ffffff', '#1d6f9a', 1.2));
    const sol = new THREE.DirectionalLight('#fff1d6', 2.4);
    sol.position.set(-12, 25, -20);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
    e.add(sol, sol.target);
    this.sol = sol;
    const disco = halo('#fff4c8', 40, 0.9);
    disco.position.set(-40, 45, -170);
    e.add(disco);
    // mar: plano que sigue a la cámara; la textura se mueve para que parezca fijo
    this.texAgua = texturaAgua();
    this.mar = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: this.texAgua, roughness: 0.18, metalness: 0.35, color: '#9fd8f0' }));
    this.mar.rotation.x = -Math.PI / 2;
    this.mar.receiveShadow = true;
    e.add(this.mar);
    // islas lejanas con palmeras
    const arena = new THREE.MeshStandardMaterial({ color: '#f1d79a', roughness: 1 });
    const verde = new THREE.MeshStandardMaterial({ color: '#3c9a4a', roughness: 0.9, flatShading: true });
    const tronco = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 1 });
    this.islas = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const r = azar(6, 14);
      const base = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), arena);
      base.scale.y = 0.25;
      const monte = new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), verde);
      monte.scale.y = 0.6;
      g.add(base, monte);
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Group();
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 6, 6), tronco);
        t.position.y = 3;
        t.rotation.z = azar(-0.25, 0.25);
        p.add(t);
        for (let h = 0; h < 5; h++) {
          const hoja = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.4, 4), verde);
          hoja.position.y = 6;
          hoja.rotation.set(Math.PI / 2 - 0.4, (h / 5) * Math.PI * 2, 0, 'YXZ');
          hoja.geometry.translate(0, 1.7, 0);
          p.add(hoja);
        }
        p.position.set(azar(-r * 0.5, r * 0.5), r * 0.15, azar(-r * 0.3, r * 0.3));
        g.add(p);
      }
      const lado = i % 2 ? 1 : -1;
      g.position.set(lado * azar(45, 90), 0, -azar(110, 170));
      this.islas.add(g);
    }
    e.add(this.islas);
    // boyas que separan los carriles (se acomodan cerca de la cámara)
    this.boyas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 9 * 26);
    this.boyas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 9 * 26; i++) this.boyas.setColorAt(i, new THREE.Color(i % 2 ? '#ffffff' : '#ff5a3c'));
    e.add(this.boyas);
    // meta: arco inflable sobre el agua
    this.meta = new THREE.Group();
    this.arcoMat = new THREE.MeshStandardMaterial({ color: '#ff4f7b', roughness: 0.5 });
    e.add(this.meta);
    // piezas comunes
    this.geoTronco = new THREE.CylinderGeometry(0.32, 0.32, 1.5, 14);
    this.geoTronco.rotateZ(Math.PI / 2);
    this.matTronco = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.85 });
    this.geoAro = new THREE.TorusGeometry(ARO_R, 0.09, 12, 40);
    this.geoPez = new THREE.SphereGeometry(0.22, 12, 8);
    this.geoPez.scale(0.6, 0.8, 1.6);
    this.matPez = new THREE.MeshStandardMaterial({ color: '#ffcf3a', metalness: 0.6, roughness: 0.25, emissive: '#7a4a00', emissiveIntensity: 0.4 });
    this.geoGota = new THREE.SphereGeometry(1, 6, 4);
  }

  // ---------- delfín ----------
  crearDelfin(color) {
    const g = new THREE.Group();
    const cuerpo = new THREE.Group();
    g.add(cuerpo);
    const piel = new THREE.MeshPhysicalMaterial({ color: '#6f9cc4', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const panza = new THREE.MeshStandardMaterial({ color: '#e8f1f7', roughness: 0.5 });
    const suyo = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
    const tronco = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), piel);
    tronco.scale.set(0.95, 0.9, 2.3);
    const vientre = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 12), panza);
    vientre.scale.set(0.82, 0.7, 2);
    vientre.position.set(0, -0.12, -0.05);
    const hocico = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.45, 12), piel);
    hocico.rotation.x = -Math.PI / 2;
    hocico.position.set(0, -0.08, -1.1);
    const aleta = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), suyo);
    aleta.scale.set(0.35, 1, 1.4);
    aleta.rotation.x = -0.6;
    aleta.position.set(0, 0.45, 0.15);
    const pecho = [-1, 1].map((l) => {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), piel);
      a.scale.set(1, 1, 0.3);
      a.rotation.set(0.5, 0, l * 1.9);
      a.position.set(l * 0.38, -0.2, -0.35);
      return a;
    });
    const cola = new THREE.Group();
    cola.position.z = 0.9;
    const pedunculo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.2, 0.6, 10), piel);
    pedunculo.rotation.x = Math.PI / 2;
    pedunculo.position.z = 0.25;
    cola.add(pedunculo);
    for (const l of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 4), suyo);
      f.scale.set(1, 1, 0.25);
      f.rotation.set(Math.PI / 2, 0, l * 1.15);
      f.position.set(l * 0.24, 0, 0.6);
      cola.add(f);
    }
    const ojoMat = new THREE.MeshBasicMaterial({ color: '#111' });
    for (const l of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), ojoMat);
      o.position.set(l * 0.3, 0.06, -0.72);
      cuerpo.add(o);
    }
    // pañoleta del color del jugador para distinguirlo
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.06, 8, 24), suyo);
    collar.position.z = -0.45;
    collar.scale.set(1, 0.95, 1);
    cuerpo.add(tronco, vientre, hocico, aleta, ...pecho, cola, collar);
    cuerpo.traverse((o) => o.isMesh && (o.castShadow = true));
    g.scale.setScalar(1.35);
    this.escena.add(g);
    return { g, cuerpo, cola };
  }

  nuevoJugador() {
    return { dist: 0, vel: 0, alto: 0, vy: 0, aire: false, pedido: 0, aturdido: 0, turbo: 0, aros: 0, peces: 0, victorias: 0, racha: 0, lugar: 0, llego: false, m: null };
  }

  alEntrar(j) {
    j.m = this.crearDelfin(j.color);
    // si entra a mitad de carrera, arranca junto al último
    const otros = this.activos().filter((o) => o !== j);
    if (otros.length && this.carrera) j.dist = Math.min(...otros.map((o) => o.dist));
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m.g);
    super.quitar(token);
  }

  alMensaje(j, m) {
    if (m.t === 'salto') j.pedido = 0.3; // se guarda un momento por si llega justo antes de caer
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) if ((k + i++ * 7) % 22 === 0) j.pedido = 0.15;
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.numero = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, aros: 0, peces: 0, victorias: 0, racha: 0 });
    this.nuevaCarrera();
  }

  // ---------- carrera ----------
  carriles() {
    const lista = this.activos();
    const n = Math.max(1, lista.length);
    const sep = Math.min(2.6, 15 / n);
    return { lista, n, sep, x: (i) => (i - (n - 1) / 2) * sep };
  }

  xDe(j) {
    const c = this.carriles();
    return c.x(Math.max(0, c.lista.indexOf(j)));
  }

  nuevaCarrera() {
    this.numero++;
    for (const o of this.obstaculos) this.escena.remove(o.m);
    this.obstaculos = [];
    this.carrera = { cuenta: 3, llegados: 0, fin: 0 };
    for (const j of this.jugadores.values()) Object.assign(j, { dist: 0, vel: 0, alto: 0, vy: 0, aire: false, aturdido: 0, turbo: 0, llego: false, lugar: 0 });
    let d = 28;
    while (d < LARGO - 15) {
      const r = Math.random();
      if (r < 0.45) this.obstaculos.push({ d, tipo: 'aro' });
      else if (r < 0.85) this.obstaculos.push({ d, tipo: 'tronco' });
      else {
        this.obstaculos.push({ d, tipo: 'aro' });
        this.obstaculos.push({ d: d + 1.2, tipo: 'tronco' });
      }
      if (Math.random() < 0.45) this.obstaculos.push({ d: d + azar(5, 7), tipo: 'pez', alto: azar(1.6, 2.6), tomados: new Set() });
      d += azar(13, 20) * this.dif.hueco;
    }
    this.armarObstaculos();
    this.armarMeta();
  }

  // Cada obstáculo cruza todos los carriles; se rehace si cambia el número de jugadores.
  armarObstaculos() {
    const { n, sep } = this.carriles();
    this.nCarriles = n;
    const xs = [...Array(n).keys()].map((i) => (i - (n - 1) / 2) * sep);
    const escala = Math.min(1, sep / 2.2);
    for (const o of this.obstaculos) {
      if (o.m) this.escena.remove(o.m);
      const g = new THREE.Group();
      xs.forEach((x, i) => {
        if (o.tipo === 'tronco') {
          const t = new THREE.Mesh(this.geoTronco, this.matTronco);
          t.scale.set(escala, 1, 1);
          t.position.set(x, 0.12, 0);
          t.castShadow = true;
          g.add(t);
        } else if (o.tipo === 'aro') {
          const a = new THREE.Mesh(this.geoAro, new THREE.MeshStandardMaterial({ color: ['#ff5a8a', '#ffb020', '#3cd0ff', '#7cff6a'][i % 4], roughness: 0.3, emissive: '#331100', emissiveIntensity: 0.2 }));
          a.position.set(x, ARO_Y, 0);
          a.scale.setScalar(Math.max(0.75, escala));
          a.userData.aro = i;
          g.add(a);
          const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, ARO_Y + 0.3), this.matTronco);
          palo.position.set(x + ARO_R * Math.max(0.75, escala) + 0.05, (ARO_Y + 0.3) / 2 - 0.3, 0);
          g.add(palo);
        } else {
          const p = new THREE.Mesh(this.geoPez, this.matPez);
          p.position.set(x, o.alto, 0);
          p.userData.pez = i;
          g.add(p);
        }
      });
      g.position.z = -o.d;
      o.m = g;
      this.escena.add(g);
    }
  }

  armarMeta() {
    const { n, sep } = this.carriles();
    for (const h of [...this.meta.children]) this.meta.remove(h);
    const ancho = n * sep + 2;
    for (const l of [-1, 1]) {
      const pilar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 5.5, 14), this.arcoMat);
      pilar.position.set((l * ancho) / 2, 2.6, 0);
      this.meta.add(pilar);
    }
    const banda = new THREE.Mesh(
      new THREE.BoxGeometry(ancho + 1, 1.1, 0.4),
      new THREE.MeshStandardMaterial({
        map: texturaCanvas(512, 64, (c, w, h) => {
          for (let i = 0; i < 32; i++) {
            c.fillStyle = (i + (i > 15 ? 1 : 0)) % 2 ? '#ffffff' : '#1d1a2b';
            c.fillRect((i % 16) * (w / 16), i > 15 ? h / 2 : 0, w / 16, h / 2);
          }
          c.fillStyle = '#ff4f7b';
          c.fillRect(w * 0.3, 0, w * 0.4, h);
          c.fillStyle = '#ffffff';
          c.font = '900 44px Nunito, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('META', w / 2, h / 2 + 2);
        }),
      }),
    );
    banda.position.y = 5.4;
    const linea = new THREE.Mesh(new THREE.BoxGeometry(ancho, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    linea.position.y = 0.05;
    this.meta.add(banda, linea);
    this.meta.position.z = -LARGO;
  }

  // ---------- ciclo ----------
  actualizar(dt) {
    this.actualizarComun(dt);
    const { lista, n } = this.carriles();
    if (n !== this.nCarriles && this.carrera) {
      this.armarObstaculos();
      this.armarMeta();
    }
    const c = this.carrera;
    if (this.jugando && c) {
      if (c.cuenta > -1) {
        const antes = Math.ceil(c.cuenta);
        c.cuenta -= dt;
        if (antes > 0 && Math.ceil(c.cuenta) !== antes) this.sonido.tono(c.cuenta <= 0 ? 880 : 520, 0.18, { tipo: 'square', vol: 0.06 });
      }
      if (c.fin > 0) {
        c.fin -= dt;
        if (c.fin <= 0) this.nuevaCarrera();
      }
    }
    const corriendo = this.jugando && c && c.cuenta <= 0;
    for (const j of this.jugadores.values()) {
      j.pedido = Math.max(0, j.pedido - dt);
      j.aturdido = Math.max(0, j.aturdido - dt);
      j.turbo = Math.max(0, j.turbo - dt * 0.6);
      if (j.pedido > 0 && !j.aire && this.jugando && !j.llego) {
        j.aire = true;
        j.vy = V0;
        j.pedido = 0;
        this.sonido.salto();
        if (j.m) this.salpicar(j, 14);
      }
      if (j.aire) {
        j.vy -= G * dt;
        j.alto += j.vy * dt;
        if (j.alto <= 0) {
          j.alto = 0;
          j.vy = 0;
          j.aire = false;
          if (j.m) this.salpicar(j, 22);
          this.sonido.ruido(0.25, { frec: 700, vol: 0.06 });
        }
      }
      const meta = !corriendo ? 0 : j.llego ? 3 : j.aturdido > 0 ? 3.5 : this.dif.vel + j.turbo * 6;
      j.vel += (meta - j.vel) * Math.min(1, dt * (j.aturdido > 0 ? 6 : 2));
      const antes = j.dist;
      if (j.activo) j.dist += j.vel * dt;
      if (corriendo && j.activo && !j.llego) this.revisar(j, antes);
    }
    this.moverDelfines(dt, lista);
    this.animarMundo(dt);
    this.moverCamara(dt, lista);
  }

  revisar(j, antes) {
    for (const o of this.obstaculos) {
      if (!(antes < o.d && j.dist >= o.d)) continue;
      const i = this.carriles().lista.indexOf(j);
      if (o.tipo === 'tronco') {
        if (j.alto < 0.7 && j.aturdido <= 0) this.chocar(j);
      } else if (o.tipo === 'aro') {
        if (j.alto > ARO_Y - ARO_R + 0.25 && j.alto < ARO_Y + ARO_R + 0.4) {
          j.aros++;
          j.racha++;
          j.turbo = 1;
          const pts = 150 + Math.min(4, Math.floor(j.racha / 3)) * 50;
          this.sumar(j, pts, null, null, 'aro', { racha: j.racha });
          this.texto3D(new THREE.Vector3(this.xDe(j), ARO_Y + 1.2, -o.d), `+${pts}`, j.color, 0.9);
          this.chispas3d.emitir(new THREE.Vector3(this.xDe(j), ARO_Y, -o.d), '#ffe27a', 18, { vel: 3, vida: 0.6, tam: 0.07, grav: 2, brillo: 2 });
          this.sonido.aro(j.racha);
          if (o.m) o.m.children.forEach((a) => a.userData.aro === i && (a.userData.brillo = 0.6));
        } else j.racha = 0;
      } else if (o.tipo === 'pez' && !o.tomados.has(j.token) && Math.abs(j.alto + 0.2 - o.alto) < 0.9) {
        o.tomados.add(j.token);
        j.peces++;
        this.sumar(j, 50, null, null, 'bueno');
        this.texto3D(new THREE.Vector3(this.xDe(j), o.alto + 0.8, -o.d), '+50 🐟', '#ffcf3a', 0.8);
        this.sonido.moneda(j.peces % 8);
        if (o.m) o.m.children.forEach((p) => p.userData.pez === i && (p.visible = false));
      }
    }
    if (j.dist >= LARGO) this.llegar(j);
  }

  chocar(j) {
    j.aturdido = 1.1;
    j.racha = 0;
    this.temblor = 0.3;
    this.sonido.golpe();
    this.salpicar(j, 26);
    this.texto3D(new THREE.Vector3(this.xDe(j), 1.8, -j.dist), '¡PUM!', '#ff6a5a', 0.8);
    this.avisar(j, 'caida');
  }

  llegar(j) {
    const c = this.carrera;
    j.llego = true;
    j.lugar = ++c.llegados;
    const pts = PREMIOS[Math.min(PREMIOS.length - 1, j.lugar - 1)];
    if (j.lugar === 1) {
      j.victorias++;
      c.fin = 7;
      this.sonido.moneda(0);
      this.sonido.moneda(4);
      this.sonido.moneda(7);
    }
    this.sumar(j, pts, null, null, 'bueno', { fuerte: j.lugar === 1 });
    this.texto3D(new THREE.Vector3(this.xDe(j), 3.2, -LARGO), `#${j.lugar} +${pts}`, j.color, 1.6, Math.round(this.h * 0.05));
    for (const col of ['#ffe27a', j.color, '#ffffff']) this.chispas3d.emitir(new THREE.Vector3(this.xDe(j), 3, -LARGO), col, 20, { vel: 5, vida: 1.2, tam: 0.1, grav: 5, arriba: 3, brillo: 2 });
    if (c.llegados >= this.activos().length) c.fin = Math.min(c.fin || 2.5, 2.5);
  }

  salpicar(j, n) {
    const p = new THREE.Vector3(this.xDe(j), 0.1, -j.dist);
    this.chispas3d.emitir(p, '#e6f7ff', n, { vel: 2.6, vida: 0.6, tam: 0.07, grav: 9, arriba: 2.2, brillo: 1 });
  }

  moverDelfines(dt, lista) {
    for (const j of this.jugadores.values()) {
      if (!j.m) continue;
      const m = j.m;
      m.g.visible = j.activo;
      if (!j.activo) continue;
      const x = this.xDe(j);
      m.g.position.x += (x - m.g.position.x) * Math.min(1, dt * 5);
      m.g.position.z = -j.dist;
      const t = this.reloj * 5 + lista.indexOf(j);
      // nadando: sube y baja asomando el lomo; en el aire: se inclina según la velocidad vertical
      const ola = j.aire ? 0 : Math.sin(t) * 0.12 - 0.12;
      m.g.position.y = j.alto + ola;
      const objetivo = j.aire ? Math.atan2(j.vy, Math.max(4, j.vel)) * 0.9 : Math.cos(t) * 0.12;
      m.cuerpo.rotation.x += (objetivo - m.cuerpo.rotation.x) * Math.min(1, dt * 10);
      m.cuerpo.rotation.z = j.aturdido > 0 ? Math.sin(this.reloj * 16) * 0.5 : 0;
      m.cola.rotation.x = Math.sin(this.reloj * (j.aire ? 6 : 12)) * 0.35;
      if (!j.aire && j.vel > 4 && Math.random() < dt * 8) {
        this.chispas3d.emitir(new THREE.Vector3(x + azar(-0.3, 0.3), 0.05, -j.dist + 0.9), '#ffffff', 1, { vel: 0.6, vida: 0.5, tam: 0.06, grav: 2, arriba: 0.6, brillo: 0.8 });
      }
    }
  }

  animarMundo(dt) {
    for (const o of this.obstaculos) {
      if (!o.m) continue;
      for (const p of o.m.children) {
        if (o.tipo === 'tronco') p.position.y = 0.1 + Math.sin(this.reloj * 2 + o.d) * 0.05;
        if (p.userData.pez != null) {
          p.rotation.y += dt * 3;
          p.position.y = o.alto + Math.sin(this.reloj * 3 + o.d) * 0.12;
        }
        if (p.userData.aro != null && p.userData.brillo) {
          p.userData.brillo = Math.max(0, p.userData.brillo - dt);
          p.material.emissiveIntensity = 0.2 + p.userData.brillo * 3;
        }
      }
    }
  }

  moverCamara(dt, lista) {
    const ds = lista.length ? lista.map((j) => j.dist) : [0];
    const ultimo = Math.min(...ds);
    const primero = Math.max(...ds);
    const tramo = Math.min(30, primero - ultimo);
    const { n, sep } = this.carriles();
    const ancho = (n - 1) * sep + 3;
    const estrecho = Math.max(1, 1.5 / Math.max(0.4, this.camara.aspect));
    const atras = (6 + ancho * 0.35 + tramo * 0.25) * estrecho;
    const z = -ultimo + atras;
    this.camZ += (z - this.camZ) * Math.min(1, dt * 4);
    if (Math.abs(z - this.camZ) > 40) this.camZ = z;
    const alto = 3.2 + atras * 0.28;
    this.camara.position.set(0, alto, this.camZ);
    this.camara.lookAt(0, 0.8, this.camZ - atras - 10 - tramo * 0.5);
    // el mar, el sol y las islas acompañan a la cámara
    this.mar.position.set(0, 0, this.camZ - 150);
    this.texAgua.offset.set(0, (this.camZ - 150) / 10);
    this.texAgua.offset.y += Math.sin(this.reloj * 0.4) * 0.02;
    this.islas.position.z = this.camZ;
    this.sol.position.set(-12, 25, this.camZ - 20);
    this.sol.target.position.set(0, 0, this.camZ - 30);
    // boyas de los carriles
    const m = new THREE.Matrix4();
    let k = 0;
    const base = Math.floor(this.camZ / 4) * 4;
    for (let s = 0; s <= n && n > 1; s++) {
      const x = (s - n / 2) * sep;
      for (let i = 0; i < 26; i++) {
        const zb = base - 4 - i * 4;
        m.makeTranslation(x, 0.05 + Math.sin(this.reloj * 2 + zb) * 0.04, zb);
        this.boyas.setMatrixAt(k++, m);
      }
    }
    this.boyas.count = k;
    this.boyas.instanceMatrix.needsUpdate = true;
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    const lista = this.activos();
    const orden = [...lista].sort((a, b) => (a.llego && b.llego ? a.lugar - b.lugar : b.dist - a.dist));
    for (const j of lista) {
      if (!j.m) continue;
      const p = this.aPantalla(j.m.g.position.clone().setY(j.alto + 1.2));
      const lugar = orden.indexOf(j) + 1;
      pastilla(c, p.x, limitar(p.y, fs * 3, h - fs * 2), `${lugar}º ${j.nombre}`, { tam: fs, alinear: 'center', fondo: j.color, color: '#fffaf0' });
    }
    const car = this.carrera;
    if (car && this.jugando && car.cuenta > -0.6) {
      const txt = car.cuenta > 0 ? String(Math.ceil(car.cuenta)) : '¡YA!';
      rotulo(c, txt, w / 2, h * 0.35, { tam: Math.round(h * 0.14), color: '#ffe27a' });
    }
    if (car && car.fin > 0) {
      const ganador = orden.find((j) => j.lugar === 1);
      if (ganador) rotulo(c, `¡GANA ${ganador.nombre.toUpperCase()}!`, w / 2, h * 0.22, { tam: Math.round(h * 0.065), color: ganador.color });
    }
    const lider = orden[0];
    const falta = lider ? Math.max(0, Math.round(LARGO - lider.dist)) : LARGO;
    hud(c, w, h, [`🐬 CARRERA ${this.numero}`, `🏁 ${falta} m`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  detalle(j) {
    return `${j.victorias} ${j.victorias === 1 ? 'carrera ganada' : 'carreras ganadas'} · ${j.aros} aros`;
  }

  extra(j) {
    return j.victorias ? `🏆 ${j.victorias}` : '';
  }

  destruir() {
    for (const g of [this.geoTronco, this.geoAro, this.geoPez, this.geoGota]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'delfines',
  nombre: 'Carrera de Delfines',
  color: '#1f8fc4',
  resumen: 'Salta moviendo el celular: pasa por los aros y gana la carrera.',
  como: 'Levanta el celular de golpe (o toca ¡SALTA!) para que tu delfín salte. Pasa por los aros para ir más rápido, salta los troncos para no chocar y atrapa los peces dorados. ¡El primero en llegar a la meta gana!',
  control: { tipo: 'salto', boton: '🐬 ¡SALTA!' },
  crear: (canvas, audio) => new CarreraDelfines(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 128, melodia: [76, null, 79, 81, null, 79, 76, null, 74, null, 76, 79, null, 76, 72, null], bajo: [45, null, 52, null, 48, null, 50, null], timbre: 'triangle', vol: 0.025 }),
};
