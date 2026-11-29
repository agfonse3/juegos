import { Partida } from '../../comun/partida.js?v=1';
import { Musica } from '../../corte/js/musica.js?v=1';
import { CANCIONES, cancionPorId, duracion } from '../../corte/js/canciones.js?v=1';
import { JuegoNave } from './juego.js?v=1';

const musica = new Musica();
const juego = new JuegoNave(document.getElementById('lienzo'), musica);
const prepararBase = juego.preparar.bind(juego);
juego.preparar = (opc) => prepararBase(opc, cancionPorId(opc.cancion));

new Partida({
  prefijo: 'rutaestelar-',
  juego,
  sonido: musica,
  opciones: [
    {
      id: 'cancion',
      titulo: 'Canción',
      porDefecto: 'ciudad',
      valores: CANCIONES.map((c) => ({ id: c.id, nombre: c.nombre, detalle: `${c.estilo} · ${c.bpm} BPM` })),
    },
    {
      id: 'dif',
      titulo: 'Dificultad',
      porDefecto: 'normal',
      valores: [
        { id: 'facil', nombre: 'Fácil', detalle: 'Aros lentos y sin asteroides' },
        { id: 'normal', nombre: 'Normal', detalle: 'Un aro por tiempo, algunos asteroides' },
        { id: 'dificil', nombre: 'Difícil', detalle: 'Rápido y con más asteroides' },
      ],
    },
  ],
  duracion: (o) => duracion(cancionPorId(o.cancion)) + 1.5,
  alEmpezar: (o) => musica.tocar(cancionPorId(o.cancion)),
  alTerminar: () => musica.detener(1),
});
