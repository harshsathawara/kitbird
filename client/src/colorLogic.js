/* Colour maths, palette extraction and icon helpers. Pure functions: no React, no DOM. */
export const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
export function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
export const parseHex = s => { const m = /^#?([0-9a-f]{6})$/i.exec(s.trim()); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* Median-cut palette. `px` is RGBA data. Returns [{ rgb, pct }] with the biggest colour group first. */
export function palette(px, k = 6) {
  const pts = [], step = Math.max(1, Math.floor(px.length / 4 / 40000));
  for (let i = 0; i < px.length; i += 4 * step) if (px[i + 3] > 127) pts.push([px[i], px[i + 1], px[i + 2]]);
  if (!pts.length) return [];
  const boxes = [pts];
  while (boxes.length < k) {
    let bi = -1, bc = 0, best = 0;
    boxes.forEach((b, i) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } const s = (hi - lo) * Math.sqrt(b.length); if (s > best) { best = s; bi = i; bc = c; } } });
    if (bi < 0) break;
    const b = boxes[bi].sort((x, y) => x[bc] - y[bc]), mid = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
  }
  return boxes.filter(b => b.length).map(b => ({ rgb: [0, 1, 2].map(c => Math.round(b.reduce((s, p) => s + p[c], 0) / b.length)), pct: b.length / pts.length * 100 })).sort((a, b) => b.pct - a.pct);
}

/* favicon.ico that wraps PNG images: [{ size, png: Uint8Array }] */
export function buildIco(images) {
  const head = 6 + images.length * 16, out = new Uint8Array(head + images.reduce((s, i) => s + i.png.length, 0)), v = new DataView(out.buffer);
  v.setUint16(2, 1, true); v.setUint16(4, images.length, true);
  let off = head;
  images.forEach((im, i) => { const e = 6 + i * 16; out[e] = im.size >= 256 ? 0 : im.size; out[e + 1] = out[e]; v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true); v.setUint32(e + 8, im.png.length, true); v.setUint32(e + 12, off, true); out.set(im.png, off); off += im.png.length; });
  return out;
}
export const manifest = (name, color) => JSON.stringify({
  name, short_name: name.slice(0, 12), start_url: '/', display: 'standalone', theme_color: color, background_color: color,
  icons: [{ src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' }, { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' }, { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
}, null, 2);
export const iconHtml = color => [
  '<link rel="icon" href="/favicon.ico" sizes="48x48">', '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">', '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">', '<link rel="manifest" href="/site.webmanifest">', `<meta name="theme-color" content="${color}">`].join('\n');
