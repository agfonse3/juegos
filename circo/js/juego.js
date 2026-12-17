import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, halo, Publico } from '../../comun/tres.js?v=4';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=4';

// Todos los acróbatas comparten la misma pista: van en filas (profundidad)
// y en columnas un poco escalonadas, y enfrentan los mismos obstáculos.
const G = 30;
const ALTURA = 2.4;
const V0 = Math.sqrt(2 * G * ALTURA);
const FILAS = 4;
const SEP_FILA = 1.9;
const SEP_COL = 1.8;
const ARO_Y = 2.9;
const ARO_R = 1.05;

export const DIFICULTADES = {
  facil: { vel: 4.2, acel: 0.025, hueco: 1.25 },
  normal: { vel: 5, acel: 0.035, hueco: 1 },
  dificil: { vel: 6, acel: 0.05, hueco: 0.82 },
};

const zFila = (f) => (f - (FILAS - 1) / 2) * SEP_FILA;

function texturaCarpa() {
  return texturaCanvas(1024, 256, (c, w, h) => {
    for (let i = 0; i < 32; i++) {
      c.fillStyle = i % 2 ? '#fff3e0' : '#d8283a';
      c.fillRect((i / 32) * w, 0, w / 32 + 1, h);
    }
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(20,0,20,0.55)');
    g.addColorStop(1, 'rgba(20,0,20,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

function texturaAserrin() {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = '#d9a35a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#c48b45' : '#e8bd78';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, { repetir: [10, 10] });
}

function texturaAlfombra() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#9c1830';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2c22e';
    c.fillRect(0, 0, w, 14);
    c.fillRect(0, h - 14, w, 14);
    c.fillStyle = 'rgba(242,194,46,0.35)';
    for (let x = 0; x < w; x += 64) {
      c.beginPath();
      c.moveTo(x + 32, 50);
      c.lineTo(x + 52, h / 2);
      c.lineTo(x + 32, h - 50);
      c.lineTo(x + 12, h / 2);
      c.closePath();
      c.fill();
    }
  }, { repetir: [12, 1] });
}

class JuegoCirco extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 45, brillo: { fuerza: 0.55, radio: 0.45, umbral: 0.85 } });
    this.obstaculos = [];
    this.distancia = 0;
    this.vel = 5;
    this.dif = DIFICULTADES.normal;
    this.siguiente = 10;
    this.euforia = 0.4;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#1a0a1e');
    e.fog = new THREE.Fog('#1a0a1e', 30, 70);
    e.add(new THREE.HemisphereLight('#ffe0c0', '#40182a', 1.1));
    const foco = new THREE.SpotLight('#fff1d0', 220, 60, 0.6, 0.6, 1.4);
    foco.position.set(2, 18, 8);
    foco.target.position.set(2, 0, 0);
    foco.castShadow = true;
    foco.shadow.mapSize.set(2048, 2048);
    e.add(foco, foco.target);
    for (const [x, color] of [[-12, '#ff4fb0'], [14, '#4fd3ff']]) {
      const s = new THREE.SpotLight(color, 90, 45, 0.4, 0.6, 1.5);
      s.position.set(x, 14, 6);
      s.target.position.set(x * 0.3, 0, 0);
      e.add(s, s.target);
    }
    // carpa: pared cilíndrica a rayas y techo
    const pared = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 18, 64, 1, true), new THREE.MeshStandardMaterial({ map: texturaCarpa(), side: THREE.BackSide, roughness: 0.9 }));
    pared.position.set(0, 9, -6);
    e.add(pared);
    const techo = new THREE.Mesh(new THREE.ConeGeometry(34, 12, 64, 1, true), new THREE.MeshStandardMaterial({ map: texturaCarpa(), side: THREE.BackSide, roughness: 0.9 }));
    techo.position.set(0, 24, -6);
    e.add(techo);
    // piso de aserrín, pista y bordillo
    this.texAserrin = texturaAserrin();
    const piso = new THREE.Mesh(new THREE.CircleGeometry(34, 64), new THREE.MeshStandardMaterial({ map: this.texAserrin, roughness: 1 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.z = -6;
    piso.receiveShadow = true;
    e.add(piso);
    this.texAlfombra = texturaAlfombra();
    const alfombra = new THREE.Mesh(new THREE.PlaneGeometry(80, SEP_FILA * FILAS + 0.8), new THREE.MeshStandardMaterial({ map: this.texAlfombra, roughness: 0.8 }));
    alfombra.rotation.x = -Math.PI / 2;
    alfombra.position.y = 0.02;
    alfombra.receiveShadow = true;
    e.add(alfombra);
    e.add(caja(80, 0.5, 0.6, new THREE.MeshStandardMaterial({ color: '#d8283a', roughness: 0.5 }), { y: 0.25, z: -SEP_FILA * FILAS / 2 - 1.2 }));
    // público al fondo y postes con banderines
    this.publico = new Publico(e, { z: -17, y: 0, ancho: 60, filas: 9, paso: 0.75 });
    const metal = new THREE.MeshStandardMaterial({ color: '#c9a640', metalness: 0.8, roughness: 0.3 });
    for (const x of [-16, 16]) e.add(caja(0.5, 22, 0.5, metal, { x, y: 11, z: -9 }));
    const colores = ['#d8283a', '#f2c22e', '#2f6fd6', '#2fa86a'];
    for (let x = -16; x <= 16; x += 0.9) {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 3), new THREE.MeshStandardMaterial({ color: colores[Math.round(x * 1.1) & 3], side: THREE.DoubleSide }));
      b.rotation.x = Math.PI;
      b.position.set(x, 9.5 - Math.cos((x / 16) * Math.PI * 0.5) * 1.5, -9);
      e.add(b);
    }
    for (let i = 0; i < 18; i++) {
      const f = halo(['#fff3c0', '#ff9ad0', '#9ad8ff'][i % 3], 1.4, 0.8);
      f.position.set((i - 8.5) * 2.6, 13 + Math.sin(i) * 0.8, -12);
      e.add(f);
    }
    this.matFuego = [neon('#ff7a1a', 2.2), neon('#ffd24a', 2.6), neon('#ff3b1a', 2)];
    this.geoLlama = new THREE.ConeGeometry(0.14, 0.5, 6);
  }

  // Columna y fila de cada acróbata.
  lugar(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    return { fila: i % FILAS, col: Math.floor(i / FILAS) };
  }

  xJugador(j) {
    return -this.lugar(j).col * SEP_COL;
  }

  crearAcrobata(color) {
    const g = new THREE.Group();
    const traje = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2 });
    const piel = new THREE.MeshStandardMaterial({ color: '#f0c49a', roughness: 0.7 });
    const metal = new THREE.MeshStandardMaterial({ color: '#d0d4dc', metalness: 0.9, roughness: 0.2 });
    const rueda = new THREE.Group();
    rueda.position.y = 0.45;
    const llanta = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 10, 28), new THREE.MeshStandardMaterial({ color: '#1d1a2b' }));
    rueda.add(llanta);
    for (let k = 0; k < 4; k++) {
      const rayo = caja(0.03, 0.78, 0.03, metal, { sombra: false });
      rayo.rotation.z = (k * Math.PI) / 4;
      rueda.add(rayo);
    }
    g.add(rueda);
    g.add(caja(0.05, 0.6, 0.05, metal, { y: 0.95 }));
    g.add(caja(0.3, 0.07, 0.16, new THREE.MeshStandardMaterial({ color: '#1d1a2b' }), { y: 1.27 }));
    const cuerpo = new THREE.Group();
    cuerpo.position.y = 1.3;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 10), traje);
    torso.position.y = 0.45;
    torso.castShadow = true;
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), piel);
    cabeza.position.y = 1.05;
    cabeza.castShadow = true;
    const sombrero = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 12), traje);
    sombrero.position.y = 1.35;
    const pompon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), neon('#ffffff', 1.2));
    pompon.position.y = 1.57;
    const brazos = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(0, 0.72, l * 0.26);
      p.add(caja(0.09, 0.09, 0.55, traje, { z: l * 0.27 }));
      g.add(p);
      cuerpo.add(p);
      return p;
    });
    const piernas = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(0, 0.05, l * 0.11);
      p.add(caja(0.1, 0.5, 0.1, traje, { y: -0.25 }));
      cuerpo.add(p);
      return p;
    });
    cuerpo.add(torso, cabeza, sombrero, pompon);
    g.add(cuerpo);
    // estrellitas de mareo
    const mareo = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), neon('#ffe04a', 2.2));
      s.position.set(Math.cos((k / 3) * Math.PI * 2) * 0.35, 0, Math.sin((k / 3) * Math.PI * 2) * 0.35);
      mareo.add(s);
    }
    mareo.position.y = 2.6;
    g.add(mareo);
    this.escena.add(g);
    return { g, rueda, cuerpo, brazos, piernas, mareo };
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.vel = this.dif.vel;
    this.distancia = 0;
    for (const o of this.obstaculos) this.escena.remove(o.m);
    this.obstaculos = [];
    this.siguiente = 10;
    for (const j of this.jugadores.values()) this.reiniciar(j);
  }

  reiniciar(j) {
    Object.assign(j, { puntos: 0, racha: 0, mejor: 0, saltos: 0, caidas: 0, alto: 0, vy: 0, aire: false, aturdido: 0, pedido: 0 });
  }

  nuevoJugador() {
    return { racha: 0, mejor: 0, saltos: 0, caidas: 0, alto: 0, vy: 0, aire: false, aturdido: 0, pedido: 0, m: null };
  }

  alEntrar(j) {
    j.m = this.crearAcrobata(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m.g);
    super.quitar(token);
  }

  alMensaje(j, m) {
    if (m.t === 'salto') j.pedido = 0.15;
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) if (k === 40 + i++ * 3) j.pedido = 0.15;
    if (k === 0) this.siguiente = 6;
  }

  llamas(grupo, puntos) {
    for (const p of puntos) {
      const l = new THREE.Mesh(this.geoLlama, this.matFuego[(Math.random() * 3) | 0]);
      l.position.copy(p);
      l.userData.fase = Math.random() * 6;
      l.userData.llama = true;
      grupo.add(l);
    }
  }

  crearObstaculo(o) {
    const g = new THREE.Group();
    const ancho = SEP_FILA * FILAS;
    if (o.tipo === 'valla') {
      const madera = new THREE.MeshStandardMaterial({ color: '#f2c22e', roughness: 0.5 });
      for (const l of [-1, 1]) g.add(caja(0.12, 0.9, 0.12, madera, { y: 0.45, z: (l * ancho) / 2 }));
      g.add(caja(0.14, 0.12, ancho, new THREE.MeshStandardMaterial({ color: '#d8283a' }), { y: 0.85 }));
      const pts = [];
      for (let z = -ancho / 2 + 0.15; z < ancho / 2; z += 0.28) pts.push(new THREE.Vector3(azar(-0.05, 0.05), 1.1, z));
      this.llamas(g, pts);
      const luz = new THREE.PointLight('#ff8a2a', 8, 6, 1.6);
      luz.position.y = 1.4;
      g.add(luz);
    } else if (o.tipo === 'aro') {
      for (let f = 0; f < FILAS; f++) {
        const aro = new THREE.Mesh(new THREE.TorusGeometry(ARO_R, 0.07, 10, 36), new THREE.MeshStandardMaterial({ color: '#c9a640', metalness: 0.9, roughness: 0.3 }));
        aro.rotation.y = Math.PI / 2;
        aro.position.set(0, ARO_Y, zFila(f));
        g.add(aro);
        const pts = [];
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          pts.push(new THREE.Vector3(0, ARO_Y + Math.sin(a) * ARO_R, zFila(f) + Math.cos(a) * ARO_R));
        }
        this.llamas(g, pts);
        g.add(caja(0.06, ARO_Y - ARO_R, 0.06, new THREE.MeshStandardMaterial({ color: '#555' }), { y: (ARO_Y - ARO_R) / 2, z: zFila(f) }));
      }
      const luz = new THREE.PointLight('#ff8a2a', 10, 8, 1.6);
      luz.position.y = ARO_Y;
      g.add(luz);
    } else {
      for (let f = 0; f < FILAS; f++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), neon('#ffe04a', 2));
        s.position.set(0, o.alto, zFila(f));
        s.userData.estrella = f;
        g.add(s);
      }
    }
    this.escena.add(g);
    return g;
  }

  generar() {
    while (this.siguiente < this.distancia + 40) {
      const r = Math.random();
      const tipo = r < 0.45 ? 'valla' : r < 0.85 ? 'aro' : 'doble';
      const agregar = (o) => {
        o.m = this.crearObstaculo(o);
        this.obstaculos.push(o);
      };
      if (tipo === 'doble') {
        agregar({ x: this.siguiente, tipo: 'aro' });
        agregar({ x: this.siguiente + 0.4, tipo: 'valla' });
      } else agregar({ x: this.siguiente, tipo });
      if (Math.random() < 0.35) agregar({ x: this.siguiente + azar(3, 4.5), tipo: 'estrella', alto: azar(2.2, 3.6), tomada: new Set() });
      this.siguiente += azar(7, 12) * this.dif.hueco * (this.vel / 5);
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.euforia = Math.max(0.4, this.euforia - dt * 0.5);
    this.publico.animar(this.reloj, this.euforia);
    const antes = this.distancia;
    if (this.jugando) {
      this.vel += this.dif.acel * dt;
      this.distancia += this.vel * dt;
      this.generar();
    }
    for (const j of this.jugadores.values()) {
      j.pedido = Math.max(0, j.pedido - dt);
      j.aturdido = Math.max(0, j.aturdido - dt);
      if (j.pedido > 0 && !j.aire && this.jugando) {
        j.aire = true;
        j.vy = V0;
        j.pedido = 0;
        j.saltos++;
        this.sonido.salto();
      }
      if (j.aire) {
        j.vy -= G * dt;
        j.alto += j.vy * dt;
        if (j.alto <= 0) {
          j.alto = 0;
          j.vy = 0;
          j.aire = false;
          if (j.m) this.chispas3d.emitir(j.m.g.position.clone().setY(0.1), '#e8bd78', 6, { vel: 1.5, vida: 0.4, tam: 0.07, grav: 6, brillo: 1 });
        }
      }
      if (j.m) this.moverAcrobata(j, dt);
    }
    if (this.jugando) this.revisar(antes);
    for (const o of this.obstaculos) {
      o.m.position.x = o.x - this.distancia;
      o.m.traverse((p) => {
        if (p.userData.llama) {
          const s = 0.8 + Math.sin(this.reloj * 18 + p.userData.fase) * 0.3;
          p.scale.set(s, s * 1.2, s);
        }
        if (p.userData.estrella != null) {
          p.rotation.y += dt * 3;
          p.visible = !o.tomadaFila || !o.tomadaFila.has(p.userData.estrella);
        }
      });
    }
    const quedan = [];
    for (const o of this.obstaculos) {
      if (o.x - this.distancia < -12) this.escena.remove(o.m);
      else quedan.push(o);
    }
    this.obstaculos = quedan;
    if (this.jugando) {
      this.texAlfombra.offset.x = this.distancia / (80 / 12);
      this.texAserrin.offset.x = this.distancia / (68 / 10);
    }
    const n = this.activos().length;
    const cols = Math.max(1, Math.ceil(n / FILAS));
    const cx = 2.5 - (cols - 1) * SEP_COL * 0.5;
    this.camara.position.set(cx - 0.5, 9.5, 10.5 + cols * 1.6);
    this.camara.lookAt(cx + 2.5, 1.2, -0.8);
  }

  moverAcrobata(j, dt) {
    const { fila } = this.lugar(j);
    const m = j.m;
    m.g.visible = j.activo;
    m.g.position.set(this.xJugador(j), j.alto, zFila(fila));
    m.rueda.rotation.z -= (this.jugando ? this.vel : 0) * dt / 0.45;
    const tambaleo = j.aturdido > 0 ? Math.sin(this.reloj * 14) * 0.35 * (j.aturdido / 1.4) : Math.sin(this.reloj * 3 + fila) * 0.04;
    m.g.rotation.x = tambaleo;
    m.cuerpo.rotation.z = j.aire ? -0.15 : -0.05;
    m.brazos[0].rotation.x = j.aire ? -0.9 : -0.2 + Math.sin(this.reloj * 4) * 0.1;
    m.brazos[1].rotation.x = j.aire ? 0.9 : 0.2 - Math.sin(this.reloj * 4) * 0.1;
    const pedal = this.jugando ? this.reloj * this.vel * 2 : 0;
    m.piernas[0].rotation.z = Math.sin(pedal) * 0.5;
    m.piernas[1].rotation.z = -Math.sin(pedal) * 0.5;
    m.mareo.visible = j.aturdido > 0;
    m.mareo.rotation.y += dt * 6;
  }

  revisar(antes) {
    for (const o of this.obstaculos) {
      for (const j of this.activos()) {
        const dx = this.xJugador(j);
        const xa = o.x - antes - dx;
        const xd = o.x - this.distancia - dx;
        if (o.tipo === 'estrella') {
          const { fila } = this.lugar(j);
          if (!o.tomada.has(j.token) && Math.abs(xd) < 0.5 && Math.abs(j.alto + 1.9 - o.alto) < 0.9) {
            o.tomada.add(j.token);
            (o.tomadaFila ||= new Set()).add(fila);
            this.ganar(j, 50, 'moneda');
            this.chispas3d.emitir(new THREE.Vector3(dx, o.alto, zFila(fila)), '#ffe04a', 16, { vel: 3, vida: 0.5, tam: 0.07, grav: 2, brillo: 2 });
          }
          continue;
        }
        if (!(xa > 0 && xd <= 0) || j.aturdido > 0) continue;
        const ok = o.tipo === 'valla' ? j.alto > 0.95 : j.alto > 0.85 && j.alto < 2.7;
        if (ok) {
          j.racha++;
          j.mejor = Math.max(j.mejor, j.racha);
          this.ganar(j, (o.tipo === 'aro' ? 150 : 100) * (1 + Math.floor(j.racha / 5)), o.tipo === 'aro' ? 'aro' : 'valla');
          if (o.tipo === 'aro') this.euforia = Math.min(1.5, this.euforia + 0.3);
        } else this.caer(j);
      }
    }
  }

  ganar(j, pts, tipo) {
    j.puntos += pts;
    this.texto3D(j.m.g.position.clone().setY(j.alto + 2.6), `+${pts}`, j.color, 0.8);
    if (tipo === 'aro') this.sonido.aro(j.racha);
    else this.sonido.moneda(j.racha);
    this.avisar(j, tipo, { racha: j.racha });
  }

  caer(j) {
    j.racha = 0;
    j.caidas++;
    j.aturdido = 1.4;
    this.sonido.caida();
    this.chispas3d.emitir(j.m.g.position.clone().setY(1), '#ff7a1a', 18, { vel: 3, vida: 0.5, tam: 0.08, grav: 3, brillo: 2 });
    this.texto3D(j.m.g.position.clone().setY(2.6), '¡AY!', '#ff5d5d', 0.9);
    this.avisar(j, 'caida', { racha: 0 });
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    for (const j of this.activos()) {
      if (!j.m) continue;
      const p = this.aPantalla(j.m.g.position.clone().setY(j.alto - 0.25));
      rotulo(c, j.racha > 1 ? `${j.nombre} · ${j.racha}` : j.nombre, p.x, p.y + fs, { tam: fs, color: j.color, alfa: performance.now() - j.visto > 3000 ? 0.4 : 1 });
    }
    hud(c, w, h, [`🎪 ${Math.floor(this.distancia)} METROS`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  detalle(j) {
    return `mejor racha ${j.mejor} · ${j.caidas} caídas`;
  }

  destruir() {
    this.geoLlama.dispose();
    super.destruir();
  }
}

export default {
  id: 'circo',
  nombre: 'Gran Circo',
  color: '#e84a3c',
  resumen: 'Todos en la misma pista: salten vallas y aros de fuego en monociclo.',
  como: 'Levanta el celular de golpe (o toca ¡SALTA!) para saltar las vallas y pasar por los aros de fuego. Todos van en la misma pista; las estrellas dan puntos extra.',
  control: { tipo: 'salto' },
  crear: (canvas, audio) => new JuegoCirco(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 150,
      melodia: [72, 71, 72, 76, 79, null, 76, null, 77, 76, 77, 81, 84, null, 81, null, 79, 78, 79, 83, 86, 84, 83, 81, 79, 77, 76, 74, 72, null, null, null],
      bajo: [48, 55, 52, 55, 48, 55, 52, 55, 53, 60, 57, 60, 55, 62, 59, 62],
      timbre: 'square',
      vol: 0.03,
    }),
};
