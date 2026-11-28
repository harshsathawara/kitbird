import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, kb, toast, track } from '../util.js';
import BeforeAfter from '../BeforeAfter.jsx';
import { fitToSize } from '../imageLogic.js';
import { EXAMS, fitRange, placeImage, whiten } from '../examLogic.js';

const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
const N = ({ l, v, s }) => <label>{l}<input type="number" min="0" value={v} onChange={e => s(Math.max(0, +e.target.value || 0))} style={{ maxWidth: 100 }} /></label>;

/* Exam / ID photo and signature maker: exact pixels, and a file size that lands inside the portal's KB range. */
export default function ExamPhoto() {
  const [ei, setEi] = useState(0), [ii, setIi] = useState(0), [src, setSrc] = useState(null), [mode, setMode] = useState('crop');
  const [zoom, setZoom] = useState(1), [fx, setFx] = useState(0.5), [fy, setFy] = useState(0.5), [clean, setClean] = useState(false), [out, setOut] = useState(null), [busy, setBusy] = useState(false);
  const exam = EXAMS[ei], item = exam.items[Math.min(ii, exam.items.length - 1)];
  const [p, setP] = useState({ w: item.w, h: item.h, min: item.min, max: item.max });
  const cv = useRef();
  const srcUrl = useMemo(() => (src ? src.toDataURL('image/jpeg', 0.9) : ''), [src]);
  useEffect(() => { setP({ w: item.w, h: item.h, min: item.min, max: item.max }); setClean(!!item.sig); setOut(null); }, [item]);
  useEffect(() => () => out && URL.revokeObjectURL(out.url), [out]);

  const render = useMemo(() => c => {                                                // draw the source into canvas c at p.w × p.h
    c.width = p.w; c.height = p.h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, p.w, p.h);
    if (!src) return; x.imageSmoothingQuality = 'high';
    const r = placeImage(src.width, src.height, p.w, p.h, { mode, zoom, fx, fy }); x.drawImage(src, r.x, r.y, r.w, r.h);
    if (clean) { const d = x.getImageData(0, 0, p.w, p.h); whiten(d.data); x.putImageData(d, 0, 0); }
  }, [src, p, mode, zoom, fx, fy, clean]);
  useEffect(() => { if (cv.current && p.w > 0 && p.h > 0 && p.w * p.h < 36e6) { render(cv.current); setOut(null); } }, [render]);

  async function pick(f) { try { setSrc(f ? await imageToCanvas(f, 3000) : null); setZoom(1); setFx(0.5); setFy(0.5); } catch (e) { toast('⚠ ' + errText(e)); } }
  const bad = p.w < 1 || p.h < 1 || p.w * p.h > 36e6 ? 'Enter a width and height in pixels.' : p.max < 1 ? 'Enter the largest allowed size in KB.' : p.min > p.max ? 'The smallest size cannot be bigger than the largest.' : '';

  async function make() {
    setBusy(true);
    try {
      const c = document.createElement('canvas'); render(c);
      const r = await fitRange(q => canvasBlob(c, 'image/jpeg', q), p.min, p.max, fitToSize);
      setOut({ ...r, url: URL.createObjectURL(r.blob), name: `${exam.id}-${item.k.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg` }); track('exam-photo');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  return (<div className="panel">
    <Sec t="1. Choose the exam or ID"><Pills value={ei} onChange={v => { setEi(v); setIi(0); }} options={EXAMS.map((e, i) => [i, e.name])} /></Sec>
    <Sec t="2. What are you uploading?"><Pills value={ii} onChange={setIi} options={exam.items.map((it, i) => [i, it.k])} />
      <p className="muted" style={{ margin: 0 }}>{item.note} · {p.w} × {p.h} px · {p.min ? `${p.min}–` : 'up to '}{p.max} KB{item.check && <b> · double-check this limit on the official notice</b>}</p></Sec>
    <details><summary>Rules different on your form? Edit them</summary>
      <div className="row"><N l="Width (px)" v={p.w} s={w => setP({ ...p, w })} /><N l="Height (px)" v={p.h} s={h => setP({ ...p, h })} /><N l="Min KB" v={p.min} s={min => setP({ ...p, min })} /><N l="Max KB" v={p.max} s={max => setP({ ...p, max })} /></div></details>
    <DropZone accept="image/*" onFiles={pick} label={`Drop your ${item.k.toLowerCase()} here`} hint="JPG, PNG or WebP · processed on your device" />
    {src && !bad && <div className="crp-side" style={{ maxWidth: 640 }}>
      <canvas ref={cv} style={{ maxWidth: '100%', maxHeight: 320, border: '1px solid rgba(0,0,0,.15)', alignSelf: 'flex-start' }} aria-label="Preview at the exact size" />
      <Sec t="Framing"><Pills value={mode} onChange={setMode} options={[['crop', 'Fill the frame'], ['fit', 'Show whole image']]} />
        {mode === 'crop' && <><label>Zoom {zoom.toFixed(1)}×<input type="range" min="1" max="4" step="0.1" value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
          <label>Move left / right<input type="range" min="0" max="1" step="0.01" value={fx} onChange={e => setFx(+e.target.value)} /></label>
          <label>Move up / down<input type="range" min="0" max="1" step="0.01" value={fy} onChange={e => setFy(+e.target.value)} /></label></>}</Sec>
      {!item.doc && <label><input type="checkbox" checked={clean} onChange={e => setClean(e.target.checked)} /> {item.sig ? 'Clean up: white paper, dark ink' : 'Convert to black and white (for thumb impressions)'}</label>}
    </div>}
    {bad && <p className="err" role="alert">{bad}</p>}
    <button disabled={!src || !!bad || busy} onClick={make}>{busy ? 'Working…' : `Make ${item.k.toLowerCase()}`}</button>
    {out && <div className="result done">
      <p><b>{p.w} × {p.h} px · {kb(out.blob.size)}</b> {out.ok ? `✓ inside ${p.min ? p.min + '–' : 'up to '}${p.max} KB` : <span className="err">⚠ Still over {p.max} KB at the lowest quality. Reduce the pixel size above.</span>}{out.padded && ' · padded up to reach the minimum size'}</p>
      <BeforeAfter before={srcUrl} after={out.url} beforeLabel="Your original" afterLabel="Ready for the form" afterInfo={kb(out.blob.size)} title="Your original vs the form-ready file"
        actions={<button onClick={() => download(out.blob, out.name)}>Download</button>} /></div>}
    <p className="muted crp-hint">Portals change their rules, so always compare these numbers with your exam's latest notification. Everything stays on your device.</p>
  </div>);
}
