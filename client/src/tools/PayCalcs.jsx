import { useState } from 'react';
import { Num, inr } from '../ui.jsx';
import { epfProject, gratuity, hraExemption } from '../payLogic.js';

const Row = ({ l, v, b }) => <div className="crp-out"><span>{l}</span>{b ? <b>{v}</b> : <span>{v}</span>}</div>;
const Check = ({ l, v, s }) => <label><input type="checkbox" checked={v} onChange={e => s(e.target.checked)} /> {l}</label>;

export function HraCalc() {
  const [basic, setBasic] = useState(40000), [da, setDa] = useState(0), [hra, setHra] = useState(16000), [rent, setRent] = useState(20000), [metro, setMetro] = useState(false);
  const r = hraExemption({ basic, da, hra, rent, metro });
  return (<div className="panel">
    <div className="row"><Num l="Basic salary per month (₹)" v={basic} s={setBasic} /><Num l="Dearness allowance per month (₹)" v={da} s={setDa} /></div>
    <div className="row"><Num l="HRA received per month (₹)" v={hra} s={setHra} /><Num l="Rent paid per month (₹)" v={rent} s={setRent} /></div>
    <Check l="I live in a 50% city (Delhi, Mumbai, Kolkata, Chennai)" v={metro} s={setMetro} />
    <div className="result done">
      <Row l="1. HRA received" v={inr(r.a)} /><Row l={`2. Rent minus 10% of basic + DA`} v={inr(r.b)} /><Row l={`3. ${metro ? '50%' : '40%'} of basic + DA`} v={inr(r.c)} />
      <Row b l="Tax-free HRA (lowest of the three)" v={`${inr(r.exempt)} a month · ${inr(r.exempt * 12)} a year`} />
      <Row b l="Taxable HRA" v={`${inr(r.taxable)} a month · ${inr(r.taxable * 12)} a year`} /></div>
    <p className="muted crp-hint">HRA exemption is available only under the old tax regime, and only if you pay rent. If you pay more than ₹1 lakh rent a year, your employer needs the landlord's PAN. Check whether your city is on the 50% list for the current year.</p>
  </div>);
}

export function GratuityCalc() {
  const [wage, setWage] = useState(50000), [years, setYears] = useState(10), [months, setMonths] = useState(0), [covered, setCovered] = useState(true);
  const r = gratuity({ wage, years, months, covered });
  return (<div className="panel">
    <Num l="Last drawn basic + DA per month (₹)" v={wage} s={setWage} />
    <div className="row"><Num l="Years of service" v={years} s={setYears} min="0" /><Num l="Extra months" v={months} s={v => setMonths(Math.min(11, v))} min="0" max="11" /></div>
    <Check l="My employer is covered by the Payment of Gratuity Act (10 or more employees)" v={covered} s={setCovered} />
    <div className="result done">
      <Row l="Formula" v={covered ? `${inr(wage)} × 15/26 × ${r.yrs} years` : `${inr(wage)} × 15/30 × ${r.yrs} completed years`} />
      <Row b l="Gratuity" v={inr(r.payable)} />
      {r.capped && <p className="err">The formula gives {inr(r.amount)}, but the limit is ₹20 lakh.</p>}
      {!r.eligible && <p className="err" role="alert">Gratuity is normally paid after 5 years of continuous service, except on death or disability. Check your employer's policy and contract.</p>}</div>
    <p className="muted crp-hint">Private-sector gratuity is tax-free up to ₹20 lakh (the least of the amount received, the formula and ₹20 lakh). Government employees are fully exempt. Under the new labour codes the definition of "wages" and the rules for fixed-term staff have changed, so enter the wage your employer actually uses.</p>
  </div>);
}

export function EpfCalc() {
  const [wage, setWage] = useState(30000), [age, setAge] = useState(28), [ret, setRet] = useState(58), [bal, setBal] = useState(0), [g, setG] = useState(6), [rate, setRate] = useState(8.25), [vpf, setVpf] = useState(0), [all, setAll] = useState(false);
  const r = epfProject({ wage, growth: g, age, retireAge: ret, balance: bal, rate, vpf }), shown = all ? r.rows : r.rows.filter((x, i) => i % 5 === 4 || i === r.rows.length - 1);
  return (<div className="panel">
    <div className="row"><Num l="Basic + DA per month (₹)" v={wage} s={setWage} /><Num l="Current EPF balance (₹)" v={bal} s={setBal} /></div>
    <div className="row"><Num l="Your age" v={age} s={setAge} /><Num l="Retirement age" v={ret} s={setRet} /><Num l="Yearly salary rise (%)" v={g} s={setG} step="0.5" /></div>
    <div className="row"><Num l="EPF interest rate (% a year)" v={rate} s={setRate} step="0.05" /><Num l="Extra voluntary PF (% of wage)" v={vpf} s={setVpf} /></div>
    <div className="result done">
      <Row b l="Estimated EPF balance at retirement" v={inr(r.balance)} />
      <Row l="Your contribution (this year, monthly)" v={inr(r.monthlyEmp)} /><Row l="Employer's EPF share (monthly)" v={inr(r.monthlyEr)} /><Row l="Employer's pension (EPS) share (monthly)" v={inr(r.monthlyEps)} />
      <Row l="Total put in by you" v={inr(r.emp)} /><Row l="Total put in by employer" v={inr(r.er)} /><Row l="Interest earned" v={inr(r.interest)} /></div>
    {r.rows.length > 0 && <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Year</th><th>Age</th><th>You</th><th>Employer</th><th>Interest</th><th>Balance</th></tr></thead>
      <tbody>{shown.map(x => <tr key={x.year}><td>{x.year}</td><td>{x.age}</td><td>{inr(x.emp)}</td><td>{inr(x.er)}</td><td>{inr(x.interest)}</td><td><b>{inr(x.balance)}</b></td></tr>)}</tbody></table>
      {r.rows.length > 5 && <button type="button" className="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer years' : 'Show every year'}</button>}</div>}
    <p className="muted crp-hint">This is an estimate. The interest rate is declared every year by EPFO, so check the latest rate and change it above. Contributions here ignore the ₹2.5 lakh yearly limit after which interest on your own contributions becomes taxable. The employer's 8.33% goes to the pension scheme (EPS) on a wage of up to ₹15,000, and is not part of this balance.</p>
  </div>);
}
