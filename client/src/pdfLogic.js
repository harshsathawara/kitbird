/* Pure helpers for the advanced PDF tools. No React and no DOM here, so everything can be tested in Node. */

/* ---------------- text extraction (PDF to Word / Text) ---------------- */

/* pdf.js text items -> visual lines, top to bottom. Each item: { str, transform:[a,b,c,d,e,f], width } */
export function groupLines(items) {
  const toks = [];
  for (const it of items) {
    if (!it || typeof it.str !== 'string' || !it.str.length) continue;
    const t = it.transform || [1, 0, 0, 1, 0, 0], size = Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]) || 10;
    toks.push({ s: it.str, x: t[4], y: t[5], w: it.width || 0, size });
  }
  toks.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const t of toks) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - t.y) <= Math.max(2, Math.min(last.size, t.size) * 0.5)) last.toks.push(t);
    else lines.push({ y: t.y, size: t.size, toks: [t] });
  }
  return lines.map(l => {
    l.toks.sort((a, b) => a.x - b.x);
    let text = '', end = null, size = 0;
    for (const t of l.toks) {
      if (end !== null && t.x - end > t.size * 0.15 && !text.endsWith(' ') && !t.s.startsWith(' ')) text += ' ';
      text += t.s; end = t.x + t.w; size = Math.max(size, t.size);
    }
    return { y: l.y, size, text: text.replace(/\s+/g, ' ').trim() };
  }).filter(l => l.text);
}

/* lines -> paragraphs. Wrapped lines are merged back together; headings and bullets stay separate. */
export function toParagraphs(lines) {
  const sizes = lines.map(l => l.size).sort((a, b) => a - b), med = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 10;
  const out = [], bullet = /^([•●▪◦\-–*]|\d{1,3}[.)])\s/;
  let prev = null;
  for (const l of lines) {
    const head = l.size >= med * 1.25;
    const gap = prev ? prev.y - l.y : Infinity;
    const join = prev && !head && !prev.head && !bullet.test(l.text) && gap < l.size * 1.5 && Math.abs(prev.size - l.size) < med * 0.15 && !/[.:;?!]$/.test(prev.text);
    if (join) { const p = out[out.length - 1]; p.text += (/-$/.test(p.text) ? '' : ' ') + l.text; }
    else out.push({ text: l.text, head, size: l.size });
    prev = { y: l.y, size: l.size, head, text: l.text };
  }
  return out;
}

/* ---------------- word diff (Compare PDFs) ---------------- */

export const tokens = s => (s || '').split(/\s+/).filter(Boolean);

/* Returns [{t:'same'|'add'|'del', w}] ; capped so huge pages cannot freeze the tab */
export function wordDiff(a, b, cap = 2500) {
  let A = Array.isArray(a) ? a : tokens(a), B = Array.isArray(b) ? b : tokens(b), truncated = false;
  if (A.length > cap || B.length > cap) { A = A.slice(0, cap); B = B.slice(0, cap); truncated = true; }
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const a2 = A.slice(s, ea), b2 = B.slice(s, eb), n = a2.length, m = b2.length, W = m + 1, L = new Uint16Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i * W + j] = a2[i] === b2[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const out = A.slice(0, s).map(w => ({ t: 'same', w }));
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a2[i] === b2[j]) { out.push({ t: 'same', w: a2[i] }); i++; j++; }
    else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) out.push({ t: 'del', w: a2[i++] }); else out.push({ t: 'add', w: b2[j++] });
  }
  while (i < n) out.push({ t: 'del', w: a2[i++] }); while (j < m) out.push({ t: 'add', w: b2[j++] });
  for (let k = ea; k < A.length; k++) out.push({ t: 'same', w: A[k] });
  out.truncated = truncated; return out;
}

/* Pixel diff of two RGBA buffers of equal size. Returns the count of changed pixels and a highlight image. */
export function diffPixels(a, b, w, h, tol = 60) {
  const out = new Uint8ClampedArray(w * h * 4); let count = 0;
  for (let p = 0; p < w * h * 4; p += 4) {
    const d = Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]);
    if (d > tol) { count++; out[p] = 230; out[p + 1] = 30; out[p + 2] = 60; out[p + 3] = 255; }
    else { const g = 255 - (255 - (a[p] + a[p + 1] + a[p + 2]) / 3) * 0.35; out[p] = out[p + 1] = out[p + 2] = g; out[p + 3] = 255; }
  }
  return { count, out };
}

/* ---------------- redaction: find text and turn it into boxes ---------------- */

export const PATTERNS = {
  aadhaar: { label: 'Aadhaar numbers', re: /\b\d{4}\s?\d{4}\s?\d{4}\b/g },
  pan: { label: 'PAN numbers', re: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  phone: { label: 'Phone numbers', re: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g },
  email: { label: 'Email addresses', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
};
export const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/* items: pdf.js text items. vt: viewport.transform. Returns rects in viewport pixels {x,y,w,h}.
   Works even when a number is split over several text items, and boxes only the matched part of an item. */
export function findRects(items, vt, scale, re) {
  const segs = []; let text = '';
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.str) continue;
    const start = text.length; text += it.str; segs.push({ it, start, end: text.length }); text += ' ';
  }
  const rects = [], rx = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m;
  while ((m = rx.exec(text))) {
    if (!m[0].length) { rx.lastIndex++; continue; }
    const ms = m.index, me = m.index + m[0].length;
    for (const s of segs) {
      const a = Math.max(ms, s.start), b = Math.min(me, s.end); if (b <= a) continue;
      const len = s.end - s.start, tx = mul(vt, s.it.transform), fh = Math.hypot(tx[2], tx[3]) || 10, w = (s.it.width || 0) * scale;
      rects.push({ x: tx[4] + w * ((a - s.start) / len) - 1, y: tx[5] - fh * 0.88, w: w * ((b - a) / len) + 2, h: fh * 1.15 });
    }
  }
  return rects;
}

/* ---------------- text wrapping + layout for Word/Excel to PDF ---------------- */

export function wrapText(text, maxW, measure) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/ +/)) {
      const t = line ? line + ' ' + word : word;
      if (measure(t) <= maxW) { line = t; continue; }
      if (line) out.push(line);
      if (measure(word) <= maxW) { line = word; continue; }
      line = '';                                                    // a single word wider than the line: break by characters
      for (const ch of word) { if (measure(line + ch) > maxW && line) { out.push(line); line = ch; } else line += ch; }
    }
    out.push(line);
  }
  return out;
}

export const WINANSI = /^[\u0020-\u007E\u00A0-\u00FF\u2018\u2019\u201C\u201D\u2013\u2014\u2022\u2026\u20AC]*$/;
export const cleanText = s => String(s ?? '').replace(/\t/g, '    ').replace(/[\u0000-\u001F\u007F]/g, ' ');

const SIZE = { h1: 20, h2: 16, h3: 13.5, h4: 12, p: 11, li: 11 };
/* blocks: {type:'h',level,text} {type:'p'|'li',text} {type:'row',cells,widths,bold} {type:'gap'}
   be: backend { newPage(), measure(text,size,bold), text(x,yTop,str,size,bold), line(x1,y1,x2,y2) } */
export function layoutBlocks(blocks, be, { pw, ph, m = 48 }) {
  const W = pw - 2 * m; let y = m; be.newPage();
  const ensure = h => { if (y + h > ph - m) { be.newPage(); y = m; } };
  for (const b of blocks) {
    if (b.type === 'gap') { y += 8; continue; }
    if (b.type === 'row') {
      const size = 9.5, lh = size * 1.3, ws = b.widths.map(f => f * W);
      const wrapped = b.cells.map((c, i) => wrapText(c, ws[i] - 8, t => be.measure(t, size, b.bold)));
      const h = Math.max(1, ...wrapped.map(w => w.length)) * lh + 6; ensure(h);
      let x = m; wrapped.forEach((ls, i) => { ls.forEach((t, k) => t && be.text(x + 4, y + 3 + k * lh, t, size, b.bold)); be.line(x, y, x, y + h); x += ws[i]; });
      be.line(x, y, x, y + h); be.line(m, y, m + W, y); be.line(m, y + h, m + W, y + h); y += h; continue;
    }
    const isH = b.type === 'h', size = isH ? SIZE['h' + Math.min(4, b.level || 1)] : SIZE[b.type] || 11, lh = size * 1.35, bold = isH;
    const indent = b.type === 'li' ? 12 : 0, lines = wrapText(b.text, W - indent, t => be.measure(t, size, bold));
    if (isH) y += 6; ensure(lh + (isH ? 4 : 0));
    for (const ln of lines) { ensure(lh); be.text(m + indent, y, ln, size, bold); y += lh; }
    y += isH ? 4 : 6;
  }
}

/* ---------------- document scanner: corner detection, perspective warp, filters ---------------- */

const lum = (d, p) => 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];

export function otsu(gray) {
  const hist = new Array(256).fill(0); for (const g of gray) hist[g]++;
  const total = gray.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 127;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += t * hist[t];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  return th;
}

/* Find the four corners of a bright sheet on a darker background. Pass a small image (about 400px).
   Returns [[x,y] x4] as TL, TR, BR, BL in pixels, or null when no clear sheet is found. */
export function detectQuad(data, w, h) {
  const g = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) g[i] = lum(data, i * 4);
  const th = otsu(g); let mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) mask[i] = g[i] > th ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) {                              // erode twice to drop specks
    const nx = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
      nx[i] = mask[i] && mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w] && mask[i - w - 1] && mask[i - w + 1] && mask[i + w - 1] && mask[i + w + 1] ? 1 : 0; }
    mask = nx;
  }
  let tl = null, tr = null, br = null, bl = null, cnt = 0;
  const v = { tl: Infinity, tr: -Infinity, br: -Infinity, bl: Infinity };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!mask[y * w + x]) continue; cnt++;
    if (x + y < v.tl) { v.tl = x + y; tl = [x, y]; } if (x - y > v.tr) { v.tr = x - y; tr = [x, y]; }
    if (x + y > v.br) { v.br = x + y; br = [x, y]; } if (x - y < v.bl) { v.bl = x - y; bl = [x, y]; } }
  if (!tl || cnt < w * h * 0.15) return null;
  const q = [tl, tr, br, bl];
  let area = 0; for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; area += x1 * y2 - x2 * y1; }
  return Math.abs(area) / 2 < w * h * 0.2 ? null : q;
}

/* Solve for the projective map from output (u,v) to source (x,y). quad = TL,TR,BR,BL in source pixels. */
export function homography(quad, W, H) {
  const dst = [[0, 0], [W, 0], [W, H], [0, H]], A = [], b = [];
  for (let i = 0; i < 4; i++) { const [u, v] = dst[i], [x, y] = quad[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x); A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y); }
  const n = 8, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map(r => r[n]);
}

export const quadSize = (q, max = 2200) => {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = (d(q[0], q[1]) + d(q[3], q[2])) / 2, H = (d(q[0], q[3]) + d(q[1], q[2])) / 2; const s = Math.min(1, max / Math.max(W, H, 1));
  return [Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))];
};

/* Warp the quad of a source RGBA image into a W x H rectangle (bilinear sampling). */
export function warpQuad(src, sw, sh, quad, W, H) {
  const h = homography(quad, W, H), out = new Uint8ClampedArray(W * H * 4);
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const dn = h[6] * u + h[7] * v + 1, x = (h[0] * u + h[1] * v + h[2]) / dn, y = (h[3] * u + h[4] * v + h[5]) / dn, o = (v * W + u) * 4;
    if (x < 0 || y < 0 || x > sw - 1 || y > sh - 1) { out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = 255; continue; }
    const x0 = x | 0, y0 = y | 0, x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1), fx = x - x0, fy = y - y0;
    const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = src[i00 + c] * (1 - fx) * (1 - fy) + src[i10 + c] * fx * (1 - fy) + src[i01 + c] * (1 - fx) * fy + src[i11 + c] * fx * fy;
    out[o + 3] = 255;
  }
  return out;
}

/* In-place filters: original | enhance | gray | bw */
export function applyFilter(d, W, H, mode) {
  if (mode === 'original') return d;
  const N = W * H;
  if (mode === 'gray' || mode === 'bw') {
    const g = new Float32Array(N); for (let i = 0; i < N; i++) g[i] = lum(d, i * 4);
    if (mode === 'gray') { for (let i = 0; i < N; i++) { const v = g[i]; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; } return d; }
    const ii = new Float64Array((W + 1) * (H + 1)), S = W + 1;                       // integral image for fast local averages
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += g[y * W + x]; ii[(y + 1) * S + x + 1] = ii[y * S + x + 1] + row; } }
    const r = Math.max(7, Math.round(Math.min(W, H) / 24));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      const mean = (ii[y1 * S + x1] - ii[y0 * S + x1] - ii[y1 * S + x0] + ii[y0 * S + x0]) / ((x1 - x0) * (y1 - y0));
      const v = g[y * W + x] < mean * 0.88 ? 0 : 255, o = (y * W + x) * 4; d[o] = d[o + 1] = d[o + 2] = v;
    }
    return d;
  }
  // enhance: stretch levels between the 1st and 99th luminance percentile, plus a little contrast
  const hist = new Array(256).fill(0); for (let i = 0; i < N; i++) hist[Math.round(lum(d, i * 4))]++;
  let acc = 0, lo = 0, hi = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= N * 0.01) { lo = i; break; } }
  acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= N * 0.01) { hi = i; break; } }
  const span = Math.max(30, hi - lo);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { const o = i * 4 + c; d[o] = Math.max(0, Math.min(255, ((d[o] - lo) / span) * 255)); }
  return d;
}
