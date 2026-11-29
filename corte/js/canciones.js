export const CANCIONES = [
  {
    id: 'pulso',
    nombre: 'Pulso Inicial',
    estilo: 'Techno suave',
    bpm: 118,
    raiz: 45,
    colores: ['#2de2ff', '#7a5cff'],
    acordes: [[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']],
    patrones: {
      bombo: 'x...x...x...x...',
      hat: '..x...x...x...x.',
      bajo: '..x...x...x...x.',
      arp: '0.1.2.1.0.1.2.3.',
      stab: '................',
    },
    estructura: [['intro', 8], ['sube', 8], ['drop', 16], ['pausa', 8], ['sube', 4], ['drop', 16], ['final', 4]],
  },
  {
    id: 'ciudad',
    nombre: 'Ciudad Neón',
    estilo: 'Techno',
    bpm: 128,
    raiz: 42,
    colores: ['#ff2fd6', '#21f0ff'],
    acordes: [[0, 'm'], [0, 'm'], [8, 'M'], [10, 'M']],
    patrones: {
      bombo: 'x...x...x...x...',
      hat: 'x.x.x.x.x.x.x.x.',
      bajo: '.xxx.xxx.xxx.xxo',
      arp: '02.10.2120.31.2.',
      stab: 'x..x..x...x..x..',
    },
    estructura: [['intro', 8], ['sube', 8], ['drop', 16], ['pausa', 8], ['sube', 4], ['drop', 16], ['final', 4]],
  },
  {
    id: 'turbo',
    nombre: 'Hipervelocidad',
    estilo: 'Techno rápido',
    bpm: 140,
    raiz: 38,
    colores: ['#ffd400', '#ff3b6b'],
    acordes: [[0, 'm'], [10, 'M'], [8, 'M'], [7, 'm']],
    patrones: {
      bombo: 'x...x...x...x..x',
      hat: 'xxx.xxx.xxx.xxxx',
      bajo: '.x.x.xxx.x.x.xox',
      arp: '0123210302130123',
      stab: 'x.x...x.x.x...x.',
    },
    estructura: [['intro', 8], ['sube', 8], ['drop', 16], ['pausa', 8], ['sube', 8], ['drop', 16], ['final', 4]],
  },
];

export const DIFICULTADES = {
  facil: { id: 'facil', nombre: 'Fácil', detalle: 'Más lento y sin minas', viaje: 2.4, densidad: 0.45, hueco: 0.85, minas: 0, dobles: 0, medios: 0 },
  normal: { id: 'normal', nombre: 'Normal', detalle: 'Ritmo constante, pocas minas', viaje: 1.9, densidad: 0.75, hueco: 0.42, minas: 0.07, dobles: 0.05, medios: 0.15 },
  dificil: { id: 'dificil', nombre: 'Difícil', detalle: 'Rápido, con minas y dobles', viaje: 1.5, densidad: 0.95, hueco: 0.27, minas: 0.12, dobles: 0.16, medios: 0.35 },
};

export const cancionPorId = (id) => CANCIONES.find((c) => c.id === id) || CANCIONES[1];

export function compases(cancion) {
  const lista = [];
  for (const [seccion, n] of cancion.estructura) {
    for (let i = 0; i < n; i++) lista.push({ seccion, i, n });
  }
  return lista;
}

export const duracionCompas = (cancion) => (60 / cancion.bpm) * 4;
export const duracion = (cancion) => compases(cancion).length * duracionCompas(cancion);
export const primerDrop = (cancion) => compases(cancion).findIndex((c) => c.seccion === 'drop');
