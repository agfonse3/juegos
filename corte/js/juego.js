import { compases, duracionCompas, cancionPorId, DIFICULTADES } from './canciones.js?v=3';
import { generarMapa } from './mapa.js?v=3';
import { Juego3D, THREE, limitar, azar, neon, fondoEstrellado, entorno } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=3';

const ANTES = 0.16;
const DESPUES = -0.1;
const VEL_CORTE = 0.9;
const PLANO = 3.5; // distancia de la cámara a la que se cortan los cristales
const FONDO = 45; // distancia que recorren antes de llegar
const RG = 0.36; // radio del cristal
const FOV = 70;
const ANILLOS = 18;
const SEP_ANILLO = 3.2;
const LARGO_HOJA = 0.26; // largo de la hoja en fracción de la altura de pantalla

const CANCION_POR_DIF = { facil: 'pulso', normal: 'ciudad', dificil: 'turbo' };

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? limitar(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function enTriangulo(p, a, b, c) {
  const d1 = (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
  const d2 = (p.x - c.x) * (b.y - c.y) - (b.x - c.x) * (p.y - c.y);
  const d3 = (p.x - a.x) * (c.y - a.y) - (c.x - a.x) * (p.y - a.y);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

const profundidad = (z) => PLANO + z * (z > 0 ? FONDO : 25);
const ARRIBA = new THREE.Vector3(0, 1, 0);

class NivelCorte extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { brillo: { fuerza: 0.6, radio: 0.5, umbral: 0.55 }, fov: FOV, lejos: 200 });
    this.notas = [];
    this.idx = 0;
    this.activos = [];
    this.mitades = [];
    this.cancion = null;
    this.lista = [];
    this.compasDur = 2;
    this.viaje = 2;
    this.t = 0;
    this.destello = 0;
    this.colorDestello = '#ff2050';
    this.mats = new Map();
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#04010b');
    e.fog = new THREE.FogExp2('#04010b', 0.028);
    e.environment = entorno();
    e.environmentIntensity = 0.6;
    e.add(new THREE.AmbientLight('#6a5cff', 0.6));
    const luz = new THREE.DirectionalLight('#ffffff', 1.4);
    luz.position.set(0, 3, 4);
    e.add(luz);
    this.camara.position.set(0, 0, 0);
    this.camara.lookAt(0, 0, -1);
    fondoEstrellado(e, { n: 800, radio: 150, tam: 0.5 }).material.fog = false;

    this.geoGema = new THREE.OctahedronGeometry(RG, 0);
    this.geoGema.scale(1, 1.25, 1);
    this.geoOro = new THREE.IcosahedronGeometry(RG * 1.05, 0);
    this.geoMina = new THREE.IcosahedronGeometry(RG * 0.75, 1);
    this.bordesGema = new THREE.EdgesGeometry(this.geoGema);
    this.bordesOro = new THREE.EdgesGeometry(this.geoOro);
    this.geoPua = new THREE.ConeGeometry(0.07, 0.3, 6);
    this.geoPua.translate(0, RG * 0.75 + 0.1, 0);

    // túnel de marcos de neón
    this.matAnillo = [neon('#21f0ff', 1), neon('#ff2fd6', 1)];
    this.anillos = [];
    const marco = (ancho, alto, grosor, mat) => {
      const g = new THREE.Group();
      for (const [w, h, x, y] of [[ancho, grosor, 0, alto / 2], [ancho, grosor, 0, -alto / 2], [grosor, alto, ancho / 2, 0], [grosor, alto, -ancho / 2, 0]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, grosor), mat);
        m.position.set(x, y, 0);
        g.add(m);
      }
      return g;
    };
    for (let i = 0; i < ANILLOS; i++) {
      const a = marco(9, 5.6, 0.06, this.matAnillo[i % 2]);
      a.userData.i = i;
      e.add(a);
      this.anillos.push(a);
    }
    // piso y techo de rejilla
    this.rejillas = [];
    for (const y of [-2.8, 2.8]) {
      const r = new THREE.GridHelper(120, 60, '#ff2fd6', '#5b2bff');
      r.material.toneMapped = false;
      r.material.transparent = true;
      r.material.opacity = y < 0 ? 0.6 : 0.2;
      r.position.set(0, y, -50);
      e.add(r);
      this.rejillas.push(r);
    }
    // láseres que barren en los drops
    this.laseres = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 90), neon(i % 2 ? '#21f0ff' : '#ff2fd6', 1.6, { transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      l.geometry.translate(0, 0, 45);
      const pivote = new THREE.Group();
      pivote.position.set(i < 2 ? -7 : 7, i % 2 ? 4 : -3.5, -70);
      pivote.add(l);
      e.add(pivote);
      this.laseres.push(pivote);
    }
  }

  matGema(color, tipo) {
    const clave = tipo + color;
    if (!this.mats.has(clave)) {
      const c = new THREE.Color(color);
      let m;
      if (tipo === 'mina') m = new THREE.MeshStandardMaterial({ color: '#3a0612', emissive: '#ff2050', emissiveIntensity: 0.8, roughness: 0.4, metalness: 0.6, flatShading: true });
      else if (tipo === 'oro') m = new THREE.MeshStandardMaterial({ color: '#ffcc33', emissive: '#ffb000', emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.9, flatShading: true });
      else m = new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.05, metalness: 0.1, transmission: 0, clearcoat: 1, flatShading: true });
      this.mats.set(clave, m);
      this.mats.set(clave + 'borde', new THREE.LineBasicMaterial({ color: c.clone().multiplyScalar(tipo === 'oro' ? 1.6 : 1.8), toneMapped: false }));
    }
    return { cuerpo: this.mats.get(clave), borde: this.mats.get(clave + 'borde') };
  }

  crearMalla(a) {
    const { cuerpo, borde } = this.matGema(a.color, a.tipo);
    const g = new THREE.Group();
    const geo = a.tipo === 'mina' ? this.geoMina : a.tipo === 'oro' ? this.geoOro : this.geoGema;
    const m = new THREE.Mesh(geo, cuerpo);
    g.add(m);
    if (a.tipo === 'mina') {
      const pos = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
      const vistos = new Set();
      for (let i = 0; i < pos.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(pos, i).normalize();
        const k = v.toArray().map((n) => n.toFixed(2)).join();
        if (vistos.has(k)) continue;
        vistos.add(k);
        const p = new THREE.Mesh(this.geoPua, cuerpo);
        p.quaternion.setFromUnitVectors(ARRIBA, v);
        g.add(p);
      }
    } else {
      g.add(new THREE.LineSegments(a.tipo === 'oro' ? this.bordesOro : this.bordesGema, borde));
    }
    this.escena.add(g);
    return g;
  }

  ajustar(ancho, alto) {
    super.ajustar(ancho, alto);
    this.tan = Math.tan(((FOV / 2) * Math.PI) / 180);
    this.r0 = (RG / (PLANO * this.tan)) * (this.h / 2) * 1.15;
  }

  // Punto del mundo a cierta distancia que cae justo bajo un píxel de la pantalla.
  enPlano(px, py, d) {
    const nx = (px / this.w) * 2 - 1;
    const ny = 1 - (py / this.h) * 2;
    return new THREE.Vector3(nx * d * this.tan * this.camara.aspect, ny * d * this.tan, -d);
  }

  colores() {
    return this.cancion ? this.cancion.colores : ['#21f0ff', '#ff2fd6'];
  }

  seccion() {
    if (!this.jugando) return 'pausa';
    const b = Math.floor(this.t / this.compasDur);
    return (this.lista[b] && this.lista[b].seccion) || 'final';
  }

  preparar(opc) {
    const cancion = cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad');
    const dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    this.cancion = cancion;
    this.lista = compases(cancion);
    this.compasDur = duracionCompas(cancion);
    this.viaje = dif.viaje;
    for (const a of this.activos) this.escena.remove(a.malla);
    for (const m of this.mitades) this.quitarMitad(m);
    // con más jugadores salen más cristales, porque cada quien corta solo los de su color
    const n = Math.max(1, [...this.jugadores.values()].filter((j) => j.activo).length);
    const difMapa = { ...dif, densidad: Math.min(1, dif.densidad * (1 + 0.12 * (n - 1))), hueco: dif.hueco * Math.max(0.6, 1 - 0.1 * (n - 1)) };
    this.notas = generarMapa(cancion, difMapa, n);
    this.turno = 0;
    this.ultimaT = -1;
    this.idx = 0;
    this.activos = [];
    this.mitades = [];
    this.t = 0;
    const [c1, c2] = cancion.colores;
    this.matAnillo[0].color.set(c1);
    this.matAnillo[1].color.set(c2);
    this.rejillas[0].material.color.set(c2);
    for (const j of this.jugadores.values()) Object.assign(j, { combo: 0, maxCombo: 0, puntos: 0, cortes: 0 });
  }

  nuevoJugador() {
    return { punta: null, previa: null, empu: null, empuPrev: null, vel: 0, combo: 0, maxCombo: 0, cortes: 0, estela: [], hoja: null };
  }

  alEntrar(j) {
    const g = new THREE.Group();
    const brillo = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.016, 1, 10, 1, true), neon(j.color, 1.7, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    brillo.geometry.translate(0, 0.5, 0);
    const nucleo = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 1, 8), neon('#ffffff', 1.5));
    nucleo.geometry.translate(0, 0.5, 0);
    const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 12), new THREE.MeshStandardMaterial({ color: '#22222e', metalness: 0.8, roughness: 0.3 }));
    mango.geometry.translate(0, -0.21, 0);
    const guarda = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 20), neon(j.color, 1.8));
    guarda.rotation.x = Math.PI / 2;
    g.add(brillo, nucleo, mango, guarda);
    this.escena.add(g);
    // estela: cinta de triángulos entre el mango y la punta
    const N = 26;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const idx = [];
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    const estela = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    estela.frustumCulled = false;
    this.escena.add(estela);
    j.hoja = { g, brillo, nucleo, guarda, estela, N, pasos: [] };
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.hoja) this.escena.remove(j.hoja.g, j.hoja.estela);
    super.quitar(token);
  }

  demo(k) {
    let i = 0;
    for (const j of this.jugadores.values()) {
      j.x = i ? Math.cos(k * 0.3) * 0.8 : Math.sin(k * 0.35) * 0.9;
      j.y = i++ ? Math.sin(k * 0.17) * 0.5 : Math.cos(k * 0.21) * 0.4;
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (this.jugando) this.t = this.audio.techno.tiempo();
    if (this.jugando) {
      const [c1, c2] = this.colores();
      while (this.idx < this.notas.length && this.notas[this.idx].t - this.t <= this.viaje) {
        const n = this.notas[this.idx++];
        const a = { ...n, z: 1, rot: new THREE.Euler(azar(0, 6), azar(0, 6), azar(0, 6)), giro: new THREE.Vector3(azar(-2, 2), azar(-2, 2), azar(-1, 1)), hecho: false, fallada: false };
        a.dueno = null;
        if (n.tipo === 'gema') {
          const dueno = this.siguienteDueno(n);
          a.dueno = dueno ? dueno.token : null;
          a.color = dueno ? dueno.color : n.x < 0 ? c1 : c2;
        } else a.color = n.tipo === 'oro' ? '#ffd84a' : '#ff2050';
        a.malla = this.crearMalla(a);
        this.activos.push(a);
      }
    }
    for (const a of this.activos) {
      a.z = (a.t - this.t) / this.viaje;
      a.rot.x += a.giro.x * dt;
      a.rot.y += a.giro.y * dt;
      a.rot.z += a.giro.z * dt;
      a.malla.position.set(a.x * 2.1, a.y * 1.5, -profundidad(a.z));
      a.malla.rotation.copy(a.rot);
      const llega = limitar(1 - a.z, 0, 1);
      a.malla.scale.setScalar(a.tipo === 'mina' ? 1 + Math.sin(this.reloj * 12) * 0.08 : 0.7 + llega * 0.3);
    }

    const lista = this.activos ? this.activos : [];
    const espadas = [...this.jugadores.values()].filter((j) => j.activo);
    const k = 1 - Math.exp(-dt * 30);
    const largo = this.h * LARGO_HOJA;
    espadas.forEach((e) => {
      e.sx += (e.x - e.sx) * k;
      e.sy += (e.y - e.sy) * k;
      const punta = { x: this.w / 2 + e.sx * this.w * 0.42, y: this.h / 2 - e.sy * this.h * 0.42 };
      const prev = e.previa || punta;
      // la hoja se inclina hacia los lados según dónde apuntas y se arrastra al moverla, como una espada de verdad
      const vx = (punta.x - prev.x) / Math.max(dt, 1 / 240) / this.h;
      const vy = (punta.y - prev.y) / Math.max(dt, 1 / 240) / this.h;
      const meta = limitar(e.sx * 0.55 - vx * 0.18, -1.25, 1.25);
      e.incl = (e.incl || 0) + (meta - (e.incl || 0)) * (1 - Math.exp(-dt * 14));
      const mango = { x: punta.x - Math.sin(e.incl) * largo, y: punta.y + Math.cos(e.incl) * largo };
      const P3 = this.enPlano(punta.x, punta.y, PLANO);
      const M3 = this.enPlano(mango.x, mango.y, PLANO - 0.5);
      const empu = this.aPantalla(M3.clone().lerp(P3, 0.25));
      e.punta = punta;
      e.empu = empu;
      e.mango = mango;
      if (!e.previa) {
        e.previa = punta;
        e.empuPrev = empu;
      }
      const v = Math.hypot(vx, vy);
      e.vel = Math.max(v, e.vel - dt * 7);
      this.moverHoja(e, M3, P3, dt);
    });
    for (const j of this.jugadores.values()) if (j.hoja) j.hoja.g.visible = j.hoja.estela.visible = j.activo;

    for (const a of lista) {
      if (a.hecho || a.z > ANTES || a.z < DESPUES) continue;
      const p = this.aPantalla(a.malla.position);
      const r = this.r0 * (PLANO / profundidad(a.z));
      for (const e of espadas) {
        if (!e.punta) continue;
        if (a.tipo === 'mina') {
          if (this.toca(e, p, r * 0.7, false)) {
            this.explotar(a, e);
            break;
          }
        } else if (e.vel > VEL_CORTE && this.puedeCortar(e, a) && this.toca(e, p, r, true)) {
          this.cortar(a, e, p);
          break;
        }
      }
    }
    for (const a of lista) {
      if (!a.hecho && a.tipo !== 'mina' && a.z < DESPUES) {
        a.hecho = true;
        a.fallada = true;
        this.fallar(a, espadas);
      }
    }
    const quedan = [];
    for (const a of lista) {
      if ((!a.hecho || a.fallada) && a.z > -0.12) quedan.push(a);
      else this.escena.remove(a.malla);
    }
    this.activos = quedan;
    for (const e of espadas) {
      e.previa = e.punta;
      e.empuPrev = e.empu;
    }
    this.actualizarMitades(dt);
    this.animarTunel(dt);
    this.destello = Math.max(0, this.destello - dt * 2.5);
  }

  moverHoja(e, M3, P3, dt) {
    const h = e.hoja;
    if (!h) return;
    const dir = P3.clone().sub(M3);
    const largo = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(ARRIBA, dir);
    h.g.position.copy(M3);
    h.g.quaternion.copy(q);
    h.brillo.scale.y = largo;
    h.nucleo.scale.y = largo;
    const rapido = limitar(e.vel / 3, 0, 1);
    h.brillo.material.opacity = 0.55 + rapido * 0.45;
    h.pasos.push({ a: M3.clone().lerp(P3, 0.3), b: P3.clone(), t: this.reloj });
    while (h.pasos.length > h.N || (h.pasos.length && this.reloj - h.pasos[0].t > 0.1)) h.pasos.shift();
    const pos = h.estela.geometry.getAttribute('position');
    const col = h.estela.geometry.getAttribute('color');
    const c = new THREE.Color(e.color);
    const n = h.pasos.length;
    for (let i = 0; i < h.N; i++) {
      const p = h.pasos[Math.min(i, n - 1)] || { a: M3, b: P3 };
      pos.setXYZ(i * 2, p.a.x, p.a.y, p.a.z);
      pos.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z);
      const f = n > 1 ? (Math.min(i, n - 1) / (n - 1)) ** 2 * 0.55 * (0.15 + rapido * 0.85) : 0;
      col.setXYZ(i * 2, c.r * f * 0.3, c.g * f * 0.3, c.b * f * 0.3);
      col.setXYZ(i * 2 + 1, c.r * f, c.g * f, c.b * f);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  animarTunel(dt) {
    const bpm = this.cancion ? this.cancion.bpm : 120;
    const tiempo = this.jugando ? this.t : this.reloj;
    const pulsos = (tiempo * bpm) / 60;
    const golpe = Math.exp(-(pulsos % 1) * 5);
    const sec = this.seccion();
    const fuerza = sec === 'drop' ? 1.6 : sec === 'sube' ? 1.1 : 0.7;
    const avance = pulsos * SEP_ANILLO * 0.5;
    const L = ANILLOS * SEP_ANILLO;
    for (const a of this.anillos) {
      const z = -((((a.userData.i * SEP_ANILLO - avance) % L) + L) % L) - 5;
      a.position.z = z;
      a.rotation.z = Math.sin(pulsos * 0.25 + z * 0.05) * 0.06;
      const s = 1 + (sec === 'drop' ? golpe * 0.05 : 0);
      a.scale.set(s, s, 1);
    }
    const [c1, c2] = this.colores();
    this.matAnillo[0].color.set(c1).multiplyScalar(0.45 + fuerza * (0.25 + golpe * 0.7));
    this.matAnillo[1].color.set(c2).multiplyScalar(0.45 + fuerza * (0.25 + golpe * 0.7));
    for (const r of this.rejillas) r.position.z = -50 + (avance % 2);
    this.laseres.forEach((l, i) => {
      l.visible = sec === 'drop';
      l.rotation.y = Math.sin(pulsos * 0.5 + i) * 0.35 + (i < 2 ? 0.15 : -0.15);
      l.rotation.x = Math.cos(pulsos * 0.37 + i * 2) * 0.12;
    });
    if (this.pase) this.pase.strength = 0.5 + (sec === 'drop' ? 0.2 + golpe * 0.25 : 0.05);
  }

  toca(e, p, r, barrido) {
    if (distSeg(p.x, p.y, e.previa.x, e.previa.y, e.punta.x, e.punta.y) < r) return true;
    if (distSeg(p.x, p.y, e.empu.x, e.empu.y, e.punta.x, e.punta.y) < r * 0.8) return true;
    if (barrido && (enTriangulo(p, e.empuPrev, e.previa, e.punta) || enTriangulo(p, e.empuPrev, e.punta, e.empu))) return true;
    return false;
  }

  // Reparte los cristales normales entre los jugadores conectados, por turnos;
  // dos cristales que llegan al mismo tiempo van a jugadores distintos.
  siguienteDueno(n) {
    const lista = [...this.jugadores.values()].filter((j) => j.activo);
    if (!lista.length) return null;
    if (this.ultimaT === n.t) this.turno++;
    else this.turno = (this.turno || 0) + 1;
    this.ultimaT = n.t;
    return lista[this.turno % lista.length];
  }

  // Solo el dueño corta sus cristales; el dorado es de todos. Si el dueño se fue, cualquiera puede.
  puedeCortar(e, a) {
    if (a.tipo !== 'gema' || !a.dueno || a.dueno === e.token) return true;
    const d = this.jugadores.get(a.dueno);
    return !d || !d.activo;
  }

  cortar(a, e, p) {
    a.hecho = true;
    let ang = Math.atan2(e.punta.y - e.previa.y, e.punta.x - e.previa.x);
    if (Math.hypot(e.punta.x - e.previa.x, e.punta.y - e.previa.y) < 2) ang = Math.atan2(e.punta.y - e.empu.y, e.punta.x - e.empu.x);
    const perfecto = Math.abs(a.z) < 0.06;
    const oro = a.tipo === 'oro';
    e.combo++;
    e.maxCombo = Math.max(e.maxCombo, e.combo);
    e.cortes++;
    const mult = Math.min(5, 1 + Math.floor(e.combo / 8));
    const base = (oro ? 300 : 100) + (perfecto ? 50 : 0) + Math.round(limitar((e.vel - VEL_CORTE) / 2, 0, 1) * 30);
    const pts = base * mult;
    e.puntos += pts;

    const dir = new THREE.Vector3(Math.cos(ang), -Math.sin(ang), 0);
    const normal = new THREE.Vector3(Math.sin(ang), Math.cos(ang), 0);
    this.partir(a, dir, normal);
    const pos = a.malla.position.clone();
    this.chispas3d.emitir(pos, a.color, oro ? 40 : 24, { vel: 4, vida: 0.6, tam: 0.05, grav: 3, dir, abre: 0.9, brillo: 2.5 });
    this.chispas3d.emitir(pos, '#ffffff', 10, { vel: 3, vida: 0.35, tam: 0.03, grav: 0, brillo: 3 });
    const tam = Math.round(this.r0 * 0.55);
    this.texto(p.x, p.y - this.r0 * 1.2, `+${pts}`, a.color, 0.9, tam);
    if (perfecto) this.texto(p.x, p.y - this.r0 * 2.1, '¡PERFECTO!', '#ffffff', 0.7, Math.round(tam * 0.7));
    this.audio.techno.corte(e.combo, oro);
    this.enviar(e.token, { t: 'fx', k: 'bueno', puntos: e.puntos });
  }

  // Parte la malla del cristal en dos mitades con planos de recorte.
  partir(a, dir, normal) {
    const malla = a.malla.children[0];
    const qInv = a.malla.quaternion.clone().invert();
    for (const lado of [-1, 1]) {
      const mat = malla.material.clone();
      const local = new THREE.Plane(normal.clone().multiplyScalar(lado).applyQuaternion(qInv), 0);
      mat.clippingPlanes = [new THREE.Plane()];
      mat.side = THREE.DoubleSide;
      mat.emissiveIntensity = 0.9;
      const m = new THREE.Mesh(malla.geometry, mat);
      m.position.copy(a.malla.position);
      m.quaternion.copy(a.malla.quaternion);
      m.scale.copy(a.malla.scale);
      this.escena.add(m);
      this.mitades.push({
        m,
        local,
        v: dir.clone().multiplyScalar(1.6).addScaledVector(normal, lado * 2.2).add(new THREE.Vector3(0, 0.8, 1.5)),
        giro: new THREE.Vector3(azar(-6, 6), azar(-6, 6), lado * 4),
        vida: 0.8,
      });
    }
    this.escena.remove(a.malla);
  }

  quitarMitad(h) {
    this.escena.remove(h.m);
    h.m.material.dispose();
  }

  actualizarMitades(dt) {
    const quedan = [];
    for (const h of this.mitades) {
      h.vida -= dt;
      if (h.vida <= 0) {
        this.quitarMitad(h);
        continue;
      }
      h.v.y -= 7 * dt;
      h.m.position.addScaledVector(h.v, dt);
      h.m.rotation.x += h.giro.x * dt;
      h.m.rotation.y += h.giro.y * dt;
      h.m.rotation.z += h.giro.z * dt;
      h.m.updateMatrixWorld();
      h.m.material.clippingPlanes[0].copy(h.local).applyMatrix4(h.m.matrixWorld);
      h.m.material.opacity = 1;
      quedan.push(h);
    }
    this.mitades = quedan;
  }

  explotar(a, e) {
    a.hecho = true;
    e.combo = 0;
    e.puntos = Math.max(0, e.puntos - 150);
    const pos = a.malla.position.clone();
    this.escena.remove(a.malla);
    this.chispas3d.emitir(pos, '#ff2050', 50, { vel: 5, vida: 0.7, tam: 0.06, grav: 2, brillo: 3 });
    this.chispas3d.emitir(pos, '#ffb020', 25, { vel: 3, vida: 0.5, tam: 0.05, grav: 2, brillo: 3 });
    this.temblor = 1;
    this.destello = 0.45;
    this.colorDestello = '#ff2050';
    const p = this.aPantalla(pos);
    this.texto(p.x, p.y - this.r0, '-150', '#ff4d6d', 0.9, Math.round(this.r0 * 0.55));
    this.audio.techno.mina();
    this.enviar(e.token, { t: 'fx', k: 'malo', puntos: e.puntos });
  }

  fallar(a, espadas) {
    const p = this.aPantalla(new THREE.Vector3(a.x * 2.1, a.y * 1.5, -PLANO));
    let cercana = null;
    const dueno = a.dueno && this.jugadores.get(a.dueno);
    if (dueno && dueno.activo) cercana = dueno;
    else if (a.tipo === 'gema') {
      let mejor = Infinity;
      for (const e of espadas) {
        if (!e.punta) continue;
        const d = Math.hypot(e.punta.x - p.x, e.punta.y - p.y);
        if (d < mejor) {
          mejor = d;
          cercana = e;
        }
      }
    }
    this.texto(p.x, p.y, 'FALLO', '#9a9ab8', 0.6, Math.round(this.r0 * 0.4));
    if (cercana) {
      cercana.combo = 0;
      this.audio.techno.fallo();
      this.enviar(cercana.token, { t: 'fx', k: 'fallo', puntos: cercana.puntos });
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    if (this.destello > 0) {
      c.globalAlpha = this.destello * 0.5;
      c.fillStyle = this.colorDestello;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    const espadas = [...this.jugadores.values()].filter((j) => j.activo);
    const fs = Math.max(12, Math.round(h * 0.022));
    for (const e of espadas) {
      if (!e.mango) continue;
      const x = limitar(e.mango.x, fs * 3, w - fs * 3);
      const y = Math.min(h - fs * 1.6, e.mango.y + fs * 1.6);
      const fuera = performance.now() - e.visto > 3000;
      rotulo(c, e.combo > 1 ? `${e.nombre} x${Math.min(5, 1 + Math.floor(e.combo / 8))} · ${e.combo}` : e.nombre, x, y, { tam: fs, color: e.color, alfa: fuera ? 0.4 : 1 });
    }
    if (this.cancion) hud(c, w, h, [`♪ ${this.cancion.nombre}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  detalle(j) {
    return `racha máx. ${j.maxCombo} · ${j.cortes} cortes`;
  }

  destruir() {
    for (const h of this.mitades) h.m.material.dispose();
    for (const m of this.mats.values()) m.dispose();
    for (const g of [this.geoGema, this.geoOro, this.geoMina, this.bordesGema, this.bordesOro, this.geoPua]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'corte',
  nombre: 'Corte Neón',
  color: '#8a4fd6',
  resumen: 'Corta cristales en un túnel de neón al ritmo del techno.',
  como: 'Sostén el celular como el mango de una espada y muévelo rápido a través de los cristales. Esquiva las minas rojas con púas.',
  control: { tipo: 'apuntar', clave: 'espada', titulo: '⚔️ CENTRAR', ayuda: 'Apunta la espada al centro de la pantalla y toca aquí' },
  crear: (canvas, audio) => new NivelCorte(canvas, audio),
  musica: (audio, opc) => audio.techno.tocar(cancionPorId(CANCION_POR_DIF[opc.dif] || 'ciudad')),
};
