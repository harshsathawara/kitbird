import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../ui.jsx';
import BeforeAfter from '../BeforeAfter.jsx';
import { canvasBlob, download, errText, imageToCanvas, kb, toast, track } from '../util.js';
import { FILTERS, NO_ADJ, adjustRGBA, unsharp } from '../imageLogic.js';

const MAXW = 4000, PREVIEW = 1100, FONT = "'DM Sans', system-ui, sans-serif";
const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
const Slider = ({ l, v, s, min = -100, max = 100 }) => <label>{l} {v > 0 && min < 0 ? '+' : ''}{v}<input type="range" min={min} max={max} value={v} onChange={e => s(+e.target.value)} /></label>;
const FILTER_NAMES = [['none', 'Original'], ['bw', 'Black & white'], ['sepia', 'Sepia'], ['vintage', 'Vintage'], ['cool', 'Cool'], ['warm', 'Warm'], ['vivid', 'Vivid'], ['fade', 'Fade']];
const STICKERS = ['😀', '😍', '😎', '🔥', '⭐', '❤️', '🎉', '👍', '🌈', '✨', '📌', '🎂', '🙏', '💯', '🇮🇳', '☀️'];
const COLORS = ['#ffffff', '#111827', '#facc15', '#ef4444', '#3b82f6', '#22c55e'];
let uid = 1;

/* Draws text and sticker items onto ctx at a W×H canvas. Sizes are fractions of the width so preview and export match.
   Returns the hit box of each item (used for tapping and dragging in the preview). */
function drawItems(ctx, W, items, selId) {
  const boxes = [];
  for (const it of items) {
    const px = Math.max(8, it.size * W), x = it.x * W, y = it.y * ctx.canvas.height;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = it.type === 'sticker' ? `${px}px ${FONT}` : `${it.bold ? 800 : 500} ${px}px ${FONT}`;
    const w = ctx.measureText(it.text).width;
    if (it.type === 'text') { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = px * 0.12; ctx.shadowOffsetY = px * 0.04; ctx.fillStyle = it.color; }
    ctx.fillText(it.text, x, y); ctx.restore();
    const pad = px * 0.15, b = { id: it.id, x: x - w / 2 - pad, y: y - px * 0.62, w: w + pad * 2, h: px * 1.24 }; boxes.push(b);
    if (it.id === selId) { ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, W / 400); ctx.setLineDash([W / 90, W / 120]); ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineDashOffset = W / 90; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore(); }
  }
  return boxes;
}

export default function PhotoEditor() {
  const [src, setSrc] = useState(null), [name, setName] = useState('photo'), [filter, setFilter] = useState('none'), [adj, setAdj] = useState(NO_ADJ), [sharp, setSharp] = useState(0);
  const [items, setItems] = useState([]), [sel, setSel] = useState(null), [text, setText] = useState(''), [fmt, setFmt] = useState('image/jpeg'), [busy, setBusy] = useState(false);
  const view = useRef(), drag = useRef(null), boxes = useRef([]);

  const base = useMemo(() => {                                              // downsized copy for a fast live preview
    if (!src) return null;
    const s = Math.min(1, PREVIEW / Math.max(src.width, src.height)), c = document.createElement('canvas');
    c.width = Math.round(src.width * s); c.height = Math.round(src.height * s); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return { c, data: c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height) };
  }, [src]);

  useEffect(() => {                                                         // live preview: adjust pixels, then draw items on top
    if (!base || !view.current) return;
    const cv = view.current, W = base.c.width, H = base.c.height; cv.width = W; cv.height = H;
    const d = new ImageData(new Uint8ClampedArray(base.data.data), W, H);
    adjustRGBA(d.data, adj, FILTERS[filter]); if (sharp) unsharp(d.data, W, H, sharp / 100 * 1.2, 1);
    const x = cv.getContext('2d'); x.putImageData(d, 0, 0); boxes.current = drawItems(x, W, items, sel);
  }, [base, adj, filter, sharp, items, sel]);

  const beforeUrl = useMemo(() => (base ? base.c.toDataURL('image/jpeg', 0.9) : ''), [base]);
  const [afterUrl, setAfterUrl] = useState('');
  const changed = filter !== 'none' || sharp !== 0 || items.length > 0 || Object.keys(NO_ADJ).some(k => adj[k] !== NO_ADJ[k]);
  useEffect(() => {                                                         // Before | After copy without the dashed selection box
    if (!base || !changed) { setAfterUrl(''); return; }
    const t = setTimeout(() => {
      const W = base.c.width, H = base.c.height, c = document.createElement('canvas'); c.width = W; c.height = H;
      const d = new ImageData(new Uint8ClampedArray(base.data.data), W, H);
      adjustRGBA(d.data, adj, FILTERS[filter]); if (sharp) unsharp(d.data, W, H, sharp / 100 * 1.2, 1);
      const x = c.getContext('2d'); x.putImageData(d, 0, 0); drawItems(x, W, items, null); setAfterUrl(c.toDataURL('image/jpeg', 0.9));
    }, 200);
    return () => clearTimeout(t);
  }, [base, adj, filter, sharp, items, changed]);

  async function pick(f) {
    if (!f) { setSrc(null); return; }
    try { const c = await imageToCanvas(f, MAXW); setSrc(c); setName(f.name.replace(/\.[^.]+$/, '') || 'photo'); setFilter('none'); setAdj(NO_ADJ); setSharp(0); setItems([]); setSel(null); }
    catch (e) { toast('⚠ ' + errText(e)); }
  }

  const add = (type, t) => {
    const it = { id: uid++, type, text: t, x: 0.5, y: type === 'text' ? 0.5 : 0.35, size: type === 'text' ? 0.08 : 0.14, color: '#ffffff', bold: true };
    setItems(a => [...a, it]); setSel(it.id); if (type === 'text') setText(t);
  };
  const cur = items.find(i => i.id === sel);
  const upd = patch => setItems(a => a.map(i => i.id === sel ? { ...i, ...patch } : i));
  const del = () => { setItems(a => a.filter(i => i.id !== sel)); setSel(null); };

  const pt = e => { const r = view.current.getBoundingClientRect(); return [(e.clientX - r.left) * view.current.width / r.width, (e.clientY - r.top) * view.current.height / r.height]; };
  const down = e => {
    const [px, py] = pt(e), hit = [...boxes.current].reverse().find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
    if (!hit) { setSel(null); return; }
    const it = items.find(i => i.id === hit.id); setSel(hit.id); if (it.type === 'text') setText(it.text);
    drag.current = { dx: px - it.x * view.current.width, dy: py - it.y * view.current.height }; e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = e => {
    if (!drag.current) return; const [px, py] = pt(e), W = view.current.width, H = view.current.height;
    const x = Math.min(1, Math.max(0, (px - drag.current.dx) / W)), y = Math.min(1, Math.max(0, (py - drag.current.dy) / H));
    setItems(a => a.map(i => i.id === sel ? { ...i, x, y } : i));
  };
  const up = () => { drag.current = null; };

  async function save() {
    setBusy(true); await new Promise(r => setTimeout(r, 30));
    try {
      const W = src.width, H = src.height, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
      if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
      x.drawImage(src, 0, 0); const d = x.getImageData(0, 0, W, H);
      adjustRGBA(d.data, adj, FILTERS[filter]); if (sharp) unsharp(d.data, W, H, sharp / 100 * 1.2, 1.4);
      x.putImageData(d, 0, 0); drawItems(x, W, items, null);
      const b = await canvasBlob(c, fmt, 0.93); download(b, `${name}-edited.${fmt === 'image/png' ? 'png' : 'jpg'}`); toast(`Saved ${W}×${H} px · ${kb(b.size)}`); track('photo-editor');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }
  const reset = () => { setFilter('none'); setAdj(NO_ADJ); setSharp(0); };
  const A = k => v => setAdj(a => ({ ...a, [k]: v }));

  if (!src) return <div className="panel"><DropZone accept="image/*" onFiles={pick} label="Drop a photo to edit" hint="Brightness, filters, text and stickers · on your device" /></div>;
  return (<><div className="panel crp">
    <div className="crp-main">
      <div className="crp-stage" style={{ maxWidth: `min(100%, ${Math.round(560 * src.width / src.height)}px)` }}>
        <canvas ref={view} aria-label="Photo preview. Drag text or stickers to move them." style={{ touchAction: 'none', cursor: 'default' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      <p className="muted crp-hint">Tap a text or sticker to select it, then drag to move it.</p>
    </div>
    <div className="crp-side">
      <Sec t="Filters"><Pills value={filter} onChange={setFilter} options={FILTER_NAMES} /></Sec>
      <Sec t="Adjust">
        <Slider l="Brightness" v={adj.brightness} s={A('brightness')} /><Slider l="Contrast" v={adj.contrast} s={A('contrast')} />
        <Slider l="Colour" v={adj.saturation} s={A('saturation')} /><Slider l="Warmth" v={adj.warmth} s={A('warmth')} /><Slider l="Sharpen" v={sharp} s={setSharp} min={0} max={100} />
        <button type="button" className="ghost sm" onClick={reset}>Reset adjustments</button>
      </Sec>
      <Sec t="Text & stickers">
        <button type="button" className="ghost" onClick={() => add('text', 'Your text')}>＋ Add text</button>
        <div className="pills" role="group" aria-label="Stickers">{STICKERS.map(s => <button key={s} type="button" className="pill" style={{ fontSize: 18, padding: '4px 10px' }} aria-label={'Add sticker ' + s} onClick={() => add('sticker', s)}>{s}</button>)}</div>
        {cur && <div className="crp-sec" style={{ background: 'var(--card)' }}>
          <h4>{cur.type === 'text' ? 'Selected text' : 'Selected sticker'}</h4>
          {cur.type === 'text' && <><label>Text<input type="text" value={text} maxLength={60} onChange={e => { setText(e.target.value); upd({ text: e.target.value || ' ' }); }} /></label>
            <div className="swatches">{COLORS.map(c => <button type="button" key={c} className={'sw' + (cur.color === c ? ' on' : '')} style={{ background: c }} aria-label={'Colour ' + c} aria-pressed={cur.color === c} onClick={() => upd({ color: c })} />)}</div>
            <Pills value={cur.bold} onChange={v => upd({ bold: v })} options={[[true, 'Bold'], [false, 'Regular']]} /></>}
          <label>Size<input type="range" min="3" max={cur.type === 'text' ? 25 : 40} value={Math.round(cur.size * 100)} onChange={e => upd({ size: +e.target.value / 100 })} /></label>
          <button type="button" className="ghost sm" onClick={del}>Delete</button>
        </div>}
      </Sec>
      <Sec t="Save"><Pills value={fmt} onChange={setFmt} options={[['image/jpeg', 'JPG'], ['image/png', 'PNG']]} /></Sec>
      <button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Download edited photo'}</button>
      <button type="button" className="ghost sm" onClick={() => setSrc(null)}>Choose another photo</button>
    </div>
  </div>
  {afterUrl && <BeforeAfter before={beforeUrl} after={afterUrl} beforeLabel="Original" afterLabel="Edited" title="Original vs your edits"
    note="Updates live as you change filters, sliders, text and stickers." actions={<button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Download edited photo'}</button>} />}</>);
}
