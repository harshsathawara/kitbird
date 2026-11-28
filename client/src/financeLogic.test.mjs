// Run: node client/src/financeLogic.test.mjs
import assert from 'node:assert/strict';
import * as F from './financeLogic.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('SIP matches the closed-form formula', () => {
  const r = F.sipPlan({ monthly: 5000, rate: 12, years: 10 });
  near(r.value, 5000 * ((Math.pow(1.01, 120) - 1) / 0.01) * 1.01, 1);
  near(r.invested, 600000, 0.001); assert.equal(r.rows.length, 10);
});
t('Step-up SIP beats flat SIP and invests the right total', () => {
  const a = F.sipPlan({ monthly: 5000, rate: 12, years: 10 }), b = F.sipPlan({ monthly: 5000, rate: 12, years: 10, stepUp: 10 });
  assert.ok(b.value > a.value);
  let inv = 0; for (let y = 0; y < 10; y++) inv += 5000 * Math.pow(1.1, y) * 12; near(b.invested, inv, 0.01);
});
t('Lumpsum', () => { near(F.lumpsum({ amount: 100000, rate: 12, years: 10 }).value, 310584.82, 0.01); });
t('SWP lasts / runs out', () => {
  const a = F.swp({ corpus: 1e6, withdrawal: 5000, rate: 8, years: 20 }); assert.ok(a.lasts && a.final > 0);
  const b = F.swp({ corpus: 100000, withdrawal: 10000, rate: 0, years: 2 }); assert.equal(b.depletedMonth, 11); near(b.taken, 100000, 0.001); near(b.final, 0, 0.001);
  const c = F.swp({ corpus: 1e6, withdrawal: 0, rate: 12, years: 1 }); near(c.final, 1e6 * Math.pow(1.01, 12), 0.01);
});
t('CAGR', () => { near(F.cagr({ start: 100, end: 200, years: 5 }).cagr, 14.8698, 0.001); assert.equal(F.cagr({ start: 0, end: 5, years: 1 }).cagr, null); });
t('XIRR', () => {
  near(F.xirr([{ date: '2021-01-01', amount: -1000 }, { date: '2022-01-01', amount: 1100 }]), 10, 0.001);
  assert.equal(F.xirr([{ date: '2021-01-01', amount: -1000 }]), null);
  assert.equal(F.xirr([{ date: '2021-01-01', amount: -1000 }, { date: '2022-01-01', amount: -5 }]), null);
  const sip = []; for (let m = 0; m < 12; m++) sip.push({ date: `2023-${String(m + 1).padStart(2, '0')}-05`, amount: -1000 }); sip.push({ date: '2024-01-05', amount: 12000 });
  near(F.xirr(sip), 0, 0.001, 'break-even SIP');
});
t('PPF 15 years at 7.1% (April deposits)', () => {
  const r = F.ppf({ amount: 150000, mode: 'yearly', rate: 7.1, years: 15 });
  near(r.value, 150000 * ((Math.pow(1.071, 15) - 1) / 0.071) * 1.071, 1); near(r.invested, 2250000, 0.001);
  const c = F.ppf({ amount: 300000, mode: 'yearly' }); assert.equal(c.capped, true); near(c.invested, 2250000, 0.001);
  const m = F.ppf({ amount: 12500, mode: 'monthly', rate: 7.1, years: 15 }); assert.ok(m.value < r.value && m.value > 2250000);
  const late = F.ppf({ amount: 150000, mode: 'yearly', rate: 7.1, years: 15, late: true }); assert.ok(late.value < r.value);
});
t('SSY deposits 15 years, matures at 21', () => {
  const r = F.ssy({ amount: 150000, rate: 8.2, girlAge: 2 }); near(r.invested, 2250000, 0.001); assert.equal(r.rows.length, 21); assert.equal(r.maturityAge, 23);
  assert.ok(r.value > 6e6 && r.value < 8e6, 'maturity ' + r.value);
  assert.equal(r.rows[16].deposit, 0);
});
t('NPS corpus, lump sum and pension', () => {
  const r = F.nps({ monthly: 10000, age: 30, retireAge: 60, ret: 10, annuityPct: 40, annuityRate: 6 });
  near(r.lump + r.annuity, r.corpus, 0.01); near(r.annuity / r.corpus, 0.4, 1e-9); near(r.pension, r.annuity * 0.005, 0.01); assert.equal(r.years, 30);
});
t('Income tax FY 2026-27', () => {
  assert.equal(F.incomeTax(1200000, 'new').total, 0);
  near(F.incomeTax(1500000, 'new').total, 105000 * 1.04, 0.5);
  near(F.incomeTax(1000000, 'old').total, (12500 + 100000) * 1.04, 0.5);
  assert.equal(F.incomeTax(500000, 'old').total, 0);
});
t('CTC to in-hand adds up', () => {
  const r = F.ctcToInHand({ ctc: 1200000 });
  near(r.basic, 480000, 0.01); near(r.special, 1200000 - 480000 - 240000 - 57600 - 480000 * 15 / 26 / 12, 0.5);
  near(r.net + r.deducted, r.gross, 0.01); near(r.gross + r.erPf + r.grat, 1200000, 0.5);
  assert.equal(r.tax.total, 0, 'gross 9.2L - 75k is under 12L rebate');
  const o = F.ctcToInHand({ ctc: 2400000, regime: 'old', rent: 30000, c80: 100000 }); assert.ok(o.hraEx > 0 && o.tax.total > 0);
  assert.equal(F.ctcToInHand({ ctc: 300000, basicPct: 70, hraPct: 50 }).negative, true);
  const cap = F.ctcToInHand({ ctc: 2400000, pfCapped: true }); near(cap.eePf, 21600, 0.01);
});
t('Holding period test', () => {
  assert.equal(F.heldMoreThan('2024-01-15', '2025-01-15', 12), false); assert.equal(F.heldMoreThan('2024-01-15', '2025-01-16', 12), true);
  assert.equal(F.fyStart('2024-03-31'), 2023); assert.equal(F.fyStart('2024-04-01'), 2024);
});
t('Capital gains: equity', () => {
  const l = F.capitalGains({ asset: 'equity', buy: 100000, sell: 300000, bought: '2022-01-10', sold: '2026-06-01' });
  assert.equal(l.long, true); near(l.taxable, 75000, 0.01); near(l.total, 75000 * 0.125 * 1.04, 0.01);
  const s = F.capitalGains({ asset: 'equity', buy: 100000, sell: 150000, bought: '2026-01-10', sold: '2026-06-01' });
  assert.equal(s.long, false); near(s.total, 50000 * 0.2 * 1.04, 0.01);
  const u = F.capitalGains({ asset: 'equity', buy: 100000, sell: 300000, bought: '2022-01-10', sold: '2026-06-01', otherLtcg: 125000 }); near(u.taxable, 200000, 0.01);
  const loss = F.capitalGains({ asset: 'equity', buy: 100000, sell: 80000, bought: '2022-01-10', sold: '2026-06-01' }); assert.equal(loss.total, 0); assert.equal(loss.loss, 20000);
  assert.ok(F.capitalGains({ asset: 'equity', buy: 1, sell: 2, bought: '2026-06-01', sold: '2025-01-01' }).error);
});
t('Capital gains: property chooses the lower tax', () => {
  const c = F.ciiFor('2015-04-10').value, s = F.ciiFor('2026-08-01'); assert.equal(c, 254); assert.equal(s.value, 376); assert.equal(s.assumed, true);
  const r = F.capitalGains({ asset: 'property', buy: 5000000, sell: 12000000, bought: '2015-04-10', sold: '2026-08-01', ciiBuy: 254, ciiSell: 376, slab: 30 });
  near(r.flatTax, 7000000 * 0.125, 0.01); assert.equal(r.chose, 'flat');
  const cheap = F.capitalGains({ asset: 'property', buy: 2000000, sell: 5000000, bought: '2005-04-10', sold: '2026-06-01', ciiBuy: 117, ciiSell: 376 });
  assert.equal(cheap.chose, 'indexed'); assert.ok(cheap.tax < cheap.flatTax);
  const after = F.capitalGains({ asset: 'property', buy: 5000000, sell: 8000000, bought: '2024-08-01', sold: '2027-01-01', ciiBuy: 363, ciiSell: 376 }); assert.equal(after.indexed, undefined); near(after.tax, 3000000 * 0.125, 0.01);
  const sh = F.capitalGains({ asset: 'property', buy: 5000000, sell: 6000000, bought: '2025-08-01', sold: '2026-06-01', slab: 30 }); near(sh.tax, 300000, 0.01);
});
t('Capital gains: debt funds', () => {
  const a = F.capitalGains({ asset: 'debt', buy: 100000, sell: 200000, bought: '2023-06-01', sold: '2026-06-01', slab: 20 }); assert.equal(a.long, false); near(a.tax, 20000, 0.01);
  const b = F.capitalGains({ asset: 'debt', buy: 100000, sell: 200000, bought: '2022-06-01', sold: '2026-06-01', slab: 20 }); assert.equal(b.long, true); near(b.tax, 12500, 0.01);
});
t('EMI and eligibility', () => {
  near(F.emiOf(1000000, 8.5, 240), 8678.23, 0.01); near(F.loanFromEmi(F.emiOf(1000000, 8.5, 240), 8.5, 240), 1000000, 0.01);
  assert.equal(F.ltvLimit(2500000), 90); assert.equal(F.ltvLimit(6000000), 80); assert.equal(F.ltvLimit(9000000), 75);
  const e = F.homeLoanEligibility({ income: 100000, emis: 10000, rate: 8.5, years: 20, foir: 50 }); near(e.maxEmi, 40000, 0.01); near(e.eligible, 40000 / 8678.23 * 1e6, 5);
  const c = F.homeLoanEligibility({ income: 100000, rate: 8.5, years: 20, cost: 4000000 }); assert.equal(c.limitedBy, 'ltv'); near(c.loan, 3200000, 0.01); near(c.downPayment, 800000, 0.01);
  const z = F.homeLoanEligibility({ income: 20000, emis: 15000, rate: 8.5, years: 20 }); assert.equal(z.maxEmi, 0); assert.equal(z.eligible, 0);
});
t('Loan comparison picks cheapest total cost', () => {
  const r = F.compareLoans([{ amount: 5e6, rate: 8.5, years: 20, feePct: 1 }, { amount: 5e6, rate: 8.4, years: 20, feePct: 0.25 }, { amount: 0, rate: 8, years: 20, feePct: 0 }]);
  assert.equal(r.best, r.loans[1]); near(r.loans[0].fee, 5e6 * 0.01 * 1.18, 0.01); near(r.loans[0].total, r.loans[0].emi * 240, 0.01);
});
t('Credit card interest', () => {
  const m = F.creditCard({ balance: 50000, apr: 42, mode: 'min' }); assert.ok(m.months > 12 && m.months < 600 && m.interest > 0); near(m.paid, 50000 + m.interest, 0.5);
  const f = F.creditCard({ balance: 50000, apr: 42, mode: 'fixed', fixed: 5000 }); assert.ok(!f.never && f.months > 10 && f.months < 30);
  const nv = F.creditCard({ balance: 50000, apr: 42, mode: 'fixed', fixed: 1000 }); assert.equal(nv.never, true);
  near(F.carryCost(100000, 36.5, 10, false), 1000, 0.001); near(F.carryCost(100000, 36.5, 10, true), 1180, 0.001);
  const g = F.creditCard({ balance: 10000, apr: 0, mode: 'fixed', fixed: 2500 }); assert.equal(g.months, 4); near(g.interest, 0, 1e-9);
});
t('FIRE', () => {
  near(F.corpusToLast({ expenseAtRetire: 100, rPost: 0, inflation: 0, years: 10 }), 1000, 1e-6);
  near(F.corpusToLast({ expenseAtRetire: 100, rPost: 10, inflation: 10, years: 3 }), 300, 1e-6);
  const r = F.fire({ age: 30, retireAge: 45, lifeExp: 85, expense: 50000, inflation: 6, savings: 500000, sip: 30000, rPre: 12, rPost: 8, swr: 3.5 });
  assert.ok(r.target >= r.byRule && r.target >= r.lasts); assert.ok(r.needSip > 0); near(r.monthlyAtRetire, 50000 * Math.pow(1.06, 15), 0.5);
  const need = F.fire({ age: 30, retireAge: 45, lifeExp: 85, expense: 50000, inflation: 6, savings: 500000, sip: r.needSip, rPre: 12, rPost: 8, swr: 3.5 }); assert.ok(need.projected >= need.target * 0.999, 'needed SIP reaches the target');
  const rich = F.fire({ age: 40, retireAge: 50, expense: 10000, savings: 1e8, sip: 0 }); assert.equal(rich.onTrack, true); assert.equal(rich.earliest, 41);
});
t('Currency and metals', () => {
  near(F.convert(100, 'USD', 'INR', { USD: 1, INR: 83 }), 8300, 1e-9); assert.equal(F.convert(1, 'USD', 'XXX', { USD: 1 }), null); near(F.convert(83, 'INR', 'EUR', { INR: 83, EUR: 0.9 }), 0.9, 1e-9);
  const g = F.metalPerGram({ usdPerOz: 2000, usdInr: 83, duty: 6, gst: 3 }); near(g.base, 2000 * 83 / 31.1034768, 1e-6); near(g.final, g.base * 1.06 * 1.03, 1e-6);
  near(F.metalPerGram({ usdPerOz: 2000, usdInr: 83, purity: 22 / 24 }).base, g.base * 22 / 24, 1e-6);
});
t('short()', () => { assert.equal(F.short(12500000), '₹1.25 Cr'); assert.equal(F.short(840000), '₹8.40 L'); assert.equal(F.short(4500), '₹4,500'); });
t('Parse pasted investments', () => {
  const r = F.parseFlows('2024-01-05 5000\n05/02/2024, 5,000\n5-3-2024\t5000\n\nhello\n31-02-2024 100');
  assert.equal(r.flows.length, 3); assert.deepEqual(r.flows[1], { date: '2024-02-05', amount: 5000 }); assert.deepEqual(r.flows[2], { date: '2024-03-05', amount: 5000 }); assert.deepEqual(r.bad, [5, 6]);
});
console.log(`\n${n} test groups passed`);
