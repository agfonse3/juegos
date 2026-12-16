import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, Publico } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo, pastilla } from '../../comun/dibujo.js?v=3';

const VENTANA = 0.17;
const DIF = { facil: { viaje: 1.4, robot: 0.45 }, normal: { viaje: 1.1, robot: 0.6 }, dificil: { viaje: 0.85, robot: 0.8 } };
const LARGO = 23.77;
const ANCHO = 10.97;
const ZJ = 10.6; // donde golpean los jugadores
const ZR = -10.6; // donde golpea el robot
const ESCALA_X = 4;
const REBOTE = 0.7;

function texturaCancha() {
  return texturaCanvas(512, 1024, (c, w, h) => {
    c.fillStyle = '#2f6fd6';
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.08;
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = Math.random() < 0.5 ? '#000' : '#fff';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    c.globalAlpha = 1;
    const mx = w * 0.1;
    const my = h * 0.06;
    const cw = w - mx * 2;
    const ch = h - my * 2;
    const X = (x) => mx + (x / ANCHO + 0.5) * cw;
    const Y = (z) => my + (z / LARGO + 0.5) * ch;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 6;
    const linea = (x1, z1, x2, z2) => {
      c.beginPath();
      c.moveTo(X(x1), Y(z1));
      c.lineTo(X(x2), Y(z2));
      c.stroke();
    };
    const sx = 8.23 / 2;
    const dx = ANCHO / 2;
    const lz = LARGO / 2;
    c.strokeRect(X(-dx), Y(-lz), X(dx) - X(-dx), Y(lz) - Y(-lz));
    linea(-sx, -lz, -sx, lz);
    linea(sx, -lz, sx, lz);
    linea(-sx, -6.4, sx, -6.4);
    linea(-sx, 6.4, sx, 6.4);
    linea(0, -6.4, 0, 6.4);
    linea(0, -lz, 0, -lz + 0.3);
    linea(0, lz, 0, lz - 0.3);
  });
}

function texturaRed() {
  return texturaCanvas(256, 64, (c, w, h) => {
    c.strokeStyle = 'rgba(20,20,30,0.9)';
    c.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 6) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = 0; y <= h; y += 6) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
  }, { repetir: [8, 1] });
}

class JuegoTenis extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50 });
    this.dif = DIF.normal;
    this.bola = null;
    this.espera = 1.5;
    this.turno = 0;
    this.marcadorRobot = 0;
    this.euforia = 0.3;
    this.armarEscena();
    this.robot = { x: 0, meta: 0, swing: 0, m: this.crearRobot() };
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1b2a6b');
      g.addColorStop(0.6, '#4a5fb0');
      g.addColorStop(1, '#9fb0e8');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.environment = entorno();
    e.environmentIntensity = 0.4;
    this.camara.position.set(0, 6.5, 20);
    this.camara.lookAt(0, 0, -3);
    e.add(new THREE.HemisphereLight('#eef2ff', '#3a4a3a', 1.3));
    const sol = new THREE.DirectionalLight('#ffffff', 2.4);
    sol.position.set(8, 20, 12);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 60 });
    e.add(sol);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#2a7a52', roughness: 0.9 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    e.add(piso);
    const cancha = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO / 0.8, LARGO / 0.88), new THREE.MeshStandardMaterial({ map: texturaCancha(), roughness: 0.6 }));
    cancha.rotation.x = -Math.PI / 2;
    cancha.position.y = 0.01;
    cancha.receiveShadow = true;
    e.add(cancha);
    // red
    const red = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO + 1.2, 0.9), new THREE.MeshBasicMaterial({ map: texturaRed(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    red.position.set(0, 0.5, 0);
    e.add(red);
    const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    e.add(caja(ANCHO + 1.2, 0.07, 0.05, blanco, { y: 0.95 }));
    for (const l of [-1, 1]) e.add(caja(0.1, 1.07, 0.1, new THREE.MeshStandardMaterial({ color: '#333', metalness: 0.7 }), { x: l * (ANCHO / 2 + 0.6), y: 0.53 }));
    // muros, letreros y público
    const muro = new THREE.MeshStandardMaterial({ color: '#173a5e', roughness: 0.8 });
    e.add(caja(30, 1.2, 0.3, muro, { y: 0.6, z: -17 }));
    for (const l of [-1, 1]) e.add(caja(0.3, 1.2, 36, muro, { x: l * 12, y: 0.6 }));
    e.add(caja(14, 0.5, 0.05, neon('#13f0d8', 1.6), { y: 0.9, z: -16.8, sombra: false }));
    this.publicos = [
      new Publico(e, { z: -18, ancho: 28, filas: 7 }),
      new Publico(e, { x: -13, ancho: 34, filas: 6, giro: Math.PI / 2 }),
      new Publico(e, { x: 13, ancho: 34, filas: 6, giro: -Math.PI / 2 }),
    ];
    // bola y su sombra
    this.malBola = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: '#e6f53b', emissive: '#b8c800', emissiveIntensity: 0.35, roughness: 0.6 }));
    this.malBola.castShadow = true;
    e.add(this.malBola);
    this.estela = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: '#f4ff7a', transparent: true, opacity: 0.3 - i * 0.035, depthWrite: false }));
      e.add(s);
      this.estela.push(s);
    }
    this.rastro = [];
  }

  crearPersona(color) {
    const g = new THREE.Group();
    const ropa = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const piel = new THREE.MeshStandardMaterial({ color: '#f0c49a', roughness: 0.7 });
    const blanco = new THREE.MeshStandardMaterial({ color: '#f4f4f4' });
    const piernas = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(l * 0.13, 0.85, 0);
      p.add(caja(0.16, 0.85, 0.18, blanco, { y: -0.42 }));
      g.add(p);
      return p;
    });
    g.add(caja(0.48, 0.65, 0.3, ropa, { y: 1.2 }));
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), piel);
    cabeza.position.y = 1.75;
    cabeza.castShadow = true;
    g.add(cabeza);
    const gorra = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), ropa);
    gorra.position.y = 1.78;
    g.add(gorra, caja(0.22, 0.03, 0.2, ropa, { y: 1.8, z: -0.18 }));
    const brazo = new THREE.Group();
    brazo.position.set(0.3, 1.45, 0);
    brazo.add(caja(0.12, 0.55, 0.12, piel, { y: -0.25 }));
    const raqueta = new THREE.Group();
    raqueta.position.y = -0.5;
    raqueta.add(caja(0.05, 0.4, 0.05, new THREE.MeshStandardMaterial({ color: '#222' }), { y: -0.2 }));
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), ropa);
    aro.position.y = -0.6;
    aro.scale.y = 1.3;
    const cuerdas = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    cuerdas.position.y = -0.6;
    cuerdas.scale.y = 1.3;
    raqueta.add(aro, cuerdas);
    raqueta.rotation.x = Math.PI;
    brazo.add(raqueta);
    g.add(brazo);
    // aro de turno en el piso (se encoge hasta el momento justo del golpe)
    const turno = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), neon(color, 2));
    turno.rotation.x = Math.PI / 2;
    turno.position.y = 0.05;
    const meta = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.03, 8, 40), neon('#ffffff', 1.4));
    meta.rotation.x = Math.PI / 2;
    meta.position.y = 0.05;
    g.add(turno, meta);
    this.escena.add(g);
    return { g, brazo, piernas, turno, meta };
  }

  crearRobot() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#c9d1dc', metalness: 0.8, roughness: 0.25 });
    const oscuro = new THREE.MeshStandardMaterial({ color: '#2a2f3a', metalness: 0.6, roughness: 0.4 });
    const rueda = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 20).rotateZ(Math.PI / 2), oscuro);
    rueda.position.y = 0.35;
    g.add(rueda);
    g.add(caja(0.9, 1, 0.6, metal, { y: 1.1 }));
    g.add(caja(0.7, 0.5, 0.5, metal, { y: 1.9 }));
    g.add(caja(0.56, 0.22, 0.05, oscuro, { y: 1.92, z: 0.26 }));
    const ojo = neon('#21f0ff', 2.5);
    for (const l of [-1, 1]) g.add(caja(0.12, 0.08, 0.02, ojo, { x: l * 0.13, y: 1.92, z: 0.29, sombra: false }));
    g.add(caja(0.04, 0.4, 0.04, oscuro, { y: 2.35 }));
    const foco = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), neon('#ff4f6b', 2.5));
    foco.position.y = 2.6;
    g.add(foco);
    const brazo = new THREE.Group();
    brazo.position.set(0.55, 1.4, 0);
    brazo.add(caja(0.14, 0.6, 0.14, oscuro, { y: -0.28 }));
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 24), neon('#ff4f6b', 1.2));
    aro.position.y = -0.95;
    aro.scale.y = 1.3;
    brazo.add(aro, caja(0.05, 0.35, 0.05, oscuro, { y: -0.6 }));
    g.add(brazo);
    g.rotation.y = 0;
    this.escena.add(g);
    return { g, brazo, foco };
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.bola = null;
    this.espera = 1.5;
    this.turno = 0;
    this.robot.x = 0;
    this.robot.meta = 0;
    this.marcadorRobot = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { devoluciones: 0, puntosGanados: 0, swing: 0, puntos: 0 });
  }

  nuevoJugador() {
    return { devoluciones: 0, puntosGanados: 0, swing: 0, m: null, px: 0 };
  }

  alEntrar(j) {
    j.m = this.crearPersona(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m.g);
    super.quitar(token);
  }

  pos(j) {
    const lista = this.activos();
    const i = Math.max(0, lista.indexOf(j));
    const n = Math.max(1, lista.length);
    return n === 1 ? 0 : -0.75 + (1.5 * i) / (n - 1);
  }

  sacar() {
    const lista = this.activos();
    if (!lista.length) return;
    const j = lista[this.turno++ % lista.length];
    this.bola = { de: this.robot.x, a: this.pos(j), t: 0, viaje: this.dif.viaje * azar(0.9, 1.15), hacia: 'jugador', token: j.token, color: j.color };
    this.robot.swing = 0.3;
    this.sonido.tono(700, 0.05, { tipo: 'square', vol: 0.1 });
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    j.swing = 0.3;
    const b = this.bola;
    if (!b || b.hacia !== 'jugador' || b.token !== j.token || b.golpeada) return;
    const error = Math.abs(b.t - 0.08 - b.viaje);
    if (error > VENTANA) return;
    b.golpeada = true;
    const destino = limitar(j.sx * 0.9, -0.85, 0.85);
    const llega = Math.abs(destino - this.robot.x) / this.dif.robot;
    const viaje = this.dif.viaje * (1.1 - limitar(Number(m.fuerza) || 0.6, 0.2, 1) * 0.35);
    const pos = this.posBola();
    this.bola = { de: this.pos(j), a: destino, t: 0, viaje, hacia: 'robot', token: j.token, color: j.color, gana: llega > viaje * 0.92 };
    this.robot.meta = destino;
    j.devoluciones++;
    const perfecto = error < 0.06;
    this.sumar(j, perfecto ? 40 : 20);
    this.texto3D(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), perfecto ? '¡PERFECTO! +40' : '+20', j.color, 0.8);
    this.chispas3d.emitir(pos, '#f4ff7a', perfecto ? 24 : 12, { vel: 4, vida: 0.4, tam: 0.06, grav: 3, brillo: 2 });
    this.sonido.tono(900, 0.05, { tipo: 'square', vol: 0.12 });
    this.sonido.ruido(0.06, { tipo: 'highpass', frec: 2500, vol: 0.25 });
  }

  demo(k) {
    if (k === 28) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.8 });
  }

  // Posición 3D de la bola en su viaje (bota una vez antes de llegar).
  posBola() {
    const b = this.bola;
    if (!b) return new THREE.Vector3(0, -5, 0);
    const k = limitar(b.t / b.viaje, 0, 1.4);
    const hacia = b.hacia === 'jugador';
    const z0 = hacia ? ZR : ZJ;
    const z1 = hacia ? ZJ : ZR;
    const x = (b.de + (b.a - b.de) * k) * ESCALA_X;
    const z = z0 + (z1 - z0) * k;
    let y;
    if (k < REBOTE) {
      const u = k / REBOTE;
      y = 1.1 * (1 - u) + Math.sin(u * Math.PI) * 2.6;
    } else {
      const u = (k - REBOTE) / (1 - REBOTE);
      y = Math.max(0.16, u * 1.1 + Math.sin(Math.min(u, 1) * Math.PI) * 1.3);
    }
    return new THREE.Vector3(x, Math.max(0.16, y), z);
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 14);
    this.euforia = Math.max(0.3, this.euforia - dt * 0.5);
    for (const p of this.publicos) p.animar(this.reloj, this.euforia);
    const r = this.robot;
    r.swing = Math.max(0, r.swing - dt);
    const paso = this.dif.robot * dt;
    const antes = r.x;
    r.x += limitar(r.meta - r.x, -paso, paso);
    r.m.g.position.set(r.x * ESCALA_X, 0, ZR - 0.6);
    r.m.g.rotation.z = (antes - r.x) * 6;
    r.m.brazo.rotation.z = r.swing > 0 ? 0.4 + (r.swing / 0.3) * 1.4 : 0.3;
    r.m.foco.material.color.setRGB(2.5, 0.4 + Math.sin(this.reloj * 6) * 0.3, 0.6);
    for (const j of this.jugadores.values()) {
      j.swing = Math.max(0, j.swing - dt);
      if (!j.m) continue;
      j.m.g.visible = j.activo;
      const x = this.pos(j) * ESCALA_X;
      j.px += (x - j.px) * Math.min(1, dt * 6);
      j.m.g.position.set(j.px, 0, ZJ + 0.5);
      const s = j.swing > 0 ? j.swing / 0.3 : 0;
      j.m.brazo.rotation.set(0, 0, 0);
      j.m.brazo.rotation.x = s > 0 ? -2.2 + (1 - s) * 3 : -0.4;
      j.m.brazo.rotation.z = s > 0 ? 0.8 - (1 - s) * 1.6 : 0.2;
      const b = this.bola;
      const mio = b && b.hacia === 'jugador' && b.token === j.token && !b.golpeada;
      j.m.turno.visible = j.m.meta.visible = !!mio;
      if (mio) {
        const falta = b.viaje + 0.08 - b.t;
        j.m.turno.scale.setScalar(0.75 + Math.max(0, falta) * 1.8);
        j.m.meta.material.color.setScalar(Math.abs(falta) < VENTANA ? 3 : 1.2);
      }
      const corre = Math.abs(x - j.px) > 0.05;
      j.m.piernas[0].rotation.x = corre ? Math.sin(this.reloj * 14) * 0.6 : 0;
      j.m.piernas[1].rotation.x = corre ? -Math.sin(this.reloj * 14) * 0.6 : 0;
    }
    if (this.jugando) this.jugar(dt);
    const p = this.posBola();
    this.malBola.position.copy(p);
    this.malBola.visible = !!this.bola;
    this.rastro.unshift(p);
    this.rastro.length = Math.min(this.rastro.length, 9);
    this.estela.forEach((s, i) => {
      const q = this.rastro[i + 1];
      s.visible = !!(this.bola && q);
      if (q) s.position.copy(q);
    });
  }

  jugar(dt) {
    const r = this.robot;
    if (!this.bola) {
      this.espera -= dt;
      if (this.espera <= 0) this.sacar();
      return;
    }
    const b = this.bola;
    const antes = b.t / b.viaje;
    b.t += dt;
    if (antes < REBOTE && b.t / b.viaje >= REBOTE) {
      this.sonido.tono(220, 0.06, { tipo: 'sine', vol: 0.15 });
      this.chispas3d.emitir(this.posBola().setY(0.05), '#ffffff', 6, { vel: 1.5, vida: 0.3, tam: 0.05, grav: 4, brillo: 1.4 });
    }
    if (b.hacia === 'jugador' && b.t > b.viaje + VENTANA + 0.1) {
      const j = this.jugadores.get(b.token);
      this.marcadorRobot++;
      if (j) {
        this.texto3D(this.posBola().setY(1.8), '¡FALLASTE!', '#e84a3c', 1);
        this.avisar(j, 'malo');
      }
      this.bola = null;
      this.espera = 1.2;
    } else if (b.hacia === 'robot' && b.t >= b.viaje) {
      const j = this.jugadores.get(b.token);
      if (b.gana) {
        if (j) {
          j.puntosGanados++;
          this.sumar(j, 100, null, null, 'bueno', { fuerte: true });
        }
        this.texto3D(new THREE.Vector3(b.a * ESCALA_X, 2.5, ZR), '¡PUNTO! +100', '#f2a516', 1.4, Math.round(this.h * 0.06));
        this.euforia = 1.6;
        this.sonido.moneda(2);
        this.sonido.ruido(1.2, { frec: 1800, vol: 0.08 });
        this.bola = null;
        this.espera = 1.4;
        r.meta = 0;
      } else {
        const lista = this.activos();
        const otro = lista[this.turno++ % Math.max(1, lista.length)];
        if (!otro) return (this.bola = null);
        this.bola = { de: r.x, a: this.pos(otro), t: 0, viaje: this.dif.viaje * azar(0.85, 1.1), hacia: 'jugador', token: otro.token, color: otro.color };
        r.swing = 0.3;
        this.sonido.tono(700, 0.05, { tipo: 'square', vol: 0.1 });
      }
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    for (const j of this.activos()) {
      if (!j.m) continue;
      const p = this.aPantalla(new THREE.Vector3(j.px, 0, ZJ + 1.2));
      pastilla(c, p.x, p.y + 4, j.nombre, { tam: fs, alinear: 'center', fondo: j.color, color: '#fffaf0' });
      const mira = this.aPantalla(new THREE.Vector3(limitar(j.sx * 0.9, -0.85, 0.85) * ESCALA_X, 0, ZR + 1));
      c.globalAlpha = 0.85;
      c.strokeStyle = j.color;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(mira.x, mira.y, h * 0.022, h * 0.009, 0, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
    const b = this.bola;
    if (b && b.hacia === 'jugador' && !b.golpeada) {
      const j = this.jugadores.get(b.token);
      if (j) rotulo(c, `¡${j.nombre}, prepárate!`, w / 2, h * 0.2, { tam: Math.round(h * 0.035), color: j.color });
    }
    hud(c, w, h, ['🎾 TENIS', `🤖 ROBOT ${this.marcadorRobot}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }

  detalle(j) {
    return `${j.devoluciones} devoluciones · ${j.puntosGanados} puntos ganados`;
  }
}

export default {
  id: 'tenis',
  nombre: 'Tenis Robot',
  color: '#13a8b8',
  resumen: 'Tenis en 3D: devuélvele la bola al robot y mándala lejos de él.',
  como: 'Cuando la bola venga hacia ti aparece un aro de tu color que se encoge: haz el raquetazo con el celular justo cuando toque el aro blanco. Apunta a la izquierda o derecha para mandarla lejos del robot.',
  control: { tipo: 'golpe', apuntar: true, clave: 'tenis', boton: '🎾 ¡RAQUETAZO!' },
  crear: (canvas, audio) => new JuegoTenis(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 118, melodia: [76, null, 74, 72, 74, null, 76, 79, 76, null, 72, null, 74, null, null, null], bajo: [48, null, 52, null, 53, null, 55, null], timbre: 'triangle', vol: 0.04 }),
};
