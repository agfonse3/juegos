import { compases } from './canciones.js?v=4';

const CARRILES = [-0.75, -0.25, 0.25, 0.75];
const FILAS = [-0.5, 0, 0.5];
const INTENSIDAD = { intro: 0.3, sube: 0.5, drop: 1, pausa: 0.35, final: 0.25 };

function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(texto) {
  let h = 2166136261;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function generarMapa(cancion, dif, espadas = 1) {
  const rnd = azar(hash(cancion.id + dif.id + Date.now()));
  const lista = compases(cancion);
  const beat = 60 / cancion.bpm;
  const notas = [];
  const dobles = Math.min(0.5, dif.dobles + Math.max(0, espadas - 1) * 0.08);
  let ultimo = -10;
  let carril = 1;
  let fila = 1;
  let patron = 'libre';
  let sentido = 1;

  for (let b = 2; b < lista.length - 2; b++) {
    const info = lista[b];
    let intensidad = INTENSIDAD[info.seccion];
    if (info.seccion === 'sube') intensidad = 0.4 + (info.i / info.n) * 0.5;
    if (b % 2 === 0) {
      const r = rnd();
      patron = r < 0.35 ? 'zigzag' : r < 0.6 ? 'barrido' : 'libre';
    }
    for (let m = 0; m < 8; m++) {
      const t = (b * 4 + m / 2) * beat;
      const enBeat = m % 2 === 0;
      const prob = enBeat ? intensidad * dif.densidad : intensidad > 0.8 ? dif.medios * dif.densidad : 0;
      if (rnd() >= prob || t - ultimo < dif.hueco) {
        if (dif.minas && intensidad > 0.45 && !enBeat && rnd() < dif.minas * intensidad && t - ultimo > 0.2) {
          const lejos = carril < 2 ? 3 - ((rnd() * 2) | 0) : (rnd() * 2) | 0;
          notas.push({ t, x: CARRILES[lejos], y: FILAS[(rnd() * 3) | 0], tipo: 'mina' });
        }
        continue;
      }
      if (patron === 'zigzag') {
        carril = carril < 2 ? 2 + ((rnd() * 2) | 0) : (rnd() * 2) | 0;
        fila = rnd() < 0.7 ? 1 : (rnd() * 3) | 0;
      } else if (patron === 'barrido') {
        if (carril + sentido > 3 || carril + sentido < 0) sentido = -sentido;
        carril += sentido;
        fila = rnd() < 0.5 ? fila : (rnd() * 3) | 0;
      } else {
        let paso = ((rnd() * 2) | 0) + 1;
        if (rnd() < 0.5) paso = -paso;
        carril = Math.max(0, Math.min(3, carril + paso));
        fila = (rnd() * 3) | 0;
      }
      const oro = rnd() < 0.06;
      notas.push({ t, x: CARRILES[carril], y: FILAS[fila], tipo: oro ? 'oro' : 'gema' });
      if (!oro && (intensidad > 0.8 || (espadas > 1 && intensidad > 0.45)) && rnd() < dobles) {
        const otro = carril < 2 ? carril + 2 : carril - 2;
        notas.push({ t, x: CARRILES[otro], y: FILAS[(rnd() * 3) | 0], tipo: 'gema' });
      }
      ultimo = t;
    }
  }
  return notas.sort((a, b) => a.t - b.t);
}
