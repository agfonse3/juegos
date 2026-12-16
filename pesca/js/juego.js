import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { pastilla } from '../../comun/dibujo.js?v=3';

const PECES = [
  { nombre: 'Sardina', puntos: 50, color: '#9ab6d6', tam: 0.6, vel: 0.16, fuerza: 0.5, prob: 0.35 },
  { nombre: 'Pargo', puntos: 120, color: '#e8735a', tam: 0.9, vel: 0.12, fuerza: 0.9, prob: 0.3 },
  { nombre: 'Atún', puntos: 250, color: '#3f5f8a', tam: 1.3, vel: 0.09, fuerza: 1.5, prob: 0.18 },
  { nombre: 'Pez dorado', puntos: 500, color: '#f2a516', tam: 0.8, vel: 0.2, fuerza: 1.1, prob: 0.06 },
  { nombre: 'Bota vieja', puntos: 5, color: '#6b4a2b', tam: 0.8, vel: 0.03, fuerza: 0.3, prob: 0.11, bota: true },
];
const ANCHO = 32;
const SUP = 0;
const FONDO = -8.5;
const H = 13; // equivalencia con la altura de pantalla del juego 2D
const ZP = 0.6; // plano donde nadan los peces
const MUELLE_Y = 0.7;

function texturaFondo() {
  return texturaCanvas(32, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2b8fb6');
    g.addColorStop(0.6, '#145878');
    g.addColorStop(1, '#0a2a3e');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

class JuegoPesca extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 45 });
    this.peces = [];
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f08a5a');
      g.addColorStop(0.5, '#f6b46b');
      g.addColorStop(1, '#ffe2b0');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.environment = entorno();
    e.environmentIntensity = 0.4;
    e.add(new THREE.HemisphereLight('#ffe8c8', '#1a4a5e', 1.3));
    const sol = new THREE.DirectionalLight('#ffd8a0', 2.4);
    sol.position.set(-12, 20, 12);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 8, bottom: -12, near: 1, far: 60 });
    e.add(sol);
    const solDisco = halo('#fff0c0', 16, 0.9);
    solDisco.position.set(10, 9, -40);
    e.add(solDisco);
    // orilla lejana con colinas y árboles
    const colina = new THREE.MeshStandardMaterial({ color: '#5a8a4a', roughness: 1, flatShading: true });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(azar(6, 10), 12, 8), colina);
      m.position.set(-40 + i * 11, -azar(3, 5), -azar(30, 38));
      e.add(m);
    }
    const hoja = new THREE.MeshStandardMaterial({ color: '#2f6a3a', flatShading: true });
    for (let i = 0; i < 22; i++) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(azar(0.8, 1.3), azar(2.5, 4), 7), hoja);
      a.position.set(azar(-40, 40), 1.5, -azar(24, 30));
      e.add(a);
    }
    const lejos = new THREE.Mesh(new THREE.PlaneGeometry(200, 40), new THREE.MeshStandardMaterial({ color: '#4fa6c4', roughness: 0.2, metalness: 0.2 }));
    lejos.rotation.x = -Math.PI / 2;
    lejos.position.set(0, SUP - 0.01, -30);
    e.add(lejos);
    // corte del agua: fondo, arena, plantas y frente translúcido
    const fondo = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO + 30, -FONDO + 0.5), new THREE.MeshBasicMaterial({ map: texturaFondo() }));
    fondo.position.set(0, (FONDO + SUP) / 2, -3);
    e.add(fondo);
    const arena = new THREE.Mesh(new THREE.BoxGeometry(ANCHO + 30, 1, 5), new THREE.MeshStandardMaterial({ color: '#c9a86a', roughness: 1 }));
    arena.position.set(0, FONDO - 0.5, -0.5);
    arena.receiveShadow = true;
    e.add(arena);
    const alga = new THREE.MeshStandardMaterial({ color: '#2f8a5a', roughness: 0.8, side: THREE.DoubleSide });
    this.algas = [];
    for (let i = 0; i < 28; i++) {
      const alto = azar(1.2, 3.5);
      const a = new THREE.Mesh(new THREE.PlaneGeometry(0.35, alto, 1, 6), alga);
      a.position.set(azar(-22, 22), FONDO + alto / 2, azar(-2.5, -0.3));
      a.userData.base = a.geometry.attributes.position.array.slice();
      a.userData.fase = Math.random() * 6;
      e.add(a);
      this.algas.push(a);
    }
    for (let i = 0; i < 14; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(azar(0.3, 0.8), 0), new THREE.MeshStandardMaterial({ color: '#6a7a80', roughness: 1, flatShading: true }));
      r.position.set(azar(-20, 20), FONDO + 0.1, azar(-2, 1));
      e.add(r);
    }
    this.superficie = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO + 30, 6, 60, 4), new THREE.MeshPhysicalMaterial({ color: '#5cc0e0', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.75 }));
    this.superficie.rotation.x = -Math.PI / 2;
    this.superficie.position.set(0, SUP, -0.5);
    this.supBase = this.superficie.geometry.attributes.position.array.slice();
    e.add(this.superficie);
    const vidrio = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO + 30, -FONDO), new THREE.MeshBasicMaterial({ color: '#3aa6c9', transparent: true, opacity: 0.22, depthWrite: false }));
    vidrio.position.set(0, FONDO / 2, 2.5);
    e.add(vidrio);
    const borde = new THREE.Mesh(new THREE.BoxGeometry(ANCHO + 30, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: '#d8f4ff' }));
    borde.position.set(0, SUP, 2.5);
    e.add(borde);
    const luzAgua = new THREE.PointLight('#7fe0ff', 30, 30, 1.2);
    luzAgua.position.set(0, -2, 6);
    e.add(luzAgua);
    // muelle
    const madera = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.8 });
    for (let x = -ANCHO / 2 - 2; x <= ANCHO / 2 + 2; x += 0.62) e.add(caja(0.58, 0.15, 2, madera, { x, y: MUELLE_Y, z: -1.4 }));
    for (let x = -ANCHO / 2; x <= ANCHO / 2; x += 4) e.add(caja(0.25, MUELLE_Y - FONDO, 0.25, new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 1 }), { x, y: (MUELLE_Y + FONDO) / 2, z: -0.5 }));
    this.camara.position.set(0, -0.6, 19);
    this.camara.lookAt(0, -1.6, 0);
    this.geoPez = new THREE.SphereGeometry(0.5, 16, 12);
    this.geoCola = new THREE.ConeGeometry(0.35, 0.5, 4).rotateZ(Math.PI / 2);
  }

  crearPez(tipo) {
    const g = new THREE.Group();
    if (tipo.bota) {
      const cuero = new THREE.MeshStandardMaterial({ color: tipo.color, roughness: 0.9 });
      g.add(caja(0.35, 0.7, 0.3, cuero, { y: 0.2 }));
      g.add(caja(0.7, 0.25, 0.3, cuero, { x: 0.17, y: -0.2 }));
      g.add(caja(0.75, 0.06, 0.32, new THREE.MeshStandardMaterial({ color: '#2a1a0e' }), { x: 0.17, y: -0.34 }));
      g.scale.setScalar(tipo.tam);
      this.escena.add(g);
      return { g, cola: null };
    }
    const mat = new THREE.MeshStandardMaterial({ color: tipo.color, roughness: 0.35, metalness: tipo.nombre === 'Pez dorado' ? 0.7 : 0.2, emissive: tipo.nombre === 'Pez dorado' ? '#6a4000' : '#000000' });
    const cuerpo = new THREE.Mesh(this.geoPez, mat);
    cuerpo.scale.set(1.3, 0.75, 0.45);
    const panza = new THREE.Mesh(this.geoPez, new THREE.MeshStandardMaterial({ color: '#f2f2ea', roughness: 0.5 }));
    panza.scale.set(1.1, 0.45, 0.4);
    panza.position.y = -0.15;
    const cola = new THREE.Group();
    cola.position.x = -0.65;
    const aleta = new THREE.Mesh(this.geoCola, mat);
    aleta.scale.set(1, 1, 0.3);
    aleta.position.x = -0.2;
    cola.add(aleta);
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.35, 3), mat);
    dorsal.position.set(0, 0.38, 0);
    dorsal.scale.z = 0.3;
    const ojo = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: '#111' }));
    ojo.position.set(0.42, 0.1, 0.2);
    g.add(cuerpo, panza, cola, dorsal, ojo);
    g.scale.setScalar(tipo.tam);
    this.escena.add(g);
    return { g, cola };
  }

  crearPescador(color) {
    const g = new THREE.Group();
    const ropa = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const piel = new THREE.MeshStandardMaterial({ color: '#e8b98f' });
    const pant = new THREE.MeshStandardMaterial({ color: '#3a4a5a' });
    for (const l of [-1, 1]) g.add(caja(0.2, 0.8, 0.22, pant, { x: l * 0.13, y: 0.4 }));
    g.add(caja(0.55, 0.7, 0.32, ropa, { y: 1.15 }));
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), piel);
    cabeza.position.y = 1.72;
    g.add(cabeza);
    const sombrero = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 20), new THREE.MeshStandardMaterial({ color: '#e8d08a' }));
    sombrero.position.y = 1.86;
    const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.18, 16), sombrero.material);
    copa.position.y = 1.95;
    g.add(sombrero, copa);
    const cana = new THREE.Group();
    cana.position.set(0.25, 1.25, 0.2);
    const vara = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.035, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#4a2a14' }));
    vara.position.y = 1.3;
    const carrete = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ccc', metalness: 0.8 }));
    carrete.position.y = 0.25;
    cana.add(vara, carrete);
    g.add(cana);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    g.scale.setScalar(1.25);
    const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.8 }));
    const corcho = new THREE.Group();
    const arriba = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e84a3c' }));
    const abajo = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    corcho.add(arriba, abajo);
    const anzuelo = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 12, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: '#ddd', metalness: 1, roughness: 0.2 }));
    this.escena.add(g, linea, corcho, anzuelo);
    return { g, cana, linea, corcho, anzuelo };
  }

  nuevoJugador() {
    return { estado: 'listo', anzuelo: null, pez: null, pica: 0, capturas: 0, mejor: '', m: null };
  }

  alEntrar(j) {
    j.m = this.crearPescador(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) for (const o of [j.m.g, j.m.linea, j.m.corcho, j.m.anzuelo]) this.escena.remove(o);
    if (j && j.pez) j.pez.presa = null;
    super.quitar(token);
  }

  preparar() {
    for (const p of this.peces) this.escena.remove(p.m.g);
    this.peces = [];
    for (const j of this.jugadores.values()) Object.assign(j, { estado: 'listo', anzuelo: null, pez: null, pica: 0, capturas: 0, mejor: '', puntos: 0 });
  }

  muelle(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const n = Math.max(1, lista.length);
    const ancho = this.anchoVisible();
    return { x: ancho * ((i + 0.5) / n) - ancho / 2, y: MUELLE_Y + 0.08 };
  }

  anchoVisible() {
    const visible = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2)) * this.camara.aspect * 19 * 2 * 0.92;
    return Math.min(ANCHO, visible);
  }

  // Sube el anzuelo de regreso a la caña para poder lanzar otra vez.
  recogerTodo(j) {
    if (j.pez) {
      j.pez.presa = null;
      j.pez = null;
    }
    if (j.anzuelo) {
      j.estado = 'recogiendo';
      this.sonido.tono(700, 0.12, { tipo: 'triangle', vol: 0.06, hasta: 1100 });
    } else j.estado = 'listo';
  }

  punta(j) {
    const p = this.muelle(j);
    const lado = p.x < 0 ? 1 : -1;
    return new THREE.Vector3(p.x + lado * 1.5, p.y + 3, -0.8);
  }

  nuevoPez() {
    let r = Math.random();
    let tipo = PECES[0];
    for (const p of PECES) {
      if (r < p.prob) {
        tipo = p;
        break;
      }
      r -= p.prob;
    }
    const dir = Math.random() < 0.5 ? 1 : -1;
    const p = { tipo, x: dir > 0 ? -ANCHO / 2 - 3 : ANCHO / 2 + 3, y: azar(SUP - 1.6, FONDO + 1), dir, cola: 0, presa: null, m: this.crearPez(tipo) };
    this.peces.push(p);
  }

  alMensaje(j, m) {
    if (!this.jugando) return;
    if (m.t === 'golpe') {
      if (j.estado === 'listo') {
        const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
        const p = this.muelle(j);
        const lado = p.x < 0 ? 1 : -1;
        const borde = this.anchoVisible() / 2 - 0.8;
        const destino = limitar(p.x + lado * ANCHO * (0.08 + fuerza * 0.3), -borde, borde);
        const t = this.punta(j);
        j.anzuelo = { x: t.x, y: t.y, desde: { x: t.x, y: t.y }, hasta: destino, t: 0, espera: 0 };
        j.estado = 'lanzando';
        this.sonido.lanzar();
      } else if (j.estado === 'pica') {
        j.estado = 'pelea';
        j.pez.presa = j.token;
        this.avisar(j, 'aviso', { texto: '¡Enganchado! Toca RECOGER rápido' });
        this.sonido.tono(500, 0.15, { tipo: 'square', vol: 0.08, hasta: 900 });
      } else if (j.estado === 'pelea') {
        this.recoger(j, 2);
      } else if (j.estado === 'hundiendo') {
        // un latigazo sin pez saca el anzuelo para volver a lanzar
        this.recogerTodo(j);
      }
    } else if (m.t === 'boton' && m.id === 'recoger') {
      if (j.estado === 'hundiendo') this.recogerTodo(j);
      else this.recoger(j, 1);
    }
  }

  recoger(j, cuanto) {
    if (j.estado === 'pelea') {
      j.anzuelo.y += (H * 0.022 * cuanto) / j.pez.tipo.fuerza;
      this.sonido.click();
    } else if (j.estado === 'hundiendo') {
      j.anzuelo.y += H * 0.04 * cuanto;
    }
  }

  demo(k) {
    if (k === 2) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.7 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    while (this.peces.length < 9) this.nuevoPez();
    for (const p of this.peces) {
      p.cola += dt * 8;
      if (p.presa) continue;
      p.x += p.dir * p.tipo.vel * ANCHO * dt;
      p.y += Math.sin(this.reloj * 1.5 + p.x * 0.3) * H * 0.01 * dt;
    }
    const quedan = [];
    for (const p of this.peces) {
      if (p.presa || (p.x > -ANCHO / 2 - 5 && p.x < ANCHO / 2 + 5)) quedan.push(p);
      else this.escena.remove(p.m.g);
    }
    this.peces = quedan;
    if (Math.random() < dt * 3) this.chispas3d.emitir(new THREE.Vector3(azar(-16, 16), FONDO + 0.3, azar(-1, 1.5)), '#d8f4ff', 1, { vel: 0.2, vida: 3, tam: azar(0.05, 0.12), grav: -2.5, arriba: 0, brillo: 1 });

    for (const j of this.jugadores.values()) {
      // si alguien se desconecta suelta su pez y su anzuelo
      if (!j.activo && j.estado !== 'listo') {
        if (j.pez) j.pez.presa = null;
        Object.assign(j, { estado: 'listo', pez: null, anzuelo: null });
      }
      // nunca quedarse en un estado imposible
      if (j.estado !== 'listo' && !j.anzuelo) j.estado = 'listo';
      if ((j.estado === 'pica' || j.estado === 'pelea') && (!j.pez || !this.peces.includes(j.pez))) {
        j.pez = null;
        j.estado = 'hundiendo';
      }
    }
    for (const j of this.activos()) {
      const a = j.anzuelo;
      if (j.estado === 'recogiendo') {
        const t = this.punta(j);
        a.y += 9 * dt;
        a.x += (t.x - a.x) * Math.min(1, dt * 3);
        if (a.y >= SUP + 0.1) {
          j.anzuelo = null;
          j.estado = 'listo';
        }
      } else if (j.estado === 'lanzando') {
        a.t += dt / 0.6;
        const k = Math.min(1, a.t);
        a.x = a.desde.x + (a.hasta - a.desde.x) * k;
        a.y = a.desde.y + (SUP - a.desde.y) * k + Math.sin(k * Math.PI) * H * 0.12;
        if (k >= 1) {
          j.estado = 'hundiendo';
          this.chispas3d.emitir(new THREE.Vector3(a.x, SUP, ZP), '#d8f4ff', 14, { vel: 2, vida: 0.5, tam: 0.07, grav: 8, arriba: 2, brillo: 1.2 });
          this.sonido.ruido(0.25, { frec: 900, vol: 0.08 });
        }
      } else if (j.estado === 'hundiendo') {
        a.y = Math.max(FONDO + 0.13, a.y - H * 0.1 * dt);
        a.espera = (a.espera || 0) + dt;
        if (a.y > SUP + 0.07) {
          j.estado = 'listo';
          j.anzuelo = null;
          continue;
        }
        // los peces cercanos se acercan a curiosear el anzuelo
        for (const p of this.peces) {
          if (p.presa || p.tipo.bota) continue;
          const d = Math.hypot(p.x - a.x, p.y - a.y);
          if (d < 4) {
            p.y += Math.sign(a.y - p.y) * Math.min(Math.abs(a.y - p.y), 1.5 * dt);
            if (Math.sign(a.x - p.x) !== p.dir && d < 2.5) p.dir = Math.sign(a.x - p.x) || p.dir;
          }
        }
        // si nada pica en un buen rato, se recoge solo
        if (a.espera > 9) {
          this.recogerTodo(j);
          this.avisar(j, 'aviso', { texto: 'Nada picó, ¡lanza otra vez!' });
          continue;
        }
        for (const p of this.peces) {
          if (p.presa || p.tipo.bota) continue;
          if (Math.hypot(p.x - a.x, p.y - a.y) < H * 0.09 && Math.random() < dt * 1.2) {
            j.estado = 'pica';
            j.pez = p;
            j.pica = 1.3;
            p.presa = 'pica';
            this.avisar(j, 'pica');
            this.sonido.tono(1200, 0.08, { tipo: 'square', vol: 0.08, cuando: 0 });
            this.sonido.tono(1200, 0.08, { tipo: 'square', vol: 0.08, cuando: 0.15 });
            break;
          }
        }
        if (j.estado === 'hundiendo') {
          for (const p of this.peces) {
            if (p.presa || !p.tipo.bota) continue;
            if (Math.hypot(p.x - a.x, p.y - a.y) < H * 0.06) {
              j.estado = 'pelea';
              j.pez = p;
              p.presa = j.token;
            }
          }
        }
      } else if (j.estado === 'pica') {
        j.pica -= dt;
        a.espera = (a.espera || 0) + dt;
        j.pez.x = a.x + Math.sin(this.reloj * 30) * 0.06;
        j.pez.y = a.y - 0.26;
        if (j.pica <= 0) {
          j.pez.presa = null;
          j.pez.dir *= -1;
          j.pez = null;
          j.estado = 'hundiendo';
          this.texto3D(new THREE.Vector3(a.x, a.y + 0.5, ZP), 'se escapó…', '#fffaf0', 0.8);
        }
      } else if (j.estado === 'pelea') {
        const p = j.pez;
        a.y -= H * 0.05 * p.tipo.fuerza * dt;
        a.x += Math.sin(this.reloj * 3 + p.tipo.fuerza) * ANCHO * 0.05 * dt;
        a.x = limitar(a.x, -this.anchoVisible() / 2 + 0.8, this.anchoVisible() / 2 - 0.8);
        p.x = a.x;
        p.y = a.y - 0.26;
        if (a.y <= FONDO + 0.07) {
          p.presa = null;
          j.pez = null;
          j.estado = 'hundiendo';
          this.texto3D(new THREE.Vector3(a.x, a.y + 1.5, ZP), '¡se soltó!', '#e84a3c', 0.9);
          this.avisar(j, 'malo');
        } else if (a.y >= SUP) {
          j.capturas++;
          j.mejor = p.tipo.nombre;
          this.sumar(j, p.tipo.puntos, null, null, 'bueno', { fuerte: p.tipo.puntos > 200 });
          this.texto3D(new THREE.Vector3(a.x, SUP + 2.2, ZP), p.tipo.bota ? `¡Una bota! 🥾 +${p.tipo.puntos}` : `¡${p.tipo.nombre}! +${p.tipo.puntos}`, p.tipo.color, 1.3);
          this.chispas3d.emitir(new THREE.Vector3(a.x, SUP, ZP), '#d8f4ff', 26, { vel: 3, vida: 0.7, tam: 0.08, grav: 8, arriba: 2.5, brillo: 1.4 });
          if (p.tipo.puntos >= 250) this.chispas3d.emitir(new THREE.Vector3(a.x, SUP + 1, ZP), '#ffd84a', 24, { vel: 3, vida: 0.8, tam: 0.06, grav: 3, brillo: 2.5 });
          this.sonido.moneda(2);
          this.peces = this.peces.filter((x) => x !== p);
          this.escena.remove(p.m.g);
          j.pez = null;
          j.anzuelo = null;
          j.estado = 'listo';
        }
      }
    }
    this.mover(dt);
  }

  mover(dt) {
    for (const p of this.peces) {
      const g = p.m.g;
      g.position.set(p.x, p.y, ZP + (p.tipo.tam - 1) * 0.3);
      if (p.presa && p.presa !== 'pica') {
        g.rotation.set(0, 0, Math.PI / 2 + Math.sin(this.reloj * 20) * 0.3);
      } else {
        g.rotation.set(0, p.dir > 0 ? 0 : Math.PI, Math.sin(this.reloj * 2 + p.x) * 0.08);
      }
      if (p.m.cola) p.m.cola.rotation.y = Math.sin(p.cola) * 0.5;
    }
    for (const j of this.jugadores.values()) {
      if (!j.m) continue;
      const ver = j.activo;
      const mu = this.muelle(j);
      const lado = mu.x < 0 ? 1 : -1;
      j.m.g.visible = ver;
      j.m.g.position.set(mu.x, mu.y, -1.3);
      j.m.g.rotation.y = lado > 0 ? 0.3 : -0.3;
      const tension = j.estado === 'pelea' ? 0.35 + Math.sin(this.reloj * 18) * 0.06 : j.estado === 'pica' ? 0.2 : 0;
      j.m.cana.rotation.z = -lado * (0.75 - tension);
      j.m.cana.scale.x = lado;
      const tip = new THREE.Vector3(0, 2.6, 0);
      j.m.cana.children[0].updateMatrixWorld();
      j.m.cana.localToWorld(tip);
      const a = j.anzuelo;
      const hay = ver && !!a;
      j.m.linea.visible = j.m.anzuelo.visible = hay;
      j.m.corcho.visible = hay && j.estado !== 'lanzando';
      if (hay) {
        const gancho = new THREE.Vector3(a.x, a.y, ZP);
        const flota = new THREE.Vector3(a.x, SUP + 0.05 + (j.estado === 'pica' ? Math.sin(this.reloj * 30) * 0.08 - 0.08 : Math.sin(this.reloj * 2) * 0.03), ZP);
        const pts = j.estado === 'lanzando' ? [tip, gancho] : [tip, flota, gancho];
        j.m.linea.geometry.setFromPoints(pts);
        j.m.corcho.position.copy(flota);
        j.m.anzuelo.position.copy(gancho);
      }
    }
    const pos = this.superficie.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = this.supBase[i * 3];
      pos.setZ(i, Math.sin(x * 0.8 + this.reloj * 2) * 0.05 + Math.sin(x * 2.1 - this.reloj * 3) * 0.02);
    }
    pos.needsUpdate = true;
    for (const a of this.algas) {
      const p = a.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = a.userData.base[i * 3 + 1];
        const k = y / 3 + 0.5;
        p.setX(i, a.userData.base[i * 3] + Math.sin(this.reloj * 1.5 + a.userData.fase + y) * 0.15 * k);
      }
      p.needsUpdate = true;
    }
  }

  dibujar2D(c) {
    const { h } = this;
    const fs = Math.max(10, Math.round(h * 0.019));
    for (const j of this.activos()) {
      if (!j.m) continue;
      const mu = this.muelle(j);
      const p = this.aPantalla(new THREE.Vector3(mu.x, mu.y + 2.9, -1.3));
      const estado = { listo: '¡LANZA!', lanzando: '…', hundiendo: 'esperando', recogiendo: 'recogiendo…', pica: '¡JALA YA!', pelea: '¡RECOGE!' }[j.estado];
      pastilla(c, p.x, p.y, `${j.nombre} · ${estado}`, { tam: fs, alinear: 'center', fondo: j.estado === 'pica' ? '#f2a516' : j.color, color: j.estado === 'pica' ? '#1d1a2b' : '#fffaf0' });
    }
    this.marcador(c, ['🎣 PESCA']);
  }

  detalle(j) {
    return `${j.capturas} capturas${j.mejor ? ' · última: ' + j.mejor : ''}`;
  }

  destruir() {
    for (const g of [this.geoPez, this.geoCola]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'pesca',
  nombre: 'Pesca',
  color: '#3aa6c9',
  resumen: 'Lanza el anzuelo, espera que piquen y recoge rápido.',
  como: 'Lanza con un latigazo del celular. Cuando vibre (¡picó!), jala hacia arriba de golpe y luego toca RECOGER muy rápido hasta sacar el pez.',
  control: { tipo: 'golpe', titulo: '🎣 ¡LANZA LA CAÑA!', ayuda: 'Latigazo para lanzar · jalón cuando vibre', boton: '🎣 LANZAR / JALAR', extra: { id: 'recoger', texto: '🔄 ¡RECOGER!' } },
  crear: (canvas, audio) => new JuegoPesca(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 96, melodia: [67, null, 69, 71, null, 74, 71, null, 69, null, 67, 64, null, 62, null, null], bajo: [43, null, 50, null, 48, null, 47, null], timbre: 'triangle', vol: 0.04 }),
};
