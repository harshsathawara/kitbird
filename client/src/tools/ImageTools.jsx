import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DropZone, Num } from '../ui.jsx';
import BeforeAfter from '../BeforeAfter.jsx';
import { canvasBlob, download, errText, imageToCanvas, kb, toast, track } from '../util.js';

/* small JPEG/PNG data URL of a canvas (or a region of it) for the Before | After viewer */
const snap = (c, max = 1400, r, type = 'image/jpeg') => {
  const sx = r ? r.x : 0, sy = r ? r.y : 0, sw = r ? r.w : c.width, sh = r ? r.h : c.height, k = Math.min(1, max / Math.max(sw, sh)), o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(sw * k)); o.height = Math.max(1, Math.round(sh * k));
  const x = o.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); }
  x.imageSmoothingQuality = 'high'; x.drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height); return o.toDataURL(type, 0.9);
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={String(v)} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;

/* =====================================================================  CROP & ROTATE */
const RATIOS = [['Free', 0], ['Original', -1], ['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['4:3', 4 / 3], ['16:9', 16 / 9], ['9:16', 9 / 16], ['Passport 35×45', 35 / 45], ['Aadhaar 25×35', 25 / 35], ['A4', 210 / 297]];
const MAXW = 5000, MIN = 24, HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const fit = (r, W, H) => {                    // largest centred box of ratio r (0 = free) inside 90% of the image
  const mw = W * .9, mh = H * .9; let w = mw, h = mh;
  if (r) { if (mw / mh > r) { h = mh; w = h * r; } else { w = mw; h = w / r; } }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
};
const moveBox = (c, dx, dy, W, H) => ({ ...c, x: clamp(c.x + dx, 0, W - c.w), y: clamp(c.y + dy, 0, H - c.h) });
function resizeBox(c, h, dx, dy, W, H, r) {
  const hasW = h.includes('w'), hasE = h.includes('e'), hasN = h.includes('n'), hasS = h.includes('s');
  let L = c.x, R = c.x + c.w, T = c.y, B = c.y + c.h;
  if (!r) {
    if (hasW) L = clamp(L + dx, 0, R - MIN); if (hasE) R = clamp(R + dx, L + MIN, W);
    if (hasN) T = clamp(T + dy, 0, B - MIN); if (hasS) B = clamp(B + dy, T + MIN, H);
    return { x: L, y: T, w: R - L, h: B - T };
  }
  if ((hasW || hasE) && (hasN || hasS)) {                                   // corner, ratio locked
    const ax = hasW ? R : L, ay = hasN ? B : T;
    let w = Math.max(c.w + (hasW ? -dx : dx), (c.h + (hasN ? -dy : dy)) * r);
    const maxW = Math.min(hasW ? ax : W - ax, (hasN ? ay : H - ay) * r);
    w = clamp(w, MIN, Math.max(MIN, maxW)); const hh = w / r;
    return { x: hasW ? ax - w : ax, y: hasN ? ay - hh : ay, w, h: hh };
  }
  if (hasW || hasE) {                                                       // side, ratio locked: grows around the vertical centre
    const ax = hasW ? R : L, cy = c.y + c.h / 2; let w = c.w + (hasW ? -dx : dx);
    w = clamp(w, MIN, Math.max(MIN, Math.min(hasW ? ax : W - ax, Math.min(cy, H - cy) * 2 * r))); const hh = w / r;
    return { x: hasW ? ax - w : ax, y: cy - hh / 2, w, h: hh };
  }
  const ay = hasN ? B : T, cx = c.x + c.w / 2; let hh = c.h + (hasN ? -dy : dy);   // top/bottom, ratio locked
  hh = clamp(hh, MIN, Math.max(MIN, Math.min(hasN ? ay : H - ay, Math.min(cx, W - cx) * 2 / r))); const w = hh * r;
  return { x: cx - w / 2, y: hasN ? ay - hh : ay, w, h: hh };
}

export function ImageCropper() {
  const [src, setSrc] = useState(null), [name, setName] = useState('image'), [rot, setRot] = useState(0), [fx, setFx] = useState(false), [fy, setFy] = useState(false);
  const [rl, setRl] = useState('Free'), [crop, setCrop] = useState(null), [fmt, setFmt] = useState('image/jpeg'), [ql, setQl] = useState(92), [ow, setOw] = useState(0), [info, setInfo] = useState(''), [busy, setBusy] = useState(false);
  const stage = useRef(), view = useRef(), drag = useRef(null);
  const [cmp, setCmp] = useState(null);

  const work = useMemo(() => {                                              // the image with rotation + flip applied
    if (!src) return null;
    const sw = rot % 180 !== 0, W = sw ? src.height : src.width, H = sw ? src.width : src.height, c = document.createElement('canvas');
    c.width = W; c.height = H; const x = c.getContext('2d');
    x.translate(W / 2, H / 2); x.rotate(rot * Math.PI / 180); x.scale(fx ? -1 : 1, fy ? -1 : 1); x.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }, [src, rot, fx, fy]);
  const W = work ? work.width : 0, H = work ? work.height : 0;
  const rv = RATIOS.find(r => r[0] === rl)[1], r = rv === -1 ? (H ? W / H : 0) : rv;

  useLayoutEffect(() => { if (work) setCrop(fit(r, work.width, work.height)); /* eslint-disable-next-line */ }, [work, rl]);
  useEffect(() => {
    if (!work || !view.current) return;
    const s = Math.min(1, 1400 / Math.max(W, H)), c = view.current; c.width = Math.round(W * s); c.height = Math.round(H * s);
    c.getContext('2d').drawImage(work, 0, 0, c.width, c.height);
  }, [work, W, H]);

  useEffect(() => {                                              // live Before | After: your photo vs the cropped result
    if (!work || !crop) { setCmp(null); return; }
    const t = setTimeout(() => setCmp({ b: snap(work), a: snap(work, 1400, crop) }), 160);
    return () => clearTimeout(t);
  }, [work, crop]);

  async function pick(f) {
    if (!f) { setSrc(null); return; }
    try { const c = await imageToCanvas(f, MAXW); setSrc(c); setName(f.name.replace(/\.[^.]+$/, '') || 'image'); setRot(0); setFx(false); setFy(false); setRl('Free'); setInfo(''); }
    catch (e) { toast('⚠ ' + errText(e)); }
  }

  const begin = (e, mode) => { e.preventDefault(); e.stopPropagation(); const rc = stage.current.getBoundingClientRect(); drag.current = { mode, sx: e.clientX, sy: e.clientY, c: { ...crop }, k: W / rc.width }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = e => { const d = drag.current; if (!d) return; const dx = (e.clientX - d.sx) * d.k, dy = (e.clientY - d.sy) * d.k; setCrop(d.mode === 'move' ? moveBox(d.c, dx, dy, W, H) : resizeBox(d.c, d.mode, dx, dy, W, H, r)); };
  const onUp = () => { drag.current = null; };
  const nudge = e => { const s = e.shiftKey ? 10 : 1, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (m) { e.preventDefault(); setCrop(c => moveBox(c, m[0] * W / 500, m[1] * W / 500, W, H)); } };

  const reset = () => { setRot(0); setFx(false); setFy(false); setRl('Free'); if (work) setCrop(fit(0, W, H)); };
  const outW = crop ? (ow > 0 ? Math.min(8000, Math.round(ow)) : Math.round(crop.w)) : 0, outH = crop ? Math.max(1, Math.round(outW * crop.h / crop.w)) : 0;

  async function save() {
    setBusy(true);
    try {
      const c = document.createElement('canvas'); c.width = outW; c.height = outH; const x = c.getContext('2d');
      if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, outW, outH); }
      x.imageSmoothingQuality = 'high'; x.drawImage(work, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH);
      const b = await canvasBlob(c, fmt, ql / 100), ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';
      download(b, `${name}-cropped.${ext}`); setInfo(`Saved ${outW} × ${outH} px · ${kb(b.size)}`); track('image-cropper');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  if (!src) return <div className="panel"><DropZone accept="image/*" onFiles={pick} label="Drop a photo to crop" hint="JPG, PNG or WebP · crop, rotate and resize on your device" /></div>;
  const pc = crop ? { left: crop.x / W * 100 + '%', top: crop.y / H * 100 + '%', width: crop.w / W * 100 + '%', height: crop.h / H * 100 + '%' } : null;

  return (<><div className="panel crp">
    <div className="crp-main">
      <div className="crp-stage" ref={stage} style={{ maxWidth: `min(100%, ${Math.round(560 * W / H)}px)` }}>
        <canvas ref={view} aria-label="Your photo" />
        {pc && <div className="crp-box" style={pc} tabIndex={0} aria-label="Crop area. Drag to move, arrow keys to nudge." onPointerDown={e => begin(e, 'move')} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={nudge}>
          <i className="g1" /><i className="g2" /><i className="g3" /><i className="g4" />
          <span className="crp-dim">{Math.round(crop.w)} × {Math.round(crop.h)}</span>
          {HANDLES.map(h => <b key={h} className={'hd hd-' + h} onPointerDown={e => begin(e, h)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />)}
        </div>}
      </div>
      <p className="muted crp-hint">Drag the frame to move it. Drag the corners or edges to resize.</p>
    </div>

    <div className="crp-side">
      <Sec t="Shape"><Pills value={rl} onChange={setRl} options={RATIOS.map(([l]) => [l, l])} /></Sec>
      <Sec t="Rotate & flip"><div className="tools4">
        <button type="button" className="ghost" onClick={() => setRot((rot + 270) % 360)}><b>⟲</b>Left</button>
        <button type="button" className="ghost" onClick={() => setRot((rot + 90) % 360)}><b>⟳</b>Right</button>
        <button type="button" className="ghost" onClick={() => setFx(!fx)}><b>⇋</b>Flip</button>
        <button type="button" className="ghost" onClick={() => setFy(!fy)}><b>⇅</b>Mirror</button>
      </div></Sec>
      <Sec t="Output">
        <Pills value={fmt} onChange={setFmt} options={[['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']]} />
        {fmt !== 'image/png' && <label>Quality {ql}%<input type="range" min="40" max="100" value={ql} onChange={e => setQl(+e.target.value)} /></label>}
        <Pills value={ow} onChange={setOw} options={[[0, 'Original'], [600, '600 px'], [1080, '1080 px'], [1920, '1920 px']]} />
        <Num l="Or width in px (0 = original)" v={ow} s={setOw} min="0" max="8000" />
        <div className="crp-out"><span>Result</span><b>{outW} × {outH} px</b></div>
      </Sec>
      <button onClick={save} disabled={busy || !crop}>{busy ? 'Saving…' : 'Download cropped image'}</button>
      {info && <p className="ok" role="status">✓ {info}</p>}
      <div className="row"><button type="button" className="ghost sm" onClick={reset}>Reset</button><button type="button" className="ghost sm" onClick={() => { setSrc(null); setInfo(''); }}>Choose another photo</button></div>
      <p className="muted crp-hint">Need an exact size in KB for a form? Use the <Link to="/image-resizer">Photo Resizer</Link>.</p>
    </div>
  </div>
  {cmp && crop && <BeforeAfter before={cmp.b} after={cmp.a} beforeLabel="Full photo" afterLabel="Your crop" afterInfo={`saves as ${outW}×${outH}px`} title="Live preview: what your crop will look like"
    note="This updates as you move the frame, rotate or flip. Use Big screen to check the edges." />}</>);
}

/* =====================================================================  PASSPORT PHOTO */
const PRE = { 'India Passport 35×45 mm': [413, 531], 'Visa 2×2 inch': [600, 600], 'Aadhaar / PAN 25×35 mm': [295, 413], 'Exam 3.5×4.5 cm': [413, 531], 'Stamp 20×25 mm': [236, 295] };
const BGS = [['#ffffff', 'White'], ['#e8f0fb', 'Light blue'], ['#f5f0e6', 'Cream'], ['#dbe6f5', 'Blue-grey']];

export function PassportPhoto() {
  const [img, setImg] = useState(null), [pre, setPre] = useState(Object.keys(PRE)[0]), [z, setZ] = useState(1), [o, setO] = useState({ x: 0, y: 0 }), [bg, setBg] = useState('#ffffff'), [busy, setBusy] = useState(false);
  const cv = useRef(), drag = useRef(null), [cmp, setCmp] = useState(null);
  const [w, h] = PRE[pre];
  const g = useMemo(() => { if (!img) return null; const s = Math.max(w / img.width, h / img.height) * z, dw = img.width * s, dh = img.height * s; return { dw, dh, mx: Math.max(0, (dw - w) / 2), my: Math.max(0, (dh - h) / 2) }; }, [img, w, h, z]);
  const off = g ? { x: clamp(o.x, -g.mx, g.mx), y: clamp(o.y, -g.my, g.my) } : o;
  const draw = (c, x0 = 0, y0 = 0) => { const x = c.getContext('2d'); x.save(); x.translate(x0, y0); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.drawImage(img, (w - g.dw) / 2 + off.x, (h - g.dh) / 2 + off.y, g.dw, g.dh); x.restore(); };
  useEffect(() => { if (!img || !cv.current) return; cv.current.width = w; cv.current.height = h; draw(cv.current); });
  useEffect(() => {                                                                                   // Before | After preview
    if (!img || !g) { setCmp(null); return; }
    const t = setTimeout(() => { if (cv.current) setCmp({ b: snap(img), a: snap(cv.current, 900) }); }, 160);
    return () => clearTimeout(t);
  }, [img, w, h, z, o.x, o.y, bg]);

  async function pick(f) {
    if (!f) { setImg(null); return; }
    try { setImg(await imageToCanvas(f, 4000)); setZ(1); setO({ x: 0, y: 0 }); } catch (e) { toast('⚠ ' + errText(e)); }
  }
  const down = e => { drag.current = { sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { const d = drag.current; if (!d) return; const k = w / e.currentTarget.getBoundingClientRect().width; setO({ x: d.ox + (e.clientX - d.sx) * k, y: d.oy + (e.clientY - d.sy) * k }); };
  const up = () => { drag.current = null; };

  const SW = 1200, SH = 1800, gap = 24, cols = Math.max(1, Math.floor((SW - gap) / (w + gap))), rows = Math.max(1, Math.floor((SH - gap) / (h + gap)));
  async function photo() { setBusy(true); try { download(await canvasBlob(cv.current, 'image/jpeg', .95), 'photo.jpg'); track('passport-photo-maker'); } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); } }
  async function sheet() {
    setBusy(true);
    try {
      const c = document.createElement('canvas'); c.width = SW; c.height = SH; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, SW, SH);
      const ox = (SW - (cols * w + (cols - 1) * gap)) / 2, oy = (SH - (rows * h + (rows - 1) * gap)) / 2;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { draw(c, ox + k * (w + gap), oy + r * (h + gap)); x.strokeStyle = '#c9cfcd'; x.lineWidth = 1; x.strokeRect(ox + k * (w + gap) - .5, oy + r * (h + gap) - .5, w + 1, h + 1); }
      download(await canvasBlob(c, 'image/jpeg', .95), 'print-sheet-4x6.jpg');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  if (!img) return <div className="panel"><DropZone accept="image/*" onFiles={pick} label="Drop a clear front-facing photo" hint="We crop it to passport, visa or ID size and make a print sheet" /></div>;
  return (<><div className="panel crp">
    <div className="crp-main">
      <div className="crp-stage pp" style={{ maxWidth: Math.min(360, Math.round(480 * w / h)) }}>
        <canvas ref={cv} className="pp-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Photo preview. Drag to reposition." />
        <i className="pp-face" aria-hidden="true" />
      </div>
      <p className="muted crp-hint">Drag the photo to position the face inside the oval. Use the slider to zoom.</p>
    </div>
    <div className="crp-side">
      <Sec t="Photo size"><Pills value={pre} onChange={v => { setPre(v); setO({ x: 0, y: 0 }); }} options={Object.keys(PRE).map(k => [k, k])} /><p className="muted crp-hint" style={{ margin: 0 }}>{w} × {h} px</p></Sec>
      <Sec t="Position"><label>Zoom {z.toFixed(2)}×<input type="range" min="1" max="3" step=".02" value={z} onChange={e => setZ(+e.target.value)} /></label>
        <button type="button" className="ghost sm" onClick={() => { setZ(1); setO({ x: 0, y: 0 }); }}>Reset position</button></Sec>
      <Sec t="Background"><div className="swatches">{BGS.map(([v, n]) => <button type="button" key={v} className={'sw' + (bg === v ? ' on' : '')} style={{ background: v }} title={n} aria-label={n} aria-pressed={bg === v} onClick={() => setBg(v)} />)}</div></Sec>
      <button onClick={photo} disabled={busy}>Download photo (JPG)</button>
      <button className="ghost" onClick={sheet} disabled={busy}>Download 4×6 print sheet ({cols * rows} photos)</button>
      <button type="button" className="ghost sm" onClick={() => setImg(null)}>Choose another photo</button>
    </div>
  </div>
  {cmp && <BeforeAfter before={cmp.b} after={cmp.a} beforeLabel="Your photo" afterLabel="Passport photo" afterInfo={`${w}×${h}px`} title="Your photo vs the final passport photo" />}</>);
}

/* =====================================================================  SIGNATURE */
const INK = ['#111827', '#1d4ed8', '#0f766e', '#b91c1c'];
const SW_ = 900, SH_ = 300;

export function SignatureMaker() {
  const cv = useRef(), strokes = useRef([]), cur = useRef(null);
  const [color, setColor] = useState(INK[0]), [width, setWidth] = useState(4), [n, setN] = useState(0);

  const paint = (ctx, list, bg) => {
    ctx.clearRect(0, 0, SW_, SH_); if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, SW_, SH_); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of list) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width; const p = s.pts;
      if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], s.width / 2, 0, 7); ctx.fill(); continue; }
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);   // smooth curves
      ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); ctx.stroke();
    }
  };
  const redraw = () => paint(cv.current.getContext('2d'), strokes.current);
  const pos = e => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) * SW_ / r.width, (e.clientY - r.top) * SH_ / r.height]; };
  const down = e => { e.currentTarget.setPointerCapture(e.pointerId); cur.current = { color, width, pts: [pos(e)] }; strokes.current.push(cur.current); redraw(); setN(strokes.current.length); };
  const move = e => { if (!cur.current) return; cur.current.pts.push(pos(e)); redraw(); };
  const up = () => { cur.current = null; };
  const undo = () => { strokes.current.pop(); redraw(); setN(strokes.current.length); };
  const clear = () => { strokes.current = []; redraw(); setN(0); };

  async function save(transparent) {
    try {
      const pts = strokes.current.flatMap(s => s.pts.map(p => [p[0], p[1], s.width]));
      const pad = 24, x0 = Math.max(0, Math.min(...pts.map(p => p[0] - p[2])) - pad), y0 = Math.max(0, Math.min(...pts.map(p => p[1] - p[2])) - pad);
      const x1 = Math.min(SW_, Math.max(...pts.map(p => p[0] + p[2])) + pad), y1 = Math.min(SH_, Math.max(...pts.map(p => p[1] + p[2])) + pad);
      const full = document.createElement('canvas'); full.width = SW_; full.height = SH_; paint(full.getContext('2d'), strokes.current, transparent ? null : '#fff');
      const out = document.createElement('canvas'); out.width = Math.round(x1 - x0); out.height = Math.round(y1 - y0); out.getContext('2d').drawImage(full, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      download(await canvasBlob(out, transparent ? 'image/png' : 'image/jpeg', .95), transparent ? 'signature.png' : 'signature.jpg');
    } catch (e) { toast('⚠ ' + errText(e)); }
  }

  return (<div className="panel sig">
    <div className="sig-pad"><canvas ref={cv} width={SW_} height={SH_} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Signature pad. Draw with mouse, finger or pen." />
      {!n && <span className="sig-ph" aria-hidden="true">Sign here</span>}<i className="sig-line" aria-hidden="true" /></div>
    <div className="row sig-ctl">
      <div><div className="lbl2">Ink</div><div className="swatches">{INK.map(c => <button type="button" key={c} className={'sw' + (color === c ? ' on' : '')} style={{ background: c }} aria-label={'Ink ' + c} aria-pressed={color === c} onClick={() => setColor(c)} />)}</div></div>
      <label style={{ flex: 1, minWidth: 160 }}>Pen thickness {width}<input type="range" min="2" max="12" value={width} onChange={e => setWidth(+e.target.value)} /></label>
      <button type="button" className="ghost sm" onClick={undo} disabled={!n}>↶ Undo</button><button type="button" className="ghost sm" onClick={clear} disabled={!n}>Clear</button>
    </div>
    <div className="row"><button disabled={!n} onClick={() => save(true)}>Download PNG (transparent)</button><button className="ghost" disabled={!n} onClick={() => save(false)}>Download JPG (white)</button></div>
    <p className="muted crp-hint">The image is trimmed to your signature automatically. Use the transparent PNG with <Link to="/sign-pdf">Sign PDF</Link>.</p>
  </div>);
}
