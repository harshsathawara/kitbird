/* Lazy-loads pdf.js only when a PDF needs a thumbnail, so the rest of the site stays light. */
let lib;
async function pdfjs() {
  if (!lib) { const [m, w] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]); m.GlobalWorkerOptions.workerSrc = w.default; lib = m; }
  return lib;
}
/* -> { pages, thumb }  (throws Error('locked') for password-protected files) */
export async function pdfInfo(file, width = 240) {
  const p = await pdfjs(); let doc;
  try { doc = await p.getDocument({ data: await file.arrayBuffer() }).promise; }
  catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'Password protected' : 'Cannot be read'); }
  try {
    const pg = await doc.getPage(1), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: width / v0.width });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise;
    return { pages: doc.numPages, thumb: c.toDataURL('image/jpeg', .72) };
  } finally { doc.destroy(); }
}

/* Open a PDF from bytes (copied, because pdf.js takes ownership of the buffer). Throws for unreadable or locked files. */
export async function openPdf(bytes, password) {
  const p = await pdfjs();
  return p.getDocument({ data: bytes.slice(), password }).promise;
}
/* Draw one page (1-based, clamped to the last page) to a JPEG data URL about `width` px wide. */
export async function renderPdfPage(doc, n, width = 1200) {
  const pg = await doc.getPage(Math.max(1, Math.min(doc.numPages, n))), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: width / v0.width });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: x, viewport: vp }).promise;
  return c.toDataURL('image/jpeg', 0.9);
}
