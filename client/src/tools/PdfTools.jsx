import { useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import { DropZone } from '../ui.jsx';
import { PdfPreview, useBuilt } from '../BeforeAfter.jsx';

export function SplitPdf() {
  const [f, setF] = useState(null), [rg, setRg] = useState('1-2');
  const built = useBuilt(async () => {
    const src = await PDFDocument.load(await f.arrayBuffer()), out = await PDFDocument.create(), idx = [];
    rg.split(',').forEach(p => { const [a, b = a] = p.trim().split('-').map(Number); for (let i = a; i <= b; i++) if (i >= 1 && i <= src.getPageCount()) idx.push(i - 1); });
    if (!idx.length) throw new Error('No valid pages. Type page numbers like 1-3,5,8-10.');
    (await out.copyPages(src, idx)).forEach(p => out.addPage(p)); return out.save();
  }, [f, rg], !!f, 400);
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} />
    <label>Pages to keep (e.g. 1-3,5,8-10)<input value={rg} onChange={e => setRg(e.target.value)} /></label>
    {f && <PdfPreview file={f} built={built} filename="split.pdf" label="Download these pages" independentPages title="Original PDF vs the pages you keep" note="Before shows your full PDF. After shows only the pages you chose." />}</div>;
}
export function RotatePdf() {
  const [f, setF] = useState(null), [d, setD] = useState(90);
  const built = useBuilt(async () => { const doc = await PDFDocument.load(await f.arrayBuffer()); doc.getPages().forEach(p => p.setRotation(degrees((p.getRotation().angle + d) % 360))); return doc.save(); }, [f, d], !!f, 200);
  return <div className="panel"><DropZone accept="application/pdf" onFiles={setF} />
    <label>Rotate<select value={d} onChange={e => setD(+e.target.value)}><option value="90">90° right</option><option value="180">180°</option><option value="270">90° left</option></select></label>
    {f && <PdfPreview file={f} built={built} filename="rotated.pdf" label="Rotate & download" title="Your PDF before and after rotating" />}</div>;
}
