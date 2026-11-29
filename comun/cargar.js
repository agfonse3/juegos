export const PEER_URLS = [
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
];

export const QR_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js',
];

export function cargarScript(src) {
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = resolve;
    document.head.appendChild(s);
  });
}

export async function asegurar(nombreGlobal, urls) {
  for (const url of urls) {
    if (typeof window[nombreGlobal] !== 'undefined') break;
    await cargarScript(url);
  }
  return typeof window[nombreGlobal] !== 'undefined';
}

export const guardado = {
  leer(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  escribir(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
