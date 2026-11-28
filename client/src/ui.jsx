import { Component, useEffect, useRef, useState } from 'react';
import { kb, toast } from './util.js';

/* Does this file match an <input accept> string such as "image/*,application/pdf" ? */
const matches = (f, accept) => !accept || accept.split(',').map(s => s.trim().toLowerCase()).some(a =>
  a.endsWith('/*') ? f.type.toLowerCase().startsWith(a.slice(0, -1)) : a.startsWith('.') ? f.name.toLowerCase().endsWith(a) : f.type.toLowerCase() === a);

export function DropZone({ accept, multiple, onFiles, label = 'Drop your file here', hint }) {
  const ref = useRef(); const [over, setOver] = useState(false); const [files, setFiles] = useState([]); const [thumb, setThumb] = useState('');
  useEffect(() => {
    const f = files[0];
    if (!f || !f.type.startsWith('image/')) { setThumb(''); return; }
    const u = URL.createObjectURL(f); setThumb(u); return () => URL.revokeObjectURL(u);
  }, [files]);
  const take = fl => {
    const all = [...fl], ok = all.filter(f => matches(f, accept));
    if (ok.length < all.length) toast(ok.length ? 'Some files were skipped because they are the wrong type' : 'Wrong file type. Please choose ' + (accept || 'a file').replace(/\w+\//g, '').replace(/,/g, ', ').replace('*', 'an image') );
    if (!ok.length) return;
    const use = multiple ? ok : ok.slice(0, 1); setFiles(use); onFiles(multiple ? use : use[0]);
  };
  const clear = e => { e.stopPropagation(); setFiles([]); if (ref.current) ref.current.value = ''; onFiles(multiple ? [] : null); };
  const key = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ref.current.click(); } };
  return (<div className={'drop' + (over ? ' over' : '') + (files.length ? ' has' : '')} role="button" tabIndex={0} onKeyDown={key} onClick={() => ref.current.click()}
    onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
    <input ref={ref} hidden type="file" accept={accept} multiple={multiple} onChange={e => { take(e.target.files); e.target.value = ''; }} />
    {files.length ? <div className="dz-file">
      {thumb ? <img src={thumb} alt="" /> : <span className="dz-ico">✓</span>}
      <div><b>{files.length > 1 ? `${files.length} files selected` : files[0].name}</b>
        <small>{files.length > 1 ? files.map(f => f.name).join(', ').slice(0, 90) : kb(files[0].size)} · click to change</small></div>
      <button type="button" className="mini" onClick={clear} aria-label="Remove file">✕</button>
    </div> : <><div className="dz-ico">＋</div><b>{label}</b><small>{hint || 'or click to browse'}</small></>}
  </div>);
}

export const Num = ({ l, v, s, ...r }) => <label>{l}<input type="number" value={Number.isFinite(v) ? v : ''} onChange={e => s(e.target.value === '' ? 0 : +e.target.value)} {...r} /></label>;
export const inr = n => '₹' + (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('en-IN');

export function Progress({ pct, text }) {
  const known = typeof pct === 'number' && pct >= 0;
  return <div className="prog" role="status" aria-live="polite"><div className={'bar' + (known ? '' : ' ind')}><i style={known ? { width: Math.min(100, Math.round(pct * 100)) + '%' } : undefined} /></div>{text && <small>{text}</small>}</div>;
}

export class ErrorBoundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="panel"><h3 style={{ margin: 0 }}>This tool hit a problem</h3>
      <p className="muted" style={{ margin: 0 }}>{String(this.state.err.message || this.state.err)}</p>
      <div className="row"><button onClick={() => this.setState({ err: null })}>Try again</button><button className="ghost" onClick={() => location.reload()}>Reload page</button></div></div>;
  }
}
