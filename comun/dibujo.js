export const TINTA = '#1d1a2b';
export const PAPEL = '#fffaf0';
export const TITULO = "'Bungee', 'Nunito', sans-serif";
export const TEXTO = "'Nunito', sans-serif";

export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const azar = (a, b) => a + Math.random() * (b - a);

export function ajustarLienzo(canvas, ancho, alto, maxPixeles = 2.4e6) {
  const p = canvas.parentElement;
  const w = Math.max(1, ancho || (p ? p.clientWidth : 320));
  const h = Math.max(1, alto || (p ? p.clientHeight : 180));
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (w * h * dpr * dpr > maxPixeles) dpr = Math.sqrt(maxPixeles / (w * h));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  if (!ancho) {
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }
  return { w, h, dpr };
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function mezclar(hex, otro, k) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(otro.slice(1), 16);
  const m = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1);
}

export const reloj = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function pastilla(c, x, y, texto, { tam = 18, fondo = PAPEL, color = TINTA, alinear = 'left', sombra = 4 } = {}) {
  c.font = `${tam}px ${TITULO}`;
  const ancho = c.measureText(texto).width + tam * 1.2;
  const alto = tam * 1.9;
  const x0 = alinear === 'right' ? x - ancho : alinear === 'center' ? x - ancho / 2 : x;
  c.fillStyle = TINTA;
  c.beginPath();
  c.roundRect(x0 + sombra, y + sombra, ancho, alto, alto / 2);
  c.fill();
  c.fillStyle = fondo;
  c.strokeStyle = TINTA;
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(x0, y, ancho, alto, alto / 2);
  c.fill();
  c.stroke();
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(texto, x0 + ancho / 2, y + alto / 2 + tam * 0.06);
  c.textBaseline = 'alphabetic';
  return ancho;
}

export function rotulo(c, texto, x, y, { tam = 32, color = '#ffffff', borde = TINTA, alinear = 'center', alfa = 1 } = {}) {
  c.globalAlpha = alfa;
  c.font = `${tam}px ${TITULO}`;
  c.textAlign = alinear;
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, tam * 0.18);
  c.strokeStyle = borde;
  c.fillStyle = borde;
  c.fillText(texto, x + tam * 0.06, y + tam * 0.1);
  c.strokeText(texto, x, y);
  c.fillStyle = color;
  c.fillText(texto, x, y);
  c.globalAlpha = 1;
}

export function barra(c, x, y, w, h, frac, color, fondo = 'rgba(29,26,43,0.35)') {
  c.fillStyle = fondo;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, Math.max(h, w * limitar(frac, 0, 1)), h, h / 2);
  c.fill();
  c.strokeStyle = TINTA;
  c.lineWidth = 2.5;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.stroke();
}

// espacio que ocupa la barra de puntajes encima del juego (la pone la pantalla grande)
export const margen = { arriba: 0 };

export function hud(c, w, h, izquierda = [], derecha = [], { fondo = PAPEL } = {}) {
  const tam = Math.max(12, Math.round(Math.min(h * 0.028, w * 0.03)));
  const y = 12 + margen.arriba;
  let x = 14;
  for (const t of izquierda) if (t) x += pastilla(c, x, y, t, { tam, fondo }) + 10;
  let xr = w - 14;
  for (const t of derecha) if (t) xr -= pastilla(c, xr, y, t, { tam, fondo, alinear: 'right' }) + 10;
}

export function contorno(c, ancho = 3) {
  c.lineWidth = ancho;
  c.strokeStyle = TINTA;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke();
}

export function nube(c, x, y, s, color = '#ffffff') {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, s, Math.PI * 0.5, Math.PI * 1.5);
  c.arc(x + s * 0.9, y - s * 0.6, s * 0.9, Math.PI, Math.PI * 1.85);
  c.arc(x + s * 2, y - s * 0.3, s * 0.8, Math.PI * 1.2, Math.PI * 1.95);
  c.arc(x + s * 2.6, y + s * 0.1, s * 0.6, Math.PI * 1.5, Math.PI * 0.5);
  c.closePath();
  c.fill();
}

export function textoFlotante(c, t, tam) {
  rotulo(c, t.txt, t.x, t.y, { tam, color: t.color, alfa: limitar((t.vida / (t.max || 1)) * 2, 0, 1) });
}
