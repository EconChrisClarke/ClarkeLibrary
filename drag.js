// Dragging books and trinkets. While something is carried, the shelf under it is laid out exactly as it will be, so the
// books part to make room and nothing jumps when it's let go. A mouse drags at once, a finger holds for a moment first.
// Holding and letting go without moving lifts the book: the next click or tap is where it lands.
// Loaded before app.js; everything here runs later, when app.js is ready.
const Drag = (() => {
  const SPRING = '.hop a,.updown a,.crumb a,.list a,.fur,a.rm', HOLD = 330, NEAR = 7, calm = matchMedia('(prefers-reduced-motion:reduce)');
  let d = null, wait = null, eat = 0, stale = false, landing = false;
  const zoneOf = e => { const w = e?.closest?.('.row'); if (w) return { sid: w.dataset.sid, el: w.querySelector('.win'), band: !!e.closest('.band') }; const st = e?.closest?.('.stage.shelf'); return st ? { sid: cur().id, el: st } : null; };
  const clone = o => JSON.parse(JSON.stringify(o)), around = l => { const x = Math.min(...l.map(b => b.x)), y = Math.min(...l.map(b => b.y)); return { x, y, w: Math.max(...l.map(b => b.x + b.w)) - x, h: Math.max(...l.map(b => b.y + b.h)) - y }; };
  const without = (items, ids) => { const l = clone(items); return settlePiles(l.map(b => ({ ...b })), l.filter(b => !ids.has(b.id))); };

  // ---------- a shelf on the page: its books as drawn, and as they'd be without what is carried
  function shelfAt(sid, el) {
    let z = d.zones.get(sid); if (z?.svg.isConnected) return z; const svg = el?.querySelector('svg'), s = S.shelves[sid]; if (!svg || !s || sid === 'removed') return null;
    const rest = without(s.items, d.ids), L = layout(sid, rest); z = { sid, svg, el, rest, L, was: layout(sid, s.items).boxes, gs: [...svg.querySelectorAll('.bk,.box')].map(g => [g.dataset.id || 'box:' + g.dataset.box, g]), key: '', where: null, units: null };
    const slot = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); slot.setAttribute('class', 'slot'); slot.setAttribute('rx', 4); slot.style.display = 'none'; svg.append(slot); svg.classList.add('live'); z.slot = slot; d.zones.set(sid, z); return z;
  }
  const scale = z => { const r = z.svg.getBoundingClientRect(), k = r.height / z.svg.viewBox.baseVal.height; return { k, l: r.left, t: r.top }; };
  function lay(z, boxes) { // slide every book from where it was drawn to where it belongs now
    for (const [id, g] of z.gs) {
      const mine = d.ids.has(id) || d.crate === id, a = z.was[id], b = boxes[id]; g.classList.toggle('gone', mine || !b); if (mine || !a || !b) { g.style.transform = ''; continue; }
      const sx = b.w / a.w, sy = b.h / a.h, up = g.classList.contains('sel') ? 20 : 0, tx = b.x - a.x * sx, ty = b.y - a.y * sy - up, t = Math.abs(sx - 1) + Math.abs(sy - 1) < .001 && Math.abs(tx) + Math.abs(ty) < .2 ? '' : `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`; if (g.style.transform !== t) g.style.transform = t;
    }
  }
  function show(z, where) { // where = null: closed up; otherwise with room at that spot
    const key = JSON.stringify(where); if (z.key === key) return; z.key = key; z.where = where;
    if (!where) { z.spot = null; z.slot.style.display = 'none'; return lay(z, z.L.boxes); }
    const B = layout(z.sid, settled(S.shelves[z.sid].items, d.from, clone(d.items), where, z.sid)).boxes; z.spot = around([...d.ids, d.crate].map(i => B[i]).filter(Boolean)); lay(z, B);
    const q = z.spot, toy = d.items.length === 1 && d.items[0].k; for (const [n, v] of Object.entries(toy ? { x: q.x, y: q.y + q.h - 5, width: q.w, height: 6 } : { x: q.x + 2, y: q.y + 2, width: q.w - 4, height: q.h - 4 })) z.slot.setAttribute(n, v); z.slot.style.display = '';
  }

  // a clear sheet over the page while carrying: it keeps the grabbing hand and stops books and links from reacting underneath
  const veil = document.createElement('div'); veil.id = 'veil'; const beneath = (x, y) => document.elementsFromPoint(x, y).find(e => e !== veil) || null;

  // ---------- which spot is meant, in the shelf's own drawing units
  function unitsOf(z) {
    if (z.units) return z.units; const B = d.wide ? z.L.boxes : z.was, /* a single book is aimed at where the others stood when this began; a wide thing by its own left edge */ items = z.rest, ps = pilesOf(items), u = [];
    for (let i = 0; i < items.length;) {
      const p = ps.find(q => q.from === i), b = items[i];
      if (p) { const fl = p.flats.map(q => [q, B[q.id]]).filter(q => q[1]), riders = items.slice(p.from + p.flats.length, p.end).filter(q => q.on).map(q => [q, B[q.id]]).filter(q => q[1]); if (fl.length) u.push({ pile: fl, riders, l: Math.min(...fl.map(q => q[1].x)), r: Math.max(...fl.map(q => q[1].x + q[1].w)), t: Math.min(...fl.map(q => q[1].y)), id: fl[0][0].id }); i = p.end; continue; }
      const run = Art.boxRun(items, i), n = run ? run[1] : i + 1, q = around(items.slice(i, n).map(q => B[q.id])); i = n; if (b.lay !== 'over' && !(b.k && (b.top || b.front))) u.push({ id: b.id, l: q.x, r: q.x + q.w, up: !b.k && !b.lay });
    }
    return z.units = u;
  }
  function spotAt(z, x, y, k) {
    if (d.items.length === 1 && d.items[0].k) { // a trinket goes exactly where it's let go: on top, in front, or between
      const b = d.items[0], w = Art.toy(b).w, cx = Math.round(Math.max(44, x) / 3) * 3, under = z.L.pos.filter(p => p.x < cx + w / 2 - 6 && p.x + p.w > cx - w / 2 + 6);
      if (under.length) { const how = y < Math.min(...under.map(p => p.top)) + 26 ? 'top' : sits(b) ? 'front' : ''; if (how) return { cx, how }; }
    }
    const us = unitsOf(z), standing = d.items.every(b => !b.k && b.lay !== 'flat'), on = !d.crate && us.find(u => u.pile && x >= u.l && x <= u.r);
    if (on) {
      if (d.items.every(b => !b.k) && (!on.riders.length || y > on.t - 6) && !(standing && y < on.t - 70)) { const i = on.pile.findIndex(q => y < q[1].y + q[1].h / 2); return i < 0 ? { id: on.pile.at(-1)[0].id, how: 'under' } : { id: on.pile[i][0].id, how: 'pile' }; }
      const n = on.riders.find(q => x < q[1].x + q[1].w / 2); return n ? { id: n[0].id, how: 'up' } : { id: on.id, how: 'last' };
    }
    const at = d.wide ? x - d.gx / k : x, n = us.findIndex(u => at < (u.l + u.r) / 2), u = us[n], p = n < 0 ? us.at(-1) : us[n - 1]; return { id: u?.id || null, how: u?.pile ? 'beside' : '', rise: !!(p?.up || u?.up) };
  }
  function aim(z, px, py) { // the spot under the pointer. It takes a clear move to change it, so a resting hand doesn't make the books flicker
    const { k, l, t } = scale(z), x = (px - l) / k, y = (py - t) / k, q = spotAt(z, x, y, k), same = w => JSON.stringify(w) === JSON.stringify(z.where); if (!z.where || q.cx != null || same(q)) return q;
    return [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR]].some(([a, b]) => same(spotAt(z, x + a, y + b, k))) ? z.where : q;
  }

  // ---------- picking up
  function begin(g, x, y, finger) {
    const at = zoneOf(g), s = at && S.shelves[at.sid], i = s ? s.items.findIndex(q => q.id === g.dataset.id) : -1, b = s?.items[i]; if (!b || at.sid === 'removed') return false; const svg = g.ownerSVGElement; if (!svg.isConnected) return false;
    const many = sel.has(b.id) && cur().p === 'shelf' && mode === 'edit', run = many ? null : Art.boxRun(s.items, i), whole = run && run[1] - run[0] > 1, items = many ? s.items.filter(q => sel.has(q.id)) : whole ? s.items.slice(...run) : [b]; // a box set travels in its box
    d = { from: at.sid, items: clone(items), ids: new Set(items.map(q => q.id)), crate: null, zones: new Map(), x, y, x0: x, y0: y, finger, moved: false, free: false, held: false, to: null, spring: null, since: 0, raf: 0 };
    const pv = whole && svg.querySelector(`.bk[data-id="${CSS.escape(items[0].id)}"]`)?.previousElementSibling, box = pv && pv.classList.contains('box') ? pv : null; if (box) d.crate = 'box:' + box.dataset.box;
    const els = [...(box ? [box] : []), ...(whole ? [...svg.querySelectorAll('.bk')].filter(q => d.ids.has(q.dataset.id)) : [g])], z = shelfAt(at.sid, at.el), { k, l, t } = scale(z), bb = b.k ? g.getBBox() : box ? z.was[d.crate] : z.was[b.id], r = { x: bb.x ?? 0, y: bb.y, w: bb.w ?? bb.width, h: bb.h ?? bb.height };
    const gh = document.createElement('div'); gh.id = 'ghost'; gh.innerHTML = `<div class="lift"><svg viewBox="${r.x} ${r.y} ${r.w} ${r.h}" width="${r.w * k}" height="${r.h * k}">${els.map(e => e.classList.contains('bk') ? e.querySelector('.in').innerHTML : e.innerHTML).join('')}</svg>${many && items.length > 1 ? `<b>${items.length}</b>` : ''}</div>`;
    Object.assign(d, { gh, k, w: r.w * k, h: r.h * k, gx: x - (l + r.x * k), gy: y - (t + r.y * k), wide: !!box || b.lay === 'face' && !many, foot: b.k ? r.y + r.h - (z.was[b.id].y + z.was[b.id].h) : 0 }); gh.querySelector('.lift').style.transformOrigin = `${d.gx}px ${d.gy}px`; document.body.append(gh, veil); place();
    document.body.classList.add('dragging'); getSelection()?.removeAllRanges(); show(z, aim(z, x, y)); void svg.getBoundingClientRect(); tick(); return true;
  }
  const spotOf = () => [d.x - d.gx, d.y - d.gy - (d.finger ? 26 : 0)], place = () => { const [x, y] = spotOf(); d.gh.style.transform = `translate(${x}px,${y}px)`; };
  function tick() {
    if (!d || landing || d.held === 'finger') return; d.raf = requestAnimationFrame(tick); place(); const { x } = d, y = d.y - (d.finger ? 26 : 0), at = beneath(x, y), q = zoneOf(at), sp = !d.held && at?.closest?.(SPRING);
    // near the edges, the page or the shelf slides along, but not just because the book was picked up there
    const e = 70, v = y < e ? y - e : y > innerHeight - e ? y - innerHeight + e : 0, far = Math.hypot(d.x - d.x0, d.y - d.y0) > 40; if (far) d.free = true;
    if (d.free && v && cur().p !== 'shelf' && !sp) scrollBy(0, v / 5);
    if (d.free && q && !q.band) { const b = q.el.getBoundingClientRect(), l = Math.max(0, b.left), r = Math.min(innerWidth, b.right), h = x < l + 46 ? x - l - 46 : x > r - 46 ? x - r + 46 : 0; if (h) q.el.scrollLeft += h / 4; }
    // resting on a link or a piece of furniture opens it, still carrying the book
    if (sp !== d.spring) { d.spring?.classList?.remove('spring'); d.spring = sp || null; d.since = performance.now(); if (sp) sp.classList.add('spring'); }
    else if (sp && performance.now() - d.since > 700) { const h = sp.dataset.case ? '#' + (shelvesOf(sp.dataset.case).length === 1 ? 'shelf-' + shelvesOf(sp.dataset.case)[0].id : 'case-' + sp.dataset.case) : sp.getAttribute('href'); d.spring = null; d.to = null; location.hash = h; return; }
    over(q, x, y);
  }
  function over(q, x, y) {
    const z = q && shelfAt(q.sid, q.el); for (const o of d.zones.values()) if (o !== z && o.svg.isConnected) show(o, null);
    if (z) show(z, q.band ? null : aim(z, x, y)); d.to = z ? { z, where: z.where, band: q.band } : null; // over a shelf's name: no spot yet, it's chosen next
  }

  // ---------- putting down
  async function finish(drop) {
    clearTimeout(wait?.t); wait = null; if (!d || landing) return false; if (drop && d.to?.band) { const sid = d.to.z.sid; eat = Date.now() + 400; d.spring?.classList?.remove('spring'); hand = give(true); await chooseSpot(sid); return true; } landing = true; cancelAnimationFrame(d.raf); d.spring?.classList?.remove('spring'); eat = Date.now() + 400; const q = d, src = q.zones.get(q.from), home = src?.svg.isConnected ? src : null;
    let to = drop ? q.to : null; if (to && !to.z.svg.isConnected) to = null; const same = to && to.z.sid === q.from && JSON.stringify(settled(S.shelves[q.from].items, q.from, clone(q.items), to.where, q.from)) === JSON.stringify(S.shelves[q.from].items);
    const z = to ? to.z : home, box = to && !same ? to.z.spot : home && around([...q.ids, q.crate].map(i => home.was[i]).filter(Boolean)); if (!to) for (const o of q.zones.values()) if (o.svg.isConnected) { o.slot.style.display = 'none'; lay(o, o.was); }
    if (z && box) { // glide into the gap
      const { k, l, t } = scale(z), toy = q.items.length === 1 && q.items[0].k, r = k / q.k, [x, y] = spotOf(), x1 = l + box.x * k, y1 = toy ? t + (box.y + box.h + q.foot) * k - q.h * r : t + box.y * k; q.gh.classList.add('down');
      if (!calm.matches) await Promise.race([q.gh.animate([{ transform: `translate(${x}px,${y}px) scale(1)` }, { transform: `translate(${x1}px,${y1}px) scale(${r})` }], { duration: Math.min(240, 110 + Math.hypot(x1 - x, y1 - y) * .5), easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished.catch(() => { }), new Promise(f => setTimeout(f, 400))]);
    }
    const keep = mode; let done = Promise.resolve(); if (to && !same) { hand = { from: q.from, items: q.items }; done = putDown(to.z.sid, to.where, true); } await done;
    d = null; landing = false; document.body.classList.remove('dragging'); veil.remove(); if (keep === 'edit' && cur().p === 'shelf') mode = 'edit';
    // draw again only what changed
    const all = stale || to && !same && cur().p !== 'case'; stale = false; if (all) render(true); else { for (const o of q.zones.values()) if (o.svg.isConnected) { o.slot.remove(); o.svg.classList.remove('live'); for (const [, g] of o.gs) { g.classList.remove('gone'); g.style.transform = ''; } } if (to && !same) redrawRows([q.from, to.z.sid]); handBar(); } q.gh.remove(); if (drop && !to && !same) toast('Put back. Let go over a shelf to move it.'); return true;
  }

  // ---------- held: lifted and waiting for the next click or tap
  function hold() {
    d.held = d.finger ? 'finger' : 'mouse'; document.body.classList.add('holding'); if (d.finger) { cancelAnimationFrame(d.raf); veil.remove(); raise(); } handBar();
  }
  function raise() { // on a touch screen the book waits just above its place
    d.gh.hidden = true; for (const z of d.zones.values()) if (z.svg.isConnected) { z.key = ''; z.where = null; z.slot.style.display = 'none'; lay(z, z.was); } const row = cur().p === 'shelf' ? cur().id === d.from && { sid: d.from, el: view.querySelector('.stage.shelf') } : (e => e && { sid: d.from, el: e.querySelector('.win') })(view.querySelector(`.row[data-sid="${CSS.escape(d.from)}"]`)), z = row && row.el && shelfAt(d.from, row.el);
    if (z) for (const [id, g] of z.gs) if (d.ids.has(id) || d.crate === id) { g.classList.remove('gone'); g.classList.add('raised'); }
  }
  async function tapped(e) {
    const q = zoneOf(beneath(e.clientX, e.clientY)); d.x = e.clientX; d.y = e.clientY; if (d.finger) {
      const up = [...view.querySelectorAll('.raised')]; if (up.length) { const r = around(up.map(g => { const q = (g.querySelector('.hit') || g).getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; })); d.gx = d.x - r.x; d.gy = d.y - r.y - 26; } else { d.gx = d.w / 2; d.gy = d.h; }
      up.forEach(g => g.classList.remove('raised')); d.gh.hidden = false; place(); } over(q, e.clientX, e.clientY); unhold(); return finish(true);
  }
  const unhold = () => { if (d) d.held = false; document.body.classList.remove('holding'); };
  function cancel() { if (!d) return; const h = d.held; unhold(); view.querySelectorAll('.raised').forEach(g => g.classList.remove('raised')); if (h === 'finger') d.gh.hidden = true; return finish(false); }
  function give(quiet) { const q = { from: d.from, items: (S.shelves[d.from]?.items || []).filter(b => d.ids.has(b.id)) }; unhold(); cancelAnimationFrame(d.raf); d.gh.remove(); veil.remove(); d = null; document.body.classList.remove('dragging'); if (!quiet) render(true); return q; }

  // ---------- mouse and touch
  const can = e => canEdit && !d && !hand && !pending && mode !== 'add' && !sheet.open && ['shelf', 'case'].includes(cur().p) && e.target.closest?.('#view .bk');
  const fresh = g => g.isConnected ? g : view.querySelector(`.bk[data-id="${CSS.escape(g.dataset.id)}"]`); // the page may have been redrawn since the press
  addEventListener('mousedown', e => { eat = 0; const g = e.button === 0 && !wait && can(e); if (!g) return; const w = wait = { g, x: e.clientX, y: e.clientY, mouse: true }; w.t = setTimeout(() => { if (wait !== w) return; wait = null; const g = fresh(w.g); if (g) begin(g, w.x, w.y); }, HOLD + 70); });
  addEventListener('mousemove', e => {
    if (d) { if (d.finger || landing) return; d.x = e.clientX; d.y = e.clientY; if (Math.hypot(d.x - d.x0, d.y - d.y0) > 6) d.moved = true; e.preventDefault(); if (e.buttons === 0 && !d.held) finish(false); }
    else if (wait?.mouse && Math.hypot(e.clientX - wait.x, e.clientY - wait.y) > 5) { const w = wait, g = fresh(w.g); clearTimeout(w.t); wait = null; if (g && begin(g, w.x, w.y)) { d.moved = true; d.x = e.clientX; d.y = e.clientY; } }
  });
  addEventListener('mouseup', () => { clearTimeout(wait?.t); wait = null; if (!d || d.finger || landing || d.held) return; eat = Date.now() + 300; d.moved ? finish(true) : hold(); });
  addEventListener('dragstart', e => { if (e.target.closest?.('#view')) e.preventDefault(); });
  // Listeners sit on the touched element itself, so they keep working after the page behind the finger changes.
  addEventListener('touchstart', e => {
    if (d?.held) return; if (d || wait) { if (e.touches.length > 1) { clearTimeout(wait?.t); wait = null; if (d) finish(false); } return; } const g = e.touches.length === 1 && can(e); if (!g) return; const t = e.touches[0], el = e.target, w = wait = { g, x: t.clientX, y: t.clientY };
    const move = m => { const q = m.touches[0]; if (d) { if (d.held || landing) return; m.preventDefault(); d.x = q.clientX; d.y = q.clientY; if (Math.hypot(d.x - d.x0, d.y - d.y0) > 10) d.moved = true; } else if (wait === w && Math.hypot(q.clientX - w.x, q.clientY - w.y) > 9) { clearTimeout(w.t); wait = null; } };
    const off = drop => m => { el.removeEventListener('touchmove', move); el.removeEventListener('touchend', done); el.removeEventListener('touchcancel', stop); clearTimeout(w.t); if (wait === w) wait = null; if (!d || d.held || landing) return; if (m.cancelable) m.preventDefault(); eat = Date.now() + 300; drop && !d.moved ? hold() : finish(drop); }, done = off(true), stop = off(false);
    el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', done, { passive: false }); el.addEventListener('touchcancel', stop);
    w.t = setTimeout(() => { if (wait !== w) return; wait = null; const g = fresh(w.g); if (g && begin(g, w.x, w.y, true)) navigator.vibrate?.(15); }, HOLD);
  }, { passive: true });
  addEventListener('contextmenu', e => { if (d || wait && !wait.mouse) e.preventDefault(); });
  addEventListener('click', e => {
    if (landing || Date.now() < eat) { eat = 0; e.preventDefault(); e.stopPropagation(); return; }
    if (!d?.held || !e.isTrusted) return; const t = e.target === veil ? beneath(e.clientX, e.clientY) : e.target;
    if (zoneOf(t) && !t.closest('button')) { e.preventDefault(); e.stopPropagation(); tapped(e); } else if (e.target === veil) t?.closest('a,button,.fur')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && d && !landing) { e.stopImmediatePropagation(); cancel(); } }, true); addEventListener('blur', () => { clearTimeout(wait?.t); wait = null; if (d && !d.held) finish(false); });
  return {
    busy: () => !!d, holding: () => !!d?.held, held: () => d?.held ? { items: d.items, finger: d.finger } : null, later: () => { stale = true; }, cancel, give,
    redrawn: () => { if (!d || landing) return; d.to = null; if (d.held === 'finger') raise(); else { cancelAnimationFrame(d.raf); tick(); } } // a new page while carrying
  };
})();
function handBar() {
  const h = $('#hand'), q = Drag.held(), c = hand || q, p = cur().p; h.hidden = !c; if (!c) return; const n = c.items.length, it = n === 1 ? 'it' : 'them', tap = q && !q.finger ? 'Click' : 'Tap';
  h.innerHTML = `<span>${q ? 'Holding' : 'Carrying'} ${n === 1 ? '“' + esc((c.items[0].t || c.items[0].name || 'a trinket').slice(0, 46)) + '”' : n + ' things'}. ${q ? p === 'shelf' || p === 'case' ? `${tap} where ${n === 1 ? 'it goes' : 'they go'}.` : 'Open a bookcase, or choose from the list.' : p === 'shelf' ? `Tap a plus sign where ${n === 1 ? 'it goes' : 'they go'}.` : p === 'case' ? 'Tap a shelf, then choose the spot.' : 'Open a bookcase, or choose from the list.'}</span>${hand && p === 'shelf' ? '<button data-do="handEnd">Right end</button>' : ''}<button data-do="listHand">Choose a shelf</button><button data-do="dropHand">Put back</button>`;
}
