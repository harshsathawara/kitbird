import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DropZone, Num, Progress } from '../ui.jsx';
import { PdfBeforeAfter, PdfPreview, useBuilt } from '../BeforeAfter.jsx';
import { download, kb, toast, errText, canvasBlob } from '../util.js';
pdfjs.GlobalWorkerOptions.workerSrc = worker;

async function render(file, scale) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise, out = [];
  for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i), vp = p.getViewport({ scale }), c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; out.push(c); }
  return out;
}
const jpg = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
const pdfBlob = b => new Blob([b], { type: 'application/pdf' });

export function CompressPdf() {
  const [f, setF] = useState(null), [limit, setLimit] = useState(200), [st, setSt] = useState(''), [o, setO] = useState(null), [busy, setBusy] = useState(false), [pct, setPct] = useState(-1);
  async function run() {
    setO(null); setBusy(true); setPct(0);
    try {
      setSt('Reading pages…'); const base = await render(f, 1.5); let best = null;
      const scaled = (c, s) => { if (s === 1.5) return c; const k = s / 1.5, t = document.createElement('canvas'); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t; };
      const steps = [[1.5, .75], [1.5, .55], [1.2, .6], [1, .55], [1, .4], [.8, .45], [.6, .4], [.5, .3]];
      for (let k = 0; k < steps.length; k++) {
        const [s, q] = steps[k]; setSt(`Trying smaller settings (${k + 1}/${steps.length})…`); setPct((k + 1) / steps.length);
        const d = await PDFDocument.create();
        for (const c0 of base) { const c = scaled(c0, s), im = await d.embedJpg(await (await canvasBlob(c, 'image/jpeg', q)).arrayBuffer()); d.addPage([c.width, c.height]).drawImage(im, { x: 0, y: 0, width: c.width, height: c.height }); }
        const bytes = await d.save(); if (!best || bytes.length < best.length) best = bytes;
        if (bytes.length <= limit * 1024) { setO(bytes); setSt(''); return; }
      }
      setO(best); setSt('Could not reach that size. This is the smallest possible, so try a higher limit.');
    } catch (e) { setSt(''); toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }
  return <div className="panel"><DropZone accept="application/pdf" onFiles={x => { setF(x); setO(null); setSt(''); }} />
    <Num l="Target size (KB)" v={limit} s={setLimit} min="10" /><button disabled={!f || busy || !(limit > 0)} onClick={run}>{busy ? 'Compressing…' : 'Compress'}</button>
    <p className="muted">Pages are converted to images, so text will not be selectable. Best for scanned documents and form uploads.</p>
    {busy && <Progress pct={pct} text={st} />}{!busy && st && <p className="notice">{st}</p>}
    {o && f && <div className="result"><p>{kb(f.size)} → <b>{kb(o.length)}</b></p>
      <PdfBeforeAfter before={f} after={o} beforeInfo={kb(f.size)} afterInfo={kb(o.length)} title="Check the quality before you download" note="Text is turned into pictures to make the file small. Zoom in to make sure it is still readable."
        actions={<button onClick={() => download(pdfBlob(o), 'compressed.pdf')}>Download</button>} /></div>}</div>;
}
export function PdfToJpg() {
  const [f, setF] = useState(null), [busy, setBusy] = useState(false);
  async function run() { setBusy(true);
    try { const cs = await render(f, 2); for (let i = 0; i < cs.length; i++) { download(await canvasBlob(cs[i], 'image/jpeg', .92), `page-${i + 1}.jpg`); await new Promise(r => setTimeout(r, 350)); }
      toast(`Saved ${cs.length} image${cs.length > 1 ? 's' : ''}. If your browser asks, allow multiple downloads.`);
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); } }
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} /><button disabled={!f || busy} onClick={run}>{busy ? 'Converting…' : 'Convert to JPG'}</button></div>;
}
export function PdfWatermark() {
  const [f, setF] = useState(null), [t, setT] = useState('CONFIDENTIAL'), [op, setOp] = useState(.25);
  const built = useBuilt(async () => { const d = await PDFDocument.load(await f.arrayBuffer()), font = await d.embedFont(StandardFonts.HelveticaBold);
    d.getPages().forEach(p => { const { width: w, height: h } = p.getSize(), sz = Math.min(w / (t.length * .5), 90), tw = font.widthOfTextAtSize(t, sz);
      p.drawText(t, { x: w / 2 - tw / 2 * Math.cos(Math.PI / 4), y: h / 2 - tw / 2 * Math.sin(Math.PI / 4), size: sz, font, color: rgb(.5, .5, .5), opacity: op, rotate: degrees(45) }); });
    return d.save(); }, [f, t, op], !!f && !!t);
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} /><label>Watermark text<input value={t} onChange={e => setT(e.target.value)} /></label>
    <label>Opacity {Math.round(op * 100)}%<input type="range" min=".05" max=".8" step=".05" value={op} onChange={e => setOp(+e.target.value)} /></label>
    {f && <PdfPreview file={f} built={built} filename="watermarked.pdf" title="See the watermark on your pages" label="Download watermarked PDF" />}</div>;
}
export function PageNumbers() {
  const [f, setF] = useState(null);
  const built = useBuilt(async () => { const d = await PDFDocument.load(await f.arrayBuffer()), font = await d.embedFont(StandardFonts.Helvetica), n = d.getPageCount();
    d.getPages().forEach((p, i) => { const s = `${i + 1} / ${n}`; p.drawText(s, { x: p.getWidth() / 2 - font.widthOfTextAtSize(s, 11) / 2, y: 20, size: 11, font }); });
    return d.save(); }, [f], !!f);
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} />
    {f && <PdfPreview file={f} built={built} filename="numbered.pdf" title="See the page numbers" label="Download numbered PDF" note="Numbers are added at the bottom centre of every page. Zoom in on the bottom edge to check." />}</div>;
}
export function OcrTool() {
  const [f, setF] = useState(null), [lang, setLang] = useState('eng'), [p, setP] = useState(0), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false);
  async function run() { setBusy(true); setTxt(''); setP(0); let w;
    try { const { createWorker } = await import('tesseract.js');
      w = await createWorker(lang, 1, { logger: m => m.status === 'recognizing text' && setP(m.progress) });
      const t = (await w.recognize(f)).data.text.trim(); setTxt(t || 'No text found. Try a sharper, larger photo.');
    } catch (e) { toast('⚠ Could not read the image. Language data needs internet the first time. ' + errText(e)); }
    finally { try { await w?.terminate(); } catch { /* ignore */ } setBusy(false); } }
  const copy = async () => { try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch { toast('Select the text and copy it manually'); } };
  return <div className="panel"><DropZone accept="image/*" onFiles={x => { setF(x); setTxt(''); }} />
    <label>Language<select value={lang} onChange={e => setLang(e.target.value)}><option value="eng">English</option><option value="hin">Hindi</option><option value="guj">Gujarati</option><option value="eng+hin">English + Hindi</option></select></label>
    <button disabled={!f || busy} onClick={run}>{busy ? `Reading… ${Math.round(p * 100)}%` : 'Extract text'}</button>
    {busy && <Progress pct={p || -1} text="Reading text (language data downloads the first time)" />}
    <p className="muted">Language data downloads on first use, so an internet connection is needed once.</p>
    {txt && <><textarea rows="10" value={txt} onChange={e => setTxt(e.target.value)} /><button onClick={copy}>Copy text</button></>}</div>;
}
const A = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' '), B = ',,Twenty,Thirty,Forty,Fifty,Sixty,Seventy,Eighty,Ninety'.split(',');
const words = n => n < 20 ? A[n] : n < 100 ? B[Math.floor(n / 10)] + (n % 10 ? ' ' + A[n % 10] : '') : n < 1000 ? A[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + words(n % 100) : '')
  : [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand']].map(([v, l]) => n >= v && (words(Math.floor(n / v)) + ' ' + l + (n % v ? ' ' + words(n % v) : ''))).find(Boolean);
export function NumberToWords() {
  const [n, setN] = useState(125075.5), r = Math.floor(n), p = Math.round((n - r) * 100);
  return <div className="panel"><Num l="Amount ₹" v={n} s={setN} step="0.01" /><div className="result"><h3>Rupees {words(r)}{p ? ` and ${words(p)} Paise` : ''} Only</h3></div></div>;
}
export function InvoiceMaker() {
  const [me, setMe] = useState('My Business, Ahmedabad'), [to, setTo] = useState('Customer Name'), [no, setNo] = useState('INV-001'), [gst, setGst] = useState(18),
    [items, setItems] = useState('Website design | 1 | 15000\nHosting | 12 | 500');
  async function run() {
    const d = await PDFDocument.create(), p = d.addPage([595, 842]), f = await d.embedFont(StandardFonts.Helvetica), b = await d.embedFont(StandardFonts.HelveticaBold);
    const T = (s, x, y, o = {}) => p.drawText(String(s), { x, y, size: 11, font: f, ...o });
    T('INVOICE', 50, 790, { size: 24, font: b, color: rgb(.31, .27, .9) }); T(`No: ${no}   Date: ${new Date().toLocaleDateString('en-IN')}`, 50, 765);
    T('From:', 50, 730, { font: b }); me.split('\n').forEach((l, i) => T(l, 50, 715 - i * 14)); T('Bill to:', 320, 730, { font: b }); to.split('\n').forEach((l, i) => T(l, 320, 715 - i * 14));
    let y = 640; ['Item', 'Qty', 'Rate', 'Amount'].forEach((h, i) => T(h, [50, 330, 400, 480][i], y, { font: b })); y -= 8; p.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1 }); y -= 18;
    let sub = 0; items.split('\n').filter(l => l.trim()).forEach(l => { const [n, q, r] = l.split('|').map(s => s.trim()), a = (+q || 0) * (+r || 0); sub += a;
      T(n.slice(0, 45), 50, y); T(q, 330, y); T(r, 400, y); T(a.toFixed(2), 480, y); y -= 18; });
    const g = sub * gst / 100; y -= 10; [['Subtotal', sub], [`CGST ${gst / 2}%`, g / 2], [`SGST ${gst / 2}%`, g / 2]].forEach(([l, v]) => { T(l, 400, y); T('Rs. ' + v.toFixed(2), 470, y); y -= 16; });
    T('TOTAL', 400, y - 4, { font: b }); T('Rs. ' + (sub + g).toFixed(2), 470, y - 4, { font: b });
    download(pdfBlob(await d.save()), `${no}.pdf`); }
  return <div className="panel"><div className="row"><label>Invoice no<input value={no} onChange={e => setNo(e.target.value)} /></label><Num l="GST %" v={gst} s={setGst} /></div>
    <label>Your details<textarea rows="3" value={me} onChange={e => setMe(e.target.value)} /></label><label>Customer details<textarea rows="3" value={to} onChange={e => setTo(e.target.value)} /></label>
    <label>Items (one per line: name | qty | rate)<textarea rows="5" value={items} onChange={e => setItems(e.target.value)} /></label><button onClick={run}>Generate PDF invoice</button></div>;
}

import { inr } from '../ui.jsx';
export function OrganizePdf() {
  const [f, setF] = useState(null), [pg, setPg] = useState([]);
  async function load(file) { setF(file); if (!file) return setPg([]); setPg((await render(file, .35)).map((c, i) => ({ i, th: c.toDataURL('image/jpeg', .6), del: false, rot: 0 }))); }
  const mv = (k, d) => { const a = [...pg]; [a[k], a[k + d]] = [a[k + d], a[k]]; setPg(a); }, up = (k, v) => setPg(pg.map((p, j) => j === k ? { ...p, ...v } : p));
  const built = useBuilt(async () => { const src = await PDFDocument.load(await f.arrayBuffer()), out = await PDFDocument.create(), keep = pg.filter(p => !p.del);
    (await out.copyPages(src, keep.map(p => p.i))).forEach((p, j) => { p.setRotation(degrees((p.getRotation().angle + keep[j].rot) % 360)); out.addPage(p); });
    return out.save(); }, [f, pg], !!f && pg.some(p => !p.del), 500);
  return <div className="panel"><DropZone accept="application/pdf" onFiles={load} />
    <div className="pages">{pg.map((p, k) => <div key={p.i} className={'pg' + (p.del ? ' del' : '')}><img src={p.th} alt="" style={{ transform: `rotate(${p.rot}deg)` }} />
      <div><button className="mini" disabled={!k} onClick={() => mv(k, -1)}>←</button><button className="mini" disabled={k === pg.length - 1} onClick={() => mv(k, 1)}>→</button>
        <button className="mini" onClick={() => up(k, { rot: (p.rot + 90) % 360 })}>↻</button><button className="mini" onClick={() => up(k, { del: !p.del })}>{p.del ? '↩' : '🗑'}</button></div></div>)}</div>
    {f && pg.length > 0 && <PdfPreview file={f} built={built} filename="organized.pdf" label="Save new PDF" independentPages title="Your PDF before and after reordering" note="Pick any page on each side to compare. The After side shows your new order." />}</div>;
}
export function SignPdf() {
  const [f, setF] = useState(null), [sig, setSig] = useState(null), [sigUrl, setSigUrl] = useState(''), [pages, setPages] = useState([]), [n, setN] = useState(0), [x, setX] = useState(60), [y, setY] = useState(85), [w, setW] = useState(25);
  const built = useBuilt(async () => { const d = await PDFDocument.load(await f.arrayBuffer()), bytes = await sig.arrayBuffer(), im = sig.type === 'image/png' ? await d.embedPng(bytes) : await d.embedJpg(bytes), p = d.getPage(n),
    { width: pw, height: ph } = p.getSize(), sw = pw * w / 100, sh = sw * im.height / im.width; p.drawImage(im, { x: pw * x / 100, y: ph - ph * y / 100 - sh, width: sw, height: sh }); return d.save(); }, [f, sig, n, x, y, w], !!(f && sig), 500);
  return <div className="panel"><DropZone accept="application/pdf" label="1. Choose the PDF" onFiles={async x => { setF(x); setN(0); setPages(x ? (await render(x, .6)).map(c => c.toDataURL('image/jpeg', .7)) : []); }} />
    <DropZone accept="image/png,image/jpeg" label="2. Choose your signature image (PNG with transparent background works best)" onFiles={x => { setSig(x); setSigUrl(x ? URL.createObjectURL(x) : ""); }} />
    {f && sig && pages[n] && <><label>Page {n + 1} of {pages.length}<input type="range" min="0" max={pages.length - 1} value={n} onChange={e => setN(+e.target.value)} /></label>
      <div style={{ position: 'relative', maxWidth: 420 }}><img src={pages[n]} alt="" style={{ width: '100%', border: '1px solid var(--c)' }} /><img src={sigUrl} alt="" style={{ position: 'absolute', left: x + '%', top: y + '%', width: w + '%' }} /></div>
      <label>Left / right<input type="range" min="0" max="95" value={x} onChange={e => setX(+e.target.value)} /></label><label>Up / down<input type="range" min="0" max="95" value={y} onChange={e => setY(+e.target.value)} /></label>
      <label>Size<input type="range" min="5" max="60" value={w} onChange={e => setW(+e.target.value)} /></label>
      <PdfPreview file={f} built={built} filename="signed.pdf" label="Sign & download" title="Your PDF before and after signing" note="The signature is placed on the page you chose above." /></>}</div>;
}
const sim = (P, r, n, x) => { const i = r / 1200, emi = i ? P * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1) : P / n; let b = P, ti = 0, m = 0; const rows = [];
  while (b > .5 && m < n + 1) { m++; const it = b * i; let pr = emi - it + x; if (pr > b) pr = b; b -= pr; ti += it; rows.push({ m, it, pr, b }); } return { emi, rows, ti, m }; };
export function LoanPlanner() {
  const [P, setP] = useState(5000000), [r, setR] = useState(8.5), [y, setY] = useState(20), [x, setX] = useState(5000);
  const base = sim(P, r, y * 12, 0), pre = sim(P, r, y * 12, x), yrs = {};
  pre.rows.forEach(o => { const k = Math.ceil(o.m / 12); yrs[k] = yrs[k] || { pr: 0, it: 0, b: 0 }; yrs[k].pr += o.pr; yrs[k].it += o.it; yrs[k].b = o.b; });
  const csv = () => download(new Blob(['Month,Interest,Principal,Balance\n' + pre.rows.map(o => [o.m, o.it, o.pr, o.b].map(v => Math.round(v)).join(',')).join('\n')], { type: 'text/csv' }), 'loan-schedule.csv');
  return <div className="panel"><div className="row"><Num l="Loan ₹" v={P} s={setP} /><Num l="Rate % p.a." v={r} s={setR} step=".1" /><Num l="Years" v={y} s={setY} /><Num l="Extra payment / month ₹" v={x} s={setX} /></div>
    <div className="result"><h3>EMI {inr(base.emi)} + extra {inr(x)}</h3><p>Loan ends in <b>{Math.floor(pre.m / 12)}y {pre.m % 12}m</b> instead of {y}y</p><p>Interest saved: <b>{inr(base.ti - pre.ti)}</b> (total interest {inr(pre.ti)})</p></div>
    <table className="tbl"><thead><tr><th>Year</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody>{Object.entries(yrs).map(([k, v]) => <tr key={k}><td>{k}</td><td>{inr(v.pr)}</td><td>{inr(v.it)}</td><td>{inr(v.b)}</td></tr>)}</tbody></table>
    <button onClick={csv}>Download monthly schedule (CSV)</button></div>;
}
function diff(a, b) { const A = a.split('\n'), B = b.split('\n'), L = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(0)); for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const o = []; let i = 0, j = 0; while (i < A.length && j < B.length) { if (A[i] === B[j]) { o.push([' ', A[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) o.push(['-', A[i++]]); else o.push(['+', B[j++]]); }
  while (i < A.length) o.push(['-', A[i++]]); while (j < B.length) o.push(['+', B[j++]]); return o; }
export function TextDiff() {
  const [a, setA] = useState(''), [b, setB] = useState(''), [d, setD] = useState(null);
  return <div className="panel"><div className="row"><textarea rows="8" style={{ flex: 1 }} placeholder="Original text" value={a} onChange={e => setA(e.target.value)} /><textarea rows="8" style={{ flex: 1 }} placeholder="Changed text" value={b} onChange={e => setB(e.target.value)} /></div>
    <button onClick={() => setD(diff(a, b))}>Compare</button>{d && <pre className="diff">{d.map(([t, s], k) => <div key={k} className={'d' + (t === '+' ? 'a' : t === '-' ? 'r' : '')}>{t} {s}</div>)}</pre>}</div>;
}
export function Encoder() {
  const [t, s] = useState(''), [m, setM] = useState('b64'), [o, setO] = useState('');
  const go = dec => { try { setO(m === 'b64' ? (dec ? new TextDecoder().decode(Uint8Array.from(atob(t.trim()), c => c.charCodeAt(0))) : btoa(Array.from(new TextEncoder().encode(t), b => String.fromCharCode(b)).join(''))) : (dec ? decodeURIComponent(t) : encodeURIComponent(t))); } catch { setO('Invalid input'); } };
  return <div className="panel"><label>Type<select value={m} onChange={e => setM(e.target.value)}><option value="b64">Base64</option><option value="url">URL</option></select></label><textarea rows="5" value={t} onChange={e => s(e.target.value)} />
    <div className="row"><button onClick={() => go(false)}>Encode</button><button onClick={() => go(true)}>Decode</button></div><textarea rows="5" readOnly value={o} /></div>;
}
