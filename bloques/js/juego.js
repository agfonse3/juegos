import { Juego3D, THREE, texturaCanvas, entorno, halo, fondoEstrellado } from '../../comun/tres.js?v=4';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rotulo } from '../../comun/dibujo.js?v=4';

// Pozo compartido: cada jugador maneja su propia pieza (de su color) al mismo tiempo.
const ALTO = 20;
const MAX_ANCHO = 34;
const anchoPara = (n) => Math.min(MAX_ANCHO, 10 + Math.max(0, n - 1) * 4);
// piezas de 4 cuadritos (x, y con y hacia abajo)
const FORMAS = {
  I: [[-1, 0], [0, 0], [1, 0], [2, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  T: [[-1, 0], [0, 0], [1, 0], [0, 1]],
  S: [[0, 0], [1, 0], [-1, 1], [0, 1]],
  Z: [[-1, 0], [0, 0], [0, 1], [1, 1]],
  J: [[-1, 0], [0, 0], [1, 0], [1, 1]],
  L: [[-1, 0], [0, 0], [1, 0], [-1, 1]],
};
const NOMBRES = Object.keys(FORMAS);
const CAIDA = { facil: 0.85, normal: 0.65, dificil: 0.48 };
const PREMIO = [0, 100, 300, 500, 800];
const ESPERA_ASENTAR = 0.4;
const EMPUJES = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [0, 1]];

function texturaFondo(ancho) {
  return texturaCanvas(64 * ancho, 64 * ALTO, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a1640');
    g.addColorStop(1, '#0d0b22');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(140,160,255,0.12)';
    c.lineWidth = 2;
    for (let x = 0; x <= ancho; x++) {
      c.beginPath();
      c.moveTo(x * 64, 0);
      c.lineTo(x * 64, h);
      c.stroke();
    }
    for (let y = 0; y <= ALTO; y++) {
      c.beginPath();
      c.moveTo(0, y * 64);
      c.lineTo(w, y * 64);
      c.stroke();
    }
  });
}

class LluviaDeBloques extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 40, brillo: { fuerza: 0.55, radio: 0.5, umbral: 0.75 } });
    this.ancho = 10;
    this.tablero = [];
    this.lineas = 0;
    this.destellos = [];
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0a24');
      g.addColorStop(0.6, '#24124a');
      g.addColorStop(1, '#3a1450');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.environment = entorno();
    e.environmentIntensity = 0.7;
    fondoEstrellado(e, { n: 700, radio: 120, tam: 0.5 });
    e.add(new THREE.HemisphereLight('#d8d0ff', '#20103a', 0.9));
    const luz = new THREE.DirectionalLight('#ffffff', 1.6);
    luz.position.set(-6, 14, 18);
    e.add(luz);
    const geo = new RoundedBoxGeometry(0.92, 0.92, 0.92, 2, 0.12);
    const capacidad = MAX_ANCHO * (ALTO + 4) + 40;
    this.cubos = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15 }), capacidad);
    this.cubos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cubos.setColorAt(0, new THREE.Color());
    e.add(this.cubos);
    this.sombras = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false }), 40);
    this.sombras.setColorAt(0, new THREE.Color());
    e.add(this.sombras);
    this.marco = new THREE.Group();
    e.add(this.marco);
    this.geoDestello = new THREE.PlaneGeometry(1, 0.95);
  }

  // marco del pozo: fondo con cuadrícula y columnas de neón
  armarPozo() {
    for (const o of [...this.marco.children]) {
      this.marco.remove(o);
      o.traverse((x) => {
        if (x.geometry) x.geometry.dispose();
        if (x.material) {
          if (x.material.map) x.material.map.dispose();
          x.material.dispose();
        }
      });
    }
    const W = this.ancho;
    const fondo = new THREE.Mesh(new THREE.PlaneGeometry(W, ALTO), new THREE.MeshBasicMaterial({ map: texturaFondo(W) }));
    fondo.position.set(0, ALTO / 2, -0.55);
    this.marco.add(fondo);
    const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7a6bff').multiplyScalar(2.2), toneMapped: false });
    for (const l of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, ALTO + 0.4, 0.22), neonMat);
      col.position.set(l * (W / 2 + 0.15), ALTO / 2, 0);
      this.marco.add(col);
    }
    const piso = new THREE.Mesh(new THREE.BoxGeometry(W + 0.52, 0.22, 0.22), neonMat);
    piso.position.set(0, -0.15, 0);
    this.marco.add(piso);
    const brillo = halo('#7a6bff', W + 8, 0.25);
    brillo.position.set(0, -0.5, -1);
    this.marco.add(brillo);
  }

  mundo(x, y) {
    return new THREE.Vector3(x - (this.ancho - 1) / 2, ALTO - 1 - y + 0.5, 0);
  }

  // ---------- partida ----------
  preparar(opc) {
    this.caidaBase = CAIDA[opc.dif] || CAIDA.normal;
    this.lineas = 0;
    this.ancho = anchoPara(this.activos().length);
    this.tablero = Array.from({ length: ALTO }, () => Array(this.ancho).fill(null));
    this.armarPozo();
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, lineas: 0, piezas: 0, pieza: null, bolsa: [], espera: 0.3 });
  }

  // si entra más gente, el pozo se hace más ancho (nunca más angosto)
  ensanchar() {
    const quiere = anchoPara(this.activos().length);
    if (quiere <= this.ancho) return;
    const extra = quiere - this.ancho;
    const izq = Math.floor(extra / 2);
    this.tablero = this.tablero.map((fila) => [...Array(izq).fill(null), ...fila, ...Array(extra - izq).fill(null)]);
    for (const j of this.jugadores.values()) if (j.pieza) j.pieza.x += izq;
    this.ancho = quiere;
    this.armarPozo();
  }

  nuevoJugador() {
    return { pieza: null, bolsa: [], espera: 0.5, caida: 0, asentar: 0, empujes: 0, lineas: 0, piezas: 0 };
  }

  alEntrar() {
    if (this.tablero.length) this.ensanchar();
  }

  siguiente(j) {
    if (!j.bolsa.length) j.bolsa = [...NOMBRES].sort(() => Math.random() - 0.5);
    return j.bolsa.pop();
  }

  celdas(p, celdas = p.celdas, x = p.x, y = p.y) {
    return celdas.map(([a, b]) => [x + a, y + b]);
  }

  // libre: dentro del pozo, sin bloques fijos y sin las piezas de los demás
  cabe(j, celdas, x, y, conOtros = true) {
    for (const [cx, cy] of this.celdas(null, celdas, x, y)) {
      if (cx < 0 || cx >= this.ancho || cy >= ALTO) return false;
      if (cy >= 0 && this.tablero[cy][cx]) return false;
    }
    if (!conOtros) return true;
    for (const o of this.activos()) {
      if (o === j || !o.pieza) continue;
      const otras = this.celdas(o.pieza);
      for (const [cx, cy] of this.celdas(null, celdas, x, y)) if (otras.some(([ox, oy]) => ox === cx && oy === cy)) return false;
    }
    return true;
  }

  aparecer(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const forma = this.siguiente(j);
    const x = Math.floor(((i + 0.5) * this.ancho) / lista.length);
    const p = { forma, celdas: FORMAS[forma].map((c) => [...c]), x: Math.max(1, Math.min(this.ancho - 3, x)), y: 0 };
    if (this.cabe(j, p.celdas, p.x, p.y)) {
      j.pieza = p;
      j.caida = 0;
      j.asentar = 0;
      j.empujes = 0;
      return;
    }
    // si el lugar está tapado por bloques fijos, el pozo se llenó
    const fijo = this.celdas(p).some(([cx, cy]) => cy >= 0 && this.tablero[cy][cx]);
    if (fijo) this.derrumbe(j);
    j.espera = 0.3;
  }

  derrumbe(j) {
    for (let y = 0; y < ALTO; y++)
      for (let x = 0; x < this.ancho; x++)
        if (this.tablero[y][x]) {
          if (Math.random() < 0.35) this.chispas3d.emitir(this.mundo(x, y), this.tablero[y][x].color, 3, { vel: 5, vida: 1, tam: 0.12, grav: 8 });
          this.tablero[y][x] = null;
        }
    this.sumar(j, -150, null, null, 'malo');
    this.temblor = 1.2;
    this.texto3D(new THREE.Vector3(0, ALTO * 0.6, 1), '¡SE LLENÓ! DERRUMBE', '#ff6a6a', 2, Math.round(this.h * 0.06));
    this.sonido.explosion();
  }

  mover(j, dx, dy) {
    const p = j.pieza;
    if (!p || !this.cabe(j, p.celdas, p.x + dx, p.y + dy)) return false;
    p.x += dx;
    p.y += dy;
    if (dx && j.asentar > 0 && j.empujes < 8) {
      j.asentar = 0;
      j.empujes++;
    }
    return true;
  }

  girar(j) {
    const p = j.pieza;
    if (!p || p.forma === 'O') return;
    const nuevas = p.celdas.map(([a, b]) => [-b, a]);
    for (const [ex, ey] of EMPUJES) {
      if (this.cabe(j, nuevas, p.x + ex, p.y + ey)) {
        p.celdas = nuevas;
        p.x += ex;
        p.y += ey;
        if (j.asentar > 0 && j.empujes < 8) {
          j.asentar = 0;
          j.empujes++;
        }
        this.sonido.tono(880, 0.04, { tipo: 'triangle', vol: 0.03 });
        return;
      }
    }
  }

  dejarCaer(j) {
    if (!j.pieza) return;
    let n = 0;
    while (this.mover(j, 0, 1)) n++;
    if (n) this.sumar(j, n * 2);
    // solo se fija si está apoyada en bloques o en el piso (no sobre la pieza de otro)
    const p = j.pieza;
    if (!this.cabe(j, p.celdas, p.x, p.y + 1, false)) this.fijar(j);
  }

  fijar(j) {
    const p = j.pieza;
    if (!p) return;
    for (const [cx, cy] of this.celdas(p)) if (cy >= 0) this.tablero[cy][cx] = { color: j.color, token: j.token };
    j.pieza = null;
    j.piezas++;
    j.espera = 0.12;
    this.sumar(j, 5);
    this.sonido.tono(220, 0.08, { tipo: 'square', vol: 0.03 });
    this.revisarFilas(j);
  }

  revisarFilas(j) {
    const llenas = [];
    for (let y = 0; y < ALTO; y++) if (this.tablero[y].every(Boolean)) llenas.push(y);
    if (!llenas.length) return;
    // cada quien gana por sus cuadritos en la fila; quien la completó, un premio extra
    const porDueno = new Map();
    for (const y of llenas) {
      for (let x = 0; x < this.ancho; x++) {
        const c = this.tablero[y][x];
        porDueno.set(c.token, (porDueno.get(c.token) || 0) + 1);
        if (x % 2 === 0) this.chispas3d.emitir(this.mundo(x, y), c.color, 4, { vel: 4, vida: 0.7, tam: 0.1, grav: 6, brillo: 2 });
      }
      this.destellos.push({ y, vida: 0.35, m: null });
    }
    for (const [token, n] of porDueno) {
      const o = this.jugadores.get(token);
      if (o && o !== j) this.sumar(o, n * 10);
    }
    const premio = PREMIO[Math.min(4, llenas.length)] * Math.max(1, this.ancho / 10);
    this.sumar(j, Math.round(premio + (porDueno.get(j.token) || 0) * 10), null, null, 'bueno', { fuerte: llenas.length > 1 });
    j.lineas += llenas.length;
    this.lineas += llenas.length;
    const texto = ['', '¡LÍNEA!', '¡DOBLE!', '¡TRIPLE!', '¡CUÁDRUPLE!'][Math.min(4, llenas.length)];
    this.texto3D(this.mundo(this.ancho / 2, llenas[0]).add(new THREE.Vector3(0, 1, 1)), `${texto} ${j.nombre}`, j.color, 1.4, Math.round(this.h * 0.05));
    this.sonido.moneda(llenas.length);
    this.temblor = 0.15 * llenas.length;
    // quitar las filas llenas y bajar las de arriba
    this.tablero = this.tablero.filter((_, y) => !llenas.includes(y));
    while (this.tablero.length < ALTO) this.tablero.unshift(Array(this.ancho).fill(null));
  }

  alMensaje(j, m) {
    if (!this.jugando || !j.pieza) return;
    if (m.t === 'dir') {
      if (m.d === 'izq') this.mover(j, -1, 0);
      else if (m.d === 'der') this.mover(j, 1, 0);
      else if (m.d === 'arr') this.girar(j);
      else if (m.d === 'aba') {
        if (this.mover(j, 0, 1)) {
          this.sumar(j, 1);
          j.caida = 0;
        }
      }
    } else if (m.t === 'boton' && m.id === 'caer') this.dejarCaer(j);
  }

  demo(k) {
    for (const j of this.jugadores.values()) {
      if (!j.pieza) continue;
      const r = Math.random();
      if (r < 0.2) this.mover(j, -1, 0);
      else if (r < 0.4) this.mover(j, 1, 0);
      else if (r < 0.5) this.girar(j);
      else if (k % 17 === 0) this.dejarCaer(j);
    }
  }

  // ---------- ciclo ----------
  actualizar(dt) {
    this.actualizarComun(dt);
    if (this.jugando) {
      this.ensanchar();
      const intervalo = this.caidaBase * Math.max(0.45, 1 - this.lineas * 0.012);
      for (const j of this.jugadores.values()) {
        if (!j.activo) {
          j.pieza = null;
          continue;
        }
        if (!j.pieza) {
          j.espera -= dt;
          if (j.espera <= 0) this.aparecer(j);
          continue;
        }
        const p = j.pieza;
        if (this.cabe(j, p.celdas, p.x, p.y + 1)) {
          j.asentar = 0;
          j.caida += dt;
          if (j.caida >= intervalo) {
            j.caida = 0;
            p.y++;
          }
        } else if (this.cabe(j, p.celdas, p.x, p.y + 1, false)) {
          // la detiene la pieza de otro jugador: espera a que se quite
          j.asentar = 0;
        } else {
          j.asentar += dt;
          if (j.asentar >= ESPERA_ASENTAR) this.fijar(j);
        }
      }
    }
    this.dibujarBloques(dt);
    this.moverCamara();
  }

  dibujarBloques(dt) {
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    let n = 0;
    for (let y = 0; y < ALTO; y++)
      for (let x = 0; x < this.ancho; x++) {
        const c = this.tablero[y][x];
        if (!c) continue;
        this.cubos.setMatrixAt(n, m.makeTranslation(this.mundo(x, y)));
        this.cubos.setColorAt(n++, col.set(c.color));
      }
    let s = 0;
    for (const j of this.activos()) {
      if (!j.pieza) continue;
      const brilla = 1.15 + Math.sin(this.reloj * 6) * 0.1;
      for (const [cx, cy] of this.celdas(j.pieza)) {
        if (cy < 0) continue;
        this.cubos.setMatrixAt(n, m.makeTranslation(this.mundo(cx, cy)));
        this.cubos.setColorAt(n++, col.set(j.color).multiplyScalar(brilla));
      }
      // sombra: dónde caería la pieza
      let baja = 0;
      while (this.cabe(j, j.pieza.celdas, j.pieza.x, j.pieza.y + baja + 1, false)) baja++;
      if (baja > 0)
        for (const [cx, cy] of this.celdas(j.pieza, undefined, j.pieza.x, j.pieza.y + baja)) {
          if (cy < 0 || s >= 40) continue;
          this.sombras.setMatrixAt(s, m.makeTranslation(this.mundo(cx, cy)));
          this.sombras.setColorAt(s++, col.set(j.color));
        }
    }
    this.cubos.count = n;
    this.sombras.count = s;
    this.cubos.instanceMatrix.needsUpdate = true;
    if (this.cubos.instanceColor) this.cubos.instanceColor.needsUpdate = true;
    this.sombras.instanceMatrix.needsUpdate = true;
    if (this.sombras.instanceColor) this.sombras.instanceColor.needsUpdate = true;
    // destello blanco en las filas que se borraron
    for (const d of this.destellos) {
      if (!d.m) {
        d.m = new THREE.Mesh(this.geoDestello, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(2.5), transparent: true, toneMapped: false }));
        d.m.scale.x = this.ancho;
        d.m.position.copy(this.mundo((this.ancho - 1) / 2, d.y)).add(new THREE.Vector3(0, 0, 0.5));
        this.escena.add(d.m);
      }
      d.vida -= dt;
      d.m.material.opacity = Math.max(0, d.vida / 0.35);
      if (d.vida <= 0) {
        this.escena.remove(d.m);
        d.m.material.dispose();
      }
    }
    this.destellos = this.destellos.filter((d) => d.vida > 0);
  }

  moverCamara() {
    const vfov = (this.camara.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camara.aspect);
    const mitadAncho = this.ancho / 2 + 1.2;
    const mitadAlto = ALTO / 2 + 1.8;
    const d = Math.max(mitadAncho / Math.tan(hfov / 2), mitadAlto / Math.tan(vfov / 2));
    this.camara.position.set(0, ALTO / 2 + 0.3, d);
    this.camara.lookAt(0, ALTO / 2 + 0.3, 0);
  }

  dibujar2D(c) {
    const fs = Math.max(11, Math.round(this.h * 0.022));
    for (const j of this.activos()) {
      if (!j.pieza) continue;
      const celdas = this.celdas(j.pieza);
      const arriba = Math.min(...celdas.map(([, y]) => y));
      const centro = celdas.reduce((s, [x]) => s + x, 0) / celdas.length;
      const p = this.aPantalla(this.mundo(centro, arriba).add(new THREE.Vector3(0, 0.9, 0.5)));
      rotulo(c, j.nombre, p.x, p.y, { tam: fs, color: j.color });
    }
    this.marcador(c, [`🧱 LÍNEAS ${this.lineas}`]);
  }

  detalle(j) {
    return `${j.lineas} líneas · ${j.piezas} piezas`;
  }

  destruir() {
    this.geoDestello.dispose();
    super.destruir();
  }
}

export default {
  id: 'bloques',
  nombre: 'Lluvia de Bloques',
  color: '#7a6bff',
  resumen: 'Todos en el mismo pozo: acomoden sus piezas y completen filas juntos.',
  como: 'Cada quien maneja su pieza de su color. Flechas ◀ ▶ para moverla, ▲ o un toque para girarla, ▼ para bajarla y el botón del centro para dejarla caer. Al completar una fila todos los que pusieron cuadritos ganan puntos, y quien la completó gana más.',
  control: {
    tipo: 'cruceta',
    titulo: '👆 DESLIZA · TOCA PARA GIRAR',
    ayuda: 'Arrastra a los lados para mover, toca para girar, desliza hacia abajo para bajar',
    arriba: '⟳',
    centro: { id: 'caer', texto: '⬇ ¡CAER!' },
    repetir: ['izq', 'der', 'aba'],
    arrastrar: true,
    toque: 'arr',
    paso: 30,
  },
  crear: (canvas, audio) => new LluviaDeBloques(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 140,
      melodia: [69, null, 72, 76, null, 74, 72, 71, 72, null, 69, 64, null, 67, 69, null, 72, 74, null, 76, 74, 72, 71, null, 69, 71, 72, null, 74, 72, 69, null],
      bajo: [45, null, 52, null, 45, null, 52, null, 41, null, 48, null, 43, null, 50, null],
      timbre: 'triangle',
      vol: 0.03,
    }),
};
