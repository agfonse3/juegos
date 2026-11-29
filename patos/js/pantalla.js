import { Partida } from '../../comun/partida.js?v=1';
import { Sonido } from '../../comun/sonido.js?v=1';
import { JuegoPatos } from './juego.js?v=1';

const sonido = new Sonido();
const juego = new JuegoPatos(document.getElementById('lienzo'), sonido);

const MELODIA = [72, null, 76, 79, 76, null, 72, 74, 76, null, 74, 72, 69, null, 67, null, 72, null, 76, 79, 81, 79, 76, 74, 72, 74, 76, 72, 74, null, null, null];
const BAJO = [48, null, 55, null, 48, null, 55, null, 45, null, 52, null, 43, null, 50, null];

new Partida({
  prefijo: 'tiropato-',
  juego,
  sonido,
  qrColor: '#0e3a5c',
  opciones: [
    {
      id: 'dif',
      titulo: 'Dificultad',
      porDefecto: 'normal',
      valores: [
        { id: 'facil', nombre: 'Fácil', detalle: 'Patos lentos' },
        { id: 'normal', nombre: 'Normal', detalle: 'Patos rápidos de vez en cuando' },
        { id: 'dificil', nombre: 'Difícil', detalle: 'Muchos patos y muy veloces' },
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
        { id: 180, nombre: '3 minutos' },
      ],
    },
  ],
  duracion: (o) => Number(o.tiempo),
  alEmpezar: () => sonido.musica({ bpm: 132, melodia: MELODIA, bajo: BAJO, timbre: 'triangle', vol: 0.045 }),
  alTerminar: () => sonido.detenerMusica(),
});
