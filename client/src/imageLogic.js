/* Pure image maths for the Batch and Upscaler tools. No React, no DOM, so it can be tested in Node. */

export const MAX_BATCH = 50;
export const MAX_PIXELS = 40e6;                       // output safety cap (about 40 megapixels)

/* Output size for "fit inside", "exact" or "percent" resizing. Never returns 0. */
export function targetSize(w, h, o = {}) {
  const { mode = 'keep', width = 0, height = 0, percent = 100, noEnlarge = true } = o;
  let W = w, H = h;
  if (mode === 'width' && width > 0) { W = width; H = h * width / w; }
  else if (mode === 'height' && height > 0) { H = height; W = w * height / h; }
  else if (mode === 'fit' && width > 0 && height > 0) { const s = Math.min(width / w, height / h); W = w * s; H = h * s; }
  else if (mode === 'exact' && width > 0 && height > 0) { W = width; H = height; }
  else if (mode === 'percent' && percent > 0) { W = w * percent / 100; H = h * percent / 100; }
  if (noEnlarge && mode !== 'exact' && (W > w || H > h)) { W = w; H = h; }
  return [Math.max(1, Math.round(W)), Math.max(1, Math.round(H))];
}

/* "photo.JPG" + "webp" -> "photo.webp"; duplicates get -2, -3 ... so nothing is overwritten inside a ZIP */
export function outName(name, ext, used) {
  const base = (name.replace(/\.[^.]+$/, '') || 'image').replace(/[\\/:*?"<>|]/g, '_');
  let n = `${base}.${ext}`, i = 2;
  while (used.has(n.toLowerCase())) n = `${base}-${i++}.${ext}`;
  used.add(n.toLowerCase());
  return n;
}

export const extOf = (mime) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime] || 'jpg');

/* Largest JPEG/WebP quality whose output is <= maxBytes. `encode(q)` resolves to a Blob. Returns { blob, ok }. */
export async function fitToSize(encode, maxBytes, steps = 7) {
  let hi = 0.95, best = await encode(hi);
  if (best.size <= maxBytes) return { blob: best, ok: true };
  let lo = 0.05; const floor = await encode(lo);
  if (floor.size > maxBytes) return { blob: floor, ok: false };
  best = floor;
  for (let i = 0; i < steps; i++) { const mid = (lo + hi) / 2, b = await encode(mid); if (b.size <= maxBytes) { best = b; lo = mid; } else hi = mid; }
  return { blob: best, ok: true };
}

/* ---------- Lanczos resampling (separable, alpha-aware) ---------- */
const sinc = (x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const lanczos = (x, a) => (x > -a && x < a ? sinc(x) * sinc(x / a) : 0);

/* For each destination index: first source index, and normalised weights. */
function kernel(srcLen, dstLen, a = 3) {
  const scale = dstLen / srcLen, fs = Math.min(1, scale), support = a / fs, out = new Array(dstLen);
  for (let d = 0; d < dstLen; d++) {
    const c = (d + 0.5) / scale - 0.5, lo = Math.max(0, Math.ceil(c - support)), hi = Math.min(srcLen - 1, Math.floor(c + support));
    const w = []; let sum = 0;
    for (let s = lo; s <= hi; s++) { const v = lanczos((s - c) * fs, a); w.push(v); sum += v; }
    if (!sum) { out[d] = { s0: Math.min(srcLen - 1, Math.max(0, Math.round(c))), w: [1] }; continue; }
    for (let i = 0; i < w.length; i++) w[i] /= sum;
    out[d] = { s0: lo, w };
  }
  return out;
}

const tick = () => new Promise(r => setTimeout(r, 0));

/* Resample RGBA pixels. Colours are weighted by alpha so transparent edges do not bleed dark fringes.
   onProgress(0..1) is called now and then; the work yields to the browser so the page stays responsive. */
export async function resampleRGBA(src, sw, sh, dw, dh, onProgress) {
  const kx = kernel(sw, dw), ky = kernel(sh, dh), mid = new Float32Array(dw * sh * 4);
  let last = performance.now();
  const pace = async (p) => { const t = performance.now(); if (t - last > 40) { last = t; onProgress && onProgress(p); await tick(); } };
  for (let y = 0; y < sh; y++) {                                                    // horizontal pass
    const row = y * sw * 4;
    for (let x = 0; x < dw; x++) {
      const { s0, w } = kx[x]; let r = 0, g = 0, b = 0, al = 0;
      for (let i = 0; i < w.length; i++) { const p = row + (s0 + i) * 4, a = src[p + 3] * w[i]; r += src[p] * a; g += src[p + 1] * a; b += src[p + 2] * a; al += a; }
      const o = (y * dw + x) * 4; mid[o] = r; mid[o + 1] = g; mid[o + 2] = b; mid[o + 3] = al;   // premultiplied by alpha (0..255 scale)
    }
    if (!(y & 15)) await pace(0.5 * y / sh);
  }
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {                                                    // vertical pass
    const { s0, w } = ky[y];
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let i = 0; i < w.length; i++) { const p = ((s0 + i) * dw + x) * 4, k = w[i]; r += mid[p] * k; g += mid[p + 1] * k; b += mid[p + 2] * k; al += mid[p + 3] * k; }
      const o = (y * dw + x) * 4;
      if (al > 1e-6) { out[o] = r / al; out[o + 1] = g / al; out[o + 2] = b / al; out[o + 3] = al; }
    }
    if (!(y & 15)) await pace(0.5 + 0.5 * y / dh);
  }
  onProgress && onProgress(1);
  return out;
}

/* Unsharp mask on RGB (alpha untouched): out = src + amount * (src - blur(src)), only where the edge is above `threshold`. */
export function unsharp(px, w, h, amount = 0.6, radius = 1.2, threshold = 2) {
  if (amount <= 0) return px;
  const r = Math.max(1, Math.ceil(radius * 2)), k = new Float32Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * radius * radius)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const tmp = new Float32Array(w * h * 3), blur = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let v = 0; for (let i = -r; i <= r; i++) v += px[(y * w + Math.min(w - 1, Math.max(0, x + i))) * 4 + c] * k[i + r];
    tmp[(y * w + x) * 3 + c] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let v = 0; for (let i = -r; i <= r; i++) v += tmp[(Math.min(h - 1, Math.max(0, y + i)) * w + x) * 3 + c] * k[i + r];
    blur[(y * w + x) * 3 + c] = v;
  }
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) {
    const d = px[i * 4 + c] - blur[i * 3 + c];
    if (Math.abs(d) > threshold) px[i * 4 + c] = px[i * 4 + c] + amount * d;
  }
  return px;
}

/* Can we make this? Returns an error message, or '' when fine. */
export function upscaleCheck(w, h, scale) {
  if (w * h * scale * scale > MAX_PIXELS) {
    const max = Math.floor(Math.sqrt(MAX_PIXELS / (w * h)) * 10) / 10;
    return max >= 1.5 ? `That would be too large for a browser. Try ${max}× or lower.` : 'This photo is already very large. Upscaling it further would run out of memory.';
  }
  return '';
}

/* ---------- Photo editor adjustments ---------- */
export const FILTERS = {
  none: {}, bw: { saturation: -100, contrast: 12 }, sepia: { sepia: 1 }, vintage: { sepia: 0.35, contrast: -10, warmth: 20, saturation: -15 },
  cool: { warmth: -30, saturation: 8 }, warm: { warmth: 30, saturation: 6 }, vivid: { saturation: 40, contrast: 15 }, fade: { contrast: -20, brightness: 10, saturation: -20 },
};
export const NO_ADJ = { brightness: 0, contrast: 0, saturation: 0, warmth: 0 };

/* Merge a filter preset with the user's sliders (all -100..100), then apply to RGBA pixels in place. Alpha is untouched. */
export function adjustRGBA(px, adj = {}, filter = {}) {
  const b = (adj.brightness || 0) + (filter.brightness || 0), c = (adj.contrast || 0) + (filter.contrast || 0);
  const s = (adj.saturation || 0) + (filter.saturation || 0), wm = (adj.warmth || 0) + (filter.warmth || 0), sep = filter.sepia || 0;
  if (!b && !c && !s && !wm && !sep) return px;
  const cc = Math.max(-100, Math.min(100, c)) * 2.55, cf = (259 * (cc + 255)) / (255 * (259 - cc)), sf = 1 + Math.max(-100, Math.min(100, s)) / 100, add = b * 2.55;
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i], g = px[i + 1], bl = px[i + 2];
    r += add; g += add; bl += add;
    if (c) { r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; bl = cf * (bl - 128) + 128; }
    if (s) { const y = 0.299 * r + 0.587 * g + 0.114 * bl; r = y + (r - y) * sf; g = y + (g - y) * sf; bl = y + (bl - y) * sf; }
    if (sep) { const R = 0.393 * r + 0.769 * g + 0.189 * bl, G = 0.349 * r + 0.686 * g + 0.168 * bl, B = 0.272 * r + 0.534 * g + 0.131 * bl; r += (R - r) * sep; g += (G - g) * sep; bl += (B - bl) * sep; }
    if (wm) { r += wm * 0.4; bl -= wm * 0.4; }
    px[i] = r; px[i + 1] = g; px[i + 2] = bl;                       // Uint8ClampedArray clamps for us
  }
  return px;
}

/* ---------- Object eraser (inpainting) ---------- */
/* Grow a 0/1 mask by `r` pixels so soft brush edges are fully covered. */
export function dilateMask(mask, w, h, r = 2) {
  let cur = mask;
  for (let k = 0; k < r; k++) {
    const nx = new Uint8Array(cur);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (cur[i]) continue;
      if ((x > 0 && cur[i - 1]) || (x < w - 1 && cur[i + 1]) || (y > 0 && cur[i - w]) || (y < h - 1 && cur[i + w])) nx[i] = 1; }
    cur = nx;
  }
  return cur;
}

/* Fill the masked pixels (mask = 1) from the pixels around them, working inwards from the edge of the hole.
   Each new pixel is a distance-weighted average of known pixels within R, then matching film grain is added so the patch does not look smooth.
   Edits `px` in place. Returns the number of pixels filled (0 if there was nothing to fill from). */
export function inpaint(px, w, h, mask, R = 6, seed = 7) {
  const m = dilateMask(mask, w, h, 2), known = new Uint8Array(w * h);
  let list = [], x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (m[i]) { list.push(i); const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } else known[i] = 1;
  if (!list.length || list.length === w * h) return 0;
  const total = list.length, offs = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d = dx * dx + dy * dy; if (d && d <= R * R) offs.push([dx, dy, 1 / d]); }
  while (list.length) {
    const fill = [], rest = [];
    for (const i of list) {
      const x = i % w, y = (i / w) | 0;
      if ((x > 0 && known[i - 1]) || (x < w - 1 && known[i + 1]) || (y > 0 && known[i - w]) || (y < h - 1 && known[i + w])
        || (x > 0 && y > 0 && known[i - w - 1]) || (x < w - 1 && y > 0 && known[i - w + 1]) || (x > 0 && y < h - 1 && known[i + w - 1]) || (x < w - 1 && y < h - 1 && known[i + w + 1])) fill.push(i); else rest.push(i);
    }
    if (!fill.length) { fill.push(...rest); rest.length = 0; }   // disconnected leftovers: fill with whatever is near
    const vals = new Float32Array(fill.length * 3); let n = 0;
    for (const i of fill) {
      const x = i % w, y = (i / w) | 0; let r = 0, g = 0, b = 0, ws = 0;
      for (const [dx, dy, wt] of offs) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!known[j]) continue; r += px[j * 4] * wt; g += px[j * 4 + 1] * wt; b += px[j * 4 + 2] * wt; ws += wt; }
      if (ws) { vals[n * 3] = r / ws; vals[n * 3 + 1] = g / ws; vals[n * 3 + 2] = b / ws; } else { vals[n * 3] = px[i * 4]; vals[n * 3 + 1] = px[i * 4 + 1]; vals[n * 3 + 2] = px[i * 4 + 2]; }
      n++;
    }
    n = 0; for (const i of fill) { px[i * 4] = vals[n * 3]; px[i * 4 + 1] = vals[n * 3 + 1]; px[i * 4 + 2] = vals[n * 3 + 2]; px[i * 4 + 3] = 255; known[i] = 1; n++; }
    list = rest;
  }
  // grain: measure the noise just outside the hole, then add the same amount inside
  const pad = 14, bx0 = Math.max(1, x0 - pad), bx1 = Math.min(w - 2, x1 + pad), by0 = Math.max(1, y0 - pad), by1 = Math.min(h - 2, y1 + pad);
  let ss = 0, cnt = 0;
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const i = y * w + x; if (m[i] || m[i - 1] || m[i + 1] || m[i - w] || m[i + w]) continue;
    const g = (k) => px[k * 4 + 1], e = g(i) - (g(i - 1) + g(i + 1) + g(i - w) + g(i + w)) / 4; ss += e * e; cnt++; }
  const sigma = cnt ? Math.min(10, Math.sqrt(ss / cnt / 1.25)) * 0.8 : 0;
  if (sigma > 0.5) {
    let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 1) / 4294967297; };
    for (let i = 0; i < w * h; i++) if (m[i]) { const g = Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()) * sigma; px[i * 4] += g; px[i * 4 + 1] += g; px[i * 4 + 2] += g; }
  }
  return total;
}
