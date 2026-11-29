import { Partida } from '../../comun/partida.js?v=1';
import { Sonido } from '../../comun/sonido.js?v=1';
import { JuegoCirco } from './juego.js?v=1';

const sonido = new Sonido();
const juego = new JuegoCirco(document.getElementById('lienzo'), sonido);

const MELODIA = [72, 71, 72, 76, 79, null, 76, null, 77, 76, 77, 81, 84, null, 81, null, 79, 78, 79, 83, 86, 84, 83, 81, 79, 77, 76, 74, 72, null, null, null];
const BAJO = [48, 55, 52, 55, 48, 55, 52, 55, 53, 60, 57, 60, 55, 62, 59, 62];

new Partida({
  prefijo: 'circo-',
  juego,
  sonido,
  qrColor: '#3a0a14',
  max: 6,
  opciones: [
    {
      id: 'dif',
      titulo: 'Velocidad',
      porDefecto: 'normal',
      valores: [
        { id: 'facil', nombre: 'Tranquila', detalle: 'Obstáculos separados' },
        { id: 'normal', nombre: 'Normal', detalle: 'Acelera poco a poco' },
        { id: 'dificil', nombre: 'Rápida', detalle: 'Para expertos del trapecio' },
      ],
    },
    {
      id: 'tiempo',
      titulo: 'Duración',
      porDefecto: 90,
      valores: [
        { id: 60, nombre: '1 minuto' },
        { id: 90, nombre: '1:30' },
        { id: 120, nombre: '2 minutos' },
      ],
    },
  ],
  duracion: (o) => Number(o.tiempo),
  alEmpezar: () => sonido.musica({ bpm: 150, melodia: MELODIA, bajo: BAJO, timbre: 'square', vol: 0.03 }),
  alTerminar: () => sonido.detenerMusica(),
});
