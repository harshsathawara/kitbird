import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DropZone, Progress } from '../ui.jsx';
import { download, kb, toast, errText, canvasBlob, pdfBlob, imageToCanvas } from '../util.js';
import * as L from '../pdfLogic.js';
import { PdfBeforeAfter } from '../BeforeAfter.jsx';
import BeforeAfter from '../BeforeAfter.jsx';
pdfjs.GlobalWorkerOptions.workerSrc = worker;

const base = f => f.name.replace(/\.[^.]+$/, '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const Note = ({ children }) => <p className="muted" style={{ margin: 0, fontSize: 14 }}>{children}</p>;

/* open a PDF with pdf.js; password-protected files get a clear message instead of a stack trace */
async function openPdf(file) {
  try { return await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; }
  catch (e) { if (e && e.name === 'PasswordException') throw new Error('This PDF is password-protected. Remove the password first with the Unlock PDF tool.'); throw e; }
}
async function pageCanvas(pg, scale) {
  const vp = pg.getViewport({ scale }), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: x, viewport: vp }).promise; return c;
}
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

/* ====================================================================== */
/*  1. PROTECT PDF                                                         */
/* ====================================================================== */
export function ProtectPdf() {
  const [f, setF] = useState(null), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [show, setShow] = useState(false);
  const [noPrint, setNoPrint] = useState(false), [noCopy, setNoCopy] = useState(false), [noEdit, setNoEdit] = useState(false);
  const [busy, setBusy] = useState(false), [o, setO] = useState(null), [e, setE] = useState('');
  const bad = pw && pw.length < 4 ? 'Use at least 4 characters.' : pw2 && pw !== pw2 ? 'The two passwords do not match.' : '';
  async function run() {
    setBusy(true); setO(null); setE('');
    try {
      const { PDFDocument: P } = await import('@cantoo/pdf-lib');            // pdf-lib fork that supports encryption
      let doc;
      try { doc = await P.load(await f.arrayBuffer(), { updateMetadata: false }); }
      catch (x) { throw new Error(/encrypt|password/i.test(errText(x)) ? 'This PDF already has a password. Unlock it first, then protect it again.' : errText(x)); }
      await doc.encrypt({
        userPassword: pw, ownerPassword: hex(16),                                // random owner password so the restrictions below cannot be lifted by the user password
        permissions: { printing: noPrint ? false : 'highResolution', copying: !noCopy, modifying: !noEdit, annotating: !noEdit, fillingForms: !noEdit, contentAccessibility: true, documentAssembly: !noEdit },
      });
      const bytes = await doc.save();
      /* Verify before offering the file: it must refuse to open without the password and open with it. */
      let locked = false; try { await pdfjs.getDocument({ data: bytes.slice() }).promise; } catch (x) { locked = x && x.name === 'PasswordException'; }
      let opens = false; try { await pdfjs.getDocument({ data: bytes.slice(), password: pw }).promise; opens = true; } catch { /* stays false */ }
      if (!locked || !opens) throw new Error('Protection could not be verified, so the file was not saved. Please try again or report this PDF.');
      setO(bytes);
    } catch (x) { setE(errText(x)); } finally { setBusy(false); }
  }
  return <div className="panel"><DropZone accept="application/pdf" onFiles={x => { setF(x); setO(null); setE(''); }} />
    <div className="row">
      <label style={{ flex: 1, minWidth: 200 }}>Password to open the PDF<input type={show ? 'text' : 'password'} value={pw} onChange={x => setPw(x.target.value)} autoComplete="new-password" /></label>
      <label style={{ flex: 1, minWidth: 200 }}>Type it again<input type={show ? 'text' : 'password'} value={pw2} onChange={x => setPw2(x.target.value)} autoComplete="new-password" /></label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={show} onChange={x => setShow(x.target.checked)} />Show</label>
    </div>
    {bad && <p className="err" style={{ margin: 0 }}>{bad}</p>}
    <details><summary>Restrict what people can do (optional)</summary>
      <div className="row pad">{[['Block printing', noPrint, setNoPrint], ['Block copying text', noCopy, setNoCopy], ['Block editing', noEdit, setNoEdit]].map(([l, v, s]) =>
        <label key={l} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={v} onChange={x => s(x.target.checked)} />{l}</label>)}</div>
      <Note>Restrictions are honoured by most PDF apps but are weaker than the open-password itself.</Note></details>
    <button disabled={!f || busy || pw.length < 4 || pw !== pw2} onClick={run}>{busy ? 'Encrypting…' : 'Protect PDF'}</button>
    {e && <p className="err">{e}</p>}
    {o && <div className="result done"><h3>✓ Protected and verified</h3><p>The file now asks for your password to open. <b>If you forget it, it cannot be recovered</b>, so keep the original safe.</p>
      <button onClick={() => download(pdfBlob(o), `${base(f)}-protected.pdf`)}>Download protected PDF</button></div>}
    <Note>Your file never leaves this device.</Note></div>;
}

/* ====================================================================== */
/*  2. UNLOCK PDF                                                          */
/* ====================================================================== */
export function UnlockPdf() {
  const [f, setF] = useState(null), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [o, setO] = useState(null), [e, setE] = useState('');
  async function run() {
    setBusy(true); setO(null); setE('');
    try {
      const { PDFDocument: P } = await import('@cantoo/pdf-lib');
      let doc;
      try { doc = await P.load(await f.arrayBuffer(), pw ? { password: pw, updateMetadata: false } : { updateMetadata: false }); }
      catch (x) { throw new Error(/encrypt|password/i.test(errText(x)) ? (pw ? 'That password did not work. Check it and try again.' : 'This PDF needs a password to open. Enter it above.') : errText(x)); }
      const bytes = await doc.save();
      try { await pdfjs.getDocument({ data: bytes.slice() }).promise; } catch (x) { throw new Error(x && x.name === 'PasswordException' ? 'The password was removed incorrectly, so the file was not saved. Please try again.' : errText(x)); }
      setO(bytes);
    } catch (x) { setE(errText(x)); } finally { setBusy(false); }
  }
  return <div className="panel"><DropZone accept="application/pdf" onFiles={x => { setF(x); setO(null); setE(''); }} />
    <label>Current password (leave empty if the PDF only has editing/printing restrictions)<input type="password" value={pw} onChange={x => setPw(x.target.value)} autoComplete="off" /></label>
    <button disabled={!f || busy} onClick={run}>{busy ? 'Unlocking…' : 'Unlock PDF'}</button>
    {e && <p className="err">{e}</p>}
    {o && <div className="result done"><h3>✓ Password removed</h3><p>The new copy opens without a password.</p><button onClick={() => download(pdfBlob(o), `${base(f)}-unlocked.pdf`)}>Download unlocked PDF</button></div>}
    <Note>You must know the password. This tool cannot guess or crack passwords. Use it only on files you own or have permission to change.</Note></div>;
}

/* ====================================================================== */
/*  3. PDF TO WORD / TEXT                                                  */
/* ====================================================================== */
async function makeDocx(pages) {
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const kids = [];
  pages.forEach((paras, pi) => paras.forEach((p, k) => kids.push(new Paragraph({ pageBreakBefore: pi > 0 && k === 0, spacing: { after: 120 },
    children: [new TextRun({ text: p.text, bold: p.head, size: p.head ? 28 : 22 })] }))));
  if (!kids.length) kids.push(new Paragraph(''));
  return Packer.toBlob(new Document({ sections: [{ children: kids }] }));
}
export function PdfToWord() {
  const [f, setF] = useState(null), [busy, setBusy] = useState(false), [pct, setPct] = useState(-1), [res, setRes] = useState(null), [e, setE] = useState('');
  async function run() {
    setBusy(true); setRes(null); setE(''); setPct(0);
    try {
      const pdf = await openPdf(f), pages = []; let chars = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        const tc = await (await pdf.getPage(i)).getTextContent(), paras = L.toParagraphs(L.groupLines(tc.items));
        chars += paras.reduce((s, p) => s + p.text.length, 0); pages.push(paras); setPct(i / pdf.numPages);
      }
      setRes({ pages, chars, n: pdf.numPages });
    } catch (x) { setE(errText(x)); } finally { setBusy(false); }
  }
  const text = res ? res.pages.map(p => p.map(x => x.text).join('\n\n')).filter(Boolean).join('\n\n') : '';
  const scanned = res && res.chars < res.n * 25;
  return <div className="panel"><DropZone accept="application/pdf" onFiles={x => { setF(x); setRes(null); setE(''); }} />
    <button disabled={!f || busy} onClick={run}>{busy ? 'Reading…' : 'Extract text'}</button>
    {busy && <Progress pct={pct} text="Reading pages…" />}{e && <p className="err">{e}</p>}
    {res && (scanned
      ? <p className="notice">Little or no text was found, so this looks like a scanned PDF (pages are pictures). Use <Link to="/ocr-image-to-text">Image to Text (OCR)</Link> instead: export the pages with PDF to JPG first.</p>
      : <div className="result done"><h3>✓ {plural(res.n, 'page')}, {res.chars.toLocaleString('en-IN')} characters</h3>
        <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 220, overflow: 'auto', margin: '0 0 12px', fontFamily: 'inherit', fontSize: 14 }}>{text.slice(0, 1500)}{text.length > 1500 ? '\n…' : ''}</pre>
        <div className="row">
          <button onClick={async () => { try { download(await makeDocx(res.pages), `${base(f)}.docx`); } catch (x) { toast('⚠ ' + errText(x)); } }}>Download Word (.docx)</button>
          <button className="ghost" onClick={() => download(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${base(f)}.txt`)}>Download text (.txt)</button>
          <button className="ghost" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Could not copy'))}>Copy text</button>
        </div></div>)}
    <Note>Text and headings are carried over. Tables, columns and images are not reproduced, so expect to tidy the layout in Word.</Note></div>;
}

/* ====================================================================== */
/*  4. REDACT PDF                                                          */
/* ====================================================================== */
export function RedactPdf() {
  const [f, setF] = useState(null), [doc, setDoc] = useState(null), [n, setN] = useState(0), [cur, setCur] = useState(0);
  const [rects, setRects] = useState({}), [draft, setDraft] = useState(null), [q, setQ] = useState(''), [st, setSt] = useState('');
  const [busy, setBusy] = useState(false), [o, setO] = useState(null), [chk, setChk] = useState('');
  const cv = useRef(), wrap = useRef(), drag = useRef(null);

  useEffect(() => {
    let dead = false; setDoc(null); setRects({}); setCur(0); setO(null); setSt(''); setChk('');
    if (!f) return;
    openPdf(f).then(d => { if (!dead) { setDoc(d); setN(d.numPages); } }).catch(x => { if (!dead) toast('⚠ ' + errText(x)); });
    return () => { dead = true; };
  }, [f]);

  useEffect(() => {
    if (!doc) return; let dead = false, task;
    (async () => {
      const pg = await doc.getPage(cur + 1), vp = pg.getViewport({ scale: 1.4 }), c = cv.current; if (!c || dead) return;
      c.width = vp.width; c.height = vp.height; task = pg.render({ canvasContext: c.getContext('2d'), viewport: vp });
      try { await task.promise; } catch { /* cancelled */ }
    })();
    return () => { dead = true; if (task) task.cancel(); };
  }, [doc, cur]);

  const pos = e => { const r = wrap.current.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const down = e => { if (e.target.closest('.ap-x')) return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = pos(e); drag.current = { x, y }; setDraft({ x, y, w: 0, h: 0 }); };
  const move = e => { if (!drag.current) return; const [x, y] = pos(e), s = drag.current; setDraft({ x: Math.min(s.x, x), y: Math.min(s.y, y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) }); };
  const up = () => { const d = draft; drag.current = null; setDraft(null); if (d && d.w > 0.006 && d.h > 0.004) setRects(r => ({ ...r, [cur]: [...(r[cur] || []), d] })); };
  const drop = (pi, k) => setRects(r => ({ ...r, [pi]: (r[pi] || []).filter((_, j) => j !== k) }));
  const total = Object.values(rects).reduce((s, a) => s + a.length, 0);

  async function find(re, label) {
    if (!doc) return; setSt('Searching…');
    try {
      const next = { ...rects }; let added = 0;
      for (let i = 1; i <= n; i++) {
        const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
        const rs = L.findRects(tc.items, vp.transform, 1, re).map(r => ({ x: r.x / vp.width, y: r.y / vp.height, w: r.w / vp.width, h: r.h / vp.height }));
        if (rs.length) { next[i - 1] = [...(next[i - 1] || []), ...rs]; added += rs.length; }
      }
      setRects(next); setSt(added ? `Added ${plural(added, 'box')} for ${label}. Check each page before you apply.` : `No ${label} found. If this PDF is a scan, draw the boxes by hand.`);
    } catch (x) { setSt(''); toast('⚠ ' + errText(x)); }
  }
  async function apply() {
    setBusy(true); setO(null); setChk('');
    try {
      const src = await PDFDocument.load(await f.arrayBuffer()), out = await PDFDocument.create(), hit = [];
      for (let i = 0; i < n; i++) {
        const rs = rects[i];
        if (!rs || !rs.length) { const [p] = await out.copyPages(src, [i]); out.addPage(p); continue; }
        const pg = await doc.getPage(i + 1), v1 = pg.getViewport({ scale: 1 }), c = await pageCanvas(pg, Math.min(3, 3600 / Math.max(v1.width, v1.height)));
        const x = c.getContext('2d'); x.fillStyle = '#000'; rs.forEach(r => x.fillRect(r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height));
        const im = await out.embedJpg(await (await canvasBlob(c, 'image/jpeg', .92)).arrayBuffer());
        out.addPage([v1.width, v1.height]).drawImage(im, { x: 0, y: 0, width: v1.width, height: v1.height }); hit.push(i + 1);
      }
      const bytes = await out.save();
      const check = await pdfjs.getDocument({ data: bytes.slice() }).promise; let left = 0;                 // prove the redacted pages carry no text any more
      for (const p of hit) left += (await (await check.getPage(p)).getTextContent()).items.filter(it => it.str && it.str.trim()).length;
      setChk(left === 0 ? `Verified: the ${plural(hit.length, 'redacted page')} contain no selectable text.` : 'Warning: some text was still found on redacted pages. Do not share this file.');
      setO(bytes);
    } catch (x) { toast('⚠ ' + errText(x)); } finally { setBusy(false); }
  }
  const boxes = rects[cur] || [];
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} label="Drop the PDF to redact" />
    {doc && <>
      <div className="row"><b style={{ alignSelf: 'center' }}>Auto-find:</b>
        {Object.entries(L.PATTERNS).map(([k, p]) => <button key={k} className="ghost sm" onClick={() => find(p.re, p.label)}>{p.label}</button>)}
        <label style={{ flex: 1, minWidth: 160 }}><span className="sr">Search text</span><input value={q} placeholder="or type any word or phrase" onChange={e => setQ(e.target.value)} /></label>
        <button className="ghost sm" disabled={!q.trim()} onClick={() => find(new RegExp(L.escapeRe(q.trim()), 'gi'), `“${q.trim()}”`)}>Find</button></div>
      {st && <p className="notice">{st}</p>}
      <div className="row" style={{ alignItems: 'center' }}>
        <button className="ghost sm" disabled={cur === 0} onClick={() => setCur(cur - 1)}>◀ Prev</button>
        <b>Page {cur + 1} of {n}</b>
        <button className="ghost sm" disabled={cur >= n - 1} onClick={() => setCur(cur + 1)}>Next ▶</button>
        <span className="muted" style={{ marginLeft: 'auto', fontSize: 14 }}>Drag on the page to draw a black box. {plural(boxes.length, 'box')} here, {total} in total.</span></div>
      <div className="ap-stage" ref={wrap} style={{ maxWidth: 760, margin: '0 auto' }}>
        <canvas ref={cv} />
        <div className="ap-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {boxes.map((r, k) => <div key={k} className="ap-box" style={{ left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' }}>
            <button type="button" className="ap-x" aria-label="Remove this box" onClick={() => drop(cur, k)}>✕</button></div>)}
          {draft && <div className="ap-box draft" style={{ left: draft.x * 100 + '%', top: draft.y * 100 + '%', width: draft.w * 100 + '%', height: draft.h * 100 + '%' }} />}
        </div></div>
      <div className="row"><button disabled={!total || busy} onClick={apply}>{busy ? 'Redacting…' : `Apply ${plural(total, 'redaction')}`}</button>
        {total > 0 && <button className="ghost" onClick={() => { setRects({}); setSt(''); }}>Clear all boxes</button>}</div>
      {o && <div className="result done"><h3>✓ Redacted PDF ready</h3><p className={chk.startsWith('Warning') ? 'err' : 'ok'}>{chk}</p>
        <PdfBeforeAfter before={f} after={o} startPage={Math.min(...Object.keys(rects).filter(k => rects[k].length).map(k => +k + 1), n)} title="Your PDF before and after redaction" afterLabel="Redacted"
          note="Check that every sensitive detail is covered by a black box before you share the file."
          actions={<button onClick={() => download(pdfBlob(o), `${base(f)}-redacted.pdf`)}>Download redacted PDF</button>} /></div>}
      <Note>Pages with boxes are flattened into images, so the hidden text is truly gone. Other pages stay untouched. For a clean hand-off, also run Metadata Editor to remove author and software details.</Note></>}</div>;
}

/* ====================================================================== */
/*  5. WORD / EXCEL TO PDF                                                 */
/* ====================================================================== */
function htmlToBlocks(html) {
  const d = new DOMParser().parseFromString(html, 'text/html'), out = [], txt = el => L.cleanText(el.textContent).replace(/\s+/g, ' ').trim();
  const walk = el => { for (const n of el.children) {
    const tag = n.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) { const t = txt(n); if (t) out.push({ type: 'h', level: +tag[1], text: t }); }
    else if (tag === 'p') { const t = txt(n); out.push(t ? { type: 'p', text: t } : { type: 'gap' }); }
    else if (tag === 'ul' || tag === 'ol') [...n.children].forEach((li, i) => { const t = txt(li); if (t) out.push({ type: 'li', text: (tag === 'ol' ? `${i + 1}. ` : '• ') + t }); });
    else if (tag === 'table') [...n.querySelectorAll('tr')].forEach((tr, ri) => { const cells = [...tr.children].map(txt); if (cells.length) out.push({ type: 'row', cells, widths: cells.map(() => 1 / cells.length), bold: ri === 0 && !!tr.querySelector('th') }); });
    else walk(n);
  } };
  walk(d.body); return out;
}
function sheetBlocks(X, wb) {
  const out = []; let maxCols = 0;
  for (const name of wb.SheetNames) {
    let rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' }).map(r => r.map(c => L.cleanText(c)));
    while (rows.length && rows[rows.length - 1].every(c => !c.trim())) rows.pop(); if (!rows.length) continue;
    const cols = Math.max(...rows.map(r => r.length)); let used = cols;
    while (used > 1 && rows.every(r => !(r[used - 1] || '').trim())) used--;
    maxCols = Math.max(maxCols, used);
    const lens = Array.from({ length: used }, (_, c) => Math.min(30, Math.max(4, ...rows.slice(0, 200).map(r => (r[c] || '').length)))), sum = lens.reduce((a, b) => a + b, 0);
    out.push({ type: 'h', level: 2, text: name });
    rows.slice(0, 3000).forEach((r, ri) => out.push({ type: 'row', cells: Array.from({ length: used }, (_, c) => r[c] || ''), widths: lens.map(l => l / sum), bold: ri === 0 }));
    if (rows.length > 3000) out.push({ type: 'p', text: `… ${rows.length - 3000} more rows not shown.` });
    out.push({ type: 'gap' });
  }
  return { blocks: out, maxCols };
}
async function buildPdf(blocks, [pw, ph]) {
  const all = blocks.map(b => b.type === 'row' ? b.cells.join('') : b.text || '').join('');
  if (L.WINANSI.test(all)) {                                              // Latin text: real, selectable PDF text
    const doc = await PDFDocument.create(), fr = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold); let page;
    L.layoutBlocks(blocks, {
      newPage() { page = doc.addPage([pw, ph]); }, measure: (t, s, b) => (b ? fb : fr).widthOfTextAtSize(t, s),
      text: (x, y, t, s, b) => { if (t) page.drawText(t, { x, y: ph - y - s, size: s, font: b ? fb : fr, color: rgb(.07, .07, .07) }); },
      line: (x1, y1, x2, y2) => page.drawLine({ start: { x: x1, y: ph - y1 }, end: { x: x2, y: ph - y2 }, thickness: .5, color: rgb(.7, .7, .7) }),
    }, { pw, ph });
    return { bytes: await doc.save(), image: false };
  }
  /* Hindi, Gujarati, ₹ and other scripts: draw with the browser's own fonts, then embed the pages as images */
  const K = 2, pages = [], FONT = '"Noto Sans Gujarati","Noto Sans Devanagari","Nirmala UI","Shruti","Mangal",Arial,sans-serif'; let ctx;
  const setF = (s, b) => { ctx.font = `${b ? 'bold ' : ''}${s}px ${FONT}`; };
  L.layoutBlocks(blocks, {
    newPage() { const c = document.createElement('canvas'); c.width = pw * K; c.height = ph * K; ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.scale(K, K); ctx.fillStyle = '#111'; pages.push(c); },
    measure: (t, s, b) => { setF(s, b); return ctx.measureText(t).width; },
    text: (x, y, t, s, b) => { setF(s, b); ctx.fillStyle = '#111'; ctx.fillText(t, x, y + s * .85); },
    line: (x1, y1, x2, y2) => { ctx.strokeStyle = '#bbb'; ctx.lineWidth = .5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); },
  }, { pw, ph });
  const doc = await PDFDocument.create();
  for (const c of pages) { const im = await doc.embedJpg(await (await canvasBlob(c, 'image/jpeg', .88)).arrayBuffer()); doc.addPage([pw, ph]).drawImage(im, { x: 0, y: 0, width: pw, height: ph }); }
  return { bytes: await doc.save(), image: true };
}
export function OfficeToPdf() {
  const [f, setF] = useState(null), [busy, setBusy] = useState(false), [o, setO] = useState(null), [e, setE] = useState('');
  async function run() {
    setBusy(true); setO(null); setE('');
    try {
      const buf = await f.arrayBuffer(); let blocks, wide = false;
      if (/\.docx$/i.test(f.name)) {
        const mod = await import('mammoth/mammoth.browser'), mammoth = mod.default || mod;
        blocks = htmlToBlocks((await mammoth.convertToHtml({ arrayBuffer: buf })).value);
      } else if (/\.(xlsx|xls|csv)$/i.test(f.name)) {
        const X = await import('xlsx'), r = sheetBlocks(X, X.read(buf, { type: 'array' })); blocks = r.blocks; wide = r.maxCols > 6;
      } else throw new Error('Please choose a .docx, .xlsx, .xls or .csv file. Old .doc files need to be saved as .docx first.');
      if (!blocks.length) throw new Error('The file appears to be empty.');
      const A4 = [595.28, 841.89], r = await buildPdf(blocks, wide ? [A4[1], A4[0]] : A4); setO(r);
    } catch (x) { setE(errText(x)); } finally { setBusy(false); }
  }
  return <div className="panel"><DropZone accept=".docx,.xlsx,.xls,.csv" onFiles={x => { setF(x); setO(null); setE(''); }} label="Drop a Word or Excel file" hint="Word (.docx), Excel (.xlsx, .xls) or CSV" />
    <button disabled={!f || busy} onClick={run}>{busy ? 'Converting…' : 'Convert to PDF'}</button>
    {e && <p className="err">{e}</p>}
    {o && <div className="result done"><h3>✓ PDF ready · {kb(o.bytes.length)}</h3>
      {o.image && <p className="notice">This file contains Hindi, Gujarati or other special characters, so pages were drawn as images and the text is not selectable.</p>}
      <button onClick={() => download(pdfBlob(o.bytes), `${base(f)}.pdf`)}>Download PDF</button></div>}
    <Note>A clean text conversion: headings, paragraphs, lists and tables are kept. Images, colours, page headers and exact fonts are not. PowerPoint (.pptx) cannot be converted accurately in a browser.</Note></div>;
}

/* ====================================================================== */
/*  6. PDF METADATA EDITOR / REMOVER                                       */
/* ====================================================================== */
const META = [['Title', 'setTitle'], ['Author', 'setAuthor'], ['Subject', 'setSubject'], ['Keywords', 'setKeywords'], ['Creator', 'setCreator'], ['Producer', 'setProducer']];
const INFO_KEYS = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped'];
export function PdfMetadata() {
  const [f, setF] = useState(null), [m, setM] = useState(null), [xmp, setXmp] = useState(true), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    setM(null); setE(''); if (!f) return; let dead = false;
    f.arrayBuffer().then(b => PDFDocument.load(b, { updateMetadata: false })).then(d => {
      if (dead) return;
      setM({ Title: d.getTitle() || '', Author: d.getAuthor() || '', Subject: d.getSubject() || '', Keywords: d.getKeywords() || '', Creator: d.getCreator() || '', Producer: d.getProducer() || '',
        pages: d.getPageCount(), created: d.getCreationDate()?.toLocaleString(), modified: d.getModificationDate()?.toLocaleString(), hasXmp: !!d.catalog.get(PDFName.of('Metadata')) });
    }).catch(x => { if (!dead) setE(/encrypt/i.test(errText(x)) ? 'This PDF is password-protected. Unlock it first.' : errText(x)); });
    return () => { dead = true; };
  }, [f]);
  async function save(clear) {
    setBusy(true);
    try {
      const d = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false }), info = d.getInfoDict();
      if (clear) INFO_KEYS.forEach(k => info.delete(PDFName.of(k)));
      else {
        META.forEach(([k, fn]) => { const v = (m[k] || '').trim(); if (v) d[fn](k === 'Keywords' ? v.split(',').map(s => s.trim()).filter(Boolean) : v); else info.delete(PDFName.of(k)); });
      }
      if (xmp || clear) d.catalog.delete(PDFName.of('Metadata'));
      download(pdfBlob(await d.save({ updateFieldAppearances: false })), `${base(f)}-${clear ? 'clean' : 'edited'}.pdf`); toast(clear ? 'Metadata removed' : 'Metadata saved');
    } catch (x) { toast('⚠ ' + errText(x)); } finally { setBusy(false); }
  }
  const set = (k, v) => setM(o => ({ ...o, [k]: v }));
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} />{e && <p className="err">{e}</p>}
    {m && <>
      <p className="muted" style={{ margin: 0 }}>{plural(m.pages, 'page')}{m.created ? ` · created ${m.created}` : ''}{m.modified ? ` · modified ${m.modified}` : ''}{m.hasXmp ? ' · contains XMP metadata' : ''}</p>
      <div className="row">{META.map(([k]) => <label key={k} style={{ flex: '1 1 240px' }}>{k}<input value={m[k]} onChange={x => set(k, x.target.value)} placeholder={k === 'Keywords' ? 'comma, separated' : ''} /></label>)}</div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={xmp} onChange={x => setXmp(x.target.checked)} />Also remove the embedded XMP block (it can repeat the old title, author and software)</label>
      <div className="row"><button disabled={busy} onClick={() => save(false)}>Save changes</button><button className="ghost" disabled={busy} onClick={() => save(true)}>Remove all metadata</button></div>
      <Note>Removes document properties only. Text inside pages, and comment authors on annotations, are not changed. To hide page text, use Redact PDF.</Note></>}</div>;
}

/* ====================================================================== */
/*  7. COMPARE PDFs                                                        */
/* ====================================================================== */
const LIMIT = 40;
async function loadForCompare(file, onPage) {
  const pdf = await openPdf(file), n = Math.min(pdf.numPages, LIMIT), pages = [], texts = [];
  for (let i = 1; i <= n; i++) { const pg = await pdf.getPage(i); pages.push(await pageCanvas(pg, 1.2)); texts.push((await pg.getTextContent()).items.map(x => x.str).join(' ')); onPage(i / n); }
  return { pages, texts, total: pdf.numPages };
}
const onWhite = (c, w, h) => { const t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(c, 0, 0); return x.getImageData(0, 0, w, h); };
export function ComparePdf() {
  const [a, setA] = useState(null), [b, setB] = useState(null), [busy, setBusy] = useState(false), [pct, setPct] = useState(-1), [res, setRes] = useState(null);
  const [sel, setSel] = useState(0), [view, setView] = useState('diff'), [e, setE] = useState(''), cv = useRef();
  async function run() {
    setBusy(true); setRes(null); setE(''); setPct(0);
    try {
      const A = await loadForCompare(a, p => setPct(p / 2)), B = await loadForCompare(b, p => setPct(.5 + p / 2)), n = Math.max(A.pages.length, B.pages.length), rows = [];
      for (let i = 0; i < n; i++) {
        const ca = A.pages[i], cb = B.pages[i], td = L.wordDiff(A.texts[i] || '', B.texts[i] || ''), adds = td.filter(x => x.t === 'add').length, dels = td.filter(x => x.t === 'del').length;
        let diffC = null, changed = 0, area = 1;
        if (ca && cb) {
          const w = Math.max(ca.width, cb.width), h = Math.max(ca.height, cb.height), r = L.diffPixels(onWhite(ca, w, h).data, onWhite(cb, w, h).data, w, h);
          changed = r.count; area = w * h; diffC = document.createElement('canvas'); diffC.width = w; diffC.height = h; diffC.getContext('2d').putImageData(new ImageData(r.out, w, h), 0, 0);
        }
        rows.push({ ca, cb, diffC, changed, area, td, adds, dels, same: !!ca && !!cb && adds + dels === 0 && changed / area < 0.0005 });
      }
      setRes({ rows, A: A.total, B: B.total }); setSel(Math.max(0, rows.findIndex(r => !r.same))); setView('diff');
    } catch (x) { setE(errText(x)); } finally { setBusy(false); }
  }
  const row = res && res.rows[sel];
  useEffect(() => {
    const c = cv.current; if (!c || !row) return; const src = view === 'diff' ? row.diffC : view === 'a' ? row.ca : row.cb;
    if (!src) { c.width = 10; c.height = 10; return; } c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
  }, [row, view]);
  const changedPages = res ? res.rows.filter(r => !r.same).length : 0;
  return <div className="panel">
    <div className="row"><div style={{ flex: '1 1 260px' }}><DropZone accept="application/pdf" onFiles={x => { setA(x); setRes(null); }} label="Original (old) PDF" /></div>
      <div style={{ flex: '1 1 260px' }}><DropZone accept="application/pdf" onFiles={x => { setB(x); setRes(null); }} label="Changed (new) PDF" /></div></div>
    <button disabled={!a || !b || busy} onClick={run}>{busy ? 'Comparing…' : 'Compare'}</button>
    {busy && <Progress pct={pct} text="Rendering and comparing pages…" />}{e && <p className="err">{e}</p>}
    {res && <>
      <div className={'result' + (changedPages ? '' : ' done')}><h3>{changedPages ? `${plural(changedPages, 'page')} differ` : '✓ No differences found'}</h3>
        <p style={{ margin: 0 }}>Original: {plural(res.A, 'page')} · New: {plural(res.B, 'page')}{res.A !== res.B ? ' (page counts differ)' : ''}{Math.max(res.A, res.B) > LIMIT ? ` · only the first ${LIMIT} pages were compared` : ''}</p></div>
      <div className="ap-two">
        <div className="ap-list" role="listbox" aria-label="Pages">{res.rows.map((r, i) => <button key={i} className={'ghost ap-row' + (i === sel ? ' on' : '')} aria-selected={i === sel} onClick={() => setSel(i)}>
          <b>Page {i + 1}</b><small>{!r.ca ? 'only in new' : !r.cb ? 'only in original' : r.same ? 'identical' : `+${r.adds} −${r.dels} words · ${(r.changed / r.area * 100).toFixed(1)}% pixels`}</small></button>)}</div>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ marginBottom: 10 }}>{[['diff', 'Differences'], ['a', 'Original'], ['b', 'New'], ['text', 'Text changes']].map(([k, l]) =>
            <button key={k} className={'chip' + (view === k ? ' on' : '')} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
          {view === 'text'
            ? <div className="ap-txt">{row.td.length ? row.td.map((x, k) => <span key={k} className={'ap-' + x.t}>{x.w} </span>) : <span className="muted">No text on this page.</span>}
              {row.td.truncated && <p className="muted">Very long page: only the first 2,500 words were compared.</p>}</div>
            : <div className="ap-stage"><canvas ref={cv} /></div>}
          <Note>{view === 'diff' ? 'Red marks where the pages look different.' : view === 'text' ? 'Green = added in the new PDF, red strike-through = removed.' : ''}</Note></div></div></>}
  </div>;
}

/* ====================================================================== */
/*  8. DOCUMENT SCANNER                                                    */
/* ====================================================================== */
const defQuad = (w, h) => { const m = Math.round(Math.min(w, h) * .06); return [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]; };
function autoQuad(c) {
  const s = Math.min(1, 400 / Math.max(c.width, c.height)), t = document.createElement('canvas'); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s);
  const x = t.getContext('2d'); x.drawImage(c, 0, 0, t.width, t.height);
  const q = L.detectQuad(x.getImageData(0, 0, t.width, t.height).data, t.width, t.height); return q ? q.map(p => [p[0] / s, p[1] / s]) : null;
}
function flatten(sd, w, h, quad, filter, max) {
  const [W, H] = L.quadSize(quad, max), data = L.warpQuad(sd.data, w, h, quad, W, H); L.applyFilter(data, W, H, filter);
  const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0); return o;
}
export function DocScanner() {
  const [src, setSrc] = useState(null), [quad, setQuad] = useState(null), [filter, setFilter] = useState('enhance'), [pages, setPages] = useState([]);
  const [busy, setBusy] = useState(false), [size, setSize] = useState('a4'), [note, setNote] = useState('');
  const disp = useRef(), prev = useRef(), wrap = useRef(), sd = useRef(), cam = useRef(), drag = useRef(-1);
  const [cmp, setCmp] = useState(null);

  async function take(file) {
    if (!file) return;
    try { const c = await imageToCanvas(file, 2400); load(c); } catch (x) { toast('⚠ ' + errText(x)); }
  }
  function load(c) {
    sd.current = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const q = autoQuad(c); setNote(q ? '' : 'Could not find the page edges automatically. Drag the four yellow dots onto the corners of the page.');
    setQuad(q || defQuad(c.width, c.height)); setSrc(c);
  }
  useEffect(() => { if (src && disp.current) { disp.current.width = src.width; disp.current.height = src.height; disp.current.getContext('2d').drawImage(src, 0, 0); } }, [src]);
  useEffect(() => {
    if (!src || !quad) return;
    const id = setTimeout(() => { const o = flatten(sd.current, src.width, src.height, quad, filter, 700), p = prev.current; if (p) { p.width = o.width; p.height = o.height; p.getContext('2d').drawImage(o, 0, 0); }
      const t = document.createElement('canvas'), k = Math.min(1, 1400 / Math.max(src.width, src.height)); t.width = Math.round(src.width * k); t.height = Math.round(src.height * k); t.getContext('2d').drawImage(src, 0, 0, t.width, t.height);
      setCmp({ b: t.toDataURL('image/jpeg', .85), a: o.toDataURL('image/jpeg', .9) }); }, 120);
    return () => clearTimeout(id);
  }, [src, quad, filter]);

  const mv = e => {
    if (drag.current < 0 || !src) return; const r = wrap.current.getBoundingClientRect(), i = drag.current;
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * src.width, y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * src.height;
    setQuad(q => q.map((p, k) => k === i ? [x, y] : p));
  };
  function rotate() {
    const r = document.createElement('canvas'); r.width = src.height; r.height = src.width; const x = r.getContext('2d'); x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); load(r);
  }
  function add() {
    setBusy(true);
    setTimeout(() => {
      try {
        const o = flatten(sd.current, src.width, src.height, quad, filter, 2200), t = document.createElement('canvas'), s = 140 / Math.max(o.width, o.height);
        t.width = Math.max(1, Math.round(o.width * s)); t.height = Math.max(1, Math.round(o.height * s)); t.getContext('2d').drawImage(o, 0, 0, t.width, t.height);
        setPages(p => [...p, { id: Math.random().toString(36).slice(2), c: o, thumb: t.toDataURL('image/jpeg', .7) }]); setSrc(null); setQuad(null); sd.current = null; toast('Page added');
      } catch (x) { toast('⚠ ' + errText(x)); } finally { setBusy(false); }
    }, 30);
  }
  const shift = (i, d) => setPages(p => { const j = i + d; if (j < 0 || j >= p.length) return p; const n = [...p];[n[i], n[j]] = [n[j], n[i]]; return n; });
  async function exportPdf() {
    setBusy(true);
    try {
      const doc = await PDFDocument.create();
      for (const p of pages) {
        const im = await doc.embedJpg(await (await canvasBlob(p.c, 'image/jpeg', .88)).arrayBuffer());
        if (size === 'a4') {
          const land = im.width > im.height, pw = land ? 841.89 : 595.28, ph = land ? 595.28 : 841.89, s = Math.min((pw - 28) / im.width, (ph - 28) / im.height), w = im.width * s, h = im.height * s;
          doc.addPage([pw, ph]).drawImage(im, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
        } else { const s = 842 / Math.max(im.width, im.height); doc.addPage([im.width * s, im.height * s]).drawImage(im, { x: 0, y: 0, width: im.width * s, height: im.height * s }); }
      }
      download(pdfBlob(await doc.save()), 'scan.pdf');
    } catch (x) { toast('⚠ ' + errText(x)); } finally { setBusy(false); }
  }
  return <div className="panel">
    {!src && <>
      <DropZone accept="image/*" onFiles={take} label="Drop a photo of a document" hint="or click to choose from your gallery" />
      <div className="row"><button className="ghost" onClick={() => cam.current.click()}>📷 Take a photo</button>
        <input ref={cam} hidden type="file" accept="image/*" capture="environment" onChange={e => { take(e.target.files[0]); e.target.value = ''; }} /></div>
      <Note>Tip: lay the page on a dark surface with good light. The corners are detected for you and you can fine-tune them.</Note></>}
    {src && quad && <div className="ap-two">
      <div style={{ minWidth: 0 }}>
        <b>1. Adjust the corners</b>
        <div className="ap-stage" ref={wrap} onPointerMove={mv} onPointerUp={() => { drag.current = -1; }} onPointerCancel={() => { drag.current = -1; }} style={{ marginTop: 8 }}>
          <canvas ref={disp} />
          <svg className="ap-poly" viewBox={`0 0 ${src.width} ${src.height}`} preserveAspectRatio="none"><polygon points={quad.map(p => p.join(',')).join(' ')} /></svg>
          {quad.map((p, i) => <div key={i} className="ap-h" role="slider" aria-label={`Corner ${i + 1}`} style={{ left: p[0] / src.width * 100 + '%', top: p[1] / src.height * 100 + '%' }}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = i; }} />)}
        </div>
        {note && <p className="notice">{note}</p>}
        <div className="row pad"><button className="ghost sm" onClick={() => { const q = autoQuad(src); setQuad(q || defQuad(src.width, src.height)); }}>Auto-detect</button>
          <button className="ghost sm" onClick={() => setQuad(defQuad(src.width, src.height))}>Reset</button>
          <button className="ghost sm" onClick={rotate}>⟳ Rotate</button>
          <button className="ghost sm" onClick={() => { setSrc(null); setQuad(null); }}>Cancel</button></div></div>
      <div style={{ minWidth: 0 }}>
        <b>2. Choose a look</b>
        <div className="row" style={{ margin: '8px 0' }}>{[['enhance', 'Enhanced'], ['original', 'Original'], ['gray', 'Grey'], ['bw', 'Black & white']].map(([k, l]) =>
          <button key={k} className={'chip' + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}</div>
        <div className="ap-stage"><canvas ref={prev} /></div>
        <div className="row pad"><button disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add page to document'}</button></div></div></div>}
    {src && quad && cmp && <BeforeAfter before={cmp.b} after={cmp.a} beforeLabel="Your photo" afterLabel="Scanned page" title="Photo vs scanned page"
      note="Switch the look above (Enhanced, Grey, Black & white) and watch this update. Use Big screen to check the text is sharp."
      actions={<button disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add page to document'}</button>} />}
    {pages.length > 0 && <>
      <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
      <b>{plural(pages.length, 'page')} in your document</b>
      <div className="ap-thumbs">{pages.map((p, i) => <div key={p.id} className="ap-th"><img src={p.thumb} alt={`Page ${i + 1}`} />
        <div><button className="mini" aria-label="Move earlier" disabled={i === 0} onClick={() => shift(i, -1)}>◀</button><button className="mini" aria-label="Move later" disabled={i === pages.length - 1} onClick={() => shift(i, 1)}>▶</button>
          <button className="mini" aria-label="Delete page" onClick={() => setPages(a => a.filter(x => x.id !== p.id))}>✕</button></div></div>)}</div>
      <div className="row"><label>Page size<select value={size} onChange={e => setSize(e.target.value)}><option value="a4">A4 (fit with margin)</option><option value="image">Same as scan</option></select></label>
        <button disabled={busy} onClick={exportPdf}>{busy ? 'Building…' : 'Download PDF'}</button>
        {!src && <span className="muted" style={{ alignSelf: 'center' }}>Scan another page above to keep adding.</span>}</div></>}
  </div>;
}
