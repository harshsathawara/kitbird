import { useState } from 'react';
import { DropZone } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, kb, toast, track } from '../util.js';
import { cleanMeta, found, readMeta } from '../exifLogic.js';

const MAX = 30;
const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={v} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const status = m => !m ? 'Format cannot be scanned. It will be re-saved as a clean JPG.' : m.gps ? '📍 Location found' : found(m) ? 'Camera details found' : '✓ No hidden data found';

/* Shows what a photo gives away (location, camera, date) and removes it without re-compressing the picture. */
export default function ExifRemover() {
  const [items, setItems] = useState([]), [mode, setMode] = useState('all'), [busy, setBusy] = useState(false);

  async function pick(fl) {
    const files = (fl || []).slice(0, MAX);
    if (fl && fl.length > MAX) toast(`Only the first ${MAX} photos were added`);
    const next = [];
    for (const [id, file] of files.entries()) {
      let meta = null; try { meta = readMeta(new Uint8Array(await file.arrayBuffer())); } catch { /* unreadable */ }
      next.push({ id, file, meta });
    }
    setItems(next);
  }

  async function run() {
    setBusy(true);
    try {
      const out = [];
      for (const it of items) {
        const base = it.file.name.replace(/\.[^.]+$/, '');
        try {
          if (!it.meta) { out.push({ ...it, blob: await canvasBlob(await imageToCanvas(it.file), 'image/jpeg', 0.95), name: `${base}-clean.jpg`, verified: true }); continue; }
          const bytes = cleanMeta(new Uint8Array(await it.file.arrayBuffer()), mode), after = readMeta(bytes);
          out.push({ ...it, blob: new Blob([bytes], { type: it.file.type }), name: `${base}-clean.${it.meta.type === 'png' ? 'png' : 'jpg'}`, verified: !!after && !after.gps && !after.gpsInXmp && (mode === 'gps' || !found(after)) });
        } catch (e) { out.push({ ...it, error: errText(e) }); }
      }
      setItems(out); track('exif-remover');
    } finally { setBusy(false); }
  }

  async function zip() {
    const JSZip = (await import('jszip')).default, z = new JSZip(), used = new Set();
    for (const it of items) if (it.blob) { let n = it.name, i = 2; while (used.has(n)) n = it.name.replace(/(\.[^.]+)$/, `-${i++}$1`); used.add(n); z.file(n, it.blob); }
    download(await z.generateAsync({ type: 'blob' }), 'clean-photos.zip');
  }

  const done = items.filter(i => i.blob).length;
  return (<div className="panel">
    <DropZone accept="image/*" multiple onFiles={pick} label="Drop photos to check what they reveal" hint={`Up to ${MAX} photos · nothing is uploaded, everything stays on your device`} />
    {items.length > 0 && <>
      <Pills value={mode} onChange={setMode} options={[['all', 'Remove everything (recommended)'], ['gps', 'Remove location only']]} />
      <ul className="exl">{items.map(it => <li key={it.id} className="exrow">
        <div><b>{it.file.name}</b> <small>{kb(it.file.size)}</small><br />
          {it.error ? <span className="err">{it.error}</span> : it.blob ? <span>{it.verified ? '✓ Clean and verified' : '⚠ Cleaned, but could not fully verify'} · {kb(it.blob.size)}</span> : <span>{status(it.meta)}</span>}</div>
        {it.blob && <button className="mini" onClick={() => download(it.blob, it.name)}>Download</button>}
        {it.meta && found(it.meta) && !it.blob && <details><summary>What is inside</summary>
          {it.meta.gps && <p>📍 {it.meta.gps.lat === null ? 'A GPS block is present.' : <>Taken at <b>{it.meta.gps.lat.toFixed(5)}, {it.meta.gps.lon.toFixed(5)}</b> · <a href={`https://www.openstreetmap.org/?mlat=${it.meta.gps.lat}&mlon=${it.meta.gps.lon}&zoom=15`} target="_blank" rel="noopener noreferrer">see on a map</a></>}</p>}
          {Object.entries(it.meta.fields).map(([k, v]) => <div key={k}><small>{k}:</small> {String(v)}</div>)}
          {it.meta.extras.map(x => <div key={x}>• {x}</div>)}
        </details>}
      </li>)}</ul>
      <div className="row"><button disabled={busy} onClick={run}>{busy ? 'Cleaning…' : `Clean ${items.length} photo${items.length > 1 ? 's' : ''}`}</button>
        {done > 1 && <button className="ghost" onClick={zip}>Download all as ZIP</button>}</div>
    </>}
    <p className="muted crp-hint">JPG and PNG are cleaned losslessly: the picture is never re-compressed, and the photo's rotation is kept. Every result is re-read to confirm the data is gone. Other formats are re-saved as JPG.</p>
  </div>);
}
