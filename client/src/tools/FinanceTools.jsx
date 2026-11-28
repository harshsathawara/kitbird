import { useCallback, useEffect, useMemo, useState } from 'react';
import { Num, inr } from '../ui.jsx';
import { download, track } from '../util.js';
import * as F from '../financeLogic.js';

/* ----------------------------------------------------------------------------- shared pieces */
const Seg = ({ value, onChange, options }) => (
  <div className="seg" role="group">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
);
const Chk = ({ l, v, s }) => <label className="chk"><input type="checkbox" checked={v} onChange={e => s(e.target.checked)} /> {l}</label>;
const Kv = ({ l, v, tot }) => <div className={'kv' + (tot ? ' tot' : '')}><span>{l}</span><b>{v}</b></div>;
const Note = ({ children }) => <p className="muted small">{children}</p>;
const Sel = ({ l, v, s, opts }) => <label>{l}<select value={v} onChange={e => s(e.target.value)}>{opts.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>;
const iso = d => d.toISOString().slice(0, 10);
const today = () => iso(new Date());
const yearsAgo = n => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return iso(d); };
const ym = months => { const y = Math.floor(months / 12), m = months % 12; return [y && `${y} year${y > 1 ? 's' : ''}`, m && `${m} month${m > 1 ? 's' : ''}`].filter(Boolean).join(' ') || '0 months'; };
const pct = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) + '%' : '–');
const NOT_ADVICE = 'Estimates for planning only, not investment or tax advice. Returns are not guaranteed.';

/* Headline number, invested-vs-gain bar and legend (same look as the FD calculator). */
function Headline({ label, value, invested, gain, gl = 'Gain', il = 'Invested', extra }) {
  const total = invested + gain, ip = total > 0 ? Math.max(0, Math.min(100, Math.round(invested / total * 100))) : 100;
  return (<div className="result big">
    <span className="k">{label}</span><h3>{inr(value)}</h3>
    <div className="bar" aria-hidden="true"><span style={{ width: ip + '%' }} /><span className="i" style={{ width: 100 - ip + '%' }} /></div>
    <div className="legend"><span><i className="d1" /> {il} {inr(invested)}</span><span><i className="d2" /> {gl} {inr(gain)}</span></div>
    {extra}
  </div>);
}

/* Small line chart: balance (solid) against money put in (dashed). */
function Chart({ rows, v = 'value', i = 'invested', label = 'Growth over the years' }) {
  if (!rows || rows.length < 2) return null;
  const W = 600, H = 190, P = 8, max = Math.max(...rows.map(r => Math.max(r[v], r[i] || 0)), 1);
  const x = k => P + k / (rows.length - 1) * (W - 2 * P), y = val => H - P - Math.max(0, val) / max * (H - 2 * P);
  const line = key => rows.map((r, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(r[key]).toFixed(1)}`).join(' ');
  return (<figure style={{ margin: 0 }}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ends at ${F.short(rows[rows.length - 1][v])}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <path d={`${line(v)} L${x(rows.length - 1)},${H - P} L${x(0)},${H - P} Z`} fill="var(--c)" opacity=".12" />
      {i && <path d={line(i)} fill="none" stroke="var(--sun)" strokeWidth="2.5" strokeDasharray="6 5" />}
      <path d={line(v)} fill="none" stroke="var(--c)" strokeWidth="3" strokeLinejoin="round" />
    </svg>
    <figcaption className="muted small" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Year 1</span><span>Year {rows[rows.length - 1].year}</span></figcaption>
  </figure>);
}

/* Year-by-year table with CSV download. cols: [[key, heading, 'money' | 'text']] */
function YearTable({ rows, cols, name, title = 'Year-wise table', first = 'Year', key0 = 'year' }) {
  if (!rows?.length) return null;
  const fmt = (r, [k, , t]) => (t === 'text' ? r[k] : inr(r[k]));
  const csv = () => { const lines = [[first, ...cols.map(c => c[1])].join(','), ...rows.map(r => [r[key0], ...cols.map(c => (c[2] === 'text' ? r[c[0]] : Math.round(r[c[0]])))].join(','))]; download(new Blob([lines.join('\n')], { type: 'text/csv' }), name + '.csv'); };
  return (<details><summary>{title}</summary>
    <div className="scroll"><table className="tbl"><thead><tr><th>{first}</th>{cols.map(c => <th key={c[0]}>{c[1]}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r[key0]}><td>{r[key0]}</td>{cols.map(c => <td key={c[0]}>{fmt(r, c)}</td>)}</tr>)}</tbody></table></div>
    <div className="row pad"><button type="button" className="mini" onClick={csv}>⬇ Download CSV</button></div></details>);
}

/* ----------------------------------------------------------------------------- live rates (currency and metals) */
function useRates() {
  const [s, set] = useState({ status: 'loading' });
  const load = useCallback(async () => {
    set({ status: 'loading' });
    const j = async u => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
    try {   // 1. our own API (cached, one place to switch providers)
      const d = await j('/api/rates'); if (!d.usd?.INR) throw new Error('bad');
      return set({ status: 'ok', ...d });
    } catch { /* fall through to the public APIs */ }
    try {   // 2. straight from the public APIs when the Kitbird API is not running
      const fx = await j('https://open.er-api.com/v6/latest/USD'); if (!fx.rates?.INR) throw new Error('bad');
      const metals = {};
      await Promise.all(['XAU', 'XAG'].map(async m => { try { const d = await j('https://api.gold-api.com/price/' + m); if (d.price > 0) metals[m] = d.price; } catch { /* metal unavailable */ } }));
      set({ status: 'ok', updated: new Date().toISOString(), source: 'open.er-api.com', usd: fx.rates, metals: Object.keys(metals).length ? metals : null });
    } catch { set({ status: 'error' }); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return [s, load];
}
const RateStatus = ({ s, reload }) => s.status === 'loading' ? <p className="muted small"><span className="spin" /> Getting live rates…</p>
  : s.status === 'error' ? <div className="verdict">Live rates could not be loaded (you may be offline). <button type="button" className="mini" onClick={reload}>Try again</button></div>
  : <p className="muted small">Live rates, updated {new Date(s.updated).toLocaleString()}{s.stale ? ' (last saved copy)' : ''}. Source: {s.source}. <button type="button" className="mini" onClick={reload}>Refresh</button></p>;

/* ============================================================================= 1. Salary / CTC to in-hand */
export function CtcCalc() {
  const [ctc, setCtc] = useState(1200000), [basicPct, setBasicPct] = useState(40), [hraPct, setHraPct] = useState(50), [pfCap, setPfCap] = useState(false), [grat, setGrat] = useState(true);
  const [bonus, setBonus] = useState(0), [pt, setPt] = useState(2400), [regime, setRegime] = useState('new'), [rent, setRent] = useState(15000), [metro, setMetro] = useState(true), [c80, setC80] = useState(0), [d80, setD80] = useState(0), [oth, setOth] = useState(0);
  const base = { ctc, basicPct, hraPct, pfCapped: pfCap, gratuity: grat, bonus, pt, rent, metro, c80, d80, otherDed: oth };
  const n = useMemo(() => F.ctcToInHand({ ...base, regime: 'new' }), [ctc, basicPct, hraPct, pfCap, grat, bonus, pt]);   // eslint-disable-line react-hooks/exhaustive-deps
  const o = useMemo(() => F.ctcToInHand({ ...base, regime: 'old' }), [ctc, basicPct, hraPct, pfCap, grat, bonus, pt, rent, metro, c80, d80, oth]);   // eslint-disable-line react-hooks/exhaustive-deps
  const r = regime === 'new' ? n : o, better = n.net >= o.net ? 'new' : 'old', diff = Math.abs(n.net - o.net);
  const Row = ({ l, v, minus, b }) => <tr className={b ? 'tot' : ''}><td style={{ textAlign: 'left' }}>{l}</td><td>{minus ? '− ' : ''}{inr(v / 12)}</td><td>{minus ? '− ' : ''}{inr(v)}</td></tr>;
  return (<div className="panel" onBlur={() => track('ctc-to-inhand-salary')}>
    <div className="row"><Num l="Annual CTC ₹" v={ctc} s={setCtc} min="0" /><Num l="Basic (% of CTC)" v={basicPct} s={setBasicPct} min="0" max="100" /><Num l="HRA (% of basic)" v={hraPct} s={setHraPct} min="0" max="100" /><Num l="Variable / bonus in CTC ₹ a year" v={bonus} s={setBonus} min="0" /><Num l="Professional tax ₹ a year" v={pt} s={setPt} min="0" /></div>
    <div className="row"><Chk l="PF on ₹15,000 wage ceiling only" v={pfCap} s={setPfCap} /><Chk l="Gratuity is part of my CTC" v={grat} s={setGrat} /></div>
    <details><summary>Old regime details (rent, 80C, 80D)</summary><div className="row pad"><Num l="Rent paid ₹ a month" v={rent} s={setRent} min="0" /><Num l="Other 80C ₹ (PPF, ELSS… PF is added)" v={c80} s={setC80} min="0" /><Num l="80D health insurance ₹" v={d80} s={setD80} min="0" /><Num l="Other deductions ₹ (NPS, home loan…)" v={oth} s={setOth} min="0" /><Chk l="I live in Delhi, Mumbai, Kolkata or Chennai" v={metro} s={setMetro} /></div></details>
    <Seg value={regime} onChange={setRegime} options={[['new', 'New tax regime'], ['old', 'Old tax regime']]} />
    {r.negative && <div className="verdict err">Basic + HRA + PF + gratuity add up to more than your CTC. Lower the basic % or HRA %.</div>}
    <div className="result big"><span className="k">Monthly in-hand salary</span><h3>{inr(r.monthly)}</h3>
      <p className="muted" style={{ margin: 0 }}>{inr(r.net)} a year after PF, professional tax and income tax ({regime === 'new' ? 'new' : 'old'} regime).</p></div>
    <div className="verdict"><b>{better === 'new' ? 'New regime' : 'Old regime'}</b> leaves you <b>{inr(diff)}</b> a year more in hand{diff < 1 ? ' (no difference)' : ''}.</div>
    <div className="scroll"><table className="tbl"><thead><tr><th>Component</th><th>Per month</th><th>Per year</th></tr></thead><tbody>
      <Row l="Basic" v={r.basic} /><Row l="HRA" v={r.hra} /><Row l="Special allowance (balancing figure)" v={Math.max(0, r.special)} />{r.bonus > 0 && <Row l="Variable / bonus" v={r.bonus} />}
      <Row b l="Gross salary" v={r.gross} /><Row minus l="Employee PF (12%)" v={r.eePf} /><Row minus l="Professional tax" v={r.pt} /><Row minus l="Income tax incl. cess (TDS)" v={r.tax.total} />
      <Row b l="In-hand" v={r.net} />
      <tr><td colSpan="3" className="muted small" style={{ textAlign: 'left' }}>Paid by employer on top of gross, inside your CTC: PF {inr(r.erPf)} a year{grat ? ` and gratuity ${inr(r.grat)} a year` : ''}.</td></tr></tbody></table></div>
    <Note>Taxable income {inr(r.taxable)}{regime === 'new' ? ' after the ₹75,000 standard deduction' : ` after the ₹50,000 standard deduction${r.hraEx ? `, HRA exemption ${inr(r.hraEx)}` : ''} and your deductions`}. Slabs are for FY 2026-27. Your payslip can differ: employers set their own salary structure, insurance and other deductions. Not tax advice.</Note>
  </div>);
}

/* ============================================================================= 2. PPF */
export function PpfCalc() {
  const [amt, setAmt] = useState(150000), [mode, setMode] = useState('yearly'), [rate, setRate] = useState(F.RATES.ppf), [yrs, setYrs] = useState(15), [late, setLate] = useState(false);
  const r = useMemo(() => F.ppf({ amount: amt, mode, rate, years: yrs, late }), [amt, mode, rate, yrs, late]);
  const pick = m => { setMode(m); setAmt(m === 'yearly' ? 150000 : 12500); };
  return (<div className="panel" onBlur={() => track('ppf-calculator')}>
    <Seg value={mode} onChange={pick} options={[['yearly', 'One deposit a year (in April)'], ['monthly', 'Deposit every month']]} />
    <div className="row"><Num l={mode === 'yearly' ? 'Deposit per year ₹' : 'Deposit per month ₹'} v={amt} s={setAmt} min="0" /><Num l="Interest % p.a." v={rate} s={setRate} step="0.1" min="0" /><Num l="Years (15, 20, 25…)" v={yrs} s={setYrs} min="15" max="50" /></div>
    {mode === 'yearly' && <Chk l="I deposit after the 5th of the month (interest starts a month later)" v={late} s={setLate} />}
    {r.capped && <div className="verdict">The most you can put in a PPF account is {inr(F.RATES.ppfCap)} a year. The calculation uses {inr(r.yearly)}.</div>}
    <Headline label={`PPF balance after ${yrs} years`} value={r.value} invested={r.invested} gain={r.interest} gl="Interest" />
    <Chart rows={r.rows} v="balance" />
    <YearTable rows={r.rows} name="ppf-year-wise" cols={[['deposit', 'Deposit'], ['interest', 'Interest'], ['balance', 'Balance']]} />
    <Note>The PPF rate is set by the government every quarter. {F.RATES.ppf}% is the current rate, so change it if the rate changes. Interest is worked out monthly on the lowest balance between the 5th and month-end, and added on 31 March. Maturity is tax-free. After 15 years you can extend in blocks of 5 years. Assumes the account runs in whole financial years from April.</Note>
  </div>);
}

/* ============================================================================= 3. SSY */
export function SsyCalc() {
  const [amt, setAmt] = useState(150000), [mode, setMode] = useState('yearly'), [rate, setRate] = useState(F.RATES.ssy), [age, setAge] = useState(1);
  const r = useMemo(() => F.ssy({ amount: amt, mode, rate, girlAge: age }), [amt, mode, rate, age]);
  const pick = m => { setMode(m); setAmt(m === 'yearly' ? 150000 : 12500); };
  return (<div className="panel" onBlur={() => track('ssy-calculator')}>
    <Seg value={mode} onChange={pick} options={[['yearly', 'One deposit a year (in April)'], ['monthly', 'Deposit every month']]} />
    <div className="row"><Num l={mode === 'yearly' ? 'Deposit per year ₹' : 'Deposit per month ₹'} v={amt} s={setAmt} min="0" /><Num l="Interest % p.a." v={rate} s={setRate} step="0.1" min="0" /><Num l="Girl's age when account opens" v={age} s={setAge} min="0" max="10" /></div>
    {r.capped && <div className="verdict">The most you can deposit is {inr(F.RATES.ppfCap)} a year. The calculation uses {inr(r.yearly)}.</div>}
    {r.tooLow && <div className="verdict">The minimum deposit is ₹250 a year.</div>}
    <Headline label={`Maturity value at age ${r.maturityAge} (after 21 years)`} value={r.value} invested={r.invested} gain={r.interest} gl="Interest" />
    <Chart rows={r.rows} v="balance" />
    <YearTable rows={r.rows} name="ssy-year-wise" cols={[['deposit', 'Deposit'], ['interest', 'Interest'], ['balance', 'Balance']]} />
    <Note>You deposit for 15 years (until she is {r.depositEndAge}); interest keeps adding until the account matures 21 years after opening. Up to 50% can be withdrawn after she turns 18, for education or marriage. The rate is reviewed every quarter ({F.RATES.ssy}% now). Interest and maturity are tax-free, and deposits qualify under 80C in the old regime. Assumes the account opens in April.</Note>
  </div>);
}

/* ============================================================================= 4. NPS */
export function NpsCalc() {
  const [m, setM] = useState(10000), [age, setAge] = useState(30), [ra, setRa] = useState(60), [ret, setRet] = useState(10), [step, setStep] = useState(0), [ex, setEx] = useState(0), [ap, setAp] = useState(40), [ar, setAr] = useState(6);
  const r = useMemo(() => F.nps({ monthly: m, age, retireAge: ra, ret, stepUp: step, existing: ex, annuityPct: ap, annuityRate: ar }), [m, age, ra, ret, step, ex, ap, ar]);
  return (<div className="panel" onBlur={() => track('nps-calculator')}>
    <div className="row"><Num l="Monthly contribution ₹" v={m} s={setM} min="0" /><Num l="Your age" v={age} s={setAge} min="18" max="70" /><Num l="Retirement age" v={ra} s={setRa} min="40" max="75" /><Num l="Expected return % p.a." v={ret} s={setRet} step="0.5" min="0" /></div>
    <div className="row"><Num l="Yearly increase in contribution %" v={step} s={setStep} min="0" /><Num l="Current NPS balance ₹" v={ex} s={setEx} min="0" /><Num l="Used to buy annuity %" v={ap} s={setAp} min="0" max="100" /><Num l="Annuity rate % p.a." v={ar} s={setAr} step="0.25" min="0" /></div>
    <Headline label={`NPS corpus at ${ra}`} value={r.corpus} invested={r.invested} gain={Math.max(0, r.gain)} gl="Growth" />
    <div className="cmp">
      <div className="regime"><h3>Lump sum</h3><p className="muted small">Paid to you at retirement ({100 - ap}% of the corpus)</p><div className="kv tot"><span /><b>{inr(r.lump)}</b></div></div>
      <div className="regime best"><h3>Monthly pension</h3><p className="muted small">From an annuity bought with {ap}% ({inr(r.annuity)}) at {ar}%</p><div className="kv tot"><span /><b>{inr(r.pension)}</b></div></div>
    </div>
    <Chart rows={r.rows} />
    <YearTable rows={r.rows} name="nps-year-wise" cols={[['monthly', 'Monthly contribution'], ['invested', 'Invested'], ['value', 'Value']]} />
    <Note>For non-government subscribers PFRDA's rules from December 2025 let you take up to 80% as a lump sum, with at least 20% in an annuity; government employees have different limits, so set the annuity % to match your scheme. Pension is taxable at your slab. Extra deduction of up to ₹50,000 under 80CCD(1B) is available in the old regime. {NOT_ADVICE}</Note>
  </div>);
}

/* ============================================================================= 5. Mutual fund CAGR and XIRR */
const EXAMPLE_SIP = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - 12 + i); d.setDate(5); return `${iso(d)} 5000`; }).join('\n');
export function MfCagrCalc() {
  const [mode, setMode] = useState('cagr');
  const [inv, setInv] = useState(100000), [cur, setCur] = useState(185000), [from, setFrom] = useState(yearsAgo(5)), [to, setTo] = useState(today());
  const [txt, setTxt] = useState(EXAMPLE_SIP), [val, setVal] = useState(66000), [vd, setVd] = useState(today());
  const yrs = F.yearsBetween(from, to), c = F.cagr({ start: inv, end: cur, years: yrs });
  const { flows, bad } = useMemo(() => F.parseFlows(txt), [txt]);
  const all = useMemo(() => [...flows.map(f => ({ ...f, amount: -Math.abs(f.amount) })), { date: vd, amount: val }], [flows, val, vd]);
  const x = useMemo(() => F.xirr(all), [all]), put = flows.reduce((s, f) => s + Math.abs(f.amount), 0);
  return (<div className="panel" onBlur={() => track('mutual-fund-cagr')}>
    <Seg value={mode} onChange={setMode} options={[['cagr', 'CAGR (one investment)'], ['xirr', 'XIRR (SIP or many investments)']]} />
    {mode === 'cagr' ? (<>
      <div className="row"><Num l="Amount invested ₹" v={inv} s={setInv} min="0" /><Num l="Value today ₹" v={cur} s={setCur} min="0" /><label>Invested on<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></label><label>Valued on<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></label></div>
      {c.cagr === null ? <div className="verdict">Enter an amount, a value and two different dates (the end date must be after the start date).</div> :
        <div className="result big"><span className="k">CAGR (yearly growth rate)</span><h3>{pct(c.cagr)}</h3>
          <Kv l="Absolute return" v={pct(c.absolute)} /><Kv l="Profit or loss" v={inr(cur - inv)} /><Kv l="Period" v={`${yrs.toFixed(2)} years`} /></div>}
      <Note>CAGR is the steady yearly rate that would turn your amount into today's value. For a SIP, or when you added money at different times, use XIRR instead.</Note>
    </>) : (<>
      <label>Investments, one per line: date and amount<textarea rows="8" value={txt} onChange={e => setTxt(e.target.value)} placeholder={'2024-01-05 5000\n05/02/2024 5000'} spellCheck="false" style={{ fontFamily: 'monospace' }} /></label>
      <div className="row"><Num l="Current value of all units ₹" v={val} s={setVal} min="0" /><label>Valued on<input type="date" value={vd} onChange={e => setVd(e.target.value)} /></label><button type="button" className="ghost" onClick={() => setTxt(EXAMPLE_SIP)}>Fill an example</button></div>
      {bad.length > 0 && <div className="verdict err">Could not read line {bad.slice(0, 5).join(', ')}{bad.length > 5 ? '…' : ''}. Use a date and an amount, like 2024-01-05 5000 or 05/01/2024 5000.</div>}
      {x === null ? <div className="verdict">Add at least one investment and a current value. XIRR needs money going in and a value coming out.</div> :
        <div className="result big"><span className="k">XIRR (yearly return)</span><h3>{pct(x)}</h3>
          <Kv l="Total invested" v={inr(put)} /><Kv l="Current value" v={inr(val)} /><Kv l="Profit or loss" v={inr(val - put)} /><Kv l="Investments counted" v={flows.length} /></div>}
      <Note>XIRR accounts for the date of every investment, so it is the right figure for SIPs. Dates can be written 2024-01-05 or 05/01/2024 (day first). Past returns do not predict future returns.</Note>
    </>)}
  </div>);
}

/* ============================================================================= 6. Step-up SIP */
export function StepUpSip() {
  const [m, setM] = useState(10000), [step, setStep] = useState(10), [rate, setRate] = useState(12), [yrs, setYrs] = useState(15), [inf, setInf] = useState(6);
  const r = useMemo(() => F.sipPlan({ monthly: m, rate, years: yrs, stepUp: step, inflation: inf }), [m, step, rate, yrs, inf]);
  const flat = useMemo(() => F.sipPlan({ monthly: m, rate, years: yrs }), [m, rate, yrs]);
  return (<div className="panel" onBlur={() => track('step-up-sip-calculator')}>
    <div className="row"><Num l="Starting monthly SIP ₹" v={m} s={setM} min="0" /><Num l="Increase every year %" v={step} s={setStep} min="0" /><Num l="Expected return % p.a." v={rate} s={setRate} step="0.5" min="0" /><Num l="Years" v={yrs} s={setYrs} min="1" max="50" /><Num l="Inflation % (for today's value)" v={inf} s={setInf} step="0.5" min="0" /></div>
    <Headline label="Value of your step-up SIP" value={r.value} invested={r.invested} gain={r.gain} />
    <div className="verdict">Without the yearly increase you would reach <b>{inr(flat.value)}</b>. Stepping up adds <b>{inr(r.value - flat.value)}</b> more. In today's money your corpus is worth about <b>{inr(r.real)}</b>.</div>
    <Chart rows={r.rows} />
    <YearTable rows={r.rows} name="step-up-sip" cols={[['monthly', 'Monthly SIP (that year)'], ['invested', 'Invested'], ['value', 'Value']]} />
    <Note>Each SIP instalment is invested at the start of the month and compounded monthly, and the amount goes up once a year. {NOT_ADVICE}</Note>
  </div>);
}

/* ============================================================================= 7. SWP */
export function SwpCalc() {
  const [corpus, setCorpus] = useState(5000000), [w, setW] = useState(30000), [rate, setRate] = useState(9), [yrs, setYrs] = useState(20), [step, setStep] = useState(0);
  const r = useMemo(() => F.swp({ corpus, withdrawal: w, rate, years: yrs, stepUp: step }), [corpus, w, rate, yrs, step]);
  const sustainable = corpus * rate / 100 / 12;
  return (<div className="panel" onBlur={() => track('swp-calculator')}>
    <div className="row"><Num l="Investment (corpus) ₹" v={corpus} s={setCorpus} min="0" /><Num l="Withdrawal per month ₹" v={w} s={setW} min="0" /><Num l="Expected return % p.a." v={rate} s={setRate} step="0.5" min="0" /><Num l="Years" v={yrs} s={setYrs} min="1" max="60" /><Num l="Yearly increase in withdrawal %" v={step} s={setStep} min="0" /></div>
    {r.lasts ? <Headline label={`Balance left after ${yrs} years`} value={r.final} invested={r.taken} gain={r.final} il="Withdrawn" gl="Still invested" /> :
      <div className="result big"><span className="k">Your money runs out in</span><h3>{ym(r.depletedMonth - 1)}</h3><p className="muted" style={{ margin: 0 }}>You would withdraw {inr(r.taken)} in total before the balance reaches zero.</p></div>}
    <div className="verdict">Withdrawing about <b>{inr(sustainable)}</b> a month (the monthly growth) keeps the corpus intact without a yearly increase. You are taking {inr(w)}.</div>
    <YearTable rows={r.rows} name="swp-year-wise" cols={[['monthly', 'Monthly withdrawal'], ['withdrawn', 'Withdrawn'], ['growth', 'Growth'], ['balance', 'Balance']]} />
    <Note>Withdrawals are taken at the start of each month and the rest keeps earning. Tax on the gains in each withdrawal (capital gains) is not deducted here. {NOT_ADVICE}</Note>
  </div>);
}

/* ============================================================================= 8. Lumpsum */
export function LumpsumCalc() {
  const [a, setA] = useState(500000), [rate, setRate] = useState(12), [yrs, setYrs] = useState(10), [inf, setInf] = useState(6);
  const r = useMemo(() => F.lumpsum({ amount: a, rate, years: yrs, inflation: inf }), [a, rate, yrs, inf]);
  const dbl = rate > 0 ? Math.log(2) / Math.log(1 + rate / 100) : null;
  return (<div className="panel" onBlur={() => track('lumpsum-calculator')}>
    <div className="row"><Num l="One-time investment ₹" v={a} s={setA} min="0" /><Num l="Expected return % p.a." v={rate} s={setRate} step="0.5" min="0" /><Num l="Years" v={yrs} s={setYrs} min="0" max="60" step="0.5" /><Num l="Inflation % (for today's value)" v={inf} s={setInf} step="0.5" min="0" /></div>
    <Headline label="Value at the end" value={r.value} invested={r.invested} gain={r.gain} />
    <div className="verdict">Worth about <b>{inr(r.real)}</b> in today's money. {dbl ? <>At {rate}% your money doubles roughly every <b>{dbl.toFixed(1)} years</b>.</> : null}</div>
    <Chart rows={r.rows} />
    <YearTable rows={r.rows} name="lumpsum-year-wise" cols={[['invested', 'Invested'], ['gain', 'Gain'], ['value', 'Value']]} />
    <Note>Compounded yearly. {NOT_ADVICE}</Note>
  </div>);
}

/* ============================================================================= 9. Capital gains tax */
const ASSETS = [['equity', 'Shares & equity funds'], ['debt', 'Debt mutual funds'], ['property', 'Property'], ['other', 'Gold & others']];
export function CapitalGainsCalc() {
  const [asset, setAsset] = useState('equity'), [buy, setBuy] = useState(500000), [sell, setSell] = useState(900000), [exp, setExp] = useState(0), [bought, setBought] = useState(yearsAgo(2)), [sold, setSold] = useState(today());
  const [slab, setSlab] = useState(30), [other, setOther] = useState(0), [cb, setCb] = useState(null), [cs, setCs] = useState(null);
  const ab = F.ciiFor(bought), as = F.ciiFor(sold), ciiB = cb ?? ab.value, ciiS = cs ?? as.value;
  const r = useMemo(() => F.capitalGains({ asset, buy, sell, expenses: exp, bought, sold, slab, otherLtcg: other, ciiBuy: ciiB, ciiSell: ciiS }), [asset, buy, sell, exp, bought, sold, slab, other, ciiB, ciiS]);
  const pick = a => { setAsset(a); if (a === 'property') { setBuy(5000000); setSell(9000000); setBought(yearsAgo(5)); } else if (asset === 'property') { setBuy(500000); setSell(900000); setBought(yearsAgo(2)); } };
  return (<div className="panel" onBlur={() => track('capital-gains-tax-calculator')}>
    <Seg value={asset} onChange={pick} options={ASSETS} />
    <div className="row"><Num l="Purchase price ₹" v={buy} s={setBuy} min="0" /><Num l="Sale price ₹" v={sell} s={setSell} min="0" /><Num l="Brokerage, stamp duty, improvement… ₹" v={exp} s={setExp} min="0" />
      <label>Bought on<input type="date" value={bought} max={sold} onChange={e => { setBought(e.target.value); setCb(null); }} /></label><label>Sold on<input type="date" value={sold} min={bought} onChange={e => { setSold(e.target.value); setCs(null); }} /></label></div>
    <div className="row">
      <Sel l="Your income-tax slab (for slab-rate gains)" v={String(slab)} s={v => setSlab(+v)} opts={[[0, 'Nil (income below the limit)'], [5, '5%'], [10, '10%'], [15, '15%'], [20, '20%'], [25, '25%'], [30, '30%']]} />
      {asset === 'equity' && <Num l="Other equity LTCG this year ₹" v={other} s={setOther} min="0" />}
      {asset === 'property' && <><Num l={`Cost inflation index, purchase year${ab.before ? ' (before 2001: not covered)' : ''}`} v={ciiB} s={setCb} min="1" /><Num l={`Cost inflation index, sale year${as.assumed ? ' (latest known)' : ''}`} v={ciiS} s={setCs} min="1" /></>}
    </div>
    {r.error ? <div className="verdict err">{r.error}</div> : (<>
      <div className="result big"><span className="k">Tax on this sale (incl. 4% cess)</span><h3>{inr(r.total)}</h3>
        <p className="muted" style={{ margin: 0 }}>{r.gain > 0 ? <>{r.long ? 'Long-term' : 'Short-term'} gain · {r.rateLabel}</> : r.rateLabel}</p></div>
      <div className="regime"><Kv l="Sale price" v={inr(sell)} /><Kv l="Purchase price + expenses" v={inr(buy + exp)} />
        {r.indexed && r.chose === 'indexed' && <Kv l="Indexed purchase cost" v={inr(r.indexed.cost)} />}
        <Kv l={r.gain > 0 ? 'Capital gain' : 'Capital loss'} v={inr(Math.abs(r.gain))} />
        {r.exempt > 0 && <Kv l="Exempt (₹1.25 lakh limit)" v={inr(r.exempt)} />}
        {r.gain > 0 && <Kv l="Taxable gain" v={inr(r.taxable)} />}{r.gain > 0 && <Kv l="Tax before cess" v={inr(r.tax)} />}{r.gain > 0 && <Kv l="Cess (4%)" v={inr(r.cess)} />}
        {r.gain > 0 && <Kv tot l="Total tax" v={inr(r.total)} />}{r.gain > 0 && <Kv l="Money left after tax" v={inr(r.net)} />}
        {r.gain > 0 && <Kv l="Effective tax on the gain" v={pct(r.effective, 1)} />}</div>
      {r.indexed && <div className="verdict">Property bought before 23 July 2024: <b>12.5% without indexation = {inr(r.flatTax * 1.04)}</b> versus <b>20% with indexation = {inr(r.indexed.tax * 1.04)}</b> (both incl. cess). {r.chose === 'indexed' ? 'Indexation is cheaper here.' : 'No indexation is cheaper here.'}</div>}
      {r.notes.map(t => <p key={t} className="muted small">• {t}</p>)}</>)}
    <Note>Rates for sales after 23 July 2024, unchanged in Budget 2026: listed equity 12.5% long-term (after 12 months, first ₹1.25 lakh a year exempt) and 20% short-term; property, gold and other assets 12.5% long-term after 24 months; debt funds bought on or after 1 April 2023 at your slab rate. Not included: surcharge, exemptions such as sections 54, 54EC and 54F, assets bought before 1 April 2001 or 2018 grandfathering, and set-off of losses. Check with your CA before filing.</Note>
  </div>);
}

/* ============================================================================= 10. Home loan eligibility */
export function HomeLoanEligibility() {
  const [inc, setInc] = useState(100000), [co, setCo] = useState(0), [emis, setEmis] = useState(0), [rate, setRate] = useState(8.5), [yrs, setYrs] = useState(20), [foir, setFoir] = useState(50), [cost, setCost] = useState(0);
  const r = useMemo(() => F.homeLoanEligibility({ income: inc, coIncome: co, emis, rate, years: yrs, foir, cost }), [inc, co, emis, rate, yrs, foir, cost]);
  return (<div className="panel" onBlur={() => track('home-loan-eligibility')}>
    <div className="row"><Num l="Your monthly net income ₹" v={inc} s={setInc} min="0" /><Num l="Co-applicant monthly income ₹" v={co} s={setCo} min="0" /><Num l="Existing EMIs a month ₹" v={emis} s={setEmis} min="0" /></div>
    <div className="row"><Num l="Interest % p.a." v={rate} s={setRate} step="0.05" min="0" /><Num l="Tenure (years)" v={yrs} s={setYrs} min="1" max="40" /><Sel l="Bank allows EMIs up to" v={String(foir)} s={v => setFoir(+v)} opts={[[40, '40% of income'], [50, '50% of income'], [55, '55% of income'], [60, '60% of income']]} /><Num l="Property price ₹ (optional)" v={cost} s={setCost} min="0" /></div>
    <div className="result big"><span className="k">You can borrow about</span><h3>{inr(r.loan)}</h3>
      <Kv l="EMI on this loan" v={`${inr(r.emi)} a month`} /><Kv l="Highest EMI you qualify for" v={`${inr(r.maxEmi)} a month`} /><Kv l="Loan from income alone" v={inr(r.eligible)} />
      {r.ltv !== null && <><Kv l={`Bank limit on a ₹${(cost / 1e5).toFixed(0)} lakh property (${r.ltv}% of price)`} v={inr(r.ltvCap)} /><Kv l="Down payment needed" v={inr(r.downPayment)} /></>}</div>
    {r.ltv !== null && <div className="verdict">{r.limitedBy === 'ltv' ? `The ${r.ltv}% limit on the property price is lower than what your income allows, so that sets your loan.` : 'Your income is the limit here, not the bank’s loan-to-value limit.'}</div>}
    {r.maxEmi === 0 && <div className="verdict err">Your existing EMIs already use up the share of income the bank allows. Closing a loan, adding a co-applicant or a longer tenure can help.</div>}
    <Note>Banks mostly use the FOIR method: all EMIs together may not exceed 40-60% of net monthly income (higher incomes get a higher share). Your credit score, age, job type and the property also matter, so the bank's own offer will differ. The loan-to-value limits are the RBI's: 90% up to ₹30 lakh, 80% up to ₹75 lakh, 75% above. Registration, stamp duty and other costs are not included.</Note>
  </div>);
}

/* ============================================================================= 11. Loan comparison */
export function LoanCompare() {
  const [amt, setAmt] = useState(5000000), [yrs, setYrs] = useState(20);
  const [ls, setLs] = useState([{ name: 'Bank A', rate: 8.5, feePct: 0.5 }, { name: 'Bank B', rate: 8.35, feePct: 1 }, { name: 'Bank C', rate: 8.7, feePct: 0 }]);
  const set = (i, k, v) => setLs(a => a.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const r = useMemo(() => F.compareLoans(ls.map(l => ({ ...l, amount: amt, years: yrs }))), [ls, amt, yrs]);
  const worst = r.loans.length ? Math.max(...r.loans.map(l => l.cost)) : 0;
  return (<div className="panel" onBlur={() => track('loan-comparison')}>
    <div className="row"><Num l="Loan amount ₹" v={amt} s={setAmt} min="0" /><Num l="Tenure (years)" v={yrs} s={setYrs} min="1" max="40" /></div>
    <div className="cmp" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))' }}>
      {r.loans.map((l, i) => (<div key={i} className={'regime' + (r.best === l ? ' best' : '')}>
        {r.best === l && <em className="ribbon">Cheapest</em>}
        <label>Lender<input value={ls[i].name} onChange={e => set(i, 'name', e.target.value)} /></label>
        <div className="row"><Num l="Interest %" v={ls[i].rate} s={v => set(i, 'rate', v)} step="0.05" min="0" /><Num l="Processing fee %" v={ls[i].feePct} s={v => set(i, 'feePct', v)} step="0.05" min="0" /></div>
        <Kv l="EMI" v={inr(l.emi)} /><Kv l="Total interest" v={inr(l.interest)} /><Kv l="Fee incl. 18% GST" v={inr(l.fee)} /><Kv tot l="Total cost" v={inr(l.cost)} />
        {r.best && worst > l.cost && <p className="muted small">{inr(worst - l.cost)} cheaper than the costliest option</p>}
      </div>))}
    </div>
    <Note>Total cost = all interest + processing fee with GST. Compare the interest rate type too: floating rates change, and a bank's rate is often tied to your credit score. Prepayment charges, insurance and legal fees are not included. Use the Loan Prepayment Planner to see how part-payments cut the interest.</Note>
  </div>);
}

/* ============================================================================= 12. Credit card interest */
export function CreditCardCalc() {
  const [bal, setBal] = useState(50000), [apr, setApr] = useState(42), [mode, setMode] = useState('min'), [minPct, setMinPct] = useState(5), [fixed, setFixed] = useState(5000), [gst, setGst] = useState(true), [days, setDays] = useState(30);
  const r = useMemo(() => F.creditCard({ balance: bal, apr, mode, minPct, fixed, gst }), [bal, apr, mode, minPct, fixed, gst]);
  const mn = useMemo(() => F.creditCard({ balance: bal, apr, mode: 'min', minPct, gst }), [bal, apr, minPct, gst]);
  const carry = F.carryCost(bal, apr, days, gst);
  return (<div className="panel" onBlur={() => track('credit-card-interest')}>
    <div className="row"><Num l="Unpaid balance ₹" v={bal} s={setBal} min="0" /><Num l="Interest % a year" v={apr} s={setApr} step="0.5" min="0" /><label>Same rate per month<input readOnly value={(apr / 12).toFixed(2) + '% a month'} /></label></div>
    <Seg value={mode} onChange={setMode} options={[['min', 'Pay only the minimum due'], ['fixed', 'Pay a fixed amount every month']]} />
    <div className="row">{mode === 'min' ? <Num l="Minimum due (% of balance)" v={minPct} s={setMinPct} min="1" max="100" /> : <Num l="Payment each month ₹" v={fixed} s={setFixed} min="0" />}<Chk l="Add 18% GST on the interest" v={gst} s={setGst} /></div>
    {r.never ? <div className="result big"><span className="k">You would never clear it</span><h3>Payment too low</h3><p className="muted" style={{ margin: 0 }}>{r.hit600 ? 'It takes more than 50 years.' : `The interest alone is about ${inr(r.monthlyInterest * (gst ? 1.18 : 1))} a month, which is more than you pay. Pay more than that to reduce the balance.`}</p></div> :
      <div className="result big"><span className="k">Total interest you pay</span><h3>{inr(r.interest)}</h3><Kv l="Time to clear" v={ym(r.months)} /><Kv l="Total paid" v={inr(r.paid)} /><Kv l="Extra over the balance" v={pct(bal ? r.interest / bal * 100 : 0, 0)} /></div>}
    {mode === 'fixed' && !r.never && !mn.never && <div className="verdict">Paying only the minimum would cost <b>{inr(mn.interest)}</b> over {ym(mn.months)}. Your fixed payment saves <b>{inr(mn.interest - r.interest)}</b>.</div>}
    <div className="regime"><h3>Cost of one late month</h3><div className="row"><Num l="Days the amount stays unpaid" v={days} s={setDays} min="0" max="365" /></div>
      <Kv tot l={`Interest on ${inr(bal)} for ${days} days`} v={inr(carry)} /><p className="muted small">Pay the full statement amount by the due date and the interest-free period means you pay ₹0.</p></div>
    <YearTable rows={r.rows.slice(0, 120)} first="Month" key0="month" name="credit-card-schedule" title="Month-by-month table" cols={[['interest', 'Interest + GST'], ['payment', 'Payment'], ['balance', 'Balance']]} />
    <Note>Most Indian cards charge 3.1% to 3.75% a month (about 37% to 45% a year). Interest is worked out on the unpaid balance each month; some cards charge from the purchase date, late-payment fees and cash-advance fees are extra, so check your card's terms. The minimum due is usually 5% of the bill, with a small floor (₹200 is used here).</Note>
  </div>);
}

/* ============================================================================= 13. Retirement / FIRE */
export function FireCalc() {
  const [age, setAge] = useState(30), [ra, setRa] = useState(45), [life, setLife] = useState(85), [exp, setExp] = useState(50000), [inf, setInf] = useState(6), [sav, setSav] = useState(500000), [sip, setSip] = useState(30000), [step, setStep] = useState(5), [pre, setPre] = useState(12), [post, setPost] = useState(8), [swr, setSwr] = useState(3.5);
  const r = useMemo(() => F.fire({ age, retireAge: ra, lifeExp: life, expense: exp, inflation: inf, savings: sav, sip, stepUp: step, rPre: pre, rPost: post, swr }), [age, ra, life, exp, inf, sav, sip, step, pre, post, swr]);
  return (<div className="panel" onBlur={() => track('retirement-fire-planner')}>
    <div className="row"><Num l="Your age" v={age} s={setAge} min="18" max="80" /><Num l="Retire at age" v={ra} s={setRa} min="25" max="80" /><Num l="Plan until age" v={life} s={setLife} min="50" max="110" /><Num l="Monthly expenses today ₹" v={exp} s={setExp} min="0" /><Num l="Inflation %" v={inf} s={setInf} step="0.5" min="0" /></div>
    <div className="row"><Num l="Savings so far ₹" v={sav} s={setSav} min="0" /><Num l="Monthly investment ₹" v={sip} s={setSip} min="0" /><Num l="Yearly increase in it %" v={step} s={setStep} min="0" /><Num l="Return before retiring %" v={pre} s={setPre} step="0.5" min="0" /><Num l="Return after retiring %" v={post} s={setPost} step="0.5" min="0" /><Num l="Safe withdrawal rate %" v={swr} s={setSwr} step="0.25" min="0.5" /></div>
    {ra <= age ? <div className="verdict err">Retirement age must be higher than your current age.</div> : (<>
      <div className={'result big' + (r.onTrack ? ' done' : '')}><span className="k">Corpus you need at {ra}</span><h3>{inr(r.target)}</h3>
        <p className="muted" style={{ margin: 0 }}>Your expenses of {inr(exp)} a month today become about <b>{inr(r.monthlyAtRetire)}</b> a month at {ra} (inflation {inf}%).</p></div>
      <div className="cmp">
        <div className={'regime' + (r.onTrack ? ' best' : '')}>{r.onTrack && <em className="ribbon">On track</em>}<h3>Your current plan</h3><Kv l="Projected corpus" v={inr(r.projected)} /><Kv l="In today's money" v={inr(r.realProjected)} />
          {r.onTrack ? <p className="muted small">You are ahead of the target by {inr(r.projected - r.target)}.</p> : <p className="muted small">Short by {inr(r.shortfall)}.</p>}</div>
        <div className="regime"><h3>To reach the target</h3><Kv l="Monthly investment needed" v={r.needSip === null ? '–' : inr(r.needSip)} /><Kv l="Earliest retirement age with your plan" v={r.earliest ? `${r.earliest}` : 'Not before 75'} />
          <p className="muted small">The needed amount rises {step}% every year, like your plan.</p></div>
      </div>
      <details><summary>How the target is worked out</summary><div className="kv"><span>Withdrawal-rate method ({swr}%): yearly expenses ÷ {swr}%</span><b>{inr(r.byRule)}</b></div>
        <div className="kv"><span>Lasts-till-{life} method: money that covers every year's inflated expenses, earning {post}%</span><b>{inr(r.lasts)}</b></div><p className="muted small">The larger of the two is used as your target. A lower withdrawal rate (3 to 3.5%) is safer for a retirement that may last 40 years or more.</p></details></>)}
    <Note>Planning tool, not advice. Returns and inflation vary from year to year, and the order in which they come matters. Expect to revisit the plan every year. Taxes on withdrawals, health costs and one-off expenses are not modelled, so keep a margin. {NOT_ADVICE}</Note>
  </div>);
}

/* ============================================================================= 14. Currency converter */
const NAMES = { INR: 'Indian Rupee', USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', AED: 'UAE Dirham', SAR: 'Saudi Riyal', SGD: 'Singapore Dollar', AUD: 'Australian Dollar', CAD: 'Canadian Dollar', JPY: 'Japanese Yen', CNY: 'Chinese Yuan', CHF: 'Swiss Franc', HKD: 'Hong Kong Dollar', NZD: 'New Zealand Dollar', THB: 'Thai Baht', MYR: 'Malaysian Ringgit', QAR: 'Qatari Riyal', KWD: 'Kuwaiti Dinar', OMR: 'Omani Rial', BHD: 'Bahraini Dinar', NPR: 'Nepalese Rupee', LKR: 'Sri Lankan Rupee', BDT: 'Bangladeshi Taka', ZAR: 'South African Rand', KRW: 'South Korean Won', IDR: 'Indonesian Rupiah', PHP: 'Philippine Peso', TRY: 'Turkish Lira', RUB: 'Russian Ruble', BRL: 'Brazilian Real', SEK: 'Swedish Krona', NOK: 'Norwegian Krone', DKK: 'Danish Krone' };
const POPULAR = ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'];
const money = (v, max = 2) => (v === null || !Number.isFinite(v) ? '–' : v.toLocaleString('en-IN', { maximumFractionDigits: v !== 0 && Math.abs(v) < 1 ? 6 : max }));
export function CurrencyConverter() {
  const [s, reload] = useRates(), [amt, setAmt] = useState(100), [from, setFrom] = useState('USD'), [to, setTo] = useState('INR');
  const codes = useMemo(() => (s.usd ? Object.keys(s.usd).sort((a, b) => (NAMES[a] ? 0 : 1) - (NAMES[b] ? 0 : 1) || a.localeCompare(b)) : []), [s.usd]);
  const out = s.usd ? F.convert(amt, from, to, s.usd) : null, one = s.usd ? F.convert(1, from, to, s.usd) : null;
  const opt = c => <option key={c} value={c}>{c}{NAMES[c] ? ` · ${NAMES[c]}` : ''}</option>;
  return (<div className="panel" onBlur={() => track('currency-converter')}>
    <RateStatus s={s} reload={reload} />
    {s.usd && (<>
      <div className="row"><Num l="Amount" v={amt} s={setAmt} min="0" step="any" /><label>From<select value={from} onChange={e => setFrom(e.target.value)}>{codes.map(opt)}</select></label>
        <button type="button" className="ghost" aria-label="Swap currencies" onClick={() => { setFrom(to); setTo(from); }}>⇄</button><label>To<select value={to} onChange={e => setTo(e.target.value)}>{codes.map(opt)}</select></label></div>
      <div className="result big"><span className="k">{money(amt)} {from} =</span><h3>{money(out, 2)} {to}</h3>
        <p className="muted" style={{ margin: 0 }}>1 {from} = {money(one, 4)} {to}{one ? ` · 1 ${to} = ${money(1 / one, 4)} ${from}` : ''}</p></div>
      <details open><summary>Today's {to === 'INR' ? 'rupee rates' : `${to} rates`}</summary><div className="scroll"><table className="tbl"><thead><tr><th>Currency</th><th>1 unit = {to}</th></tr></thead>
        <tbody>{POPULAR.filter(c => c !== to && s.usd[c]).map(c => <tr key={c}><td>{c} · {NAMES[c]}</td><td>{money(F.convert(1, c, to, s.usd), 4)}</td></tr>)}</tbody></table></div></details></>)}
    <Note>These are mid-market rates for information. Banks, cards and money-transfer services add a margin and fees, so the rate you actually get will be a little worse. Rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">ExchangeRate-API</a>.</Note>
  </div>);
}

/* ============================================================================= 15. Gold and silver rates */
export function GoldSilverRates() {
  const [s, reload] = useRates(), [duty, setDuty] = useState(6), [gst, setGst] = useState(3), [grams, setGrams] = useState(10), [making, setMaking] = useState(10), [metal, setMetal] = useState('gold'), [karat, setKarat] = useState('22K'), [manual, setManual] = useState('');
  const usdInr = s.usd?.INR, oz = { gold: s.metals?.XAU, silver: s.metals?.XAG };
  const g = oz.gold && usdInr ? Object.fromEntries(F.GOLD_KARATS.map(([k, p]) => [k, F.metalPerGram({ usdPerOz: oz.gold, usdInr, duty, gst, purity: p })])) : null;
  const sv = oz.silver && usdInr ? F.metalPerGram({ usdPerOz: oz.silver, usdInr, duty, gst, purity: 0.999 }) : null;
  const sel = metal === 'gold' ? g?.[karat] : sv, mine = +manual > 0 ? +manual : null;
  const perG = mine ?? sel?.final ?? null;
  const metalValue = perG ? perG * grams / (1 + gst / 100) : null, makingAmt = metalValue ? metalValue * making / 100 : null, total = metalValue !== null ? (metalValue + makingAmt) * (1 + gst / 100) : null;
  return (<div className="panel" onBlur={() => track('gold-silver-rates')}>
    <RateStatus s={s} reload={reload} />
    {s.usd && !s.metals && <div className="verdict">Gold and silver prices are not available right now. You can still type your jeweller's rate per gram below to use the value calculator.</div>}
    {g && (<>
      <div className="row"><Num l="Import duty %" v={duty} s={setDuty} step="0.5" min="0" /><Num l="GST %" v={gst} s={setGst} step="0.5" min="0" /></div>
      <div className="cmp"><div className="regime best"><h3>Gold today</h3>
        {F.GOLD_KARATS.map(([k]) => <Kv key={k} l={`${k} per gram`} v={inr(g[k].final)} />)}<Kv l="24K per 10 grams" v={inr(g['24K'].final * 10)} /><Kv l="22K per 10 grams" v={inr(g['22K'].final * 10)} /></div>
        <div className="regime"><h3>Silver today</h3>{sv ? <><Kv l="Per gram" v={inr(sv.final)} /><Kv l="Per 100 grams" v={inr(sv.final * 100)} /><Kv tot l="Per kilogram" v={inr(sv.final * 1000)} /></> : <p className="muted">Silver price not available.</p>}</div></div>
      <p className="muted small">International price: gold ${oz.gold.toFixed(2)} and silver {oz.silver ? '$' + oz.silver.toFixed(2) : '–'} per troy ounce, at ₹{usdInr.toFixed(2)} per US dollar. Indian price = international price × (1 + import duty) × (1 + GST).</p></>)}
    <details open><summary>Jewellery value calculator</summary>
      <div className="row pad"><Seg value={metal} onChange={setMetal} options={[['gold', 'Gold'], ['silver', 'Silver']]} />
        {metal === 'gold' && <Sel l="Purity" v={karat} s={setKarat} opts={F.GOLD_KARATS.map(([k]) => [k, k])} />}
        <Num l="Weight (grams)" v={grams} s={setGrams} min="0" step="any" /><Num l="Making charges %" v={making} s={setMaking} min="0" step="0.5" />
        <label>Or your jeweller's rate ₹/g<input type="number" value={manual} placeholder={sel ? Math.round(sel.final) : ''} onChange={e => setManual(e.target.value)} /></label></div>
      {total !== null ? <div className="result"><Kv l={`${metal === 'gold' ? karat + ' gold' : 'Silver'} (${grams} g) before GST`} v={inr(metalValue)} /><Kv l={`Making charges (${making}%)`} v={inr(makingAmt)} /><Kv l={`GST (${gst}%)`} v={inr(total - metalValue - makingAmt)} /><Kv tot l="Estimated price" v={inr(total)} /></div> : <p className="muted">Enter a rate per gram to value your jewellery.</p>}
    </details>
    <Note>Indicative rates worked out from the international spot price. Shops, banks and the IBJA publish their own rates, which differ by city, local premium and demand, so use these to get an idea and confirm with your jeweller. Import duty and GST change with the Budget, so edit them above if needed. Gold price data from <a href="https://gold-api.com" target="_blank" rel="noopener noreferrer">gold-api.com</a>.</Note>
  </div>);
}

