import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { openPdf, renderPdfPage } from './pdfInfo.js';
import { kb, download } from './util.js';

/*
  Before | After viewer used by every tool that changes a picture or a document.
  - "Side by side": two big panels, Before on the left, After on the right (scrolling is linked when zoomed).
  - "Slider": one picture, drag the handle to wipe between Before and After.
  - Zoom 1x to 4x, and a Big screen (full window) view with Esc to close.
  Props: before, after (image URLs), beforeLabel, afterLabel, beforeInfo, afterInfo (extra text such as the file size),
         actions (buttons such as Download, also shown in the Big screen bar), note (small line under the viewer).
*/
const MODE_KEY = 'kitbird-ba-mode', ZOOMS = [1, 2, 3, 4];
const readMode = () => { try { return localStorage.getItem(MODE_KEY) === 'slider' ? 'slider' : 'side'; } catch { return 'side'; } };
const saveMode = m => { try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode: ignore */ } };

function Tabs({ mode, setMode }) {
  return (<div className="ba-tabs" role="tablist" aria-label="Comparison style">
    <button type="button" role="tab" aria-selected={mode === 'side'} className={mode === 'side' ? 'on' : ''} onClick={() => setMode('side')}>▥ Side by side</button>
    <button type="button" role="tab" aria-selected={mode === 'slider'} className={mode === 'slider' ? 'on' : ''} onClick={() => setMode('slider')}>◫ Slider</button>
  </div>);
}

function Zoom({ zoom, setZoom }) {
  return (<div className="ba-zoom" role="group" aria-label="Zoom">
    <span>Zoom</span>{ZOOMS.map(z => <button type="button" key={z} className={zoom === z ? 'on' : ''} aria-pressed={zoom === z} onClick={() => setZoom(z)}>{z === 1 ? 'Fit' : z + '×'}</button>)}
  </div>);
}

function Stage({ before, after, beforeLabel, afterLabel, dimsB: dB, dimsA: dA, setDimsB, setDimsA, infoB, infoA, mode, zoom, big, pdf }) {
  const dimsB = pdf ? null : dB, dimsA = pdf ? null : dA, ar = pdf && dB ? dB.w / dB.h : undefined;
  const [pos, setPos] = useState(50);
  const box = useRef(null), dragging = useRef(false), paneB = useRef(null), paneA = useRef(null), syncing = useRef(false);
  const maxH = big ? 'calc(100vh - 175px)' : '72vh';
  const ratio = ar || (dimsB ? dimsB.w / dimsB.h : dimsA ? dimsA.w / dimsA.h : 1.4);

  const move = useCallback(e => {
    const r = box.current?.getBoundingClientRect(); if (!r || !r.width) return;
    setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
  }, []);
  const down = e => { dragging.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); move(e); };
  const up = () => { dragging.current = false; };

  // when zoomed, scrolling one panel scrolls the other to the same spot
  const sync = (from, to) => () => {
    if (syncing.current || !from.current || !to.current) return;
    syncing.current = true;
    const a = from.current, b = to.current;
    const fx = a.scrollWidth - a.clientWidth, fy = a.scrollHeight - a.clientHeight;
    b.scrollLeft = fx > 0 ? (a.scrollLeft / fx) * (b.scrollWidth - b.clientWidth) : 0;
    b.scrollTop = fy > 0 ? (a.scrollTop / fy) * (b.scrollHeight - b.clientHeight) : 0;
    requestAnimationFrame(() => { syncing.current = false; });
  };

  const imgStyle = zoom > 1 ? { width: `${zoom * 100}%`, maxWidth: 'none', maxHeight: 'none' } : { width: '100%', maxHeight: maxH };
  const cap = (label, d, info, cls) => (<figcaption className={'ba-cap ' + cls}><b>{label}</b><span>{[d && `${d.w}×${d.h}px`, info].filter(Boolean).join(' · ')}</span></figcaption>);

  if (mode === 'slider') {
    const base = `min(100%, calc(${maxH} * ${ratio}))`;
    return (<div className="ba-slidewrap">
      <div className="ba-scroll" style={{ maxHeight: maxH }}>
        <div ref={box} className="ba-slide" style={{ width: zoom > 1 ? `calc(${base} * ${zoom})` : base, aspectRatio: String(ratio) }}
          onPointerDown={down} onPointerMove={e => dragging.current && move(e)} onPointerUp={up} onPointerCancel={up}>
          <img className="ba-img" src={after} alt={afterLabel} draggable="false" onLoad={e => setDimsA({ w: e.target.naturalWidth, h: e.target.naturalHeight })} />
          <img className="ba-img top" src={before} alt={beforeLabel} draggable="false" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} onLoad={e => setDimsB({ w: e.target.naturalWidth, h: e.target.naturalHeight })} />
          <span className="ba-tag l">{beforeLabel}</span><span className="ba-tag r">{afterLabel}</span>
          <div className="ba-handle" style={{ left: pos + '%' }} aria-hidden="true"><i>◀ ▶</i></div>
        </div>
      </div>
      <input className="ba-range" type="range" min="0" max="100" step="0.5" value={pos} onChange={e => setPos(+e.target.value)} aria-label={`Drag to compare ${beforeLabel} and ${afterLabel}`} />
      <p className="ba-meta"><span><b>{beforeLabel}</b> {[dimsB && `${dimsB.w}×${dimsB.h}px`, infoB].filter(Boolean).join(' · ')}</span><span><b>{afterLabel}</b> {[dimsA && `${dimsA.w}×${dimsA.h}px`, infoA].filter(Boolean).join(' · ')}</span></p>
    </div>);
  }
  return (<div className="ba-side">
    <figure className="ba-fig"><div className="ba-pane" ref={paneB} onScroll={sync(paneB, paneA)} style={{ maxHeight: maxH }}>
      <img className="ba-img" src={before} alt={beforeLabel} style={imgStyle} onLoad={e => setDimsB({ w: e.target.naturalWidth, h: e.target.naturalHeight })} /></div>{cap(beforeLabel, dimsB, infoB, 'b')}</figure>
    <figure className="ba-fig"><div className="ba-pane" ref={paneA} onScroll={sync(paneA, paneB)} style={{ maxHeight: maxH }}>
      <img className="ba-img" src={after} alt={afterLabel} style={imgStyle} onLoad={e => setDimsA({ w: e.target.naturalWidth, h: e.target.naturalHeight })} /></div>{cap(afterLabel, dimsA, infoA, 'a')}</figure>
  </div>);
}

export default function BeforeAfter({ before, after, beforeLabel = 'Before', afterLabel = 'After', beforeInfo, afterInfo, title, actions, note, extra, pdf }) {
  const [mode, setModeS] = useState(readMode), [zoom, setZoom] = useState(1), [full, setFull] = useState(false);
  const [dimsB, setDimsB] = useState(null), [dimsA, setDimsA] = useState(null);
  const setMode = m => { setModeS(m); saveMode(m); };
  useEffect(() => { setDimsB(null); setDimsA(null); }, [before, after]);
  useEffect(() => {
    if (!full) return;
    const onKey = e => { if (e.key === 'Escape') setFull(false); };
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [full]);
  const common = { pdf, before, after, beforeLabel, afterLabel, dimsB, dimsA, setDimsB, setDimsA, infoB: beforeInfo, infoA: afterInfo, mode, zoom };
  if (!before || !after) return null;
  return (<section className={'ba' + (pdf ? ' pdf' : '')} aria-label={title || 'Before and after preview'}>
    <div className="ba-bar">
      <h3>{title || 'See what changed'}</h3>
      <Tabs mode={mode} setMode={setMode} />
      <Zoom zoom={zoom} setZoom={setZoom} />
      <button type="button" className="ba-big" onClick={() => setFull(true)}>⛶ Big screen</button>
    </div>
    {extra}
    <Stage {...common} />
    {note && <p className="ba-note">{note}</p>}
    {actions && <div className="ba-actions">{actions}</div>}
    {full && createPortal(<div className={'ba-full' + (pdf ? ' pdf' : '')} role="dialog" aria-modal="true" aria-label="Big screen preview">
      <div className="ba-fbar">
        <h3>{title || 'See what changed'}</h3>
        <Tabs mode={mode} setMode={setMode} />
        <Zoom zoom={zoom} setZoom={setZoom} />
        <span className="ba-spacer" />
        {actions}
        <button type="button" className="ghost" onClick={() => setFull(false)}>✕ Close (Esc)</button>
      </div>
      {extra}
      <Stage {...common} big />
    </div>, document.body)}
  </section>);
}

/* Object URL for a File/Blob that is released automatically */
export function useUrl(blob) {
  const [u, setU] = useState('');
  useEffect(() => { if (!blob) { setU(''); return; } const x = URL.createObjectURL(blob); setU(x); return () => URL.revokeObjectURL(x); }, [blob]);
  return u;
}

/* ---------- PDF version: renders a page of the original and of the result, then compares them ---------- */
const toBytes = async x => (x instanceof Uint8Array ? x : new Uint8Array(x.arrayBuffer ? await x.arrayBuffer() : x));

export function PdfBeforeAfter({ before, after, independentPages = false, password, startPage = 1, ...rest }) {
  const [docs, setDocs] = useState(null), [pg, setPg] = useState({ b: 1, a: 1 }), [urls, setUrls] = useState(null), [err, setErr] = useState('');
  useEffect(() => {
    let dead = false, d1, d2; setDocs(null); setUrls(null); setErr('');
    (async () => {
      try {
        d1 = await openPdf(await toBytes(before)); d2 = await openPdf(await toBytes(after), password);
        if (dead) { d1.destroy(); d2.destroy(); return; }
        setPg({ b: Math.min(startPage, d1.numPages), a: Math.min(startPage, d2.numPages) }); setDocs({ b: d1, a: d2 });
      } catch (e) { if (!dead) setErr('Could not draw the preview. The result is still ready to download.'); }
    })();
    return () => { dead = true; setTimeout(() => { d1?.destroy(); d2?.destroy(); }, 0); };
  }, [before, after, password]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!docs) return; let dead = false;
    (async () => {
      try {
        const [b, a] = await Promise.all([renderPdfPage(docs.b, pg.b, 1300), renderPdfPage(docs.a, pg.a, 1300)]);
        if (!dead) setUrls({ b, a });
      } catch { if (!dead) setErr('Could not draw this page.'); }
    })();
    return () => { dead = true; };
  }, [docs, pg]);
  const nB = docs?.b.numPages || 1, nA = docs?.a.numPages || 1;
  const set = (k, v, n) => setPg(p => independentPages ? { ...p, [k]: Math.max(1, Math.min(n, v)) } : { b: Math.max(1, Math.min(Math.max(nB, nA), v)), a: Math.max(1, Math.min(Math.max(nB, nA), v)) });
  const pager = docs && (nB > 1 || nA > 1) && (<div className="ba-pager">
    {independentPages ? <>
      <label>Before page <select value={pg.b} onChange={e => set('b', +e.target.value, nB)}>{Array.from({ length: nB }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {nB}</option>)}</select></label>
      <label>After page <select value={pg.a} onChange={e => set('a', +e.target.value, nA)}>{Array.from({ length: nA }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {nA}</option>)}</select></label>
    </> : <>
      <button type="button" className="ghost mini" disabled={pg.b <= 1} onClick={() => set('b', pg.b - 1, nB)}>◀ Prev</button>
      <b>Page {pg.b} of {Math.max(nB, nA)}</b>
      <button type="button" className="ghost mini" disabled={pg.b >= Math.max(nB, nA)} onClick={() => set('b', pg.b + 1, nB)}>Next ▶</button>
    </>}
  </div>);
  const shown = urls;
  if (err) return <p className="notice">{err}</p>;
  if (!shown) return <p className="muted ba-wait" role="status">Drawing the preview…</p>;
  return <BeforeAfter pdf before={shown.b} after={shown.a} extra={pager} {...rest} />;
}

export const pdfInfoText = (blobOrBytes, pages) => [pages && `${pages} page${pages === 1 ? '' : 's'}`, kb(blobOrBytes.size ?? blobOrBytes.length)].filter(Boolean).join(' · ');

/* Builds a result (PDF bytes) automatically whenever its inputs change, so the preview is always live.
   The previous result stays on screen while the next one is being built. */
export function useBuilt(build, deps, enabled = true, delay = 350) {
  const [s, setS] = useState({ bytes: null, err: '', busy: false });
  useEffect(() => {
    if (!enabled) { setS({ bytes: null, err: '', busy: false }); return; }
    let dead = false; setS(p => ({ ...p, busy: true, err: '' }));
    const t = setTimeout(async () => {
      try { const bytes = await build(); if (!dead) setS({ bytes, err: '', busy: false }); }
      catch (e) { if (!dead) setS({ bytes: null, err: (e && e.message) || String(e), busy: false }); }
    }, delay);
    return () => { dead = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return s;
}

/* Live PDF preview block: Before | After plus the Download button. `built` comes from useBuilt. */
export function PdfPreview({ file, built, filename, label = 'Download', ...rest }) {
  if (built.err) return <p className="err" role="alert">{built.err}</p>;
  if (!built.bytes) return built.busy ? <p className="muted ba-wait" role="status">Building the preview…</p> : null;
  const save = () => download(new Blob([built.bytes], { type: 'application/pdf' }), filename);
  return <PdfBeforeAfter before={file} after={built.bytes} beforeInfo={kb(file.size)} afterInfo={kb(built.bytes.length)}
    actions={<button type="button" onClick={save} disabled={built.busy}>{built.busy ? 'Updating…' : label}</button>} {...rest} />;
}
