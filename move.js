// Getting around and moving books: the next bookcase, and a list of every shelf. Dragging is in drag.js.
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
// Where on the shelf is always yours to choose: this opens the shelf with a plus sign at every spot. Only an empty shelf, or New arrivals, has nothing to choose
async function chooseSpot(to) { sel.clear(); mode = 'view'; if (to === 'arrivals' || !S.shelves[to]?.items.length) { await putDown(to, null); if (to !== 'arrivals') go('shelf-' + to); return; } go('shelf-' + to); }
const called = l => l.length === 1 ? '“' + (l[0].t || l[0].name || 'a trinket').slice(0, 60) + '”' : l.length + (l.every(isBook) ? ' books' : ' things');
function moveSheet(from, items, q0) {
  const here = S.shelves[from]?.case, chip = s => `<button type="button" class="chip" data-to="${s.id}">${esc(s.name)} <small>${s.id === from ? 'this shelf' : books(s)}</small></button>`, cs = walk(), order = [...cs.filter(q => q.id === here), ...cs.filter(q => q.id !== here)];
  const last = lately.map(id => S.shelves[id]).filter(s => s && s.id !== from).slice(0, 4), group = (key, h, l, cid) => l.length || cid ? `<section data-k="${esc(plain(key))}"><h3>${h}</h3><div class="chips">${l.map(chip).join('')}${cid ? `<button type="button" class="chip new" data-new="${cid}">+ New shelf</button>` : ''}</div></section>` : '';
  const alone = items.length === 1 && isBook(items[0]) && cur().p === 'shelf' && cur().id === from;
  open('Move ' + called(items), `<p class="err" id="ferr" role="alert"></p>${alone ? '<p><button type="button" class="quiet sm" id="mvn2">Take its neighbors along</button></p>' : ''}<label class="f">Find a shelf, bookcase or room<input id="mvq" type="search" autocomplete="off"></label><p class="mvh">Next you’ll choose the spot on the shelf.</p>
  <div id="mvl">${last.length ? `<section data-last><h3>Lately</h3><div class="chips">${last.map(s => `<button type="button" class="chip" data-to="${s.id}">${esc(s.name)} <small>${esc(S.cases[s.case]?.name || '')}</small></button>`).join('')}</div></section>` : ''}${order.map(q => group([q.r.name, S.cases[q.id].name].join(' '), `${esc(S.cases[q.id].name)} <small>${q.id === here ? 'this bookcase' : esc(q.r.name)}</small>`, shelvesOf(q.id), q.id)).join('')}${from !== 'arrivals' && S.shelves.arrivals ? group('new arrivals unshelved', 'Not on a shelf', [S.shelves.arrivals]) : ''}<p id="mvn" hidden>No shelf has that name.</p></div>`);
  $('#mvq').oninput = e => { const w = plain(e.target.value).split(' ').filter(Boolean); let any = false; sheet.querySelectorAll('#mvl section').forEach(x => { let n = 0; x.querySelectorAll('.chip').forEach(b => { const t = (x.dataset.k || '') + ' ' + plain(b.textContent), ok = w.every(q => t.includes(q)); b.hidden = !ok; n += ok; }); x.hidden = !n || !!w.length && 'last' in x.dataset; any ||= !x.hidden; }); $('#mvn').hidden = any; };
  if ($('#mvn2')) $('#mvn2').onclick = () => withOthers(items[0].id);
  sheet.querySelectorAll('[data-new]').forEach(b => b.onclick = async () => { // a shelf that isn't there yet, at the bottom of that bookcase
    const cid = b.dataset.new, c = S.cases[cid], l = shelvesOf(cid), ord = Math.max(0, ...l.map(s => s.ord)) + 1, xl = l[0]?.xl || ['Home', c.name, ''], id = newId();
    try { hush++; try { await db.doc('shelves/' + id).set({ case: cid, ord, name: 'New shelf', known: l.every(s => s.known), xl: [xl[0], xl[1], String(ord)], head: [`${c.name}, New shelf`], items: [] }); } finally { hush--; } hand = { from, items }; close(); mode = 'view'; await putDown(id, null); go('shelf-' + id); } catch (e) { toast(why(e)); }
  });
  Desk.on('move', () => ({ from, ids: items.map(b => b.id), q: $('#mvq')?.value || '' })); if (q0) { $('#mvq').value = q0; $('#mvq').oninput({ target: $('#mvq') }); }
  sheet.querySelectorAll('[data-to]').forEach(b => b.onclick = async () => { const to = b.dataset.to; hand = { from, items }; close(); await chooseSpot(to); });
}
// a shelf's items once `going` (from the shelf `from`) has been put down at `where`
function settled(list, from, going, where, sid) {
  const ids = new Set(going.map(b => b.id)), was = list.map(b => ({ ...b })); unbox(going, S.shelves[from]?.items || []); const group = bundle(going, S.shelves[from]?.items || []);
  for (const b of going) { if (where?.rise && b.lay === 'flat') rise(b); } const t = going.length === 1 && going[0].k ? going[0] : null;
  if (t && where?.cx != null) return placeTrinket(was, was.find(q => q.id === t.id) || t, where.cx, where.how, sid); if (t) { delete t.top; delete t.front; delete t.dx; }
  const rest = settlePiles(was, was.filter(b => !ids.has(b.id))); insert(rest, going, where, group); return rest;
}
// put down what is in hand, and stay on the page we're on. still = no falling into place: it's already there
async function putDown(sid, where, still) {
  const h = hand; if (!h) return; const ids = h.items.map(b => b.id), from = h.from, live = (S.shelves[from]?.items || []).filter(b => ids.includes(b.id)), copy = o => JSON.parse(JSON.stringify(o)); hand = null; sel.clear();
  try {
    if (!live.length) throw { message: 'Someone else has moved that already.' }; const undo = [...new Set([from, sid])].map(k => [k, copy(S.shelves[k].items)]), t = live.length === 1 && live[0].k ? live[0] : null, next = settled(S.shelves[sid].items, from, copy(live), where, sid);
    if (from === sid && JSON.stringify(next) === JSON.stringify(S.shelves[sid].items)) return render(true);
    if (!still) dropId = ids[0]; hush++; try { await change('shelves/' + sid, d => { d.items = settled(d.items, from, copy(live), where, sid); }); if (from !== sid) await takeOut(from, ids); } finally { hush--; }
    if (!t) noteShelf(sid); else if (cur().p === 'shelf' && cur().id === sid) toy = { sid, id: t.id }; if (!still) render(true);
    toast(from === sid ? 'Moved.' : `Moved to ${S.shelves[sid].name}.`, async () => { hush++; try { for (const [k, l] of undo) await change('shelves/' + k, d => { d.items = l; }); } finally { hush--; render(true); } }, 'Undo', 0, from !== sid && from !== 'removed' && cur().p === 'shelf' && cur().id === sid ? ['Go back', () => go('shelf-' + from)] : null);
  } catch (e) { render(true); toast(why(e)); }
}
