import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSeo } from './seo.js';
import { SITE } from './site.js';

export function Feedback() {
  const [m, setM] = useState(''), [em, setEm] = useState(''), [ok, setOk] = useState(false), [err, setErr] = useState('');
  const send = async () => {
    setErr('');
    try {
      const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: m, email: em.trim() }) });
      if (!r.ok) throw new Error(r.status === 429 ? 'You have sent several messages already. Please try again later.' : 'Could not send right now. Please try again.');
      setOk(true); setM(''); setEm('');
    } catch (e) { setErr(e.message || 'Could not send right now.'); }
  };
  return (
    <div className="fb">
      <b>Need a tool we don’t have?</b>
      <textarea rows="2" value={m} onChange={e => { setM(e.target.value); setOk(false); }} placeholder="Describe the tool or the problem" />
      <input type="email" value={em} onChange={e => setEm(e.target.value)} placeholder="Your email (optional, only if you want a reply)" autoComplete="email" />
      <div><button disabled={!m.trim()} onClick={send}>Send request</button> {ok && <span className="ok">Request sent. Thank you.</span>}{err && <span className="notice">{err}</span>}</div>
    </div>
  );
}

function Doc({ title, intro, children }) {
  const { pathname } = useLocation();
  useSeo({ title: `${title} | ${SITE.name}`, description: intro || `${title} for ${SITE.name}.`, path: pathname });
  useEffect(() => { window.scrollTo(0, 0); }, [title]);
  return (
    <article className="doc">
      <div className="crumb"><Link to="/">All tools</Link> / {title}</div>
      <h1>{title}</h1>
      {intro && <p className="lead">{intro}</p>}
      {children}
    </article>
  );
}

export function About({ count }) {
  return (
    <Doc title="About" intro={`${SITE.name} is a collection of ${count} free tools for the small jobs that eat up your day: shrinking a PDF for an upload form, resizing a photo for an exam, working out an EMI.`}>
      <h2>Why it exists</h2>
      <p>Most online tools make you upload your documents to someone else’s server. For Aadhaar copies, bank statements and exam photos, that is a poor trade. {SITE.name} does the work inside your browser, so your files stay on your device.</p>
      <h2>What you get</h2>
      <ul>
        <li>PDF tools: merge, split, compress to a size, sign, watermark, page numbers, organize.</li>
        <li>Image tools: exam-size photo resizer, passport photo sheet, OCR in English, Hindi and Gujarati, background remover.</li>
        <li>Finance tools: EMI, SIP, GST, loan prepayment planner, GST invoice generator, number to words in lakh and crore.</li>
        <li>Everyday and developer tools: age, units, QR codes, word counter, JSON, text diff, Base64.</li>
      </ul>
      <h2>The maker</h2>
      <p>Designed and built by <b>{SITE.author}</b>, an independent full-stack developer building practical software for Indian users and small businesses.</p>
    </Doc>
  );
}

export function Privacy() {
  return (
    <Doc title="Privacy Policy" intro="Short version: your files never leave your device.">
      <h2>Your files</h2>
      <p>PDF, image and text tools run entirely in your browser. Files you open are not uploaded, stored or seen by us.</p>
      <h2>What we do collect</h2>
      <ul>
        <li>An anonymous counter of which tool was used and which partner links were clicked, with no personal details attached.</li>
        <li>Messages you choose to send through the “Need a tool we don’t have?” form.</li>
      </ul>
      <h2>On your device</h2>
      <p>Your theme choice, saved tools and recently used tools are stored in your browser’s local storage. Clearing site data removes them.</p>
      <h2>Advertising</h2>
      <p>We may show ads from Google AdSense. Google and its partners use cookies and similar technologies to serve ads, and, if you allow personalised ads, to base them on your earlier visits to this and other sites. If you choose “Basic ads only”, ads do not use your browsing history. You can change your choice at any time with the “Ad choices” link in the footer, and you can manage personalised ads in <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google’s ad settings</a>. Ads never see the files you open in a tool.</p>
      <h2>Affiliate links</h2>
      <p>Some pages link to partner websites, such as loan, investment or exam-preparation services. If you sign up through one of these links we may earn a commission, at no extra cost to you. These links are marked as partner links and do not change how any calculator or tool works. We record an anonymous count of clicks on them, with no personal details.</p>
      <h2>Third parties</h2>
      <p>Fonts are loaded from Google Fonts. The OCR and background remover tools download their language and model files the first time you use them.</p>
      <h2>Contact</h2>
      <p>Questions about this policy? {SITE.email ? <a href={`mailto:${SITE.email}`}>{SITE.email}</a> : <Link to="/contact">Use the contact page</Link>}.</p>
      <p className="muted">Last updated {new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}.</p>
    </Doc>
  );
}

export function Terms() {
  return (
    <Doc title="Terms of Use" intro="Plain-language terms for using the site.">
      <h2>Use of the tools</h2>
      <p>The tools are free to use for personal and business purposes. Please do not misuse them for anything unlawful.</p>
      <h2>No warranty</h2>
      <p>The tools are provided “as is”. Always check the output before you submit a form, send an invoice or rely on a calculation. Financial calculators give estimates and are not financial, tax or legal advice. Partner links point to third-party services that have their own terms, and we are not responsible for their products or advice.</p>
      <h2>Limitation of liability</h2>
      <p>To the extent permitted by law, {SITE.name} and its author are not liable for any loss arising from the use of the tools.</p>
      <h2>Changes</h2>
      <p>We may update tools and these terms from time to time. Continued use means you accept the current version.</p>
    </Doc>
  );
}

export function Contact() {
  return (
    <Doc title="Contact" intro="Found a bug, or want a new tool? Tell us.">
      {SITE.email && <p>Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>}
      <Feedback />
    </Doc>
  );
}
