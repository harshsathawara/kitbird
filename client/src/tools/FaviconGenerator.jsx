import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../ui.jsx';
import { canvasBlob, download, errText, imageToCanvas, toast, track } from '../util.js';
import { buildIco, iconHtml, manifest } from '../colorLogic.js';

const Pills = ({ value, onChange, options }) => (
  <div className="pills" role="group">{options.map(([v, l]) => <button key={v} type="button" className={'pill' + (value === v ? ' on' : '')} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Sec = ({ t, children }) => <section className="crp-sec"><h4>{t}</h4>{children}</section>;
const FILES = [['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['apple-touch-icon.png', 180, 'apple'], ['android-chrome-192x192.png', 192], ['android-chrome-512x512.png', 512], ['maskable-icon-512x512.png', 512, 'maskable']];

/* Draw one icon. 'apple' and 'maskable' are full-bleed squares (the OS rounds them); maskable keeps content inside the 80% safe zone. */
function draw(S, o, src, kind = 'normal') {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), full = kind !== 'normal';
  if (full || !o.clear) {
    const r = full || o.shape === 'square' ? 0 : o.shape === 'circle' ? S / 2 : S * 0.22;
    x.fillStyle = o.bg; x.beginPath(); if (r && x.roundRect) x.roundRect(0, 0, S, S, r); else x.rect(0, 0, S, S); x.fill();
  }
  const area = S * (1 - 2 * o.pad / 100) * (kind === 'maskable' ? 0.8 : 1);
  if (src) { const k = Math.min(area / src.width, area / src.height); x.drawImage(src, (S - src.width * k) / 2, (S - src.height * k) / 2, src.width * k, src.height * k); }
  else if (o.text) { const px = area * (o.text.length > 1 ? 0.62 : 0.85); x.fillStyle = o.fg; x.font = `700 ${px}px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.text, S / 2, S / 2 + px * 0.04); }
  return c;
}

/* Makes favicon.ico, Apple, Android and maskable PWA icons plus the manifest and HTML tags, as one ZIP. */
export default function FaviconGenerator() {
  const [src, setSrc] = useState(null), [text, setText] = useState('A'), [bg, setBg] = useState('#2563eb'), [fg, setFg] = useState('#ffffff'), [shape, setShape] = useState('round');
  const [pad, setPad] = useState(12), [clear, setClear] = useState(false), [name, setName] = useState('My App'), [busy, setBusy] = useState(false);
  const prev = useRef(), o = { text, bg, fg, shape, pad, clear };

  useEffect(() => { const p = prev.current; if (!p) return; p.width = p.height = 128; p.getContext('2d').drawImage(draw(128, o, src), 0, 0); });   // live preview

  async function pick(f) { try { setSrc(f ? await imageToCanvas(f, 1024) : null); } catch (e) { toast('⚠ ' + errText(e)); } }

  async function make() {
    setBusy(true);
    try {
      const JSZip = (await import('jszip')).default, z = new JSZip(), bytes = async c => new Uint8Array(await (await canvasBlob(c)).arrayBuffer());
      for (const [n, s, k] of FILES) z.file(n, await bytes(draw(s, o, src, k)));
      z.file('favicon.ico', buildIco(await Promise.all([16, 32, 48].map(async size => ({ size, png: await bytes(draw(size, o, src)) })))));
      z.file('site.webmanifest', manifest(name || 'My App', bg)); z.file('add-to-head.html', iconHtml(bg));
      download(await z.generateAsync({ type: 'blob' }), 'favicons.zip'); track('favicon-generator');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  return (<div className="panel">
    <DropZone accept="image/*" onFiles={pick} label="Drop a logo (optional)" hint="Or skip this and make an icon from a letter or emoji below" />
    <div className="crp-side" style={{ maxWidth: 640 }}>
      <canvas ref={prev} style={{ width: 96, height: 96, background: 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/16px 16px', borderRadius: 8 }} aria-label="Icon preview" />
      {!src && <Sec t="Letter or emoji"><input value={text} maxLength={3} onChange={e => setText(e.target.value)} aria-label="Letter or emoji" style={{ maxWidth: 120 }} />
        <label>Text colour <input type="color" value={fg} onChange={e => setFg(e.target.value)} /></label></Sec>}
      <Sec t="Background"><label>Colour <input type="color" value={bg} onChange={e => setBg(e.target.value)} /></label>
        <label><input type="checkbox" checked={clear} onChange={e => setClear(e.target.checked)} /> Transparent (browser icons only)</label>
        <Pills value={shape} onChange={setShape} options={[['square', 'Square'], ['round', 'Rounded'], ['circle', 'Circle']]} /></Sec>
      <Sec t="Padding"><label>{pad}%<input type="range" min="0" max="30" value={pad} onChange={e => setPad(+e.target.value)} /></label></Sec>
      <Sec t="App name (for the manifest)"><input value={name} onChange={e => setName(e.target.value)} /></Sec>
    </div>
    <button disabled={busy || (!src && !text)} onClick={make}>{busy ? 'Building…' : 'Download all icons (ZIP)'}</button>
    <p className="muted crp-hint">The ZIP holds favicon.ico (16, 32, 48 px), PNGs for Apple and Android, a maskable PWA icon, site.webmanifest and the HTML tags to paste into your page head. Apple and maskable icons always get a solid background, as those platforms require.</p>
  </div>);
}
