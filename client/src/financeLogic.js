/* Finance maths for the "More finance" tools. Pure functions: no React, no DOM, so they can be tested with node.
   Rules and rates that change every year are collected in RATES / CII at the top so they are easy to update. */

/* ------------------------------------------------------------------ settings you may need to update */
export const RATES = {
  ppf: 7.1,             // % p.a., small-savings rate for Oct-Dec 2026 (reviewed every quarter)
  ssy: 8.2,             // % p.a., same review
  ppfCap: 150000, ppfMin: 500, ssyMin: 250,
  ltcgEquity: 12.5, stcgEquity: 20, ltcgEquityExempt: 125000,   // Budget 2024, unchanged in Budget 2026
  ltcgOther: 12.5,
  cess: 4,
  epfWageCeiling: 15000,
  stdDedNew: 75000, stdDedOld: 50000,
};
/* Cost Inflation Index by financial year (key = year in which the FY starts, e.g. 2024 = FY 2024-25). */
export const CII = { 2001: 100, 2002: 105, 2003: 109, 2004: 113, 2005: 117, 2006: 122, 2007: 129, 2008: 137, 2009: 148, 2010: 167, 2011: 184, 2012: 200, 2013: 220, 2014: 240, 2015: 254, 2016: 264, 2017: 272, 2018: 280, 2019: 289, 2020: 301, 2021: 317, 2022: 331, 2023: 348, 2024: 363, 2025: 376 };
export const LAST_CII_YEAR = 2025;

const n0 = x => (Number.isFinite(+x) ? +x : 0);
const pos = x => Math.max(0, n0(x));

/* ------------------------------------------------------------------ compact rupee text: 1.25 Cr, 8.40 L */
export const short = v => {
  const a = Math.abs(n0(v)), s = v < 0 ? '-' : '';
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`;
  return `${s}₹${Math.round(a).toLocaleString('en-IN')}`;
};

/* ------------------------------------------------------------------ SIP, step-up SIP, lumpsum, SWP */
/* Monthly investment at the START of each month, compounded monthly. The amount rises by stepUp % every 12 months. */
export function sipPlan({ monthly = 0, rate = 12, years = 10, stepUp = 0, inflation = 0 }) {
  const i = n0(rate) / 1200, N = Math.max(0, Math.round(n0(years) * 12)), rows = [];
  let bal = 0, inv = 0, m = pos(monthly);
  for (let k = 1; k <= N; k++) {
    bal = (bal + m) * (1 + i); inv += m;
    if (k % 12 === 0 || k === N) rows.push({ year: Math.ceil(k / 12), invested: inv, value: bal, gain: bal - inv, monthly: m });
    if (k % 12 === 0) m *= 1 + n0(stepUp) / 100;
  }
  const real = bal / Math.pow(1 + n0(inflation) / 100, N / 12);
  return { value: bal, invested: inv, gain: bal - inv, real, rows };
}

/* Amount that grows once, compounded yearly. */
export function lumpsum({ amount = 0, rate = 12, years = 10, inflation = 0 }) {
  const r = n0(rate) / 100, Y = pos(years), rows = [], P = pos(amount);
  for (let y = 1; y <= Math.ceil(Y); y++) { const t = Math.min(y, Y), v = P * Math.pow(1 + r, t); rows.push({ year: y, invested: P, value: v, gain: v - P }); }
  const value = P * Math.pow(1 + r, Y);
  return { value, invested: P, gain: value - P, real: value / Math.pow(1 + n0(inflation) / 100, Y), rows, cagr: r * 100 };
}

/* Systematic Withdrawal Plan. Withdraw at the start of each month, the rest earns rate/12. Withdrawal rises by stepUp % a year. */
export function swp({ corpus = 0, withdrawal = 0, rate = 8, years = 20, stepUp = 0 }) {
  const i = n0(rate) / 1200, N = Math.max(0, Math.round(n0(years) * 12)), rows = [];
  let bal = pos(corpus), w = pos(withdrawal), taken = 0, depleted = null, yearTaken = 0, yearGrowth = 0;
  for (let k = 1; k <= N; k++) {
    const out = Math.min(w, bal); bal -= out; taken += out; yearTaken += out;
    if (out < w && depleted === null) depleted = k;          // money ran out in this month
    const g = bal * i; bal += g; yearGrowth += g;
    if (k % 12 === 0 || k === N) { rows.push({ year: Math.ceil(k / 12), withdrawn: yearTaken, growth: yearGrowth, balance: bal, monthly: w }); yearTaken = 0; yearGrowth = 0; }
    if (k % 12 === 0) w *= 1 + n0(stepUp) / 100;
  }
  return { final: bal, taken, depletedMonth: depleted, rows, lasts: depleted === null };
}

/* ------------------------------------------------------------------ Mutual fund CAGR and XIRR */
export function cagr({ start = 0, end = 0, years = 0 }) {
  const s = n0(start), e = n0(end), y = n0(years);
  if (s <= 0 || e <= 0 || y <= 0) return { cagr: null, absolute: s > 0 ? (e - s) / s * 100 : null };
  return { cagr: (Math.pow(e / s, 1 / y) - 1) * 100, absolute: (e - s) / s * 100 };
}
/* Years between two ISO dates (365-day year, as XIRR uses). */
export const yearsBetween = (a, b) => (new Date(b) - new Date(a)) / 864e5 / 365;

/* XIRR for dated cash flows: [{ date: 'YYYY-MM-DD', amount }] (money you put in is negative, money you get back is positive).
   Solved by bisection, so it is slow-but-safe and never diverges. Returns % or null when no answer exists. */
export function xirr(flows) {
  const f = flows.filter(x => x.date && Number.isFinite(+x.amount) && +x.amount !== 0).map(x => ({ t: new Date(x.date).getTime(), a: +x.amount })).filter(x => !isNaN(x.t));
  if (f.length < 2 || !f.some(x => x.a < 0) || !f.some(x => x.a > 0)) return null;
  const t0 = Math.min(...f.map(x => x.t)), npv = r => f.reduce((s, x) => s + x.a / Math.pow(1 + r, (x.t - t0) / 864e5 / 365), 0);
  let lo = -0.9999, hi = 100, flo = npv(lo), fhi = npv(hi);
  if (flo * fhi > 0) return null;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2, fm = npv(mid); if (Math.abs(fm) < 1e-7) return mid * 100; if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; } }
  return (lo + hi) / 2 * 100;
}

/* ------------------------------------------------------------------ PPF and Sukanya Samriddhi (monthly lowest-balance method) */
/* Interest is worked out every month on the balance after deposits made by the 5th, and added once a year on 31 March.
   depositFor(year, month) gives the amount deposited (year starts at 1, month 0 = April). late = deposits made after the 5th (earn from next month). */
function schemeRun({ depositFor, rate, years, opening = 0, late = false }) {
  const rows = []; let bal = opening, inv = 0, int = 0;
  for (let y = 1; y <= years; y++) {
    let accr = 0, dep = 0;
    for (let m = 0; m < 12; m++) {
      const d = depositFor(y, m);
      if (late) { accr += bal * rate / 1200; bal += d; } else { bal += d; accr += bal * rate / 1200; }
      dep += d;
    }
    bal += accr; inv += dep; int += accr;
    rows.push({ year: y, deposit: dep, interest: accr, balance: bal, invested: inv });
  }
  return { value: bal, invested: inv, interest: int, rows };
}

/* PPF: 15 years (can be extended in 5-year blocks, so any length from 15 is accepted). mode 'yearly' = one deposit in April, 'monthly' = same amount every month. */
export function ppf({ amount = 150000, mode = 'yearly', rate = RATES.ppf, years = 15, late = false }) {
  const yearly = Math.min(RATES.ppfCap, mode === 'monthly' ? pos(amount) * 12 : pos(amount)), per = mode === 'monthly' ? yearly / 12 : yearly;
  const r = schemeRun({ depositFor: (_, m) => (mode === 'monthly' ? per : (m === 0 ? per : 0)), rate: n0(rate), years: Math.max(1, Math.round(n0(years))), late });
  return { ...r, yearly, capped: (mode === 'monthly' ? pos(amount) * 12 : pos(amount)) > RATES.ppfCap };
}

/* Sukanya Samriddhi: deposits for 15 years, account matures 21 years after opening; interest keeps accruing in years 16 to 21. */
export function ssy({ amount = 150000, mode = 'yearly', rate = RATES.ssy, girlAge = 1 }) {
  const raw = mode === 'monthly' ? pos(amount) * 12 : pos(amount), yearly = Math.min(RATES.ppfCap, raw), per = mode === 'monthly' ? yearly / 12 : yearly;
  const r = schemeRun({ depositFor: (y, m) => (y > 15 ? 0 : mode === 'monthly' ? per : (m === 0 ? per : 0)), rate: n0(rate), years: 21 });
  return { ...r, yearly, capped: raw > RATES.ppfCap, tooLow: yearly < RATES.ssyMin, maturityAge: n0(girlAge) + 21, depositEndAge: n0(girlAge) + 15 };
}

/* ------------------------------------------------------------------ NPS */
export function nps({ monthly = 0, age = 30, retireAge = 60, ret = 10, stepUp = 0, existing = 0, annuityPct = 40, annuityRate = 6 }) {
  const years = Math.max(0, n0(retireAge) - n0(age)), plan = sipPlan({ monthly, rate: ret, years, stepUp }), grown = pos(existing) * Math.pow(1 + n0(ret) / 1200, Math.round(years * 12));
  const corpus = plan.value + grown, a = Math.min(100, Math.max(0, n0(annuityPct))) / 100, annuity = corpus * a, lump = corpus - annuity;
  return { corpus, invested: plan.invested + pos(existing), gain: corpus - plan.invested - pos(existing), lump, annuity, pension: annuity * n0(annuityRate) / 1200, years, rows: plan.rows };
}

/* ------------------------------------------------------------------ Income tax (FY 2026-27, resident individual under 60 unless age given) */
export const SLAB_NEW = [[4e5, 0], [8e5, .05], [12e5, .10], [16e5, .15], [20e5, .20], [24e5, .25], [Infinity, .30]];
export const slabsOld = age => age === '80' ? [[5e5, 0], [1e6, .2], [Infinity, .3]] : age === '60' ? [[3e5, 0], [5e5, .05], [1e6, .2], [Infinity, .3]] : [[2.5e5, 0], [5e5, .05], [1e6, .2], [Infinity, .3]];
export const slabTax = (inc, slabs) => { let t = 0, prev = 0; for (const [lim, r] of slabs) { if (inc > prev) t += (Math.min(inc, lim) - prev) * r; prev = lim; } return t; };
function surchargeOf(inc, base, taxFn, isNew) {
  const tiers = isNew ? [[2e7, .25], [1e7, .15], [5e6, .10]] : [[5e7, .37], [2e7, .25], [1e7, .15], [5e6, .10]];
  const rateFor = x => { for (const [T, r] of tiers) if (x > T) return r; return 0; };
  const r = rateFor(inc); if (!r) return 0;
  const T = tiers.find(([t]) => inc > t)[0], sur = base * r, atT = taxFn(T), relief = Math.max(0, base + sur - (atT + atT * rateFor(T)) - (inc - T));
  return Math.max(0, sur - relief);
}
export function incomeTax(taxable, regime = 'new', age = '0') {
  const x = pos(taxable), isNew = regime === 'new', slabs = isNew ? SLAB_NEW : slabsOld(age);
  const fn = v => { let t = slabTax(v, slabs); if (isNew) t = v <= 12e5 ? Math.max(0, t - 6e4) : Math.min(t, v - 12e5); else if (v <= 5e5) t = Math.max(0, t - 12500); return t; };
  const base = fn(x), sur = surchargeOf(x, base, fn, isNew), cess = (base + sur) * RATES.cess / 100;
  return { base, sur, cess, total: base + sur + cess };
}

/* ------------------------------------------------------------------ Salary / CTC to in-hand */
export function ctcToInHand({ ctc = 0, basicPct = 40, hraPct = 50, pfCapped = false, gratuity = true, bonus = 0, pt = 2400, regime = 'new', rent = 0, metro = true, c80 = 0, d80 = 0, otherDed = 0, age = '0' }) {
  const C = pos(ctc), basic = C * n0(basicPct) / 100, hra = basic * n0(hraPct) / 100;
  const pfBase = pfCapped ? Math.min(basic / 12, RATES.epfWageCeiling) * 12 : basic, erPf = pfBase * 0.12, eePf = pfBase * 0.12, grat = gratuity ? basic * 15 / 26 / 12 : 0, bon = pos(bonus);
  const special = C - basic - hra - erPf - grat - bon, gross = basic + hra + Math.max(0, special) + bon;
  const hraEx = regime === 'old' ? Math.max(0, Math.min(hra, pos(rent) * 12 - 0.1 * basic, basic * (metro ? 0.5 : 0.4))) : 0;
  let taxable, ded = 0;
  if (regime === 'new') taxable = gross - RATES.stdDedNew;
  else { ded = RATES.stdDedOld + hraEx + Math.min(150000, eePf + pos(c80)) + Math.min(100000, pos(d80)) + pos(otherDed) + pos(pt); taxable = gross - ded; }
  const tax = incomeTax(Math.max(0, taxable), regime, age), net = gross - eePf - pos(pt) - tax.total;
  return { basic, hra, erPf, eePf, grat, bonus: bon, special, gross, hraEx, taxable: Math.max(0, taxable), tax, pt: pos(pt), net, monthly: net / 12, negative: special < 0, deducted: gross - net };
}

/* ------------------------------------------------------------------ Capital gains tax */
/* Financial-year start of an ISO date: 2024-03-31 -> 2023, 2024-04-01 -> 2024. */
export const fyStart = iso => { const d = new Date(iso); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };
export const ciiFor = iso => { const y = fyStart(iso); return { value: CII[Math.min(y, LAST_CII_YEAR)], assumed: y > LAST_CII_YEAR, before: y < 2001 }; };
/* True when `sold` falls after `bought` plus `months` calendar months (the "more than N months" test). */
export function heldMoreThan(bought, sold, months) { const d = new Date(bought); if (isNaN(d)) return false; d.setMonth(d.getMonth() + months); return new Date(sold) > d; }

const withCess = t => t * (1 + RATES.cess / 100);

/* asset: 'equity' (listed shares / equity funds), 'debt' (debt mutual funds), 'property', 'other' (gold, unlisted shares, etc.)
   slab = your marginal income-tax rate in % (used when the gain is taxed at slab rates).
   otherLtcg = equity LTCG already booked this year (uses up the ₹1.25 lakh exemption). */
export function capitalGains({ asset = 'equity', buy = 0, sell = 0, expenses = 0, bought, sold, slab = 30, otherLtcg = 0, ciiBuy, ciiSell }) {
  const cost = pos(buy), sale = pos(sell), exp = pos(expenses), s = n0(slab), out = { asset, notes: [] };
  if (!bought || !sold || new Date(sold) < new Date(bought)) return { ...out, error: 'Sale date must be on or after the purchase date.' };
  const preApr23 = new Date(bought) < new Date('2023-04-01'), pre24 = new Date(bought) < new Date('2024-07-23');
  const months = asset === 'equity' ? 12 : 24;
  let long = heldMoreThan(bought, sold, months), gain = sale - exp - cost, taxable = gain, rate, tax, label, method;
  if (asset === 'debt') {
    if (!preApr23) { long = false; out.notes.push('Debt funds bought on or after 1 April 2023 are taxed at your slab rate, however long you hold them.'); }
  }
  out.long = long; out.gain = gain; out.held = { months, long };
  if (gain <= 0) { return { ...out, taxable: 0, tax: 0, total: 0, rateLabel: 'No tax on a loss', loss: -gain, notes: [...out.notes, 'A capital loss can be set off against other gains and carried forward for 8 years if you file your return on time.'] }; }
  if (asset === 'equity') {
    if (long) { const ex = Math.max(0, RATES.ltcgEquityExempt - pos(otherLtcg)), ex2 = Math.min(ex, gain); taxable = gain - ex2; tax = taxable * RATES.ltcgEquity / 100; label = `Long term: ${RATES.ltcgEquity}% above ₹1.25 lakh`; out.exempt = ex2; method = 'ltcg'; }
    else { tax = gain * RATES.stcgEquity / 100; label = `Short term: ${RATES.stcgEquity}%`; method = 'stcg'; }
  } else if (asset === 'property') {
    if (!long) { tax = gain * s / 100; label = `Short term: your slab rate (${s}%)`; method = 'slab'; }
    else {
      const flat = gain * RATES.ltcgOther / 100; method = 'ltcg'; tax = flat; label = `Long term: ${RATES.ltcgOther}% without indexation`;
      const cb = n0(ciiBuy), cs = n0(ciiSell);
      if (pre24 && cb > 0 && cs > 0) {   // choice for resident individuals / HUF on property bought before 23 July 2024
        const indexed = cost * cs / cb, g2 = sale - exp - indexed, t2 = Math.max(0, g2) * 20 / 100; out.indexed = { cost: indexed, gain: g2, tax: t2 };
        if (t2 < flat) { tax = t2; taxable = Math.max(0, g2); label = '20% with indexation (lower than 12.5% without)'; out.chose = 'indexed'; } else out.chose = 'flat';
        out.flatTax = flat;
        out.notes.push('Property bought before 23 July 2024: resident individuals and HUFs may pay 20% with indexation or 12.5% without it. The lower tax is shown.');
      }
    }
  } else if (asset === 'debt') {
    if (long) { tax = gain * RATES.ltcgOther / 100; label = `Long term: ${RATES.ltcgOther}% without indexation`; method = 'ltcg'; } else { tax = gain * s / 100; label = `Taxed at your slab rate (${s}%)`; method = 'slab'; }
  } else {
    if (long) { tax = gain * RATES.ltcgOther / 100; label = `Long term: ${RATES.ltcgOther}% without indexation`; method = 'ltcg'; } else { tax = gain * s / 100; label = `Short term: your slab rate (${s}%)`; method = 'slab'; }
  }
  const total = withCess(tax);
  return { ...out, taxable, tax, cess: total - tax, total, rateLabel: label, method, net: sale - exp - total, effective: sale > 0 ? total / gain * 100 : 0, preApr23, pre24 };
}

/* ------------------------------------------------------------------ Loans */
export const emiOf = (p, annualRate, months) => {
  const P = pos(p), n = Math.round(pos(months)), m = n0(annualRate) / 1200;
  if (!P || !n) return 0;
  return m ? P * m * Math.pow(1 + m, n) / (Math.pow(1 + m, n) - 1) : P / n;
};
/* Loan you can afford for a given EMI */
export const loanFromEmi = (emi, annualRate, months) => {
  const n = Math.round(pos(months)), m = n0(annualRate) / 1200;
  if (!n) return 0;
  return m ? pos(emi) * (Math.pow(1 + m, n) - 1) / (m * Math.pow(1 + m, n)) : pos(emi) * n;
};
/* RBI loan-to-value limits for home loans (individual borrowers) */
export const ltvLimit = cost => (cost <= 3e6 ? 90 : cost <= 7.5e6 ? 80 : 75);

export function homeLoanEligibility({ income = 0, coIncome = 0, emis = 0, rate = 8.5, years = 20, foir = 50, cost = 0 }) {
  const monthly = pos(income) + pos(coIncome), maxEmi = Math.max(0, monthly * n0(foir) / 100 - pos(emis)), eligible = loanFromEmi(maxEmi, rate, years * 12);
  const ltv = cost > 0 ? ltvLimit(cost) : null, ltvCap = cost > 0 ? cost * ltv / 100 : null, loan = ltvCap !== null ? Math.min(eligible, ltvCap) : eligible;
  const emi = emiOf(loan, rate, years * 12);
  return { monthly, maxEmi, eligible, ltv, ltvCap, loan, emi, downPayment: cost > 0 ? Math.max(0, cost - loan) : null, limitedBy: ltvCap !== null && ltvCap < eligible ? 'ltv' : 'income', ratio: monthly ? (emi + pos(emis)) / monthly * 100 : 0 };
}

/* Compare loans. feePct = processing fee (GST 18% is added on it). */
export function compareLoans(loans) {
  const res = loans.map(l => {
    const months = Math.round(pos(l.years) * 12), emi = emiOf(l.amount, l.rate, months), total = emi * months, interest = total - pos(l.amount), fee = pos(l.amount) * n0(l.feePct) / 100 * 1.18;
    return { ...l, emi, interest, fee, total, cost: interest + fee, months };
  });
  const valid = res.filter(r => r.amount > 0 && r.months > 0), best = valid.length ? valid.reduce((a, b) => (b.cost < a.cost ? b : a)) : null;
  return { loans: res, best };
}

/* ------------------------------------------------------------------ Credit card interest */
/* mode 'min'  : pay only the minimum due every month (minPct % of balance, at least minFloor)
   mode 'fixed': pay a fixed amount every month
   monthly interest = apr / 12 on the outstanding balance, GST 18% on the interest (optional). Stops at 600 months. */
export function creditCard({ balance = 0, apr = 42, mode = 'min', minPct = 5, minFloor = 200, fixed = 0, gst = true }) {
  const mr = n0(apr) / 1200, rows = []; let bal = pos(balance), paid = 0, int = 0, m = 0;
  if (mode === 'fixed' && pos(fixed) <= bal * mr) return { never: true, monthlyInterest: bal * mr, rows, months: 0, interest: 0, paid: 0 };
  while (bal > 0.5 && m < 600) {
    m++; const i = bal * mr, charge = i * (gst ? 1.18 : 1); int += charge; bal += charge;
    let pay = mode === 'fixed' ? pos(fixed) : Math.max(bal * n0(minPct) / 100, pos(minFloor)); pay = Math.min(pay, bal); bal -= pay; paid += pay;
    if (m <= 360 || bal <= 0.5) rows.push({ month: m, interest: charge, payment: pay, balance: Math.max(0, bal) });
  }
  return { months: m, interest: int, paid, never: bal > 0.5, rows, total: paid, principal: pos(balance), monthlyInterest: pos(balance) * mr, hit600: m >= 600 && bal > 0.5 };
}
/* Interest for carrying an unpaid amount for some days (daily rate = apr/365). */
export const carryCost = (amount, apr, days, gst = true) => pos(amount) * n0(apr) / 36500 * pos(days) * (gst ? 1.18 : 1);

/* ------------------------------------------------------------------ Retirement / FIRE */
/* Corpus needed so that withdrawals (rising with inflation) last until `lifeExp`, with the money earning rPost meanwhile. */
export function corpusToLast({ expenseAtRetire, rPost, inflation, years }) {
  // Spending for year y is taken at the start of that year. Work backwards, discounting one year per step,
  // then grow once more because the first withdrawal happens on day one.
  let c = 0; const n = Math.max(0, Math.round(years));
  for (let y = n - 1; y >= 0; y--) c = (c + expenseAtRetire * Math.pow(1 + inflation / 100, y)) / (1 + rPost / 100);
  return c * (1 + rPost / 100);
}
export function fire({ age = 30, retireAge = 45, lifeExp = 85, expense = 50000, inflation = 6, savings = 0, sip = 0, stepUp = 0, rPre = 12, rPost = 8, swr = 3.5 }) {
  const toRet = Math.max(0, n0(retireAge) - n0(age)), after = Math.max(0, n0(lifeExp) - n0(retireAge)), infl = n0(inflation) / 100;
  const annualAtRetire = pos(expense) * 12 * Math.pow(1 + infl, toRet);
  const byRule = n0(swr) > 0 ? annualAtRetire / (n0(swr) / 100) : 0;
  const lasts = corpusToLast({ expenseAtRetire: annualAtRetire, rPost: n0(rPost), inflation: n0(inflation), years: after });
  const target = Math.max(byRule, lasts);
  const proj = months => { const p = sipPlan({ monthly: sip, rate: rPre, years: months / 12, stepUp }); return p.value + pos(savings) * Math.pow(1 + n0(rPre) / 1200, months); };
  const projected = proj(Math.round(toRet * 12));
  const unit = sipPlan({ monthly: 1, rate: rPre, years: toRet, stepUp }).value, gap = Math.max(0, target - pos(savings) * Math.pow(1 + n0(rPre) / 1200, Math.round(toRet * 12)));
  const needSip = unit > 0 ? gap / unit : null;
  /* earliest age at which the current plan is enough */
  let earliest = null;
  for (let ra = Math.floor(n0(age)) + 1; ra <= Math.min(75, n0(lifeExp) - 1); ra++) {
    const t = ra - n0(age), ann = pos(expense) * 12 * Math.pow(1 + infl, t);
    const need = Math.max(n0(swr) > 0 ? ann / (n0(swr) / 100) : 0, corpusToLast({ expenseAtRetire: ann, rPost: n0(rPost), inflation: n0(inflation), years: n0(lifeExp) - ra }));
    if (proj(Math.round(t * 12)) >= need) { earliest = ra; break; }
  }
  return { annualAtRetire, monthlyAtRetire: annualAtRetire / 12, byRule, lasts, target, projected, shortfall: Math.max(0, target - projected), onTrack: projected >= target, needSip, earliest, toRet, after, realProjected: projected / Math.pow(1 + infl, toRet) };
}

/* ------------------------------------------------------------------ Currency and metals */
/* usdRates: { INR: 83.5, EUR: 0.92, ... } (units of each currency per 1 USD) */
export const convert = (amount, from, to, usdRates) => {
  const a = usdRates[from], b = usdRates[to];
  return a > 0 && b > 0 ? pos(amount) / a * b : null;
};
export const TROY_OZ_G = 31.1034768;
/* usdPerOz: international price, usdInr: rate, duty %, gst %: Indian import duty and GST (both editable, they change with the Budget).
   purity: fraction of pure metal (24K = 0.999 gold, 22K = 0.916, 18K = 0.75, silver 0.999). */
export function metalPerGram({ usdPerOz, usdInr, duty = 6, gst = 3, purity = 1 }) {
  const base = usdPerOz * usdInr / TROY_OZ_G * purity;
  return { base, withDuty: base * (1 + n0(duty) / 100), final: base * (1 + n0(duty) / 100) * (1 + n0(gst) / 100) };
}
export const GOLD_KARATS = [['24K', 0.999], ['22K', 22 / 24], ['18K', 0.75]];

/* ------------------------------------------------------------------ Parse pasted investments for XIRR */
/* One investment per line: "date amount" (or comma / tab separated). Dates: 2024-01-05, 05-01-2024 or 05/01/2024 (day first).
   Returns { flows: [{ date, amount }], bad: [line numbers that could not be read] }. */
export function parseFlows(text) {
  const flows = [], bad = [];
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    const l = line.trim(); if (!l) return;
    const m = l.match(/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})[\s,;\t]+(-?[\d,]+(?:\.\d+)?)$/);
    if (!m) { bad.push(i + 1); return; }
    let d = m[1]; const p = d.split(/[-/.]/);
    if (p[0].length !== 4) d = `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`; else d = `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
    const t = new Date(d), amount = +m[2].replace(/,/g, '');
    if (isNaN(t) || t.toISOString().slice(0, 10) !== d || !amount) { bad.push(i + 1); return; }
    flows.push({ date: d, amount });
  });
  return { flows, bad };
}
