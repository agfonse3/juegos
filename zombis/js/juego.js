import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, halo, fondoEstrellado } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo, barra } from '../../comun/dibujo.js?v=3';

const BALAS = 8;
const CASA = 100;
const LEJOS = 30;
const TIPOS = {
  comun: { vida: 2, vel: 0.07, puntos: 100, piel: '#7fae5a', ropa: ['#6b4a8a', '#3f6f8f', '#8a4a3a', '#5a5a3a'], tam: 1, dano: 10 },
  corredor: { vida: 1, vel: 0.13, puntos: 150, piel: '#a3c46a', ropa: ['#c0392b', '#d35400'], tam: 0.92, dano: 8 },
  grande: { vida: 6, vel: 0.045, puntos: 400, piel: '#5f8a4a', ropa: ['#2c3e50', '#4a3a2a'], tam: 1.45, dano: 25 },
};
export const DIFICULTADES = {
  facil: { vel: 0.75, cantidad: 0.8, grandes: 0.03 },
  normal: { vel: 1, cantidad: 1, grandes: 0.07 },
  dificil: { vel: 1.3, cantidad: 1.3, grandes: 0.12 },
};

const mundoZ = (z) => -2.5 - z * LEJOS;
const mundoX = (x, z) => x * (1.6 + z * 10);

function texturaPasto() {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = '#1f2b1c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const t = Math.random();
      c.fillStyle = t < 0.5 ? '#2a3a24' : t < 0.8 ? '#18221a' : '#33452a';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2 + Math.random() * 5);
    }
  }, { repetir: [30, 30] });
}

function texturaTierra() {
  return texturaCanvas(256, 512, (c, w, h) => {
    c.fillStyle = '#3e3226';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#4b3d2e' : '#2f261d';
      c.beginPath();
      c.arc(Math.random() * w, Math.random() * h, Math.random() * 3, 0, Math.PI * 2);
      c.fill();
    }
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(31,43,28,1)');
    g.addColorStop(0.18, 'rgba(31,43,28,0)');
    g.addColorStop(0.82, 'rgba(31,43,28,0)');
    g.addColorStop(1, 'rgba(31,43,28,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }, { repetir: [1, 8] });
}

function texturaNiebla() {
  return texturaCanvas(256, 128, (c, w, h) => {
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w;
      const y = h * 0.5 + (Math.random() - 0.5) * h * 0.4;
      const r = 20 + Math.random() * 40;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.globalCompositeOperation = 'destination-in';
    const m = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    c.setTransform(1, 0, 0, h / w, 0, 0);
    c.fillStyle = m;
    c.fillRect(0, 0, w, w);
  });
}

export class JuegoZombis extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { brillo: { fuerza: 0.75, radio: 0.45, umbral: 0.82 }, fov: 60 });
    this.zombis = [];
    this.disparos = [];
    this.dif = DIFICULTADES.normal;
    this.casa = CASA;
    this.oleada = 0;
    this.porSalir = 0;
    this.proximo = 0;
    this.pausa = 0;
    this.rojo = 0;
    this.fogonazo = 0;
    this.cartel = null;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#05030c');
      g.addColorStop(0.55, '#1c1235');
      g.addColorStop(0.75, '#3a2150');
      g.addColorStop(1, '#1a1030');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.fog = new THREE.FogExp2('#1d1330', 0.022);
    this.camara.position.set(0, 2.3, 2.6);
    this.camara.lookAt(0, 0.9, -16);

    e.add(new THREE.HemisphereLight('#7a6ab8', '#14200f', 1.1));
    const luna = new THREE.DirectionalLight('#a8b8ff', 2.4);
    luna.position.set(12, 20, -30);
    luna.target.position.set(0, 0, -15);
    luna.castShadow = true;
    luna.shadow.mapSize.set(2048, 2048);
    Object.assign(luna.shadow.camera, { left: -22, right: 22, top: 30, bottom: -30, near: 1, far: 80 });
    luna.shadow.bias = -0.0008;
    e.add(luna, luna.target);

    const disco = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 16), neon('#fff3cf', 1.6, { fog: false }));
    disco.position.set(34, 40, -90);
    e.add(disco);
    const h = halo('#c8b8ff', 30, 0.45);
    h.material.fog = false;
    h.position.copy(disco.position);
    e.add(h);
    const estrellas = fondoEstrellado(e, { n: 700, radio: 120, tam: 0.35, mitad: true });
    estrellas.material.fog = false;

    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: texturaPasto(), roughness: 1 }));
    suelo.rotation.x = -Math.PI / 2;
    suelo.position.z = -60;
    suelo.receiveShadow = true;
    suelo.name = 'suelo';
    e.add(suelo);
    this.suelo = suelo;
    const camino = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 60), new THREE.MeshStandardMaterial({ map: texturaTierra(), roughness: 1 }));
    camino.rotation.x = -Math.PI / 2;
    camino.position.set(0, 0.01, -30);
    camino.receiveShadow = true;
    e.add(camino);

    this.armarCementerio();
    this.armarPorche();

    this.nieblas = [];
    const tn = texturaNiebla();
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 6), new THREE.MeshBasicMaterial({ map: tn, transparent: true, opacity: 0.3, depthWrite: false, color: '#b9a8e0' }));
      m.position.set(azar(-15, 15), 0.6 + azar(0, 0.8), -8 - i * 4.5);
      m.userData.vel = azar(0.3, 0.8) * (i % 2 ? 1 : -1);
      e.add(m);
      this.nieblas.push(m);
    }

    this.luzDisparo = new THREE.PointLight('#ffd27a', 0, 14, 1.5);
    this.luzDisparo.position.set(0, 1.6, 0.5);
    e.add(this.luzDisparo);
  }

  armarCementerio() {
    const e = this.escena;
    const piedra = new THREE.MeshStandardMaterial({ color: '#6d6a78', roughness: 0.95 });
    const piedraOscura = new THREE.MeshStandardMaterial({ color: '#4a4757', roughness: 1 });
    const madera = new THREE.MeshStandardMaterial({ color: '#2a1d18', roughness: 1 });
    for (let i = 0; i < 46; i++) {
      let x = azar(-18, 18);
      if (Math.abs(x) < 3.2) x += Math.sign(x || 1) * 3.2;
      const z = azar(-5, -48);
      const t = Math.random();
      const g = new THREE.Group();
      const mat = Math.random() < 0.5 ? piedra : piedraOscura;
      if (t < 0.55) {
        const alto = azar(0.7, 1.2);
        g.add(caja(0.65, alto, 0.16, mat, { y: alto / 2 }));
        const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.325, 0.16, 16, 1, false, 0, Math.PI), mat);
        tapa.rotation.set(Math.PI / 2, Math.PI / 2, 0);
        tapa.rotation.order = 'YXZ';
        tapa.position.y = alto;
        tapa.castShadow = true;
        g.add(tapa);
      } else if (t < 0.8) {
        g.add(caja(0.14, 1.3, 0.14, mat, { y: 0.65 }));
        g.add(caja(0.65, 0.14, 0.14, mat, { y: 0.95 }));
      } else {
        g.add(caja(0.9, 0.5, 1.6, mat, { y: 0.25 }));
        g.add(caja(0.6, 0.8, 0.14, mat, { y: 0.8, z: -0.7 }));
      }
      g.position.set(x, 0, z);
      g.rotation.set(azar(-0.12, 0.12), azar(-0.3, 0.3), azar(-0.12, 0.12));
      e.add(g);
    }
    // árboles secos
    for (let i = 0; i < 9; i++) {
      const lado = i % 2 ? 1 : -1;
      const g = new THREE.Group();
      const alto = azar(4, 7);
      const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, alto, 7), madera);
      tronco.position.y = alto / 2;
      tronco.castShadow = true;
      g.add(tronco);
      for (let k = 0; k < 5; k++) {
        const largo = azar(1.2, 2.6);
        const rama = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.1, largo, 5), madera);
        rama.geometry.translate(0, largo / 2, 0);
        rama.position.y = alto * azar(0.45, 0.95);
        rama.rotation.set(azar(-0.5, 0.5), azar(0, 6), (k % 2 ? 1 : -1) * azar(0.5, 1.1));
        rama.castShadow = true;
        g.add(rama);
      }
      g.position.set(lado * azar(7, 20), 0, azar(-8, -50));
      e.add(g);
    }
    // reja del fondo y mausoleo
    const hierro = new THREE.MeshStandardMaterial({ color: '#15121c', roughness: 0.6, metalness: 0.7 });
    for (let x = -24; x <= 24; x += 0.5) {
      if (Math.abs(x) < 2.4) continue;
      e.add(caja(0.06, 2, 0.06, hierro, { x, y: 1, z: -50, recibe: false }));
    }
    e.add(caja(21.6, 0.08, 0.08, hierro, { x: -13.2, y: 1.8, z: -50 }));
    e.add(caja(21.6, 0.08, 0.08, hierro, { x: 13.2, y: 1.8, z: -50 }));
    const mau = new THREE.Group();
    mau.add(caja(5, 3.6, 4, piedraOscura, { y: 1.8 }));
    const techo = new THREE.Mesh(new THREE.CylinderGeometry(0, 3.8, 1.6, 4), piedra);
    techo.rotation.y = Math.PI / 4;
    techo.position.y = 4.4;
    techo.castShadow = true;
    mau.add(techo);
    mau.add(caja(1.4, 2.2, 0.1, new THREE.MeshStandardMaterial({ color: '#0d0a12' }), { y: 1.1, z: 2.02 }));
    const vela = new THREE.PointLight('#7dff9a', 6, 8, 1.6);
    vela.position.set(0, 1.4, 2.6);
    mau.add(vela);
    mau.position.set(-12, 0, -36);
    mau.rotation.y = 0.5;
    e.add(mau);
  }

  armarPorche() {
    const e = this.escena;
    const madera = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.85 });
    const oscura = new THREE.MeshStandardMaterial({ color: '#3b2616', roughness: 0.9 });
    e.add(caja(14, 0.3, 3, oscura, { y: 0.15, z: 1.0 }));
    for (let x = -6.5; x <= 6.5; x += 0.6) e.add(caja(0.08, 0.8, 0.08, madera, { x, y: 0.7, z: -0.4 }));
    e.add(caja(14, 0.1, 0.14, madera, { y: 1.12, z: -0.4 }));
    e.add(caja(14, 0.07, 0.1, madera, { y: 0.4, z: -0.4 }));
    this.faroles = [];
    for (const lado of [-1, 1]) {
      e.add(caja(0.2, 2.6, 0.2, oscura, { x: lado * 4.2, y: 1.3, z: -0.4 }));
      const vidrio = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), neon('#ffb347', 2.2));
      vidrio.position.set(lado * 4.2, 2.75, -0.4);
      e.add(vidrio);
      const luz = new THREE.PointLight('#ff9a3c', 10, 16, 1.6);
      luz.position.set(lado * 4.2, 2.7, -0.8);
      e.add(luz);
      const h = halo('#ffb347', 2.2, 0.8);
      h.position.copy(vidrio.position);
      e.add(h);
      this.faroles.push(luz);
    }
  }

  crearZombi(tipo) {
    const g = new THREE.Group();
    const piel = new THREE.MeshStandardMaterial({ color: tipo.piel, roughness: 0.8, flatShading: true });
    const ropa = new THREE.MeshStandardMaterial({ color: tipo.ropa[(Math.random() * tipo.ropa.length) | 0], roughness: 0.95 });
    const pantalon = new THREE.MeshStandardMaterial({ color: ['#2d2a3a', '#3a3224', '#23303a'][(Math.random() * 3) | 0], roughness: 1 });
    const parte = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    };
    const pivote = (x, y) => {
      const p = new THREE.Group();
      p.position.set(x, y, 0);
      g.add(p);
      return p;
    };
    const piernas = [-1, 1].map((l) => {
      const p = pivote(l * 0.12, 0.9);
      p.add(parte(new THREE.BoxGeometry(0.17, 0.9, 0.19), pantalon, 0, -0.45, 0));
      p.add(parte(new THREE.BoxGeometry(0.19, 0.1, 0.28), pantalon, 0, -0.86, 0.05));
      return p;
    });
    const torso = parte(new THREE.BoxGeometry(0.52, 0.64, 0.3), ropa, 0, 1.22, 0);
    torso.rotation.z = azar(-0.08, 0.08);
    g.add(torso);
    const brazos = [-1, 1].map((l) => {
      const p = pivote(l * 0.34, 1.48);
      p.add(parte(new THREE.BoxGeometry(0.14, 0.4, 0.14), ropa, 0, -0.18, 0));
      p.add(parte(new THREE.BoxGeometry(0.12, 0.34, 0.12), piel, 0, -0.52, 0));
      return p;
    });
    const cabeza = new THREE.Group();
    cabeza.position.set(0, 1.74, 0.02);
    cabeza.add(parte(new THREE.BoxGeometry(0.34, 0.36, 0.34), piel, 0, 0, 0));
    const ojo = neon(tipo === TIPOS.corredor ? '#ff5a3c' : '#d8ff4a', 3);
    for (const l of [-1, 1]) cabeza.add(parte(new THREE.BoxGeometry(0.07, 0.05, 0.02), ojo, l * 0.08, 0.04, 0.175));
    cabeza.add(parte(new THREE.BoxGeometry(0.16, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: '#1a0a0a' }), 0, -0.09, 0.175));
    g.add(cabeza);
    const golpeCabeza = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), new THREE.MeshBasicMaterial());
    golpeCabeza.visible = false;
    golpeCabeza.userData.cabeza = true;
    cabeza.add(golpeCabeza);
    const golpeCuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.55, 0.45), new THREE.MeshBasicMaterial());
    golpeCuerpo.visible = false;
    golpeCuerpo.position.y = 0.78;
    g.add(golpeCuerpo);
    g.scale.setScalar(tipo.tam * 1.15);
    g.rotation.order = 'YXZ';
    this.escena.add(g);
    return { g, piernas, brazos, cabeza, torso, mats: [piel, ropa, pantalon], golpes: [golpeCabeza, golpeCuerpo] };
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    for (const zb of this.zombis) this.borrarZombi(zb);
    this.zombis = [];
    this.disparos = [];
    this.casa = CASA;
    this.oleada = 0;
    this.porSalir = 0;
    this.pausa = 1.5;
    this.cartel = null;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, bajas: 0, cabezas: 0, tiros: 0, balas: BALAS, recargando: 0 });
  }

  nuevoJugador() {
    return { bajas: 0, cabezas: 0, tiros: 0, balas: BALAS, recargando: 0, ultimo: 0 };
  }

  aMira(x, y) {
    return { x: limitar(this.w / 2 + x * this.w * 0.5, 0, this.w), y: limitar(this.h * 0.55 - y * this.h * 0.5, 0, this.h) };
  }

  alMensaje(j, m) {
    if (m.t === 'disparo') this.disparar(j, Number(m.x) || 0, Number(m.y) || 0);
    else if (m.t === 'recargar') this.recargar(j);
  }

  recargar(j) {
    if (j.recargando > 0 || j.balas === BALAS) return;
    j.recargando = 0.9;
    this.sonido.recarga();
  }

  disparar(j, x, y) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 180 || j.recargando > 0) return;
    j.ultimo = ahora;
    if (j.balas <= 0) {
      this.sonido.click();
      this.avisar(j, 'vacio', { balas: 0 });
      return;
    }
    j.balas--;
    j.tiros++;
    const p = this.aMira(x, y);
    this.disparos.push({ x: p.x, y: p.y, vida: 0.25, color: j.color });
    this.fogonazo = 0.09;
    this.sonido.disparo();
    this.escena.updateMatrixWorld();
    this.camara.updateMatrixWorld();
    const rayo = this.rayo(p.x, p.y);
    const vivos = this.zombis.filter((z) => z.vida > 0 && z.sube >= 0.6);
    const objetivos = vivos.flatMap((z) => z.m.golpes);
    const hits = rayo.intersectObjects(objetivos, false);
    if (hits.length) {
      const hit = hits[0];
      const zb = vivos.find((z) => z.m.golpes.includes(hit.object));
      const cabeza = !!hit.object.userData.cabeza;
      this.acertar(j, zb, cabeza, hit.point);
      return;
    }
    const suelo = rayo.intersectObject(this.suelo, false)[0];
    if (suelo) this.chispas3d.emitir(suelo.point, '#6b5a44', 8, { vel: 1.6, vida: 0.5, tam: 0.06, grav: 6, arriba: 1.2, brillo: 1 });
    this.avisar(j, 'fallo', { balas: j.balas });
  }

  acertar(j, zb, cabeza, punto) {
    zb.vida -= cabeza ? 2 : 1;
    zb.golpe = 0.15;
    zb.z += 0.012;
    this.chispas3d.emitir(punto, '#8a0f1c', cabeza ? 26 : 14, { vel: 2.6, vida: 0.7, tam: 0.07, grav: 9, arriba: 0.6, brillo: 1 });
    this.chispas3d.emitir(punto, '#4fbf3a', 6, { vel: 2, vida: 0.5, tam: 0.05, grav: 9, brillo: 1 });
    let pts = 10;
    const arriba = punto.clone().add(new THREE.Vector3(0, 0.5, 0));
    if (zb.vida <= 0) {
      pts = zb.tipo.puntos * (cabeza ? 1.5 : 1);
      j.bajas++;
      if (cabeza) j.cabezas++;
      zb.muerte = 0;
      zb.caeHacia = Math.random() < 0.5 ? -1 : 1;
      this.texto3D(arriba, cabeza ? `¡A LA CABEZA! +${pts}` : `+${pts}`, j.color, 1);
      this.sonido.tono(160, 0.35, { tipo: 'sawtooth', vol: 0.08, hasta: 60 });
      if (cabeza) zb.m.cabeza.visible = false;
    } else if (cabeza) {
      this.texto3D(arriba, '¡cabeza!', '#ffffff', 0.5);
    }
    j.puntos += pts;
    this.sonido.impacto();
    this.avisar(j, 'acierto', { grande: zb.vida <= 0, balas: j.balas });
  }

  detalle(j) {
    return `${j.bajas} zombis · ${j.cabezas} a la cabeza · ${j.tiros ? Math.round(((j.bajas + j.cabezas) / j.tiros) * 100) : 0}% puntería`;
  }

  terminado() {
    return this.casa <= 0 ? '🏚️ ¡Los zombis entraron a la casa!' : false;
  }

  nuevaOleada() {
    this.oleada++;
    const jugadores = Math.max(1, this.activos().length);
    this.porSalir = Math.round((4 + this.oleada * 2 + (jugadores - 1) * 2) * this.dif.cantidad);
    this.proximo = 0.5;
    this.cartel = { texto: `OLEADA ${this.oleada}`, vida: 2 };
    this.sonido.tono(110, 0.8, { tipo: 'sawtooth', vol: 0.1, hasta: 70 });
  }

  nuevoZombi() {
    const r = Math.random();
    const grande = this.oleada >= 2 && r < this.dif.grandes + this.oleada * 0.01;
    const corredor = !grande && this.oleada >= 2 && r < 0.25 + this.oleada * 0.02;
    const tipo = grande ? TIPOS.grande : corredor ? TIPOS.corredor : TIPOS.comun;
    const zb = {
      tipo,
      x: azar(-0.85, 0.85),
      z: azar(0.82, 1),
      vida: tipo.vida,
      paso: Math.random() * 6,
      vel: tipo.vel * this.dif.vel * (1 + this.oleada * 0.04) * azar(0.85, 1.15),
      deriva: azar(-0.05, 0.05),
      golpe: 0,
      muerte: -1,
      sube: 0,
      m: this.crearZombi(tipo),
    };
    this.zombis.push(zb);
    this.colocar(zb);
    this.chispas3d.emitir(zb.m.g.position.clone().setY(0.1), '#4b3d2e', 18, { vel: 2, vida: 0.8, tam: 0.1, grav: 8, arriba: 1.5, brillo: 1 });
  }

  colocar(zb) {
    const g = zb.m.g;
    g.position.set(mundoX(zb.x, zb.z), 0, mundoZ(zb.z));
    g.lookAt(this.camara.position.x, 0, this.camara.position.z);
  }

  borrarZombi(zb) {
    this.escena.remove(zb.m.g);
    zb.m.g.traverse((o) => o.geometry && o.geometry.dispose());
    for (const m of zb.m.mats) m.dispose();
  }

  demo(k) {
    if (k === 0) {
      this.oleada = 2;
      for (let i = 0; i < 6; i++) this.nuevoZombi();
      this.zombis.forEach((z, i) => {
        z.z = 0.25 + i * 0.12;
        z.x = (i % 2 ? 1 : -1) * (0.2 + i * 0.1);
        z.sube = 1;
      });
    }
    let i = 0;
    for (const j of this.jugadores.values()) {
      j.x = i ? 0.35 : -0.25;
      j.y = i++ ? 0.1 : -0.05;
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 25);
    for (const j of this.jugadores.values()) {
      if (j.recargando > 0) {
        j.recargando -= dt;
        if (j.recargando <= 0) {
          j.recargando = 0;
          j.balas = BALAS;
          this.avisar(j, 'recarga', { balas: j.balas });
        }
      }
    }
    if (this.jugando) {
      if (this.porSalir > 0) {
        this.proximo -= dt;
        if (this.proximo <= 0) {
          this.nuevoZombi();
          this.porSalir--;
          this.proximo = azar(0.6, 1.6) / (1 + this.oleada * 0.08);
        }
      } else if (!this.zombis.some((z) => z.muerte < 0)) {
        this.pausa -= dt;
        if (this.pausa <= 0) {
          this.nuevaOleada();
          this.pausa = 3;
        }
      }
    }
    for (const zb of this.zombis) this.animarZombi(zb, dt);
    const fuera = this.zombis.filter((zb) => zb.muerte >= 1.6);
    for (const zb of fuera) this.borrarZombi(zb);
    this.zombis = this.zombis.filter((zb) => zb.muerte < 1.6);
    for (const s of this.disparos) s.vida -= dt;
    this.disparos = this.disparos.filter((s) => s.vida > 0);
    if (this.cartel) {
      this.cartel.vida -= dt;
      if (this.cartel.vida <= 0) this.cartel = null;
    }
    this.rojo = Math.max(0, this.rojo - dt);
    this.fogonazo = Math.max(0, this.fogonazo - dt);
    this.luzDisparo.intensity = this.fogonazo > 0 ? 25 : 0;
    for (const n of this.nieblas) {
      n.position.x += n.userData.vel * dt;
      if (n.position.x > 22) n.position.x = -22;
      if (n.position.x < -22) n.position.x = 22;
    }
    this.faroles.forEach((l, i) => (l.intensity = 9 + Math.sin(this.reloj * 13 + i * 2) * 1.2 + Math.sin(this.reloj * 31 + i) * 0.8));
  }

  animarZombi(zb, dt) {
    const m = zb.m;
    zb.golpe = Math.max(0, zb.golpe - dt);
    const blanco = zb.golpe > 0 ? 0.9 : 0;
    for (const mat of m.mats) mat.emissive.setRGB(blanco, blanco, blanco);
    if (zb.muerte >= 0) {
      zb.muerte += dt;
      const caida = Math.min(1, zb.muerte * 2.5);
      m.g.rotation.x = -caida * 1.45;
      m.g.rotation.z = zb.caeHacia * caida * 0.3;
      m.g.position.y = zb.muerte > 0.8 ? -(zb.muerte - 0.8) * 0.6 : 0;
      for (const b of m.brazos) b.rotation.x = -0.4;
      return;
    }
    if (zb.sube < 1) {
      zb.sube = Math.min(1, zb.sube + dt * 0.9);
      m.g.position.y = -1.9 * zb.tipo.tam * (1 - zb.sube) ** 2;
      m.g.rotation.x = (1 - zb.sube) * 0.4;
      for (const b of m.brazos) b.rotation.x = -2.6 + Math.sin(this.reloj * 9) * 0.3;
      return;
    }
    m.g.position.y = 0;
    m.g.rotation.x = 0;
    if (this.jugando) {
      zb.z -= zb.vel * dt * (zb.golpe > 0 ? 0.2 : 1);
      zb.x = limitar(zb.x + zb.deriva * dt, -0.9, 0.9);
      zb.paso += dt * (zb.tipo === TIPOS.corredor ? 11 : 5.5);
    }
    const s = Math.sin(zb.paso);
    m.piernas[0].rotation.x = s * 0.55;
    m.piernas[1].rotation.x = -s * 0.55;
    m.brazos[0].rotation.x = -1.45 + Math.sin(zb.paso + 1) * 0.18;
    m.brazos[1].rotation.x = -1.35 - Math.sin(zb.paso + 1) * 0.18;
    m.torso.rotation.y = s * 0.12;
    m.cabeza.rotation.z = Math.sin(zb.paso * 0.5) * 0.18;
    m.g.position.y = Math.abs(Math.cos(zb.paso)) * 0.05;
    this.colocar(zb);
    if (zb.z <= 0) {
      zb.muerte = 1;
      zb.vida = 0;
      zb.caeHacia = 0;
      this.casa = Math.max(0, this.casa - zb.tipo.dano);
      this.temblor = 1;
      this.rojo = 0.6;
      this.sonido.explosion();
      this.chispas3d.emitir(m.g.position.clone().setY(1.2), '#8a0f1c', 30, { vel: 3, vida: 0.8, tam: 0.08, brillo: 1 });
      this.difundir({ t: 'fx', k: 'dano' });
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    for (const zb of this.zombis) {
      if (zb.tipo.vida <= 2 || zb.muerte >= 0) continue;
      const p = this.aPantalla(zb.m.g.position.clone().setY(2.2 * zb.tipo.tam));
      const ancho = Math.max(30, h * 0.06);
      barra(c, p.x - ancho / 2, p.y, ancho, Math.max(6, h * 0.01), zb.vida / zb.tipo.vida, '#8aff5d');
    }
    for (const s of this.disparos) {
      const k = s.vida / 0.25;
      c.globalAlpha = k;
      c.fillStyle = '#fff3b0';
      c.beginPath();
      c.arc(s.x, s.y, h * 0.03 * k + 2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = s.color;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(s.x, s.y, h * 0.06 * (1 - k) + 6, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
    for (const j of this.activos()) this.dibujarMira(c, j);
    const vi = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95);
    vi.addColorStop(0, 'rgba(0,0,0,0)');
    vi.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = vi;
    c.fillRect(0, 0, w, h);
    if (this.rojo > 0) {
      const g = c.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.9);
      g.addColorStop(0, 'rgba(200,0,30,0)');
      g.addColorStop(1, `rgba(200,0,30,${this.rojo})`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    hud(c, w, h, [`🧟 OLEADA ${this.oleada}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
    const tam = Math.max(12, Math.round(Math.min(h * 0.028, w * 0.03)));
    const y = 12 + tam * 3.1;
    rotulo(c, 'CASA', 16, y + tam, { tam, alinear: 'left', color: '#fffaf0' });
    barra(c, 16 + tam * 4.6, y + tam * 0.1, Math.min(w * 0.32, 280), tam, this.casa / CASA, this.casa > 50 ? '#2fa86a' : this.casa > 25 ? '#f2a516' : '#e84a3c');
    if (this.cartel) rotulo(c, this.cartel.texto, w / 2, h * 0.3, { tam: Math.round(h * 0.09), color: '#8aff5d', alfa: limitar(this.cartel.vida, 0, 1) });
  }

  dibujarMira(c, j) {
    const p = this.aMira(j.sx, j.sy);
    const r = this.h * 0.035;
    c.globalAlpha = performance.now() - j.visto > 3000 ? 0.35 : 1;
    c.lineCap = 'round';
    for (const [ancho, color] of [[7, '#1d1a2b'], [3.5, j.color]]) {
      c.lineWidth = ancho;
      c.strokeStyle = color;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        c.moveTo(p.x + dx * r * 0.4, p.y + dy * r * 0.4);
        c.lineTo(p.x + dx * r * 1.4, p.y + dy * r * 1.4);
      }
      c.stroke();
    }
    const fs = Math.max(11, Math.round(this.h * 0.02));
    const estado = j.recargando > 0 ? 'recargando…' : j.balas === 0 ? '¡recarga!' : '•'.repeat(j.balas);
    rotulo(c, `${j.nombre} ${estado}`, p.x, p.y + r * 1.6 + fs, { tam: fs, color: j.color });
    c.globalAlpha = 1;
  }
}

export default {
  id: 'zombis',
  nombre: 'Noche de Zombis',
  color: '#2fa86a',
  resumen: 'Defiendan la casa de los zombis en un cementerio 3D.',
  como: 'Apunta y toca ¡DISPARA! Tienes 8 balas: para recargar apunta el celular al piso. A la cabeza vale más. Si destruyen la casa, se acaba el nivel.',
  control: { tipo: 'pistola', clave: 'zombis', recarga: 8 },
  crear: (canvas, audio) => new JuegoZombis(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 104,
      melodia: [57, null, 60, null, 64, null, 63, null, 57, null, 60, null, 65, 64, 63, null, 57, null, 60, null, 64, null, 67, null, 66, null, 63, null, 60, null, null, null],
      bajo: [33, null, 33, null, 33, null, 36, null, 31, null, 31, null, 32, null, 32, null],
      timbre: 'sawtooth',
      vol: 0.025,
      bombo: true,
    }),
};
