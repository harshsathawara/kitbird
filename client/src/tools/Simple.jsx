import { useState } from 'react';
import QRCode from 'qrcode';
import { Num, inr } from '../ui.jsx';
import { download, toast } from '../util.js';

export function WordCounter() {
  const [t, s] = useState(''); const w = t.trim() ? t.trim().split(/\s+/).length : 0;
  return <div className="panel"><textarea rows="9" value={t} onChange={e => s(e.target.value)} placeholder="Type or paste text…" />
    <div className="stats"><span><b>{w}</b> words</span><span><b>{t.length}</b> characters</span><span><b>{t.split(/[.!?]+/).filter(x => x.trim()).length}</b> sentences</span><span><b>{Math.ceil(w / 200)}</b> min read</span></div></div>;
}
export function AgeCalc() {
  const [d, setD] = useState(''); let r = null;
  if (d) { const b = new Date(d), n = new Date(); let y = n.getFullYear() - b.getFullYear(), m = n.getMonth() - b.getMonth(), dd = n.getDate() - b.getDate();
    if (dd < 0) { m--; dd += new Date(n.getFullYear(), n.getMonth(), 0).getDate(); } if (m < 0) { y--; m += 12; }
    let nb = new Date(n.getFullYear(), b.getMonth(), b.getDate()); if (nb < n) nb.setFullYear(n.getFullYear() + 1);
    r = { y, m, dd, left: Math.ceil((nb - n) / 864e5) }; }
  return <div className="panel"><label>Date of birth<input type="date" value={d} onChange={e => setD(e.target.value)} /></label>
    {r && <div className="result"><h3>{r.y} years, {r.m} months, {r.dd} days</h3><p>Next birthday in {r.left} days</p></div>}</div>;
}
export function SipCalc() {
  const [p, setP] = useState(5000), [r, setR] = useState(12), [y, setY] = useState(10);
  const i = r / 1200, n = y * 12, fv = i ? p * ((Math.pow(1 + i, n) - 1) / i) * (1 + i) : p * n, inv = p * n;
  return <div className="panel"><div className="row"><Num l="Monthly ₹" v={p} s={setP} /><Num l="Return % p.a." v={r} s={setR} /><Num l="Years" v={y} s={setY} /></div>
    <div className="result"><h3>Future value: {inr(fv)}</h3><p>Invested: {inr(inv)} · Gain: {inr(fv - inv)}</p></div></div>;
}
export function GstCalc() {
  const [a, setA] = useState(1000), [r, setR] = useState(18), [add, setAdd] = useState(true);
  const g = add ? a * r / 100 : a - a / (1 + r / 100), base = add ? a : a - g;
  return <div className="panel"><div className="row"><Num l="Amount ₹" v={a} s={setA} /><label>GST %<select value={r} onChange={e => setR(+e.target.value)}>{[5, 12, 18, 28].map(x => <option key={x}>{x}</option>)}</select></label>
    <label>Mode<select onChange={e => setAdd(e.target.value === 'add')}><option value="add">Add GST</option><option value="rem">Remove GST</option></select></label></div>
    <div className="result"><p>Base: {inr(base)}</p><p>CGST {inr(g / 2)} + SGST {inr(g / 2)} = {inr(g)}</p><h3>Total: {inr(base + g)}</h3></div></div>;
}
export function PasswordGen() {
  const [len, setLen] = useState(16), [pw, setPw] = useState('');
  const gen = () => { const L = Math.min(64, Math.max(6, Math.round(len) || 16)); const c = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?'; const a = crypto.getRandomValues(new Uint32Array(L)); setPw([...a].map(x => c[Math.floor(x / 2 ** 32 * c.length)]).join('')); };
  return <div className="panel"><Num l={`Length: ${len}`} v={len} s={setLen} min="6" max="64" /><button onClick={gen}>Generate</button>
    {pw && <div className="result"><code>{pw}</code> <button className="mini" onClick={async () => { try { await navigator.clipboard.writeText(pw); toast('Copied'); } catch { toast('Select the password and copy it'); } }}>Copy</button></div>}</div>;
}
export function CaseConverter() {
  const [t, s] = useState(''); const title = x => x.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return <div className="panel"><textarea rows="7" value={t} onChange={e => s(e.target.value)} placeholder="Your text…" />
    <div className="row"><button onClick={() => s(t.toUpperCase())}>UPPER</button><button onClick={() => s(t.toLowerCase())}>lower</button><button onClick={() => s(title(t))}>Title Case</button><button onClick={() => s(t.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, c => c.toUpperCase()))}>Sentence case</button></div></div>;
}
export function PercentCalc() {
  const [a, setA] = useState(20), [b, setB] = useState(500);
  return <div className="panel"><div className="row"><Num l="X" v={a} s={setA} /><Num l="Y" v={b} s={setB} /></div>
    <div className="result"><p>{a}% of {b} = <b>{(a * b / 100).toFixed(2)}</b></p><p>{a} is <b>{b ? (a / b * 100).toFixed(2) : 0}%</b> of {b}</p><p>Change from {a} to {b}: <b>{a ? ((b - a) / a * 100).toFixed(2) : 0}%</b></p></div></div>;
}
export function JsonFormat() {
  const [t, s] = useState(''), [e, setE] = useState('');
  const run = sp => { try { s(JSON.stringify(JSON.parse(t), null, sp)); setE(''); } catch (x) { setE(x.message); } };
  return <div className="panel"><textarea rows="12" value={t} onChange={x => s(x.target.value)} placeholder='{"paste":"json"}' />
    <div className="row"><button onClick={() => run(2)}>Format</button><button onClick={() => run(0)}>Minify</button></div>{e && <p className="err">{e}</p>}</div>;
}
const U = { Length: { m: 1, km: 1000, cm: .01, mm: .001, mile: 1609.344, ft: .3048, inch: .0254 }, Weight: { kg: 1, g: .001, lb: .453592, oz: .0283495, quintal: 100, tonne: 1000 } };
export function UnitConv() {
  const [c, setC] = useState('Length'), [v, setV] = useState(1), [f, setF] = useState('m'), [t, setT] = useState('km');
  const u = U[c]; const ok = u[f] && u[t];
  return <div className="panel"><div className="row"><label>Type<select value={c} onChange={e => { setC(e.target.value); const k = Object.keys(U[e.target.value]); setF(k[0]); setT(k[1]); }}>{Object.keys(U).map(x => <option key={x}>{x}</option>)}</select></label>
    <Num l="Value" v={v} s={setV} />{[[f, setF], [t, setT]].map(([x, set], i) => <label key={i}>{i ? 'To' : 'From'}<select value={x} onChange={e => set(e.target.value)}>{Object.keys(u).map(k => <option key={k}>{k}</option>)}</select></label>)}</div>
    {ok && <div className="result"><h3>{+(v * u[f] / u[t]).toPrecision(8)} {t}</h3></div>}</div>;
}
export function QrGen() {
  const [t, s] = useState('https://'), [img, setImg] = useState('');
  const run = async () => { try { setImg(await QRCode.toDataURL(t, { width: 480, margin: 2 })); } catch (e) { toast('⚠ ' + (e.message || 'Text is too long for a QR code')); } };
  return <div className="panel"><input value={t} onChange={e => s(e.target.value)} /><button onClick={run}>Generate QR</button>
    {img && <div className="result"><img src={img} alt="QR" /><br /><button onClick={async () => download(await (await fetch(img)).blob(), 'qr.png')}>Download PNG</button></div>}</div>;
}
