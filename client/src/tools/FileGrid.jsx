import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/*  Reorderable card grid with smooth, live drag and drop (no libraries).
    - Grab a card with the mouse (or the ⠿ handle on touch screens) and drag: the card lifts,
      the others slide aside live, and it settles into place when you let go.
    - Esc cancels. Arrow keys on a focused card, and the ◀ ▶ buttons, also reorder.            */
export default function FileGrid({ items, setItems, onAdd, addLabel = 'Add more' }) {
  const grid = useRef(), els = useRef(new Map()), addEl = useRef(), prev = useRef(new Map()), order = useRef(''), itemsRef = useRef(items), last = useRef({ x: 0, y: 0 });
  const [drag, setDrag] = useState(null);                       // { id, x, y, w, h, settle }
  itemsRef.current = items;

  /* positions relative to the grid, so page scrolling never looks like movement */
  const snapshot = () => { const g = grid.current.getBoundingClientRect(), m = new Map(); els.current.forEach((el, id) => { const r = el.getBoundingClientRect(); m.set(id, { left: r.left - g.left, top: r.top - g.top, w: r.width, h: r.height }); }); return m; };

  /* FLIP: when the order changes, glide every card from its old spot to its new one */
  useLayoutEffect(() => {
    const now = snapshot(), key = items.map(i => i.id).join();
    if (key !== order.current) {
      now.forEach((r, id) => { const p = prev.current.get(id), el = els.current.get(id);
        if (p && el && (Math.abs(p.left - r.left) > 1 || Math.abs(p.top - r.top) > 1)) el.animate([{ transform: `translate(${p.left - r.left}px,${p.top - r.top}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
      order.current = key;
    }
    prev.current = now;
  });

  useEffect(() => () => document.body.classList.remove('is-dragging'), []);

  const move = (i, j) => { const a = itemsRef.current; if (j < 0 || j >= a.length || i === j) return; const b = [...a]; const [m] = b.splice(i, 1); b.splice(j, 0, m); setItems(b); };

  function start(e, id) {
    if (e.button !== 0 || e.target.closest('button')) return;
    if (e.pointerType === 'touch' && !e.target.closest('.fgrip')) return;         // touch: only the handle drags, so the page can still scroll
    const el = els.current.get(id); if (!el) return;
    const r = el.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, offX = sx - r.left, offY = sy - r.top, orig = itemsRef.current;
    let started = false, timer;
    last.current = { x: sx, y: sy };
    const hit = (x, y) => {                                                        // which slot is the pointer over? (uses final layout positions, so no flicker while cards animate)
      const g = grid.current.getBoundingClientRect(), cur = itemsRef.current;
      for (let k = 0; k < cur.length; k++) { if (cur[k].id === id) continue; const p = prev.current.get(cur[k].id);
        if (p && x >= g.left + p.left && x <= g.left + p.left + p.w && y >= g.top + p.top && y <= g.top + p.top + p.h) return k; }
      const a = addEl.current && addEl.current.getBoundingClientRect(); if (a && x >= a.left && x <= a.right && y >= a.top && y <= a.bottom) return cur.length - 1;
      return -1;
    };
    const onMove = ev => {
      last.current = { x: ev.clientX, y: ev.clientY };
      if (!started) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; started = true; document.body.classList.add('is-dragging');
        timer = setInterval(() => { const y = last.current.y; if (y < 80) scrollBy(0, -16); else if (y > innerHeight - 80) scrollBy(0, 16); }, 16); }
      setDrag({ id, x: ev.clientX - offX, y: ev.clientY - offY, w: r.width, h: r.height });
      const cur = itemsRef.current, from = cur.findIndex(x => x.id === id), to = hit(ev.clientX, ev.clientY);
      if (to >= 0 && to !== from) move(from, to);
    };
    const end = cancel => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel); removeEventListener('keydown', onKey);
      clearInterval(timer); document.body.classList.remove('is-dragging');
      if (!started) return;
      if (cancel) { setItems(orig); setDrag(null); return; }
      const slot = els.current.get(id)?.getBoundingClientRect();                   // glide the lifted card into its slot
      if (slot) { setDrag(d => d && { ...d, x: slot.left, y: slot.top, settle: true }); setTimeout(() => setDrag(null), 200); } else setDrag(null);
    };
    const onUp = () => end(false), onCancel = () => end(true), onKey = k => { if (k.key === 'Escape') end(true); };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onCancel); addEventListener('keydown', onKey);
  }

  const key = (e, i) => { if (e.target !== e.currentTarget) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(i, i - 1); } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(i, i + 1); } else if (e.key === 'Delete') setItems(items.filter((_, k) => k !== i)); };

  const body = (it, i, buttons = true) => <>
    <span className="fnum">{i + 1}</span><span className="fgrip" aria-hidden="true">⠿</span>
    {buttons && <button type="button" className="fx" onClick={() => setItems(items.filter((_, k) => k !== i))} aria-label={`Remove ${it.name}`}>✕</button>}
    <div className="fthumb">{it.thumb ? <img src={it.thumb} alt="" draggable={false} /> : it.err ? <span>⚠</span> : <span className="spin" />}</div>
    <div className="fname" title={it.name}>{it.name}</div>
    <div className={'fsub' + (it.err ? ' err' : '')}>{it.err || it.sub || 'Reading…'}</div>
    {buttons && <div className="fmove"><button type="button" disabled={!i} onClick={() => move(i, i - 1)} aria-label="Move earlier">◀</button><button type="button" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label="Move later">▶</button></div>}
  </>;
  const di = drag ? items.findIndex(x => x.id === drag.id) : -1;

  return (<div className="fgrid" ref={grid}>
    {items.map((it, i) => (
      <div key={it.id} ref={el => { el ? els.current.set(it.id, el) : els.current.delete(it.id); }} tabIndex={0} role="group" aria-label={`${it.name}, position ${i + 1} of ${items.length}. Arrow keys move it, Delete removes it.`}
        className={'fcard' + (it.err ? ' bad' : '') + (drag && drag.id === it.id ? ' slot' : '')} onPointerDown={e => start(e, it.id)} onKeyDown={e => key(e, i)}>
        {body(it, i)}
      </div>))}
    <button type="button" ref={addEl} className="fadd" onClick={onAdd}><span>＋</span>{addLabel}</button>
    {drag && di >= 0 && <div className={'fcard float' + (drag.settle ? ' settle' : '')} style={{ width: drag.w, height: drag.h, transform: `translate(${drag.x}px,${drag.y}px)${drag.settle ? '' : ' rotate(-2.5deg) scale(1.05)'}` }} aria-hidden="true">{body(items[di], di, false)}</div>}
  </div>);
}
