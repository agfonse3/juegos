import { Juego3D, THREE, limitar, azar, texturaCanvas, halo } from '../../comun/tres.js?v=3';
import { hud, reloj, rotulo } from '../../comun/dibujo.js?v=3';

const TIPOS = {
  comun: { puntos: 100, vel: 4.2, vida: 6, cuerpo: '#9a6534', pecho: '#c48a55', cabeza: '#1f7a3a', ala: '#6e4522', tam: 1 },
  azul: { puntos: 200, vel: 6.2, vida: 4.6, cuerpo: '#3d5a99', pecho: '#7f9ad6', cabeza: '#2fa8ff', ala: '#2b3f70', tam: 0.85 },
  dorado: { puntos: 500, vel: 8, vida: 4, cuerpo: '#e0a800', pecho: '#ffe27a', cabeza: '#ffd84a', ala: '#b37f00', tam: 0.8 },
};

export const DIFICULTADES = {
  facil: { vel: 0.8, ritmo: 0.75, dorado: 0.03 },
  normal: { vel: 1, ritmo: 1, dorado: 0.05 },
  dificil: { vel: 1.3, ritmo: 1.35, dorado: 0.07 },
};

// Zona donde vuelan los patos (metros).
const ZONA = { x: 13, yMin: 2.2, yMax: 11, zMin: -24, zMax: -11 };
const AGUA = -0.05;

function texturaAgua() {
  return texturaCanvas(256, 256, (c, w, h) => {
    c.fillStyle = '#3d8fc0';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      c.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(20,60,110,0.25)';
      c.lineWidth = 2;
      const x = Math.random() * w;
      const y = Math.random() * h;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 8, y - 3, x + 16, y);
      c.stroke();
    }
  }, { repetir: [8, 8] });
}

class JuegoPatos extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 55, brillo: { fuerza: 0.35, radio: 0.4, umbral: 0.92 } });
    this.patos = [];
    this.disparos = [];
    this.dif = DIFICULTADES.normal;
    this.t = 0;
    this.cazados = 0;
    this.escapados = 0;
    this.proximo = 1;
    this.armarEscena();
  }

  armarEscena() {
    const e = this.escena;
    e.background = texturaCanvas(16, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3f8fe0');
      g.addColorStop(0.5, '#8fd0f0');
      g.addColorStop(1, '#e8f6ff');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    e.fog = new THREE.Fog('#cfe9f7', 45, 140);
    this.camara.position.set(0, 1.7, 7);
    this.camara.lookAt(0, 4.6, -20);
    e.add(new THREE.HemisphereLight('#dff1ff', '#5a7a3a', 1.4));
    const sol = new THREE.DirectionalLight('#fff4dc', 2.4);
    sol.position.set(20, 30, 10);
    sol.target.position.set(0, 0, -15);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
    e.add(sol, sol.target);
    const disco = halo('#fffbe0', 40, 0.9);
    disco.material.fog = false;
    disco.position.set(-50, 45, -110);
    e.add(disco);

    // pasto y laguna
    const pasto = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: '#6db04f', roughness: 1 }));
    pasto.rotation.x = -Math.PI / 2;
    pasto.receiveShadow = true;
    e.add(pasto);
    this.texAgua = texturaAgua();
    const agua = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhysicalMaterial({ map: this.texAgua, roughness: 0.08, metalness: 0.1, clearcoat: 1, color: '#bfe6ff' }));
    agua.rotation.x = -Math.PI / 2;
    agua.scale.set(26, 16, 1);
    agua.position.set(0, 0.02, -12);
    agua.receiveShadow = true;
    e.add(agua);
    // colinas, árboles y nubes
    const verde = ['#4f9a3c', '#5fae4f', '#3f8a33'];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshStandardMaterial({ color: verde[i % 3], roughness: 1 }));
      m.scale.set(azar(18, 34), azar(6, 14), azar(10, 16));
      m.position.set((i - 4) * 22 + azar(-6, 6), -2, -70 - azar(0, 30));
      e.add(m);
    }
    const tronco = new THREE.MeshStandardMaterial({ color: '#6b4a2b' });
    const hojas = new THREE.MeshStandardMaterial({ color: '#2f7a3a', flatShading: true });
    for (let i = 0; i < 26; i++) {
      const g = new THREE.Group();
      const alto = azar(2, 3.5);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, alto, 6), tronco);
      t.position.y = alto / 2;
      t.castShadow = true;
      const copa = new THREE.Mesh(new THREE.ConeGeometry(azar(1.6, 2.6), azar(4.5, 7), 7), hojas);
      copa.position.y = alto + 2.5;
      copa.castShadow = true;
      g.add(t, copa);
      const lado = i % 2 ? 1 : -1;
      g.position.set(lado * azar(16, 45), 0, -azar(15, 60));
      e.add(g);
    }
    this.nubes = [];
    const blanco = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25 });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(azar(2, 3.5), 12, 8), blanco);
        s.position.set(k * 2.4 - 5, azar(-0.5, 1), azar(-1, 1));
        g.add(s);
      }
      g.position.set(azar(-60, 60), azar(22, 34), -azar(50, 90));
      g.userData.vel = azar(0.8, 2);
      e.add(g);
      this.nubes.push(g);
    }
    // juncos y tablas al frente
    const junco = new THREE.MeshStandardMaterial({ color: '#7a9a3a', roughness: 1 });
    const punta = new THREE.MeshStandardMaterial({ color: '#6b4325', roughness: 1 });
    this.juncos = [];
    for (let i = 0; i < 120; i++) {
      const alto = azar(1.2, 2.6);
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, alto, 5), junco);
      m.position.y = alto / 2;
      g.add(m);
      if (Math.random() < 0.5) {
        const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.3, 4, 6), punta);
        p.position.y = alto;
        g.add(p);
      }
      const ang = azar(0, Math.PI * 2);
      const r = azar(0.92, 1.12);
      g.position.set(Math.cos(ang) * 26 * r, 0, -12 + Math.sin(ang) * 16 * r);
      if (g.position.z > 2) g.position.z = azar(-1, 2);
      g.rotation.z = azar(-0.15, 0.15);
      g.userData.fase = Math.random() * 6;
      e.add(g);
      this.juncos.push(g);
    }
    this.armarPerro();
  }

  // Matorrales al frente y el perro burlón que se esconde detrás.
  armarPerro() {
    const e = this.escena;
    const hoja = [new THREE.MeshStandardMaterial({ color: '#3f7f34', roughness: 1, flatShading: true }), new THREE.MeshStandardMaterial({ color: '#4f9a3c', roughness: 1, flatShading: true })];
    this.matorrales = [-5.5, 0, 5.5];
    const z = -3.2;
    for (const x of this.matorrales) {
      for (let k = 0; k < 9; k++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(azar(0.55, 0.85), 0), hoja[k % 2]);
        m.position.set(x + azar(-1.4, 1.4), azar(0.2, 0.6), z + 0.35 + azar(-0.2, 0.3));
        m.castShadow = true;
        e.add(m);
      }
    }
    const g = new THREE.Group();
    const blanco = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.8 });
    const negro = new THREE.MeshStandardMaterial({ color: '#1d1a20', roughness: 0.7 });
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), blanco);
    cuerpo.scale.set(1, 1.15, 0.85);
    cuerpo.position.y = 0.55;
    g.add(cuerpo);
    const cabeza = new THREE.Group();
    cabeza.position.y = 1.45;
    const craneo = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), blanco);
    const hocico = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), blanco);
    hocico.scale.set(1.1, 0.8, 1);
    hocico.position.set(0, -0.12, 0.38);
    const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), negro);
    nariz.position.set(0, -0.02, 0.6);
    const boca = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a1e2a' }));
    boca.position.set(0, -0.22, 0.5);
    boca.rotation.x = -0.4;
    const lengua = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 4, 8), new THREE.MeshStandardMaterial({ color: '#ff7a9a' }));
    lengua.rotation.x = 1.2;
    lengua.position.set(0, -0.33, 0.6);
    // ojos cerrados de risa: arcos negros
    for (const l of [-1, 1]) {
      const ojo = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), negro);
      ojo.position.set(l * 0.17, 0.1, 0.41);
      cabeza.add(ojo);
      const oreja = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), negro);
      oreja.scale.set(0.5, 1.3, 0.8);
      oreja.position.set(l * 0.42, -0.05, -0.02);
      oreja.rotation.z = l * 0.35;
      cabeza.add(oreja);
    }
    // manchas
    for (const [x, y, zz, r] of [[0.25, 0.25, 0.3, 0.09], [-0.3, 0.15, 0.25, 0.07], [0.05, 0.35, -0.3, 0.1]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), negro);
      m.position.set(x, y, zz);
      cabeza.add(m);
    }
    for (const [x, y] of [[0.3, 0.7], [-0.25, 0.45], [0.1, 0.95]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), negro);
      m.position.set(x, y, 0.45);
      g.add(m);
    }
    cabeza.add(craneo, hocico, nariz, boca, lengua);
    g.add(cabeza);
    const panuelo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 20), new THREE.MeshStandardMaterial({ color: '#e0342c', roughness: 0.6 }));
    panuelo.rotation.x = Math.PI / 2;
    panuelo.position.y = 1.08;
    g.add(panuelo);
    const patas = [-1, 1].map((l) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), blanco);
      p.scale.set(1, 1.3, 1);
      p.position.set(l * 0.5, 0.9, 0.35);
      g.add(p);
      return p;
    });
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    g.position.set(0, -2.4, z);
    g.scale.setScalar(1.25);
    e.add(g);
    this.perro = { g, cabeza, patas, t: 0, sube: 0, x: 0, risa: 0 };
  }

  burla(x) {
    const p = this.perro;
    if (p.t <= 0) p.x = this.matorrales.reduce((a, b) => (Math.abs(b - x * 0.45) < Math.abs(a - x * 0.45) ? b : a));
    p.t = 2.4;
    p.risa = 0;
  }

  moverPerro(dt) {
    const p = this.perro;
    p.t = Math.max(0, p.t - dt);
    const meta = p.t > 0.35 ? 1 : 0;
    p.sube += (meta - p.sube) * Math.min(1, dt * 7);
    const riendo = p.t > 0.35 && p.sube > 0.8;
    const brinco = riendo ? Math.abs(Math.sin(this.reloj * 14)) * 0.12 : 0;
    p.g.position.set(p.x, -2.4 + p.sube * 2.85 + brinco, -3.2);
    p.g.visible = p.sube > 0.02;
    p.cabeza.rotation.z = riendo ? Math.sin(this.reloj * 9) * 0.25 : 0;
    p.cabeza.rotation.x = riendo ? -0.2 : 0;
    p.patas[0].position.y = 0.9 + (riendo ? Math.abs(Math.sin(this.reloj * 14)) * 0.2 : 0);
    p.patas[1].position.y = 0.9 + (riendo ? Math.abs(Math.cos(this.reloj * 14)) * 0.2 : 0);
    if (riendo) {
      p.risa -= dt;
      if (p.risa <= 0) {
        p.risa = 0.2;
        this.sonido.tono(azar(430, 520), 0.12, { tipo: 'square', vol: 0.05, hasta: 330 });
      }
    }
  }

  crearPato(tipo) {
    const g = new THREE.Group();
    const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true });
    const cuerpoM = mat(tipo.cuerpo);
    const mats = [cuerpoM, mat(tipo.pecho), mat(tipo.cabeza), mat(tipo.ala)];
    const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), cuerpoM);
    cuerpo.scale.set(0.75, 0.7, 1.2);
    cuerpo.castShadow = true;
    const pecho = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), mats[1]);
    pecho.position.set(0, -0.08, 0.32);
    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mats[2]);
    cabeza.position.set(0, 0.32, 0.62);
    const pico = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.3), mat('#f2a516'));
    pico.position.set(0, 0.27, 0.93);
    mats.push(pico.material);
    const ojo = new THREE.MeshBasicMaterial({ color: '#111' });
    for (const l of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), ojo);
      o.position.set(l * 0.2, 0.38, 0.75);
      g.add(o);
    }
    const cola = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 5), cuerpoM);
    cola.rotation.x = -Math.PI / 2 - 0.4;
    cola.position.set(0, 0.12, -0.62);
    const alas = [-1, 1].map((l) => {
      const p = new THREE.Group();
      p.position.set(l * 0.3, 0.15, 0);
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.55), mats[3]);
      a.position.x = l * 0.45;
      a.castShadow = true;
      p.add(a);
      g.add(p);
      return p;
    });
    const golpe = new THREE.Mesh(new THREE.SphereGeometry(1.25, 8, 6), new THREE.MeshBasicMaterial());
    golpe.visible = false;
    g.add(cuerpo, pecho, cabeza, pico, cola, golpe);
    g.scale.setScalar(tipo.tam * 1.25);
    this.escena.add(g);
    return { g, alas, golpe, mats };
  }

  preparar(opc) {
    this.dif = DIFICULTADES[opc.dif] || DIFICULTADES.normal;
    for (const d of this.patos) this.borrar(d);
    this.patos = [];
    this.disparos = [];
    this.t = 0;
    this.cazados = 0;
    this.escapados = 0;
    this.proximo = 1;
    for (const j of this.jugadores.values()) Object.assign(j, { puntos: 0, aciertos: 0, tiros: 0, racha: 0 });
  }

  nuevoJugador() {
    return { aciertos: 0, tiros: 0, racha: 0, ultimo: 0 };
  }

  aMira(x, y) {
    return { x: limitar(this.w / 2 + x * this.w * 0.5, 0, this.w), y: limitar(this.h * 0.42 - y * this.h * 0.55, 0, this.h) };
  }

  alMensaje(j, m) {
    if (m.t === 'disparo') this.disparar(j, Number(m.x) || 0, Number(m.y) || 0);
  }

  disparar(j, x, y) {
    if (!this.jugando) return;
    const ahora = performance.now();
    if (ahora - j.ultimo < 220) return;
    j.ultimo = ahora;
    j.tiros++;
    const p = this.aMira(x, y);
    this.disparos.push({ x: p.x, y: p.y, color: j.color, vida: 0.3 });
    this.sonido.disparo();
    this.escena.updateMatrixWorld();
    const vivos = this.patos.filter((d) => d.estado === 'vuela' || d.estado === 'escapa');
    const hit = this.rayo(p.x, p.y).intersectObjects(vivos.map((d) => d.m.golpe), false)[0];
    if (!hit) {
      j.racha = 0;
      this.avisar(j, 'fallo');
      return;
    }
    const d = vivos.find((o) => o.m.golpe === hit.object);
    d.estado = 'herido';
    d.espera = 0.35;
    j.racha++;
    j.aciertos++;
    const bono = j.racha >= 3 ? 50 * Math.min(4, j.racha - 2) : 0;
    const pts = d.tipo.puntos + bono;
    j.puntos += pts;
    this.cazados++;
    const pos = d.pos.clone();
    this.texto3D(pos.clone().add(new THREE.Vector3(0, 1, 0)), `+${pts}`, j.color);
    if (bono) this.texto3D(pos.clone().add(new THREE.Vector3(0, 2, 0)), `¡racha ${j.racha}!`, '#ffffff', 0.8);
    this.chispas3d.emitir(pos, d.tipo.cuerpo, 14, { vel: 3, vida: 1.4, tam: 0.18, grav: 1.2, frena: 2, brillo: 1 });
    this.chispas3d.emitir(pos, '#ffffff', 10, { vel: 3, vida: 1.4, tam: 0.16, grav: 1.2, frena: 2, brillo: 1 });
    for (const m of d.m.mats) m.emissive.set('#ffffff');
    this.sonido.impacto();
    this.sonido.tono(720, 0.07, { tipo: 'sawtooth', vol: 0.08, hasta: 520 });
    this.sonido.tono(560, 0.1, { tipo: 'sawtooth', vol: 0.07, hasta: 380, cuando: 0.09 });
    this.avisar(j, 'acierto', { grande: d.tipo === TIPOS.dorado });
  }

  detalle(j) {
    return `${j.aciertos} patos · ${j.tiros ? Math.round((j.aciertos / j.tiros) * 100) : 0}% de puntería`;
  }

  nuevoPato() {
    const r = Math.random();
    const tipo = r < this.dif.dorado ? TIPOS.dorado : r < this.dif.dorado + Math.min(0.45, 0.2 + this.t * 0.003) ? TIPOS.azul : TIPOS.comun;
    const ang = azar(0, Math.PI * 2);
    const d = {
      tipo,
      pos: new THREE.Vector3(Math.cos(ang) * 22, 0.3, -12 + Math.sin(ang) * 12),
      vel: new THREE.Vector3(),
      vida: tipo.vida / this.dif.vel,
      cambio: 0,
      aleteo: Math.random() * 6,
      estado: 'vuela',
      espera: 0,
      m: this.crearPato(tipo),
    };
    d.pos.z = limitar(d.pos.z, ZONA.zMin, ZONA.zMax);
    this.rumbo(d, true);
    this.patos.push(d);
    this.chispas3d.emitir(d.pos.clone().setY(0.2), '#cfeaff', 14, { vel: 2.5, vida: 0.6, tam: 0.12, grav: 8, arriba: 1.5, brillo: 1 });
  }

  rumbo(d, inicio = false) {
    const meta = new THREE.Vector3(azar(-ZONA.x, ZONA.x), azar(inicio ? ZONA.yMin + 2 : ZONA.yMin, inicio ? 7 : ZONA.yMax), azar(ZONA.zMin, ZONA.zMax));
    const v = d.tipo.vel * this.dif.vel * (1 + Math.min(0.5, this.t * 0.004));
    d.vel.copy(meta).sub(d.pos).normalize().multiplyScalar(v);
    d.cambio = azar(0.7, 1.6);
  }

  borrar(d) {
    this.escena.remove(d.m.g);
    d.m.g.traverse((o) => o.geometry && o.geometry.dispose());
    for (const m of d.m.mats) m.dispose();
  }

  demo(k) {
    if (k === 0) {
      for (let i = 0; i < 5; i++) this.nuevoPato();
      this.patos.forEach((d, i) => d.pos.set(-9 + i * 4.5, 4 + (i % 2) * 3, -16));
    }
    let i = 0;
    for (const j of this.jugadores.values()) {
      j.x = i ? 0.3 : -0.35;
      j.y = i++ ? 0.25 : 0.1;
    }
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.suavizar(dt, 25);
    if (this.jugando) {
      this.t += dt;
      this.proximo -= dt;
      const max = Math.min(10, 2 + Math.floor(this.t / 20) + this.activos().length);
      const vivos = this.patos.filter((d) => d.estado === 'vuela').length;
      if (this.proximo <= 0 && vivos < max) {
        this.nuevoPato();
        this.proximo = Math.max(0.45, 1.7 - this.t * 0.01) / this.dif.ritmo;
      }
    }
    for (const d of this.patos) {
      d.aleteo += dt * (d.estado === 'cae' ? 0 : d.estado === 'herido' ? 30 : 14);
      if (d.estado === 'vuela') {
        d.vida -= dt;
        d.cambio -= dt;
        if (d.cambio <= 0) this.rumbo(d);
        d.pos.addScaledVector(d.vel, dt);
        if (Math.abs(d.pos.x) > ZONA.x) d.vel.x = -Math.sign(d.pos.x) * Math.abs(d.vel.x);
        if (d.pos.y > ZONA.yMax) d.vel.y = -Math.abs(d.vel.y);
        if (d.pos.y < ZONA.yMin && d.vel.y < 0 && d.vida < d.tipo.vida - 1) d.vel.y = Math.abs(d.vel.y);
        if (d.pos.z < ZONA.zMin || d.pos.z > ZONA.zMax) d.vel.z = -d.vel.z;
        if ((d.vida <= 0 && this.jugando) || !this.jugando) {
          d.estado = 'escapa';
          d.vel.set(d.vel.x * 0.3, d.tipo.vel * 2.2, -4);
          if (this.jugando) {
            this.escapados++;
            this.texto3D(d.pos.clone(), '¡se escapó!', '#ffffff', 0.9);
            this.burla(d.pos.x);
            this.sonido.tono(500, 0.25, { tipo: 'square', vol: 0.04, hasta: 900 });
          }
        }
      } else if (d.estado === 'escapa') {
        d.pos.addScaledVector(d.vel, dt);
      } else if (d.estado === 'herido') {
        d.espera -= dt;
        if (d.espera <= 0) {
          d.estado = 'cae';
          d.vel.set(0, 0, 0);
          for (const m of d.m.mats) m.emissive.set('#000000');
          this.sonido.caida();
        }
      } else if (d.estado === 'cae') {
        d.vel.y -= 22 * dt;
        d.pos.addScaledVector(d.vel, dt);
        d.m.g.rotation.z += dt * 10;
        if (d.pos.y < AGUA && !d.salpico) {
          d.salpico = true;
          this.chispas3d.emitir(d.pos.clone().setY(0.1), '#d8f0ff', 30, { vel: 5, vida: 0.8, tam: 0.14, grav: 12, arriba: 2, brillo: 1.2 });
          this.sonido.ruido(0.4, { frec: 900, vol: 0.12 });
        }
      }
      const g = d.m.g;
      g.position.copy(d.pos);
      if (d.estado === 'vuela' || d.estado === 'escapa') {
        g.lookAt(d.pos.clone().add(d.vel));
        g.rotateZ(-d.vel.x * 0.04);
      }
      const ala = Math.sin(d.aleteo) * 0.9;
      d.m.alas[0].rotation.z = d.estado === 'cae' ? 1.2 : ala;
      d.m.alas[1].rotation.z = d.estado === 'cae' ? -1.2 : -ala;
    }
    const quedan = [];
    for (const d of this.patos) {
      if (d.pos.y > 40 || d.pos.y < -3) this.borrar(d);
      else quedan.push(d);
    }
    this.patos = quedan;
    for (const s of this.disparos) s.vida -= dt;
    this.disparos = this.disparos.filter((s) => s.vida > 0);
    for (const n of this.nubes) {
      n.position.x += n.userData.vel * dt;
      if (n.position.x > 80) n.position.x = -80;
    }
    this.moverPerro(dt);
    if (this.perro.t > 0.6 && this.perro.sube > 0.8 && !this.perro.dijo) {
      this.perro.dijo = true;
      this.texto3D(this.perro.g.position.clone().add(new THREE.Vector3(0, 2.4, 0)), '¡JA, JA, JA!', '#ffd84a', 1.4);
    }
    if (this.perro.t <= 0) this.perro.dijo = false;
    for (const j of this.juncos) j.rotation.x = Math.sin(this.reloj * 1.6 + j.userData.fase) * 0.06;
    this.texAgua.offset.x += dt * 0.01;
  }

  dibujar2D(c) {
    const { w, h } = this;
    for (const s of this.disparos) {
      const k = s.vida / 0.3;
      c.globalAlpha = k;
      c.strokeStyle = s.color;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(s.x, s.y, h * 0.07 * (1 - k) + 6, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#fff3b0';
      c.beginPath();
      c.arc(s.x, s.y, h * 0.02 * k + 2, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    for (const j of this.activos()) {
      const p = this.aMira(j.sx, j.sy);
      this.mira(c, j, p.x, p.y, h * 0.04);
    }
    hud(c, w, h, [`🦆 ${this.cazados}`, `ESCAPADOS ${this.escapados}`], [this.restante != null ? `⏱ ${reloj(this.restante)}` : null]);
  }
}

export default {
  id: 'patos',
  nombre: 'Tiro al Pato',
  color: '#2f6fd6',
  resumen: 'Apunta y dispara a los patos que salen de la laguna.',
  como: 'Apunta con la parte de arriba del celular a la pantalla y toca ¡DISPARA! Los azules son rápidos y los dorados valen 500. Tres aciertos seguidos dan puntos extra.',
  control: { tipo: 'pistola', clave: 'patos' },
  crear: (canvas, audio) => new JuegoPatos(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({
      bpm: 132,
      melodia: [72, null, 76, 79, 76, null, 72, 74, 76, null, 74, 72, 69, null, 67, null, 72, null, 76, 79, 81, 79, 76, 74, 72, 74, 76, 72, 74, null, null, null],
      bajo: [48, null, 55, null, 48, null, 55, null, 45, null, 52, null, 43, null, 50, null],
      timbre: 'triangle',
      vol: 0.045,
    }),
};
