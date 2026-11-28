import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { DropZone, Progress } from '../ui.jsx';
import FileGrid from './FileGrid.jsx';
import { pdfInfo } from '../pdfInfo.js';
import { track, download, pdfBlob, kb, toast, errText } from '../util.js';

let uid = 0;
export default function MergePdf() {
  const [items, setItems] = useState([]), [busy, setBusy] = useState(false), [pct, setPct] = useState(-1), [res, setRes] = useState(null);
  const input = useRef(); const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  function add(list) {
    const pdfs = [...list].filter(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (pdfs.length < list.length) toast('Only PDF files can be added here');
    const fresh = pdfs.map(file => ({ id: ++uid, file, name: file.name, size: file.size }));
    if (!fresh.length) return;
    setRes(null); setItems(a => [...a, ...fresh]);
    fresh.forEach(async it => {
      let patch;
      try { const { pages, thumb } = await pdfInfo(it.file); patch = { pages, thumb, sub: `${pages} page${pages > 1 ? 's' : ''} · ${kb(it.size)}` }; }
      catch (e) { patch = { err: errText(e) }; }
      if (alive.current) setItems(a => a.map(x => x.id === it.id ? { ...x, ...patch } : x));
    });
  }
  const change = a => { setRes(null); setItems(a); };
  const bad = items.some(i => i.err), loading = items.some(i => !i.err && !i.thumb);
  const pages = items.reduce((s, i) => s + (i.pages || 0), 0), size = items.reduce((s, i) => s + i.size, 0);

  async function run() {
    setBusy(true); setPct(0);
    try {
      const merged = await PDFDocument.create();
      for (let k = 0; k < items.length; k++) {
        const src = await PDFDocument.load(await items[k].file.arrayBuffer());
        (await merged.copyPages(src, src.getPageIndices())).forEach(p => merged.addPage(p)); setPct((k + 1) / items.length);
      }
      const blob = pdfBlob(await merged.save()); setRes({ blob, pages: merged.getPageCount() });
      download(blob, 'merged.pdf'); track('merge-pdf');
    } catch (e) { toast('⚠ ' + errText(e)); } finally { setBusy(false); }
  }

  if (!items.length) return <div className="panel"><DropZone accept="application/pdf" multiple onFiles={add} label="Drop your PDF files here" hint="or click to browse · select as many as you like" /></div>;

  return (<div className="panel">
    <input ref={input} hidden type="file" accept="application/pdf" multiple onChange={e => { add(e.target.files); e.target.value = ''; }} />
    <div className="fbar2">
      <div><b>{items.length} file{items.length > 1 ? 's' : ''}</b><span className="muted"> · {loading ? 'reading…' : `${pages} pages`} · {kb(size)}</span></div>
      <div className="row">
        <button type="button" className="ghost sm" onClick={() => change([...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))}>Sort A–Z</button>
        <button type="button" className="ghost sm" onClick={() => change([])}>Clear all</button>
      </div>
    </div>
    <p className="muted tip">Drag a card to move it. The others slide out of the way. The first card becomes page 1.</p>
    <FileGrid items={items} setItems={change} onAdd={() => input.current.click()} addLabel="Add PDFs" />
    {bad && <p className="notice">Remove the file marked ⚠ (damaged or password protected) to continue.</p>}
    {busy && <Progress pct={pct} text="Merging your files…" />}
    {res ? <div className="result done"><h3>✓ Merged {items.length} files into one PDF</h3><p>{res.pages} pages · {kb(res.blob.size)}. Your download should have started.</p>
      <div className="row"><button onClick={() => download(res.blob, 'merged.pdf')}>Download again</button><button className="ghost" onClick={() => { setItems([]); setRes(null); }}>Start over</button></div></div>
      : <button disabled={items.length < 2 || bad || loading || busy} onClick={run}>{busy ? 'Merging…' : items.length < 2 ? 'Add at least 2 PDFs to merge' : `Merge ${items.length} PDFs & download`}</button>}
  </div>);
}
