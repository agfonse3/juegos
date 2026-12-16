import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo, Publico } from '../../comun/tres.js?v=3';
import { barra, rotulo } from '../../comun/dibujo.js?v=3';

const ALMOHADAS = [[-0.78, 0.28], [0.78, 0.28], [-0.78, -0.42], [0.78, -0.42]];
const DIF = { facil: { vida: 1500, cada: 1.3 }, normal: { vida: 2200, cada: 1.0 }, dificil: { vida: 3000, cada: 0.8 } };
const COLORES_ROBOT = ['#e84a3c', '#2f6fd6', '#8a4fd6', '#2fa86a', '#f2a516'];
const CY = 2.4; // altura del centro del robot
const S = 1; // tamaño de referencia (equivale a la "s" del juego 2D)
const ZP = 0.75; // plano de las almohadillas

const almohada = (i) => new THREE.Vector3(ALMOHADAS[i][0] * S * 1.6, CY + ALMOHADAS[i][1] * S * 1.6, ZP);

function texturaLona() {
  return texturaCanvas(512, 512, (c, w, h) => {
    c.fillStyle = '#2b4c8a';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < w; i += 8) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, h);
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.font = 'bold 90px Bungee, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ROBO', w / 2, h / 2 - 50);
    c.fillText('BOX', w / 2, h / 2 + 50);
  });
}

class JuegoBoxeo extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50, brillo: { fuerza: 0.35, radio: 0.4, umbral: 0.95 } });
    this.dif = DIF.normal;
    this.ronda = 0;
    this.euforia = 0.4;
    this.armarEscena();
    this.nuevoRobot();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#120d1c');
    e.environment = entorno();
    e.environmentIntensity = 0.3;
    e.fog = new THREE.Fog('#120d1c', 18, 40);
    this.camara.position.set(0, 2.6, 7.2);
    this.camara.lookAt(0, 2.25, 0);
    e.add(new THREE.HemisphereLight('#c8b8ff', '#20142a', 0.7));
    const foco = new THREE.SpotLight('#ffffff', 45, 30, 0.5, 0.5, 1.4);
    foco.position.set(0, 12, 4);
    foco.target.position.set(0, 1.5, 0);
    foco.castShadow = true;
    foco.shadow.mapSize.set(2048, 2048);
    e.add(foco, foco.target);
    for (const [x, color] of [[-7, '#ff4fa0'], [7, '#4fd0ff']]) {
      const s = new THREE.SpotLight(color, 22, 25, 0.45, 0.6, 1.4);
      s.position.set(x, 8, 3);
      s.target.position.set(0, 2, 0);
      e.add(s, s.target);
    }
    // ring
    const lona = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 9), [null, null, new THREE.MeshStandardMaterial({ map: texturaLona(), roughness: 0.8 }), null, null, null].map((m) => m || new THREE.MeshStandardMaterial({ color: '#1d2a4a', roughness: 0.7 })));
    lona.position.set(0, -0.3, -0.8);
    lona.receiveShadow = true;
    e.add(lona);
    const poste = new THREE.MeshStandardMaterial({ color: '#d8d8e0', metalness: 0.8, roughness: 0.3 });
    const esquinas = [[-4.4, -5.2], [4.4, -5.2], [-4.4, 3.6], [4.4, 3.6]];
    for (const [x, z] of esquinas) e.add(caja(0.25, 2, 0.25, poste, { x, y: 1, z }));
    const colores = ['#e84a3c', '#fffaf0', '#2f6fd6'];
    colores.forEach((color, k) => {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
      const y = 0.6 + k * 0.45;
      for (const [a, b] of [[0, 1], [0, 2], [1, 3]]) {
        const [x1, z1] = esquinas[a];
        const [x2, z2] = esquinas[b];
        const largo = Math.hypot(x2 - x1, z2 - z1);
        const cuerda = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, largo, 8), mat);
        cuerda.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        cuerda.rotation.set(Math.PI / 2, 0, 0);
        if (z1 === z2) cuerda.rotation.set(0, 0, Math.PI / 2);
        e.add(cuerda);
      }
    });
    this.publicos = [new Publico(e, { z: -9, ancho: 26, filas: 8 }), new Publico(e, { x: -9, z: -1, ancho: 16, filas: 7, giro: Math.PI / 2 }), new Publico(e, { x: 9, z: -1, ancho: 16, filas: 7, giro: -Math.PI / 2 })];
    // pantallas de luz arriba
    for (let i = 0; i < 8; i++) {
      const f = halo(i % 2 ? '#ff9ad0' : '#9ad8ff', 2.4, 0.6);
      f.position.set(-10.5 + i * 3, 9 + Math.sin(i) * 0.5, -8);
      e.add(f);
    }
    this.armarRobot();
    this.geoGuante = new THREE.SphereGeometry(0.3, 18, 14);
  }

  armarRobot() {
    const g = new THREE.Group();
    this.matRobot = new THREE.MeshStandardMaterial({ color: '#e84a3c', metalness: 0.5, roughness: 0.35 });
    const metal = new THREE.MeshStandardMaterial({ color: '#c9d1dc', metalness: 0.85, roughness: 0.25 });
    const oscuro = new THREE.MeshStandardMaterial({ color: '#2a2f3a', metalness: 0.6, roughness: 0.4 });
    // base y cuerpo
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 24), oscuro);
    base.position.y = 0.25;
    const columna = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1, 12), metal);
    columna.position.y = 0.9;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.9), this.matRobot);
    torso.position.y = CY - 0.1;
    const panel = caja(0.9, 0.6, 0.05, oscuro, { y: CY - 0.25, z: 0.46 });
    this.corazon = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), neon('#ff4f6b', 2.2));
    this.corazon.position.set(0, CY - 0.25, 0.49);
    const cabeza = new THREE.Group();
    cabeza.position.y = CY + 1.05;
    cabeza.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.7), this.matRobot));
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.05), oscuro);
    visor.position.z = 0.36;
    cabeza.add(visor);
    this.ojos = [-1, 1].map((l) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), neon('#21f0ff', 2.5));
      o.position.set(l * 0.17, 0, 0.39);
      cabeza.add(o);
      return o;
    });
    for (const l of [-1, 1]) {
      const antena = caja(0.05, 0.35, 0.05, metal, { x: l * 0.3, y: 0.45 });
      cabeza.add(antena);
    }
    g.add(base, columna, torso, panel, this.corazon, cabeza);
    // brazos que sostienen las almohadillas
    this.almohadas = ALMOHADAS.map((_, i) => {
      const p = almohada(i);
      const brazo = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 10), metal);
      const hombro = new THREE.Vector3(Math.sign(p.x) * 0.7, p.y > CY ? CY + 0.4 : CY - 0.5, 0);
      const fin = p.clone().setZ(ZP - 0.25);
      brazo.position.copy(hombro).lerp(fin, 0.5);
      brazo.scale.y = hombro.distanceTo(fin);
      brazo.lookAt(fin);
      brazo.rotateX(Math.PI / 2);
      g.add(brazo);
      const pad = new THREE.Group();
      pad.position.copy(p);
      const aro = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 28).rotateX(Math.PI / 2), oscuro);
      const cara = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.6, emissive: '#ffcc22', emissiveIntensity: 0 }));
      cara.position.z = 0.1;
      const luz = halo('#ffd84a', 1.7, 0);
      luz.position.z = 0.2;
      pad.add(aro, cara, luz);
      g.add(pad);
      return { pad, cara, luz, empuje: 0 };
    });
    // escudo
    this.escudo = new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2.2), new THREE.MeshBasicMaterial({ color: '#21d0ff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.escudo.rotation.x = Math.PI / 2;
    this.escudo.position.set(0, CY, -0.4);
    g.add(this.escudo);
    g.traverse((o) => o.isMesh && o !== this.escudo && (o.castShadow = true));
    this.escena.add(g);
    this.robotG = g;
  }

  crearGuante(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
    const puno = new THREE.Mesh(this.geoGuante, mat);
    puno.scale.set(1, 0.9, 1.1);
    const pulgar = new THREE.Mesh(this.geoGuante, mat);
    pulgar.scale.setScalar(0.4);
    pulgar.position.set(-0.22, -0.05, 0.1);
    const puno2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.3, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2438', roughness: 0.6 }));
    puno2.position.z = 0.35;
    g.add(puno, pulgar, puno2);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    this.escena.add(g);
    return g;
  }

  nuevoJugador() {
    return { racha: 0, golpes: 0, kos: 0, puno: 0, guante: null };
  }

  alEntrar(j) {
    j.guante = this.crearGuante(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.guante) this.escena.remove(j.guante);
    super.quitar(token);
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.ronda = 0;
    this.nuevoRobot();
    for (const j of this.jugadores.values()) Object.assign(j, { racha: 0, golpes: 0, kos: 0, puno: 0, puntos: 0 });
  }

  nuevoRobot() {
    this.ronda++;
    const vida = this.dif.vida * (1 + (this.ronda - 1) * 0.3);
    this.robot = { vida, max: vida, color: COLORES_ROBOT[(this.ronda - 1) % COLORES_ROBOT.length], escudo: 0, proximoEscudo: azar(6, 9), ko: 0, temblor: 0, luces: [0, 0, 0, 0], proxima: 1, golpeadores: new Set() };
    this.matRobot.color.set(this.robot.color);
  }

  mira(j) {
    return new THREE.Vector3(j.sx * S * 2.67, CY + j.sy * S * 1.5, ZP + 0.5);
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando || this.robot.ko > 0) return;
    const p = this.mira(j);
    j.puno = 0.2;
    j.golpes++;
    let mejor = -1;
    let dist = Infinity;
    ALMOHADAS.forEach((_, i) => {
      const a = almohada(i);
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d < dist) {
        dist = d;
        mejor = i;
      }
    });
    const r = this.robot;
    const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
    const a = almohada(mejor);
    if (r.escudo > 0) {
      j.racha = 0;
      this.sumar(j, -20, null, null, 'malo');
      this.texto3D(p.clone(), '-20', '#e84a3c', 0.8);
      this.texto3D(new THREE.Vector3(0, CY + 2, 1), '¡BLOQUEADO!', '#13a8b8', 0.9);
      this.chispas3d.emitir(p.clone().setZ(ZP + 0.3), '#21d0ff', 14, { vel: 3, vida: 0.4, tam: 0.06, grav: 0, brillo: 2.5 });
      this.sonido.tono(300, 0.15, { tipo: 'square', vol: 0.08, hasta: 200 });
      return;
    }
    if (dist > S * 0.9) return;
    const encendida = r.luces[mejor] > 0;
    r.temblor = 0.25;
    r.golpeadores.add(j.token);
    this.almohadas[mejor].empuje = 0.25;
    if (encendida) {
      r.luces[mejor] = 0;
      j.racha++;
      const pts = Math.round((50 + fuerza * 100) * Math.min(3, 1 + j.racha / 6));
      r.vida -= pts;
      this.sumar(j, pts, null, null, 'bueno', { fuerte: fuerza > 0.8 });
      this.texto3D(a.clone().add(new THREE.Vector3(0, 0.6, 0.3)), `+${pts}`, j.color, 0.8);
      this.chispas3d.emitir(a.clone().setZ(ZP + 0.3), j.color, 22, { vel: 4, vida: 0.5, tam: 0.07, grav: 3, brillo: 2.5 });
      this.chispas3d.emitir(a.clone().setZ(ZP + 0.3), '#ffd84a', 12, { vel: 5, vida: 0.3, tam: 0.05, grav: 0, brillo: 3 });
      this.temblor = 0.25 * fuerza;
      this.euforia = Math.min(1.5, this.euforia + 0.15);
      this.sonido.golpe();
      this.sonido.tono(160 + fuerza * 80, 0.12, { tipo: 'square', vol: 0.1, hasta: 80 });
    } else {
      r.vida -= 10;
      j.racha = 0;
      this.sumar(j, 5);
      this.texto3D(a.clone().add(new THREE.Vector3(0, 0.6, 0.3)), '+5', j.color, 0.6);
      this.sonido.ruido(0.08, { frec: 700, vol: 0.2 });
    }
    if (r.vida <= 0) {
      r.ko = 2.5;
      for (const t of r.golpeadores) {
        const g = this.jugadores.get(t);
        if (g) {
          g.kos++;
          this.sumar(g, 200, null, null, 'bueno', { fuerte: true });
        }
      }
      this.texto3D(new THREE.Vector3(0, CY + 1.6, 1.5), '¡K.O.!', '#f2a516', 2, Math.round(this.h * 0.12));
      for (const c of ['#f2a516', '#ffffff', r.color]) this.chispas3d.emitir(new THREE.Vector3(0, CY, 0.5), c, 30, { vel: 6, vida: 1, tam: 0.09, grav: 5, brillo: 2.5 });
      this.euforia = 2;
      this.temblor = 1;
      this.sonido.explosion();
      this.sonido.moneda(0);
    }
  }

  demo(k) {
    if (k === 20) this.robot.luces = [1, 0, 0, 1];
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 20);
    this.euforia = Math.max(0.4, this.euforia - dt * 0.4);
    for (const p of this.publicos) p.animar(this.reloj, this.euforia);
    for (const j of this.jugadores.values()) j.puno = Math.max(0, j.puno - dt);
    const r = this.robot;
    r.temblor = Math.max(0, r.temblor - dt);
    if (this.jugando) {
      if (r.ko > 0) {
        r.ko -= dt;
        if (r.ko <= 0) this.nuevoRobot();
      } else {
        r.luces = r.luces.map((l) => Math.max(0, l - dt));
        if (r.escudo > 0) {
          r.escudo -= dt;
        } else {
          r.proximoEscudo -= dt;
          if (r.proximoEscudo <= 0) {
            r.escudo = 1.6;
            r.proximoEscudo = azar(6, 10);
            r.luces = [0, 0, 0, 0];
            this.sonido.tono(500, 0.3, { tipo: 'sawtooth', vol: 0.06, hasta: 900 });
          }
          r.proxima -= dt;
          if (r.proxima <= 0) {
            const libres = [0, 1, 2, 3].filter((i) => r.luces[i] <= 0);
            const i = libres[(Math.random() * libres.length) | 0];
            if (i != null) r.luces[i] = 1.3;
            if (this.activos().length > 2 && Math.random() < 0.5 && libres.length > 1) r.luces[libres.find((k) => k !== i)] = 1.3;
            r.proxima = this.dif.cada * azar(0.7, 1.2);
          }
        }
      }
    }
    // animación del robot
    const caida = r.ko > 0 ? Math.min(1, (2.5 - r.ko) * 2) : 0;
    const g = this.robotG;
    g.rotation.x = -caida * 1.2;
    g.position.z = -caida * 0.8;
    g.position.x = r.temblor > 0 ? Math.sin(this.reloj * 60) * 0.06 : 0;
    g.rotation.z = Math.sin(this.reloj * 1.5) * 0.03;
    this.almohadas.forEach((a, i) => {
      const luz = r.luces[i] > 0 && r.ko <= 0;
      const pulso = luz ? 0.8 + Math.sin(this.reloj * 14) * 0.3 : 0;
      a.cara.material.emissiveIntensity = luz ? 0.5 + pulso * 0.4 : 0;
      a.cara.material.color.set(luz ? '#ffe066' : '#9aa3ad');
      a.luz.material.opacity = luz ? 0.3 * Math.min(1, r.luces[i] * 2) : 0;
      a.empuje = Math.max(0, a.empuje - dt);
      a.pad.position.z = ZP - a.empuje * 0.8;
    });
    const esc = r.escudo > 0 ? Math.min(1, r.escudo * 4) : 0;
    this.escudo.material.opacity = esc * (0.25 + Math.sin(this.reloj * 20) * 0.08);
    this.escudo.visible = esc > 0;
    const ojo = r.ko > 0 ? '#ff4f6b' : r.escudo > 0 ? '#21d0ff' : '#21f0ff';
    for (const o of this.ojos) o.material.color.set(ojo).multiplyScalar(2.5);
    this.corazon.scale.setScalar(1 + Math.sin(this.reloj * 8) * 0.1);
    // guantes
    for (const j of this.jugadores.values()) {
      if (!j.guante) continue;
      j.guante.visible = j.activo;
      const p = this.mira(j);
      const k = j.puno > 0 ? 1 - j.puno / 0.2 : 1;
      const avance = Math.sin(k * Math.PI) * 0.6;
      j.guante.position.set(p.x, p.y, p.z + 0.6 - avance);
      j.guante.rotation.set(0, 0, j.sx * -0.3);
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    const r = this.robot;
    for (const j of this.activos()) {
      if (!j.guante) continue;
      const p = this.aPantalla(j.guante.position.clone().add(new THREE.Vector3(0, -0.5, 0)));
      rotulo(c, j.nombre, p.x, p.y, { tam: Math.max(11, Math.round(h * 0.022)), color: j.color });
    }
    if (r.escudo > 0) rotulo(c, '¡ESCUDO! NO PEGUES', w / 2, h * 0.2, { tam: Math.round(h * 0.045), color: '#13a8b8' });
    this.marcador(c, [`🥊 ROBOT ${this.ronda}`]);
    const ancho = Math.min(w * 0.4, 360);
    barra(c, w / 2 - ancho / 2, h * 0.1, ancho, Math.max(12, h * 0.025), Math.max(0, r.vida) / r.max, r.color);
  }

  detalle(j) {
    return `${j.golpes} golpes · ${j.kos} nocauts`;
  }

  destruir() {
    this.geoGuante.dispose();
    super.destruir();
  }
}

export default {
  id: 'boxeo',
  nombre: 'Robo Box',
  color: '#c94a4a',
  resumen: 'Golpea las almohadillas que se encienden.',
  como: 'Apunta tu guante a la almohadilla amarilla y lanza el puño con el celular (o toca ¡PUÑO!). Cuando sale el escudo azul, no pegues.',
  control: { tipo: 'golpe', apuntar: true, clave: 'boxeo', boton: '🥊 ¡PUÑO!', umbral: 12 },
  crear: (canvas, audio) => new JuegoBoxeo(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 128, melodia: [52, null, 52, 55, null, 52, 57, null, 52, null, 52, 55, null, 59, 57, null], bajo: [28, null, 28, null, 31, null, 33, null], timbre: 'sawtooth', vol: 0.02, bombo: true }),
};
