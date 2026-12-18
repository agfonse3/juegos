import { Juego3D, THREE, azar, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=4';
import { rotulo } from '../../comun/dibujo.js?v=4';

// Laberinto de setos en un jardín. Se dibuja la mitad izquierda y se refleja.
// '#' seto · '.' mora · 'o' flor dorada
const MITAD = [
  '###########',
  '#o....#....',
  '#.###.#.##.',
  '#..........',
  '#.#.###.###',
  '#.#...#....',
  '#.###.#.#..',
  '......#.#..',
  '#.###.#.###',
  '#..........',
  '#.###.#.##.',
  '#...#.#....',
  '#.#.#.###.#',
  '#o.........',
  '###########',
];
const MAPA = MITAD.map((f) => f + [...f.slice(0, 10)].reverse().join(''));
const W = MAPA[0].length;
const H = MAPA.length;
const DIRS = { izq: [-1, 0], der: [1, 0], arr: [0, -1], aba: [0, 1] };
const OPUESTA = { izq: 'der', der: 'izq', arr: 'aba', aba: 'arr' };
const GIRO = { der: Math.PI / 2, izq: -Math.PI / 2, aba: 0, arr: Math.PI };
const VEL = { facil: { j: 4.4, e: 3.0, n: 3 }, normal: { j: 4.6, e: 3.5, n: 4 }, dificil: { j: 4.8, e: 4.0, n: 4 } };
const SALIDAS = [[1, 1], [19, 1], [1, 13], [19, 13], [5, 3], [15, 3], [5, 9], [15, 9]];
const CASA = [10, 6]; // donde salen los erizos
const SUSTO = 6;
const COLORES_ERIZO = ['#8a5a34', '#6a4a7a', '#3f6a78', '#7a3f3f'];

const envolver = (x) => ((x % W) + W) % W;
const libre = (x, y) => y >= 0 && y < H && MAPA[y][envolver(x)] !== '#';
const enCasa = (x, y) => y >= 6 && y <= 7 && x >= 9 && x <= 11;
const clave = (x, y) => `${envolver(x)},${y}`;
const aMundo = (x, y, alto = 0) => new THREE.Vector3(x - (W - 1) / 2, alto, y - (H - 1) / 2);
// distancia en casillas (los túneles de los lados conectan)
const distancia = (ax, ay, bx, by) => {
  const dx = Math.abs(ax - bx);
  return Math.hypot(Math.min(dx, W - dx), ay - by);
};

function texturaSeto() {
  return texturaCanvas(128, 128, (c, w, h) => {
    c.fillStyle = '#23662b';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#1c5a24', '#2f7d35', '#3f9440', '#174a1e'][i % 4];
      c.beginPath();
      c.arc(Math.random() * w, Math.random() * h, azar(2, 5), 0, Math.PI * 2);
      c.fill();
    }
  });
}

function texturaPasto() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#6fb04c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#63a343' : '#7fc25a';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 5);
    }
  }, { repetir: [12, 9] });
}

function texturaCamino() {
  return texturaCanvas(128, 128, (c, w, h) => {
    c.fillStyle = '#c9a874';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(180,150,100,0.35)' : 'rgba(255,245,220,0.5)';
      c.beginPath();
      c.arc(Math.random() * w, Math.random() * h, azar(1, 3), 0, Math.PI * 2);
      c.fill();
    }
  }, { repetir: [W, H] });
}

// Catarina del color del jugador: caparazón, manchas, cabeza, ojos y antenas.
function crearCatarina(color) {
  const g = new THREE.Group();
  const negro = new THREE.MeshStandardMaterial({ color: '#1b1b22', roughness: 0.4 });
  const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }));
  cuerpo.scale.set(1, 0.72, 1.12);
  cuerpo.position.y = 0.27;
  const raya = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.78), negro);
  raya.position.set(0, 0.53, -0.02);
  g.add(cuerpo, raya);
  for (const [x, z] of [[0.17, 0.12], [-0.17, 0.12], [0.2, -0.15], [-0.2, -0.15], [0.09, -0.3], [-0.09, -0.3]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), negro);
    m.position.set(x, 0.27 + Math.sqrt(Math.max(0, 1 - (x / 0.36) ** 2 - (z / 0.4) ** 2)) * 0.25, z);
    m.scale.y = 0.4;
    g.add(m);
  }
  const cabeza = new THREE.Group();
  cabeza.position.set(0, 0.24, 0.38);
  const craneo = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 12), negro);
  cabeza.add(craneo);
  const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
  for (const l of [-1, 1]) {
    const ojo = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), blanco);
    ojo.position.set(l * 0.08, 0.06, 0.14);
    const pupila = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), negro);
    pupila.position.set(l * 0.08, 0.065, 0.195);
    const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), negro);
    antena.position.set(l * 0.08, 0.22, 0.02);
    antena.rotation.z = -l * 0.35;
    const punta = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), negro);
    punta.position.set(l * 0.12, 0.32, 0.02);
    cabeza.add(ojo, pupila, antena, punta);
  }
  g.add(cabeza);
  g.userData.cabeza = cabeza;
  g.scale.setScalar(1.3);
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

// Erizo enojón: bolita con púas, hocico y cejas.
function crearErizo(color) {
  const g = new THREE.Group();
  const piel = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const puas = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.45), roughness: 0.6 });
  const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), piel);
  cuerpo.position.y = 0.34;
  g.add(cuerpo);
  const cono = new THREE.ConeGeometry(0.06, 0.24, 6);
  const n = 26;
  for (let i = 0; i < n; i++) {
    // púas repartidas por la espalda (de la mitad hacia atrás y arriba)
    const y = 1 - (i / (n - 1)) * 1.3;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const dir = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (dir.z > 0.45 && dir.y < 0.6) continue; // la cara queda libre
    const p = new THREE.Mesh(cono, puas);
    p.position.copy(dir).multiplyScalar(0.33).add(new THREE.Vector3(0, 0.34, 0));
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(p);
  }
  const negro = new THREE.MeshStandardMaterial({ color: '#15151c', roughness: 0.4 });
  const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
  const hocico = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: '#f2b6a0', roughness: 0.6 }));
  hocico.position.set(0, 0.3, 0.36);
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), negro);
  nariz.position.set(0, 0.32, 0.45);
  g.add(hocico, nariz);
  for (const l of [-1, 1]) {
    const ojo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), blanco);
    ojo.position.set(l * 0.12, 0.44, 0.27);
    const pupila = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), negro);
    pupila.position.set(l * 0.11, 0.44, 0.335);
    const ceja = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), negro);
    ceja.position.set(l * 0.12, 0.53, 0.3);
    ceja.rotation.z = l * 0.45;
    g.add(ojo, pupila, ceja);
  }
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  g.userData = { piel, puas, color };
  g.scale.setScalar(1.25);
  return g;
}

function crearFlor() {
  const g = new THREE.Group();
  const petalo = new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb400', emissiveIntensity: 0.6, roughness: 0.4 });
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), petalo);
    const a = (i / 6) * Math.PI * 2;
    p.position.set(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17);
    p.scale.set(1, 0.35, 0.7);
    p.rotation.y = -a;
    g.add(p);
  }
  const centro = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff7a1a', emissive: '#ff5a00', emissiveIntensity: 0.6 }));
  centro.scale.y = 0.6;
  const brillo = halo('#ffd84a', 1.6, 0.7);
  g.add(centro, brillo);
  return g;
}

class CatarinasGlotonas extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 42 });
    this.erizos = [];
    this.flores = new Map();
    this.moras = new Map();
    this.susto = 0;
    this.racha = 0;
    this.ronda = 1;
    this.vel = VEL.normal;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#bfe6ff');
    e.environment = entorno();
    e.environmentIntensity = 0.25;
    e.add(new THREE.HemisphereLight('#ffffff', '#4a6a2a', 0.75));
    const sol = new THREE.DirectionalLight('#fff1d6', 1.9);
    sol.position.set(-8, 18, 10);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 50 });
    e.add(sol);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), new THREE.MeshStandardMaterial({ map: texturaPasto(), roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.position.y = -0.02;
    pasto.receiveShadow = true;
    e.add(pasto);
    const camino = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: texturaCamino(), roughness: 0.95 }));
    camino.rotation.x = -Math.PI / 2;
    camino.receiveShadow = true;
    e.add(camino);
    // setos (uno por casilla, instanciados)
    const muros = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAPA[y][x] === '#') muros.push([x, y]);
    const seto = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.9, 1), new THREE.MeshStandardMaterial({ map: texturaSeto(), roughness: 0.9 }), muros.length);
    const m = new THREE.Matrix4();
    muros.forEach(([x, y], i) => seto.setMatrixAt(i, m.makeTranslation(aMundo(x, y, 0.45))));
    seto.castShadow = seto.receiveShadow = true;
    e.add(seto);
    // florecitas de adorno fuera del laberinto
    const adorno = ['#ff6a8a', '#ffffff', '#b08aff', '#ffd84a'];
    for (let i = 0; i < 70; i++) {
      const x = azar(-24, 24);
      const z = azar(-18, 14);
      if (Math.abs(x) < W / 2 + 0.6 && Math.abs(z) < H / 2 + 0.6) continue;
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: adorno[i % 4], roughness: 0.6 }));
      f.position.set(x, 0.12, z);
      f.scale.y = 0.6;
      e.add(f);
    }
    // moras (instanciadas: al comerlas se encogen a cero)
    this.lugaresMora = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAPA[y][x] === '.' && !enCasa(x, y)) this.lugaresMora.push([x, y]);
    this.mallaMoras = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshStandardMaterial({ color: '#d1246a', emissive: '#ff2f7a', emissiveIntensity: 0.5, roughness: 0.3 }), this.lugaresMora.length);
    this.mallaMoras.castShadow = true;
    e.add(this.mallaMoras);
    this.mallasFlor = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (MAPA[y][x] === 'o') {
          const f = crearFlor();
          f.position.copy(aMundo(x, y, 0.3));
          f.userData.casilla = clave(x, y);
          e.add(f);
          this.mallasFlor.push(f);
        }
  }

  // ---------- partida ----------
  preparar(opc) {
    this.vel = VEL[opc.dif] || VEL.normal;
    this.ronda = 1;
    this.susto = 0;
    this.llenarJardin();
    for (const er of this.erizos) this.escena.remove(er.m);
    this.erizos = [];
    for (let i = 0; i < this.vel.n; i++) {
      const m = crearErizo(COLORES_ERIZO[i]);
      this.escena.add(m);
      this.erizos.push({ i, m, cx: CASA[0] - 1 + (i % 3), cy: CASA[1] + (i < 3 ? 0 : 1), t: 0, dir: null, vel: this.vel.e, espera: 1 + i * 2.5, comido: 0 });
    }
    for (const j of this.jugadores.values()) {
      Object.assign(j, { puntos: 0, moras: 0, erizosComidos: 0, atrapado: 0 });
      this.aSalida(j);
    }
  }

  llenarJardin() {
    this.moras.clear();
    const m = new THREE.Matrix4();
    this.lugaresMora.forEach(([x, y], i) => {
      this.moras.set(clave(x, y), i);
      this.mallaMoras.setMatrixAt(i, m.makeTranslation(aMundo(x, y, 0.2)));
    });
    this.mallaMoras.instanceMatrix.needsUpdate = true;
    this.flores.clear();
    for (const f of this.mallasFlor) {
      this.flores.set(f.userData.casilla, f);
      f.visible = true;
    }
  }

  nuevoJugador() {
    return { cx: 1, cy: 1, t: 0, dir: null, quiere: null, caido: 0, invul: 0, moras: 0, erizosComidos: 0, atrapado: 0, m: null, salida: 0, abre: 0 };
  }

  alEntrar(j) {
    const usadas = new Set([...this.jugadores.values()].filter((o) => o !== j).map((o) => o.salida));
    j.salida = SALIDAS.findIndex((_, i) => !usadas.has(i));
    if (j.salida < 0) j.salida = this.jugadores.size % SALIDAS.length;
    j.m = crearCatarina(j.color);
    this.escena.add(j.m);
    this.aSalida(j);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m);
    super.quitar(token);
  }

  aSalida(j) {
    const [x, y] = SALIDAS[j.salida] || SALIDAS[0];
    Object.assign(j, { cx: x, cy: y, t: 0, dir: null, quiere: null, invul: 2 });
  }

  alMensaje(j, m) {
    if (m.t === 'dir' && DIRS[m.d]) j.quiere = m.d;
  }

  demo(k) {
    if (k % 9) return;
    for (const j of this.jugadores.values()) j.quiere = Object.keys(DIRS)[(Math.random() * 4) | 0];
  }

  // ---------- movimiento por casillas ----------
  // Cada personaje está en una casilla (cx, cy) y avanza t (0 a 1) hacia la siguiente.
  mover(a, dt, decidir, alLlegar) {
    let resta = a.vel * dt;
    for (let n = 0; n < 4 && resta > 1e-6; n++) {
      if (a.t === 0) {
        const d = decidir(a);
        if (!d) return;
        a.dir = d;
      }
      const avance = Math.min(resta, 1 - a.t);
      a.t += avance;
      resta -= avance;
      if (a.t >= 1 - 1e-6) {
        const [dx, dy] = DIRS[a.dir];
        a.cx = envolver(a.cx + dx);
        a.cy += dy;
        a.t = 0;
        if (alLlegar) alLlegar(a);
      }
    }
  }

  posicion(a) {
    const [dx, dy] = a.dir ? DIRS[a.dir] : [0, 0];
    return { x: a.cx + dx * a.t, y: a.cy + dy * a.t };
  }

  decidirJugador(j) {
    if (j.quiere && libre(j.cx + DIRS[j.quiere][0], j.cy + DIRS[j.quiere][1])) return j.quiere;
    if (j.dir && libre(j.cx + DIRS[j.dir][0], j.cy + DIRS[j.dir][1])) return j.dir;
    return null;
  }

  // Cada erizo persigue a su manera; asustados, huyen al azar.
  decidirErizo(er) {
    let opciones = Object.keys(DIRS).filter((d) => libre(er.cx + DIRS[d][0], er.cy + DIRS[d][1]));
    if (opciones.length > 1 && er.dir) opciones = opciones.filter((d) => d !== OPUESTA[er.dir]);
    if (!opciones.length) return null;
    if (this.susto > 0 || Math.random() < (er.i === 3 ? 0.5 : 0.08)) return opciones[(Math.random() * opciones.length) | 0];
    const vivos = this.activos().filter((j) => j.caido <= 0);
    let meta;
    const dispersos = this.reloj % 22 < 5;
    const esquinas = [[1, 1], [19, 1], [1, 13], [19, 13]];
    if (!vivos.length || dispersos) meta = esquinas[er.i % 4];
    else {
      const cerca = vivos.reduce((m, j) => (distancia(j.cx, j.cy, er.cx, er.cy) < distancia(m.cx, m.cy, er.cx, er.cy) ? j : m));
      meta = [cerca.cx, cerca.cy];
      if (er.i === 1 && cerca.dir) meta = [cerca.cx + DIRS[cerca.dir][0] * 3, cerca.cy + DIRS[cerca.dir][1] * 3];
      if (er.i === 2 && distancia(cerca.cx, cerca.cy, er.cx, er.cy) < 5) meta = esquinas[2];
    }
    let mejor = opciones[0];
    let menor = Infinity;
    for (const d of opciones) {
      const v = distancia(er.cx + DIRS[d][0], er.cy + DIRS[d][1], meta[0], meta[1]);
      if (v < menor) {
        menor = v;
        mejor = d;
      }
    }
    return mejor;
  }

  comer(j) {
    const k = clave(j.cx, j.cy);
    const i = this.moras.get(k);
    if (i !== undefined) {
      this.moras.delete(k);
      this.mallaMoras.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.mallaMoras.instanceMatrix.needsUpdate = true;
      j.moras++;
      j.abre = 0.18;
      this.sumar(j, 10);
      if (j.moras % 2) this.sonido.tono(660, 0.05, { tipo: 'triangle', vol: 0.025 });
    }
    const flor = this.flores.get(k);
    if (flor) {
      this.flores.delete(k);
      flor.visible = false;
      this.susto = SUSTO;
      this.racha = 0;
      this.sumar(j, 50, null, null, 'bueno', { fuerte: true });
      this.texto3D(aMundo(j.cx, j.cy, 1.2), '¡FLOR DORADA!', '#ffd84a', 1.3, Math.round(this.h * 0.045));
      this.chispas3d.emitir(aMundo(j.cx, j.cy, 0.4), '#ffd84a', 30, { vel: 4, vida: 0.7, tam: 0.08, grav: 4, brillo: 2.2 });
      this.sonido.aro(2);
      for (const er of this.erizos) if (er.t > 0 && er.dir) this.darVuelta(er);
    }
    if (!this.moras.size && !this.flores.size) this.jardinLimpio();
  }

  darVuelta(a) {
    const [dx, dy] = DIRS[a.dir];
    a.cx = envolver(a.cx + dx);
    a.cy += dy;
    a.t = 1 - a.t;
    a.dir = OPUESTA[a.dir];
  }

  jardinLimpio() {
    this.ronda++;
    for (const j of this.activos()) this.sumar(j, 200, null, null, 'bueno', { fuerte: true });
    this.texto3D(new THREE.Vector3(0, 2.5, 0), '¡JARDÍN LIMPIO! +200', '#ffffff', 2, Math.round(this.h * 0.06));
    this.sonido.moneda(0);
    this.sonido.moneda(4);
    this.llenarJardin();
    for (const er of this.erizos) er.vel = this.vel.e * (1 + (this.ronda - 1) * 0.06);
  }

  atrapar(j) {
    j.caido = 2;
    j.atrapado++;
    this.sumar(j, -100, null, null, 'malo');
    const p = this.posicion(j);
    this.chispas3d.emitir(aMundo(p.x, p.y, 0.3), j.color, 26, { vel: 4, vida: 0.8, tam: 0.09, grav: 7, brillo: 1.2 });
    this.texto3D(aMundo(p.x, p.y, 1), '¡AY! -100', '#ff5a5a', 1, Math.round(this.h * 0.04));
    this.sonido.caida();
  }

  comerErizo(j, er) {
    er.comido = 3;
    this.racha++;
    const pts = Math.min(1600, 200 * 2 ** (this.racha - 1));
    j.erizosComidos++;
    this.sumar(j, pts, null, null, 'bueno', { fuerte: true });
    const p = this.posicion(er);
    this.texto3D(aMundo(p.x, p.y, 1), `+${pts}`, j.color, 1, Math.round(this.h * 0.045));
    this.chispas3d.emitir(aMundo(p.x, p.y, 0.4), '#9fd8ff', 24, { vel: 4, vida: 0.6, tam: 0.08, grav: 5, brillo: 1.8 });
    this.sonido.moneda(3);
  }

  // ---------- ciclo ----------
  actualizar(dt) {
    this.actualizarComun(dt);
    const corre = this.jugando;
    this.susto = Math.max(0, this.susto - dt);
    const jugadores = this.activos();
    for (const j of jugadores) {
      j.invul = Math.max(0, j.invul - dt);
      j.abre = Math.max(0, j.abre - dt);
      if (j.caido > 0) {
        j.caido -= dt;
        if (j.caido <= 0) this.aSalida(j);
        continue;
      }
      j.vel = this.vel.j;
      // dar la vuelta a media casilla se permite al instante
      if (j.quiere && j.dir && j.t > 0 && j.quiere === OPUESTA[j.dir]) this.darVuelta(j);
      if (corre) this.mover(j, dt, (a) => this.decidirJugador(a), (a) => this.comer(a));
    }
    for (const er of this.erizos) {
      if (er.comido > 0) {
        er.comido -= dt;
        if (er.comido <= 0) Object.assign(er, { cx: CASA[0], cy: CASA[1], t: 0, dir: null, espera: 0.8 });
        continue;
      }
      if (!corre) continue;
      if (er.espera > 0) {
        er.espera -= dt;
        continue;
      }
      // asustados van más lentos
      const v = er.vel || this.vel.e;
      er.vel = this.susto > 0 ? v * 0.62 : v;
      this.mover(er, dt, (a) => this.decidirErizo(a));
      er.vel = v;
    }
    // choques entre catarinas y erizos
    for (const j of jugadores) {
      if (j.caido > 0) continue;
      const pj = this.posicion(j);
      for (const er of this.erizos) {
        if (er.comido > 0 || er.espera > 0) continue;
        const pe = this.posicion(er);
        if (Math.hypot(pj.x - pe.x, pj.y - pe.y) > 0.62) continue;
        if (this.susto > 0) this.comerErizo(j, er);
        else if (j.invul <= 0) this.atrapar(j);
      }
    }
    this.dibujarPersonajes(dt);
  }

  dibujarPersonajes(dt) {
    const t = this.reloj;
    for (const j of this.jugadores.values()) {
      if (!j.m) continue;
      j.m.visible = j.activo && j.caido <= 0 && !(j.invul > 0 && Math.floor(t * 10) % 2);
      const p = this.posicion(j);
      const pos = aMundo(p.x, p.y, 0);
      j.m.position.lerp(pos, j.m.position.distanceTo(pos) > 2 ? 1 : Math.min(1, dt * 30));
      if (j.dir) j.m.rotation.y += (((GIRO[j.dir] - j.m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 14);
      const andar = j.t > 0 ? Math.abs(Math.sin(t * 16)) * 0.05 : 0;
      j.m.position.y = andar;
      j.m.userData.cabeza.scale.setScalar(1 + (j.abre > 0 ? 0.15 : 0));
    }
    for (const er of this.erizos) {
      er.m.visible = er.comido <= 0;
      const p = this.posicion(er);
      const pos = aMundo(p.x, p.y, 0);
      er.m.position.lerp(pos, er.m.position.distanceTo(pos) > 2 ? 1 : Math.min(1, dt * 30));
      er.m.position.y = Math.abs(Math.sin(t * 10 + er.i)) * 0.06;
      if (er.dir) er.m.rotation.y += (((GIRO[er.dir] - er.m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 12);
      const { piel, puas, color } = er.m.userData;
      if (this.susto > 0) {
        const parpadea = this.susto < 1.6 && Math.floor(t * 8) % 2;
        piel.color.set(parpadea ? '#ffffff' : '#9fd8ff');
        puas.color.set(parpadea ? '#e8f6ff' : '#6aa8d8');
        er.m.rotation.z = Math.sin(t * 30) * 0.08;
      } else {
        piel.color.set(color);
        puas.color.set(color).multiplyScalar(0.45);
        er.m.rotation.z = 0;
      }
    }
    for (const f of this.mallasFlor) {
      f.rotation.y = t * 1.5;
      f.position.y = 0.3 + Math.sin(t * 3) * 0.06;
    }
    this.moverCamara();
  }

  moverCamara() {
    // vista desde arriba e inclinada, encuadrando todo el laberinto
    const incl = (58 * Math.PI) / 180;
    const vfov = (this.camara.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camara.aspect);
    const d = Math.max((W / 2 + 0.8) / Math.tan(hfov / 2), (H / 2 + 1.6) / Math.tan(vfov / 2) / 1.05);
    this.camara.position.set(0, Math.sin(incl) * d, Math.cos(incl) * d + 0.6);
    this.camara.lookAt(0, 0, 0.6);
  }

  dibujar2D(c) {
    const fs = Math.max(11, Math.round(this.h * 0.02));
    for (const j of this.activos()) {
      if (!j.m || !j.m.visible) continue;
      const p = this.aPantalla(j.m.position.clone().add(new THREE.Vector3(0, 1.05, 0)));
      rotulo(c, j.nombre, p.x, p.y, { tam: fs, color: j.color });
    }
    const quedan = this.moras.size + this.flores.size;
    this.marcador(c, [`🐞 JARDÍN ${this.ronda}`, `🫐 ${quedan}`, this.susto > 0 ? `🌼 ${Math.ceil(this.susto)}` : null]);
  }

  detalle(j) {
    return `${j.moras} moras · ${j.erizosComidos} erizos · atrapada ${j.atrapado} ${j.atrapado === 1 ? 'vez' : 'veces'}`;
  }
}

export default {
  id: 'catarinas',
  nombre: 'Catarinas Glotonas',
  color: '#e84a3c',
  resumen: 'Cómete las moras del laberinto de setos sin que te atrapen los erizos.',
  como: 'Cada quien es una catarina de su color. Desliza el dedo o usa las flechas para moverte y come todas las moras. Si te atrapa un erizo pierdes puntos. Con una flor dorada los erizos se asustan y te los puedes comer.',
  control: { tipo: 'cruceta', titulo: '🐞 DESLIZA PARA MOVERTE', ayuda: 'Hacia donde deslices, hacia allá va tu catarina' },
  crear: (canvas, audio) => new CatarinasGlotonas(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 132,
      melodia: [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, null, 71, 74, 77, 74, 72, 76, 79, 76, 74, 77, 81, 79, 77, 74, 72, null],
      bajo: [48, null, 55, null, 50, null, 57, null, 48, null, 55, null, 43, null, 50, null],
      timbre: 'square',
      vol: 0.025,
    }),
};
