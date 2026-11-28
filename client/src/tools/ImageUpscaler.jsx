import { useEffect, useState } from 'react';
import { DropZone, Progress } from '../ui.jsx';
import { canvasBlob, download, errText, kb, loadImage, toast, track } from '../util.js';
import BeforeAfter, { useUrl } from '../BeforeAfter.jsx';
import { resampleRGBA, unsharp, upscaleCheck } from '../imageLogic.js';

const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
const MAX_IN = 4096;                                                    // longest side we accept as input

/* Enlarge a photo 2x, 3x or 4x with Lanczos resampling plus edge sharpening.
   This is a classic (non-AI) upscaler: it keeps edges crisp but cannot invent detail the way a neural network does. */
export default function ImageUpscaler() {
  const [file, setFile] = useState(null), [dim, setDim] = useState(null), [scale, setScale] = useState(2), [sharp, setSharp] = useState(60), [fmt, setFmt] = useState('image/png');
  const [out, setOut] = useState(null), [busy, setBusy] = useState(false), [prog, setProg] = useState(0);
  useEffect(() => () => out && URL.revokeObjectURL(out.url), [out]);
  const srcUrl = useUrl(file);

  async function pick(f) {
    setFile(f); setOut(null); setDim(null);
    if (!f) return;
    try { const im = await loadImage(f); setDim([im.width || im.naturalWidth, im.height || im.naturalHeight]); im.close?.(); } catch (e) { toast('⚠ ' + errText(e)); setFile(null); }
  }

  const problem = dim ? (Math.max(...dim) > MAX_IN ? `This photo is already ${Math.max(...dim)} px wide. Upscaling works on photos up to ${MAX_IN} px.` : upscaleCheck(dim[0], dim[1], scale)) : '';

  async function run() {
    setBusy(true); setProg(0); setOut(null);
    try {
      const img = await loadImage(file), sw = img.width || img.naturalWidth, sh = img.height || img.naturalHeight, dw = Math.round(sw * scale), dh = Math.round(sh * scale);
      const c = document.createElement('canvas'); c.width = sw; c.height = sh;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); img.close?.();
      const px = await resampleRGBA(x.getImageData(0, 0, sw, sh).data, sw, sh, dw, dh, p => setProg(p * 0.9));
      unsharp(px, dw, dh, sharp / 100 * 1.2, 1 + scale * 0.25);
      const o = document.createElement('canvas'); o.width = dw; o.height = dh;
      const ox = o.getContext('2d');
      if (fmt === 'image/jpeg') { ox.fillStyle = '#fff'; ox.fillRect(0, 0, dw, dh); const t = document.createElement('canvas'); t.width = dw; t.height = dh; t.getContext('2d').putImageData(new ImageData(px, dw, dh), 0, 0); ox.drawImage(t, 0, 0); t.width = t.height = 0; }
      else ox.putImageData(new ImageData(px, dw, dh), 0, 0);
      const blob = await canvasBlob(o, fmt, fmt === 'image/png' ? undefined : 0.95);
      o.width = o.height = 0; setProg(1);
      setOut({ blob, url: URL.createObjectURL(blob), w: dw, h: dh, name: file.name.replace(/\.[^.]+$/, '') + `-${scale}x.${fmt === 'image/png' ? 'png' : 'jpg'}` });
      track('image-upscaler');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  return (<div className="panel">
    <DropZone accept="image/*" onFiles={pick} label="Drop a small or blurry photo to enlarge" hint="JPG, PNG or WebP · processed on your device" />
    {file && dim && <div className="crp-side" style={{ maxWidth: 640 }}>
      <Sec t="Enlarge by"><Pills value={scale} onChange={v => { setScale(v); setOut(null); }} options={[[2, '2×'], [3, '3×'], [4, '4×']]} />
        <div className="crp-out"><span>Result size</span><b>{Math.round(dim[0] * scale)} × {Math.round(dim[1] * scale)} px</b></div></Sec>
      <Sec t="Sharpening"><label>Edge sharpening {sharp}%<input type="range" min="0" max="100" value={sharp} onChange={e => { setSharp(+e.target.value); setOut(null); }} /></label></Sec>
      <Sec t="Save as"><Pills value={fmt} onChange={v => { setFmt(v); setOut(null); }} options={[['image/png', 'PNG (best quality)'], ['image/jpeg', 'JPG (smaller)']]} /></Sec>
    </div>}
    {problem && <p className="err" role="alert">{problem}</p>}
    <button disabled={!file || !dim || busy || !!problem} onClick={run}>{busy ? 'Enlarging…' : 'Enlarge photo'}</button>
    {busy && <Progress pct={prog} text="Large photos can take a few seconds. Keep this tab open." />}
    {out && <div className="result done">
      <p><b>{out.w} × {out.h} px</b> · {kb(out.blob.size)}</p>
      <BeforeAfter before={srcUrl} after={out.url} beforeInfo={kb(file.size)} afterInfo={kb(out.blob.size)} title="Small photo vs enlarged photo"
        note="Tip: choose 3× or 4× zoom and drag the slider over an edge to see how much sharper it is."
        actions={<button onClick={() => download(out.blob, out.name)}>Download</button>} />
    </div>}
    <p className="muted crp-hint">This is a sharp, high-quality enlarger. It is not AI, so it cannot invent missing detail in very blurry or tiny photos.</p>
  </div>);
}
