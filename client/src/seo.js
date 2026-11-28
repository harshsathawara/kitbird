import { useEffect } from 'react';
import { SITE } from './site.js';

const base = () => SITE.url || location.origin;

function setMeta(sel, attr, key, value) {
  let el = document.head.querySelector(sel);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
}

/* Keeps title, description, canonical, social tags and JSON-LD in step with the current page.
   The same tags are also written into the HTML at build time (scripts/prerender.mjs) so crawlers and
   WhatsApp/Facebook link previews see them without running JavaScript. */
export function useSeo({ title, description, path = '/', jsonLd }) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : '';
  useEffect(() => {
    const url = base() + path;
    document.title = title;
    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', url);
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = url;
    let s = document.getElementById('ld-json');
    if (ld) {
      if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'ld-json'; document.head.appendChild(s); }
      s.textContent = ld;
    } else if (s) s.remove();
  }, [title, description, path, ld]);
}
