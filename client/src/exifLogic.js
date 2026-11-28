/* EXIF reading and lossless metadata removal for JPEG and PNG. Pure functions: no React, no DOM. */
const u16 = (d, o, le) => (le ? d[o] | d[o + 1] << 8 : d[o] << 8 | d[o + 1]);
const u32 = (d, o, le) => (le ? (d[o] | d[o + 1] << 8 | d[o + 2] << 16 | d[o + 3] << 24) >>> 0 : (d[o] << 24 | d[o + 1] << 16 | d[o + 2] << 8 | d[o + 3]) >>> 0);
const TS = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8];
const cat = parts => { const o = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let q = 0; for (const p of parts) { o.set(p, q); q += p.length; } return o; };
const str = (d, a, b) => String.fromCharCode(...d.subarray(a, Math.min(b, d.length)));

function entries(t, off, le) {
  const out = []; if (!off || off + 2 > t.length) return out;
  for (let i = 0, n = u16(t, off, le); i < n; i++) {
    const e = off + 2 + i * 12; if (e + 12 > t.length) break;
    const type = u16(t, e + 2, le), count = u32(t, e + 4, le), size = (TS[type] || 1) * count;
    out.push({ tag: u16(t, e, le), type, count, size, v: size <= 4 ? e + 8 : u32(t, e + 8, le) });
  }
  return out;
}
function val(t, en, le) {
  if (en.v + en.size > t.length) return null;
  if (en.type === 2) return str(t, en.v, en.v + en.size).replace(/\0[\s\S]*$/, '').trim();
  const r = [];
  for (let i = 0; i < Math.min(en.count, 8); i++) {
    const o = en.v + i * (TS[en.type] || 1);
    r.push(en.type === 3 ? u16(t, o, le) : en.type === 4 ? u32(t, o, le) : en.type === 5 || en.type === 10 ? (u32(t, o + 4, le) ? u32(t, o, le) / u32(t, o + 4, le) : 0) : t[o]);
  }
  return en.count === 1 ? r[0] : r;
}

/* Read a TIFF block (the payload of an EXIF segment). */
export function readTiff(t) {
  if (t.length < 8 || t[0] !== t[1] || (t[0] !== 0x49 && t[0] !== 0x4d)) return null;
  const le = t[0] === 0x49, i0 = entries(t, u32(t, 4, le), le), fields = {}, find = (L, tag) => L.find(x => x.tag === tag);
  const take = (L, map) => { for (const [tag, name] of map) { const en = find(L, tag); if (en) { const v = val(t, en, le); if (v !== null && v !== '') fields[name] = Array.isArray(v) ? v.map(n => +n.toFixed(4)).join(', ') : v; } } };
  take(i0, [[0x010f, 'Camera make'], [0x0110, 'Camera model'], [0x0131, 'Software'], [0x0132, 'Date'], [0x013b, 'Artist'], [0x8298, 'Copyright']]);
  const exP = find(i0, 0x8769), ex = exP ? entries(t, val(t, exP, le), le) : [];
  take(ex, [[0x9003, 'Date taken'], [0xa434, 'Lens'], [0xa431, 'Body serial no.'], [0xa430, 'Owner name'], [0x829a, 'Exposure'], [0x829d, 'F-number'], [0x8827, 'ISO']]);
  const gP = find(i0, 0x8825), gl = gP ? entries(t, val(t, gP, le), le) : [], ori = find(i0, 0x0112);
  let gps = null;
  if (gl.length) {
    const g = tag => { const en = find(gl, tag); return en ? val(t, en, le) : null; }, dms = a => (Array.isArray(a) && a.length === 3 ? a[0] + a[1] / 60 + a[2] / 3600 : null);
    let lat = dms(g(2)), lon = dms(g(4));
    if (lat !== null && lon !== null) { if (g(1) === 'S') lat = -lat; if (g(3) === 'W') lon = -lon; }
    gps = { lat, lon };
  }
  return { fields, gps, gP, gl, le, orientation: (ori && val(t, ori, le)) || 1 };
}

/* Zero the GPS block of a TIFF buffer in place (it becomes an empty IFD). */
export function blankGps(t) {
  const r = readTiff(t); if (!r || !r.gP) return false;
  const off = val(t, r.gP, r.le);
  for (const en of r.gl) if (en.size > 4 && en.v + en.size <= t.length) t.fill(0, en.v, en.v + en.size);
  t.fill(0, off, Math.min(t.length, off + 2 + r.gl.length * 12 + 4));
  return true;
}

/* ---------- JPEG ---------- */
function jpegParts(d) {
  if (d[0] !== 0xff || d[1] !== 0xd8) return null;
  const segs = []; let p = 2;
  while (p + 2 <= d.length) {
    if (d[p] !== 0xff) return null;
    const m = d[p + 1]; if (m === 0xff) { p++; continue; }
    if (m === 0xd9) return { segs, end: p };
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { segs.push({ m, s: p, e: p + 2 }); p += 2; continue; }
    const s = p, e = p + 2 + u16(d, p + 2, false); if (e > d.length) return null;
    p = e;
    if (m === 0xda) while (p + 1 < d.length && !(d[p] === 0xff && d[p + 1] !== 0 && d[p + 1] !== 0xff && !(d[p + 1] >= 0xd0 && d[p + 1] <= 0xd7))) p++;   // skip scan data
    segs.push({ m, s, e: p });
  }
  return { segs, end: d.length };
}
const kind = (d, g) => {
  const h = str(d, g.s + 4, g.s + 34);
  if (g.m === 0xe1) return h.startsWith('Exif\0') ? 'exif' : h.startsWith('http://ns.adobe.com/xap') ? 'xmp' : 'other';
  if (g.m === 0xed) return 'iptc';
  if (g.m === 0xfe) return 'comment';
  if (g.m === 0xe2 && h.startsWith('MPF\0')) return 'mpf';
  return 'other';
};
const xmpHasGps = (d, g) => /GPS(Latitude|Longitude)/.test(str(d, g.s, g.e));
const minExif = o => Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);   // EXIF holding only Orientation

/* What is hidden in this file? Returns null for formats this module cannot read. */
export function readMeta(d) {
  const meta = { type: '', fields: {}, gps: null, gpsInXmp: false, orientation: 1, extras: [] };
  const exif = t => { const r = readTiff(t); if (r) { Object.assign(meta.fields, r.fields); meta.gps = r.gps; meta.orientation = r.orientation; } };
  const xmp = hit => { meta.extras.push('XMP data'); if (hit) meta.gpsInXmp = true; };
  if (d[0] === 0xff && d[1] === 0xd8) {
    const p = jpegParts(d); if (!p) return null; meta.type = 'jpeg';
    for (const g of p.segs) { const k = kind(d, g); if (k === 'exif') exif(d.subarray(g.s + 10, g.e)); else if (k === 'xmp') xmp(xmpHasGps(d, g)); else if (k === 'iptc') meta.extras.push('Photoshop / IPTC data'); else if (k === 'comment') meta.extras.push('Comment'); }
    if (d.length - p.end - 2 > 16) meta.extras.push(`Hidden data after the image (${Math.round((d.length - p.end - 2) / 1024)} KB)`);
    return meta;
  }
  const ch = pngChunks(d); if (!ch) return null; meta.type = 'png';
  for (const c of ch) {
    if (c.type === 'eXIf') exif(d.subarray(c.s + 8, c.e - 4));
    else if (c.type === 'iTXt' && str(d, c.s + 8, c.s + 26) === 'XML:com.adobe.xmp') xmp(/GPS(Latitude|Longitude)/.test(str(d, c.s, c.e)));
    else if (/^(tEXt|zTXt|iTXt)$/.test(c.type)) { if (!meta.extras.includes('Text notes')) meta.extras.push('Text notes'); }
    else if (c.type === 'tIME') meta.extras.push('Modified time');
  }
  return meta;
}
export const found = m => !!(m.gps || Object.keys(m.fields).length || m.extras.length);

export function cleanMeta(d, mode) {            // mode: 'all' or 'gps'
  if (d[0] === 0xff && d[1] === 0xd8) return cleanJpeg(d, mode);
  if (pngChunks(d)) return cleanPng(d, mode);
  throw new Error('Only JPG and PNG files can be cleaned without re-saving.');
}

function cleanJpeg(d, mode) {
  const p = jpegParts(d); if (!p) throw new Error('This JPEG looks damaged.');
  const ori = readMeta(d).orientation, out = [d.subarray(0, 2)];
  for (const g of p.segs) {
    const k = kind(d, g);
    if (mode === 'all' && k !== 'other') continue;
    if (mode === 'gps' && k === 'xmp' && xmpHasGps(d, g)) continue;
    if (mode === 'gps' && k === 'exif') { const b = d.slice(g.s, g.e); blankGps(b.subarray(10)); out.push(b); continue; }
    out.push(d.subarray(g.s, g.e));
    if (mode === 'all' && g.m === 0xe0 && out.length === 2 && ori > 1 && ori < 9) out.push(minExif(ori));   // keep the photo's rotation
  }
  if (mode === 'all' && ori > 1 && ori < 9 && !out.some(b => b[1] === 0xe1)) out.splice(1, 0, minExif(ori));
  out.push(mode === 'all' ? Uint8Array.of(0xff, 0xd9) : d.subarray(p.segs.length ? p.segs[p.segs.length - 1].e : 2));
  return cat(out);
}

/* ---------- PNG ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
const KEEP = new Set('IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT bKGD hIST pHYs sPLT cICP acTL fcTL fdAT'.split(' '));
function pngChunks(d) {
  if (d[0] !== 0x89 || d[1] !== 0x50 || d[2] !== 0x4e || d[3] !== 0x47) return null;
  const out = []; let p = 8;
  while (p + 12 <= d.length) { const n = u32(d, p, false); if (p + 12 + n > d.length) break; out.push({ type: str(d, p + 4, p + 8), s: p, e: p + 12 + n }); p += 12 + n; }
  return out.length ? out : null;
}
function cleanPng(d, mode) {
  const out = [d.subarray(0, 8)];
  for (const c of pngChunks(d)) {
    if (mode === 'all') { if (KEEP.has(c.type)) out.push(d.subarray(c.s, c.e)); continue; }
    if (c.type === 'iTXt' && /GPS(Latitude|Longitude)/.test(str(d, c.s, c.e))) continue;
    if (c.type === 'eXIf') { const b = d.slice(c.s, c.e); blankGps(b.subarray(8, b.length - 4)); new DataView(b.buffer).setUint32(b.length - 4, crc(b.subarray(4, b.length - 4))); out.push(b); continue; }
    out.push(d.subarray(c.s, c.e));
  }
  return cat(out);
}
