/* Exam and ID photo/signature presets plus the sizing maths. Pure functions: no React, no DOM.
   Sizes in cm are converted at 200 dpi. Portals change their rules, so every number is editable in the tool
   and presets with check: true are the ones to compare against the official notice first. */
const cm = v => Math.round(v / 2.54 * 200);
export const EXAMS = [
  { id: 'ssc', name: 'SSC', items: [
    { k: 'Photo', w: cm(3.5), h: cm(4.5), min: 20, max: 50, note: '3.5 × 4.5 cm, JPG' },
    { k: 'Signature', w: cm(4), h: cm(2), min: 10, max: 20, note: '4 × 2 cm, JPG', sig: true }] },
  { id: 'ibps', name: 'IBPS', items: [
    { k: 'Photo', w: 200, h: 230, min: 20, max: 50, note: '200 × 230 px, JPG' },
    { k: 'Signature', w: 140, h: 60, min: 10, max: 20, note: '140 × 60 px, JPG', sig: true },
    { k: 'Left thumb impression', w: 240, h: 240, min: 20, max: 50, note: '240 × 240 px, JPG' },
    { k: 'Handwritten declaration', w: 800, h: 400, min: 50, max: 100, note: '800 × 400 px, JPG', sig: true }] },
  { id: 'upsc', name: 'UPSC', items: [
    { k: 'Photo', w: 350, h: 350, min: 20, max: 300, note: 'JPG, 20–300 KB', check: true },
    { k: 'Signature', w: 350, h: 150, min: 20, max: 300, note: 'JPG, 20–300 KB', sig: true, check: true }] },
  { id: 'gpsc', name: 'GPSC', items: [
    { k: 'Photo', w: cm(3.5), h: cm(4.5), min: 15, max: 50, note: 'OJAS portal, JPG', check: true },
    { k: 'Signature', w: cm(4), h: cm(2), min: 10, max: 30, note: 'OJAS portal, JPG', sig: true, check: true }] },
  { id: 'pan', name: 'PAN', items: [
    { k: 'Photo', w: 213, h: 213, min: 5, max: 30, note: '213 × 213 px, JPG', check: true },
    { k: 'Signature', w: 400, h: 200, min: 5, max: 60, note: '400 × 200 px, JPG', sig: true, check: true }] },
  { id: 'id', name: 'Aadhaar / DOB proof', items: [
    { k: 'Document under 200 KB', w: 1200, h: 1600, min: 0, max: 200, note: 'Common portal limit. Edit the size if yours differs.', doc: true },
    { k: 'Document under 1 MB', w: 1600, h: 2200, min: 0, max: 1000, note: 'For portals that allow larger scans.', doc: true }] },
];

/* Where to draw a sw×sh source inside a dw×dh box. mode 'crop' fills the box; 'fit' shows the whole image. fx, fy (0..1) slide the crop. */
export function placeImage(sw, sh, dw, dh, { mode = 'crop', zoom = 1, fx = 0.5, fy = 0.5 } = {}) {
  const s = (mode === 'fit' ? Math.min(dw / sw, dh / sh) : Math.max(dw / sw, dh / sh)) * (mode === 'fit' ? 1 : zoom), w = sw * s, h = sh * s;
  return { x: (dw - w) * (mode === 'fit' ? 0.5 : fx), y: (dh - h) * (mode === 'fit' ? 0.5 : fy), w, h };
}

/* Make a scanned signature or handwriting crisp: stretch greys so paper turns white and ink turns dark. */
export function whiten(px, lo = 70, hi = 190) {
  for (let i = 0; i < px.length; i += 4) {
    const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2], v = Math.round(Math.min(255, Math.max(0, (l - lo) / (hi - lo) * 255)));
    px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
  }
}

/* Best JPEG quality at or under maxKB; if the file is under minKB, trailing zero bytes after the end of the image bring it up
   (browsers and portals ignore them). `encode(q)` resolves to a Blob. Returns { blob, ok, padded }. */
export async function fitRange(encode, minKB, maxKB, fit) {
  const r = await fit(encode, maxKB * 1024), floor = minKB * 1024;
  if (!r.ok || r.blob.size >= floor) return { blob: r.blob, ok: r.ok, padded: false };
  return { blob: new Blob([r.blob, new Uint8Array(floor - r.blob.size + 64)], { type: 'image/jpeg' }), ok: true, padded: true };
}
