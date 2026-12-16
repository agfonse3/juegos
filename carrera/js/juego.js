import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, Publico } from '../../comun/tres.js?v=3';
import { hud, rotulo, pastilla } from '../../comun/dibujo.js?v=3';

const PREMIOS = [300, 200, 150, 100, 80, 60, 50, 40];
const LARGO = 40;
const X0 = -LARGO / 2;
const SEP = 1.7;
const CONFETI = ['#e84a3c', '#2f6fd6', '#f2a516', '#2fa86a', '#8a4fd6', '#e8579a', '#ffffff'];

function texturaPista() {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = '#c9543a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#b84a32' : '#d76246';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    c.fillStyle = '#ffffff';
    for (let k = 0; k <= 8; k++) c.fillRect(0, (k / 8) * h - 3, w, 6);
  }, { repetir: [6, 1] });
}

function texturaMeta() {
  return texturaCanvas(256, 64, (c, w, h) => {
    const t = 16;
    for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) {
      c.fillStyle = (x / t + y / t) % 2 ? '#1d1a2b' : '#ffffff';
      c.fillRect(x, y, t, t);
    }
  });
}

function texturaLetrero() {
  return texturaCanvas(512, 128, (c, w, h) => {
    c.fillStyle = '#f2c22e';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1d1a2b';
    c.lineWidth = 10;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#1d1a2b';
    c.font = "bold 70px 'Bungee', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('META', w / 2, h / 2 + 4);
  });
}

class JuegoCarrera extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 42 });
    this.carrera = 0;
    this.salida = 2.2;
    this.corriendo = 0;
    this.euforia = 0.3;
    this.camX = X0 + 8;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4aa3f0');
      g.addColorStop(1, '#d8f0ff');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.fog = new THREE.Fog('#d8f0ff', 60, 160);
    e.add(new THREE.HemisphereLight('#ffffff', '#6a8a4a', 1.4));
    const sol = new THREE.DirectionalLight('#fff4dc', 2.4);
    sol.position.set(-10, 25, 15);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -35, right: 35, top: 20, bottom: -20, near: 1, far: 80 });
    e.add(sol);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(300, 200), new THREE.MeshStandardMaterial({ color: '#5fae4f', roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.receiveShadow = true;
    e.add(pasto);
    const pista = new THREE.Mesh(new THREE.PlaneGeometry(LARGO + 30, SEP * 8), new THREE.MeshStandardMaterial({ map: texturaPista(), roughness: 0.9 }));
    pista.rotation.x = -Math.PI / 2;
    pista.position.set(0, 0.01, 0);
    pista.receiveShadow = true;
    e.add(pista);
    const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    e.add(caja(0.25, 0.02, SEP * 8, blanco, { x: X0, y: 0.02, sombra: false }));
    // meta: línea a cuadros y arco
    const meta = new THREE.Mesh(new THREE.PlaneGeometry(1, SEP * 8), new THREE.MeshStandardMaterial({ map: texturaMeta() }));
    meta.rotation.x = -Math.PI / 2;
    meta.position.set(-X0, 0.02, 0);
    e.add(meta);
    const poste = new THREE.MeshStandardMaterial({ color: '#2f6fd6', roughness: 0.5 });
    for (const l of [-1, 1]) e.add(caja(0.4, 5, 0.4, poste, { x: -X0, y: 2.5, z: l * (SEP * 4 + 0.4) }));
    e.add(caja(0.3, 1.4, SEP * 8 + 1.2, poste, { x: -X0, y: 5.2 }));
    const cartel = new THREE.Mesh(new THREE.PlaneGeometry(SEP * 5, 1.2), new THREE.MeshStandardMaterial({ map: texturaLetrero() }));
    cartel.position.set(-X0 - 0.16, 5.2, 0);
    cartel.rotation.y = -Math.PI / 2;
    e.add(cartel);
    // gradas con público al fondo y banderines
    this.publico = new Publico(e, { z: -SEP * 4 - 2.5, ancho: LARGO + 26, filas: 8 });
    const colores = ['#e84a3c', '#2f6fd6', '#f2a516', '#2fa86a'];
    for (let x = X0 - 12; x < -X0 + 12; x += 1.2) {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 3), new THREE.MeshStandardMaterial({ color: colores[Math.round(x) & 3], side: THREE.DoubleSide }));
      b.rotation.x = Math.PI;
      b.position.set(x, 5.4, -SEP * 4 - 2.5);
      e.add(b);
    }
    // árboles detrás
    const hojas = new THREE.MeshStandardMaterial({ color: '#2f7a3a', flatShading: true });
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(azar(2, 3.5), 0), hojas);
      m.position.set(azar(-70, 70), azar(2, 4), -azar(20, 45));
      e.add(m);
    }
  }

  crearPollito(color) {
    const g = new THREE.Group();
    const plumas = new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.8 });
    const naranja = new THREE.MeshStandardMaterial({ color: '#e8862f', roughness: 0.6 });
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), plumas);
    cuerpo.scale.set(1.1, 0.95, 0.95);
    cuerpo.position.y = 0.85;
    cuerpo.castShadow = true;
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12), plumas);
    cabeza.position.set(0.35, 1.45, 0);
    cabeza.castShadow = true;
    const pico = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 8).rotateZ(-Math.PI / 2), naranja);
    pico.position.set(0.72, 1.42, 0);
    const ojo = new THREE.MeshBasicMaterial({ color: '#111' });
    for (const l of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), ojo);
      o.position.set(0.58, 1.55, l * 0.15);
      g.add(o);
    }
    const banda = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.06, 8, 24), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    banda.rotation.set(Math.PI / 2, 0.3, 0);
    banda.position.set(0.33, 1.62, 0);
    const cresta = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: '#e84a3c' }));
    cresta.position.set(0.3, 1.8, 0);
    const alas = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(0, 1.0, l * 0.45);
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), plumas);
      a.scale.set(1.3, 0.5, 0.25);
      a.position.set(-0.1, -0.05, 0);
      p.add(a);
      g.add(p);
      return p;
    });
    const patas = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(0, 0.5, l * 0.18);
      const pierna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 6), naranja);
      pierna.position.y = -0.22;
      const pie = caja(0.25, 0.05, 0.14, naranja, { x: 0.08, y: -0.45 });
      p.add(pierna, pie);
      g.add(p);
      return p;
    });
    g.add(cuerpo, cabeza, pico, banda, cresta);
    g.scale.setScalar(1.4);
    this.escena.add(g);
    return { g, alas, patas, cuerpo };
  }

  preparar(opc) {
    this.factor = { facil: 1.25, normal: 1, dificil: 0.8 }[opc.dif] || 1;
    this.carrera = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { d: 0, v: 0, energia: 0, lugar: 0, victorias: 0, paso: 0, puntos: 0 });
    this.nueva();
  }

  nueva() {
    this.carrera++;
    this.lugares = 0;
    this.fin = 0;
    this.salida = 2.2;
    this.corriendo = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { d: 0, v: 0, lugar: 0 });
  }

  nuevoJugador() {
    return { d: 0, v: 0, energia: 0, lugar: 0, victorias: 0, paso: 0, m: null };
  }

  alEntrar(j) {
    j.m = this.crearPollito(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m.g);
    super.quitar(token);
  }

  alMensaje(j, m) {
    if (m.t === 'agita') j.energia = Math.min(1.6, Number(m.e) || 0);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) j.energia = 0.9 + 0.3 * i++;
    if (k === 0) this.salida = 0;
  }

  zCarril(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const n = Math.max(1, lista.length);
    return (i - (n - 1) / 2) * Math.min(SEP, (SEP * 7) / Math.max(1, n - 1));
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.euforia = Math.max(0.35, this.euforia - dt * 0.4);
    this.publico.animar(this.reloj, this.corriendo > 0 && this.salida <= 0 ? Math.max(this.euforia, 0.8) : this.euforia);
    if (this.jugando) this.jugar(dt);
    const lista = this.activos();
    let lider = -Infinity;
    let ultimo = Infinity;
    for (const j of this.jugadores.values()) {
      if (!j.m) continue;
      j.m.g.visible = j.activo;
      const x = X0 + j.d * LARGO;
      if (j.activo) {
        lider = Math.max(lider, x);
        ultimo = Math.min(ultimo, x);
      }
      const p = Math.sin(j.paso);
      j.m.g.position.set(x, Math.abs(p) * 0.15 * limitar(j.v * 12, 0, 1), this.zCarril(j));
      j.m.g.rotation.z = -limitar(j.v * 2, 0, 0.25);
      j.m.patas[0].rotation.z = p * 0.9;
      j.m.patas[1].rotation.z = -p * 0.9;
      const aleteo = Math.sin(this.reloj * 30) * limitar(j.v * 10, 0, 1) * 0.8;
      j.m.alas[0].rotation.x = -aleteo;
      j.m.alas[1].rotation.x = aleteo;
      if (j.lugar === 1 && this.fin > 0) j.m.g.position.y = Math.abs(Math.sin(this.reloj * 8)) * 0.6;
    }
    const n = Math.max(1, lista.length);
    if (!isFinite(lider)) lider = ultimo = X0;
    const meta = limitar((lider + ultimo) / 2 + 1, X0 + 7, -X0 - 5);
    this.camX += (meta - this.camX) * Math.min(1, dt * 2);
    this.abierto = (this.abierto || 0) + (lider - ultimo - (this.abierto || 0)) * Math.min(1, dt * 2);
    const lejos = 15 + n * 0.9 + this.abierto * 0.8;
    this.camara.position.set(this.camX - 4, 5 + n * 0.35, lejos);
    this.camara.lookAt(this.camX + 1, 2.2, -3);
  }

  jugar(dt) {
    if (this.salida > 0) {
      const antes = Math.ceil(this.salida);
      this.salida -= dt;
      if (Math.ceil(this.salida) !== antes && this.salida > 0) this.sonido.tic(false);
      if (this.salida <= 0) this.sonido.tic(true);
      return;
    }
    this.corriendo += dt;
    for (const j of this.activos()) {
      if (j.lugar) continue;
      const meta = j.energia * 0.11 * this.factor;
      j.v += (meta - j.v) * Math.min(1, dt * 4);
      j.d = Math.min(1, j.d + j.v * dt);
      j.paso += j.v * dt * 60;
      j.energia *= Math.exp(-dt * 2);
      if (j.v > 0.02 && Math.random() < dt * 25) {
        this.chispas3d.emitir(new THREE.Vector3(X0 + j.d * LARGO - 0.5, 0.1, this.zCarril(j)), '#d9a07a', 2, { vel: 1.5, vida: 0.5, tam: 0.12, grav: 2, arriba: 1, brillo: 1, dir: new THREE.Vector3(-1, 0.3, 0), abre: 0.6 });
      }
      if (j.d >= 1) {
        j.lugar = ++this.lugares;
        const pos = new THREE.Vector3(-X0, 2.4, this.zCarril(j));
        if (j.lugar === 1) {
          j.victorias++;
          this.fin = 6;
          this.euforia = 2;
          this.sonido.moneda(0);
          this.sonido.moneda(4);
          for (const color of CONFETI) this.chispas3d.emitir(new THREE.Vector3(-X0, 5, 0), color, 25, { vel: 7, vida: 2.2, tam: 0.14, grav: 4, arriba: 1.5, frena: 1, brillo: 1 });
        }
        this.sumar(j, PREMIOS[j.lugar - 1] || 30, null, null, 'bueno', { fuerte: j.lugar === 1 });
        this.texto3D(pos, `#${j.lugar} · +${PREMIOS[j.lugar - 1] || 30}`, j.color, 1.4);
      }
    }
    if (this.fin > 0) {
      this.fin -= dt;
      if (this.fin <= 0 || this.activos().every((j) => j.lugar)) {
        this.fin = 0;
        this.nueva();
      }
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    for (const j of this.activos()) {
      if (!j.m) continue;
      const p = this.aPantalla(j.m.g.position.clone().setY(2.3));
      pastilla(c, p.x, p.y - fs * 2, `${j.nombre}${j.lugar ? ' · #' + j.lugar : ''}`, { tam: fs, alinear: 'center', fondo: j.color, color: '#fffaf0' });
    }
    hud(c, w, h, [`🐥 CARRERA ${this.carrera}`], [this.restante != null ? `⏱ ${Math.floor(Math.ceil(this.restante) / 60)}:${String(Math.ceil(this.restante) % 60).padStart(2, '0')}` : null]);
    if (this.jugando && this.salida > 0) rotulo(c, this.salida > 0.4 ? String(Math.ceil(this.salida)) : '¡YA!', w / 2, h * 0.45, { tam: Math.round(h * 0.15), color: '#f2a516' });
    else if (this.jugando && this.corriendo < 0.8) rotulo(c, '¡AGITA!', w / 2, h * 0.45, { tam: Math.round(h * 0.12), color: '#f2a516' });
  }

  detalle(j) {
    return `${j.victorias} carreras ganadas`;
  }
}

export default {
  id: 'carrera',
  nombre: 'Carrera de Pollitos',
  color: '#f2c22e',
  resumen: 'Agita el celular lo más rápido que puedas para que tu pollito corra.',
  como: '¡Agita el celular con todas tus fuerzas! Mientras más rápido lo muevas, más rápido corre tu pollito. También puedes tocar muy rápido el botón.',
  control: { tipo: 'agitar' },
  crear: (canvas, audio) => new JuegoCarrera(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 168, melodia: [72, 74, 76, 77, 79, null, 79, null, 81, 81, 81, 81, 79, null, null, null], bajo: [48, 55, 48, 55, 53, 60, 55, 62], timbre: 'square', vol: 0.03 }),
};
