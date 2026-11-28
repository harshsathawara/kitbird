import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { download, kb, toast, track } from '../util.js';
pdfjs.GlobalWorkerOptions.workerSrc = worker;

/* ---------- small helpers ---------- */
const uid = (() => { let n = 0; return () => 'p' + (++n); })();
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const norm = a => ((a % 360) + 360) % 360;
const ICON = {
  rotR: ['M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8', 'M21 3v5h-5'],
  rotL: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  copy: ['M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  plus: ['M12 5v14', 'M5 12h14'],
  undo: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  redo: ['m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13'],
  left: ['M19 12H5', 'm12 19-7-7 7-7'],
  right: ['M5 12h14', 'm12 5 7 7-7 7'],
  rev: ['M7 3v18', 'm3 7 4-4 4 4', 'M17 21V3', 'm13 17 4 4 4-4'],
  down: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
  img: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'm21 15-5-5L5 21', 'M9 8h.01'],
  x: ['M18 6 6 18', 'm6 6 12 12'],
  check: ['M20 6 9 17l-5-5'],
  keep: ['M4 4h16v16H4z', 'm9 12 2 2 4-4'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6'],
};
const Ic = ({ n, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[n].map((d, i) => <path key={i} d={d} />)}</svg>;

async function imageToPdfBytes(file) {
  const d = await PDFDocument.create(), b = await file.arrayBuffer();
  const im = file.type === 'image/png' ? await d.embedPng(b) : await d.embedJpg(b);
  const k = Math.min(1, 842 / Math.max(im.width, im.height)), w = im.width * k, h = im.height * k;
  d.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h });
  return d.save();
}

function parseRange(str, n) {
  const out = new Set();
  str.split(',').forEach(part => {
    const m = part.trim().match(/^(\d*)\s*-\s*(\d*)$|^(\d+)$/);
    if (!m) return;
    if (m[3]) { const k = +m[3]; if (k >= 1 && k <= n) out.add(k - 1); return; }
    const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : n;
    for (let i = Math.max(1, a); i <= Math.min(n, b); i++) out.add(i - 1);
  });
  return out;
}

/* Stamp text on the page as the viewer sees it, even if the page is rotated */
function stamp(page, text, vx, vy, o) {
  const { x, y, width: W, height: H } = page.getMediaBox(), r = norm(page.getRotation().angle);
  let px = vx, py = vy;
  if (r === 90) { px = W - vy; py = vx; } else if (r === 180) { px = W - vx; py = H - vy; } else if (r === 270) { px = vy; py = H - vx; }
  page.drawText(text, { x: x + px, y: y + py, size: o.size, font: o.font, color: o.color, opacity: o.opacity, rotate: degrees((o.angle || 0) + r) });
}
const vdims = page => { const { width: W, height: H } = page.getMediaBox(), r = norm(page.getRotation().angle); return r % 180 ? [H, W] : [W, H]; };

/* tiny dependency-free ZIP writer (store, no compression: JPEGs are already compressed) */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    cd.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + sz;
  }
  const cdSize = cd.reduce((s, a) => s + a.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cd, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

const Btn = ({ i, t, f, d, cls = '' }) => <button className={'ps-b ' + cls} onClick={f} disabled={d} title={t} aria-label={t}><Ic n={i} s={17} /><span>{t}</span></button>;

const COLORS = { Gray: [.45, .45, .45], Red: [.8, .1, .1], Blue: [.1, .3, .8], Black: [0, 0, 0] };
const POS = { tl: 'Top left', tc: 'Top centre', tr: 'Top right', bl: 'Bottom left', bc: 'Bottom centre', br: 'Bottom right' };
const FMT = { n: '1', 'n / N': '1 / 10', 'Page n': 'Page 1', 'Page n of N': 'Page 1 of 10' };
const label = (fmt, n, N) => fmt === 'n' ? `${n}` : fmt === 'n / N' ? `${n} / ${N}` : fmt === 'Page n' ? `Page ${n}` : `Page ${n} of ${N}`;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export default function PdfStudio() {
  const srcs = useRef([]), pagesRef = useRef([]), past = useRef([]), future = useRef([]);
  const dragIds = useRef(null), last = useRef(null), fileRef = useRef();
  const [pages, setPagesRaw] = useState([]);
  const [thumbs, setThumbs] = useState({});
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState('');
  const [res, setRes] = useState(null);
  const [cw, setCw] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 140 : 170));
  const [wm, setWm] = useState({ on: false, text: 'CONFIDENTIAL', op: .25, color: 'Gray' });
  const [num, setNum] = useState({ on: false, pos: 'bc', fmt: 'n / N', start: 1 });
  const [meta, setMeta] = useState({ title: '', author: '' });
  const [range, setRange] = useState('');
  const [over, setOver] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [fileOver, setFileOver] = useState(false);
  const [tip, setTip] = useState(() => lsGet('ps-tip') !== '1');

  const commit = next => {
    past.current.push(pagesRef.current); if (past.current.length > 60) past.current.shift();
    future.current = []; pagesRef.current = next; setPagesRaw(next); setRes(null);
  };
  const jump = (from, to) => {
    const p = from.current.pop(); if (!p) return;
    to.current.push(pagesRef.current); pagesRef.current = p; setPagesRaw(p); setRes(null);
    setSel(s => new Set([...s].filter(id => p.some(x => x.id === id))));
  };
  const undo = () => jump(past, future), redo = () => jump(future, past);

  /* ---------- adding files ---------- */
  async function renderThumbs(s, doc) {
    let batch = {};
    for (let i = 1; i <= doc.numPages; i++) {
      const key = `${s}:${i - 1}`;
      try {
        const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(2, 300 / v0.width) });
        const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: vp }).promise;
        batch[key] = { url: c.toDataURL('image/jpeg', .72), w: v0.width, h: v0.height }; pg.cleanup();
      } catch { batch[key] = { url: null, w: 595, h: 842 }; }
      if (i % 3 === 0 || i === doc.numPages) { const b = batch; batch = {}; setThumbs(t => ({ ...t, ...b })); await tick(); }
    }
  }
  async function addFiles(list) {
    const files = [...list]; if (!files.length) return;
    setBusy('Reading your files…'); await tick(30);
    for (const f of files) {
      try {
        let bytes, isImg = /^image\/(jpeg|png)$/.test(f.type);
        if (isImg) bytes = new Uint8Array(await imageToPdfBytes(f));
        else if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) bytes = new Uint8Array(await f.arrayBuffer());
        else { toast(`${f.name}: only PDF, JPG and PNG are supported`); continue; }
        const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, s = srcs.current.length;
        srcs.current.push({ name: f.name, bytes, doc, size: f.size });
        commit([...pagesRef.current, ...Array.from({ length: doc.numPages }, (_, n) => ({ id: uid(), s, n, rot: 0 }))]);
        setMeta(m => m.title ? m : { ...m, title: f.name.replace(/\.[^.]+$/, '') });
        renderThumbs(s, doc);
      } catch (e) {
        toast(e?.name === 'PasswordException' ? `${f.name} is password-protected. Unlock it first, then add it here.` : `Could not open ${f.name}`);
      }
    }
    setBusy('');
  }

  /* ---------- selection ---------- */
  const ids = () => pagesRef.current.map(p => p.id);
  const pick = (id, e) => {
    const all = ids();
    setSel(s => {
      const n = new Set(s);
      if (e.shiftKey && last.current && all.includes(last.current)) { const a = all.indexOf(last.current), b = all.indexOf(id); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) n.add(all[i]); }
      else if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
    last.current = id;
  };
  const selectBy = fn => setSel(new Set(pagesRef.current.filter((p, i) => fn(i, p)).map(p => p.id)));

  /* ---------- page actions ---------- */
  const rot = (d, set = sel) => set.size && commit(pagesRef.current.map(p => set.has(p.id) ? { ...p, rot: norm(p.rot + d) } : p));
  const del = (set = sel) => { if (!set.size) return; commit(pagesRef.current.filter(p => !set.has(p.id))); setSel(new Set()); toast(`${set.size} page${set.size > 1 ? 's' : ''} removed · Ctrl+Z to undo`); };
  const dup = (set = sel) => { if (!set.size) return; const out = []; for (const p of pagesRef.current) { out.push(p); if (set.has(p.id)) out.push({ ...p, id: uid() }); } commit(out); };
  const keepOnly = () => { if (!sel.size) return; commit(pagesRef.current.filter(p => sel.has(p.id))); setSel(new Set()); };
  const reverse = () => commit([...pagesRef.current].reverse());
  const visSize = p => { const t = thumbs[`${p.s}:${p.n}`], b = t ? [t.w, t.h] : [p.w || 595, p.h || 842]; return p.rot % 180 ? [b[1], b[0]] : b; };
  const addBlank = () => {
    const cur = pagesRef.current; let at = cur.length; cur.forEach((p, i) => { if (sel.has(p.id)) at = i + 1; });
    const ref = cur[Math.max(0, at - 1)], [w, h] = ref ? visSize(ref) : [595, 842], next = [...cur];
    next.splice(at, 0, { id: uid(), s: -1, n: 0, rot: 0, w, h }); commit(next);
  };
  const move = dir => {
    const a = [...pagesRef.current];
    if (dir < 0) { for (let i = 1; i < a.length; i++) if (sel.has(a[i].id) && !sel.has(a[i - 1].id)) [a[i - 1], a[i]] = [a[i], a[i - 1]]; }
    else { for (let i = a.length - 2; i >= 0; i--) if (sel.has(a[i].id) && !sel.has(a[i + 1].id)) [a[i + 1], a[i]] = [a[i], a[i + 1]]; }
    commit(a);
  };
  const removeFile = s => { commit(pagesRef.current.filter(p => p.s !== s)); setSel(new Set()); };

  /* ---------- drag to reorder ---------- */
  const dStart = (e, id) => {
    dragIds.current = sel.has(id) ? pagesRef.current.filter(p => sel.has(p.id)).map(p => p.id) : [id];
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'pages'); setDragging(true);
  };
  const dDrop = (e, target) => {
    e.preventDefault(); e.stopPropagation(); setOver(null); setDragging(false);
    const m = dragIds.current; dragIds.current = null; if (!m || m.includes(target)) return;
    const cur = pagesRef.current, moving = cur.filter(p => m.includes(p.id)), rest = cur.filter(p => !m.includes(p.id));
    const at = target === 'end' ? rest.length : rest.findIndex(p => p.id === target); rest.splice(at, 0, ...moving); commit(rest);
  };

  /* ---------- export ---------- */
  async function build(list) {
    const out = await PDFDocument.create(), libs = {}, seen = {}, groups = {};
    const keyOf = p => { const k = `${p.s}:${p.n}`; seen[k] = (seen[k] || 0) + 1; return `${k}:${seen[k] - 1}`; };
    const keys = list.map(p => p.s < 0 ? null : keyOf(p));
    list.forEach((p, i) => { if (p.s < 0) return; const r = +keys[i].split(':')[2], g = `${p.s}:${r}`; (groups[g] = groups[g] || new Set()).add(p.n); });
    const copied = {};
    for (const [g, set] of Object.entries(groups)) {
      const s = +g.split(':')[0], r = g.split(':')[1], idx = [...set];
      libs[s] = libs[s] || await PDFDocument.load(srcs.current[s].bytes, { ignoreEncryption: true, updateMetadata: false });
      (await out.copyPages(libs[s], idx)).forEach((pg, j) => { copied[`${s}:${idx[j]}:${r}`] = pg; });
    }
    list.forEach((p, i) => {
      if (p.s < 0) { const pg = out.addPage([p.w || 595, p.h || 842]); pg.setRotation(degrees(0)); return; }
      const pg = copied[keys[i]]; pg.setRotation(degrees(norm(pg.getRotation().angle + p.rot))); out.addPage(pg);
    });
    const N = out.getPageCount(), pgs = out.getPages();
    if (wm.on && wm.text.trim()) {
      const font = await out.embedFont(StandardFonts.HelveticaBold), c = COLORS[wm.color], t = wm.text.trim();
      pgs.forEach(pg => {
        const [vw, vh] = vdims(pg), tw0 = font.widthOfTextAtSize(t, 100), size = Math.min(120, 100 * .62 * Math.hypot(vw, vh) / tw0), tw = font.widthOfTextAtSize(t, size), k = Math.SQRT1_2;
        stamp(pg, t, vw / 2 - (tw / 2) * k + .3 * size * k, vh / 2 - (tw / 2) * k - .3 * size * k, { size, font, color: rgb(...c), opacity: wm.op, angle: 45 });
      });
    }
    if (num.on) {
      const font = await out.embedFont(StandardFonts.Helvetica), size = 11, m = 26;
      pgs.forEach((pg, i) => {
        const [vw, vh] = vdims(pg), s = label(num.fmt, num.start + i, num.start + N - 1), tw = font.widthOfTextAtSize(s, size);
        const vx = num.pos[1] === 'l' ? m : num.pos[1] === 'r' ? vw - m - tw : (vw - tw) / 2, vy = num.pos[0] === 'b' ? m : vh - m - size;
        stamp(pg, s, vx, vy, { size, font, color: rgb(.2, .2, .2), opacity: 1 });
      });
    }
    out.setTitle(meta.title || ''); out.setAuthor(meta.author || ''); out.setCreator('Kitbird PDF Studio'); out.setProducer('Kitbird');
    return out.save({ useObjectStreams: true });
  }
  async function exportPdf(onlySel) {
    const list = onlySel ? pagesRef.current.filter(p => sel.has(p.id)) : pagesRef.current; if (!list.length) return;
    setBusy('Building your PDF…'); await tick(40);
    try {
      const bytes = await build(list), blob = new Blob([bytes], { type: 'application/pdf' });
      const base = (meta.title || 'document').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'document';
      const name = onlySel ? 'selected-pages.pdf' : srcs.current.length > 1 ? 'merged.pdf' : `${base}-edited.pdf`;
      download(blob, name); setRes({ name, size: bytes.length, pages: list.length, blob }); track('pdf-studio');
    } catch (e) { toast('Could not build the PDF: ' + (e.message || 'unknown error')); }
    setBusy('');
  }
  async function exportJpg(onlySel) {
    const list = onlySel ? pagesRef.current.filter(p => sel.has(p.id)) : pagesRef.current; if (!list.length) return;
    const files = [];
    try {
      for (let i = 0; i < list.length; i++) {
        setBusy(`Rendering image ${i + 1} of ${list.length}…`); await tick();
        const p = list[i], c = document.createElement('canvas'), g = c.getContext('2d');
        if (p.s < 0) { c.width = Math.round((p.w || 595) * 2); c.height = Math.round((p.h || 842) * 2); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
        else {
          const pg = await srcs.current[p.s].doc.getPage(p.n + 1), vp = pg.getViewport({ scale: 2, rotation: norm(pg.rotate + p.rot) });
          c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: g, viewport: vp }).promise; pg.cleanup();
        }
        const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
        files.push({ name: `page-${String(i + 1).padStart(list.length > 99 ? 3 : 2, '0')}.jpg`, data: new Uint8Array(await b.arrayBuffer()) });
      }
      if (files.length === 1) download(new Blob([files[0].data], { type: 'image/jpeg' }), files[0].name);
      else download(zipStore(files), 'pdf-pages.zip');
      track('pdf-studio');
    } catch (e) { toast('Could not create images: ' + (e.message || 'unknown error')); }
    setBusy('');
  }

  /* ---------- keyboard shortcuts ---------- */
  useEffect(() => {
    const k = e => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !pagesRef.current.length) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
      if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && key === 'y') { e.preventDefault(); redo(); }
      else if (mod && key === 'a') { e.preventDefault(); selectBy(() => true); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); del(); }
      else if (e.key === 'Escape') setSel(new Set());
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  /* ---------- render ---------- */
  const N = pages.length, S = sel.size, totalKb = srcs.current.reduce((a, s) => a + (s.size || 0), 0);
  const inFiles = e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setFileOver(true); } };
  const wrap = { onDragOver: inFiles, onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) setFileOver(false); }, onDrop: e => { if (e.dataTransfer.files.length) { e.preventDefault(); setFileOver(false); addFiles(e.dataTransfer.files); } } };
  const picker = <input ref={fileRef} hidden type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />;

  if (!N) return (<div className="ps" {...wrap}>
    <div className={'ps-empty' + (fileOver ? ' over' : '')} role="button" tabIndex={0} onClick={() => fileRef.current.click()} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && fileRef.current.click()}>
      {picker}
      <div className="ps-eico"><Ic n="file" s={34} /></div>
      <h2>{busy || 'Drop your PDFs here'}</h2>
      <p>Add one or many PDFs (even JPG or PNG images). Everything stays on your device.</p>
      <span className="ps-cta"><Ic n="plus" s={18} /> Choose files</span>
      <ul className="ps-caps" aria-label="What you can do">{['Merge', 'Reorder', 'Rotate', 'Delete', 'Duplicate', 'Watermark', 'Page numbers', 'Export JPG'].map(c => <li key={c}>{c}</li>)}</ul>
    </div>
    <Link className="ps-how" to="/pdf-studio-guide"><Ic n="book" s={18} /> New here? See how PDF Studio works <span aria-hidden="true">→</span></Link>
  </div>);

  return (<div className={'ps' + (fileOver ? ' dropping' : '')} {...wrap}>
    {picker}
    {fileOver && <div className="ps-dropov"><b>Drop to add these files</b></div>}

    <div className="ps-files">
      {srcs.current.map((s, i) => { const c = pages.filter(p => p.s === i).length; return c ? <span key={i} className="ps-chip"><Ic n="file" s={14} /><em title={s.name}>{s.name}</em><small>{c}p</small><button aria-label={`Remove ${s.name}`} onClick={() => removeFile(i)}><Ic n="x" s={13} /></button></span> : null; })}
      <button className="ps-add" onClick={() => fileRef.current.click()}><Ic n="plus" s={16} /> Add files</button>
      <Link className="ps-guide" to="/pdf-studio-guide"><Ic n="book" s={15} /> How it works</Link>
    </div>

    <div className="ps-tb" role="toolbar" aria-label="Page tools">
      <Btn i="undo" t="Undo" f={undo} d={!past.current.length} /><Btn i="redo" t="Redo" f={redo} d={!future.current.length} /><i className="sep" />
      <Btn i="rotL" t="Rotate left" f={() => rot(-90)} d={!S} /><Btn i="rotR" t="Rotate right" f={() => rot(90)} d={!S} />
      <Btn i="copy" t="Duplicate" f={() => dup()} d={!S} /><Btn i="trash" t="Delete" f={() => del()} d={!S} cls="dng" /><Btn i="keep" t="Keep only selected" f={keepOnly} d={!S} /><i className="sep" />
      <Btn i="left" t="Move earlier" f={() => move(-1)} d={!S} /><Btn i="right" t="Move later" f={() => move(1)} d={!S} />
      <Btn i="plus" t="Blank page" f={addBlank} /><Btn i="rev" t="Reverse order" f={reverse} />
    </div>

    <div className="ps-sel">
      <div className="ps-seg" role="group" aria-label="Select pages">
        <button onClick={() => selectBy(() => true)}>All</button><button onClick={() => setSel(new Set())} disabled={!S}>None</button>
        <button onClick={() => selectBy(i => i % 2 === 0)}>Odd</button><button onClick={() => selectBy(i => i % 2 === 1)}>Even</button>
        <button onClick={() => selectBy((i, p) => !sel.has(p.id))}>Invert</button>
      </div>
      <label className="ps-range"><span className="sr">Select page numbers</span><input value={range} placeholder="Pages: 1-3, 7, 10-" inputMode="text" onChange={e => setRange(e.target.value)} onKeyDown={e => e.key === 'Enter' && setSel(new Set([...parseRange(range, N)].map(i => pagesRef.current[i].id)))} /></label>
      <button className="ps-go" onClick={() => setSel(new Set([...parseRange(range, N)].map(i => pagesRef.current[i].id)))} disabled={!range.trim()}>Select</button>
      <label className="ps-zoom"><span>Size</span><input type="range" min="100" max="280" step="10" value={cw} onChange={e => setCw(+e.target.value)} aria-label="Thumbnail size" /></label>
    </div>

    {tip && <div className="ps-tip"><b>Tip:</b> <span className="hide-touch">click pages to select, shift-click for a range, drag to reorder.</span><span className="show-touch">tap pages to select, then use the toolbar to rotate, delete or move them.</span> Mistakes? Undo is always there.
      <button aria-label="Dismiss tip" onClick={() => { setTip(false); lsSet('ps-tip', '1'); }}><Ic n="x" s={14} /></button></div>}

    {busy && <div className="ps-busy" role="status"><span className="spin" />{busy}</div>}

    <div className="ps-grid" style={{ '--cw': cw + 'px' }} role="list" aria-label="Pages">
      {pages.map((p, i) => {
        const t = thumbs[`${p.s}:${p.n}`], on = sel.has(p.id), rotated = p.rot % 180 !== 0;
        const base = t ? t.w / t.h : p.s < 0 ? (p.w || 595) / (p.h || 842) : .707, asp = rotated ? 1 / base : base;
        return (<div key={p.id} role="listitem" className={'ps-pg' + (on ? ' on' : '') + (over === p.id ? ' over' : '')} draggable
          onDragStart={e => dStart(e, p.id)} onDragEnd={() => { setDragging(false); setOver(null); dragIds.current = null; }}
          onDragOver={e => { if (dragIds.current) { e.preventDefault(); setOver(p.id); } }} onDrop={e => { if (dragIds.current) dDrop(e, p.id); }} onClick={e => pick(p.id, e)}>
          <div className="ps-th" style={{ aspectRatio: asp }}>
            {t?.url ? <img src={t.url} alt={`Page ${i + 1}`} draggable={false} style={{ width: rotated ? `${100 * base}%` : '100%', transform: `translate(-50%,-50%) rotate(${p.rot}deg)` }} />
              : p.s < 0 ? <span className="ps-blank">Blank page</span> : <span className="ps-sk" />}
            {wm.on && wm.text.trim() && <i className="ps-wmo" style={{ fontSize: `${Math.min(15, 120 / Math.max(wm.text.length, 5))}cqw`, opacity: wm.op + .1, color: `rgb(${COLORS[wm.color].map(v => v * 255).join(',')})` }}>{wm.text}</i>}
            {num.on && <i className={'ps-pno ' + num.pos}>{label(num.fmt, num.start + i, num.start + N - 1)}</i>}
          </div>
          <span className="ps-chk" aria-hidden="true">{on && <Ic n="check" s={13} />}</span>
          <span className="ps-n">{i + 1}</span>
          {p.s >= 0 && srcs.current.length > 1 && <span className="ps-src" title={srcs.current[p.s].name}>{srcs.current[p.s].name.replace(/\.[^.]+$/, '').slice(0, 14)}</span>}
          <div className="ps-q" onClick={e => e.stopPropagation()}>
            <button aria-label={`Rotate page ${i + 1}`} title="Rotate" onClick={() => rot(90, new Set([p.id]))}><Ic n="rotR" s={15} /></button>
            <button aria-label={`Duplicate page ${i + 1}`} title="Duplicate" onClick={() => dup(new Set([p.id]))}><Ic n="copy" s={15} /></button>
            <button aria-label={`Delete page ${i + 1}`} title="Delete" className="dng" onClick={() => del(new Set([p.id]))}><Ic n="trash" s={15} /></button>
          </div>
        </div>);
      })}
      {dragging && <div className={'ps-pg ps-end' + (over === 'end' ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver('end'); }} onDrop={e => dDrop(e, 'end')}>Drop here to move to the end</div>}
    </div>

    <section className="ps-fin" aria-label="Finishing touches">
      <h3>Finishing touches <small>optional</small></h3>
      <details className="ps-d" open={wm.on}><summary><span>Watermark</span><label className="ps-sw" onClick={e => e.stopPropagation()}><input type="checkbox" checked={wm.on} onChange={e => setWm({ ...wm, on: e.target.checked })} /><i /><span className="sr">Enable watermark</span></label></summary>
        <div className="ps-fields"><label>Text<input value={wm.text} maxLength={40} onChange={e => setWm({ ...wm, text: e.target.value })} /></label>
          <label>Colour<select value={wm.color} onChange={e => setWm({ ...wm, color: e.target.value })}>{Object.keys(COLORS).map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Opacity {Math.round(wm.op * 100)}%<input type="range" min=".05" max=".8" step=".05" value={wm.op} onChange={e => setWm({ ...wm, op: +e.target.value })} /></label></div></details>
      <details className="ps-d" open={num.on}><summary><span>Page numbers</span><label className="ps-sw" onClick={e => e.stopPropagation()}><input type="checkbox" checked={num.on} onChange={e => setNum({ ...num, on: e.target.checked })} /><i /><span className="sr">Enable page numbers</span></label></summary>
        <div className="ps-fields"><label>Position<select value={num.pos} onChange={e => setNum({ ...num, pos: e.target.value })}>{Object.entries(POS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Style<select value={num.fmt} onChange={e => setNum({ ...num, fmt: e.target.value })}>{Object.entries(FMT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Start at<input type="number" min="1" value={num.start} onChange={e => setNum({ ...num, start: Math.max(1, +e.target.value || 1) })} /></label></div></details>
      <details className="ps-d"><summary><span>Document info</span></summary>
        <div className="ps-fields"><label>Title<input value={meta.title} onChange={e => setMeta({ ...meta, title: e.target.value })} /></label><label>Author<input value={meta.author} onChange={e => setMeta({ ...meta, author: e.target.value })} /></label></div></details>
      <p className="ps-note">Watermark and page numbers preview on the thumbnails above and are applied when you download. JPG export uses the pages as shown, without them.</p>

      <div className="ps-out">
        <button className="ps-main" onClick={() => exportPdf(false)} disabled={!!busy}><Ic n="down" s={19} /> Download PDF <small>{N} page{N > 1 ? 's' : ''}</small></button>
        {S > 0 && <button className="ps-alt" onClick={() => exportPdf(true)} disabled={!!busy}><Ic n="down" s={17} /> Only selected ({S})</button>}
        <button className="ps-alt" onClick={() => exportJpg(false)} disabled={!!busy}><Ic n="img" s={17} /> All as JPG (ZIP)</button>
        {S > 0 && <button className="ps-alt" onClick={() => exportJpg(true)} disabled={!!busy}><Ic n="img" s={17} /> Selected as JPG</button>}
      </div>
      {res && <div className="ps-res" role="status"><Ic n="check" s={20} /><div><b>{res.name}</b> saved · {res.pages} page{res.pages > 1 ? 's' : ''} · {kb(res.size)}{totalKb > 0 && res.size < totalKb ? ` (was ${kb(totalKb)})` : ''}<br /><span>Need it smaller? Run it through <Link to="/compress-pdf">Compress PDF to Size</Link>.</span></div><button className="ps-alt" onClick={() => download(res.blob, res.name)}>Download again</button></div>}
    </section>

    <div className="ps-bar"><div><b>{N}</b> page{N > 1 ? 's' : ''}{S > 0 && <> · <b>{S}</b> selected</>}</div>
      <button className="ps-main sm" onClick={() => exportPdf(false)} disabled={!!busy}><Ic n="down" s={18} /> Download PDF</button></div>
  </div>);
}
