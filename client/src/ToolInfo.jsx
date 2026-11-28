import { CONTENT, genericFaq } from './seoShared.js';

/* Written copy under each tool: what it does, and common questions. Original text like this is what search engines
   (and AdSense reviewers) look for. Add or edit entries in CONTENT in seoShared.js. */
export function ToolInfo({ t, ad }) {
  const c = CONTENT[t.path], faq = (c && c.faq) || genericFaq(t);
  return (
    <section className="tinfo">
      {c && c.about && <><h2>About {t.title.replace(/\s*\(.*\)\s*$/, '')}</h2><p>{c.about}</p></>}
      {ad}
      <h2>Frequently asked questions</h2>
      {faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
  );
}
