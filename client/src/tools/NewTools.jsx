import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone, Num, inr } from '../ui.jsx';
import { download, kb, toast, track } from '../util.js';

const copy = async (t, msg = 'Copied to clipboard') => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { toast('Copy failed. Select the text and copy manually.'); } };
const Seg = ({ value, onChange, options }) => (
  <div className="seg" role="group">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
);

/* ------------------------------------------------------------------ FD / RD */
export function FdRdCalc() {
  const [mode, setMode] = useState('FD'), [amt, setAmt] = useState(100000), [rate, setRate] = useState(7), [yrs, setYrs] = useState(5), [freq, setFreq] = useState(4);
  const pick = m => { setMode(m); setAmt(m === 'FD' ? 100000 : 5000); };
  const i = rate / 100 / freq;
  const valueAt = months => {
    if (mode === 'FD') return amt * Math.pow(1 + i, freq * months / 12);
    let a = 0; for (let k = 1; k <= months; k++) a += amt * Math.pow(1 + i, freq * (months - k + 1) / 12); return a;
  };
  const N = Math.max(0, Math.round(yrs * 12));
  const maturity = valueAt(N), invested = mode === 'FD' ? amt : amt * N, interest = maturity - invested;
  const rows = []; for (let y = 1; y <= Math.min(30, Math.ceil(N / 12)); y++) { const m = Math.min(N, y * 12); const v = valueAt(m), inv = mode === 'FD' ? amt : amt * m; rows.push([y, inv, v - inv, v]); }
  const ip = maturity ? Math.round(invested / maturity * 100) : 100;
  return (
    <div className="panel" onBlur={() => track('fd-rd-calculator')}>
      <Seg value={mode} onChange={pick} options={[['FD', 'Fixed Deposit (lump sum)'], ['RD', 'Recurring Deposit (monthly)']]} />
      <div className="row">
        <Num l={mode === 'FD' ? 'Deposit amount ₹' : 'Monthly deposit ₹'} v={amt} s={setAmt} min="0" />
        <Num l="Interest % p.a." v={rate} s={setRate} step="0.05" min="0" />
        <Num l="Tenure (years)" v={yrs} s={setYrs} step="0.25" min="0" />
        <label>Compounding<select value={freq} onChange={e => setFreq(+e.target.value)}><option value="4">Quarterly (most banks)</option><option value="12">Monthly</option><option value="2">Half-yearly</option><option value="1">Yearly</option></select></label>
      </div>
      <div className="result big">
        <span className="k">Maturity value</span><h3>{inr(maturity)}</h3>
        <div className="bar" aria-hidden="true"><span style={{ width: ip + '%' }} /><span className="i" style={{ width: 100 - ip + '%' }} /></div>
        <div className="legend"><span><i className="d1" /> Invested {inr(invested)}</span><span><i className="d2" /> Interest earned {inr(interest)}</span></div>
      </div>
      {rows.length > 0 && <details><summary>Year-wise growth</summary><div className="scroll"><table className="tbl"><thead><tr><th>Year</th><th>Invested</th><th>Interest</th><th>Balance</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r[0]}><td>{r[0]}</td><td>{inr(r[1])}</td><td>{inr(r[2])}</td><td>{inr(r[3])}</td></tr>)}</tbody></table></div></details>}
      <p className="muted small">Estimate. Banks may round differently, and interest is taxable as per your slab (TDS may apply).</p>
    </div>
  );
}

/* --------------------------------------------------------------- Income tax */
const SLAB_NEW = [[4e5, 0], [8e5, .05], [12e5, .10], [16e5, .15], [20e5, .20], [24e5, .25], [Infinity, .30]];
const slabsOld = age => age === '80' ? [[5e5, 0], [1e6, .2], [Infinity, .3]] : age === '60' ? [[3e5, 0], [5e5, .05], [1e6, .2], [Infinity, .3]] : [[2.5e5, 0], [5e5, .05], [1e6, .2], [Infinity, .3]];
const slabTax = (inc, slabs) => { let t = 0, prev = 0; for (const [lim, r] of slabs) { if (inc > prev) t += (Math.min(inc, lim) - prev) * r; prev = lim; } return t; };
function surcharge(inc, base, taxFn, isNew) {
  const tiers = isNew ? [[2e7, .25], [1e7, .15], [5e6, .10]] : [[5e7, .37], [2e7, .25], [1e7, .15], [5e6, .10]];
  const rateFor = x => { for (const [T, r] of tiers) if (x > T) return r; return 0; };
  const r = rateFor(inc); if (!r) return 0;
  const T = tiers.find(([t]) => inc > t)[0];
  const sur = base * r, atT = taxFn(T), relief = Math.max(0, base + sur - (atT + atT * rateFor(T)) - (inc - T));
  return Math.max(0, sur - relief);
}
export function IncomeTaxCalc() {
  const [gross, setGross] = useState(1500000), [sal, setSal] = useState(true), [age, setAge] = useState('0');
  const [c80, setC80] = useState(150000), [d80, setD80] = useState(25000), [hra, setHra] = useState(0), [hl, setHl] = useState(0), [oth, setOth] = useState(0);
  const calc = useMemo(() => {
    const newTaxFn = x => { let t = slabTax(x, SLAB_NEW); if (x <= 12e5) t = Math.max(0, t - 6e4); else t = Math.min(t, x - 12e5); return t; };
    const so = slabsOld(age);
    const oldTaxFn = x => { let t = slabTax(x, so); if (x <= 5e5) t = Math.max(0, t - 12500); return t; };
    const nt = Math.max(0, gross - (sal ? 75000 : 0));
    const ded = Math.min(c80, 150000) + Math.min(d80, 100000) + hra + Math.min(hl, 200000) + oth;
    const ot = Math.max(0, gross - (sal ? 50000 : 0) - ded);
    const mk = (taxable, fn, isNew) => { const base = fn(taxable), sur = surcharge(taxable, base, fn, isNew), cess = (base + sur) * .04; return { taxable, base, sur, cess, total: base + sur + cess }; };
    return { n: mk(nt, newTaxFn, true), o: mk(ot, oldTaxFn, false), ded };
  }, [gross, sal, age, c80, d80, hra, hl, oth]);
  const { n, o } = calc, diff = Math.abs(n.total - o.total), best = n.total <= o.total ? 'n' : 'o';
  const Card = ({ id, title, r, sub }) => (
    <div className={'regime' + (best === id ? ' best' : '')}>
      {best === id && <em className="ribbon">Better for you</em>}
      <h3>{title}</h3><p className="muted small">{sub}</p>
      <div className="kv"><span>Taxable income</span><b>{inr(r.taxable)}</b></div>
      <div className="kv"><span>Income tax</span><b>{inr(r.base)}</b></div>
      {r.sur > 0 && <div className="kv"><span>Surcharge</span><b>{inr(r.sur)}</b></div>}
      <div className="kv"><span>Health &amp; education cess (4%)</span><b>{inr(r.cess)}</b></div>
      <div className="kv tot"><span>Total tax</span><b>{inr(r.total)}</b></div>
      <p className="muted small">≈ {inr(r.total / 12)} per month · effective rate {gross ? (r.total / gross * 100).toFixed(1) : 0}%</p>
    </div>
  );
  return (
    <div className="panel" onBlur={() => track('income-tax-calculator')}>
      <div className="row">
        <Num l="Annual gross income ₹" v={gross} s={setGross} min="0" />
        <label>Age<select value={age} onChange={e => setAge(e.target.value)}><option value="0">Below 60</option><option value="60">60 to 79 (senior)</option><option value="80">80 and above</option></select></label>
        <label className="chk"><input type="checkbox" checked={sal} onChange={e => setSal(e.target.checked)} /> Salaried (standard deduction)</label>
      </div>
      <details open><summary>Deductions for the old regime</summary>
        <div className="row pad">
          <Num l="80C (max 1.5L) ₹" v={c80} s={setC80} min="0" /><Num l="80D health insurance ₹" v={d80} s={setD80} min="0" />
          <Num l="HRA exemption ₹" v={hra} s={setHra} min="0" /><Num l="Home loan interest (max 2L) ₹" v={hl} s={setHl} min="0" /><Num l="Other (NPS 80CCD(1B), 80G…) ₹" v={oth} s={setOth} min="0" />
        </div></details>
      <div className={'verdict'}><b>{best === 'n' ? 'New regime' : 'Old regime'}</b> saves you <b>{inr(diff)}</b> a year{diff < 1 ? ' (same in both)' : ''}.</div>
      <div className="cmp"><Card id="n" title="New regime" r={n} sub="Standard deduction ₹75,000, rebate up to ₹12 lakh" /><Card id="o" title="Old regime" r={o} sub={`Standard deduction ₹50,000 + deductions of ${inr(calc.ded)}`} /></div>
      <p className="muted small">Based on FY 2026-27 (AY 2027-28) slabs for resident individuals. This is an estimate and not tax advice. Check with your CA before filing.</p>
    </div>
  );
}

/* ------------------------------------------------------------- Image crop */
/* -------------------------------------------------------------- CSV ⇄ JSON */
function parseCsv(text, d) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x !== ''));
}
const cast = v => v === 'true' ? true : v === 'false' ? false : v === '' ? '' : (!isNaN(v) && /^-?\d+(\.\d+)?$/.test(v.trim()) && !/^0\d/.test(v.trim())) ? Number(v) : v;
const esc = (v, d) => { if (v == null) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return new RegExp(`[${d === '\t' ? '\\t' : d}"\\n\\r]`).test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function CsvJson() {
  const [mode, setMode] = useState('c2j'), [txt, setTxt] = useState(''), [d, setD] = useState(','), [head, setHead] = useState(true), [num, setNum] = useState(true);
  const res = useMemo(() => {
    if (!txt.trim()) return { out: '' };
    try {
      if (mode === 'c2j') {
        const rows = parseCsv(txt, d), conv = x => num ? cast(x) : x;
        if (!head) return { out: JSON.stringify(rows.map(r => r.map(conv)), null, 2), n: rows.length };
        const [h, ...rest] = rows; return { out: JSON.stringify(rest.map(r => Object.fromEntries(h.map((k, i) => [k, conv(r[i] ?? '')]))), null, 2), n: rest.length };
      }
      let data = JSON.parse(txt); if (!Array.isArray(data)) data = [data];
      if (data.every(r => Array.isArray(r))) return { out: data.map(r => r.map(v => esc(v, d)).join(d)).join('\n'), n: data.length };
      const keys = [...new Set(data.flatMap(r => Object.keys(r || {})))];
      return { out: [keys.map(k => esc(k, d)).join(d), ...data.map(r => keys.map(k => esc(r?.[k], d)).join(d))].join('\n'), n: data.length };
    } catch (e) { return { err: e.message }; }
  }, [mode, txt, d, head, num]);
  const swap = () => { if (res.out) setTxt(res.out); setMode(mode === 'c2j' ? 'j2c' : 'c2j'); };
  return (
    <div className="panel" onBlur={() => track('csv-json')}>
      <Seg value={mode} onChange={setMode} options={[['c2j', 'CSV → JSON'], ['j2c', 'JSON → CSV']]} />
      <div className="row">
        <label>Delimiter<select value={d} onChange={e => setD(e.target.value)}><option value=",">Comma ( , )</option><option value=";">Semicolon ( ; )</option><option value={'\t'}>Tab</option><option value="|">Pipe ( | )</option></select></label>
        {mode === 'c2j' && <><label className="chk"><input type="checkbox" checked={head} onChange={e => setHead(e.target.checked)} /> First row is header</label><label className="chk"><input type="checkbox" checked={num} onChange={e => setNum(e.target.checked)} /> Convert numbers &amp; booleans</label></>}
      </div>
      <div className="two">
        <label>Input<textarea rows="12" value={txt} onChange={e => setTxt(e.target.value)} placeholder={mode === 'c2j' ? 'name,age\nAsha,29' : '[{"name":"Asha","age":29}]'} spellCheck="false" /></label>
        <label>Output{res.n != null && <span className="muted"> · {res.n} rows</span>}<textarea rows="12" readOnly value={res.out || ''} placeholder="Result appears here" spellCheck="false" /></label>
      </div>
      {res.err && <p className="err">Could not convert: {res.err}</p>}
      <div className="row"><button type="button" disabled={!res.out} onClick={() => copy(res.out)}>Copy result</button>
        <button type="button" className="ghost" disabled={!res.out} onClick={() => download(new Blob([res.out], { type: 'text/plain' }), mode === 'c2j' ? 'data.json' : 'data.csv')}>Download</button>
        <button type="button" className="ghost" disabled={!res.out} onClick={swap}>⇄ Use result as input</button></div>
    </div>
  );
}

/* ------------------------------------------------------------ Date calculator */
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => new Date().toLocaleDateString('en-CA');
const fmtD = d => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export function DateCalc() {
  const [tab, setTab] = useState('diff'), [a, setA] = useState(todayStr()), [b, setB] = useState(todayStr()), [inc, setInc] = useState(false);
  const [base, setBase] = useState(todayStr()), [n, setN] = useState(30), [unit, setUnit] = useState('days'), [op, setOp] = useState(1);
  let diff = null;
  if (a && b) {
    let x = toDate(a), y = toDate(b); if (x > y) [x, y] = [y, x];
    let yy = y.getFullYear() - x.getFullYear(), mm = y.getMonth() - x.getMonth(), dd = y.getDate() - x.getDate();
    if (dd < 0) { mm--; dd += new Date(y.getFullYear(), y.getMonth(), 0).getDate(); } if (mm < 0) { yy--; mm += 12; }
    const days = Math.round((y - x) / 864e5) + (inc ? 1 : 0); let wd = 0; const t = new Date(x);
    for (let i = 0; i < days && i < 200000; i++) { const w = t.getDay(); if (w && w !== 6) wd++; t.setDate(t.getDate() + 1); }
    diff = { yy, mm, dd, days, weeks: Math.floor(days / 7), rem: days % 7, wd };
  }
  let res = null;
  if (base && Number.isFinite(n)) {
    const d = toDate(base), k = op * n;
    if (unit === 'days') d.setDate(d.getDate() + k); else if (unit === 'weeks') d.setDate(d.getDate() + 7 * k);
    else { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + (unit === 'months' ? k : 12 * k)); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    res = d;
  }
  return (
    <div className="panel">
      <Seg value={tab} onChange={setTab} options={[['diff', 'Days between dates'], ['add', 'Add / subtract']]} />
      {tab === 'diff' ? <>
        <div className="row"><label>From<input type="date" value={a} onChange={e => setA(e.target.value)} /></label><label>To<input type="date" value={b} onChange={e => setB(e.target.value)} /></label>
          <label className="chk"><input type="checkbox" checked={inc} onChange={e => setInc(e.target.checked)} /> Include end date</label></div>
        {diff && <div className="result big"><span className="k">Difference</span><h3>{diff.yy} yr, {diff.mm} mo, {diff.dd} days</h3>
          <div className="stats"><span><b>{diff.days.toLocaleString('en-IN')}</b> total days</span><span><b>{diff.weeks}</b> weeks {diff.rem} days</span><span><b>{diff.wd.toLocaleString('en-IN')}</b> working days (Mon–Fri)</span></div></div>}
      </> : <>
        <div className="row"><label>Start date<input type="date" value={base} onChange={e => setBase(e.target.value)} /></label>
          <label>Action<select value={op} onChange={e => setOp(+e.target.value)}><option value="1">Add</option><option value="-1">Subtract</option></select></label>
          <Num l="Amount" v={n} s={setN} min="0" /><label>Unit<select value={unit} onChange={e => setUnit(e.target.value)}><option>days</option><option>weeks</option><option>months</option><option>years</option></select></label></div>
        {res && <div className="result big"><span className="k">Resulting date</span><h3>{fmtD(res)}</h3>
          <button type="button" className="mini" onClick={() => copy(res.toLocaleDateString('en-GB'))}>Copy dd/mm/yyyy</button></div>}
      </>}
    </div>
  );
}
