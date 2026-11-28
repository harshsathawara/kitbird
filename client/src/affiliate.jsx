import { track } from './util.js';

/* Affiliate partners. Each link comes from .env (VITE_AFF_*), so you join a programme, paste the tracking link there,
   and the box appears. A partner with an empty link is never shown. Wording is deliberately plain: no promised returns,
   no pressure. Indian rules (ASCI) expect a clear disclosure of paid links, which the box shows. */
const E = import.meta.env;
export const PARTNERS = {
  loans: { url: E.VITE_AFF_LOANS, icon: '🏦', title: 'Compare loan offers', text: 'See interest rates and fees from several banks and lenders side by side before you apply.', cta: 'Compare loan offers' },
  cards: { url: E.VITE_AFF_CARDS, icon: '💳', title: 'Find a credit card that suits you', text: 'Compare cards by fees, rewards and eligibility, and pick one you can pay off in full.', cta: 'Compare credit cards' },
  invest: { url: E.VITE_AFF_INVEST, icon: '📈', title: 'Start investing online', text: 'Open a free account and start a SIP in mutual funds in minutes, with no paperwork.', cta: 'Open a free account', risk: true },
  tax: { url: E.VITE_AFF_TAX, icon: '🧾', title: 'File taxes or GST with expert help', text: 'Get your ITR or GST returns prepared and checked by professionals.', cta: 'See filing options' },
  insurance: { url: E.VITE_AFF_INSURANCE, icon: '🛡', title: 'Compare term insurance', text: 'Check cover amounts and premiums from different insurers before you decide.', cta: 'Compare term plans' },
  exam: { url: E.VITE_AFF_EXAM, icon: '🎓', title: 'Preparing for the exam?', text: 'Mock tests, notes and live classes for government and bank exams.', cta: 'Explore test series' },
  design: { url: E.VITE_AFF_DESIGN, icon: '🎨', title: 'Need more design tools?', text: 'Create posters, logos and social posts with ready-made templates.', cta: 'Try the design tool' },
};

/* Which partner boxes appear on which tool page (first two with a link are shown) */
const MAP = {
  loans: ['emi-calculator', 'loan-prepayment-planner', 'loan-comparison', 'home-loan-eligibility'],
  cards: ['credit-card-interest'],
  invest: ['sip-calculator', 'step-up-sip-calculator', 'lumpsum-calculator', 'swp-calculator', 'mutual-fund-cagr', 'retirement-fire-planner', 'ppf-calculator', 'nps-calculator', 'ssy-calculator', 'fd-rd-calculator', 'epf-calculator'],
  tax: ['income-tax-calculator', 'ctc-to-inhand-salary', 'hra-calculator', 'capital-gains-tax-calculator', 'gst-calculator', 'invoice-generator', 'gratuity-calculator'],
  insurance: ['retirement-fire-planner', 'home-loan-eligibility', 'ssy-calculator'],
  exam: ['exam-photo-signature', 'image-resizer'],
  design: ['photo-editor', 'color-picker', 'favicon-generator', 'signature-maker'],
};

export const offersFor = (path) => Object.keys(MAP).filter(k => MAP[k].includes(path) && PARTNERS[k].url).slice(0, 2);

export function AffiliateBox({ tool }) {
  const keys = offersFor(tool.path);
  if (!keys.length) return null;
  const finance = tool.cat === 'Finance';
  return (
    <section className="aff" aria-label="Partner offers">
      <div className="affh"><b>Recommended for you</b><small>Partner links</small></div>
      <div className="affg">
        {keys.map(k => { const p = PARTNERS[k]; return (
          <a key={k} className="affc" href={p.url} target="_blank" rel="sponsored nofollow noopener noreferrer" onClick={() => track(`aff:${k}:${tool.path}`.slice(0, 50))}>
            <span className="affi" aria-hidden="true">{p.icon}</span>
            <span className="afft"><b>{p.title}</b><span>{p.text}</span>{p.risk && <i>Mutual fund investments are subject to market risks.</i>}</span>
            <em>{p.cta} →</em>
          </a>); })}
      </div>
      <p className="affd">Disclosure: these are affiliate links. We may earn a commission if you sign up, at no extra cost to you. It never changes how our calculators work.{finance ? ' This is not financial, tax or legal advice.' : ''}</p>
    </section>
  );
}
