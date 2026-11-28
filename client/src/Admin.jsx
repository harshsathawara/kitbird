import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SITE, ADS } from './site.js';
import { PARTNERS } from './affiliate.jsx';
import { download } from './util.js';

/* Private dashboard at /admin. It asks for ADMIN_TOKEN (set in server/.env) and keeps it only for this browser tab.
   Everything shown comes from the Node API (/api/admin/*), which refuses requests without the token. */
const TK = 'kb_admin_token';
const api = async (path, token, opts = {}) => {
  const r = await fetch('/api' + path, { ...opts, headers: { 'Content-Type': 'application/json', 'x-admin-token': token } });
  if (r.status === 401) throw Object.assign(new Error('Wrong token, or ADMIN_TOKEN is not set in server/.env.'), { auth: true });
  if (r.status === 429) throw Object.assign(new Error('Too many wrong attempts. Try again in 15 minutes.'), { auth: true });
  if (!r.ok) throw new Error('The server answered with an error (' + r.status + '). Is the API running?');
  return r.json();
};
const n = (v) => (v || 0).toLocaleString('en-IN');
const csv = (rows) => rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
const fdate = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Login({ onLogin, error }) {
  const [t, setT] = useState('');
  return (
    <section className="doc adm-login">
      <h1>Admin</h1>
      <p className="lead">Enter your admin token to see the dashboard.</p>
      <div className="panel">
        <input type="password" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && t && onLogin(t)} placeholder="Admin token" autoComplete="current-password" autoFocus />
        <button disabled={!t} onClick={() => onLogin(t)}>Open dashboard</button>
        {error && <p className="notice">{error}</p>}
        <p className="muted">The token is the ADMIN_TOKEN value in <code>server/.env</code>.</p>
      </div>
    </section>
  );
}

function Kpi({ label, t, hint }) {
  t = t || {};
  return (
    <div className="adm-kpi"><span>{label}</span>
      <div><b>{n(t.today)}</b><small>today</small></div>
      <div><b>{n(t.d7)}</b><small>7 days</small></div>
      <div><b>{n(t.d30)}</b><small>30 days</small></div>
      <em>{hint} · {n(t.total)} all time</em></div>
  );
}

function Chart({ daily, metric }) {
  const W = 720, H = 220, P = { l: 36, r: 8, t: 10, b: 24 }, max = Math.max(1, ...daily.map(d => d[metric]));
  const nice = max <= 5 ? max : Math.ceil(max / 5) * 5, bw = (W - P.l - P.r) / Math.max(1, daily.length);
  const y = v => P.t + (H - P.t - P.b) * (1 - v / nice);
  const ticks = [0, .5, 1].map(f => Math.round(nice * f));
  const lab = [0, Math.floor(daily.length / 2), daily.length - 1].filter((v, i, a) => a.indexOf(v) === i && daily[v]);
  return (
    <svg className="adm-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily chart">
      {ticks.map(v => <g key={v}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mut)">{v}</text></g>)}
      {daily.map((d, i) => <rect key={d.day} x={P.l + i * bw + 1} y={y(d[metric])} width={Math.max(1, bw - 2)} height={Math.max(0, H - P.b - y(d[metric]))} rx="2" fill={metric === 'aff' ? 'var(--sun)' : 'var(--brand)'}><title>{d.day}: {d[metric]}</title></rect>)}
      {lab.map(i => <text key={i} x={P.l + i * bw + bw / 2} y={H - 6} textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--mut)">{new Date(daily[i].day + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</text>)}
    </svg>
  );
}

export default function Admin({ tools }) {
  const [token, setToken] = useState(() => { try { return sessionStorage.getItem(TK) || ''; } catch { return ''; } });
  const [err, setErr] = useState(''), [loading, setLoading] = useState(false), [days, setDays] = useState(30), [metric, setMetric] = useState('view');
  const [sum, setSum] = useState(null), [fb, setFb] = useState([]), [fbf, setFbf] = useState('new'), [q, setQ] = useState('');

  useEffect(() => {
    document.title = 'Admin | ' + SITE.name;
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow'; document.head.appendChild(m);
    return () => m.remove();
  }, []);

  const load = useCallback(async (tk = token, d = days) => {
    setLoading(true); setErr('');
    try {
      const [s, f] = await Promise.all([api('/admin/summary?days=' + d, tk), api('/admin/feedback', tk)]);
      setSum(s); setFb(f); setToken(tk);
      try { sessionStorage.setItem(TK, tk); } catch { /* ignore */ }
    } catch (e) { setErr(e.message); if (e.auth) { setToken(''); setSum(null); try { sessionStorage.removeItem(TK); } catch { /* ignore */ } } }
    finally { setLoading(false); }
  }, [token, days]);

  useEffect(() => { if (token) load(token, days); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [days]);

  const byPath = useMemo(() => Object.fromEntries(tools.map(t => [t.path, t])), [tools]);
  const rows = useMemo(() => {
    if (!sum) return [];
    const m = {};
    for (const { tool, n: c } of sum.tools) {
      const view = tool.startsWith('view:'), p = view ? tool.slice(5) : tool;
      (m[p] = m[p] || { path: p, views: 0, uses: 0 })[view ? 'views' : 'uses'] += c;
    }
    return Object.values(m).map(r => ({ ...r, title: r.path === 'home' ? 'Home page' : byPath[r.path]?.title || r.path, cat: byPath[r.path]?.cat || (r.path === 'home' ? '-' : 'Other') }))
      .sort((a, b) => b.views + b.uses - (a.views + a.uses));
  }, [sum, byPath]);
  const cats = useMemo(() => { const m = {}; rows.forEach(r => { if (r.cat !== '-') m[r.cat] = (m[r.cat] || 0) + r.views; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [rows]);
  const affRows = useMemo(() => (sum ? sum.aff.map(a => { const [, partner, tool] = a.tool.split(':'); return { partner, tool, title: byPath[tool]?.title || tool, n: a.n }; }) : []), [sum, byPath]);
  const affBy = useMemo(() => { const m = {}; affRows.forEach(a => { m[a.partner] = (m[a.partner] || 0) + a.n; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [affRows]);

  async function mark(f, done) { try { await api('/admin/feedback/' + f.id, token, { method: 'PATCH', body: JSON.stringify({ done }) }); setFb(l => l.map(x => x.id === f.id ? { ...x, done } : x)); } catch (e) { setErr(e.message); } }
  async function del(f) { if (!window.confirm('Delete this message for good?')) return; try { await api('/admin/feedback/' + f.id, token, { method: 'DELETE' }); setFb(l => l.filter(x => x.id !== f.id)); } catch (e) { setErr(e.message); } }
  const logout = () => { try { sessionStorage.removeItem(TK); } catch { /* ignore */ } setToken(''); setSum(null); };

  if (!token || !sum) return <Login onLogin={t => load(t, days)} error={err || (loading ? 'Checking…' : '')} />;

  const t = sum.totals, ctr = t.view && t.view.d30 ? ((t.aff?.d30 || 0) / t.view.d30 * 100).toFixed(1) : '0.0';
  const unread = fb.filter(f => !f.done).length, shown = fb.filter(f => fbf === 'all' || (fbf === 'new' ? !f.done : f.done));
  const missing = Object.keys(PARTNERS).filter(k => !PARTNERS[k].url);
  const setup = [
    ['Site address (VITE_SITE_URL)', !!SITE.url, 'Needed for the sitemap and canonical links.'],
    ['AdSense id (VITE_ADSENSE_CLIENT)', !!ADS.client, 'Apply for AdSense once the site has traffic and pages.'],
    ['Ad slots', Object.values(ADS.slots).some(Boolean), 'Optional if you use Auto ads.'],
    [`Affiliate links (${Object.keys(PARTNERS).length - missing.length} of ${Object.keys(PARTNERS).length})`, missing.length === 0, missing.length ? 'Not set: ' + missing.join(', ') : 'All set.'],
    ['Contact email (site.js)', !!SITE.email, 'Shown on the contact page and footer.'],
  ];

  return (
    <div className="adm">
      <div className="adm-head">
        <div><h1>Dashboard</h1><p className="muted">{SITE.name} · usage, partner clicks and messages</p></div>
        <div className="adm-ctl">
          <label className="sr" htmlFor="adm-days">Period</label>
          <select id="adm-days" value={days} onChange={e => setDays(+e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option></select>
          <button className="savebtn" onClick={() => load()} disabled={loading}>{loading ? 'Refreshing…' : '↻ Refresh'}</button>
          <button className="savebtn" onClick={logout}>Log out</button>
        </div>
      </div>
      {err && <p className="notice">{err}</p>}

      <div className="adm-kpis">
        <Kpi label="Page views" t={t.view} hint="tool and home pages opened" />
        <Kpi label="Tool uses" t={t.use} hint="finished jobs and calculations" />
        <Kpi label="Partner clicks" t={t.aff} hint={`${ctr}% of views in 30 days`} />
        <div className="adm-kpi"><span>Messages</span><div><b>{n(unread)}</b><small>new</small></div><div><b>{n(sum.feedback.total)}</b><small>total</small></div><em>from the contact form</em></div>
      </div>

      <section className="adm-card">
        <div className="adm-ch"><h2>Daily trend</h2>
          <div className="seg" role="tablist">{[['view', 'Views'], ['use', 'Uses'], ['aff', 'Partner clicks']].map(([k, l]) => <button key={k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{l}</button>)}</div></div>
        <Chart daily={sum.daily} metric={metric} />
      </section>

      <div className="adm-two">
        <section className="adm-card">
          <div className="adm-ch"><h2>Setup status</h2></div>
          <ul className="adm-setup">{setup.map(([l, ok, h]) => <li key={l} className={ok ? 'ok' : ''}><span aria-hidden="true">{ok ? '✓' : '○'}</span><div><b>{l}</b><small>{h}</small></div></li>)}</ul>
          <p className="muted adm-note">Reflects the settings this site was built with.</p>
        </section>
        <section className="adm-card">
          <div className="adm-ch"><h2>Views by category</h2></div>
          {cats.length ? <div className="adm-bars">{cats.map(([c, v]) => <div key={c}><span>{c}</span><i style={{ width: (v / cats[0][1] * 100) + '%' }} /><b>{n(v)}</b></div>)}</div> : <p className="muted">No views yet in this period.</p>}
        </section>
      </div>

      <section className="adm-card">
        <div className="adm-ch"><h2>Tools</h2>
          <input className="adm-find" value={q} onChange={e => setQ(e.target.value)} placeholder="Filter tools" aria-label="Filter tools" />
          <button className="savebtn" onClick={() => download(new Blob([csv([['Tool', 'Category', 'Views', 'Uses'], ...rows.map(r => [r.title, r.cat, r.views, r.uses])])], { type: 'text/csv' }), `kitbird-tools-${days}d.csv`)}>⬇ CSV</button></div>
        <div className="adm-scroll"><table className="adm-table"><thead><tr><th>Tool</th><th>Category</th><th>Views</th><th>Uses</th><th>Use rate</th></tr></thead><tbody>
          {rows.filter(r => !q || (r.title + r.cat).toLowerCase().includes(q.toLowerCase())).slice(0, 100).map(r => <tr key={r.path}><td>{byPath[r.path] ? <Link to={'/' + r.path}>{r.title}</Link> : r.title}</td><td>{r.cat}</td><td>{n(r.views)}</td><td>{n(r.uses)}</td><td>{r.views ? Math.min(100, Math.round(r.uses / r.views * 100)) + '%' : '-'}</td></tr>)}
          {!rows.length && <tr><td colSpan="5" className="muted">No data yet. Open a few tools on the site and refresh.</td></tr>}
        </tbody></table></div>
        <p className="muted adm-note">Use rate is a rough guide: some tools count a use when a result is saved, others when you finish typing.</p>
      </section>

      <section className="adm-card">
        <div className="adm-ch"><h2>Partner link clicks</h2>
          <button className="savebtn" onClick={() => download(new Blob([csv([['Partner', 'Tool', 'Clicks'], ...affRows.map(a => [a.partner, a.title, a.n])])], { type: 'text/csv' }), `kitbird-partner-clicks-${days}d.csv`)}>⬇ CSV</button></div>
        {affRows.length ? <div className="adm-two">
          <div className="adm-scroll"><table className="adm-table"><thead><tr><th>Partner</th><th>Clicks</th></tr></thead><tbody>{affBy.map(([p, c]) => <tr key={p}><td>{PARTNERS[p]?.title || p}</td><td>{n(c)}</td></tr>)}</tbody></table></div>
          <div className="adm-scroll"><table className="adm-table"><thead><tr><th>On tool</th><th>Partner</th><th>Clicks</th></tr></thead><tbody>{affRows.slice(0, 30).map(a => <tr key={a.partner + a.tool}><td>{a.title}</td><td>{a.partner}</td><td>{n(a.n)}</td></tr>)}</tbody></table></div>
        </div> : <p className="muted">No partner clicks in this period. They appear once an affiliate link is set and visitors click it. Sales and commission are shown in each partner’s own dashboard.</p>}
      </section>

      <section className="adm-card">
        <div className="adm-ch"><h2>Messages</h2>
          <div className="seg">{[['new', `New (${unread})`], ['done', 'Done'], ['all', 'All']].map(([k, l]) => <button key={k} className={fbf === k ? 'on' : ''} onClick={() => setFbf(k)}>{l}</button>)}</div>
          <button className="savebtn" onClick={() => download(new Blob([csv([['Date', 'Email', 'Message', 'Done'], ...fb.map(f => [f.created_at, f.email, f.message, f.done ? 'yes' : 'no'])])], { type: 'text/csv' }), 'kitbird-messages.csv')}>⬇ CSV</button></div>
        {shown.length ? <ul className="adm-msgs">{shown.map(f => <li key={f.id} className={f.done ? 'done' : ''}>
          <div className="adm-mh"><small>{fdate(f.created_at)}</small>{f.email ? <a href={'mailto:' + f.email}>{f.email}</a> : <small>no email left</small>}</div>
          <p>{f.message}</p>
          <div className="adm-ma"><button className="savebtn" onClick={() => mark(f, !f.done)}>{f.done ? 'Mark as new' : '✓ Mark as done'}</button><button className="savebtn adm-del" onClick={() => del(f)}>Delete</button></div>
        </li>)}</ul> : <p className="muted">{fbf === 'new' ? 'No new messages.' : 'Nothing here.'}</p>}
      </section>

      <p className="muted adm-note">Visitors and search rankings are in Google Search Console and Analytics. Ad earnings are in your AdSense account. Partner sales are in each affiliate dashboard.</p>
    </div>
  );
}
