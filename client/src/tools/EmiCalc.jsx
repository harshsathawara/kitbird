import { useState } from 'react';
import { track } from '../util.js';
import { inr } from '../ui.jsx';

export default function EmiCalc() {
  const [p, setP] = useState(1000000), [r, setR] = useState(8.5), [y, setY] = useState(20);
  const m = r / 12 / 100, n = y * 12;
  const emi = n <= 0 || p <= 0 ? 0 : m ? p * m * Math.pow(1 + m, n) / (Math.pow(1 + m, n) - 1) : p / n;
  const total = emi * Math.max(n, 0);
  return (<div className="panel" onBlur={() => track('emi-calculator')}>
    <div className="row">
      <label>Loan amount ₹<input type="number" value={p} onChange={e => setP(+e.target.value)} /></label>
      <label>Interest % p.a.<input type="number" step="0.1" value={r} onChange={e => setR(+e.target.value)} /></label>
      <label>Years<input type="number" value={y} onChange={e => setY(+e.target.value)} /></label>
    </div>
    <div className="result"><h3>EMI: {inr(emi)} / month</h3><p>Total interest: {inr(total - p)}</p><p>Total payment: {inr(total)}</p></div>
  </div>);
}
