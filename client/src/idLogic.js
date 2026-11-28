/* Aadhaar masking boxes and PAN / GSTIN / IFSC / Aadhaar format validators. Pure functions: no React, no DOM.
   Validators check the FORMAT and checksum only. They cannot tell whether a number was actually issued. */

/* ---------- Aadhaar (Verhoeff checksum) ---------- */
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export const verhoeff = digits => { let c = 0; [...String(digits)].reverse().forEach((ch, i) => { c = D[c][P[i % 8][+ch]]; }); return c === 0; };

/* OCR words [{ text, bbox:{x0,y0,x1,y1} }] -> boxes {x,y,w,h,valid} covering the FIRST 8 DIGITS of every 12-digit number.
   Handles "1234 5678 9012" as three words, or one 12-digit word. Digits 9-12 stay visible. */
export function aadhaarBoxes(words, pad = 4) {
  const W = words.map(w => ({ raw: (w.text || '').replace(/[^0-9A-Za-z]/g, ''), b: w.bbox })).filter(w => /^\d{1,12}$/.test(w.raw) && w.b);
  const sameLine = (a, b) => { const h = a.b.y1 - a.b.y0, d = b.b.x0 - a.b.x1; return Math.abs((a.b.y0 + a.b.y1) / 2 - (b.b.y0 + b.b.y1) / 2) < h * 0.6 && d > -h && d < h * 4; };
  const out = [];
  for (let i = 0; i < W.length; i++) {
    let n = 0, j = i;
    while (j < W.length && n < 12 && (j === i || sameLine(W[j - 1], W[j]))) { n += W[j].raw.length; j++; }
    if (n !== 12) continue;
    let d0 = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let k = i; k < j; k++) {
      const w = W[k], a = d0, len = w.raw.length; d0 += len;
      if (a >= 8) break;
      const bx1 = a + len <= 8 ? w.b.x1 : w.b.x0 + (w.b.x1 - w.b.x0) * (8 - a) / len;
      x0 = Math.min(x0, w.b.x0); y0 = Math.min(y0, w.b.y0); x1 = Math.max(x1, bx1); y1 = Math.max(y1, w.b.y1);
    }
    out.push({ x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2, valid: verhoeff(W.slice(i, j).map(w => w.raw).join('')) });
    i = j - 1;
  }
  return out;
}
export const FIRST8 = /\b\d{4}\s?\d{4}(?=\s?\d{4}\b)/g;            // for the PDF text layer (matches only the first 8 digits)

/* ---------- Validators ---------- */
const PAN_TYPE = { P: 'Individual', C: 'Company', H: 'Hindu Undivided Family', F: 'Firm / LLP', A: 'Association of Persons', T: 'Trust', B: 'Body of Individuals', L: 'Local Authority', J: 'Artificial Juridical Person', G: 'Government' };
const STATES = { '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 26: 'Dadra & Nagar Haveli and Daman & Diu', 27: 'Maharashtra', 28: 'Andhra Pradesh (old)', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman & Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other Territory', 99: 'Centre Jurisdiction' };
const BANKS = { SBIN: 'State Bank of India', HDFC: 'HDFC Bank', ICIC: 'ICICI Bank', UTIB: 'Axis Bank', PUNB: 'Punjab National Bank', BARB: 'Bank of Baroda', CNRB: 'Canara Bank', KKBK: 'Kotak Mahindra Bank', IDIB: 'Indian Bank', UBIN: 'Union Bank of India', BKID: 'Bank of India', IOBA: 'Indian Overseas Bank', YESB: 'Yes Bank', INDB: 'IndusInd Bank', IDFB: 'IDFC First Bank', FDRL: 'Federal Bank', MAHB: 'Bank of Maharashtra', CBIN: 'Central Bank of India', SIBL: 'South Indian Bank', KARB: 'Karnataka Bank', UCBA: 'UCO Bank', PSIB: 'Punjab & Sind Bank', RATN: 'RBL Bank', AUBL: 'AU Small Finance Bank', GSCB: 'Gujarat State Co-operative Bank' };
const A36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const gstCheckChar = s14 => { let sum = 0; for (let i = 0; i < 14; i++) { const v = A36.indexOf(s14[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + v % 36; } return A36[(36 - sum % 36) % 36]; };
export const clean = s => String(s).toUpperCase().replace(/[\s-]/g, '');
const bad = msg => ({ ok: false, msg }), good = (msg, info = '') => ({ ok: true, msg, info });

export function validatePan(raw) {
  const s = clean(raw);
  if (s.length !== 10) return bad(`A PAN has 10 characters, this has ${s.length}.`);
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(s)) return bad('PAN format is 5 letters, 4 digits, 1 letter (like ABCDE1234F).');
  if (!PAN_TYPE[s[3]]) return bad(`The 4th letter must be one of ${Object.keys(PAN_TYPE).join(', ')}.`);
  return good('Valid PAN format.', `${PAN_TYPE[s[3]]}${s[3] === 'P' ? ` · surname starts with ${s[4]}` : ` · name starts with ${s[4]}`}`);
}
export function validateGstin(raw) {
  const s = clean(raw);
  if (s.length !== 15) return bad(`A GSTIN has 15 characters, this has ${s.length}.`);
  const m = /^(\d{2})([A-Z]{5}\d{4}[A-Z])([1-9A-Z])Z([0-9A-Z])$/.exec(s);
  if (!m) return bad('GSTIN format is 2 digits (state), the 10-character PAN, 1 entity digit/letter, the letter Z, and 1 check character.');
  if (!STATES[m[1]]) return bad(`State code ${m[1]} does not exist.`);
  const pan = validatePan(m[2]); if (!pan.ok) return bad('The PAN inside the GSTIN is not valid: ' + pan.msg);
  const c = gstCheckChar(s.slice(0, 14)); if (c !== m[4]) return bad(`The check character should be ${c}, not ${m[4]}. There is probably a typing mistake.`);
  return good('Valid GSTIN format and checksum.', `${STATES[m[1]]} · PAN ${m[2]} · ${pan.info} · registration no. ${m[3]} for this PAN in the state`);
}
export function validateIfsc(raw) {
  const s = clean(raw);
  if (s.length !== 11) return bad(`An IFSC has 11 characters, this has ${s.length}.`);
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(s)) return bad('IFSC format is 4 letters (bank), the digit 0, then 6 letters or digits (branch).');
  return good('Valid IFSC format.', `${BANKS[s.slice(0, 4)] || 'Bank code ' + s.slice(0, 4)} · branch code ${s.slice(5)}`);
}
export function validateAadhaar(raw) {
  const s = clean(raw);
  if (!/^\d{12}$/.test(s)) return bad('An Aadhaar number has exactly 12 digits.');
  if (/^[01]/.test(s)) return bad('An Aadhaar number never starts with 0 or 1.');
  return verhoeff(s) ? good('Valid Aadhaar format and checksum.') : bad('The checksum does not match. There is probably a typing mistake.');
}

export const detectType = raw => { const s = clean(raw); return /^\d{12}$/.test(s) ? 'Aadhaar' : s.length === 10 ? 'PAN' : s.length === 15 ? 'GSTIN' : s.length === 11 ? 'IFSC' : null; };
const RUN = { Aadhaar: validateAadhaar, PAN: validatePan, GSTIN: validateGstin, IFSC: validateIfsc };
export function check(line) {
  const type = detectType(line);
  return type ? { value: clean(line), type, ...RUN[type](line) } : { value: String(line).trim(), type: '?', ...bad('Could not tell the type. PAN has 10 characters, IFSC 11, GSTIN 15 and Aadhaar 12 digits.') };
}
