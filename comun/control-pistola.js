import { AppControl } from './control-app.js?v=1';
import { guardado } from './cargar.js?v=1';

const $ = (id) => document.getElementById(id);

export function controlPistola({ prefijo, avisos = {}, recarga = false }) {
  const app = new AppControl({ prefijo, avisos, rangoX: 28, rangoY: 20 });
  let modoDedo = guardado.leer(prefijo + 'modo') === 'dedo';
  let dedo = { x: 0, y: 0 };
  let autoDedo = false;
  let apuntandoAbajo = false;

  function textos() {
    app.modoDedo = modoDedo;
    $('modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
    $('zonaTitulo').textContent = modoDedo ? '✋ APUNTA CON EL DEDO' : '🎯 CENTRAR';
    $('zonaAyuda').textContent = modoDedo
      ? 'Arrastra el dedo para mover la mira'
      : 'Apunta el celular al centro de la pantalla y toca aquí';
  }

  function valor() {
    return modoDedo ? dedo : app.apuntador.valor();
  }

  function posicionDedo(e) {
    const r = $('zona').getBoundingClientRect();
    dedo = {
      x: (((e.clientX - r.left) / r.width) * 2 - 1) * 1.15,
      y: -(((e.clientY - r.top) / r.height) * 2 - 1) * 1.15,
    };
  }

  function disparar() {
    if (!app.control.conectado) return;
    const v = valor();
    app.enviar({ t: 'disparo', x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000 });
    app.vib(25);
    app.efecto($('disparo'), 'destello');
  }

  function recargar() {
    if (!recarga || !app.control.conectado) return;
    app.enviar({ t: 'recargar' });
  }

  const zona = $('zona');
  zona.addEventListener('pointerdown', (e) => {
    if (modoDedo) {
      zona.setPointerCapture(e.pointerId);
      posicionDedo(e);
      return;
    }
    if (app.pidePermiso && !app.hayySensor()) {
      $('permisoBtn').click();
      return;
    }
    app.apuntador.centrar();
    app.vib(15);
    app.toast('🎯 Centrado');
  });
  zona.addEventListener('pointermove', (e) => {
    if (modoDedo && e.buttons) posicionDedo(e);
  });

  $('disparo').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    disparar();
  });
  if (recarga) $('recargarBtn').addEventListener('click', recargar);

  $('modoBtn').addEventListener('click', () => {
    modoDedo = !modoDedo;
    guardado.escribir(prefijo + 'modo', modoDedo ? 'dedo' : 'sensor');
    if (!modoDedo) app.apuntador.centrar();
    textos();
  });

  app.on('cuadro', () => {
    const v = valor();
    const mira = $('puntoMira');
    mira.style.left = 50 + (v.x / 1.5) * 46 + '%';
    mira.style.top = 50 - (v.y / 1.5) * 46 + '%';
    app.enviarPosicion(v);
    if (recarga && !modoDedo && app.apuntador.hay) {
      if (v.y < -1.2 && !apuntandoAbajo) {
        apuntandoAbajo = true;
        recargar();
      } else if (v.y > -0.8) {
        apuntandoAbajo = false;
      }
    }
    if (!modoDedo && !autoDedo && app.sinSensor()) {
      autoDedo = true;
      modoDedo = true;
      textos();
      app.toast(window.isSecureContext ? 'No detecto el sensor: usa el dedo' : 'El sensor necesita https: usa el dedo');
    }
  });

  app.on('mensaje', (msg) => {
    if (msg.t === 'estado' && msg.estado === 'jugando' && recarga) {
      $('balas').textContent = '●'.repeat(8);
      $('balas').classList.remove('vacio');
    }
    if (msg.t !== 'fx') return;
    if (typeof msg.balas === 'number' && $('balas')) {
      $('balas').textContent = msg.balas > 0 ? '●'.repeat(msg.balas) : 'SIN BALAS';
      $('balas').classList.toggle('vacio', msg.balas === 0);
    }
    if (msg.k === 'acierto') app.vib(msg.grande ? [30, 30, 60] : 40);
    else if (msg.k === 'vacio') {
      app.vib([10, 30, 10]);
      app.toast(recarga ? '¡Recarga! Apunta al piso ⬇' : 'Espera…');
    } else if (msg.k === 'recarga') {
      app.vib([15, 40, 15]);
      app.toast('🔄 Recargado');
    } else if (msg.k === 'dano') {
      app.vib([120, 60, 120]);
      app.efecto($('pControl'), 'sacudida');
    }
  });

  textos();
  app.arrancar();
  return app;
}
