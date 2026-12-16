import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { pastilla } from '../../comun/dibujo.js?v=3';

const SECTORES = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const VUELO = 0.32;
const R = 0.9; // radio de la zona que puntúa
const CENTRO = new THREE.Vector3(0, 1.75, 0);

// Diana dibujada en una textura: las mismas proporciones que usa valor().
function texturaDiana() {
  return texturaCanvas(1024, 1024, (x, w) => {
    const c = w / 2;
    const r = w * 0.4;
    x.fillStyle = '#1d1a22';
    x.fillRect(0, 0, w, w);
    for (let i = 0; i < 20; i++) {
      const a0 = -Math.PI / 2 - Math.PI / 20 + (i * Math.PI) / 10;
      const a1 = a0 + Math.PI / 10;
      const anillos = [
        [1, 0.92, i % 2 ? '#d63a2e' : '#22955c'],
        [0.92, 0.62, i % 2 ? '#f2e2c0' : '#1d1a2b'],
        [0.62, 0.55, i % 2 ? '#d63a2e' : '#22955c'],
        [0.55, 0.11, i % 2 ? '#f2e2c0' : '#1d1a2b'],
      ];
      for (const [ra, rb, color] of anillos) {
        x.fillStyle = color;
        x.beginPath();
        x.arc(c, c, r * ra, a0, a1);
        x.arc(c, c, r * rb, a1, a0, true);
        x.closePath();
        x.fill();
      }
      x.fillStyle = '#fffaf0';
      x.font = `bold ${Math.round(r * 0.1)}px Bungee, sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      const am = (a0 + a1) / 2;
      x.fillText(String(SECTORES[i]), c + Math.cos(am) * r * 1.12, c + Math.sin(am) * r * 1.12);
    }
    x.strokeStyle = '#c9ccd2';
    x.lineWidth = 2.5;
    for (const k of [1, 0.92, 0.62, 0.55, 0.11, 0.05]) {
      x.beginPath();
      x.arc(c, c, r * k, 0, Math.PI * 2);
      x.stroke();
    }
    for (let i = 0; i < 20; i++) {
      const a = -Math.PI / 2 - Math.PI / 20 + (i * Math.PI) / 10;
      x.beginPath();
      x.moveTo(c + Math.cos(a) * r * 0.11, c + Math.sin(a) * r * 0.11);
      x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      x.stroke();
    }
    x.fillStyle = '#22955c';
    x.beginPath();
    x.arc(c, c, r * 0.11, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#d63a2e';
    x.beginPath();
    x.arc(c, c, r * 0.05, 0, Math.PI * 2);
    x.fill();
  });
}

function texturaPared() {
  return texturaCanvas(512, 512, (x, w, h) => {
    x.fillStyle = '#5a3a26';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#62402a' : '#553621';
      x.fillRect((i * w) / 8, 0, w / 8, h);
      x.fillStyle = 'rgba(0,0,0,0.35)';
      x.fillRect((i * w) / 8, 0, 3, h);
    }
    for (let k = 0; k < 120; k++) {
      x.strokeStyle = `rgba(30,15,5,${azar(0.1, 0.3)})`;
      x.beginPath();
      const px = Math.random() * w;
      x.moveTo(px, Math.random() * h);
      x.lineTo(px + azar(-3, 3), Math.random() * h);
      x.stroke();
    }
  }, { repetir: [4, 2] });
}

class JuegoDardos extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 40 });
    this.temblor = 0.018;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = new THREE.Color('#120c0a');
    e.environment = entorno();
    e.environmentIntensity = 0.25;
    this.camara.position.set(0, 1.6, 6.2);
    this.camara.lookAt(0, 1.85, 0);
    e.add(new THREE.HemisphereLight('#ffe2c0', '#20140c', 0.6));
    const foco = new THREE.SpotLight('#fff0d8', 14, 12, 0.5, 0.6, 1.2);
    foco.position.set(0, 4.2, 2.4);
    foco.target.position.copy(CENTRO);
    foco.castShadow = true;
    foco.shadow.mapSize.set(1024, 1024);
    e.add(foco, foco.target);
    const pared = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshStandardMaterial({ map: texturaPared(), roughness: 0.85 }));
    pared.position.set(0, 2.5, -0.12);
    pared.receiveShadow = true;
    e.add(pared);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.6, metalness: 0.1 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.z = 4;
    piso.receiveShadow = true;
    e.add(piso);
    // gabinete de madera abierto
    const madera = new THREE.MeshStandardMaterial({ color: '#3a2214', roughness: 0.6 });
    e.add(caja(2.9, 2.9, 0.1, madera, { y: CENTRO.y, z: -0.08 }));
    for (const l of [-1, 1]) {
      const puerta = caja(1.45, 2.9, 0.08, madera, { sombra: true });
      puerta.position.set(l * 2.1, CENTRO.y, 0.6);
      puerta.rotation.y = l * -1.45;
      e.add(puerta);
      const pizarra = caja(1.2, 2.5, 0.02, new THREE.MeshStandardMaterial({ color: '#1f2a24', roughness: 1 }), { sombra: false });
      pizarra.position.set(l * 2.1 + l * 0.05, CENTRO.y, 0.62);
      pizarra.rotation.y = l * -1.45;
      e.add(pizarra);
    }
    // diana
    const diana = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.25, R * 1.25, 0.08, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#141216', roughness: 0.9 }));
    diana.position.copy(CENTRO).setZ(0);
    diana.castShadow = true;
    e.add(diana);
    const cara = new THREE.Mesh(new THREE.CircleGeometry(R * 1.25, 64), new THREE.MeshStandardMaterial({ map: texturaDiana(), roughness: 0.95 }));
    cara.position.copy(CENTRO).setZ(0.042);
    cara.receiveShadow = true;
    e.add(cara);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(R * 1.25, 0.03, 8, 64), new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.25 }));
    aro.position.copy(CENTRO).setZ(0.04);
    e.add(aro);
    // letrero de neón y lámparas
    const letrero = new THREE.Group();
    const tubo = neon('#ff4fa0', 2.2);
    const curva = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 8, 40), tubo);
    curva.position.set(-3.3, 3.6, -0.05);
    const flecha = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.04), neon('#4fe0ff', 2.2));
    flecha.position.set(-3.3, 3.6, -0.05);
    flecha.rotation.z = 0.5;
    letrero.add(curva, flecha);
    e.add(letrero);
    for (const x of [-3, 3]) {
      const l = new THREE.PointLight('#ffb070', 6, 6, 1.5);
      l.position.set(x, 3.8, 1.5);
      e.add(l);
      const pantalla = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#2a5a3a', side: THREE.DoubleSide }));
      pantalla.position.set(x, 4, 1.5);
      e.add(pantalla);
      const bombilla = halo('#ffcf8a', 0.8, 0.8);
      bombilla.position.set(x, 3.85, 1.5);
      e.add(bombilla);
    }
    this.geoCuerpo = new THREE.CylinderGeometry(0.018, 0.012, 0.16, 10).rotateX(Math.PI / 2);
    this.geoPunta = new THREE.ConeGeometry(0.006, 0.1, 6).rotateX(-Math.PI / 2);
    this.geoAleta = new THREE.PlaneGeometry(0.07, 0.08);
    this.matMetal = new THREE.MeshStandardMaterial({ color: '#d0d4dc', metalness: 1, roughness: 0.2 });
  }

  crearDardo(color) {
    const g = new THREE.Group();
    const cuerpo = new THREE.Mesh(this.geoCuerpo, this.matMetal);
    const punta = new THREE.Mesh(this.geoPunta, this.matMetal);
    punta.position.z = -0.12;
    const mat = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.5 });
    for (let k = 0; k < 3; k++) {
      const pivote = new THREE.Group();
      pivote.rotation.z = (k * Math.PI * 2) / 3;
      const aleta = new THREE.Mesh(this.geoAleta, mat);
      aleta.rotation.y = Math.PI / 2;
      aleta.position.set(0, 0.035, 0.13);
      pivote.add(aleta);
      g.add(pivote);
    }
    g.add(cuerpo, punta);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    g.scale.setScalar(2);
    this.escena.add(g);
    return g;
  }

  nuevoJugador() {
    return { dardos: [], quedan: 3, recoger: 0, centros: 0, lanzados: 0 };
  }

  preparar(opc) {
    this.temblor = { facil: 0.01, normal: 0.018, dificil: 0.028 }[opc.dif] || 0.018;
    for (const j of this.jugadores.values()) {
      for (const d of j.dardos || []) this.escena.remove(d.m);
      Object.assign(j, this.nuevoJugador(), { puntos: 0 });
    }
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j) for (const d of j.dardos) this.escena.remove(d.m);
    super.quitar(token);
  }

  // Punto de la diana (en metros, relativo al centro) al que apunta el jugador, con su temblor.
  apunta(j) {
    const t = this.reloj + j.token.length;
    const a = this.temblor * 2.4;
    return {
      x: j.sx * 2.2 + Math.sin(t * 2.1) * a + Math.sin(t * 5.3) * a * 0.4,
      y: j.sy * 1.5 + Math.cos(t * 1.7) * a + Math.sin(t * 4.1) * a * 0.4,
    };
  }

  valor(x, y) {
    const d = Math.hypot(x, y) / R;
    if (d > 1) return { pts: 0, txt: 'FUERA' };
    if (d < 0.05) return { pts: 50, txt: '¡CENTRO!' };
    if (d < 0.11) return { pts: 25, txt: '25' };
    const ang = (Math.atan2(-y, x) + Math.PI / 2 + Math.PI / 20 + Math.PI * 4) % (Math.PI * 2);
    const sector = SECTORES[Math.floor(ang / (Math.PI / 10)) % 20];
    if (d > 0.55 && d < 0.62) return { pts: sector * 3, txt: `TRIPLE ${sector}` };
    if (d > 0.92) return { pts: sector * 2, txt: `DOBLE ${sector}` };
    return { pts: sector, txt: String(sector) };
  }

  alMensaje(j, m) {
    if (m.t !== 'disparo' || !this.jugando || j.quedan <= 0) return;
    const p = this.apunta(j);
    j.quedan--;
    j.lanzados++;
    const desde = new THREE.Vector3(j.sx * 1.2, 1.2, 3.6);
    j.dardos.push({ x: p.x + azar(-1, 1) * 0.02, y: p.y + azar(-1, 1) * 0.02, t: 0, desde, clavado: false, m: this.crearDardo(j.color), giro: azar(-0.2, 0.2), vib: 0 });
    this.sonido.ruido(0.2, { tipo: 'bandpass', frec: 1200, hasta: 3000, vol: 0.12 });
  }

  demo(k) {
    if (k === 5 || k === 20 || k === 35) for (const j of this.jugadores.values()) this.alMensaje(j, { t: 'disparo' });
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 12);
    for (const j of this.jugadores.values()) {
      for (const d of j.dardos) {
        const destino = new THREE.Vector3(CENTRO.x + d.x, CENTRO.y + d.y, 0.25);
        if (!d.clavado) {
          d.t += dt;
          const k = Math.min(1, d.t / VUELO);
          const pos = d.desde.clone().lerp(destino, k);
          pos.y += Math.sin(k * Math.PI) * 0.35;
          d.m.position.copy(pos);
          const sig = d.desde.clone().lerp(destino, Math.min(1, k + 0.05));
          sig.y += Math.sin(Math.min(1, k + 0.05) * Math.PI) * 0.35;
          if (k < 1) d.m.lookAt(pos.clone().multiplyScalar(2).sub(sig));
          d.m.rotateZ(d.t * 20);
          if (d.t >= VUELO) {
            d.clavado = true;
            d.vib = 0.4;
            d.m.position.copy(destino);
            const v = this.valor(d.x, d.y);
            if (v.pts === 50) j.centros++;
            this.sonido.tono(v.pts ? 300 : 150, 0.08, { tipo: 'square', vol: 0.1, hasta: 120 });
            if (v.pts) this.sumar(j, v.pts, null, null, 'bueno', { fuerte: v.pts >= 40 });
            else this.avisar(j, 'malo');
            this.texto3D(destino.clone().add(new THREE.Vector3(0, 0.22, 0.2)), v.pts ? `${v.txt}${v.txt !== String(v.pts) ? ' +' + v.pts : ''}` : v.txt, v.pts >= 40 ? '#ffd24f' : j.color, 0.9);
            if (v.pts >= 40) this.chispas3d.emitir(destino, '#ffd24f', 24, { vel: 2, vida: 0.6, tam: 0.025, grav: 2, brillo: 2.5 });
            else this.chispas3d.emitir(destino, '#d9c9a0', 6, { vel: 0.8, vida: 0.3, tam: 0.015, grav: 4, brillo: 1 });
          }
        } else {
          d.vib = Math.max(0, d.vib - dt);
          d.m.position.copy(destino);
          d.m.rotation.set(0.12 + Math.sin(this.reloj * 60) * d.vib * 0.15, d.giro, 0);
        }
      }
      if (j.quedan <= 0 && j.dardos.every((d) => d.clavado)) {
        j.recoger += dt;
        if (j.recoger > 1.4) {
          for (const d of j.dardos) this.escena.remove(d.m);
          j.dardos = [];
          j.quedan = 3;
          j.recoger = 0;
        }
      }
    }
  }

  dibujar2D(c) {
    const { h } = this;
    const fs = Math.max(11, Math.round(h * 0.02));
    for (const j of this.activos()) {
      const a = this.apunta(j);
      const p = this.aPantalla(new THREE.Vector3(CENTRO.x + a.x, CENTRO.y + a.y, 0.1));
      const r = h * 0.03;
      c.strokeStyle = j.color;
      c.lineWidth = 3;
      c.globalAlpha = 0.95;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.moveTo(p.x - r * 1.5, p.y);
      c.lineTo(p.x - r * 0.4, p.y);
      c.moveTo(p.x + r * 0.4, p.y);
      c.lineTo(p.x + r * 1.5, p.y);
      c.moveTo(p.x, p.y - r * 1.5);
      c.lineTo(p.x, p.y - r * 0.4);
      c.moveTo(p.x, p.y + r * 0.4);
      c.lineTo(p.x, p.y + r * 1.5);
      c.stroke();
      c.globalAlpha = 1;
      pastilla(c, p.x, p.y + r * 2.4, `${j.nombre} ${'➶'.repeat(j.quedan)}`, { tam: fs, alinear: 'center', fondo: j.color, color: '#fffaf0' });
    }
    this.marcador(c, ['🎯 DARDOS']);
  }

  detalle(j) {
    return `${j.lanzados} dardos · ${j.centros} al centro`;
  }

  destruir() {
    for (const g of [this.geoCuerpo, this.geoPunta, this.geoAleta]) g.dispose();
    super.destruir();
  }
}

export default {
  id: 'dardos',
  nombre: 'Dardos',
  color: '#2fa86a',
  resumen: 'Apunta al centro y lanza con un movimiento de muñeca.',
  como: 'Apunta con el celular (la mira tiembla un poco, ¡como de verdad!) y lanza con un movimiento rápido hacia la pantalla o tocando ¡LANZA! Tienes 3 dardos por turno.',
  control: { tipo: 'pistola', clave: 'dardos', boton: '🎯 ¡LANZA!', gesto: true },
  crear: (canvas, audio) => new JuegoDardos(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 100, melodia: [69, null, 72, null, 76, 74, 72, null, 71, null, 74, null, 72, null, null, null], bajo: [45, null, 52, null, 50, null, 52, null], timbre: 'triangle', vol: 0.035 }),
};
