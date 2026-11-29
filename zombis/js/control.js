import { controlPistola } from '../../comun/control-pistola.js?v=1';

controlPistola({
  prefijo: 'zombis-',
  recarga: true,
  avisos: {
    menu: 'Esperando a que empiece la noche…',
    esperando: '¡Listo! Apunta al centro y toca CENTRAR',
    cuenta: '¡Prepárate! Ya vienen…',
    jugando: '¡Defiende la casa! 🧟',
  },
});
