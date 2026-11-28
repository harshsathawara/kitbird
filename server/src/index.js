import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.use(cors());
app.use(express.json());

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); res.status(500).json({ error: 'Server error' }); });

app.get('/api/health', wrap(async (_q, r) => { await pool.query('SELECT 1'); r.json({ ok: true }); }));

app.post('/api/usage', wrap(async (q, r) => {
  const tool = String(q.body.tool || '').slice(0, 50);
  if (!tool) return r.status(400).json({ error: 'tool required' });
  await pool.query('INSERT INTO tool_usage(tool) VALUES($1)', [tool]);
  r.json({ ok: true });
}));

app.get('/api/stats', wrap(async (_q, r) => {
  const { rows } = await pool.query('SELECT tool, COUNT(*)::int AS uses FROM tool_usage GROUP BY tool ORDER BY uses DESC');
  r.json(rows);
}));

const hits = new Map();   // ip -> [timestamps]; at most 5 messages per hour per visitor (resets when the server restarts)
const tooMany = (ip) => { const now = Date.now(), l = (hits.get(ip) || []).filter(t => now - t < 3600e3); l.push(now); hits.set(ip, l); return l.length > 5; };

app.post('/api/feedback', wrap(async (q, r) => {
  if (tooMany(q.ip)) return r.status(429).json({ error: 'Too many messages. Please try again later.' });
  const message = String(q.body.message || '').trim().slice(0, 2000);
  const email = String(q.body.email || '').slice(0, 200);
  if (!message) return r.status(400).json({ error: 'message required' });
  await pool.query('INSERT INTO feedback(email, message) VALUES($1,$2)', [email, message]);
  r.json({ ok: true });
}));

/* ---- Live currency and metal rates (cached, so the free upstream APIs are called at most once per 15 minutes) ----
   Currencies: open.er-api.com (free, no key, 160+ currencies). Fallback: frankfurter.app (ECB, about 30 currencies).
   Gold and silver: gold-api.com spot price in USD per troy ounce (free, no key). Change the URLs here to use a paid provider. */
const RATE_TTL = 15 * 60 * 1000;
let ratesCache = null;
const getJson = async (url) => {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); return await r.json(); } finally { clearTimeout(t); }
};
async function loadRates() {
  let usd = null, source = '';
  try { const d = await getJson('https://open.er-api.com/v6/latest/USD'); if (d.result === 'success' && d.rates?.INR) { usd = d.rates; source = 'open.er-api.com'; } } catch (e) { console.error('fx primary failed:', e.message); }
  if (!usd) { const d = await getJson('https://api.frankfurter.app/latest?from=USD'); usd = { USD: 1, ...d.rates }; source = 'frankfurter.app'; }
  const metals = {};
  await Promise.all(['XAU', 'XAG'].map(async (m) => { try { const d = await getJson('https://api.gold-api.com/price/' + m); if (d.price > 0) metals[m] = d.price; } catch (e) { console.error('metal ' + m + ' failed:', e.message); } }));
  return { updated: new Date().toISOString(), source, usd, metals: Object.keys(metals).length ? metals : null };
}
app.get('/api/rates', async (_q, r) => {
  try {
    if (!ratesCache || Date.now() - ratesCache.at > RATE_TTL) ratesCache = { at: Date.now(), data: await loadRates() };
    r.set('Cache-Control', 'public, max-age=300').json(ratesCache.data);
  } catch (e) {
    console.error(e);
    if (ratesCache) return r.json({ ...ratesCache.data, stale: true });   // serve the last good copy rather than fail
    r.status(502).json({ error: 'Rates are not available right now' });
  }
});

/* ---- Admin dashboard API. Protected by ADMIN_TOKEN in server/.env (empty = every admin call is refused).
   The dashboard itself is the page /admin on the website. The token is sent in a header, never in the address. ---- */
const TZ = 'Asia/Kolkata';   // day boundaries in the charts
const fails = new Map();     // ip -> failed attempts (10 per 15 minutes, then locked for the rest of that window)
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const admin = (fn) => wrap(async (q, r) => {
  const now = Date.now(), l = (fails.get(q.ip) || []).filter(t => now - t < 900e3);
  if (l.length >= 10) return r.status(429).json({ error: 'Too many wrong attempts' });
  const t = process.env.ADMIN_TOKEN;
  if (!t || !safeEq(q.get('x-admin-token') || '', t)) { l.push(now); fails.set(q.ip, l); return r.status(401).json({ error: 'Unauthorized' }); }
  return fn(q, r);
});
const KIND = "CASE WHEN tool LIKE 'view:%' THEN 'view' WHEN tool LIKE 'aff:%' THEN 'aff' ELSE 'use' END";

app.get('/api/admin/summary', admin(async (q, r) => {
  const days = Math.min(365, Math.max(1, parseInt(q.query.days, 10) || 30));
  const totals = (await pool.query(`SELECT ${KIND} AS kind,
      COUNT(*) FILTER (WHERE (created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date)::int AS today,
      COUNT(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS d7,
      COUNT(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS d30,
      COUNT(*)::int AS total FROM tool_usage GROUP BY 1`, [TZ])).rows;
  const daily = (await pool.query(`SELECT (created_at AT TIME ZONE $2)::date::text AS day, ${KIND} AS kind, COUNT(*)::int AS n
      FROM tool_usage WHERE created_at >= now() - make_interval(days => $1::int) GROUP BY 1, 2`, [days, TZ])).rows;
  const tools = (await pool.query(`SELECT tool, COUNT(*)::int AS n FROM tool_usage
      WHERE created_at >= now() - make_interval(days => $1::int) AND tool NOT LIKE 'aff:%' GROUP BY 1`, [days])).rows;
  const aff = (await pool.query(`SELECT tool, COUNT(*)::int AS n FROM tool_usage
      WHERE created_at >= now() - make_interval(days => $1::int) AND tool LIKE 'aff:%' GROUP BY 1 ORDER BY n DESC LIMIT 100`, [days])).rows;
  const fb = (await pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE NOT done)::int AS fresh FROM feedback`)).rows[0];
  /* fill days with no activity so the chart has no gaps */
  const out = {}; const today = (await pool.query(`SELECT (now() AT TIME ZONE $1)::date::text AS d`, [TZ])).rows[0].d;
  for (let i = days - 1; i >= 0; i--) { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - i); out[d.toISOString().slice(0, 10)] = { day: d.toISOString().slice(0, 10), view: 0, use: 0, aff: 0 }; }
  for (const x of daily) if (out[x.day]) out[x.day][x.kind] = x.n;
  r.json({ days, totals: Object.fromEntries(totals.map(t => [t.kind, t])), daily: Object.values(out), tools, aff, feedback: fb });
}));

app.get('/api/admin/feedback', admin(async (_q, r) => {
  r.json((await pool.query('SELECT id, email, message, created_at, done FROM feedback ORDER BY created_at DESC LIMIT 500')).rows);
}));
app.patch('/api/admin/feedback/:id', admin(async (q, r) => {
  await pool.query('UPDATE feedback SET done = $2 WHERE id = $1', [parseInt(q.params.id, 10), !!q.body.done]);
  r.json({ ok: true });
}));
app.delete('/api/admin/feedback/:id', admin(async (q, r) => {
  await pool.query('DELETE FROM feedback WHERE id = $1', [parseInt(q.params.id, 10)]);
  r.json({ ok: true });
}));

/* small, safe upgrades to an existing database (no data is touched) */
pool.query('ALTER TABLE feedback ADD COLUMN IF NOT EXISTS done BOOLEAN NOT NULL DEFAULT false').catch(e => console.error('migration:', e.message));
pool.query('CREATE INDEX IF NOT EXISTS tool_usage_created_idx ON tool_usage(created_at)').catch(e => console.error('migration:', e.message));

app.listen(process.env.PORT || 5000, () => console.log('API on port', process.env.PORT || 5000));
