import { guardado } from './cargar.js?v=4';

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

function html(el, texto) {
  el.innerHTML = texto;
  const q = (sel) => el.querySelector(sel);
  return q;
}

function suscribir(app, lista) {
  return () => lista.forEach((quitar) => quitar());
}

function zonaApuntar(q, app, { clave, titulo = '🎯 CENTRAR', ayuda = 'Apunta el celular al centro de la pantalla y toca aquí', tituloDedo = '✋ MODO DEDO', ayudaDedo = 'Arrastra el dedo para apuntar' }) {
  const zona = q('.zona');
  const modoBtn = q('.modoBtn');
  let modoDedo = guardado.leer('modo-' + clave) === 'dedo';
  let auto = false;
  let dedo = { x: 0, y: 0 };
  const textos = () => {
    app.modoDedo = modoDedo;
    q('.zona b').textContent = modoDedo ? tituloDedo : titulo;
    q('.zona small').textContent = modoDedo ? ayudaDedo : ayuda;
    if (modoBtn) modoBtn.textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
  };
  const mover = (e) => {
    const r = zona.getBoundingClientRect();
    dedo = { x: (((e.clientX - r.left) / r.width) * 2 - 1) * 1.15, y: -(((e.clientY - r.top) / r.height) * 2 - 1) * 1.15 };
  };
  zona.addEventListener('pointerdown', (e) => {
    if (modoDedo) {
      zona.setPointerCapture(e.pointerId);
      mover(e);
      return;
    }
    if (app.pidePermiso && !app.hayySensor()) {
      app.pedirSensor();
      return;
    }
    app.apuntador.centrar();
    app.vib(15);
    app.toast('🎯 Centrado');
  });
  zona.addEventListener('pointermove', (e) => modoDedo && e.buttons && mover(e));
  if (modoBtn)
    modoBtn.addEventListener('click', () => {
      modoDedo = !modoDedo;
      guardado.escribir('modo-' + clave, modoDedo ? 'dedo' : 'sensor');
      if (!modoDedo) app.apuntador.centrar();
      textos();
    });
  textos();
  return {
    valor() {
      const v = modoDedo ? dedo : app.apuntador.valor();
      const mira = q('.mira i');
      mira.style.left = 50 + (v.x / 1.5) * 46 + '%';
      mira.style.top = 50 - (v.y / 1.5) * 46 + '%';
      if (!modoDedo && !auto && app.sinSensor()) {
        auto = true;
        modoDedo = true;
        textos();
        app.toast(window.isSecureContext ? 'No detecto el sensor: usa el dedo' : 'El sensor necesita https: usa el dedo');
      }
      return v;
    },
    get dedo() {
      return modoDedo;
    },
  };
}

const ZONA = '<div class="zona"><div class="mira"><i></i></div><div class="texto-zona"><b></b><small></small></div></div>';

function detectorGolpe(app, alGolpe, umbral = 13, pausa = 450, inmediato = false) {
  let pico = 0;
  let desde = 0;
  let ultimo = 0;
  app.movimiento.alCambiar = (a) => {
    const ahora = performance.now();
    const m = Math.hypot(a.x, a.y, a.z);
    // inmediato: cuenta en cuanto pasa el umbral (para juegos donde importa el momento exacto)
    if (inmediato) {
      if (m > umbral && ahora - ultimo > pausa) {
        ultimo = ahora;
        alGolpe(limitar((m - umbral) / 22, 0, 1) * 0.7 + 0.3);
      }
      return;
    }
    if (desde) {
      pico = Math.max(pico, m);
      if (ahora - desde > 120) {
        alGolpe(limitar((pico - umbral) / 22, 0, 1) * 0.7 + 0.3);
        desde = 0;
        ultimo = ahora;
      }
    } else if (m > umbral && ahora - ultimo > pausa) {
      desde = ahora;
      pico = m;
    }
  };
}

export const MANDOS = {
  apuntar(el, app, cfg) {
    const q = html(el, `${ZONA}<div class="herramientas"><button class="boton modoBtn"></button></div>`);
    const z = zonaApuntar(q, app, { clave: cfg.clave || 'apuntar', ...cfg });
    const fuera = [
      app.on('cuadro', () => app.enviarPosicion(z.valor())),
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'malo') {
          app.vib([90, 40, 90]);
          app.efecto(document.body, 'sacudida');
        } else if (m.k === 'bueno') {
          app.vib(18);
          app.efecto(q('.zona'), 'destello');
        }
      }),
    ];
    return { fin: suscribir(app, fuera) };
  },

  pistola(el, app, cfg) {
    const q = html(
      el,
      `${ZONA}<p class="balas"></p>
      <button class="gatillo">${cfg.boton || '💥 ¡DISPARA!'}</button>
      <div class="herramientas"><button class="boton modoBtn"></button>${cfg.recarga ? '<button class="boton recargaBtn">🔄 Recargar</button>' : ''}</div>`,
    );
    const z = zonaApuntar(q, app, { clave: cfg.clave || 'pistola' });
    let abajo = false;
    let ultimo = 0;
    const disparar = () => {
      if (!app.control.conectado || performance.now() - ultimo < 120) return;
      ultimo = performance.now();
      const v = z.valor();
      app.enviar({ t: 'disparo', x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000 });
      app.vib(25);
      app.efecto(q('.gatillo'), 'destello');
    };
    const gatillo = q('.gatillo');
    gatillo.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (cfg.mantener) {
        gatillo.setPointerCapture(e.pointerId);
        app.enviar({ t: 'gatillo', on: true });
        app.vib(15);
      } else disparar();
    });
    if (cfg.mantener) {
      const soltar = () => app.enviar({ t: 'gatillo', on: false });
      gatillo.addEventListener('pointerup', soltar);
      gatillo.addEventListener('pointercancel', soltar);
    }
    if (cfg.recarga) q('.recargaBtn').addEventListener('click', () => app.enviar({ t: 'recargar' }));
    if (cfg.gesto) detectorGolpe(app, () => disparar(), 14);
    const balas = (n) => {
      const b = q('.balas');
      b.textContent = n > 0 ? '●'.repeat(n) : 'SIN BALAS · apunta al piso';
      b.classList.toggle('vacio', n === 0);
    };
    if (cfg.recarga) balas(cfg.recarga);
    const fuera = [
      app.on('cuadro', () => {
        const v = z.valor();
        app.enviarPosicion(v);
        if (cfg.recarga && !z.dedo && app.apuntador.hay) {
          if (v.y < -1.2 && !abajo) {
            abajo = true;
            app.enviar({ t: 'recargar' });
          } else if (v.y > -0.8) abajo = false;
        }
      }),
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (typeof m.balas === 'number' && cfg.recarga) balas(m.balas);
        if (m.k === 'acierto') app.vib(m.grande ? [30, 30, 60] : 40);
        else if (m.k === 'vacio') {
          app.vib([10, 30, 10]);
          app.toast('¡Recarga! Apunta al piso ⬇');
        } else if (m.k === 'recarga') {
          app.vib([15, 40, 15]);
          app.toast('🔄 Recargado');
        } else if (m.k === 'dano' || m.k === 'malo') {
          app.vib([120, 60, 120]);
          app.efecto(document.body, 'sacudida');
        }
      }),
    ];
    return { fin: () => { suscribir(app, fuera)(); app.movimiento.alCambiar = null; } };
  },

  resortera(el, app) {
    const q = html(
      el,
      `<div class="zona resortera-zona"><div class="medidor"><i></i></div><div class="angulo"><i></i></div>
       <div class="texto-zona"><b></b><small></small></div></div>
       <div class="herramientas"><button class="boton modoBtn"></button></div>`,
    );
    const zona = q('.zona');
    let modoDedo = guardado.leer('modo-resortera') === 'dedo';
    let auto = false;
    let estado = 'libre';
    let desde = 0;
    let tension = 0;
    let ang = 40;
    let enviado = 0;
    let nivelAviso = 0;
    let arrastre = null;
    const textos = () => {
      app.modoDedo = modoDedo;
      q('.modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
      q('.zona b').textContent = modoDedo ? '✋ JALA Y SUELTA' : '⬅ JALA · LANZA ➡';
      q('.zona small').textContent = modoDedo
        ? 'Arrastra hacia abajo y a la izquierda, y suelta'
        : 'Inclina para la altura. Jala hacia ti y empuja hacia la pantalla. Toca para centrar.';
    };
    const lanzar = (f) => {
      app.enviar({ t: 'lanza', ang: Math.round(ang), fuerza: Math.round(f * 100) / 100 });
      app.vib([30, 20, 60]);
      app.efecto(zona, 'destello');
      estado = 'espera';
      desde = performance.now();
      tension = 0;
    };
    app.movimiento.alCambiar = (a) => {
      if (modoDedo || !app.control.conectado || app.estado !== 'jugando') return;
      const ahora = performance.now();
      if (estado === 'libre' && a.y < -6) {
        estado = 'tenso';
        desde = ahora;
        nivelAviso = 0;
        app.vib(20);
      } else if (estado === 'tenso' && ahora - desde > 400 && a.y > 7) {
        lanzar(Math.max(tension, 0.35 + Math.min(0.3, (a.y - 7) / 30)));
      }
    };
    zona.addEventListener('pointerdown', (e) => {
      if (modoDedo) {
        zona.setPointerCapture(e.pointerId);
        arrastre = { x: e.clientX, y: e.clientY };
        estado = 'tenso';
        return;
      }
      if (app.pidePermiso && !app.hayySensor()) return app.pedirSensor();
      app.apuntador.centrar();
      app.toast('🎯 Centrado');
    });
    zona.addEventListener('pointermove', (e) => {
      if (!modoDedo || !arrastre) return;
      const r = zona.getBoundingClientRect();
      const px = arrastre.x - e.clientX;
      const py = arrastre.y - e.clientY;
      tension = Math.min(1, Math.hypot(px, py) / (r.height * 0.5));
      if (tension > 0.1) ang = limitar((Math.atan2(-py, px) * 180) / Math.PI, 0, 85);
    });
    const soltar = () => {
      if (!modoDedo || !arrastre) return;
      arrastre = null;
      if (tension > 0.15) lanzar(tension);
      else {
        estado = 'libre';
        tension = 0;
      }
    };
    zona.addEventListener('pointerup', soltar);
    zona.addEventListener('pointercancel', soltar);
    q('.modoBtn').addEventListener('click', () => {
      modoDedo = !modoDedo;
      guardado.escribir('modo-resortera', modoDedo ? 'dedo' : 'sensor');
      estado = 'libre';
      tension = 0;
      textos();
    });
    textos();
    const fuera = [
      app.on('cuadro', () => {
        const ahora = performance.now();
        if (!modoDedo) {
          ang = limitar(40 + app.apuntador.valor().y * 45, 5, 80);
          if (estado === 'tenso') {
            tension = Math.min(1, 0.35 + ((ahora - desde) / 1000) * 0.65);
            const n = Math.floor(tension * 4);
            if (n > nivelAviso) {
              nivelAviso = n;
              app.vib(10 + n * 5);
            }
            if (ahora - desde > 5000) {
              estado = 'libre';
              tension = 0;
            }
          }
          if (!auto && app.sinSensor()) {
            auto = true;
            modoDedo = true;
            textos();
          }
        }
        if (estado === 'espera' && ahora - desde > 600) estado = 'libre';
        q('.medidor i').style.width = Math.round(tension * 100) + '%';
        q('.angulo i').style.transform = `rotate(${-ang}deg)`;
        if (app.control.conectado && ahora - enviado > 60) {
          enviado = ahora;
          app.enviar({ t: 'apunta', ang: Math.round(ang), tension: Math.round(tension * 100) / 100 });
        }
      }),
      app.on('mensaje', (m) => {
        if (m.t === 'fx' && m.k === 'robot') {
          app.vib([40, 40, 80]);
          app.toast('🤖 ¡Derribado!');
        }
      }),
    ];
    return { fin: () => { suscribir(app, fuera)(); app.movimiento.alCambiar = null; } };
  },

  salto(el, app, cfg) {
    const q = html(
      el,
      `<button class="gatillo salto">${cfg.boton || '⬆ ¡SALTA!'}<small>o levanta el celular de golpe</small></button>
       <div class="herramientas"><button class="boton gestoBtn"></button></div>`,
    );
    let gesto = guardado.leer('gesto-salto') !== 'no';
    let ultimo = 0;
    let g = null;
    const saltar = () => {
      const ahora = performance.now();
      if (!app.control.conectado || ahora - ultimo < 250) return;
      ultimo = ahora;
      app.enviar({ t: 'salto' });
      app.vib(20);
      app.efecto(q('.salto'), 'destello');
    };
    const textos = () => (q('.gestoBtn').textContent = gesto ? '📱 Gesto: sí' : '📱 Gesto: no');
    let lecturas = 0;
    let avisado = false;
    const desde = performance.now();
    const movimiento = (e) => {
      const ag = e.accelerationIncludingGravity;
      const lin = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
      if ((!ag || ag.x == null) && !lin) return;
      lecturas++;
      let a = lin;
      let arriba = 0;
      if (ag && ag.x != null) {
        if (!g) g = { x: ag.x, y: ag.y, z: ag.z };
        g.x += (ag.x - g.x) * 0.08;
        g.y += (ag.y - g.y) * 0.08;
        g.z += (ag.z - g.z) * 0.08;
        if (!a) a = { x: ag.x - g.x, y: ag.y - g.y, z: ag.z - g.z };
        const n = Math.hypot(g.x, g.y, g.z) || 1;
        // cuánto sube el celular (la gravedad medida apunta hacia arriba)
        arriba = (a.x * g.x + a.y * g.y + a.z * g.z) / n;
      }
      if (!gesto || app.estado !== 'jugando') return;
      const fuerza = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      // basta con levantarlo de golpe; un tirón fuerte en cualquier dirección también sirve
      if ((arriba > 3.2 || fuerza > 9) && performance.now() - ultimo > 380) saltar();
    };
    window.addEventListener('devicemotion', movimiento);
    q('.salto').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (gesto && !lecturas && app.pidePermiso) app.pedirSensor();
      saltar();
    });
    q('.gestoBtn').addEventListener('click', () => {
      gesto = !gesto;
      guardado.escribir('gesto-salto', gesto ? 'si' : 'no');
      textos();
    });
    textos();
    const fuera = [
      app.on('cuadro', () => {
        if (!avisado && gesto && !lecturas && app.control.unido && performance.now() - desde > 3000) {
          avisado = true;
          q('.salto small').textContent = window.isSecureContext ? 'sensor sin permiso: toca aquí' : 'el sensor necesita https: toca aquí';
          app.toast(app.pidePermiso ? 'Toca el botón para activar el sensor' : 'No detecto el sensor: toca el botón');
        } else if (avisado && lecturas) {
          avisado = false;
          q('.salto small').textContent = 'o levanta el celular de golpe';
        }
      }),
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'caida' || m.k === 'malo') {
          app.vib([100, 50, 100]);
          app.efecto(document.body, 'sacudida');
        } else if (m.k === 'aro' || m.k === 'bueno') app.vib(35);
      }),
    ];
    return { fin: () => { suscribir(app, fuera)(); window.removeEventListener('devicemotion', movimiento); } };
  },

  golpe(el, app, cfg) {
    const q = html(
      el,
      `${cfg.apuntar ? ZONA : `<div class="zona swing"><div class="texto-zona"><b>${cfg.titulo || '💪 ¡MUEVE EL CELULAR!'}</b><small>${cfg.ayuda || ''}</small></div></div>`}
       <button class="gatillo golpeBtn">${cfg.boton || '💥 ¡GOLPE!'}<small>o haz el movimiento con el celular</small></button>
       ${cfg.extra ? `<button class="gatillo extraBtn">${cfg.extra.texto}</button>` : ''}
       ${cfg.apuntar ? '<div class="herramientas"><button class="boton modoBtn"></button></div>' : ''}`,
    );
    const z = cfg.apuntar ? zonaApuntar(q, app, { clave: cfg.clave || 'golpe' }) : null;
    // guarda hacia dónde apuntaba el celular justo antes del movimiento:
    // al dar el golpe la mira se mueve y elegiría otro lugar
    const historia = [];
    let golpeT = -1e9;
    const antes = (ms) => {
      const limite = performance.now() - ms;
      for (let i = historia.length - 1; i >= 0; i--) if (historia[i].t <= limite) return historia[i].v;
      return historia.length ? historia[0].v : z.valor();
    };
    const golpe = (fuerza, conSensor) => {
      if (!app.control.conectado) return;
      const v = z ? (conSensor && !z.dedo ? antes(260) : z.valor()) : { x: 0, y: 0 };
      if (conSensor) golpeT = performance.now();
      app.enviar({ t: 'golpe', fuerza: Math.round(fuerza * 100) / 100, x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000 });
      app.vib(30);
      app.efecto(q('.golpeBtn'), 'destello');
    };
    detectorGolpe(app, (f) => golpe(f, true), cfg.umbral || 13, cfg.pausa || 450, !!cfg.inmediato);
    q('.golpeBtn').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      golpe(0.7);
    });
    if (cfg.extra)
      q('.extraBtn').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        app.enviar({ t: 'boton', id: cfg.extra.id });
        app.vib(12);
        app.efecto(q('.extraBtn'), 'destello');
      });
    const fuera = [
      app.on('cuadro', () => {
        if (!z) return;
        const v = z.valor();
        historia.push({ t: performance.now(), v: { x: v.x, y: v.y } });
        while (historia.length > 40) historia.shift();
        // mientras dura el golpe se sigue enviando la mira de antes, para que no brinque
        app.enviarPosicion(performance.now() - golpeT < 350 ? antes(260) : v);
      }),
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'bueno') app.vib(m.fuerte ? [40, 30, 80] : 35);
        else if (m.k === 'malo') {
          app.vib([100, 50, 100]);
          app.efecto(document.body, 'sacudida');
        } else if (m.k === 'pica') {
          app.vib([60, 60, 60, 60, 60]);
          app.toast('🐟 ¡Picó! Jala hacia arriba');
        } else if (m.k === 'aviso' && m.texto) app.toast(m.texto);
      }),
    ];
    return { fin: () => { suscribir(app, fuera)(); app.movimiento.alCambiar = null; } };
  },

  // cruceta: flechas, botón del centro y una zona para deslizar el dedo.
  // Manda {t:'dir', d:'izq'|'der'|'arr'|'aba'} y {t:'boton', id} para el centro.
  // Con cfg.repetir, mantener una flecha la repite (para mover bloques rápido).
  cruceta(el, app, cfg) {
    const centro = cfg.centro || null;
    const q = html(
      el,
      `<div class="zona deslizar"><div class="texto-zona"><b>${cfg.titulo || '👆 DESLIZA EL DEDO'}</b><small>${cfg.ayuda || 'Desliza hacia donde quieras ir'}</small></div></div>
       <div class="cruceta">
         <button data-d="arr" class="fl arr">${cfg.arriba || '▲'}</button>
         <button data-d="izq" class="fl izq">◀</button>
         ${centro ? `<button class="centro">${centro.texto}</button>` : '<span></span>'}
         <button data-d="der" class="fl der">▶</button>
         <button data-d="aba" class="fl aba">▼</button>
       </div>`,
    );
    const mandar = (d) => {
      if (!app.control.conectado) return;
      app.enviar({ t: 'dir', d });
      app.vib(8);
    };
    const accion = () => {
      if (!centro || !app.control.conectado) return;
      app.enviar({ t: 'boton', id: centro.id });
      app.vib(18);
      app.efecto(q('.centro'), 'destello');
    };
    // flechas (con repetición al mantener)
    let repetidor = null;
    const soltar = () => {
      clearTimeout(repetidor);
      clearInterval(repetidor);
      repetidor = null;
    };
    for (const b of q('.cruceta').querySelectorAll('[data-d]')) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        mandar(b.dataset.d);
        app.efecto(b, 'destello');
        soltar();
        if (cfg.repetir && (cfg.repetir === true || cfg.repetir.includes(b.dataset.d)))
          repetidor = setTimeout(() => (repetidor = setInterval(() => mandar(b.dataset.d), 75)), 220);
      });
      b.addEventListener('pointerup', soltar);
      b.addEventListener('pointercancel', soltar);
    }
    if (centro)
      q('.centro').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        accion();
      });
    // deslizar: cada tramo de dedo es un paso; un toque corto es el botón del centro
    const zona = q('.zona');
    let toque = null;
    zona.addEventListener('pointerdown', (e) => {
      zona.setPointerCapture(e.pointerId);
      toque = { x: e.clientX, y: e.clientY, t: performance.now(), movio: false };
    });
    zona.addEventListener('pointermove', (e) => {
      if (!toque) return;
      const paso = cfg.paso || 38;
      const dx = e.clientX - toque.x;
      const dy = e.clientY - toque.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < paso) return;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'der' : 'izq') : dy > 0 ? 'aba' : 'arr';
      // en modo "arrastrar" cada tramo cuenta (menos hacia arriba); si no, solo el primero
      if (!toque.movio || (cfg.arrastrar && d !== 'arr')) mandar(d);
      toque.movio = true;
      toque.x = e.clientX;
      toque.y = e.clientY;
    });
    const fin = () => {
      // un toque corto: la flecha de cfg.toque (p. ej. girar) o el botón del centro
      if (toque && !toque.movio && performance.now() - toque.t < 300) {
        if (cfg.toque) mandar(cfg.toque);
        else accion();
      }
      toque = null;
    };
    zona.addEventListener('pointerup', fin);
    zona.addEventListener('pointercancel', () => (toque = null));
    // en la computadora también funcionan las flechas del teclado
    const teclas = { ArrowLeft: 'izq', ArrowRight: 'der', ArrowUp: 'arr', ArrowDown: 'aba' };
    const teclado = (e) => {
      if (teclas[e.key]) mandar(teclas[e.key]);
      else if (e.key === ' ') accion();
    };
    window.addEventListener('keydown', teclado);
    const fuera = [
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'bueno') app.vib(m.fuerte ? [30, 30, 70] : 20);
        else if (m.k === 'malo') {
          app.vib([90, 50, 90]);
          app.efecto(document.body, 'sacudida');
        } else if (m.k === 'aviso' && m.texto) app.toast(m.texto);
      }),
    ];
    return {
      fin: () => {
        suscribir(app, fuera)();
        soltar();
        window.removeEventListener('keydown', teclado);
      },
    };
  },

  // tres tambores: se elige girando la muñeca (izquierda / plano / derecha)
  // y se golpea bajando el celular de golpe; también se pueden tocar los botones
  tambor(el, app, cfg) {
    const nombres = cfg.tambores || [
      { color: '#e84a3c', texto: 'IZQ' },
      { color: '#f2a516', texto: 'CENTRO' },
      { color: '#2f6fd6', texto: 'DER' },
    ];
    const q = html(
      el,
      `<div class="zona tambor-guia"><div class="texto-zona"><b></b><small></small></div><div class="giro"><i></i></div></div>
       <div class="pads">${nombres.map((t, i) => `<button data-i="${i}" style="--b:${t.color}">🥁<small>${t.texto}</small></button>`).join('')}</div>
       <div class="herramientas"><button class="boton centrarBtn">🎯 Centrar</button><button class="boton gestoBtn"></button></div>`,
    );
    const pads = [...q('.pads').children];
    let gesto = guardado.leer('gesto-tambor') !== 'no';
    let base = Number(guardado.leer('base-tambor')) || 0;
    let giro = null;
    let elegido = 1;
    let armado = true;
    let ultimo = 0;
    const historia = [];
    const textos = () => {
      app.modoDedo = !gesto;
      q('.gestoBtn').textContent = gesto ? '📱 Sensor: sí' : '📱 Sensor: no';
      q('.zona b').textContent = gesto ? '⟲ GIRA LA MUÑECA · BAJA DE GOLPE ⟳' : '👆 TOCA LOS TAMBORES';
      q('.zona small').textContent = gesto
        ? 'Inclínalo a la izquierda, plano o a la derecha para elegir tambor, y golpea hacia abajo como con una baqueta'
        : 'Toca el tambor del color de la nota cuando llegue';
    };
    const inclinacion = (e) => {
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      if (ang === 90) return e.beta;
      if (ang === 270 || ang === -90) return -e.beta;
      return e.gamma;
    };
    const orientacion = (e) => {
      if (e.gamma == null) return;
      giro = inclinacion(e);
      const d = giro - base;
      // con un margen para que no salte entre dos tambores
      if (elegido === 1) elegido = d < -16 ? 0 : d > 16 ? 2 : 1;
      else if (elegido === 0 && d > -10) elegido = d > 16 ? 2 : 1;
      else if (elegido === 2 && d < 10) elegido = d < -16 ? 0 : 1;
    };
    window.addEventListener('deviceorientation', orientacion);
    const antes = (ms) => {
      const limite = performance.now() - ms;
      for (let i = historia.length - 1; i >= 0; i--) if (historia[i].t <= limite) return historia[i].i;
      return historia.length ? historia[0].i : elegido;
    };
    const golpe = (i, fuerza) => {
      if (!app.control.conectado) return;
      ultimo = performance.now();
      app.enviar({ t: 'golpe', tambor: i, x: i - 1, y: 0, fuerza: Math.round(fuerza * 100) / 100 });
      app.vib(25);
      app.efecto(pads[i], 'destello');
    };
    // el golpe cuenta en cuanto el movimiento pasa el umbral (sin esperar al pico),
    // y se vuelve a armar cuando el celular se calma
    const umbral = cfg.umbral || 11;
    app.movimiento.alCambiar = (a) => {
      if (!gesto || app.estado !== 'jugando') return;
      const m = Math.hypot(a.x, a.y, a.z);
      const ahora = performance.now();
      if (!armado && ahora - ultimo > 320) armado = true;
      // la bajada y el frenón del mismo golpe dan dos picos: la pausa evita contarlo doble
      if (armado && m > umbral && ahora - ultimo > (cfg.pausa || 200)) {
        armado = false;
        golpe(antes(120), limitar((m - umbral) / 20, 0, 1) * 0.7 + 0.3);
      } else if (!armado && m < umbral * 0.45 && ahora - ultimo > 180) armado = true;
    };
    q('.pads').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      e.preventDefault();
      if (app.pidePermiso && gesto && !app.hayySensor()) app.pedirSensor();
      elegido = Number(b.dataset.i);
      golpe(elegido, 0.7);
    });
    q('.centrarBtn').addEventListener('click', () => {
      if (app.pidePermiso && !app.hayySensor()) return app.pedirSensor();
      if (giro != null) {
        base = giro;
        guardado.escribir('base-tambor', String(Math.round(base)));
      }
      elegido = 1;
      app.vib(15);
      app.toast('🎯 Centrado: así es el tambor del centro');
    });
    q('.gestoBtn').addEventListener('click', () => {
      gesto = !gesto;
      guardado.escribir('gesto-tambor', gesto ? 'si' : 'no');
      textos();
    });
    textos();
    const fuera = [
      app.on('cuadro', () => {
        historia.push({ t: performance.now(), i: elegido });
        while (historia.length > 40) historia.shift();
        pads.forEach((p, i) => p.classList.toggle('elegido', gesto && i === elegido));
        const d = giro == null ? 0 : limitar((giro - base) / 30, -1, 1);
        q('.giro i').style.left = 50 + d * 44 + '%';
        q('.giro i').style.background = nombres[elegido].color;
        app.enviarPosicion({ x: elegido - 1, y: 0 });
      }),
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'bueno') app.vib(m.fuerte ? [30, 25, 60] : 30);
        else if (m.k === 'malo') app.vib([60, 40, 60]);
      }),
    ];
    return {
      fin: () => {
        suscribir(app, fuera)();
        app.movimiento.alCambiar = null;
        window.removeEventListener('deviceorientation', orientacion);
      },
    };
  },

  inclinar(el, app) {
    const q = html(
      el,
      `<div class="zona nivel-burbuja"><div class="burbuja"><i></i></div><div class="texto-zona"><b></b><small></small></div></div>
       <div class="herramientas"><button class="boton centrarBtn">🎯 Centrar</button><button class="boton modoBtn"></button></div>`,
    );
    const zona = q('.zona');
    let modoDedo = guardado.leer('modo-inclinar') === 'dedo';
    let base = null;
    let crudo = null;
    let dedo = { x: 0, y: 0 };
    const textos = () => {
      app.modoDedo = modoDedo;
      q('.modoBtn').textContent = modoDedo ? '📱 Usar sensor' : '✋ Usar dedo';
      q('.zona b').textContent = modoDedo ? '✋ ARRASTRA' : '📱 INCLINA EL CELULAR';
      q('.zona small').textContent = modoDedo ? 'Arrastra desde el centro hacia donde quieras ir' : 'Sostenlo plano, como una bandeja, e inclínalo';
    };
    const orientacion = (e) => {
      if (e.beta == null) return;
      crudo = { b: e.beta, g: e.gamma || 0 };
      if (!base) base = { ...crudo };
    };
    window.addEventListener('deviceorientation', orientacion);
    q('.centrarBtn').addEventListener('click', () => {
      if (crudo) base = { ...crudo };
      app.toast('🎯 Centrado');
    });
    const mover = (e) => {
      const r = zona.getBoundingClientRect();
      dedo = { x: limitar((((e.clientX - r.left) / r.width) * 2 - 1) * 1.3, -1, 1), y: limitar(-(((e.clientY - r.top) / r.height) * 2 - 1) * 1.3, -1, 1) };
    };
    zona.addEventListener('pointerdown', (e) => {
      if (!modoDedo) return app.pidePermiso && !crudo && app.pedirSensor();
      zona.setPointerCapture(e.pointerId);
      mover(e);
    });
    zona.addEventListener('pointermove', (e) => modoDedo && e.buttons && mover(e));
    const soltar = () => (dedo = { x: 0, y: 0 });
    zona.addEventListener('pointerup', soltar);
    zona.addEventListener('pointercancel', soltar);
    q('.modoBtn').addEventListener('click', () => {
      modoDedo = !modoDedo;
      guardado.escribir('modo-inclinar', modoDedo ? 'dedo' : 'sensor');
      textos();
    });
    textos();
    let auto = false;
    const fuera = [
      app.on('cuadro', () => {
        let v = dedo;
        if (!modoDedo) {
          v = crudo && base ? { x: limitar((crudo.g - base.g) / 25, -1, 1), y: limitar(-(crudo.b - base.b) / 25, -1, 1) } : { x: 0, y: 0 };
          if (!crudo && !auto && app.sinSensor()) {
            auto = true;
            modoDedo = true;
            textos();
          }
        }
        const b = q('.burbuja i');
        b.style.left = 50 + v.x * 40 + '%';
        b.style.top = 50 - v.y * 40 + '%';
        app.enviarPosicion(v, 'i');
      }),
      app.on('mensaje', (m) => m.t === 'fx' && m.k === 'bueno' && app.vib([30, 30, 80])),
    ];
    return { fin: () => { suscribir(app, fuera)(); window.removeEventListener('deviceorientation', orientacion); } };
  },

  agitar(el, app) {
    const q = html(
      el,
      `<div class="zona agitar"><div class="termometro"><i></i></div><div class="texto-zona"><b>🔥 ¡AGITA EL CELULAR!</b><small>Lo más rápido que puedas. También puedes tocar muy rápido el botón.</small></div></div>
       <button class="gatillo tocarBtn">👆 ¡TOCA RÁPIDO!</button>`,
    );
    let energia = 0;
    let mostrado = 0;
    app.movimiento.alCambiar = (a, dt) => {
      const m = Math.hypot(a.x, a.y, a.z);
      if (m > 3) energia += (m - 3) * dt;
    };
    q('.tocarBtn').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      energia += 0.45;
      app.efecto(q('.tocarBtn'), 'destello');
    });
    const reloj = setInterval(() => {
      if (!app.control.conectado) return;
      app.enviar({ t: 'agita', e: Math.round(energia * 100) / 100 });
      mostrado = mostrado * 0.6 + energia * 0.4;
      q('.termometro i').style.height = Math.min(100, mostrado * 60) + '%';
      energia = 0;
    }, 100);
    const fuera = [app.on('mensaje', (m) => m.t === 'fx' && m.k === 'bueno' && app.vib(40))];
    return { fin: () => { suscribir(app, fuera)(); clearInterval(reloj); app.movimiento.alCambiar = null; } };
  },

  botones(el, app) {
    const q = html(
      el,
      `<div class="opciones4">
        <button data-i="0" style="--b:#e84a3c">▲</button><button data-i="1" style="--b:#2f6fd6">●</button>
        <button data-i="2" style="--b:#f2a516">■</button><button data-i="3" style="--b:#2fa86a">◆</button>
       </div>`,
    );
    const caja = q('.opciones4');
    caja.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b || caja.classList.contains('bloqueada')) return;
      app.enviar({ t: 'opcion', i: Number(b.dataset.i) });
      app.vib(20);
      caja.classList.add('bloqueada');
      b.classList.add('elegida');
    });
    const fuera = [
      app.on('mensaje', (m) => {
        if (m.t !== 'fx') return;
        if (m.k === 'pregunta') {
          caja.classList.remove('bloqueada');
          caja.querySelectorAll('.elegida').forEach((b) => b.classList.remove('elegida'));
        } else if (m.k === 'bueno') {
          app.vib([30, 30, 80]);
          app.toast('✅ ¡Correcto!');
        } else if (m.k === 'malo') {
          app.vib(150);
          app.toast('❌ Incorrecto');
        }
      }),
    ];
    return { fin: suscribir(app, fuera) };
  },
};
