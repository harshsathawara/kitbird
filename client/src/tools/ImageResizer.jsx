import { useEffect, useState } from 'react';
import { DropZone, Num } from '../ui.jsx';
import BeforeAfter, { useUrl } from '../BeforeAfter.jsx';
import { track, download, kb, loadImage, canvasBlob, toast, errText } from '../util.js';

export default function ImageResizer() {
  const [file, setFile] = useState(null), [w, setW] = useState(200), [h, setH] = useState(230), [limit, setLimit] = useState(50);
  const [out, setOut] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => () => out && URL.revokeObjectURL(out.url), [out]);
  const srcUrl = useUrl(file);

  async function run() {
    setBusy(true);
    try {
      const img = await loadImage(file), W = Math.max(1, Math.round(w) || img.width), H = Math.max(1, Math.round(h) || img.height);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); img.close?.();
      // binary search the JPEG quality: ~7 encodes instead of ~19, and it lands right at the limit
      const max = limit * 1024; let lo = 0.05, hi = 0.95, best = await canvasBlob(c, 'image/jpeg', hi);
      if (best.size > max) {
        best = await canvasBlob(c, 'image/jpeg', lo);
        if (best.size <= max) { for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2, b = await canvasBlob(c, 'image/jpeg', mid); if (b.size <= max) { best = b; lo = mid; } else hi = mid; } }
      }
      setOut({ blob: best, url: URL.createObjectURL(best), ok: best.size <= max, w: W, h: H });
      track('image-resizer');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }
  return (<div className="panel">
    <DropZone accept="image/*" onFiles={f => { setFile(f); setOut(null); }} label="Drop your photo or signature here" />
    <div className="row">
      <Num l="Width (px)" v={w} s={setW} min="1" /><Num l="Height (px)" v={h} s={setH} min="1" /><Num l="Max size (KB)" v={limit} s={setLimit} min="1" />
    </div>
    <button disabled={!file || busy || !(limit > 0)} onClick={run}>{busy ? 'Resizing…' : 'Resize'}</button>
    {out && <div className="result">
      <p><b>{kb(out.blob.size)}</b> · {out.w}×{out.h}px {out.ok ? <span className="ok">✓ within limit</span> : <span className="err">could not reach the limit, try fewer pixels</span>}</p>
      <BeforeAfter before={srcUrl} after={out.url} beforeInfo={kb(file.size)} afterInfo={kb(out.blob.size)} title="Your photo: before and after"
        actions={<button onClick={() => download(out.blob, 'resized.jpg')}>Download</button>} />
    </div>}
  </div>);
}
