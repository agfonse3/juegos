import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo, Publico } from '../../comun/tres.js?v=3';
import { rotulo } from '../../comun/dibujo.js?v=3';

const BPM = 104;
const BEAT = 60 / BPM;
const VIAJE = 1.8;
const VENTANA = 0.22;
const RETRASO = 0.12;
const TAMBORES = [
  { color: '#e84a3c', nombre: 'IZQUIERDA' },
  { color: '#f2a516', nombre: 'CENTRO' },
  { color: '#2f6fd6', nombre: 'DERECHA' },
];
const DENSIDAD = { facil: 0.45, normal: 0.65, dificil: 0.85 };
const SEP = 3.3;
const LARGO = 24; // largo del carril por donde llegan las notas
const ALTO_T = 1.3; // altura de la cara del tambor

const xTambor = (i) => (i - 1) * SEP;

function texturaParche() {
  return texturaCanvas(256, 256, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#fbf1dc');
    g.addColorStop(0.85, '#e8d4ae');
    g.addColorStop(1, '#a88a5a');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
    c.strokeStyle = 'rgba(120,80,40,0.35)';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(w / 2, w / 2, w * 0.2, 0, Math.PI * 2);
    c.stroke();
  });
}

class JuegoTambores extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50, brillo: { fuerza: 0.55, radio: 0.45, umbral: 0.8 } });
    this.notas = [];
    this.t = 0;
    this.flash = [0, 0, 0];
    this.euforia = 0.3;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#140a14');
    e.environment = entorno();
    e.environmentIntensity = 0.35;
    e.fog = new THREE.Fog('#140a14', 22, 45);
    this.camara.position.set(0, 5.2, 7.8);
    this.camara.lookAt(0, 0.6, -7);
    e.add(new THREE.HemisphereLight('#ffd8c0', '#201018', 0.7));
    const foco = new THREE.SpotLight('#fff0dc', 38, 30, 0.6, 0.5, 1.3);
    foco.position.set(0, 10, 5);
    foco.target.position.set(0, 0, -1);
    foco.castShadow = true;
    foco.shadow.mapSize.set(2048, 2048);
    e.add(foco, foco.target);
    // escenario de madera
    const escenario = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 40), new THREE.MeshStandardMaterial({ color: '#4a2a1a', roughness: 0.6 }));
    escenario.position.set(0, -0.25, -14);
    escenario.receiveShadow = true;
    e.add(escenario);
    // carriles de neón
    this.carriles = TAMBORES.map((t, i) => {
      const g = new THREE.Group();
      const piso = new THREE.Mesh(new THREE.PlaneGeometry(2.2, LARGO), new THREE.MeshStandardMaterial({ color: '#1d1220', roughness: 0.5, transparent: true, opacity: 0.9 }));
      piso.rotation.x = -Math.PI / 2;
      piso.position.set(xTambor(i), 0.02, -LARGO / 2 - 1);
      g.add(piso);
      for (const l of [-1, 1]) {
        const borde = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, LARGO), neon(t.color, 1.4));
        borde.position.set(xTambor(i) + l * 1.1, 0.05, -LARGO / 2 - 1);
        g.add(borde);
      }
      e.add(g);
      return g;
    });
    // tambores
    this.tambores = TAMBORES.map((t, i) => {
      const g = new THREE.Group();
      g.position.set(xTambor(i), 0, 0);
      const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, ALTO_T, 32, 1, true), new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }));
      cuerpo.position.y = ALTO_T / 2;
      cuerpo.castShadow = true;
      const parche = new THREE.Mesh(new THREE.CircleGeometry(1.05, 40), new THREE.MeshStandardMaterial({ map: texturaParche(), roughness: 0.8, emissive: t.color, emissiveIntensity: 0 }));
      parche.rotation.x = -Math.PI / 2;
      parche.position.y = ALTO_T;
      const aroMat = new THREE.MeshStandardMaterial({ color: '#d8b060', metalness: 0.9, roughness: 0.25 });
      for (const y of [ALTO_T, 0.05]) {
        const aro = new THREE.Mesh(new THREE.TorusGeometry(y > 0.1 ? 1.06 : 0.96, 0.06, 8, 40), aroMat);
        aro.rotation.x = Math.PI / 2;
        aro.position.y = y;
        g.add(aro);
      }
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const tachuela = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), aroMat);
        tachuela.position.set(Math.cos(a) * 1.04, ALTO_T - 0.12, Math.sin(a) * 1.04);
        g.add(tachuela);
      }
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 8, 48), neon(t.color, 2));
      anillo.rotation.x = Math.PI / 2;
      anillo.position.y = ALTO_T + 0.02;
      const luz = halo(t.color, 4, 0);
      luz.position.y = ALTO_T + 0.4;
      g.add(cuerpo, parche, anillo, luz);
      e.add(g);
      return { g, parche, anillo, luz };
    });
    // público y faroles
    this.publico = new Publico(e, { z: -30, ancho: 30, filas: 8, y: 0 });
    for (let i = 0; i < 10; i++) {
      const color = ['#ff6a3a', '#ffcf4a'][i % 2];
      const farol = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), new THREE.MeshBasicMaterial({ color }));
      farol.scale.y = 1.3;
      const x = (i % 2 ? 1 : -1) * 6.5;
      const z = -Math.floor(i / 2) * 6 + 1;
      farol.position.set(x, 4, z);
      e.add(farol);
      const h = halo(color, 2, 0.3);
      h.position.copy(farol.position);
      e.add(h);
    }
    this.geoNota = new THREE.CylinderGeometry(0.75, 0.75, 0.2, 28);
    this.matNota = TAMBORES.map((t) => neon(t.color, 1.6));
    this.matNotaBorde = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.geoPalo = new THREE.CylinderGeometry(0.05, 0.07, 1.3, 8);
  }

  crearPalo(color) {
    const g = new THREE.Group();
    const palo = new THREE.Mesh(this.geoPalo, new THREE.MeshStandardMaterial({ color: '#d9b37a', roughness: 0.5 }));
    palo.position.y = 0.65;
    const punta = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.3 }));
    g.add(palo, punta);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    this.escena.add(g);
    return g;
  }

  nuevoJugador() {
    return { aciertos: 0, perfectos: 0, racha: 0, mejor: 0, golpe: -1, golpeT: 0, palo: null, px: 0 };
  }

  alEntrar(j) {
    j.palo = this.crearPalo(j.color);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.palo) this.escena.remove(j.palo);
    super.quitar(token);
  }

  preparar(opc) {
    this.densidad = DENSIDAD[opc.dif] || DENSIDAD.normal;
    this.t = 0;
    for (const n of this.notas) if (n.m) this.escena.remove(n.m);
    this.notas = [];
    let ultima = 1;
    for (let b = 4; b < 400; b++) {
      const t = b * BEAT;
      if (Math.random() < this.densidad || b % 4 === 0) {
        let tambor = (Math.random() * 3) | 0;
        if (tambor === ultima && Math.random() < 0.5) tambor = (tambor + 1) % 3;
        ultima = tambor;
        this.notas.push({ t, tambor, golpes: new Set() });
      }
      if (this.densidad > 0.6 && Math.random() < this.densidad - 0.55) this.notas.push({ t: t + BEAT / 2, tambor: (Math.random() * 3) | 0, golpes: new Set() });
    }
    this.notas.sort((a, b) => a.t - b.t);
    this.flash = [0, 0, 0];
    for (const j of this.jugadores.values()) Object.assign(j, { aciertos: 0, perfectos: 0, racha: 0, mejor: 0, golpe: -1, golpeT: 0, puntos: 0 });
  }

  carril(x) {
    return x < -0.33 ? 0 : x > 0.33 ? 2 : 1;
  }

  alMensaje(j, m) {
    if (m.t !== 'golpe' || !this.jugando) return;
    // el celular manda qué tambor eligió justo antes del golpe
    const tambor = [0, 1, 2].includes(m.tambor) ? m.tambor : this.carril(Number.isFinite(m.x) ? m.x : j.sx);
    j.golpe = tambor;
    j.golpeT = 0.25;
    this.flash[tambor] = 0.2;
    this.sonido.tono([110, 150, 200][tambor], 0.2, { vol: 0.25, hasta: [60, 80, 110][tambor] });
    const ahora = this.t - RETRASO;
    let mejor = null;
    for (const n of this.notas) {
      if (n.tambor !== tambor || n.golpes.has(j.token)) continue;
      const e = Math.abs(n.t - ahora);
      if (e < VENTANA && (!mejor || e < Math.abs(mejor.t - ahora))) mejor = n;
      if (n.t > ahora + VENTANA) break;
    }
    if (!mejor) {
      j.racha = 0;
      return;
    }
    mejor.golpes.add(j.token);
    mejor.acertada = 0.3;
    const perfecto = Math.abs(mejor.t - ahora) < 0.07;
    j.racha++;
    j.mejor = Math.max(j.mejor, j.racha);
    j.aciertos++;
    if (perfecto) j.perfectos++;
    const pts = (perfecto ? 150 : 100) * Math.min(4, 1 + Math.floor(j.racha / 10));
    this.sumar(j, pts);
    const sobre = new THREE.Vector3(xTambor(tambor) + azar(-0.6, 0.6), ALTO_T + 1.4, 0.3);
    this.texto3D(sobre, perfecto ? `¡PERFECTO! +${pts}` : `+${pts}`, perfecto ? '#fffaf0' : j.color, 0.7);
    this.chispas3d.emitir(new THREE.Vector3(xTambor(tambor), ALTO_T + 0.1, 0), perfecto ? '#ffffff' : TAMBORES[tambor].color, perfecto ? 26 : 14, { vel: 3.5, vida: 0.5, tam: 0.07, grav: 6, arriba: 1.5, brillo: 2.2 });
    if (j.racha % 10 === 0) this.euforia = 1.5;
  }

  demo(k) {
    if (k % 12 === 0) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'golpe', fuerza: 0.7 });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 18);
    if (this.jugando) this.t += dt;
    this.flash = this.flash.map((f) => Math.max(0, f - dt));
    this.euforia = Math.max(0.3, this.euforia - dt * 0.4);
    const fase = ((((this.jugando ? this.t : this.reloj) / BEAT) % 1) + 1) % 1;
    const pulso = Math.exp(-fase * 6);
    this.publico.animar(this.reloj, Math.max(this.euforia, pulso * 0.6));
    for (const j of this.jugadores.values()) j.golpeT = Math.max(0, j.golpeT - dt);
    while (this.notas.length && this.notas[0].t < this.t - 1) {
      const n = this.notas.shift();
      if (n.m) this.escena.remove(n.m);
    }
    // notas que se acercan por los carriles
    for (const n of this.notas) {
      const k = 1 - (n.t - this.t) / VIAJE;
      if (k < -0.05) break;
      if (!n.m) {
        n.m = new THREE.Group();
        const disco = new THREE.Mesh(this.geoNota, this.matNota[n.tambor]);
        const borde = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 28), this.matNotaBorde);
        borde.rotation.x = Math.PI / 2;
        borde.position.y = 0.1;
        n.m.add(disco, borde);
        this.escena.add(n.m);
      }
      const z = -(1 - k) * LARGO;
      n.m.position.set(xTambor(n.tambor), k < 1 ? 0.15 + Math.max(0, k - 0.85) * 7 : ALTO_T + 0.1, Math.min(0, z));
      const s = n.acertada ? 1 + (0.3 - n.acertada) * 4 : 1;
      if (n.acertada) n.acertada = Math.max(0.001, n.acertada - dt);
      n.m.scale.setScalar(s);
      n.m.visible = k <= 1.15 && !(n.acertada && n.acertada <= 0.002);
      n.m.children[0].material = this.matNota[n.tambor];
    }
    // tambores
    this.tambores.forEach((t, i) => {
      const f = this.flash[i] / 0.2;
      t.parche.material.emissiveIntensity = f * 0.8;
      t.luz.material.opacity = f * 0.6;
      t.g.scale.set(1 + f * 0.04, 1 - f * 0.05, 1 + f * 0.04);
      t.anillo.material.color.set(TAMBORES[i].color).multiplyScalar(1.4 + pulso * 1.2);
    });
    // palos de los jugadores, sobre el tambor al que apuntan
    const lista = this.activos();
    lista.forEach((j, idx) => {
      if (!j.palo) return;
      const donde = (o) => (o.golpeT > 0 && o.golpe >= 0 ? o.golpe : this.carril(o.sx));
      const tambor = donde(j);
      const enMismo = lista.filter((o) => donde(o) === tambor);
      const pos = enMismo.indexOf(j);
      const x = xTambor(tambor) + (pos - (enMismo.length - 1) / 2) * 0.45;
      j.px += (x - j.px) * Math.min(1, dt * 12);
      const baja = j.golpeT > 0 ? Math.sin((j.golpeT / 0.25) * Math.PI) : 0;
      j.palo.position.set(j.px, ALTO_T + 0.2 + (1 - baja) * 0.9, 0.7);
      j.palo.rotation.set(-0.6 - baja * 0.5, 0, (pos - (enMismo.length - 1) / 2) * 0.2);
    });
    for (const j of this.jugadores.values()) if (j.palo) j.palo.visible = j.activo;
  }

  dibujar2D(c) {
    const { h } = this;
    const fs = Math.max(11, Math.round(h * 0.022));
    TAMBORES.forEach((t, i) => {
      const p = this.aPantalla(new THREE.Vector3(xTambor(i), 0, 1.2));
      rotulo(c, t.nombre, p.x, Math.min(h - fs, p.y + fs), { tam: fs, color: t.color });
    });
    const lista = this.activos();
    for (const j of lista) {
      if (!j.palo) continue;
      const p = this.aPantalla(j.palo.position.clone().add(new THREE.Vector3(0, 1.5, 0)));
      rotulo(c, j.racha > 4 ? `${j.nombre} · ${j.racha}` : j.nombre, p.x, p.y, { tam: Math.round(fs * 0.85), color: j.color });
    }
    const lider = lista.reduce((m, j) => (j.racha > (m ? m.racha : 0) ? j : m), null);
    this.marcador(c, ['🥁 TAMBORES', lider && lider.racha > 4 ? `RACHA ${lider.racha}` : null]);
  }

  detalle(j) {
    return `${j.aciertos} golpes · ${j.perfectos} perfectos · racha ${j.mejor}`;
  }

  destruir() {
    for (const g of [this.geoNota, this.geoPalo]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'tambores',
  nombre: 'Tambores',
  color: '#b8383a',
  resumen: 'Toca el tambor correcto al ritmo de la música.',
  como: 'Gira la muñeca a la izquierda, plano o a la derecha para elegir tambor y baja el celular de golpe cuando la nota llegue. También puedes tocar los tambores en el celular.',
  control: { tipo: 'tambor', umbral: 11, pausa: 200 },
  crear: (canvas, audio) => new JuegoTambores(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: BPM, melodia: [64, null, 67, null, 69, null, 67, 64, 62, null, 64, null, 60, null, null, null], bajo: [40, null, null, null, 43, null, null, null], timbre: 'triangle', vol: 0.035, bombo: true }),
};
