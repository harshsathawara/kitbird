/* Salary-related maths: HRA exemption, gratuity and EPF projection. Pure functions: no React, no DOM. */

/* HRA exemption (old tax regime): the least of (a) HRA received, (b) rent paid minus 10% of basic + DA, (c) 50% (metro) or 40% of basic + DA.
   Use the same period (month or year) for every input. */
export function hraExemption({ basic = 0, da = 0, hra = 0, rent = 0, metro = false }) {
  const wage = basic + da, a = hra, b = Math.max(0, rent - 0.1 * wage), c = wage * (metro ? 0.5 : 0.4), exempt = Math.max(0, Math.min(a, b, c));
  return { a, b, c, exempt, taxable: Math.max(0, hra - exempt) };
}

export const GRATUITY_CAP = 2000000;
/* Gratuity. Covered by the Act: wage x 15/26 x years, where more than 6 months in the last year counts as a full year.
   Not covered: wage x 15/30 x completed years. `wage` is the last drawn monthly basic + DA. */
export function gratuity({ wage = 0, years = 0, months = 0, covered = true }) {
  const yrs = covered ? years + (months > 6 ? 1 : 0) : years, amount = wage * (covered ? 15 / 26 : 15 / 30) * yrs;
  return { yrs, amount, payable: Math.min(amount, GRATUITY_CAP), capped: amount > GRATUITY_CAP, eligible: years + months / 12 >= 5 };
}

/* EPF projection. Employee pays 12% of wage; the employer's 12% goes partly to EPS (8.33% of wage, wage capped at 15,000) and the rest to EPF.
   Interest is worked out on each month's running balance and added at the end of the year, as EPFO does. */
export function epfProject({ wage = 0, growth = 5, age = 30, retireAge = 58, balance = 0, rate = 8.25, vpf = 0 }) {
  const years = Math.max(0, Math.round(retireAge - age)), rows = []; let bal = balance, w = wage, emp = 0, er = 0, int = 0;
  for (let y = 1; y <= years; y++) {
    const eps = 0.0833 * Math.min(w, 15000), e = w * (0.12 + vpf / 100), r = Math.max(0, w * 0.12 - eps); let accr = 0;
    for (let m = 0; m < 12; m++) { bal += e + r; accr += bal * rate / 1200; }
    bal += accr; emp += e * 12; er += r * 12; int += accr;
    rows.push({ year: y, age: Math.round(age) + y, emp: e * 12, er: r * 12, interest: accr, balance: bal });
    w *= 1 + growth / 100;
  }
  return { rows, balance: bal, emp, er, interest: int, opening: balance, monthlyEmp: wage * (0.12 + vpf / 100), monthlyEr: Math.max(0, wage * 0.12 - 0.0833 * Math.min(wage, 15000)), monthlyEps: 0.0833 * Math.min(wage, 15000) };
}
