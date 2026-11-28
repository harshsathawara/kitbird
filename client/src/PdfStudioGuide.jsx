import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SITE } from './site.js';

const STEPS = [
  { t: 'Add your files', p: 'Drop one or many PDFs on the page, or tap “Choose files”. JPG and PNG images work too and become pages.', k: 'add' },
  { t: 'Arrange the pages', p: 'Every page appears as a thumbnail. Select, drag, rotate, duplicate, delete or insert blank pages. Undo any step.', k: 'arrange' },
  { t: 'Add finishing touches', p: 'Optionally turn on a watermark or page numbers and set the title and author. You see them on the thumbnails first.', k: 'polish' },
  { t: 'Download', p: 'One tap builds the final PDF on your device. Prefer pictures? Export pages as JPG in a single ZIP.', k: 'get' },
];

const FEATURES = [
  ['🧩', 'Merge many files', 'Add several PDFs and images. Pages from all of them live in one grid.'],
  ['↕️', 'Drag to reorder', 'Drag pages on a computer, or use Move earlier / later on a phone.'],
  ['↻', 'Rotate in one tap', 'Fix sideways scans for one page or a whole selection.'],
  ['🗑', 'Delete and keep', 'Remove pages, or keep only the ones you selected.'],
  ['⧉', 'Duplicate and blank', 'Repeat a page, or insert a blank page exactly where you need it.'],
  ['💧', 'Watermark', 'Diagonal text in your colour and opacity, on every page.'],
  ['#', 'Page numbers', 'Six positions and four styles, starting from any number.'],
  ['🖼', 'Export as JPG', 'Save selected or all pages as images, bundled in one ZIP.'],
];

const KEYS = [
  ['Click or tap a page', 'Select it'], ['Shift + click', 'Select a range'], ['Drag a page', 'Move it (selected pages move together)'],
  ['Ctrl / ⌘ + A', 'Select all pages'], ['Delete', 'Remove selected pages'], ['Ctrl / ⌘ + Z', 'Undo'],
  ['Ctrl / ⌘ + Shift + Z', 'Redo'], ['Esc', 'Clear selection'],
];

const FAQ = [
  ['Are my files uploaded anywhere?', 'No. PDF Studio runs entirely in your browser. Your PDFs are read, previewed and rebuilt on your own device. Close the tab and they are gone.'],
  ['Does it change my original file?', 'Never. Your original stays untouched. PDF Studio builds a new file when you press Download.'],
  ['Will text stay selectable and sharp?', 'Yes. Pages are copied as they are, not turned into pictures, so text, links and quality are preserved. Only the JPG export creates images.'],
  ['Can it open password-protected PDFs?', 'Not yet. Remove the password in the app that created it, then add the file here.'],
  ['Can I edit the text inside a PDF?', 'No. PDF Studio is for organising pages and stamping them. To add a signature use the Sign PDF tool.'],
  ['How big a file can I use?', 'It depends on your device. Phones handle typical documents well. Very large files (hundreds of pages) work best on a computer.'],
  ['How do I make the PDF smaller?', 'Download it from PDF Studio, then open Compress PDF to Size and set the KB limit you need.'],
];

function Art({ k }) {
  if (k === 'add') return <div className="gd-art a-add" aria-hidden="true"><i /><i /><i /><b>＋</b></div>;
  if (k === 'arrange') return <div className="gd-art a-arr" aria-hidden="true"><i>1</i><i className="m">3</i><i className="on">2</i><i>4</i></div>;
  if (k === 'polish') return <div className="gd-art a-pol" aria-hidden="true"><i><u>DRAFT</u><s>1 / 4</s></i><i><u>DRAFT</u><s>2 / 4</s></i></div>;
  return <div className="gd-art a-get" aria-hidden="true"><i>PDF</i><b>↓</b></div>;
}

export default function PdfStudioGuide() {
  useEffect(() => { document.title = `How PDF Studio works | ${SITE.name}`; window.scrollTo(0, 0); }, []);
  return (<article className="gd">
    <div className="crumb"><Link to="/">All tools</Link> / <Link to="/pdf-studio">PDF Studio</Link> / How it works</div>

    <header className="gd-hero">
      <div>
        <span className="eyebrow">🔒 Private · Free · No sign-up</span>
        <h1>How PDF Studio works</h1>
        <p>One workspace to merge, reorder, rotate, clean up and stamp your PDFs. It takes about a minute to learn, and everything happens on your device.</p>
        <div className="gd-cta"><Link className="gd-btn" to="/pdf-studio">Open PDF Studio →</Link><a className="gd-btn ghost" href="#steps">See the 4 steps</a></div>
      </div>
      <div className="gd-fan" aria-hidden="true"><i><b /><b /><b /></i><i><b /><b /><b /></i><i><b /><b /><b /></i></div>
    </header>

    <section id="steps" aria-labelledby="gd-s"><div className="gd-h"><h2 id="gd-s">Four simple steps</h2><p>From files to finished PDF.</p></div>
      <ol className="gd-steps">{STEPS.map((s, i) => <li key={s.k}><Art k={s.k} /><span className="n">{i + 1}</span><h3>{s.t}</h3><p>{s.p}</p></li>)}</ol></section>

    <section aria-labelledby="gd-f"><div className="gd-h"><h2 id="gd-f">What you can do</h2><p>Everything you need for everyday PDF jobs, in one place.</p></div>
      <div className="gd-feat">{FEATURES.map(([i, t, p]) => <div key={t}><span aria-hidden="true">{i}</span><b>{t}</b><p>{p}</p></div>)}</div></section>

    <section aria-labelledby="gd-u"><div className="gd-h"><h2 id="gd-u">Quick recipes</h2><p>Most jobs take three taps.</p></div>
      <div className="gd-rec">
        <div><b>Merge two PDFs</b><p>Add both files, drag pages into order, press Download PDF.</p></div>
        <div><b>Remove pages</b><p>Tap the pages, press Delete. Or type a range like <code>3-5, 9</code> and press Select.</p></div>
        <div><b>Fix a sideways scan</b><p>Select the pages, press Rotate right, download.</p></div>
        <div><b>Extract a few pages</b><p>Select them and press “Only selected”, or “Keep only selected” to continue editing.</p></div>
        <div><b>Number a report</b><p>Open Finishing touches, switch on Page numbers, pick a position, download.</p></div>
        <div><b>Combine photos into a PDF</b><p>Add your JPG or PNG images, put them in order, download.</p></div>
      </div></section>

    <section aria-labelledby="gd-k"><div className="gd-h"><h2 id="gd-k">Shortcuts and gestures</h2><p>On a phone, tap a page to select it, then use the toolbar. Reorder with Move earlier and Move later.</p></div>
      <div className="gd-keys">{KEYS.map(([a, b]) => <div key={a}><kbd>{a}</kbd><span>{b}</span></div>)}</div></section>

    <section aria-labelledby="gd-t"><div className="gd-h"><h2 id="gd-t">What happens behind the scenes</h2><p>Why it is fast, and why it is private.</p></div>
      <div className="gd-tech">
        <div><span>🔒</span><b>Your device does the work</b><p>Your files are opened with PDF.js to draw previews and rebuilt with pdf-lib. No file is ever sent to a server.</p></div>
        <div><span>⚡</span><b>Fast by design</b><p>Thumbnails stream in while you work. Moving or deleting pages only changes a list. The real PDF is built once, when you download.</p></div>
        <div><span>↩</span><b>Safe to experiment</b><p>Every change can be undone, and your original files are never modified.</p></div>
      </div></section>

    <section aria-labelledby="gd-q"><div className="gd-h"><h2 id="gd-q">Questions</h2></div>
      <div className="gd-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>

    <section className="gd-end"><h2>Ready to try it?</h2><p>No account, no watermark, no limits.</p><Link className="gd-btn" to="/pdf-studio">Open PDF Studio →</Link>
      <div className="gd-more"><Link to="/compress-pdf">Compress PDF</Link><Link to="/sign-pdf">Sign PDF</Link><Link to="/pdf-to-jpg">PDF to JPG</Link></div></section>
  </article>);
}
