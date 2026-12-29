// Getting around and moving books: the next bookcase, a list of every shelf, and dragging.
// Loaded before app.js; everything here runs later, when app.js is ready.

// ---------- the walk: every bookcase, in the order the house is drawn (top floor first, left to right, then the office)
const walkRooms = () => Object.values(S.rooms).sort((a, b) => (a.b === 'office') - (b.b === 'office') || (b.floor || 0) - (a.floor || 0) || a.ord - b.ord);
const walk = () => walkRooms().flatMap(r => (r.items || []).filter(i => i.startsWith('case:') && S.cases[i.slice(5)]).map(i => ({ id: i.slice(5), r })));
function beside(id) { const w = walk(), i = w.findIndex(q => q.id === id); return i < 0 || w.length < 2 ? null : { prev: w[(i + w.length - 1) % w.length], next: w[(i + 1) % w.length], here: w[i] }; }
function hop(id, low) {
  const n = beside(id); if (!n) return ''; const a = (q, cls, t) => `<a class="${cls}" href="#case-${q.id}"><small>${t}${q.r.id !== n.here.r.id ? ', ' + esc(q.r.name) : ''}</small><b>${esc(S.cases[q.id].name)}</b></a>`;
  return `<nav class="hop${low ? ' low' : ''}" aria-label="Other bookcases${low ? ', again' : ''}">${a(n.prev, 'pv', 'Previous')}${a(n.next, 'nx', 'Next')}</nav>`;
}
addEventListener('keydown', e => { if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.altKey && !e.ctrlKey && !e.metaKey && !sheet.open && cur().p === 'case' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) { const n = beside(cur().id); if (n) { e.preventDefault(); go('case-' + n[e.key === 'ArrowLeft' ? 'prev' : 'next'].id); } } });

// ---------- a list of every shelf
let lately = []; try { lately = JSON.parse(localStorage.getItem('lately') || '[]'); } catch { }
const noteShelf = id => { if (id === 'arrivals') return; lately = [id, ...lately.filter(x => x !== id)].slice(0, 6); try { localStorage.setItem('lately', JSON.stringify(lately)); } catch { } };
let exact = false;
const called = l => l.length === 1 ? '“' + (l[0].t || l[0].name || 'a trinket').slice(0, 60) + '”' : l.length + ' things';
function moveSheet(from, items) {
  const here = S.shelves[from]?.case, chip = s => `<button type="button" class="chip" data-to="${s.id}">${esc(s.name)} <small>${books(s)}</small></button>`, cs = walk(), order = [...cs.filter(q => q.id === here), ...cs.filter(q => q.id !== here)];
  const last = lately.map(id => S.shelves[id]).filter(s => s && s.id !== from).slice(0, 4), group = (key, h, l) => l.length ? `<section data-k="${esc(plain(key))}"><h3>${h}</h3><div class="chips">${l.map(chip).join('')}</div></section>` : '';
  open('Move ' + called(items), `<p class="err" id="ferr" role="alert"></p><label class="f">Find a shelf, bookcase or room<input id="mvq" type="search" autocomplete="off"></label>
  <label class="chk"><input type="checkbox" id="mvx" ${exact ? 'checked' : ''}><span>Let me choose the exact spot. Otherwise ${items.length === 1 ? 'it goes' : 'they go'} at the right end.</span></label>
  <div id="mvl">${last.length ? `<section data-last><h3>Lately</h3><div class="chips">${last.map(s => `<button type="button" class="chip" data-to="${s.id}">${esc(s.name)} <small>${esc(S.cases[s.case]?.name || '')}</small></button>`).join('')}</div></section>` : ''}${order.map(q => group([q.r.name, S.cases[q.id].name].join(' '), `${esc(S.cases[q.id].name)} <small>${q.id === here ? 'this bookcase' : esc(q.r.name)}</small>`, shelvesOf(q.id).filter(s => s.id !== from || exact))).join('')}${from !== 'arrivals' && S.shelves.arrivals ? group('new arrivals unshelved', 'Not on a shelf', [S.shelves.arrivals]) : ''}<p id="mvn" hidden>No shelf has that name.</p></div>`);
  $('#mvx').onchange = e => { exact = e.target.checked; };
  $('#mvq').oninput = e => { const w = plain(e.target.value).split(' ').filter(Boolean); let any = false; sheet.querySelectorAll('#mvl section').forEach(x => { let n = 0; x.querySelectorAll('.chip').forEach(b => { const t = (x.dataset.k || '') + ' ' + plain(b.textContent), ok = w.every(q => t.includes(q)); b.hidden = !ok; n += ok; }); x.hidden = !n || !!w.length && 'last' in x.dataset; any ||= !x.hidden; }); $('#mvn').hidden = any; };
  sheet.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => { const to = b.dataset.to; hand = { from, items }; close(); if ($('#mvx') ? exact : false) { sel.clear(); mode = 'view'; return go('shelf-' + to); } await putDown(to, null); });
}
// put down what is in hand, and stay on the page we're on
async function putDown(sid, where) {
  const h = hand; if (!h) return; const ids = h.items.map(b => b.id), from = h.from, live = (S.shelves[from]?.items || []).filter(b => ids.includes(b.id)); hand = null; sel.clear();
  try {
    if (!live.length) throw { message: 'Someone else has moved that already.' };
    const moved = live.map(b => { const { on, np, ...q } = JSON.parse(JSON.stringify(b)); if (where?.rise && q.lay === 'flat') rise(q); return q; }), undo = [...new Set([from, sid])].map(k => [k, JSON.parse(JSON.stringify(S.shelves[k].items))]);
    if (from === sid && where?.cx == null) { const was = S.shelves[sid].items, l = JSON.parse(JSON.stringify(was)), rest = settlePiles(l, l.filter(b => !ids.includes(b.id))); insert(rest, JSON.parse(JSON.stringify(moved)), where); if (JSON.stringify(rest) === JSON.stringify(was)) return render(true); }
    const t = moved.length === 1 && moved[0].k ? moved[0] : null; if (t && where?.cx == null) { delete t.top; delete t.front; delete t.dx; }
    dropId = ids[0]; if (t && where?.cx != null) { if (from !== sid) await moveTo(from, sid, moved, null); await change('shelves/' + sid, d => { d.items = placeTrinket(d.items, d.items.find(q => q.id === t.id) || t, where.cx, where.how, sid); }); } else await moveTo(from, sid, moved, where);
    if (!t) noteShelf(sid); else if (cur().p === 'shelf' && cur().id === sid) toy = { sid, id: t.id }; render(true);
    toast(from === sid ? 'Moved.' : `Moved to ${S.shelves[sid].name}.`, async () => { for (const [k, l] of undo) await change('shelves/' + k, d => { d.items = l; }); });
  } catch (e) { render(true); toast(why(e)); }
}

// ---------- dragging. A mouse drags at once; a finger holds for a moment first, so scrolling still works.
const Drag = (() => {
  const SPRING = '.hop a,.updown a,.crumb a,.list a,.fur,a.rm', HOLD = 330; let d = null, wait = null, quiet = 0;
  const scaleOf = svg => svg.getBoundingClientRect().height / svg.viewBox.baseVal.height;
  function begin(g, x, y) {
    const zone = zoneOf(g), s = zone && S.shelves[zone.sid], b = s?.items.find(q => q.id === g.dataset.id); if (!b || zone.sid === 'removed') return false;
    const many = sel.has(b.id) && cur().p === 'shelf' && mode === 'edit' ? s.items.filter(q => sel.has(q.id)) : [b], bb = g.getBBox(), k = scaleOf(g.ownerSVGElement), up = Math.max(1, Math.min(1.5, 120 / (bb.height * k)));
    const gh = document.createElement('div'); gh.id = 'ghost'; gh.innerHTML = `<svg viewBox="${bb.x} ${bb.y} ${bb.width} ${bb.height}" width="${bb.width * k * up}" height="${bb.height * k * up}">${g.innerHTML}</svg>${many.length > 1 ? `<b>${many.length}</b>` : ''}`; document.body.append(gh);
    const ln = document.createElement('div'); ln.id = 'gap'; ln.hidden = true; document.body.append(ln);
    d = { from: zone.sid, items: many, ids: new Set(many.map(q => q.id)), gh, ln, x, y, to: null, spring: null, since: 0, raf: 0 }; document.body.classList.add('dragging'); getSelection()?.removeAllRanges(); tick(); return true;
  }
  const zoneOf = e => { const w = e?.closest?.('.row'); if (w) return { sid: w.dataset.sid, el: w.querySelector('.win'), band: !!e.closest('.band') }; const st = e?.closest?.('.stage.shelf'); return st ? { sid: cur().id, el: st } : null; };
  function toySpot(z) { // a trinket goes exactly where it's let go: on top, in front, or between
    const b = d.items[0], t = Art.T[b.k] || Art.T.bell, svg = z.el.querySelector('svg'), k = scaleOf(svg), sb = svg.getBoundingClientRect(), L = layout(z.sid, S.shelves[z.sid].items.filter(q => q.id !== b.id)), cx = Math.max(44, (d.x - sb.left) / k), py = (d.y - sb.top) / k, under = L.pos.filter(p => p.x < cx + t.w / 2 - 6 && p.x + p.w > cx - t.w / 2 + 6);
    if (!under.length) return null; const top = Math.min(...under.map(p => p.top)), how = py < top + 26 ? 'top' : sits(b) ? 'front' : ''; if (!how) return null;
    return { where: { cx, how }, mark: { x: sb.left + (cx - t.w / 2) * k, y: sb.top + (how === 'top' ? top : 342) * k - 2, w: t.w * k, h: 4 } };
  }
  function spotAt(z) { // which gap is nearest, and where to draw the marker
    if (d.items.length === 1 && d.items[0].k && !z.band) { const q = toySpot(z); if (q) return q; }
    const items = S.shelves[z.sid].items, el = new Map([...z.el.querySelectorAll('.bk')].map(g => [g.dataset.id, g])), box = z.el.getBoundingClientRect(), svg = z.el.querySelector('svg'), k = scaleOf(svg), sb = svg.getBoundingClientRect(), floor = Math.min(box.bottom, sb.top + 342 * k), { x, y } = d;
    const R = b => { const g = el.get(b.id), e = g?.querySelector('.edge') || g; return e ? e.getBoundingClientRect() : null; }, ps = pilesOf(items), units = [], standing = d.items.every(b => !b.k && b.lay !== 'flat');
    for (let i = 0; i < items.length;) {
      const p = ps.find(q => q.from === i);
      if (p) { const fl = p.flats.filter(b => !d.ids.has(b.id)).map(b => [b, R(b)]).filter(q => q[1]), riders = items.slice(p.from + p.flats.length, p.end).filter(b => !d.ids.has(b.id) && b.on).map(b => [b, R(b)]).filter(q => q[1]); if (fl.length) units.push({ pile: fl, riders, l: Math.min(...fl.map(q => q[1].left)), r: Math.max(...fl.map(q => q[1].right)), t: Math.min(...fl.map(q => q[1].top)), id: fl[0][0].id }); i = p.end; continue; }
      const b = items[i++], r = !d.ids.has(b.id) && b.lay !== 'over' && !(b.k && (b.top || b.front)) && R(b); if (r) units.push({ id: b.id, l: r.left, r: r.right, up: !b.k && !b.lay });
    }
    const tall = (at, t, b) => ({ x: at - 2, y: t, w: 4, h: b - t }), flat = u => (at => ({ x: u.l, y: at - 2, w: u.r - u.l, h: 4 })), on = !z.band && units.find(u => u.pile && x >= u.l && x <= u.r);
    if (on) {
      const F = flat(on); if (d.items.every(b => !b.k) && (!on.riders.length || y > on.t - 4) && !(standing && y < on.t - 58 * Math.max(.6, k))) { const i = on.pile.findIndex(q => y < (q[1].top + q[1].bottom) / 2); return i < 0 ? { where: { id: on.pile.at(-1)[0].id, how: 'under' }, mark: F(on.pile.at(-1)[1].bottom) } : { where: { id: on.pile[i][0].id, how: 'pile' }, mark: F(on.pile[i][1].top) }; }
      const n = on.riders.find(q => x < (q[1].left + q[1].right) / 2); return n ? { where: { id: n[0].id, how: 'up' }, mark: tall(n[1].left, on.t - 90 * k, on.t) } : { where: { id: on.id, how: 'last' }, mark: tall(on.riders.length ? on.riders.at(-1)[1].right : on.l + 8, on.t - 90 * k, on.t) };
    }
    const n = z.band ? -1 : units.findIndex(u => x < (u.l + u.r) / 2), u = units[n], p = n < 0 ? units.at(-1) : units[n - 1], at = u ? p ? (p.r + u.l) / 2 : u.l - 3 : p ? p.r + 4 : sb.left + 36 * k;
    return { where: { id: u?.id || null, how: u?.pile ? 'beside' : '', rise: !!(p?.up || u?.up) }, mark: tall(Math.min(Math.max(at, box.left + 3), box.right - 5), floor - 150 * k, floor) };
  }
  function tick() {
    if (!d) return; d.raf = requestAnimationFrame(tick); const { x, y } = d; d.gh.style.transform = d.items.length === 1 && d.items[0].k ? `translate(${x}px,${y}px) translate(-50%,-88%)` : `translate(${x}px,${y}px) translate(${x > innerWidth - 90 ? 'calc(-100% - 16px)' : '16px'},-78%) rotate(4deg)`;
    const at = document.elementFromPoint(x, y), z = zoneOf(at), sp = at?.closest?.(SPRING);
    // near the edges, the page or the shelf slides along
    const e = 84, v = y < e + 40 ? y - e - 40 : y > innerHeight - e ? y - innerHeight + e : 0; if (v && cur().p !== 'shelf' && !sp) scrollBy(0, v / 6);
    if (z && !z.band) { const b = z.el.getBoundingClientRect(), l = Math.max(0, b.left), r = Math.min(innerWidth, b.right), h = x < l + 46 ? x - l - 46 : x > r - 46 ? x - r + 46 : 0; if (h) z.el.scrollLeft += h / 4; }
    // resting on a link or a piece of furniture opens it, still carrying the book
    if (sp !== d.spring) { d.spring?.classList.remove('spring'); d.spring = sp || null; d.since = performance.now(); sp?.classList.add('spring'); }
    else if (sp && performance.now() - d.since > 700) { const h = sp.dataset.case ? '#' + (shelvesOf(sp.dataset.case).length === 1 ? 'shelf-' + shelvesOf(sp.dataset.case)[0].id : 'case-' + sp.dataset.case) : sp.getAttribute('href'); d.spring = null; d.to = null; location.hash = h; return; }
    if (z && z.sid !== 'removed' && S.shelves[z.sid]) { const q = spotAt(z); d.to = { sid: z.sid, where: q.where }; Object.assign(d.ln.style, { left: q.mark.x + 'px', top: q.mark.y + 'px', width: q.mark.w + 'px', height: q.mark.h + 'px' }); d.ln.hidden = false; } else { d.to = null; d.ln.hidden = true; }
    for (const g of view.querySelectorAll('.bk:not(.held)')) if (d.ids.has(g.dataset.id)) g.classList.add('held');
  }
  function end(drop) {
    clearTimeout(wait?.t); wait = null; if (!d) return false; const q = d; d = null; cancelAnimationFrame(q.raf); q.gh.remove(); q.ln.remove(); q.spring?.classList.remove('spring'); document.body.classList.remove('dragging'); view.querySelectorAll('.held').forEach(g => g.classList.remove('held')); quiet = Date.now();
    if (drop && q.to) { const keep = mode; hand = { from: q.from, items: q.items }; putDown(q.to.sid, q.to.where).then(() => { if (keep === 'edit' && cur().p === 'shelf') { mode = 'edit'; render(true); } }); } else if (drop) toast('Put back. Let go over a shelf to move it.'); return true;
  }
  const can = e => canEdit && !hand && !pending && mode !== 'add' && !sheet.open && ['shelf', 'case'].includes(cur().p) && e.target.closest?.('#view .bk');
  addEventListener('mousedown', e => { const g = e.button === 0 && can(e); if (g) wait = { g, x: e.clientX, y: e.clientY, mouse: true }; });
  addEventListener('mousemove', e => { if (d) { d.x = e.clientX; d.y = e.clientY; e.preventDefault(); if (e.buttons === 0) end(false); } else if (wait?.mouse && Math.hypot(e.clientX - wait.x, e.clientY - wait.y) > 6) { const w = wait; wait = null; begin(w.g, e.clientX, e.clientY); } });
  addEventListener('mouseup', () => { end(true); });
  addEventListener('dragstart', e => { if (e.target.closest?.('#view')) e.preventDefault(); });
  // Listeners sit on the touched element itself, so they keep working after the page behind the finger changes.
  addEventListener('touchstart', e => {
    if (d || wait) { if (e.touches.length > 1) { end(false); } return; } const g = e.touches.length === 1 && can(e); if (!g) return; const t = e.touches[0], el = e.target; wait = { g, x: t.clientX, y: t.clientY };
    const move = m => { const q = m.touches[0]; if (d) { m.preventDefault(); d.x = q.clientX; d.y = q.clientY - 26; } else if (wait && Math.hypot(q.clientX - wait.x, q.clientY - wait.y) > 9) { clearTimeout(wait.t); wait = null; } };
    const off = drop => m => { el.removeEventListener('touchmove', move); el.removeEventListener('touchend', done); el.removeEventListener('touchcancel', stop); if (end(drop) && m.cancelable) m.preventDefault(); }, done = off(true), stop = off(false);
    el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', done, { passive: false }); el.addEventListener('touchcancel', stop);
    wait.t = setTimeout(() => { const w = wait; wait = null; if (w && w.g.isConnected && begin(w.g, w.x, w.y - 26)) navigator.vibrate?.(15); }, HOLD);
  }, { passive: true });
  addEventListener('contextmenu', e => { if (d || wait && !wait.mouse) e.preventDefault(); });
  addEventListener('click', e => { if (Date.now() - quiet < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && d) { e.stopImmediatePropagation(); end(false); } }, true); addEventListener('blur', () => end(false));
  return { on: () => !!d };
})();
