import { useMemo, useState } from 'react';
import { download, toast, track } from '../util.js';
import { check } from '../idLogic.js';

const SAMPLE = 'ABCPE1234F\n27AAPFU0939F1ZV\nSBIN0000300';
const q = s => '"' + String(s).replace(/"/g, '""') + '"';

/* Paste one or many numbers, one per line. The type (PAN, GSTIN, IFSC, Aadhaar) is detected from the length. */
export default function IdValidator() {
  const [txt, setTxt] = useState('');
  const rows = useMemo(() => txt.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 500).map(check), [txt]);
  const okN = rows.filter(r => r.ok).length;
  const csv = () => { download(new Blob(['Value,Type,Valid,Note\n' + rows.map(r => [r.value, r.type, r.ok ? 'Yes' : 'No', r.msg + (r.info ? ' ' + r.info : '')].map(q).join(',')).join('\n')], { type: 'text/csv' }), 'validation-results.csv'); track('id-validator'); };
  return (<div className="panel">
    <label>PAN, GSTIN, IFSC or Aadhaar, one per line
      <textarea rows={5} value={txt} onChange={e => setTxt(e.target.value)} placeholder={SAMPLE} spellCheck={false} autoCapitalize="characters" style={{ fontFamily: 'monospace' }} /></label>
    <div className="row"><button type="button" className="ghost" onClick={() => setTxt(SAMPLE)}>Try examples</button>
      {txt && <button type="button" className="ghost" onClick={() => setTxt('')}>Clear</button>}
      {rows.length > 1 && <button type="button" className="ghost" onClick={csv}>Download results (CSV)</button>}
      {rows.length > 1 && <span role="status">{okN} of {rows.length} valid</span>}</div>
    <ul className="exl">{rows.map((r, i) => <li key={i} className="exrow" style={{ borderColor: r.ok ? '#16a34a' : '#dc2626' }}>
      <div><b style={{ fontFamily: 'monospace' }}>{r.value}</b> <small>{r.type !== '?' && r.type}</small><br />
        <span className={r.ok ? '' : 'err'}>{r.ok ? '✓' : '✗'} {r.msg}</span>{r.info && <><br /><small>{r.info}</small></>}</div>
      {r.ok && <button className="mini" onClick={() => navigator.clipboard?.writeText(r.value).then(() => toast('Copied ' + r.value))}>Copy</button>}</li>)}</ul>
    <p className="muted crp-hint">This checks the format and the built-in checksum, on your device. It cannot confirm that a number was actually issued or is active. For that, use the official portal (Income Tax e-filing, GST portal, RBI/bank, UIDAI).</p>
  </div>);
}
