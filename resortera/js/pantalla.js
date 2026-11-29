import { Partida } from '../../comun/partida.js?v=1';
import { Sonido } from '../../comun/sonido.js?v=1';
import { JuegoResortera } from './juego.js?v=1';

const sonido = new Sonido();
const juego = new JuegoResortera(document.getElementById('lienzo'), sonido);

const MELODIA = [67, 71, 74, null, 72, 71, 69, null, 67, 69, 71, 72, 74, null, null, null, 76, 74, 72, null, 71, 69, 67, null, 69, 71, 69, 67, 66, null, 67, null];
const BAJO = [43, null, 50, null, 48, null, 50, null, 43, null, 50, null, 45, null, 50, null];

new Partida({
  prefijo: 'resortera-',
  juego,
  sonido,
  qrColor: '#24406b',
  opciones: [
    {
      id: 'tiempo',
      titulo: 'Duración',
      porDefecto: 120,
      valores: [
        { id: 90, nombre: '1:30' },
        { id: 120, nombre: '2 minutos' },
        { id: 180, nombre: '3 minutos' },
        { id: 300, nombre: '5 minutos' },
      ],
    },
  ],
  duracion: (o) => Number(o.tiempo),
  alEmpezar: () => sonido.musica({ bpm: 120, melodia: MELODIA, bajo: BAJO, timbre: 'triangle', vol: 0.04 }),
  alTerminar: () => sonido.detenerMusica(),
});
