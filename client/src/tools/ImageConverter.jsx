import { useState } from 'react';
import BeforeAfter, { useUrl } from '../BeforeAfter.jsx';
import { DropZone } from '../ui.jsx';
import { download, kb, loadImage, canvasBlob, toast, errText } from '../util.js';
export default function ImageConverter() {
  const [f, setF] = useState(null), [fmt, setFmt] = useState('image/webp'), [q, setQ] = useState(80), [o, setO] = useState(null), [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const img = await loadImage(f), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(img, 0, 0); img.close?.();
      setO(await canvasBlob(c, fmt, q / 100));
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }
  const srcUrl = useUrl(f), outUrl = useUrl(o);
  const ext = fmt.split('/')[1].replace('jpeg', 'jpg');
  return <div className="panel"><DropZone accept="image/*" onFiles={x => { setF(x); setO(null); }} />
    <div className="row"><label>Format<select value={fmt} onChange={e => { setFmt(e.target.value); setO(null); }}><option value="image/webp">WebP</option><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select></label>
      {fmt !== 'image/png' && <label>Quality {q}%<input type="range" min="10" max="100" value={q} onChange={e => { setQ(+e.target.value); setO(null); }} /></label>}</div>
    <button disabled={!f || busy} onClick={run}>{busy ? 'Converting…' : 'Convert'}</button>
    {o && f && <div className="result"><p>{kb(f.size)} → <b>{kb(o.size)}</b></p>
      <BeforeAfter before={srcUrl} after={outUrl} beforeInfo={kb(f.size)} afterInfo={kb(o.size)} title="Check the quality before you download"
        actions={<button onClick={() => download(o, `${f.name.replace(/\.[^.]+$/, '')}.${ext}`)}>Download</button>} /></div>}</div>;
}
