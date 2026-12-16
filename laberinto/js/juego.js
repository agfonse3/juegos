import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { rotulo } from '../../comun/dibujo.js?v=3';

const R = 0.27;
const PREMIOS = [300, 220, 160, 120, 100, 80, 60, 50];
const ALTO_MURO = 0.45;
const GROSOR = 0.14;

function generar(cols, filas) {
  const celdas = Array.from({ length: cols * filas }, () => ({ n: true, s: true, e: true, o: true, v: false }));
  const pila = [0];
  celdas[0].v = true;
  while (pila.length) {
    const i = pila[pila.length - 1];
    const x = i % cols;
    const y = (i / cols) | 0;
    const vecinos = [];
    if (y > 0 && !celdas[i - cols].v) vecinos.push(['n', i - cols, 's']);
    if (y < filas - 1 && !celdas[i + cols].v) vecinos.push(['s', i + cols, 'n']);
    if (x < cols - 1 && !celdas[i + 1].v) vecinos.push(['e', i + 1, 'o']);
    if (x > 0 && !celdas[i - 1].v) vecinos.push(['o', i - 1, 'e']);
    if (!vecinos.length) {
      pila.pop();
      continue;
    }
    const [lado, j, opuesto] = vecinos[(Math.random() * vecinos.length) | 0];
    celdas[i][lado] = false;
    celdas[j][opuesto] = false;
    celdas[j].v = true;
    pila.push(j);
  }
  for (let k = 0; k < cols * filas * 0.06; k++) {
    const x = 1 + ((Math.random() * (cols - 2)) | 0);
    const y = 1 + ((Math.random() * (filas - 2)) | 0);
    const i = y * cols + x;
    celdas[i].e = false;
    celdas[i + 1].o = false;
  }
  return celdas;
}


function texturaMadera(claro) {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = claro ? '#e2be86' : '#6a4228';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = claro ? `rgba(150,100,50,${azar(0.08, 0.25)})` : `rgba(30,15,5,${azar(0.1, 0.3)})`;
      c.lineWidth = azar(1, 4);
      c.beginPath();
      const y = Math.random() * h;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + azar(-12, 12), w * 0.7, y + azar(-12, 12), w, y + azar(-6, 6));
      c.stroke();
    }
  }, { repetir: claro ? [3, 2] : [6, 6] });
}

class JuegoLaberinto extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 45 });
    this.ronda = 0;
    this.monedas = [];
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#2a1c14');
    e.environment = entorno();
    e.environmentIntensity = 0.6;
    e.add(new THREE.HemisphereLight('#fff1dc', '#3a2618', 1));
    const sol = new THREE.DirectionalLight('#fff4e0', 2.2);
    sol.position.set(-6, 18, 8);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 50 });
    e.add(sol);
    const mesa = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshStandardMaterial({ map: texturaMadera(false), roughness: 0.7 }));
    mesa.rotation.x = -Math.PI / 2;
    mesa.position.y = -0.6;
    mesa.receiveShadow = true;
    e.add(mesa);
    this.bandeja = new THREE.Group();
    e.add(this.bandeja);
    this.texPiso = texturaMadera(true);
    this.matMuro = new THREE.MeshStandardMaterial({ color: '#8a5530', roughness: 0.55 });
    this.matMoneda = new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 0.9, roughness: 0.25, emissive: '#6a4a00', emissiveIntensity: 0.4 });
    this.geoMoneda = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20).rotateX(Math.PI / 2);
    this.geoBola = new THREE.SphereGeometry(R, 28, 20);
  }

  nuevoJugador() {
    return { bx: 0.5, by: 0.5, vx: 0, vy: 0, llego: false, llegadas: 0, monedas: 0, bola: null };
  }

  alEntrar(j) {
    if (this.celdas) Object.assign(j, { bx: 0.5, by: 0.5 });
    j.bola = new THREE.Mesh(this.geoBola, new THREE.MeshPhysicalMaterial({ color: j.color, metalness: 0.3, roughness: 0.15, clearcoat: 1 }));
    j.bola.castShadow = true;
    this.bandeja.add(j.bola);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.bola) this.bandeja.remove(j.bola);
    super.quitar(token);
  }

  preparar(opc) {
    this.vel = { facil: 9, normal: 12, dificil: 15 }[opc.dif] || 12;
    this.ronda = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { bx: 0.5, by: 0.5, vx: 0, vy: 0, llego: false, llegadas: 0, monedas: 0, puntos: 0 });
    this.nuevo();
  }

  // Coordenadas de celda → mundo (centro de la bandeja en el origen).
  mundo(x, y, alto = 0) {
    return new THREE.Vector3(x - this.cols / 2, alto, y - this.filas / 2);
  }

  nuevo() {
    this.ronda++;
    this.cols = Math.min(19, 9 + this.ronda * 2);
    this.filas = Math.round(this.cols * 0.56);
    this.celdas = generar(this.cols, this.filas);
    this.llegados = 0;
    this.cambio = 0;
    for (const m of this.monedas) this.bandeja.remove(m.m);
    this.monedas = [];
    for (let k = 0; k < this.cols; k++) {
      const m = { x: ((Math.random() * this.cols) | 0) + 0.5, y: ((Math.random() * this.filas) | 0) + 0.5 };
      m.m = new THREE.Mesh(this.geoMoneda, this.matMoneda);
      m.m.position.copy(this.mundo(m.x, m.y, 0.3));
      m.m.castShadow = true;
      this.bandeja.add(m.m);
      this.monedas.push(m);
    }
    let k = 0;
    for (const j of this.jugadores.values()) {
      Object.assign(j, { bx: 0.5 + (k % 2) * 0.1, by: 0.5 + ((k >> 1) % 2) * 0.1, vx: 0, vy: 0, llego: false });
      k++;
    }
    this.armarTablero();
  }

  armarTablero() {
    if (this.tablero) {
      this.bandeja.remove(this.tablero);
      this.tablero.traverse((o) => o.isMesh && o.geometry.dispose());
    }
    const t = new THREE.Group();
    const { cols, filas } = this;
    const piso = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.6, 0.2, filas + 0.6), [this.matMuro, this.matMuro, new THREE.MeshStandardMaterial({ map: this.texPiso, roughness: 0.8 }), this.matMuro, this.matMuro, this.matMuro]);
    piso.position.y = -0.1;
    piso.receiveShadow = true;
    t.add(piso);
    // muros: un InstancedMesh con todos los tramos
    const tramos = [];
    for (let fy = 0; fy < filas; fy++) {
      for (let fx = 0; fx < cols; fx++) {
        const c = this.celdas[fy * cols + fx];
        if (c.n) tramos.push([fx + 0.5, fy, 1 + GROSOR, GROSOR]);
        if (c.o) tramos.push([fx, fy + 0.5, GROSOR, 1 + GROSOR]);
        if (fy === filas - 1 && c.s) tramos.push([fx + 0.5, fy + 1, 1 + GROSOR, GROSOR]);
        if (fx === cols - 1 && c.e) tramos.push([fx + 1, fy + 0.5, GROSOR, 1 + GROSOR]);
      }
    }
    const muros = new THREE.InstancedMesh(new THREE.BoxGeometry(1, ALTO_MURO, 1), this.matMuro, tramos.length);
    const m = new THREE.Matrix4();
    tramos.forEach(([x, y, w, d], i) => {
      const p = this.mundo(x, y, ALTO_MURO / 2);
      m.makeScale(w, 1, d).setPosition(p);
      muros.setMatrixAt(i, m);
    });
    muros.castShadow = muros.receiveShadow = true;
    t.add(muros);
    // marco
    const marco = new THREE.MeshStandardMaterial({ color: '#4a2c18', roughness: 0.5 });
    for (const l of [-1, 1]) {
      t.add(caja(cols + 1.2, 0.7, 0.3, marco, { y: 0.1, z: l * (filas / 2 + 0.45) }));
      t.add(caja(0.3, 0.7, filas + 1.2, marco, { x: l * (cols / 2 + 0.45), y: 0.1 }));
    }
    // salida: hoyo y bandera
    const meta = this.mundo(cols - 0.5, filas - 0.5, 0.01);
    const hoyo = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({ color: '#120a06' }));
    hoyo.rotation.x = -Math.PI / 2;
    hoyo.position.copy(meta);
    t.add(hoyo);
    const anillo = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 24), new THREE.MeshBasicMaterial({ color: '#f2c22e' }));
    anillo.rotation.x = -Math.PI / 2;
    anillo.position.copy(meta).setY(0.012);
    t.add(anillo);
    const asta = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3), new THREE.MeshStandardMaterial({ color: '#ddd', metalness: 0.8, roughness: 0.3 }));
    asta.position.copy(meta).add(new THREE.Vector3(0.2, 0.65, 0));
    asta.castShadow = true;
    t.add(asta);
    this.bandera = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32, 8, 1), new THREE.MeshStandardMaterial({ color: '#e84a3c', side: THREE.DoubleSide }));
    this.bandera.position.copy(meta).add(new THREE.Vector3(0.45, 1.15, 0));
    this.bandera.castShadow = true;
    this.banderaBase = this.bandera.geometry.attributes.position.array.slice();
    t.add(this.bandera);
    const brillo = halo('#ffd84a', 1.6, 0.5);
    brillo.position.copy(meta).setY(0.3);
    t.add(brillo);
    this.bandeja.add(t);
    this.tablero = t;
    this.encuadrar();
  }

  encuadrar() {
    if (!this.cols) return;
    const v = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2));
    const hz = v * Math.max(0.4, this.camara.aspect);
    const dist = Math.max((this.cols / 2 + 1) / hz, (this.filas / 2 + 1.6) / v) * 1.02;
    const a = 0.32;
    this.camara.position.set(0, dist * Math.cos(a), dist * Math.sin(a));
    this.camara.lookAt(0, 0, 0.4);
  }

  ajustar(w, h) {
    super.ajustar(w, h);
    this.encuadrar();
  }

  celda(x, y) {
    return this.celdas[limitar(Math.floor(y), 0, this.filas - 1) * this.cols + limitar(Math.floor(x), 0, this.cols - 1)];
  }

  demo() {
    for (const j of this.jugadores.values()) {
      j.x = 1;
      j.y = -0.3;
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    if (!this.celdas) return;
    let ix = 0;
    let iy = 0;
    const activos = this.activos();
    for (const j of activos) {
      ix += j.x || 0;
      iy += j.y || 0;
      if (j.llego) continue;
      if (this.jugando) {
        j.vx += j.x * this.vel * dt;
        j.vy += -j.y * this.vel * dt;
      }
      const roce = Math.exp(-dt * 1.6);
      j.vx *= roce;
      j.vy *= roce;
      const maxV = 7;
      const v = Math.hypot(j.vx, j.vy);
      if (v > maxV) {
        j.vx *= maxV / v;
        j.vy *= maxV / v;
      }
      const pasos = Math.ceil((v * dt) / 0.2) || 1;
      for (let p = 0; p < pasos; p++) {
        j.bx += (j.vx * dt) / pasos;
        let c = this.celda(j.bx, j.by);
        const cx = Math.floor(j.bx);
        if (c.e && j.bx > cx + 1 - R) {
          j.bx = cx + 1 - R;
          this.golpe(j, j.vx);
          j.vx = -j.vx * 0.3;
        }
        if (c.o && j.bx < cx + R) {
          j.bx = cx + R;
          this.golpe(j, j.vx);
          j.vx = -j.vx * 0.3;
        }
        j.by += (j.vy * dt) / pasos;
        c = this.celda(j.bx, j.by);
        const cy = Math.floor(j.by);
        if (c.s && j.by > cy + 1 - R) {
          j.by = cy + 1 - R;
          this.golpe(j, j.vy);
          j.vy = -j.vy * 0.3;
        }
        if (c.n && j.by < cy + R) {
          j.by = cy + R;
          this.golpe(j, j.vy);
          j.vy = -j.vy * 0.3;
        }
        j.bx = limitar(j.bx, R, this.cols - R);
        j.by = limitar(j.by, R, this.filas - R);
      }
      this.monedas = this.monedas.filter((m) => {
        if (Math.hypot(m.x - j.bx, m.y - j.by) < 0.5) {
          j.monedas++;
          this.sumar(j, 25);
          this.texto3D(this.mundo(m.x, m.y, 0.8), '+25', j.color, 0.7);
          this.chispas3d.emitir(this.mundo(m.x, m.y, 0.3), '#ffd84a', 12, { vel: 2, vida: 0.4, tam: 0.05, grav: 4, brillo: 2 });
          this.sonido.moneda(j.monedas);
          this.bandeja.remove(m.m);
          return false;
        }
        return true;
      });
      if (this.jugando && Math.floor(j.bx) === this.cols - 1 && Math.floor(j.by) === this.filas - 1) {
        j.llego = true;
        j.llegadas++;
        const pts = PREMIOS[this.llegados++] || 40;
        this.sumar(j, pts, null, null, 'bueno', { fuerte: true });
        const p = this.mundo(j.bx, j.by, 1.4);
        this.texto3D(p, this.llegados === 1 ? `¡PRIMERO! +${pts}` : `#${this.llegados} +${pts}`, '#f2a516', 1.4, Math.round(this.h * 0.045));
        this.chispas3d.emitir(p, j.color, 30, { vel: 3, vida: 0.9, tam: 0.07, grav: 5, arriba: 1.5, brillo: 2 });
        this.sonido.moneda(0);
        this.sonido.moneda(4);
        if (this.llegados === 1) this.cambio = 12;
      }
    }
    if (this.cambio > 0) {
      this.cambio -= dt;
      if (this.cambio <= 0 || activos.every((j) => j.llego)) {
        this.cambio = 0;
        this.nuevo();
      }
    }
    // la bandeja se inclina un poco según el promedio de los celulares
    const n = Math.max(1, activos.length);
    const k = 1 - Math.exp(-dt * 4);
    this.bandeja.rotation.z += (-(ix / n) * 0.06 - this.bandeja.rotation.z) * k;
    this.bandeja.rotation.x += (-(iy / n) * 0.06 - this.bandeja.rotation.x) * k;
    for (const j of this.jugadores.values()) {
      if (!j.bola) continue;
      j.bola.visible = j.activo && !j.llego;
      j.bola.position.copy(this.mundo(j.bx, j.by, R));
      j.bola.rotation.x += (j.vy * dt) / R;
      j.bola.rotation.z -= (j.vx * dt) / R;
    }
    for (const m of this.monedas) m.m.rotation.y = this.reloj * 3 + m.x;
    if (this.bandera) {
      const pos = this.bandera.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = this.banderaBase[i * 3];
        pos.setZ(i, Math.sin(this.reloj * 6 + x * 8) * 0.06 * (x + 0.25));
      }
      pos.needsUpdate = true;
    }
  }

  golpe(j, v) {
    if (Math.abs(v) > 2.5) this.sonido.tono(180 + Math.abs(v) * 20, 0.04, { tipo: 'triangle', vol: Math.min(0.12, Math.abs(v) * 0.015) });
  }

  dibujar2D(c) {
    const fs = Math.max(10, Math.round(this.h * 0.018));
    for (const j of this.activos()) {
      if (j.llego || !j.bola) continue;
      const p = this.aPantalla(j.bola.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)));
      rotulo(c, j.nombre, p.x, p.y, { tam: fs, color: j.color });
    }
    this.marcador(c, [`🧩 LABERINTO ${this.ronda}`, this.cambio > 0 ? `CIERRA EN ${Math.ceil(this.cambio)}` : null]);
  }

  detalle(j) {
    return `${j.llegadas} salidas · ${j.monedas} monedas`;
  }

  destruir() {
    for (const g of [this.geoMoneda, this.geoBola]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'laberinto',
  nombre: 'Laberinto',
  color: '#a8693a',
  resumen: 'Inclina el celular para llevar tu bolita a la bandera.',
  como: 'Sostén el celular plano, como una bandeja, y inclínalo para rodar tu bolita. Llega a la bandera antes que los demás y recoge monedas en el camino.',
  control: { tipo: 'inclinar' },
  crear: (canvas, audio) => new JuegoLaberinto(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 108, melodia: [72, 74, 76, null, 79, null, 76, 74, 72, null, 69, null, 71, 72, null, null], bajo: [48, null, 55, null, 45, null, 52, null], timbre: 'square', vol: 0.025 }),
};
