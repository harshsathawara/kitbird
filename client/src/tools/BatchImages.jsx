import { useEffect, useRef, useState } from 'react';
import { DropZone, Num, Progress } from '../ui.jsx';
import { canvasBlob, download, errText, kb, loadImage, toast, track } from '../util.js';
import BeforeAfter, { useUrl } from '../BeforeAfter.jsx';
import { MAX_BATCH, extOf, fitToSize, outName, targetSize } from '../imageLogic.js';

const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
const SAME = 'same', LOSSY = (m) => m === 'image/jpeg' || m === 'image/webp';

/* Before | After for one picked row of the batch */
function RowCompare({ r }) {
  const b = useUrl(r.file), a = useUrl(r.blob);
  return <BeforeAfter before={b} after={a} beforeInfo={kb(r.from)} afterInfo={kb(r.blob.size)} title={'Before and after: ' + r.name}
    actions={<button type="button" onClick={() => download(r.blob, r.name)}>Download this image</button>} />;
}

/* Batch resize / convert / compress. Everything runs on the device; images are processed one at a time so memory stays low. */
export default function BatchImages() {
  const [files, setFiles] = useState([]);
  const [fmt, setFmt] = useState('image/jpeg'), [q, setQ] = useState(80), [mode, setMode] = useState('keep');
  const [w, setW] = useState(1600), [h, setH] = useState(1600), [pct, setPct] = useState(50), [limit, setLimit] = useState(0);
  const [rows, setRows] = useState([]), [sel, setSel] = useState(''), [busy, setBusy] = useState(false), [prog, setProg] = useState(0), [zipping, setZipping] = useState(false);
  const stop = useRef(false), live = useRef(true);
  useEffect(() => () => { live.current = false; stop.current = true; }, []);

  const pick = (list) => {
    const all = list || [];
    if (all.length > MAX_BATCH) toast(`Only the first ${MAX_BATCH} images are used`);
    setFiles(all.slice(0, MAX_BATCH)); setRows([]); setSel(''); setProg(0);
  };

  async function run() {
    setBusy(true); stop.current = false; setRows([]); setSel(''); setProg(0);
    const used = new Set(), done = [];
    for (let i = 0; i < files.length; i++) {
      if (stop.current) break;
      const f = files[i];
      try {
        const img = await loadImage(f), iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
        const mime = fmt === SAME ? (['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ? f.type : 'image/png') : fmt;
        const [W, H] = targetSize(iw, ih, { mode, width: w, height: h, percent: pct });
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        if (mime === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
        x.drawImage(img, 0, 0, W, H); img.close?.();
        let blob, within = true;
        if (LOSSY(mime) && limit > 0) { const r = await fitToSize(qq => canvasBlob(c, mime, qq), limit * 1024); blob = r.blob; within = r.ok; }
        else blob = await canvasBlob(c, mime, mime === 'image/png' ? undefined : q / 100);
        c.width = c.height = 0;                                                   // release the pixels straight away
        done.push({ name: outName(f.name, extOf(mime), used), file: f, blob, from: f.size, w: W, h: H, within });
      } catch (e) { done.push({ name: f.name, err: errText(e), from: f.size }); }
      if (!live.current) return;
      setRows([...done]); setProg((i + 1) / files.length);
    }
    setBusy(false);
    if (done.some(r => !r.err)) track('batch-image-tools');
  }

  async function zip() {
    setZipping(true);
    try {
      const { default: JSZip } = await import('jszip'), z = new JSZip();
      for (const r of rows) if (!r.err) z.file(r.name, r.blob, { compression: 'STORE' });            // images are already compressed
      download(await z.generateAsync({ type: 'blob' }), 'kitbird-images.zip');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setZipping(false); }
  }

  const good = rows.filter(r => !r.err), before = good.reduce((s, r) => s + r.from, 0), after = good.reduce((s, r) => s + r.blob.size, 0);
  const lossy = fmt === SAME || LOSSY(fmt);
  const finished = !busy && rows.length > 0;

  return (<div className="panel">
    <DropZone accept="image/*" multiple onFiles={pick} label={`Drop up to ${MAX_BATCH} images here`} hint="JPG, PNG, WebP and more · processed on your device" />
    {files.length > 0 && <div className="crp-side" style={{ maxWidth: 640 }}>
        <Sec t="Output format"><Pills value={fmt} onChange={setFmt} options={[[SAME, 'Same as original'], ['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']]} /></Sec>
        <Sec t="Size">
          <Pills value={mode} onChange={setMode} options={[['keep', 'Keep size'], ['width', 'Max width'], ['fit', 'Fit in box'], ['percent', 'Percent']]} />
          {mode === 'width' && <Num l="Width (px)" v={w} s={setW} min="1" max="10000" />}
          {mode === 'fit' && <div className="row"><Num l="Max width (px)" v={w} s={setW} min="1" max="10000" /><Num l="Max height (px)" v={h} s={setH} min="1" max="10000" /></div>}
          {mode === 'percent' && <Num l="Scale (%)" v={pct} s={setPct} min="1" max="100" />}
          {mode !== 'keep' && <p className="muted crp-hint" style={{ margin: 0 }}>Small images are never enlarged. Use the Image Upscaler for that.</p>}
        </Sec>
        {lossy && <Sec t="Compression">
          <label>Quality {q}%<input type="range" min="10" max="100" value={q} onChange={e => setQ(+e.target.value)} disabled={limit > 0} /></label>
          <Num l="Or: max size per image in KB (0 = off)" v={limit} s={setLimit} min="0" />
          <p className="muted crp-hint" style={{ margin: 0 }}>PNG ignores quality. Choose JPG or WebP to shrink files further.</p>
        </Sec>}
    </div>}
    <div className="row">
      <button disabled={!files.length || busy} onClick={run}>{busy ? `Processing ${Math.min(rows.length + 1, files.length)} of ${files.length}…` : `Process ${files.length || ''} image${files.length === 1 ? '' : 's'}`}</button>
      {busy && <button type="button" className="ghost" onClick={() => { stop.current = true; }}>Stop</button>}
    </div>
    {busy && <Progress pct={prog} text="Each image is converted one at a time to keep your browser fast." />}
    {finished && <div className="result done">
      <p style={{ margin: '0 0 10px' }}>{good.length > 0 && <><b>{good.length}</b> image{good.length === 1 ? '' : 's'} · {kb(before)} → <b>{kb(after)}</b>{before > after ? <span className="ok"> ({Math.round((1 - after / before) * 100)}% smaller)</span> : null}</>}
        {rows.length < files.length && <span className="muted"> · stopped early</span>}</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <button disabled={!good.length || zipping} onClick={zip}>{zipping ? 'Building ZIP…' : `Download all (${good.length}) as ZIP`}</button>
      </div>
      <ul className="bi-list">{rows.map(r => <li key={r.name + r.from}>
        <span className="bi-n" title={r.name}>{r.name}</span>
        {r.err ? <span className="err">{r.err}</span> : <>
          <span className="muted">{r.w}×{r.h} · {kb(r.from)} → {kb(r.blob.size)}</span>
          {!r.within && <span className="err">couldn’t reach {limit} KB. Try a smaller size.</span>}
          <button type="button" className={'ghost sm' + ((sel || good[0]?.name) === r.name ? ' on' : '')} onClick={() => setSel(r.name)}>See change</button>
          <button type="button" className="ghost sm" onClick={() => download(r.blob, r.name)}>Save</button></>}
      </li>)}</ul>
      {good.length > 0 && <RowCompare key={sel || good[0].name} r={good.find(r => r.name === sel) || good[0]} />}
    </div>}
  </div>);
}
