import { compases, duracionCompas, cancionPorId } from '../../corte/js/canciones.js?v=3';
import { Juego3D, THREE, limitar, azar, neon, texturaCanvas, halo, entorno } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=3';

const CANCION_POR_DIF = { facil: 'pulso', normal: 'ciudad', dificil: 'turbo' };
const EX = 4; // escala horizontal
const EY = 3.2; // escala vertical
const LEJOS = 90;
const R_ARO = 1.7;
const N_ESTRELLAS = 700;

const INTENSIDAD = { intro: 0.4, sube: 0.6, drop: 1, pausa: 0.35, final: 0.3 };
export const DIFICULTADES = {
  facil: { id: 'facil', viaje: 2.6, cada: 2, rocas: 0, mover: 0.35 },
  normal: { id: 'normal', viaje: 2.2, cada: 1, rocas: 0.12, mover: 0.45 },
  dificil: { id: 'dificil', viaje: 1.8, cada: 1, rocas: 0.22, mover: 0.6 },
};


export function generarRuta(cancion, dif) {
  const lista = compases(cancion);
  const beat = 60 / cancion.bpm;
  const cosas = [];
  let x = 0;
  let y = 0;
  let ultimo = -10;
  for (let b = 2; b < lista.length - 2; b++) {
    const sec = lista[b].seccion;
    const intens = INTENSIDAD[sec];
    for (let k = 0; k < 4; k++) {
      const t = (b * 4 + k) * beat;
      const paso = sec === 'drop' ? dif.cada : dif.cada * 2;
      if (k % paso !== 0 || Math.random() > 0.55 + intens * 0.45 || t - ultimo < 0.35) {
        if (dif.rocas && intens > 0.5 && Math.random() < dif.rocas) {
          const lado = x > 0 ? -1 : 1;
          cosas.push({ t, x: limitar(x + lado * azar(0.6, 1), -0.9, 0.9), y: azar(-0.6, 0.6), tipo: 'roca' });
        }
        continue;
      }
      const lejos = Math.min(1, (t - ultimo) / 0.6);
      x = limitar(x + azar(-1, 1) * dif.mover * lejos * 1.6, -0.85, 0.85);
      y = limitar(y + azar(-1, 1) * dif.mover * lejos, -0.6, 0.6);
      cosas.push({ t, x, y, tipo: Math.random() < 0.07 ? 'oro' : 'aro' });
      ultimo = t;
    }
  }
  return cosas.sort((a, b) => a.t - b.t);
}


function texturaNebulosa() {
  return texturaCanvas(1024, 512, (c, w, h) => {
    c.fillStyle = '#03020a';
    c.fillRect(0, 0, w, h);
    const manchas = [['#5b2bff', 0.14], ['#ff2fd6', 0.08], ['#21f0ff', 0.06], ['#2b0f5a', 0.25]];
    for (let i = 0; i < 40; i++) {
      const [color, a] = manchas[i % manchas.length];
      const x = Math.random() * w;
      const y = h * 0.5 + (Math.random() - 0.5) * h * 0.7;
      const r = 60 + Math.random() * 200;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color + Math.round(a * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, color + '00');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 600; i++) {
      c.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
  });
}

export class JuegoNave extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 60, lejos: 400, brillo: { fuerza: 0.6, radio: 0.45, umbral: 0.85 } });
    this.musica = audio.techno;
    this.cosas = [];
    this.vivos = [];
    this.idx = 0;
    this.t = 0;
    this.cancion = null;
    this.viaje = 2.2;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    const fondo = texturaNebulosa();
    fondo.mapping = THREE.EquirectangularReflectionMapping;
    e.background = fondo;
    e.environment = entorno();
    e.environmentIntensity = 0.5;
    e.fog = new THREE.Fog('#05030f', 60, 120);
    this.camara.position.set(0, 1.4, 7.5);
    this.camara.lookAt(0, 0, -30);
    e.add(new THREE.HemisphereLight('#a8b8ff', '#301040', 1.2));
    const luz = new THREE.DirectionalLight('#ffffff', 2);
    luz.position.set(3, 6, 8);
    e.add(luz);
    // estrellas que pasan volando
    const pos = new Float32Array(N_ESTRELLAS * 3);
    for (let i = 0; i < N_ESTRELLAS; i++) pos.set([azar(-40, 40), azar(-25, 25), azar(-LEJOS - 30, 10)], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.estrellas = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#cfd8ff', size: 0.18, toneMapped: false, transparent: true, opacity: 0.9 }));
    e.add(this.estrellas);
    // piezas compartidas
    this.geoAro = new THREE.TorusGeometry(R_ARO, 0.11, 12, 48);
    this.geoDisco = new THREE.CircleGeometry(R_ARO, 40);
    this.matDisco = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
    this.geoRoca = new THREE.IcosahedronGeometry(0.9, 1);
    const p = this.geoRoca.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      v.multiplyScalar(azar(0.8, 1.2));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    this.geoRoca.computeVertexNormals();
    this.matRoca = new THREE.MeshStandardMaterial({ color: '#7a6a5e', roughness: 0.95, flatShading: true, emissive: '#ff5a1a', emissiveIntensity: 0.15 });
    this.matAro = [neon('#21f0ff', 1.5), neon('#ff2fd6', 1.5), neon('#ffd84a', 1.8)];
    this.carril = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      for (let k = 0; k < 30; k++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.6), neon(i ? '#ff2fd6' : '#21f0ff', 1.4));
        m.position.set(i ? 9 : -9, -5, -k * 4);
        g.add(m);
      }
      e.add(g);
      this.carril.push(g);
    }
  }

  crearNave(color) {
    const g = new THREE.Group();
    const casco = new THREE.MeshPhysicalMaterial({ color, metalness: 0.6, roughness: 0.25, clearcoat: 1 });
    const gris = new THREE.MeshStandardMaterial({ color: '#d7dbe6', metalness: 0.8, roughness: 0.3 });
    const cuerpo = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.9, 12).rotateX(-Math.PI / 2), casco);
    cuerpo.position.z = -0.2;
    const cabina = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#9fe8ff', metalness: 0.2, roughness: 0.05, transmission: 0.3, clearcoat: 1 }));
    cabina.scale.set(1, 0.7, 1.6);
    cabina.position.set(0, 0.2, -0.15);
    const ala = new THREE.Shape();
    ala.moveTo(0, 0.5);
    ala.lineTo(1.3, -0.3);
    ala.lineTo(1.3, -0.55);
    ala.lineTo(0, -0.4);
    const geoAla = new THREE.ExtrudeGeometry(ala, { depth: 0.05, bevelEnabled: false }).rotateX(Math.PI / 2);
    for (const l of [-1, 1]) {
      const a = new THREE.Mesh(geoAla, gris);
      a.scale.x = l;
      a.position.set(0, 0, 0.35);
      g.add(a);
      const punta = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), neon(color, 2.2));
      punta.position.set(l * 1.3, 0, 0.75);
      g.add(punta);
    }
    const aleta = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.5), casco);
    aleta.position.set(0, 0.28, 0.55);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.3, 14).rotateX(Math.PI / 2), gris);
    motor.position.z = 0.85;
    const fuego = new THREE.Mesh(new THREE.CircleGeometry(0.19, 16), neon(color, 3));
    fuego.position.z = 1.01;
    const h = halo(color, 1.2, 0.6);
    h.position.z = 1.1;
    g.add(cuerpo, cabina, aleta, motor, fuego, h);
    g.scale.setScalar(1.1);
    this.escena.add(g);
    return { g, halo: h };
  }

  preparar(opc) {
    const cancion = cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad');
    this.cancion = cancion;
    const dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.viaje = dif.viaje;
    for (const a of this.vivos) this.escena.remove(a.m);
    this.cosas = generarRuta(cancion, dif);
    this.lista = compases(cancion);
    this.compasDur = duracionCompas(cancion);
    this.idx = 0;
    this.vivos = [];
    this.t = 0;
    this.total = this.cosas.filter((c) => c.tipo !== 'roca').length;
    this.matAro[0].color.set(cancion.colores[0]).multiplyScalar(1.5);
    this.matAro[1].color.set(cancion.colores[1]).multiplyScalar(1.5);
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, racha: 0, mejor: 0, aros: 0 });
  }

  nuevoJugador() {
    return { tx: 0, ty: 0, vx: 0, vy: 0, racha: 0, mejor: 0, aros: 0, golpe: 0, nave: null, px: 0, py: 0 };
  }

  alEntrar(j) {
    j.nave = this.crearNave(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.nave) this.escena.remove(j.nave.g);
    super.quitar(token);
  }

  alMensaje(j, m) {
    if (m.t !== 'p') return;
    j.tx = limitar((Number(m.x) || 0) * 1.1, -1.1, 1.1);
    j.ty = limitar((Number(m.y) || 0) * 1.1, -1, 1);
  }

  detalle(j) {
    return `${j.aros} aros · mejor racha ${j.mejor} · ${this.total ? Math.round((j.aros / this.total) * 100) : 0}%`;
  }

  seccion() {
    if (!this.jugando || !this.cancion) return 'pausa';
    const b = Math.floor(this.t / this.compasDur);
    return (this.lista[b] && this.lista[b].seccion) || 'final';
  }

  pulso() {
    if (!this.cancion) return 0.2;
    const beat = 60 / this.cancion.bpm;
    const f = ((((this.jugando ? this.t : this.reloj) / beat) % 1) + 1) % 1;
    return Math.exp(-f * 5) * (this.seccion() === 'pausa' ? 0.3 : 1);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) {
      j.tx = i ? Math.sin(k * 0.08) * 0.6 : -0.5;
      j.ty = i++ ? 0.3 : Math.cos(k * 0.1) * 0.3;
    }
  }

  crearCosa(c) {
    let m;
    if (c.tipo === 'roca') {
      m = new THREE.Mesh(this.geoRoca, this.matRoca);
    } else {
      m = new THREE.Group();
      const aro = new THREE.Mesh(this.geoAro, c.tipo === 'oro' ? this.matAro[2] : this.matAro[this.idx % 2]);
      m.add(aro, new THREE.Mesh(this.geoDisco, this.matDisco));
      if (c.tipo === 'oro') {
        const h = halo('#ffd84a', 6, 0.5);
        m.add(h);
      }
    }
    m.position.set(c.x * EX, c.y * EY, -LEJOS);
    this.escena.add(m);
    return m;
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (this.jugando) this.t = this.musica.tiempo();
    const k = 1 - Math.exp(-dt * 10);
    for (const j of this.jugadores.values()) {
      const nx = j.px + (j.tx - j.px) * k;
      const ny = j.py + (j.ty - j.py) * k;
      j.vx = (nx - j.px) / Math.max(dt, 1e-3);
      j.vy = (ny - j.py) / Math.max(dt, 1e-3);
      j.px = nx;
      j.py = ny;
      j.golpe = Math.max(0, j.golpe - dt);
      if (!j.nave) continue;
      const g = j.nave.g;
      g.visible = j.activo && !(j.golpe > 0 && Math.floor(this.reloj * 16) % 2);
      g.position.set(j.px * EX, j.py * EY + Math.sin(this.reloj * 3 + j.px) * 0.05, 0);
      g.rotation.set(limitar(j.vy * 0.12, -0.5, 0.5), -limitar(j.vx * 0.06, -0.3, 0.3), -limitar(j.vx * 0.35, -1, 1));
      j.nave.halo.scale.setScalar(1.1 + Math.random() * 0.4);
    }
    if (this.jugando) {
      while (this.idx < this.cosas.length && this.cosas[this.idx].t - this.t <= this.viaje) {
        const c = this.cosas[this.idx++];
        this.vivos.push({ ...c, hecho: false, giro: Math.random() * 6, m: this.crearCosa(c), fin: 0 });
      }
    }
    const naves = this.activos();
    const pulso = this.pulso();
    for (const a of this.vivos) {
      a.z = (a.t - this.t) / this.viaje;
      a.giro += dt;
      if (a.fin > 0) {
        a.fin -= dt;
        a.m.scale.setScalar(1 + (0.18 - a.fin) * 0.8);
        continue;
      }
      a.m.position.z = -a.z * LEJOS;
      if (a.tipo === 'roca') a.m.rotation.set(a.giro, a.giro * 0.7, 0);
      else a.m.scale.setScalar(1 + pulso * 0.08);
      if (a.hecho || a.z > 0) continue;
      a.hecho = true;
      if (a.tipo === 'roca') {
        for (const j of naves) {
          if (Math.hypot(j.px - a.x, j.py - a.y) < 0.28 && j.golpe <= 0) {
            j.golpe = 1;
            j.racha = 0;
            j.puntos = Math.max(0, j.puntos - 100);
            this.temblor = 1;
            this.chispas3d.emitir(a.m.position.clone(), '#ff7b2f', 40, { vel: 6, vida: 0.6, tam: 0.12, grav: 0, brillo: 2.5 });
            this.texto3D(a.m.position.clone().add(new THREE.Vector3(0, 1, 0)), '-100', '#ff4d6d', 0.9);
            this.musica.mina();
            this.avisar(j, 'malo');
          }
        }
        continue;
      }
      let alguno = false;
      for (const j of naves) {
        if (Math.hypot(j.px - a.x, (j.py - a.y) * 1.25) < 0.42) {
          alguno = true;
          j.racha++;
          j.mejor = Math.max(j.mejor, j.racha);
          j.aros++;
          const pts = (a.tipo === 'oro' ? 300 : 100) * Math.min(5, 1 + Math.floor(j.racha / 8));
          j.puntos += pts;
          this.texto3D(new THREE.Vector3(j.px * EX, j.py * EY + 1.2, 0), `+${pts}`, j.color, 0.8);
          this.avisar(j, 'aro', { racha: j.racha });
        } else if (j.racha) {
          j.racha = 0;
          this.avisar(j, 'fallo');
        }
      }
      if (alguno) {
        const mejor = Math.max(...naves.map((j) => j.racha));
        this.musica.corte(mejor, a.tipo === 'oro');
        this.chispas3d.emitir(a.m.position.clone(), a.tipo === 'oro' ? '#ffd84a' : this.cancion ? this.cancion.colores[0] : '#21f0ff', 40, { vel: 5, vida: 0.5, tam: 0.08, grav: 0, brillo: 2.5 });
        a.fin = 0.18;
        a.paso = true;
      }
    }
    const quedan = [];
    for (const a of this.vivos) {
      if ((a.fin <= 0 && a.z < -0.08) || (a.paso && a.fin <= 0)) this.escena.remove(a.m);
      else quedan.push(a);
    }
    this.vivos = quedan;
    // estrellas y líneas laterales
    const sec = this.seccion();
    const vel = this.jugando ? 40 + (sec === 'drop' ? 35 : 0) : 12;
    const p = this.estrellas.geometry.getAttribute('position');
    for (let i = 0; i < N_ESTRELLAS; i++) {
      let z = p.getZ(i) + vel * dt;
      if (z > 10) z -= LEJOS + 40;
      p.setZ(i, z);
    }
    p.needsUpdate = true;
    for (const c of this.carril) {
      for (const m of c.children) {
        m.position.z += vel * dt;
        if (m.position.z > 10) m.position.z -= 120;
      }
    }
    if (this.pase) this.pase.strength = 0.5 + pulso * (sec === 'drop' ? 0.35 : 0.1);
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    for (const j of this.activos()) {
      if (!j.nave) continue;
      const p = this.aPantalla(new THREE.Vector3(j.px * EX, j.py * EY - 0.9, 0));
      rotulo(c, j.racha > 1 ? `${j.nombre} · ${j.racha}` : j.nombre, p.x, p.y + fs, { tam: fs, color: j.color, alfa: performance.now() - j.visto > 3000 ? 0.4 : 1 });
    }
    if (this.cancion) hud(c, w, h, [`🚀 ${this.cancion.nombre}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  destruir() {
    for (const g of [this.geoAro, this.geoDisco, this.geoRoca]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'nave',
  nombre: 'Ruta Estelar',
  color: '#13a8b8',
  resumen: 'Pilota tu nave por el espacio y atraviesa los anillos al ritmo.',
  como: 'Apunta el celular hacia donde quieres que vaya tu nave. Pasa por el centro de los anillos (los dorados valen triple) y esquiva los asteroides.',
  control: { tipo: 'apuntar', clave: 'nave', titulo: '🚀 CENTRAR', ayuda: 'Apunta al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new JuegoNave(canvas, audio),
  musica: (audio, opc) => audio.techno.tocar(cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad')),
};
