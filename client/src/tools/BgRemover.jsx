import { useEffect, useMemo, useRef, useState } from 'react';
import BeforeAfter from '../BeforeAfter.jsx';
import { DropZone, Progress } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, loadImage, toast, track } from '../util.js';

const MAX_SIDE = 1600;          // working size: keeps the AI fast and memory-safe
const AI_TIMEOUT = 150000;      // give up on the AI model after 2.5 min and use quick mode
const SWATCHES = [['Transparent', ''], ['White', '#ffffff'], ['Blue', '#2563eb'], ['Sky', '#bcd7f5'], ['Red', '#dc2626'], ['Green', '#16a34a'], ['Black', '#000000']];

/* ---------- Quick mode: no download, works offline, best for plain backgrounds ---------- */
function quickRemove(src, tol) {
  const W = src.width, H = src.height, out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d'); ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  const R = [], G = [], B = [], step = Math.max(1, Math.floor(Math.max(W, H) / 240));
  const take = (x, y) => { const i = (y * W + x) * 4; R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); };
  for (let x = 0; x < W; x += step) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y += step) { take(0, y); take(W - 1, y); }
  const med = a => a.sort((p, q) => p - q)[a.length >> 1];
  const br = med(R), bg = med(G), bb = med(B);
  const dist = i => Math.sqrt((d[i] - br) ** 2 + (d[i + 1] - bg) ** 2 + (d[i + 2] - bb) ** 2);
  const hi = tol * 1.6, seen = new Uint8Array(W * H), stack = new Int32Array(W * H);
  let sp = 0;
  const push = p => { if (!seen[p] && dist(p * 4) <= hi) { seen[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (sp) {                                   // flood fill inwards from the border only,
    const p = stack[--sp], x = p % W;            // so similar colours inside the subject survive
    const i = p * 4, dd = dist(i);
    d[i + 3] = dd <= tol ? 0 : Math.round(((dd - tol) / (hi - tol)) * 255);   // soft edge band
    if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/* ---------- AI mode ---------- */
async function aiRemove(src, onProgress) {
  const { removeBackground } = await import('@imgly/background-removal');
  const blob = await canvasBlob(src, 'image/png');
  const job = removeBackground(blob, {
    model: 'isnet_quint8', device: 'cpu', output: { format: 'image/png' },
    progress: (key, cur, total) => onProgress(String(key).startsWith('fetch') ? 'Downloading the AI model (first time only)…' : 'Removing the background…', total ? cur / total : -1),
  });
  const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('The AI model took too long to load')), AI_TIMEOUT));
  const res = await Promise.race([job, timer]);
  const im = await loadImage(res), c = document.createElement('canvas');
  c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); im.close?.();
  return c;
}

export function BgRemover() {
  const [src, setSrc] = useState(null), [srcUrl, setSrcUrl] = useState(''), [cut, setCut] = useState(null), [cutUrl, setCutUrl] = useState('');
  const [mode, setMode] = useState('ai'), [tol, setTol] = useState(40), [bg, setBg] = useState(''), [custom, setCustom] = useState('#ffd166');
  const [busy, setBusy] = useState(false), [prog, setProg] = useState({ pct: -1, text: '' }), [note, setNote] = useState(''), [showOrig, setShowOrig] = useState(false), [name, setName] = useState('photo');
  const job = useRef(0);

  async function pick(file) {
    job.current++; setCut(null); setCutUrl(''); setNote(''); setShowOrig(false); setBusy(false);
    if (!file) { setSrc(null); setSrcUrl(''); return; }
    try {
      const c = await imageToCanvas(file, MAX_SIDE);
      setSrc(c); setSrcUrl(c.toDataURL('image/jpeg', 0.9)); setName(file.name.replace(/\.[^.]+$/, '') || 'photo');
    } catch (e) { setSrc(null); setSrcUrl(''); toast('⚠ ' + errText(e)); }
  }

  function show(c) { setCut(c); setCutUrl(c.toDataURL('image/png')); setShowOrig(false); }

  async function run() {
    if (!src || busy) return;
    const id = ++job.current; setBusy(true); setNote('');
    try {
      if (mode === 'quick') {
        setProg({ pct: -1, text: 'Removing the background…' });
        await new Promise(r => setTimeout(r, 30));            // let the spinner paint first
        show(quickRemove(src, tol));
      } else {
        try {
          setProg({ pct: -1, text: 'Starting the AI engine…' });
          const c = await aiRemove(src, (text, pct) => id === job.current && setProg({ text, pct }));
          if (id !== job.current) return;
          show(c);
        } catch (e) {
          if (id !== job.current) return;
          console.warn('AI background removal failed, using quick mode', e);
          setProg({ pct: -1, text: 'AI model unavailable, using quick mode…' });
          await new Promise(r => setTimeout(r, 30));
          show(quickRemove(src, tol));
          setNote('The AI model could not load (it needs an internet connection the first time), so quick mode was used. Quick mode works best on plain backgrounds. Adjust sensitivity below if needed.');
          setMode('quick');
        }
      }
      track('remove-background');
    } catch (e) { toast('⚠ ' + errText(e)); }
    finally { if (id === job.current) setBusy(false); }
  }

  /* Quick mode re-runs live while the slider moves */
  useEffect(() => {
    if (mode !== 'quick' || !cut || !src || busy) return;
    const t = setTimeout(() => show(quickRemove(src, tol)), 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tol]);

  const color = bg === 'custom' ? custom : bg;
  // the "After" picture includes the background colour chosen below
  const afterUrl = useMemo(() => {
    if (!cut) return '';
    const c = document.createElement('canvas'); c.width = cut.width; c.height = cut.height;
    const x = c.getContext('2d'); if (color) { x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); } x.drawImage(cut, 0, 0);
    return c.toDataURL('image/png');
  }, [cut, cutUrl, color]);
  async function save(type) {
    if (!cut) return;
    try {
      const c = document.createElement('canvas'); c.width = cut.width; c.height = cut.height;
      const x = c.getContext('2d');
      if (color || type === 'image/jpeg') { x.fillStyle = color || '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(cut, 0, 0);
      download(await canvasBlob(c, type, 0.95), `${name}-no-bg.${type === 'image/jpeg' ? 'jpg' : 'png'}`);
    } catch (e) { toast('⚠ ' + errText(e)); }
  }

  return <div className="panel bgr">
    <DropZone accept="image/png,image/jpeg,image/webp,image/*" onFiles={pick} label="Drop your photo here" hint="JPG, PNG or WebP · runs on your device" />

    {src && <>
      <div className="seg" role="group" aria-label="Removal method">
        <button type="button" className={mode === 'ai' ? 'on' : ''} aria-pressed={mode === 'ai'} onClick={() => setMode('ai')} disabled={busy}>✨ Smart AI<small>Best for people & objects</small></button>
        <button type="button" className={mode === 'quick' ? 'on' : ''} aria-pressed={mode === 'quick'} onClick={() => setMode('quick')} disabled={busy}>⚡ Quick<small>Plain backgrounds, instant</small></button>
      </div>
      {mode === 'quick' && <label>Sensitivity {tol}<input type="range" min="8" max="120" value={tol} onChange={e => setTol(+e.target.value)} /></label>}
      <button onClick={run} disabled={busy}>{busy ? 'Working…' : cut ? 'Run again' : 'Remove background'}</button>
    </>}

    {busy && <Progress pct={prog.pct} text={prog.text} />}
    {note && <p className="notice">{note}</p>}

    {src && !cutUrl && <div className="bgr-stage">
      <div className="bgr-view" style={{ background: 'var(--bg)' }}><img src={srcUrl} alt="Original photo" /></div>
    </div>}
    {cutUrl && <BeforeAfter before={srcUrl} after={afterUrl} title="Original vs background removed" afterLabel={color ? 'New background' : 'Transparent'}
      note="The checkerboard pattern means the background is transparent. Pick a colour below to see it with a new background." />}

    {cutUrl && <>
      <div><div className="lbl2">Background</div>
        <div className="swatches">
          {SWATCHES.map(([n, v]) => <button type="button" key={n} className={'sw' + (bg === v ? ' on' : '') + (v ? '' : ' none')} style={v ? { background: v } : undefined} title={n} aria-label={n} aria-pressed={bg === v} onClick={() => setBg(v)} />)}
          <label className={'sw custom' + (bg === 'custom' ? ' on' : '')} title="Pick any colour" style={{ background: custom }}><input type="color" value={custom} onChange={e => { setCustom(e.target.value); setBg('custom'); }} aria-label="Custom colour" /></label>
        </div></div>
      <div className="row">
        <button onClick={() => save('image/png')}>Download PNG{color ? '' : ' (transparent)'}</button>
        {color && <button className="ghost" onClick={() => save('image/jpeg')}>Download JPG (smaller)</button>}
      </div>
    </>}
  </div>;
}
