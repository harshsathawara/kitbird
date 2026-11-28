import { useEffect, useRef, useState } from 'react';
import BeforeAfter from '../BeforeAfter.jsx';
import { DropZone } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, kb, toast, track } from '../util.js';
import { inpaint } from '../imageLogic.js';

const MAXW = 3000;                                    // longest side we work at, to keep the browser fast
const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;

/* Paint over a spot, press Erase, and it is filled in from the pixels around it. Best for blemishes, dust, small objects and text on plain areas. */
export default function ObjectEraser() {
  const [ready, setReady] = useState(false), [name, setName] = useState('photo'), [size, setSize] = useState(3), [painted, setPainted] = useState(false);
  const [steps, setSteps] = useState(0), [busy, setBusy] = useState(false), [fmt, setFmt] = useState('image/png'), [ring, setRing] = useState(null), [dims, setDims] = useState([0, 0]);
  const view = useRef(), ov = useRef(), hist = useRef([]), last = useRef(null), orig = useRef(null);
  const [origUrl, setOrigUrl] = useState(''), [afterUrl, setAfterUrl] = useState(''), [rev, setRev] = useState(0);
  useEffect(() => {                                                    // Before | After: refreshed after every erase, undo or reset
    if (!ready || !steps || !view.current) { setAfterUrl(''); return; }
    setAfterUrl(view.current.toDataURL('image/jpeg', 0.9));
  }, [rev, steps, ready]);

  async function pick(f) {
    if (!f) { setReady(false); return; }
    try {
      const c = await imageToCanvas(f, MAXW); setName(f.name.replace(/\.[^.]+$/, '') || 'photo');
      setReady(true); setDims([c.width, c.height]); hist.current = []; setSteps(0); setPainted(false);
      requestAnimationFrame(() => {
        for (const el of [view.current, ov.current]) { el.width = c.width; el.height = c.height; }
        view.current.getContext('2d').drawImage(c, 0, 0); orig.current = view.current.getContext('2d').getImageData(0, 0, c.width, c.height);
        ov.current.getContext('2d').clearRect(0, 0, c.width, c.height);
        setOrigUrl(view.current.toDataURL('image/jpeg', 0.9)); setAfterUrl('');
      });
    } catch (e) { toast('⚠ ' + errText(e)); }
  }

  const brush = () => Math.max(4, Math.round(dims[0] * size / 100));
  const pos = e => { const r = ov.current.getBoundingClientRect(); return [(e.clientX - r.left) * ov.current.width / r.width, (e.clientY - r.top) * ov.current.height / r.height]; };
  const dab = (a, b) => {
    const x = ov.current.getContext('2d'); x.strokeStyle = x.fillStyle = 'rgba(255,40,70,.6)'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = brush();
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.beginPath(); x.arc(b[0], b[1], brush() / 2, 0, 7); x.fill();
  };
  const down = e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const p = pos(e); last.current = p; dab(p, p); setPainted(true); };
  const move = e => {
    const r = ov.current.getBoundingClientRect(); setRing({ x: e.clientX - r.left, y: e.clientY - r.top, d: brush() * r.width / ov.current.width });
    if (!last.current) return; const p = pos(e); dab(last.current, p); last.current = p;
  };
  const up = () => { last.current = null; };
  const clearMask = () => { ov.current.getContext('2d').clearRect(0, 0, ov.current.width, ov.current.height); setPainted(false); };

  async function erase() {
    setBusy(true); await new Promise(r => setTimeout(r, 30));                                 // let "Erasing…" paint first
    try {
      const W = view.current.width, H = view.current.height, vx = view.current.getContext('2d'), od = ov.current.getContext('2d').getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
      let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0;
      for (let i = 0; i < W * H; i++) if (od[i * 4 + 3] > 24) { mask[i] = 1; n++; const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (!n) { toast('Paint over the spot you want to remove first'); return; }
      const img = vx.getImageData(0, 0, W, H), bx = Math.max(0, x0 - 4), by = Math.max(0, y0 - 4), bw = Math.min(W, x1 + 5) - bx, bh = Math.min(H, y1 + 5) - by;
      const before = vx.getImageData(bx, by, bw, bh);
      const filled = inpaint(img.data, W, H, mask, Math.max(5, Math.min(14, Math.round(brush() / 3))));
      if (!filled) { toast('There is nothing around that area to copy from. Paint a smaller area.'); return; }
      vx.putImageData(img, 0, 0); hist.current.push({ x: bx, y: by, d: before }); if (hist.current.length > 25) hist.current.shift();
      setSteps(hist.current.length); setRev(r => r + 1); clearMask(); track('object-eraser');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }
  const undo = () => { const h = hist.current.pop(); if (h) view.current.getContext('2d').putImageData(h.d, h.x, h.y); setSteps(hist.current.length); setRev(r => r + 1); };
  const reset = () => { if (orig.current) view.current.getContext('2d').putImageData(orig.current, 0, 0); hist.current = []; setSteps(0); setRev(r => r + 1); clearMask(); };

  async function save() {
    try {
      let c = view.current;
      if (fmt === 'image/jpeg') { c = document.createElement('canvas'); c.width = view.current.width; c.height = view.current.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(view.current, 0, 0); }
      const b = await canvasBlob(c, fmt, 0.95); download(b, `${name}-clean.${fmt === 'image/png' ? 'png' : 'jpg'}`); toast(`Saved ${kb(b.size)}`);
    } catch (e) { toast('⚠ ' + errText(e)); }
  }

  if (!ready) return <div className="panel"><DropZone accept="image/*" onFiles={pick} label="Drop a photo to clean up" hint="Remove blemishes, dust, wires, text or small objects" /></div>;
  return (<><div className="panel crp">
    <div className="crp-main">
      <div className="crp-stage" style={{ maxWidth: `min(100%, ${Math.round(600 * dims[0] / dims[1])}px)`, cursor: 'none' }}>
        <canvas ref={view} aria-label="Your photo" />
        <canvas ref={ov} className="er-ov" aria-label="Paint over the area to remove" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { up(); setRing(null); }} />
        {ring && <i className="er-ring" style={{ left: ring.x, top: ring.y, width: ring.d, height: ring.d }} />}
      </div>
      <p className="muted crp-hint">Paint over what you want gone, then press <b>Erase painted area</b>.</p>
    </div>
    <div className="crp-side">
      <Sec t="Brush size"><label>Size {size}%<input type="range" min="1" max="15" value={size} onChange={e => setSize(+e.target.value)} /></label>
        <Pills value={size} onChange={setSize} options={[[1, 'Tiny'], [3, 'Small'], [6, 'Medium'], [12, 'Large']]} /></Sec>
      <button onClick={erase} disabled={busy || !painted}>{busy ? 'Erasing…' : 'Erase painted area'}</button>
      <div className="row"><button type="button" className="ghost sm" onClick={undo} disabled={!steps || busy}>↶ Undo erase</button><button type="button" className="ghost sm" onClick={clearMask} disabled={!painted || busy}>Clear paint</button><button type="button" className="ghost sm" onClick={reset} disabled={busy}>Reset photo</button></div>
      <Sec t="Save"><Pills value={fmt} onChange={setFmt} options={[['image/png', 'PNG'], ['image/jpeg', 'JPG']]} /></Sec>
      <button className="ghost" onClick={save} disabled={busy}>Download photo</button>
      <button type="button" className="ghost sm" onClick={() => setReady(false)}>Choose another photo</button>
      <p className="muted crp-hint">Works best on small spots and plain or textured backgrounds. Very large objects over detailed areas can look smeared, so erase them in small steps.{Math.max(...dims) >= MAXW ? ` Photos are limited to ${MAXW} px on the longest side.` : ''}</p>
    </div>
  </div>
  {afterUrl && origUrl && <BeforeAfter before={origUrl} after={afterUrl} beforeLabel="Original" afterLabel="After erasing" title="Original vs cleaned photo"
    note="Drag the slider across the spot you erased to check that it blends in. Use Zoom for a close look."
    actions={<button onClick={save}>Download photo</button>} />}</>);
}
