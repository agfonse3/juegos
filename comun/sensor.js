const R = Math.PI / 180;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export const necesitaPermiso = () =>
  !!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function');

export async function pedirPermisos() {
  let ok = true;
  try {
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
      ok = (await DeviceOrientationEvent.requestPermission()) === 'granted';
    }
    if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
      ok = (await DeviceMotionEvent.requestPermission()) === 'granted' && ok;
    }
  } catch {
    ok = false;
  }
  return ok;
}

export class Apuntador {
  constructor({ rangoX = 34, rangoY = 24 } = {}) {
    this.rangoX = rangoX;
    this.rangoY = rangoY;
    this.yaw = 0;
    this.pitch = 0;
    this.base = null;
    this.hay = false;
    this.escuchando = false;
    this.alCambiar = null;
  }

  escuchar() {
    if (this.escuchando) return;
    this.escuchando = true;
    window.addEventListener('deviceorientation', (e) => this.leer(e));
  }

  leer(e) {
    if (e.beta == null) return;
    if (e.alpha == null) {
      this.yaw = e.gamma || 0;
      this.pitch = e.beta;
    } else {
      const a = e.alpha * R;
      const b = e.beta * R;
      const cb = Math.cos(b);
      this.yaw = Math.atan2(-Math.sin(a) * cb, Math.cos(a) * cb) / R;
      this.pitch = Math.asin(limitar(Math.sin(b), -1, 1)) / R;
    }
    if (!this.hay) {
      this.hay = true;
      this.centrar();
    }
    this.alCambiar && this.alCambiar();
  }

  centrar() {
    this.base = { yaw: this.yaw, pitch: this.pitch };
  }

  valor() {
    if (!this.hay || !this.base) return { x: 0, y: 0 };
    const d = ((((this.yaw - this.base.yaw) % 360) + 540) % 360) - 180;
    return {
      x: limitar(d / this.rangoX, -1.5, 1.5),
      y: limitar((this.pitch - this.base.pitch) / this.rangoY, -1.5, 1.5),
    };
  }
}

export class Movimiento {
  constructor() {
    this.hay = false;
    this.escuchando = false;
    this.acel = { x: 0, y: 0, z: 0 };
    this.alCambiar = null;
  }

  escuchar() {
    if (this.escuchando) return;
    this.escuchando = true;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    window.addEventListener('devicemotion', (e) => {
      let a = e.acceleration;
      if (!a || a.x == null) {
        const g = e.accelerationIncludingGravity;
        if (!g || g.x == null) return;
        gx += (g.x - gx) * 0.1;
        gy += (g.y - gy) * 0.1;
        gz += (g.z - gz) * 0.1;
        a = { x: g.x - gx, y: g.y - gy, z: g.z - gz };
      }
      this.hay = true;
      this.acel = { x: a.x || 0, y: a.y || 0, z: a.z || 0 };
      this.alCambiar && this.alCambiar(this.acel, (e.interval || 16) / 1000);
    });
  }
}
