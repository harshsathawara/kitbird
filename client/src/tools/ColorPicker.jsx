import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, toast, track } from '../util.js';
import { contrast, hex, hsl, palette, parseHex } from '../colorLogic.js';

const copy = t => navigator.clipboard?.writeText(t).then(() => toast('Copied ' + t), () => toast('Could not copy')) || toast('Copy is not supported here');
const Val = ({ l, v }) => <div className="crp-out"><span>{l}</span><b>{v}</b><button className="mini" onClick={() => copy(v)}>Copy</button></div>;

/* Click a photo to read any pixel, or pull the 6 main colours out of it. */
export default function ColorPicker() {
  const [src, setSrc] = useState(null), [pal, setPal] = useState([]), [rgb, setRgb] = useState([37, 99, 235]), [typed, setTyped] = useState('');
  const ref = useRef();

  useEffect(() => { if (!src || !ref.current) return; const cv = ref.current; cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); }, [src]);

  async function pick(f) {
    if (!f) { setSrc(null); setPal([]); return; }
    try {
      const c = await imageToCanvas(f, 1400), p = palette(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, 6);
      setSrc(c); setPal(p); if (p[0]) setRgb(p[0].rgb); track('color-picker');
    } catch (e) { toast('⚠ ' + errText(e)); }
  }
  const at = e => {
    const cv = ref.current, r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) * cv.width / r.width), y = Math.floor((e.clientY - r.top) * cv.height / r.height);
    const d = cv.getContext('2d').getImageData(Math.max(0, x - 1), Math.max(0, y - 1), 3, 3).data, n = d.length / 4;
    setRgb([0, 1, 2].map(c => { let s = 0; for (let i = 0; i < n; i++) s += d[i * 4 + c]; return Math.round(s / n); }));
  };
  const eye = async () => { try { const r = await new window.EyeDropper().open(); setRgb(parseHex(r.sRGBHex)); } catch { /* cancelled */ } };
  const swatchPng = async () => {
    const c = document.createElement('canvas'), w = 120; c.width = w * pal.length; c.height = 160; const x = c.getContext('2d');
    pal.forEach((p, i) => { x.fillStyle = hex(p.rgb); x.fillRect(i * w, 0, w, 160); x.fillStyle = contrast(p.rgb, [255, 255, 255]) > 3 ? '#fff' : '#000'; x.font = '600 15px sans-serif'; x.textAlign = 'center'; x.fillText(hex(p.rgb).toUpperCase(), i * w + w / 2, 90); });
    download(await canvasBlob(c), 'palette.png');
  };

  const h = hex(rgb), cw = contrast(rgb, [255, 255, 255]), cb = contrast(rgb, [0, 0, 0]);
  const badge = r => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large text only' : 'Fails');
  return (<div className="panel">
    <DropZone accept="image/*" onFiles={pick} label="Drop a photo to pick colours from it" hint="Click anywhere on the photo to read that colour" />
    {src && <canvas ref={ref} onClick={at} style={{ maxWidth: '100%', maxHeight: 420, cursor: 'crosshair', borderRadius: 10 }} aria-label="Photo: click to pick a colour" />}
    <div className="crp-side" style={{ maxWidth: 560 }}>
      <div style={{ height: 70, borderRadius: 10, background: h, border: '1px solid rgba(0,0,0,.12)' }} aria-label={'Selected colour ' + h} />
      <Val l="HEX" v={h.toUpperCase()} /><Val l="RGB" v={`rgb(${rgb.join(', ')})`} /><Val l="HSL" v={(([a, b, c]) => `hsl(${a}, ${b}%, ${c}%)`)(hsl(rgb))} />
      <div className="row"><input aria-label="Type a hex colour" placeholder="#2563eb" value={typed} onChange={e => { setTyped(e.target.value); const p = parseHex(e.target.value); if (p) setRgb(p); }} style={{ maxWidth: 130 }} />
        {'EyeDropper' in window && <button className="ghost" onClick={eye}>Pick from screen</button>}</div>
      <div className="crp-out"><span>White text</span><b>{cw.toFixed(1)}:1 · {badge(cw)}</b></div>
      <div className="crp-out"><span>Black text</span><b>{cb.toFixed(1)}:1 · {badge(cb)}</b></div>
    </div>
    {pal.length > 0 && <><h4 style={{ margin: 0 }}>Colours in this photo</h4>
      <div className="sws">{pal.map(p => { const x = hex(p.rgb); return <button key={x} type="button" className="sw" onClick={() => { setRgb(p.rgb); copy(x); }} aria-label={`Use ${x}`}><i style={{ background: x }} />{x.toUpperCase()}<br /><small>{p.pct.toFixed(0)}%</small></button>; })}</div>
      <div className="row">
        <button className="ghost" onClick={() => copy(':root {\n' + pal.map((p, i) => `  --color-${i + 1}: ${hex(p.rgb)};`).join('\n') + '\n}')}>Copy CSS</button>
        <button className="ghost" onClick={() => copy(JSON.stringify(pal.map(p => hex(p.rgb))))}>Copy JSON</button>
        <button className="ghost" onClick={swatchPng}>Download PNG</button></div></>}
  </div>);
}
