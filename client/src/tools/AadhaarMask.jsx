import { useEffect, useMemo, useRef, useState } from 'react';
import BeforeAfter from '../BeforeAfter.jsx';
import { Link } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DropZone, Progress } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, pdfBlob, toast, track } from '../util.js';
import { findRects } from '../pdfLogic.js';
import { FIRST8, aadhaarBoxes } from '../idLogic.js';
pdfjs.GlobalWorkerOptions.workerSrc = worker;
const MAX_PAGES = 10;

/* Covers the first 8 digits of an Aadhaar number in a PDF or photo. Pages are saved as flat images, so the hidden digits cannot be copied out. */
export default function AadhaarMask() {
  const [file, setFile] = useState(null), [pages, setPages] = useState([]), [cur, setCur] = useState(0), [busy, setBusy] = useState(''), [locked, setLocked] = useState(false), [draft, setDraft] = useState(null);
  const cv = useRef(), drag = useRef(null), ocrW = useRef(null), isPdf = !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
  useEffect(() => () => { ocrW.current?.then(w => w.terminate()).catch(() => {}); }, []);

  const ocr = async c => { ocrW.current ||= import('tesseract.js').then(m => m.createWorker('eng')); return (await (await ocrW.current).recognize(c)).data.words || []; };

  async function load(f) {
    setFile(f); setPages([]); setCur(0); setLocked(false); if (!f) return;
    try {
      const out = [];
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        setBusy('Opening the PDF…');
        let doc; try { doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise; } catch (e) { if (e?.name === 'PasswordException') { setLocked(true); return; } throw new Error('This PDF could not be opened.'); }
        if (doc.numPages > MAX_PAGES) throw new Error(`Please use a PDF with up to ${MAX_PAGES} pages.`);
        for (let i = 1; i <= doc.numPages; i++) {
          setBusy(`Looking for Aadhaar numbers: page ${i} of ${doc.numPages}…`);
          const pg = await doc.getPage(i), v1 = pg.getViewport({ scale: 1 }), sc = Math.min(2.5, 2400 / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale: sc });
          const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: vp }).promise;
          let boxes = findRects((await pg.getTextContent()).items, vp.transform, sc, FIRST8).map(r => ({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }));
          if (!boxes.length) boxes = aadhaarBoxes(await ocr(c));          // scanned page: read it with OCR instead
          out.push({ c, pw: v1.width, ph: v1.height, boxes });
        }
        doc.destroy();
      } else {
        setBusy('Reading the photo…'); const c = await imageToCanvas(f, 3000); out.push({ c, boxes: aadhaarBoxes(await ocr(c)) });
      }
      setPages(out); track('aadhaar-masking');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(''); }
  }

  const pg = pages[cur], total = pages.reduce((s, p) => s + p.boxes.length, 0);
  useEffect(() => {
    if (!pg || !cv.current) return; const c = cv.current, x = c.getContext('2d'); c.width = pg.c.width; c.height = pg.c.height; x.drawImage(pg.c, 0, 0);
    for (const b of [...pg.boxes, ...(draft ? [draft] : [])]) { x.fillStyle = '#000'; x.fillRect(b.x, b.y, b.w, b.h); x.strokeStyle = '#ef4444'; x.lineWidth = Math.max(2, c.width / 400); x.strokeRect(b.x, b.y, b.w, b.h); }   // red outline is preview only
  }, [pg, draft]);

  const cmp = useMemo(() => {                                  // Before | After of the page being edited (no red outlines in the After)
    if (!pg) return null;
    const k = Math.min(1, 1500 / Math.max(pg.c.width, pg.c.height)), mk = boxes => { const c = document.createElement('canvas'); c.width = Math.round(pg.c.width * k); c.height = Math.round(pg.c.height * k);
      const x = c.getContext('2d'); x.drawImage(pg.c, 0, 0, c.width, c.height); x.fillStyle = '#000'; boxes.forEach(b => x.fillRect(b.x * k, b.y * k, b.w * k, b.h * k)); return c.toDataURL('image/jpeg', 0.9); };
    return { b: mk([]), a: mk(pg.boxes) };
  }, [pg]);
  const setBoxes = fn => setPages(ps => ps.map((p, i) => i === cur ? { ...p, boxes: fn(p.boxes) } : p));
  const pt = e => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) * cv.current.width / r.width, (e.clientY - r.top) * cv.current.height / r.height]; };
  const box = ([a, b], [x, y]) => ({ x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(x - a), h: Math.abs(y - b) });
  const down = e => { drag.current = pt(e); e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { if (drag.current) setDraft(box(drag.current, pt(e))); };
  const up = e => {
    if (!drag.current) return; const s = drag.current, p = pt(e); drag.current = null; setDraft(null);
    if (Math.hypot(p[0] - s[0], p[1] - s[1]) < 5) { const k = pg.boxes.findIndex(b => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h); if (k >= 0) setBoxes(bs => bs.filter((_, i) => i !== k)); return; }   // a tap on a box removes it
    setBoxes(bs => [...bs, box(s, p)]);
  };

  async function save() {
    setBusy('Saving…');
    try {
      const flat = pages.map(p => { const c = document.createElement('canvas'); c.width = p.c.width; c.height = p.c.height; const x = c.getContext('2d'); x.drawImage(p.c, 0, 0); x.fillStyle = '#000'; p.boxes.forEach(b => x.fillRect(b.x, b.y, b.w, b.h)); return c; });
      const base = file.name.replace(/\.[^.]+$/, '');
      if (isPdf) {
        const pdf = await PDFDocument.create();
        for (let i = 0; i < flat.length; i++) { const im = await pdf.embedJpg(await (await canvasBlob(flat[i], 'image/jpeg', 0.9)).arrayBuffer()), p = pdf.addPage([pages[i].pw, pages[i].ph]); p.drawImage(im, { x: 0, y: 0, width: pages[i].pw, height: pages[i].ph }); }
        download(pdfBlob(await pdf.save()), base + '-masked.pdf');
      } else { const png = file.type === 'image/png'; download(await canvasBlob(flat[0], png ? 'image/png' : 'image/jpeg', 0.93), `${base}-masked.${png ? 'png' : 'jpg'}`); }
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(''); }
  }

  return (<div className="panel">
    <DropZone accept="image/*,application/pdf" onFiles={load} label="Drop your Aadhaar PDF or photo" hint="The first 8 digits get covered · processed on your device, nothing is uploaded" />
    {locked && <p className="err" role="alert">This PDF is password protected (e-Aadhaar files usually are). Remove the password with <Link to="/unlock-pdf">Unlock PDF</Link> first, then come back. The password is normally the first 4 letters of your name in capitals plus your birth year.</p>}
    {busy && <Progress pct={-1} text={busy} />}
    {pg && <>
      <p role="status">{total ? <>Covered the first 8 digits of <b>{total}</b> number{total > 1 ? 's' : ''}. </> : <b>No Aadhaar number was found automatically. </b>}Drag on the picture to cover anything else, tap a black box to remove it.</p>
      {pages.length > 1 && <div className="row"><button className="ghost" disabled={cur === 0} onClick={() => setCur(cur - 1)}>‹ Previous</button><span>Page {cur + 1} of {pages.length}</span><button className="ghost" disabled={cur === pages.length - 1} onClick={() => setCur(cur + 1)}>Next ›</button></div>}
      <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} style={{ maxWidth: '100%', maxHeight: 560, touchAction: 'none', cursor: 'crosshair', border: '1px solid rgba(0,0,0,.2)' }} aria-label="Page preview. Drag to cover more." />
      <div className="row"><button disabled={!!busy} onClick={save}>{isPdf ? 'Download masked PDF' : 'Download masked image'}</button>
        <button className="ghost" disabled={!pg.boxes.length} onClick={() => setBoxes(() => [])}>Clear boxes on this page</button></div>
      {cmp && <BeforeAfter before={cmp.b} after={cmp.a} beforeLabel="Original" afterLabel="Masked" title={pages.length > 1 ? `Page ${cur + 1}: original vs masked` : 'Original vs masked'}
        note="Zoom in on the number to confirm the first 8 digits are fully covered before you share the file."
        actions={<button disabled={!!busy} onClick={save}>{isPdf ? 'Download masked PDF' : 'Download masked image'}</button>} />}
    </>}
    <p className="muted crp-hint">Always check every page before you share the file. The QR code and your photo are not changed, so cover them too if you do not want to share them. PDFs are saved as flat page images, so the covered digits cannot be copied or recovered. Numbers are found with the PDF text or, for scans and photos, with OCR (the first scan downloads a small language file).</p>
  </div>);
}
