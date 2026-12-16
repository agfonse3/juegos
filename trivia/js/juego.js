import { Juego3D, THREE, limitar, azar, caja, neon, texturaCanvas, entorno, halo } from '../../comun/tres.js?v=3';
import { barra, pastilla, rotulo, TINTA } from '../../comun/dibujo.js?v=3';
import { PREGUNTAS } from './preguntas.js?v=3';

const OPCIONES = [
  { color: '#e84a3c', forma: '▲' },
  { color: '#2f6fd6', forma: '●' },
  { color: '#f2a516', forma: '■' },
  { color: '#2fa86a', forma: '◆' },
];
const REVELAR = 3.5;

function barajar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function partirTexto(c, texto, ancho) {
  const palabras = texto.split(' ');
  const lineas = [];
  let linea = '';
  for (const p of palabras) {
    const prueba = linea ? linea + ' ' + p : p;
    if (c.measureText(prueba).width > ancho && linea) {
      lineas.push(linea);
      linea = p;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

class JuegoTrivia extends Juego3D {
  constructor(canvas, audio) {
    super(canvas, audio, { fov: 50, brillo: { fuerza: 0.55, radio: 0.5, umbral: 0.8 } });
    this.armarEstudio();
  }

  // Estudio de concurso: pantalla gigante, luces que barren y un atril por jugador.
  armarEstudio() {
    const e = this.escena;
    e.background = new THREE.Color('#120c24');
    e.environment = entorno();
    e.environmentIntensity = 0.4;
    e.fog = new THREE.Fog('#120c24', 18, 40);
    this.camara.position.set(0, 3, 10);
    this.camara.lookAt(0, 3.1, 0);
    e.add(new THREE.HemisphereLight('#c8b8ff', '#1a1030', 0.8));
    const foco = new THREE.SpotLight('#ffffff', 50, 25, 0.6, 0.5, 1.3);
    foco.position.set(0, 9, 8);
    foco.target.position.set(0, 0, 3);
    foco.castShadow = true;
    e.add(foco, foco.target);
    const piso = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: '#1d1438', roughness: 0.2, metalness: 0.5 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    e.add(piso);
    this.aros = [];
    for (let k = 0; k < 4; k++) {
      const aro = new THREE.Mesh(new THREE.TorusGeometry(3 + k * 2.4, 0.04, 6, 80), neon(['#8a4fd6', '#f2a516', '#2f6fd6', '#e8579a'][k], 1.6));
      aro.rotation.x = -Math.PI / 2;
      aro.position.y = 0.02;
      e.add(aro);
      this.aros.push(aro);
    }
    // pantalla gigante curva con franjas
    this.texPantalla = texturaCanvas(1024, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#3a1f7a');
      g.addColorStop(0.5, '#7a3fd6');
      g.addColorStop(1, '#3a1f7a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 32) {
        c.fillStyle = 'rgba(255,255,255,0.06)';
        c.fillRect(i, 0, 3, h);
      }
      for (let y = 0; y < h; y += 16) {
        c.fillStyle = 'rgba(0,0,0,0.15)';
        c.fillRect(0, y, w, 2);
      }
    }, { repetir: [2, 1] });
    const pantalla = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 9, 64, 1, true, Math.PI * 0.72, Math.PI * 0.56), new THREE.MeshBasicMaterial({ map: this.texPantalla, side: THREE.BackSide }));
    pantalla.position.set(0, 4.5, 6);
    e.add(pantalla);
    // haces de luz que barren
    this.haces = [];
    for (let i = 0; i < 6; i++) {
      const color = ['#f2a516', '#8a4fd6', '#2fd0ff'][i % 3];
      const cono = new THREE.Mesh(new THREE.ConeGeometry(1.2, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cono.geometry.translate(0, -7, 0);
      const pivote = new THREE.Group();
      pivote.position.set(-10 + i * 4, 11, -4);
      pivote.add(cono);
      e.add(pivote);
      this.haces.push({ pivote, fase: i * 1.3 });
      const h = halo(color, 2, 0.7);
      h.position.copy(pivote.position);
      e.add(h);
    }
    this.geoAtril = new THREE.CylinderGeometry(0.55, 0.65, 1.2, 6);
  }

  crearAtril(j) {
    const g = new THREE.Group();
    const cuerpo = new THREE.Mesh(this.geoAtril, new THREE.MeshStandardMaterial({ color: j.color, roughness: 0.35, metalness: 0.3 }));
    cuerpo.position.y = 0.6;
    cuerpo.castShadow = true;
    const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 6), new THREE.MeshStandardMaterial({ color: '#2a2440', metalness: 0.6, roughness: 0.3 }));
    tapa.position.y = 1.24;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), new THREE.MeshBasicMaterial({ color: '#333', toneMapped: false }));
    panel.position.set(0, 0.65, 0.57);
    const foco = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: '#444', toneMapped: false }));
    foco.position.y = 1.42;
    g.add(cuerpo, tapa, panel, foco);
    this.escena.add(g);
    return { g, panel, foco, salto: 0 };
  }

  alEntrar(j) {
    j.atril = this.crearAtril(j);
  }

  quitar(token) {
    const j = this.jugadores.get(token);
    if (j && j.atril) this.escena.remove(j.atril.g);
    super.quitar(token);
  }

  nuevoJugador() {
    return { correctas: 0, respondidas: 0, atril: null };
  }

  preparar(opc) {
    this.limite = { facil: 15, normal: 12, dificil: 9 }[opc.dif] || 12;
    this.mazo = barajar(PREGUNTAS);
    this.numero = 0;
    this.pregunta = null;
    this.espera = 0.5;
    for (const j of this.jugadores.values()) Object.assign(j, { correctas: 0, respondidas: 0, puntos: 0 });
  }

  siguiente() {
    const [texto, ...resp] = this.mazo[this.numero++ % this.mazo.length];
    const orden = barajar([0, 1, 2, 3]);
    this.pregunta = { texto, opciones: orden.map((i) => resp[i]), correcta: orden.indexOf(0), t: 0, fase: 'pregunta', respuestas: new Map() };
    this.difundir({ t: 'fx', k: 'pregunta' });
    this.sonido.tono(660, 0.1, { tipo: 'triangle', vol: 0.1 });
    this.sonido.tono(990, 0.15, { tipo: 'triangle', vol: 0.1, cuando: 0.1 });
  }

  alMensaje(j, m) {
    const p = this.pregunta;
    if (m.t !== 'opcion' || !p || p.fase !== 'pregunta' || p.respuestas.has(j.token)) return;
    p.respuestas.set(j.token, { i: limitar(Number(m.i) | 0, 0, 3), t: p.t });
    this.sonido.click();
    if (this.activos().every((x) => p.respuestas.has(x.token))) p.t = Math.max(p.t, this.limite - 0.6);
  }

  demo(k) {
    if (k === 3) {
      this.siguiente();
      let i = 0;
      for (const j of this.jugadores.values()) this.pregunta.respuestas.set(j.token, { i: i++, t: 1 });
    }
  }

  revelar() {
    const p = this.pregunta;
    p.fase = 'revela';
    p.t = 0;
    for (const j of this.activos()) {
      const r = p.respuestas.get(j.token);
      if (r) j.respondidas++;
      if (r && r.i === p.correcta) {
        j.correctas++;
        const pts = 100 + Math.round(100 * (1 - r.t / this.limite));
        this.sumar(j, pts, null, null, 'bueno', { fuerte: true });
        if (j.atril) {
          j.atril.salto = 1;
          const pos = j.atril.g.position.clone().setY(1.8);
          this.texto3D(pos.clone().setY(2.4), '+' + pts, j.color, 1.2);
          for (const c of ['#f2a516', '#ffffff', j.color]) this.chispas3d.emitir(pos, c, 12, { vel: 3.5, vida: 1, tam: 0.07, grav: 5, arriba: 2, brillo: 2 });
        }
      } else this.avisar(j, 'malo');
    }
    this.sonido.moneda(0);
  }

  actualizar(dt) {
    this.actualizarComun(dt);
    this.animarEstudio(dt);
    if (!this.jugando) return;
    if (!this.pregunta) {
      this.espera -= dt;
      if (this.espera <= 0) this.siguiente();
      return;
    }
    const p = this.pregunta;
    p.t += dt;
    if (p.fase === 'pregunta' && p.t >= this.limite) this.revelar();
    else if (p.fase === 'revela' && p.t >= REVELAR) this.siguiente();
  }

  animarEstudio(dt) {
    this.texPantalla.offset.x = (this.reloj * 0.03) % 1;
    for (const h of this.haces) {
      h.pivote.rotation.z = Math.sin(this.reloj * 0.7 + h.fase) * 0.5;
      h.pivote.rotation.x = 0.5 + Math.cos(this.reloj * 0.5 + h.fase) * 0.25;
    }
    this.aros.forEach((a, i) => a.scale.setScalar(1 + Math.sin(this.reloj * 2 + i) * 0.03));
    const lista = this.activos();
    const n = Math.max(1, lista.length);
    const sep = Math.min(1.8, 13 / n);
    const escala = Math.min(1, sep / 1.6);
    const p = this.pregunta;
    for (const j of this.jugadores.values()) {
      if (!j.atril) continue;
      const a = j.atril;
      a.g.visible = j.activo;
      const i = lista.indexOf(j);
      a.salto = Math.max(0, a.salto - dt * 1.2);
      a.g.position.set((i - (n - 1) / 2) * sep, Math.abs(Math.sin(a.salto * Math.PI * 3)) * 0.5 * a.salto, 4.2);
      a.g.scale.setScalar(escala);
      const r = p && p.respuestas.get(j.token);
      let color = '#3a3450';
      if (p && p.fase === 'pregunta' && r) color = j.color;
      if (p && p.fase === 'revela') color = r && r.i === p.correcta ? '#2fe07a' : '#e84a3c';
      a.panel.material.color.set(color);
      a.foco.material.color.set(r ? (p.fase === 'revela' ? color : '#ffffff') : '#444').multiplyScalar(r ? 1.6 : 1);
    }
  }

  dibujar2D(c) {
    const { w, h } = this;
    const p = this.pregunta;
    if (!p) {
      rotulo(c, '¡PREPÁRENSE!', w / 2, h * 0.4, { tam: Math.round(h * 0.08), color: '#f2a516' });
      this.nombres(c);
      this.marcador(c, ['❓ TRIVIA']);
      return;
    }
    const margen = w * 0.06;
    const ancho = w - margen * 2;
    const tam = Math.max(16, Math.round(Math.min(h * 0.05, w * 0.04)));
    c.font = `900 ${tam}px Nunito, sans-serif`;
    const lineas = partirTexto(c, p.texto, ancho - tam * 2);
    const altoCarta = tam * 1.4 * lineas.length + tam * 1.6;
    const y0 = h * 0.11;
    c.fillStyle = TINTA;
    c.beginPath();
    c.roundRect(margen + 6, y0 + 6, ancho, altoCarta, 18);
    c.fill();
    c.fillStyle = '#fffaf0';
    c.strokeStyle = TINTA;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(margen, y0, ancho, altoCarta, 18);
    c.fill();
    c.stroke();
    c.fillStyle = TINTA;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lineas.forEach((l, i) => c.fillText(l, w / 2, y0 + tam * 1.1 + i * tam * 1.4));
    c.textBaseline = 'alphabetic';
    const frac = p.fase === 'pregunta' ? 1 - p.t / this.limite : 0;
    barra(c, margen, y0 + altoCarta + 14, ancho, Math.max(10, h * 0.018), frac, frac > 0.3 ? '#2fa86a' : '#e84a3c');
    const top = y0 + altoCarta + 40;
    const altoOp = (h * 0.66 - top) / 2 - 10;
    const anchoOp = ancho / 2 - 8;
    p.opciones.forEach((texto, i) => {
      const x = margen + (i % 2) * (anchoOp + 16);
      const y = top + Math.floor(i / 2) * (altoOp + 14);
      const o = OPCIONES[i];
      const apagada = p.fase === 'revela' && i !== p.correcta;
      c.globalAlpha = apagada ? 0.35 : 1;
      const brinco = p.fase === 'revela' && i === p.correcta ? Math.sin(p.t * 8) * 3 : 0;
      c.fillStyle = TINTA;
      c.beginPath();
      c.roundRect(x + 5, y + 5 + brinco, anchoOp, altoOp, 14);
      c.fill();
      c.fillStyle = o.color;
      c.strokeStyle = TINTA;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(x, y + brinco, anchoOp, altoOp, 14);
      c.fill();
      c.stroke();
      const t2 = Math.max(13, Math.round(Math.min(altoOp * 0.3, tam * 0.9)));
      c.fillStyle = '#fffaf0';
      c.font = `${t2 * 1.3}px Nunito, sans-serif`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(o.forma, x + t2 * 0.7, y + altoOp / 2 + brinco);
      c.font = `900 ${t2}px Nunito, sans-serif`;
      const ls = partirTexto(c, texto, anchoOp - t2 * 3.2).slice(0, 2);
      ls.forEach((l, k) => c.fillText(l, x + t2 * 2.4, y + altoOp / 2 + brinco + (k - (ls.length - 1) / 2) * t2 * 1.2));
      c.textBaseline = 'alphabetic';
      if (p.fase === 'revela') {
        const quienes = this.activos().filter((j) => (p.respuestas.get(j.token) || {}).i === i);
        quienes.forEach((j, k) => pastilla(c, x + anchoOp - 10 - k * 4, y + altoOp - t2 * 1.6 - k * t2 * 1.7, j.nombre, { tam: Math.max(10, Math.round(t2 * 0.6)), alinear: 'right', fondo: j.color, color: '#fffaf0', sombra: 2 }));
      }
      c.globalAlpha = 1;
    });
    this.nombres(c);
    this.marcador(c, [`❓ PREGUNTA ${this.numero}`]);
  }

  nombres(c) {
    const p = this.pregunta;
    const tChip = Math.max(10, Math.round(this.h * 0.02));
    for (const j of this.activos()) {
      if (!j.atril) continue;
      const q = this.aPantalla(j.atril.g.position.clone().setY(0));
      const listo = p && p.respuestas.has(j.token);
      pastilla(c, q.x, Math.min(this.h - tChip * 1.6, q.y + tChip * 0.4), `${listo ? '✓ ' : ''}${j.nombre}`, { tam: tChip, alinear: 'center', fondo: listo ? j.color : '#fffaf0', color: listo ? '#fffaf0' : TINTA, sombra: 3 });
    }
  }

  destruir() {
    this.geoAtril.dispose();
    super.destruir();
  }

  detalle(j) {
    return `${j.correctas} correctas de ${j.respondidas}`;
  }
}

export default {
  id: 'trivia',
  nombre: 'Trivia',
  color: '#8a4fd6',
  resumen: 'Responde rápido con los botones de colores.',
  como: 'Lee la pregunta en la pantalla y toca en tu celular el botón con el mismo color y figura de la respuesta. ¡Mientras más rápido, más puntos!',
  control: { tipo: 'botones' },
  crear: (canvas, audio) => new JuegoTrivia(canvas, audio),
  musica: (audio) =>
    audio.sonido.musica({ bpm: 120, melodia: [72, null, 76, null, 79, null, 76, null, 74, null, 77, null, 81, null, 77, null], bajo: [48, null, 52, null, 50, null, 53, null], timbre: 'triangle', vol: 0.025 }),
};
