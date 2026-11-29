import { Partida } from '../../comun/partida.js?v=1';
import { Sonido } from '../../comun/sonido.js?v=1';
import { JuegoZombis } from './juego.js?v=1';

const sonido = new Sonido();
const juego = new JuegoZombis(document.getElementById('lienzo'), sonido);

const MELODIA = [57, null, 60, null, 64, null, 63, null, 57, null, 60, null, 65, 64, 63, null, 57, null, 60, null, 64, null, 67, null, 66, null, 63, null, 60, null, null, null];
const BAJO = [33, null, 33, null, 33, null, 36, null, 31, null, 31, null, 32, null, 32, null];

new Partida({
  prefijo: 'zombis-',
  juego,
  sonido,
  qrColor: '#1a0f2b',
  opciones: [
    {
      id: 'dif',
      titulo: 'Dificultad',
      porDefecto: 'normal',
      valores: [
        { id: 'facil', nombre: 'Fácil', detalle: 'Zombis lentos y pocos' },
        { id: 'normal', nombre: 'Normal', detalle: 'Aparecen corredores y grandotes' },
        { id: 'dificil', nombre: 'Difícil', detalle: 'Hordas rápidas' },
      ],
    },
    {
      id: 'tiempo',
      titulo: 'Duración',
      porDefecto: 120,
      valores: [
        { id: 90, nombre: '1:30' },
        { id: 120, nombre: '2 minutos' },
        { id: 180, nombre: '3 minutos' },
        { id: 0, nombre: 'Hasta que caiga la casa', detalle: 'Sobrevive todo lo que puedas' },
      ],
    },
  ],
  duracion: (o) => Number(o.tiempo) || null,
  alEmpezar: () => sonido.musica({ bpm: 104, melodia: MELODIA, bajo: BAJO, timbre: 'sawtooth', vol: 0.025, bombo: true }),
  alTerminar: () => sonido.detenerMusica(),
});
