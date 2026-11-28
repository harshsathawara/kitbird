import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { DropZone, Progress } from '../ui.jsx';
import FileGrid from './FileGrid.jsx';
import { track, download, pdfBlob, imageToCanvas, canvasBlob, kb, toast, errText } from '../util.js';

let uid = 0;
export default function ImageToPdf() {
  const [items, setItems] = useState([]), [busy, setBusy] = useState(false), [pct, setPct] = useState(-1), [size, setSize] = useState('fit'), [res, setRes] = useState(null);
  const input = useRef(), urls = useRef([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  function add(list) {
    const imgs = [...list].filter(f => f.type.startsWith('image/'));
    if (imgs.length < list.length) toast('Only image files can be added here');
    setRes(null);
    setItems(a => [...a, ...imgs.map(file => { const u = URL.createObjectURL(file); urls.current.push(u); return { id: ++uid, file, name: file.name, thumb: u, sub: kb(file.size) }; })]);
  }
  const change = a => { setRes(null); setItems(a); };

  async function run() {
    setBusy(true); setPct(0);
    try {
      const pdf = await PDFDocument.create();
      for (let k = 0; k < items.length; k++) {
        const f = items[k].file; let img;
        if (f.type === 'image/png' || f.type === 'image/jpeg') { const b = await f.arrayBuffer(); img = f.type === 'image/png' ? await pdf.embedPng(b) : await pdf.embedJpg(b); }
        else img = await pdf.embedJpg(await (await canvasBlob(await imageToCanvas(f, 4000), 'image/jpeg', .92)).arrayBuffer());   // WebP, GIF, BMP…
        if (size === 'a4') {
          const M = 28, W = 595, H = 842, s = Math.min((W - 2 * M) / img.width, (H - 2 * M) / img.height), w = img.width * s, h = img.height * s;
          pdf.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
        } else pdf.addPage([img.width, img.height]).drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        setPct((k + 1) / items.length);
      }
      const blob = pdfBlob(await pdf.save()); setRes(blob); download(blob, 'images.pdf'); track('image-to-pdf');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  if (!items.length) return <div className="panel"><DropZone accept="image/*" multiple onFiles={add} label="Drop your images here" hint="JPG, PNG or WebP · select several at once" /></div>;
  return (<div className="panel">
    <input ref={input} hidden type="file" accept="image/*" multiple onChange={e => { add(e.target.files); e.target.value = ''; }} />
    <div className="fbar2"><div><b>{items.length} image{items.length > 1 ? 's' : ''}</b><span className="muted"> · one per page</span></div>
      <div className="row"><button type="button" className="ghost sm" onClick={() => change([])}>Clear all</button></div></div>
    <p className="muted tip">Drag a card to move it. The first card becomes page 1.</p>
    <FileGrid items={items} setItems={change} onAdd={() => input.current.click()} addLabel="Add images" />
    <div className="seg" role="group" aria-label="Page size">
      <button type="button" className={size === 'fit' ? 'on' : ''} aria-pressed={size === 'fit'} onClick={() => { setSize('fit'); setRes(null); }}>Same as image</button>
      <button type="button" className={size === 'a4' ? 'on' : ''} aria-pressed={size === 'a4'} onClick={() => { setSize('a4'); setRes(null); }}>A4 page</button></div>
    {busy && <Progress pct={pct} text="Creating your PDF…" />}
    {res ? <div className="result done"><h3>✓ PDF created</h3><p>{items.length} page{items.length > 1 ? 's' : ''} · {kb(res.size)}. Your download should have started.</p>
      <div className="row"><button onClick={() => download(res, 'images.pdf')}>Download again</button><button className="ghost" onClick={() => { setItems([]); setRes(null); }}>Start over</button></div></div>
      : <button disabled={busy} onClick={run}>{busy ? 'Creating PDF…' : `Create PDF (${items.length} page${items.length > 1 ? 's' : ''})`}</button>}
  </div>);
}
