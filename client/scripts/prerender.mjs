/* Runs after `vite build` (see the "build" script in package.json).

   Why: Kitbird is a single-page app, so every URL would otherwise ship the same <title> and description in its raw HTML.
   Google does run JavaScript, but WhatsApp, Facebook, X and many other crawlers do not, and link previews matter for sharing.
   This script writes one HTML file per page (dist/compress-pdf/index.html and so on) with that page's own title,
   description, canonical link, social tags, structured data and a plain-text fallback, then creates sitemap.xml,
   robots.txt and (when AdSense is configured) ads.txt. The React app still takes over in the browser as usual.

   Usage:  npm run build           (build + prerender)
           npm run seo:check       (only checks titles/descriptions; writes nothing) */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { CONTENT, BRAND, metaDesc, pageTitle, toolJsonLd, homeJsonLd, genericFaq } from '../src/seoShared.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const check = process.argv.includes('--check');
const env = loadEnv('production', root, 'VITE_');
const BASE = (env.VITE_SITE_URL || '').replace(/\/$/, '');
const TAGLINE = 'Free PDF, photo and finance tools that run on your device.';

/* ---- Read the tool list straight from App.jsx so there is only one list to maintain ---- */
const src = readFileSync(join(root, 'src/App.jsx'), 'utf8');
const un = (x) => x.replace(/\\'/g, "'");
const re = /path:\s*'([^']+)'.*?cat:\s*'([^']+)',\s*title:\s*'((?:[^'\\]|\\.)*)',\s*desc:\s*'((?:[^'\\]|\\.)*)'/g;
const TOOLS = [...src.matchAll(re)].map(m => ({ path: m[1], cat: m[2], title: un(m[3]), desc: un(m[4]) }));
if (TOOLS.length < 20) { console.error('Could not read the TOOLS list from src/App.jsx (found ' + TOOLS.length + ').'); process.exit(1); }

const PAGES = [
  { path: 'about', title: `About | ${BRAND}`, desc: `${BRAND} is a collection of free tools for PDFs, photos, money and text that run in your browser, so your files stay on your device.`, h1: 'About' },
  { path: 'privacy', title: `Privacy Policy | ${BRAND}`, desc: 'Your files never leave your device. How we count tool usage, show ads and use partner links.', h1: 'Privacy Policy' },
  { path: 'terms', title: `Terms of Use | ${BRAND}`, desc: `Plain-language terms for using ${BRAND}.`, h1: 'Terms of Use' },
  { path: 'contact', title: `Contact | ${BRAND}`, desc: 'Found a bug or want a new tool? Tell us.', h1: 'Contact' },
  { path: 'pdf-studio-guide', title: `PDF Studio Guide – How It Works | ${BRAND}`, desc: 'A step-by-step guide to merging, reordering, rotating and watermarking PDF pages in PDF Studio.', h1: 'PDF Studio Guide' },
];

/* ---- Check mode: report problems, write nothing ---- */
if (check) {
  let warn = 0; const seen = new Map();
  const say = (m) => { warn++; console.log('  - ' + m); };
  console.log(`Checking ${TOOLS.length} tools…`);
  for (const t of TOOLS) {
    const ti = pageTitle(t), d = metaDesc(t);
    if (ti.length > 68) say(`${t.path}: title is ${ti.length} characters (aim for 60 or fewer)`);
    if (d.length < 70 || d.length > 160) say(`${t.path}: description is ${d.length} characters (aim for 70 to 155)`);
    if (seen.has(d)) say(`${t.path}: same description as ${seen.get(d)}`); else seen.set(d, t.path);
  }
  const rich = TOOLS.filter(t => CONTENT[t.path]).length;
  console.log(`\n${rich} of ${TOOLS.length} tools have hand-written page copy (CONTENT in src/seoShared.js). The rest show a short generic FAQ.`);
  console.log(`Missing copy for: ${TOOLS.filter(t => !CONTENT[t.path]).map(t => t.path).slice(0, 12).join(', ')}…`);
  const bad = Object.keys(CONTENT).filter(k => !TOOLS.some(t => t.path === k));
  if (bad.length) say('CONTENT has entries with no matching tool: ' + bad.join(', '));
  console.log(warn ? `\n${warn} thing(s) to look at.` : '\nAll good.');
  process.exit(0);
}

if (!existsSync(join(dist, 'index.html'))) { console.error('dist/index.html not found. Run `vite build` first (npm run build does both).'); process.exit(1); }
if (!BASE) console.warn('\n! VITE_SITE_URL is not set. Canonical links and sitemap.xml need your real address. Set it in client/.env.production and build again.\n');

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (p) => BASE + p;

function page({ path, title, desc, ld, body, noindex }) {
  const url = abs(path === '' ? '/' : '/' + path);
  let h = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}" />`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}" />`)
    .replace(/<meta name="twitter:card"[^>]*>/, '<meta name="twitter:card" content="summary" />');
  const extra = [
    BASE && `<link rel="canonical" href="${esc(url)}" />`,
    BASE && `<meta property="og:url" content="${esc(url)}" />`,
    BASE && `<meta property="og:image" content="${esc(abs('/logo-512.png'))}" />`,
    `<meta name="twitter:title" content="${esc(title)}" /><meta name="twitter:description" content="${esc(desc)}" />`,
    noindex && '<meta name="robots" content="noindex" />',
    env.VITE_GSC_VERIFICATION && `<meta name="google-site-verification" content="${esc(env.VITE_GSC_VERIFICATION)}" />`,
    ld && BASE && `<script type="application/ld+json" id="ld-json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n');
  h = h.replace('</head>', extra + '\n</head>');
  /* Plain fallback inside #root. React replaces it the moment the app starts. */
  h = h.replace('<div id="root"></div>', `<div id="root"><div style="max-width:780px;margin:40px auto;padding:0 20px;font:16px/1.6 system-ui,sans-serif">${body}</div></div>`);
  return h;
}

const out = (rel, html) => { const f = join(dist, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); };

/* Home: a crawlable list of every tool, grouped by category */
const cats = [...new Set(TOOLS.map(t => t.cat))];
const homeBody = `<h1>${esc(BRAND)}: free PDF, photo and finance tools</h1><p>${esc(TAGLINE)} ${TOOLS.length} tools, no sign-up, your files never leave your device.</p>` +
  cats.map(c => `<h2>${esc(c)} tools</h2><ul>${TOOLS.filter(t => t.cat === c).map(t => `<li><a href="/${t.path}">${esc(t.title)}</a>: ${esc(t.desc)}</li>`).join('')}</ul>`).join('');
out('index.html', page({
  path: '', title: `${BRAND} – Free PDF, photo and finance tools that run on your device`,
  desc: `${TOOLS.length} free online tools: compress PDF to a size, resize photos for exam forms, passport photos, income tax, EMI, SIP and more. Files never leave your device.`,
  ld: homeJsonLd(BASE, TAGLINE), body: homeBody,
}));

for (const t of TOOLS) {
  const c = CONTENT[t.path], faq = (c && c.faq) || genericFaq(t);
  const body = `<p><a href="/">All tools</a> / <a href="/?c=${encodeURIComponent(t.cat)}">${esc(t.cat)}</a></p><h1>${esc(t.title)}</h1><p>${esc(t.desc)}</p>` +
    (c && c.about ? `<h2>About this tool</h2><p>${esc(c.about)}</p>` : '') +
    `<h2>Frequently asked questions</h2>` + faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('') +
    `<noscript><p>This tool needs JavaScript. It runs entirely in your browser, so your files are not uploaded.</p></noscript>`;
  out(`${t.path}/index.html`, page({ path: t.path, title: pageTitle(t), desc: metaDesc(t), ld: toolJsonLd(t, BASE), body }));
}
for (const p of PAGES) out(`${p.path}/index.html`, page({ path: p.path, title: p.title, desc: p.desc, body: `<p><a href="/">All tools</a></p><h1>${esc(p.h1)}</h1><p>${esc(p.desc)}</p>` }));
out('404.html', page({ path: '404', title: `Page not found | ${BRAND}`, desc: 'That page does not exist.', noindex: true, body: '<h1>Page not found</h1><p><a href="/">Browse all tools</a></p>' }));

/* sitemap, robots, ads.txt */
const today = new Date().toISOString().slice(0, 10);
if (BASE) {
  const urls = ['/', ...TOOLS.map(t => '/' + t.path), ...PAGES.filter(p => !['privacy', 'terms'].includes(p.path)).map(p => '/' + p.path)];
  writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map(u => `  <url><loc>${esc(abs(u))}</loc><lastmod>${today}</lastmod><changefreq>${u === '/' ? 'weekly' : 'monthly'}</changefreq><priority>${u === '/' ? '1.0' : '0.8'}</priority></url>`).join('\n') + '\n</urlset>\n');
}
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n${BASE ? `\nSitemap: ${abs('/sitemap.xml')}\n` : ''}`);
if (env.VITE_ADSENSE_CLIENT) writeFileSync(join(dist, 'ads.txt'), `google.com, ${env.VITE_ADSENSE_CLIENT.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`);

console.log(`Prerendered ${TOOLS.length + PAGES.length + 2} pages` + (BASE ? ', sitemap.xml' : '') + ', robots.txt' + (env.VITE_ADSENSE_CLIENT ? ', ads.txt' : '') + '.');
