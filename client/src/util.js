export const track = (tool) => fetch('/api/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool }) }).catch(() => {});
export const toast = (m) => window.dispatchEvent(new CustomEvent('toast', { detail: m }));
export const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(2) + ' MB' : (n / 1024).toFixed(1) + ' KB');
export const pdfBlob = (b) => new Blob([b], { type: 'application/pdf' });

/* Save a Blob. The object URL is released a few seconds later so big files finish downloading. */
export const download = (blob, name) => {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 8000);
};

/* canvas.toBlob as a promise that never resolves to null */
export const canvasBlob = (c, type = 'image/png', q) => new Promise((res, rej) =>
  c.toBlob(b => (b ? res(b) : rej(new Error('Could not create the image. It may be too large for this browser.'))), type, q));

/* Decode any browser-supported image. Falls back to <img> when createImageBitmap refuses a format. */
export async function loadImage(file) {
  try { return await createImageBitmap(file); } catch { /* fall through */ }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This image could not be opened. Try a JPG, PNG or WebP file.')); i.src = url; });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/* Draw an image onto a new canvas, optionally shrinking so its longest side is <= max */
export async function imageToCanvas(file, max = Infinity) {
  const im = await loadImage(file), W = im.width || im.naturalWidth, H = im.height || im.naturalHeight;
  const s = Math.min(1, max / Math.max(W, H)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * s)); c.height = Math.max(1, Math.round(H * s));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  im.close?.();
  return c;
}

export const errText = (e) => (e && (e.message || String(e))) || 'Something went wrong';
