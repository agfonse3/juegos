import { Juego3D, THREE, limitar, azar, caja, texturaCanvas, entorno, halo, Publico } from '../../comun/tres.js?v=4';
import { pastilla } from '../../comun/dibujo.js?v=4';

const VENTANA = 0.16;
const DIF = { facil: { viaje: 1.5, pausa: 2.6 }, normal: { viaje: 1.15, pausa: 2.2 }, dificil: { viaje: 0.9, pausa: 1.9 } };
const MONTICULO = -15;
const BARDA = 60; // distancia de la barda (≈105 m)
const ESCALA = BARDA / 105;
const MANO = new THREE.Vector3(0.3, 2.1, MONTICULO + 0.6);
const Z_BATEADOR = 0.3;
const EJE_Y = new THREE.Vector3(0, 1, 0);
const DIR_BATE = new THREE.Vector3();
// punto donde el bate encuentra la pelota, frente a cada bateador
const contacto = (px) => new THREE.Vector3(px + 0.95, 1.05, Z_BATEADOR - 0.05);

function texturaCampo() {
  return texturaCanvas(1024, 1024, (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#3f9a46' : '#47a84e';
      c.fillRect(0, (i * h) / 16, w, h / 16);
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
      c.fillRect(Math.random() * w, Math.random() * h, 2, 3);
    }
  });
}

class JuegoBeisbol extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50, brillo: { fuerza: 0.45, radio: 0.5, umbral: 0.85 } });
    this.dif = DIF.normal;
    this.lanzamiento = null;
    this.proximo = 1.5;
    this.vuelos = [];
    this.lanzador = 0;
    this.euforia = 0.3;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1640');
      g.addColorStop(0.55, '#2c4f8a');
      g.addColorStop(1, '#8fb0e0');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.environment = entorno();
    e.environmentIntensity = 0.35;
    e.fog = new THREE.Fog('#2c4f8a', 90, 200);
    this.camara.position.set(0, 4.6, 9.5);
    this.camara.lookAt(0, 2.2, -22);
    e.add(new THREE.HemisphereLight('#dfe8ff', '#2a4a2a', 1.1));
    const luz = new THREE.DirectionalLight('#ffffff', 2.2);
    luz.position.set(10, 30, 10);
    luz.castShadow = true;
    luz.shadow.mapSize.set(2048, 2048);
    Object.assign(luz.shadow.camera, { left: -20, right: 20, top: 10, bottom: -30, near: 1, far: 80 });
    e.add(luz);
    // campo
    const tex = texturaCampo();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.position.y = -0.02;
    pasto.receiveShadow = true;
    e.add(pasto);
    const tierra = new THREE.MeshStandardMaterial({ color: '#b9814c', roughness: 1 });
    // diamante de tierra
    const diamante = new THREE.Mesh(new THREE.PlaneGeometry(24.5, 24.5), tierra);
    diamante.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    diamante.position.set(0, 0.005, -16);
    diamante.receiveShadow = true;
    e.add(diamante);
    const pastoInterior = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: '#4aae52', roughness: 1 }));
    pastoInterior.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    pastoInterior.position.set(0, 0.01, -16);
    pastoInterior.receiveShadow = true;
    e.add(pastoInterior);
    const monticulo = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 0.25, 32), tierra);
    monticulo.position.set(0, 0.12, MONTICULO);
    monticulo.receiveShadow = true;
    e.add(monticulo);
    const home = new THREE.Mesh(new THREE.CircleGeometry(3.5, 32), tierra);
    home.rotation.x = -Math.PI / 2;
    home.position.set(0, 0.012, 0);
    e.add(home);
    const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const plato = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 5), blanco);
    plato.position.set(0, 0.02, 0);
    e.add(plato);
    for (const [x, z] of [[15, -15], [0, -30], [-15, -15]]) e.add(caja(0.5, 0.08, 0.5, blanco, { x, y: 0.04, z }));
    // líneas de foul
    for (const l of [-1, 1]) {
      const linea = new THREE.Mesh(new THREE.PlaneGeometry(0.12, BARDA * 1.42), blanco);
      linea.rotation.set(-Math.PI / 2, 0, l * Math.PI / 4);
      linea.position.set(l * BARDA * 0.5, 0.015, -BARDA * 0.5);
      e.add(linea);
    }
    // barda curva, público y torres de luz
    const barda = new THREE.Mesh(new THREE.CylinderGeometry(BARDA, BARDA, 3, 64, 1, true, Math.PI * 0.75, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#1f5a3a', side: THREE.DoubleSide, roughness: 0.8 }));
    barda.position.y = 1.5;
    e.add(barda);
    const franja = new THREE.Mesh(new THREE.CylinderGeometry(BARDA - 0.05, BARDA - 0.05, 0.25, 64, 1, true, Math.PI * 0.75, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#f2c22e', side: THREE.DoubleSide, emissive: '#6a5000' }));
    franja.position.y = 3;
    e.add(franja);
    this.publicos = [];
    for (let k = -2; k <= 2; k++) {
      const a = k * 0.32;
      const d = BARDA + 2;
      const p = new Publico(e, { x: Math.sin(a) * d, z: -Math.cos(a) * d, y: 0, ancho: 20, filas: 9, giro: -a, paso: 0.8 });
      this.publicos.push(p);
    }
    for (const [x, z] of [[-40, -48], [40, -48], [-30, 8], [30, 8]]) {
      e.add(caja(0.6, 26, 0.6, new THREE.MeshStandardMaterial({ color: '#6a6f78', metalness: 0.6 }), { x, y: 13, z }));
      const panel = caja(5, 2.5, 0.4, new THREE.MeshBasicMaterial({ color: '#fffbe8' }), { x, y: 26.5, z, sombra: false });
      panel.lookAt(0, 0, -15);
      e.add(panel);
      const h = halo('#fff4d0', 14, 0.55);
      h.position.set(x, 26.5, z);
      e.add(h);
    }
    // lanzador
    this.pitcher = this.crearPersona('#c9d1dc', '#2f3a4a', false);
    this.pitcher.g.position.set(0, 0.25, MONTICULO);
    this.pitcher.g.rotation.y = 0;
    // pelota
    this.bola = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshStandardMaterial({ color: '#fbfaf5', roughness: 0.5 }));
    this.bola.castShadow = true;
    e.add(this.bola);
    this.geoBola = this.bola.geometry;
    this.matBola = this.bola.material;
    this.bola.visible = false;
    this.bolas = [this.bola];
  }

  crearPersona(color, pantalon, bateador) {
    const g = new THREE.Group();
    const ropa = new THREE.MeshStandardMaterial({ color: bateador ? '#f4f4f4' : color, roughness: 0.6 });
    const piel = new THREE.MeshStandardMaterial({ color: '#e8b98f', roughness: 0.7 });
    const pant = new THREE.MeshStandardMaterial({ color: pantalon, roughness: 0.7 });
    for (const l of [-1, 1]) g.add(caja(0.2, 0.9, 0.22, pant, { x: l * 0.14, y: 0.45 }));
    g.add(caja(0.56, 0.7, 0.32, ropa, { y: 1.25 }));
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), piel);
    cabeza.position.y = 1.85;
    cabeza.castShadow = true;
    g.add(cabeza);
    const casco = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1 }));
    casco.position.y = 1.88;
    g.add(casco);
    const visera = caja(0.28, 0.03, 0.2, casco.material, { y: 1.9, z: bateador ? -0.22 : 0.22, sombra: false });
    g.add(visera);
    const brazos = new THREE.Group();
    brazos.position.set(0, 1.5, 0);
    for (const l of [-1, 1]) brazos.add(caja(0.12, 0.5, 0.12, ropa, { x: l * 0.33, y: -0.2 }));
    g.add(brazos);
    let bate = null;
    if (bateador) {
      bate = new THREE.Group();
      bate.position.set(0.12, 1.3, -0.22);
      const madera = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.95, 10), new THREE.MeshStandardMaterial({ color: '#c99a5a', roughness: 0.4 }));
      madera.position.y = 0.45;
      madera.castShadow = true;
      bate.add(madera);
      g.add(bate);
    }
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    this.escena.add(g);
    return { g, brazos, bate };
  }

  nuevoJugador() {
    return { jonrones: 0, hits: 0, swing: 0, m: null, px: 0 };
  }

  alEntrar(j) {
    j.m = this.crearPersona(j.color, '#e9e3d6', true);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.m) this.escena.remove(j.m.g);
    super.quitar(token);
  }

  preparar(opc) {
    this.dif = DIF[opc.dif] || DIF.normal;
    this.lanzamiento = null;
    this.proximo = 1.5;
    for (const v of this.vuelos) this.escena.remove(v.m);
    this.vuelos = [];
    this.lanzador = 0;
    for (const j of this.jugadores.values()) Object.assign(j, { jonrones: 0, hits: 0, swing: 0, puntos: 0 });
    this.turno = 0;
    this.avisado = null;
  }

  // Bateador al que le toca: se van turnando, un lanzamiento cada uno.
  bateador() {
    const lista = this.activos();
    return lista.length ? lista[(this.turno || 0) % lista.length] : null;
  }

  // El que batea está junto al plato; los demás esperan en fila a un lado.
  lugar(j) {
    const b = this.bateador();
    if (j === b) return { x: -0.9, z: Z_BATEADOR, espera: false };
    const fila = this.activos().filter((x) => x !== b);
    const k = Math.max(0, fila.indexOf(j));
    return { x: -3.6 - k * 1.1, z: 1.6 + k * 0.35, espera: true };
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    const l = this.lanzamiento;
    // solo batea a quien le toca; los demás esperan su turno
    if (this.bateador() !== j) return;
    j.swing = 0.35;
    if (!l || l.bateo.has(j.token)) return;
    l.bateo.add(j.token);
    const t = l.t - 0.08;
    const error = Math.abs(t - l.viaje);
    const arriba = new THREE.Vector3(j.px, 2.8, 0);
    if (error > VENTANA) {
      this.avisar(j, 'malo');
      this.texto3D(arriba, '¡STRIKE!', '#e84a3c', 0.9);
      return;
    }
    l.golpeado = true;
    const calidad = 1 - error / VENTANA;
    const fuerza = limitar(Number(m.fuerza) || 0.6, 0.2, 1);
    const metros = Math.round(30 + calidad * fuerza * 110 + azar(-5, 5));
    const jonron = metros >= 105;
    j.hits++;
    if (jonron) j.jonrones++;
    const pts = metros + (jonron ? 150 : 0);
    const temprano = t < l.viaje;
    const dir = (temprano ? -1 : 1) * azar(0.1, 0.6) * (1 - calidad * 0.5);
    const m3 = new THREE.Mesh(this.geoBola, this.matBola);
    m3.castShadow = true;
    this.escena.add(m3);
    const estela = [];
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(this.geoBola, new THREE.MeshBasicMaterial({ color: j.color, transparent: true, opacity: 0.5 - i * 0.045, depthWrite: false }));
      s.scale.setScalar(0.9 - i * 0.06);
      this.escena.add(s);
      estela.push(s);
    }
    this.vuelos.push({ x0: j.px, dir, metros, t: 0, color: j.color, jonron, m: m3, estela, rastro: [], dur: 1.4 + metros / 120 });
    this.sumar(j, pts, null, null, 'bueno', { fuerte: jonron });
    this.texto3D(arriba, jonron ? '¡JONRÓN!' : `${metros} m`, jonron ? '#f2a516' : '#fffaf0', 1.3, Math.round(this.h * (jonron ? 0.06 : 0.04)));
    this.chispas3d.emitir(contacto(j.px), '#ffffff', 14, { vel: 3, vida: 0.3, tam: 0.05, grav: 2, brillo: 2 });
    this.sonido.tono(1400, 0.06, { tipo: 'square', vol: 0.12 });
    this.sonido.ruido(0.08, { tipo: 'highpass', frec: 2000, vol: 0.3 });
    if (jonron) {
      this.sonido.moneda(4);
      this.euforia = 1.8;
    }
  }

  bolaLanzada(i) {
    while (this.bolas.length <= i) {
      const b = new THREE.Mesh(this.geoBola, this.matBola);
      b.castShadow = true;
      this.escena.add(b);
      this.bolas.push(b);
    }
    return this.bolas[i];
  }

  demo(k) {
    if (k === 40) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.9 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.euforia = Math.max(0.3, this.euforia - dt * 0.4);
    for (const p of this.publicos) p.animar(this.reloj, this.euforia);
    for (const j of this.jugadores.values()) {
      j.swing = Math.max(0, j.swing - dt);
      if (!j.m) continue;
      j.m.g.visible = j.activo;
      const lu = this.lugar(j);
      j.px += (lu.x - j.px) * Math.min(1, dt * 4);
      j.pz = (j.pz ?? lu.z) + (lu.z - (j.pz ?? lu.z)) * Math.min(1, dt * 4);
      j.m.g.position.set(j.px, 0, j.pz);
      // al bate: mira hacia el plato (+x), con el hombro izquierdo hacia el lanzador; en espera: mira al campo
      j.m.g.rotation.y = lu.espera ? -0.5 : -Math.PI / 2;
      const s = j.swing > 0 ? 1 - j.swing / 0.35 : 0;
      // en el marco del bateador: +x = hacia el receptor, -z = hacia el plato, -x = hacia el lanzador
      const phi = 0.35 + s * 3.5;
      const elev = s === 0 ? 1.15 : s < 0.4 ? 1.15 - (s / 0.4) * 1.0 : 0.15 + ((s - 0.4) / 0.6) * 0.9;
      DIR_BATE.set(Math.cos(phi) * Math.cos(elev), Math.sin(elev), -Math.sin(phi) * Math.cos(elev));
      j.m.bate.quaternion.setFromUnitVectors(EJE_Y, DIR_BATE);
      j.m.brazos.rotation.set(1.1 - elev * 0.5, Math.PI / 2 - phi, 0, 'YXZ');
    }
    const enTurno = this.bateador();
    if (this.jugando && enTurno && this.avisado !== enTurno.token) {
      this.avisado = enTurno.token;
      this.avisar(enTurno, 'aviso', { texto: '⚾ ¡Te toca batear!' });
      if (this.activos().length > 1) this.texto3D(new THREE.Vector3(-0.9, 3.4, 0), `¡Turno de ${enTurno.nombre}!`, enTurno.color, 1.2);
    }
    if (this.jugando) {
      if (!this.lanzamiento) {
        this.proximo -= dt;
        this.lanzador = Math.min(1, this.lanzador + dt * 2);
        if (this.proximo <= 0) {
          const b = this.bateador();
          this.lanzamiento = { t: 0, viaje: this.dif.viaje * azar(0.85, 1.2), curva: azar(-0.3, 0.3), bateo: new Set(), quienes: b ? [b.token] : [], golpeado: false };
          this.lanzador = 0;
          this.sonido.ruido(0.25, { tipo: 'bandpass', frec: 500, hasta: 1500, vol: 0.15 });
        }
      } else {
        const l = this.lanzamiento;
        l.t += dt;
        if (!l.avisoStrike && l.t > l.viaje + 0.25) {
          l.avisoStrike = true;
          for (const token of l.quienes) {
            const j = this.jugadores.get(token);
            if (j && !l.bateo.has(token)) {
              this.texto3D(new THREE.Vector3(j.px, 2.8, 0), '¡STRIKE!', '#e84a3c', 0.9);
              this.avisar(j, 'malo');
            }
          }
        }
        // la pelota sigue derecho hasta pasar el plato; luego le toca al siguiente
        if (l.t > l.viaje * 1.9 + 0.2) {
          this.lanzamiento = null;
          this.proximo = this.dif.pausa * azar(0.8, 1.2);
          this.turno = (this.turno || 0) + 1;
        }
      }
    }
    // lanzador: se prepara y lanza
    const l = this.lanzamiento;
    const brazo = l ? Math.min(1, l.t * 5) : 0;
    this.pitcher.brazos.rotation.x = l ? -2.6 + brazo * 3.4 : -0.3 - Math.sin(this.reloj * 2) * 0.1;
    this.pitcher.g.position.y = 0.25;
    // pelota lanzada
    let usadas = 0;
    if (l) {
      const k = limitar(l.t / l.viaje, 0, 2);
      for (const token of l.quienes) {
        const j = this.jugadores.get(token);
        if (!j || !j.activo || l.golpeado) continue;
        // cada pelota viaja de la mano del lanzador al punto de contacto de su bateador y sigue al receptor
        const fin = contacto(j.px);
        const p = MANO.clone().lerp(fin, k);
        // pasado el plato sigue en línea recta (lerp con k > 1 continúa la recta) y cae un poco
        if (k > 1) p.y -= (k - 1) * (k - 1) * 0.8;
        p.x += l.curva * k * (1 - k) * 1.2;
        p.y += Math.sin(Math.min(1, k) * Math.PI) * 0.35;
        const b = this.bolaLanzada(usadas++);
        b.position.copy(p);
        b.visible = k > 0.05 && p.z < 8.5 && p.y > 0.05;
        b.rotation.x += dt * 40;
      }
    }
    for (let i = usadas; i < this.bolas.length; i++) this.bolas[i].visible = false;
    // bolas bateadas
    for (const v of this.vuelos) {
      v.t += dt;
      const k = Math.min(1, v.t / v.dur);
      const d = v.metros * ESCALA * k;
      const ang = v.dir * 0.75;
      const alto = (v.metros / 140) * 13;
      const p = new THREE.Vector3(v.x0 + 0.95 + Math.sin(ang) * d, 1.05 + Math.sin(k * Math.PI) * alto * (k < 1 ? 1 : 0), Z_BATEADOR - Math.cos(ang) * d);
      if (k >= 1) p.y = Math.max(0.11, 0.11);
      v.m.position.copy(p);
      v.rastro.unshift(p.clone());
      v.rastro.length = Math.min(v.rastro.length, 11);
      v.estela.forEach((s, i) => {
        const q = v.rastro[i + 1];
        s.visible = !!q && k < 1;
        if (q) s.position.copy(q);
      });
      if (k >= 1 && !v.cayo) {
        v.cayo = true;
        if (v.jonron) {
          for (const c of ['#f2a516', '#ffffff', v.color]) this.chispas3d.emitir(p.clone().setY(6), c, 30, { vel: 9, vida: 1.4, tam: 0.35, grav: 6, arriba: 2, brillo: 2.5 });
        } else this.chispas3d.emitir(p, '#c9a070', 14, { vel: 2, vida: 0.6, tam: 0.12, grav: 6, brillo: 1 });
      }
    }
    const quedan = [];
    for (const v of this.vuelos) {
      if (v.t > v.dur + 0.8) {
        this.escena.remove(v.m);
        for (const s of v.estela) {
          this.escena.remove(s);
          s.material.dispose();
        }
      } else quedan.push(v);
    }
    this.vuelos = quedan;
  }

  dibujar2D(c) {
    const { h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    const b = this.bateador();
    for (const j of this.activos()) {
      if (!j.m) continue;
      const p = this.aPantalla(new THREE.Vector3(j.px, 0, (j.pz ?? Z_BATEADOR) + 0.3));
      const turno = j === b;
      pastilla(c, p.x, Math.min(h - fs * 1.6, p.y + fs), turno ? `▶ ${j.nombre}` : j.nombre, { tam: turno ? Math.round(fs * 1.2) : fs, alinear: 'center', fondo: j.color, color: '#fffaf0' });
    }
    this.marcador(c, b ? ['⚾ JONRÓN', `AL BATE: ${b.nombre}`] : ['⚾ JONRÓN']);
  }

  detalle(j) {
    return `${j.hits} hits · ${j.jonrones} jonrones`;
  }
}

export default {
  id: 'beisbol',
  nombre: 'Jonrón',
  color: '#2f6fd6',
  resumen: 'Batea en el momento justo para sacarla del estadio.',
  como: 'Sostén el celular como un bate y haz el swing justo cuando llegue la bola (o toca ¡BATEA!). Golpe a tiempo y fuerte = jonrón.',
  control: { tipo: 'golpe', titulo: '⚾ ¡HAZ EL SWING!', ayuda: 'Mueve el celular como un bate cuando llegue la bola', boton: '⚾ ¡BATEA!' },
  crear: (canvas, audio) => new JuegoBeisbol(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 126, melodia: [67, 72, 76, 79, null, 76, 79, null, 67, 72, 76, 79, 81, null, null, null], bajo: [48, null, 55, null, 53, null, 55, null], timbre: 'square', vol: 0.03 }),
};
