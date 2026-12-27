// The Clarke Library. Visitors look around; family members sign in from the menu to edit and to see private details.
// Data comes from store.js as documents:
//   rooms/<id>    {b, floor, ord, name, pub, wall, items:["case:<id>"|"prop:<kind>"]}   pub = the name visitors see
//   cases/<id>    {name, kind, wood, style}
//   shelves/<id>  {case, ord, name, known, xl:[Location,Bookcase,Shelf], head, items:[book|trinket, left to right]}   book.hide = family only
//   docs/legend, docs/photomap   the workbook's other two sheets, kept for the Excel download
const NAME = { wednesday: 'Wednesday', maple: 'Maple' };
const { esc } = Art, $ = s => document.querySelector(s), view = $('#view'), sheet = $('#sheet');
let db = Store.db, sample = null, assets = null, downloads = null, lim = {}, canEdit = false, access = {};
const S = { rooms: {}, cases: {}, shelves: {} }, got = {}, raw = new Map();
let mode = 'view', sel = new Set(), hand = null, pending = null, find = null, dropId = null, lastHash = '';
const isBook = b => !b.k;
const shelvesOf = id => Object.values(S.shelves).filter(s => s.case === id).sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
const books = s => s.items.filter(isBook).length, sum = l => l.reduce((a, s) => a + books(s), 0);
const roomOf = cid => Object.values(S.rooms).find(r => (r.items || []).includes('case:' + cid));
const nn = n => n.toLocaleString() + (n === 1 ? ' book' : ' books');
const placed = () => Object.values(S.shelves).filter(s => s.id !== 'removed');
const newId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const why = e => ({ unavailable: 'The library can’t be reached right now. Nothing was changed. Try again in a moment.', quota_exceeded: 'The library’s storage is full, so this could not be saved.', invalid_argument: 'Sign in from the menu to change the library.', offline: 'You seem to be offline. Check your connection and try again.', key: 'The GitHub key has expired or was removed. Put in a new one under Family settings.', noaccess: 'That GitHub key can’t save to the library. It needs the ClarkeLibrary repository, with Contents set to Read and write.', slow: 'GitHub is asking us to slow down. Try again in a few minutes.', wrong: 'That isn’t the family password.', nosetup: 'Family sign-in hasn’t been set up yet.', already: 'Family sign-in is already set up. Use the menu to sign in.', badfile: 'That isn’t the private library file.', changed: 'The family password was changed on another device. Sign out and sign in again.', missing: 'GitHub couldn’t find the library. Try again in a moment.', github: 'GitHub had a problem. Try again in a moment.', raced: 'Someone else was saving at the same moment. Try again.', revoked: 'The connection was lost. Reload the page.', resource_exhausted: 'Too many changes at once. Wait a moment and try again.' }[e?.code] || e?.message || 'Something went wrong. Try again.');

// ---------- saving. Each change re-reads the shelf first, so two people adding at once both keep their books.
const queue = {};
function change(path, fn) {
  const run = async () => {
    const ref = db.doc(path), s = await ref.get();
    if (s.metadata?.fromCache) throw { code: 'unavailable' };
    if (!s.exists) throw { message: 'That place no longer exists.' };
    const d = JSON.parse(JSON.stringify(s.data())); fn(d); await ref.set(d); return d;
  };
  const p = (queue[path] || Promise.resolve()).then(run); queue[path] = p.catch(() => { }); return p;
}
const insert = (items, add, before) => { let i = before ? items.findIndex(b => b.id === before) : -1; if (i < 0) i = items.length; if (items[i]?.on) for (const a of add) if (a.lay !== 'flat') a.on = true; items.splice(i, 0, ...add); };
const putIn = (sid, add, before) => change('shelves/' + sid, d => { d.items = d.items.filter(b => !add.some(a => a.id === b.id)); insert(d.items, add, before); });
const takeOut = (sid, ids) => change('shelves/' + sid, d => { d.items = d.items.filter(b => !ids.includes(b.id)); });
const after = (sid, id) => { const it = S.shelves[sid]?.items || [], i = it.findIndex(b => b.id === id); return it[i + 1]?.id || null; };
async function moveTo(from, to, moved, before) { await putIn(to, moved, before); if (from !== to) await takeOut(from, moved.map(b => b.id)); }

let toastT; function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 5000);
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = async () => { t.hidden = true; try { await undo(); toast('Undone.'); } catch (e) { toast(why(e)); } }; t.append(b); }
}

// ---------- pages
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
const crumb = l => `<nav class="crumb" aria-label="Where you are">${l.map(([h, t]) => `<a href="#${h}">${esc(t)}</a>`).join('')}</nav>`;
const isTall = () => innerWidth < 1080;
function home() {
  const byB = b => Object.values(S.rooms).filter(r => r.b === b).sort((a, c) => a.ord - c.ord), house = byB('house'), office = byB('office'), arrN = S.shelves.arrivals ? books(S.shelves.arrivals) : 0, arr = canEdit || arrN ? arrN : null;
  const count = r => sum((r.items || []).filter(i => i.startsWith('case:')).flatMap(i => shelvesOf(i.slice(5)))), tall = isTall();
  const a = Cottage.draw({ house, office, cases: S.cases, shelvesOf, count, arr, tall });
  view.innerHTML = `<section class="cottage${tall ? ' tall' : ''}"><div class="sign"><h1>${nn(sum(placed()))}, ${house.length + office.length} rooms</h1><p>Tap a room to go in.</p></div>${a.svg}</section>`; drawnTall = tall;
} let drawnTall = null;
function roomPage(id) {
  const r = S.rooms[id]; if (!r) return home(); const a = Art.room(r, S.cases, shelvesOf, true), cs = (r.items || []).filter(i => i.startsWith('case:')).map(i => i.slice(5)).filter(c => S.cases[c]);
  view.innerHTML = `<div class="wrap">${crumb([['home', 'All rooms']])}<div class="head"><div><h1>${esc(r.name)}</h1><p>${nn(sum(cs.flatMap(shelvesOf)))}. Tap a piece of furniture to open it.</p></div>${canEdit ? '<div class="acts"><button class="quiet" data-do="arrRoom">Rearrange the room</button></div>' : ''}</div></div><div class="stage rooms" style="--rh:${Math.round(Math.max(innerWidth < 640 ? 300 : 330, Math.min(innerHeight * .6, 540, document.documentElement.clientWidth / a.w * a.h)))}px;background:${Art.okHex(r.wall) ? r.wall : '#555'}">${a.svg}</div><div class="wrap"><ul class="list">${cs.map(c => `<li><a href="#case-${c}">${esc(S.cases[c].name)}<span>${nn(sum(shelvesOf(c)))}</span></a></li>`).join('')}</ul></div>`;
  $('.stage').querySelectorAll('.fur').forEach(g => press(g, () => leave(() => go(shelvesOf(g.dataset.case).length === 1 ? 'shelf-' + shelvesOf(g.dataset.case)[0].id : 'case-' + g.dataset.case), g)));
}
const edgeOf = (c, s) => c?.style === 'rainbow' && s.ord ? Art.RAINBOW[(s.ord - 1) % 7] : null;
function casePage(id) {
  const c = S.cases[id]; if (!c) return home(); const sh = shelvesOf(id), r = roomOf(id), loose = sh.filter(s => !s.known);
  view.innerHTML = `<div class="wrap">${crumb([['home', 'All rooms'], ...(r ? [['room-' + r.id, r.name]] : [])])}<div class="head"><div><h1>${esc(c.name)}</h1><p>${nn(sum(sh))} on ${sh.length} ${sh.length === 1 ? 'shelf' : 'shelves'}. Tap a shelf to see it up close.</p></div>${canEdit ? '<div class="acts"><button class="quiet" data-do="arrCase">Arrange shelves</button></div>' : ''}</div>
  ${canEdit && loose.length ? `<div class="note"><p>${loose.length === 1 ? 'One shelf’s place' : 'The top-to-bottom order of ' + loose.length + ' shelves'} hasn’t been confirmed yet.</p>${canEdit ? '<button data-do="arrCase">Set the order</button>' : ''}</div>` : ''}
  <div class="case" style="--w:${Art.okHex(c.wood) ? c.wood : '#7f4b36'}">${sh.map(s => `<a class="row" href="#shelf-${s.id}"><div class="win">${Art.shelf(s.items, c.wood || '#7f4b36', { minW: 3000, edge: edgeOf(c, s) }).svg}</div><div class="band"><span class="plate">${esc(s.name)} <small>${nn(books(s))}</small></span></div></a>`).join('') || '<p style="padding:20px">No shelves yet.</p>'}</div></div>`;
  view.querySelectorAll('.row').forEach(a => { a.querySelectorAll('[tabindex]').forEach(e => e.removeAttribute('tabindex')); a.querySelector('svg').setAttribute('aria-hidden', 'true'); });
}
function shelfPage(id, keep) {
  const s = S.shelves[id]; if (!s) return home(); const c = S.cases[s.case], r = c && roomOf(s.case), sibs = c ? shelvesOf(s.case) : [], at = sibs.findIndex(q => q.id === id), loose = !c, x = keep ? $('.stage')?.scrollLeft : 0;
  const adding = canEdit && (mode === 'add' || !!hand || !!pending), sh = Math.round(Math.min(460, Math.max(290, innerHeight * (innerWidth < 640 ? .5 : .54)))), n = sel.size;
  const a = Art.shelf(s.items, c?.wood || '#8a6a48', { add: adding, sel, hold: hand?.from === id ? new Set(hand.items.map(b => b.id)) : null, find, minW: Math.floor(document.documentElement.clientWidth / sh * 400), edge: edgeOf(c, s), label: s.name });
  const bar = adding ? `<p><b>${hand ? 'Tap a plus sign to put ' + (hand.items.length === 1 ? 'it' : 'them') + ' down.' : pending ? 'Tap a plus sign for its spot.' : 'Where does the new book go? Tap a plus sign.'}</b></p>${hand ? '' : '<button class="quiet" data-do="cancel">Cancel</button>'}`
    : mode === 'edit' ? (n ? `<p><b>${n === 1 ? '1 picked up' : n + ' picked up'}</b></p><button data-do="carry">Move</button><button class="quiet" data-do="lay">Lay flat or stand up</button><button class="bad" data-do="remove">Remove</button><button class="quiet" data-do="unsel">Put back</button>` : `<p>Tap books or trinkets to pick them up.</p><button class="quiet" data-do="trinket">Add a trinket</button><button class="quiet" data-do="match">Match to a photo</button><button class="quiet" data-do="rename">Rename shelf</button><button data-do="done">Done</button>`)
      : id === 'removed' ? '<p>Tap a book to put it back in New arrivals.</p>' : !canEdit ? '' : `<button data-do="${id === 'arrivals' ? 'pile' : 'add'}">${id === 'arrivals' ? 'Add books from photos' : 'Add a book'}</button><button class="quiet" data-do="edit">${id === 'arrivals' ? 'Pick up books to shelve' : 'Edit shelf'}</button>`;
  view.innerHTML = `<div class="wrap">${crumb([['home', 'All rooms'], ...(r ? [['room-' + r.id, r.name]] : []), ...(c ? [['case-' + s.case, c.name]] : [])])}<div class="head"><div><h1>${esc(s.name)}</h1><p>${nn(books(s))}${s.drift ? '. These change often, so “Match to a photo” is the quick way to update them.' : loose && id === 'arrivals' ? ' waiting for a spot.' : '.'}</p></div></div></div>
  <div class="stage shelf" style="--sh:${sh}px;--w:${Art.okHex(c?.wood) ? c.wood : '#8a6a48'}" tabindex="-1">${a.svg}</div><div class="wrap" style="padding-top:0"><div class="bar">${bar}${sibs.length > 1 && !adding && !n ? `<div class="updown">${at > 0 ? `<a class="btn" href="#shelf-${sibs[at - 1].id}">${c.kind === 'case' ? 'Shelf above' : 'Previous'}</a>` : ''}${at < sibs.length - 1 ? `<a class="btn" href="#shelf-${sibs[at + 1].id}">${c.kind === 'case' ? 'Shelf below' : 'Next'}</a>` : ''}</div>` : ''}</div></div>`;
  const st = $('.stage'); if (keep) st.scrollLeft = x;
  st.querySelectorAll('.bk').forEach(g => press(g, () => { const b = s.items.find(q => q.id === g.dataset.id); if (!b || adding) return; if (id === 'removed') return restore(b); if (mode === 'edit') { sel.has(b.id) ? sel.delete(b.id) : sel.add(b.id); return shelfPage(id, true); } b.k ? 0 : card(id, b.id); }));
  st.querySelectorAll('.plus').forEach(g => press(g, () => spot(id, s.items[+g.dataset.slot]?.id || null)));
  const f = dropId || find; if (f) { const g = st.querySelector(`[data-id="${CSS.escape(f)}"]`); if (g) { const q = g.getBoundingClientRect(), p = st.getBoundingClientRect(); st.scrollLeft += q.left - p.left - p.width / 2 + q.width / 2; const ago = Date.now() - dropAt; if (dropId) { if (ago > 700) dropAt = Date.now(); g.classList.add('drop'); g.style.animationDelay = `-${ago > 700 ? 0 : ago}ms`; clearTimeout(dropT); dropT = setTimeout(() => { dropId = null; }, 650); } } }
}
const press = (g, fn) => { g.addEventListener('click', fn); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); };
function leave(fn, from) { const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; if (calm || !from) return fn(); const r = from.getBoundingClientRect(), v = view.getBoundingClientRect(); view.style.transformOrigin = `${r.left + r.width / 2 - v.left}px ${r.top + r.height / 2 - v.top}px`; view.classList.add('go'); setTimeout(() => { view.classList.remove('go'); fn(); }, 190); }
const cur = () => { const m = /^#(room|case|shelf)-([a-z0-9-]+)$/.exec(location.hash); return m ? { p: m[1], id: m[2] } : { p: 'home' }; };
function render(keep) {
  if (!got.rooms || !got.cases || !got.shelves) return; const { p, id } = cur(), moved = location.hash !== lastHash;
  if (moved) { mode = 'view'; sel.clear(); if (!keep) scrollTo(0, 0); } lastHash = location.hash;
  if (!Object.keys(S.rooms).length) { view.innerHTML = '<p class="loading">The shelves are empty. No rooms have been added yet.</p>'; return; }
  ({ room: roomPage, case: casePage, shelf: shelfPage, home }[p])(id, !moved);
  if (moved) { view.classList.remove('come'); void view.offsetWidth; view.style.transformOrigin = '50% 30%'; view.classList.add('come'); }
  const h = $('#hand'); h.hidden = !hand; if (hand) { h.innerHTML = `<span>Carrying ${hand.items.length === 1 ? '“' + esc((hand.items[0].t || hand.items[0].name || 'a trinket').slice(0, 46)) + '”' : hand.items.length + ' things'}. Open any shelf and tap a plus.</span><button data-do="dropHand">Put back</button>`; }
}
addEventListener('hashchange', () => { find = findNext; findNext = null; render(); view.focus({ preventScroll: true }); }); let findNext = null, rz, dropAt = 0, dropT; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const p = cur().p; if (p === 'shelf' || p === 'home' && drawnTall !== isTall()) render(true); }, 200); });

// ---------- a chosen spot: put down what is in hand, place a trinket, or start a new book
async function spot(sid, before) {
  try {
    if (hand) {
      const h = hand, from = h.from, back = after(from, h.items[h.items.length - 1].id), ids = h.items.map(b => b.id); if (ids.includes(before)) { hand = null; return render(true); }
      const moved = h.items.map(b => { const { on, ...q } = b; return q; }); hand = null; dropId = ids[0]; mode = 'view'; sel.clear(); await moveTo(from, sid, moved, before); render(true);
      return toast(`Moved to ${S.shelves[sid].name}.`, () => moveTo(sid, from, h.items, back));
    }
    if (pending) { const t = { id: newId(), ...pending }; pending = null; dropId = t.id; await putIn(sid, [t], before); render(true); return toast('Placed.', () => takeOut(sid, [t.id])); }
    mode = 'view'; addSheet(sid, before); render(true);
  } catch (e) { render(true); toast(why(e)); }
}
async function restore(b) { try { await moveTo('removed', 'arrivals', [b], null); toast('Back in New arrivals.'); } catch (e) { toast(why(e)); } }

// ---------- sheets
const open = (title, html) => { sheet.innerHTML = `<div class="in"><button class="x" data-do="close" aria-label="Close">×</button><h2 id="sheetTitle">${esc(title)}</h2>${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const close = () => { draft = null; if (sheet.open) sheet.close(); }; sheet.addEventListener('close', () => { draft = null; job?.abort(); });
sheet.addEventListener('click', e => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (!draft && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close(); } });
const F = [['t', 'Title'], ['a', 'Author'], ['tr', 'Translator'], ['il', 'Illustrator'], ['pub', 'Publisher'], ['ed', 'Edition'], ['y1', 'Year first published'], ['y2', 'Year of this edition'], ['pg', 'Pages'], ['gr', 'Goodreads link'], ['dc', 'Date completed'], ['tm', 'Times read'], ['n', 'Notes'], ['ci', 'Christopher instructions']];
const flagged = (b, k) => b.fl === '*' || String(b.fl || '').split(',').includes(k);
function card(sid, id) {
  const s = S.shelves[sid], b = s.items.find(q => q.id === id); if (!b) return; const c = S.cases[s.case];
  const val = (k, v) => k === 'gr' && /^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">Open on Goodreads</a>` : esc(v);
  open(b.t || 'Untitled', `<dl class="facts">${F.slice(1).filter(([k]) => b[k] != null && b[k] !== '').map(([k, l]) => `<dt>${l}</dt><dd><span class="${flagged(b, k) ? 'flag' : ''}">${val(k, b[k])}</span></dd>`).join('')}<dt>Where</dt><dd>${esc([c?.name, s.name].filter(Boolean).join(', '))}</dd></dl>
  ${b.fl ? '<p><span class="flag">Yellow</span> means the detail still needs checking against the copy.</p>' : ''}${b.hide ? '<p><b>Family only.</b> Visitors don’t see this book.</p>' : ''}${canEdit ? `<p style="color:#6d5236">Spine ${b.src === 'photo' ? 'color and height come from your photo.' : b.src === 'pick' ? 'color was picked by hand.' : 'color is a stand-in until the shelf is matched to a photo.'}</p>` : ''}
  ${canEdit ? '<div class="foot"><button data-a="edit">Edit details</button><button class="quiet" data-a="move">Move</button><button class="bad" data-a="rm">Remove</button></div>' : ''}`);
  const on = (a, f) => { const q = sheet.querySelector(`[data-a=${a}]`); if (q) q.onclick = f; };
  on('edit', () => form(sid, { ...b }, null)); on('move', () => { close(); hand = { from: sid, items: [b] }; render(true); }); on('rm', () => { close(); removeThem(sid, [b]); });
}
async function removeThem(sid, list) {
  const back = after(sid, list[list.length - 1].id); mode = 'view'; sel.clear();
  try { const bk = list.filter(isBook); if (bk.length) await putIn('removed', bk, null); await takeOut(sid, list.map(b => b.id)); render(true); toast(list.length === 1 ? 'Removed.' : `Removed ${list.length}.`, async () => { await putIn(sid, list, back); if (bk.length) await takeOut('removed', bk.map(b => b.id)); }); } catch (e) { toast(why(e)); }
}
// the book form: used for typing by hand, checking what was read from a photo, and editing
let draft = null, job = null;
const COLS = ['#25304f', '#2f77b0', '#2f6b68', '#0f4a2a', '#55703f', '#6b2a20', '#a33f3a', '#c8602e', '#dfc08f', '#e6dcc6', '#b98a3c', '#7a5a2e', '#5a5a8c', '#7d2f4a', '#2c2a2e', '#f4f0e6'];
function form(sid, b, info) {
  const isNew = !b.id, before = info?.before ?? null, un = new Set(info?.unsure || []), miss = new Set(info?.missing || []), read = !!info?.read; draft = { sid, before, isNew, b, info };
  const inp = ([k, l]) => { const w = un.has(k) || (!isNew && flagged(b, k)), m = read && !w && miss.has(k), v = esc(b[k] ?? ''); return `<label class="f${w ? ' warn' : ''}">${l}${w ? ' <small>please check</small>' : m ? ' <small>not on the photo</small>' : ''}${k === 'n' || k === 'ci' ? `<textarea id="f-${k}" rows="2">${v}</textarea>` : `<input id="f-${k}" value="${v}" ${k === 'pg' || k === 'tm' ? 'inputmode="numeric"' : ''} ${k === 'dc' ? 'placeholder="2026-12-25"' : ''}>`}</label>`; };
  open(isNew ? (read ? 'Check what I read' : 'New book') : 'Edit details', `<p class="err" id="ferr" role="alert"></p>${read ? '<p>Yellow boxes are my best reading but need your eye.</p>' : ''}${F.slice(0, 2).map(inp).join('')}<div class="two">${F.slice(2, 9).map(inp).join('')}</div>${inp(F[9])}
  ${lim.webSearch ? '<p><button class="quiet" style="color:#fff" type="button" id="look">Look up pages and Goodreads link</button> <span id="lookOut"></span></p>' : ''}<div class="two">${F.slice(10, 12).map(inp).join('')}</div>${inp(F[12])}${isNew ? '' : inp(F[13])}
  <b>Spine color</b><div class="sw">${COLS.map(c => `<button type="button" data-c="${c}" aria-label="Color ${c}" aria-pressed="${b.col === c}" style="background:${c}"></button>`).join('')}<input type="color" id="f-col" aria-label="Any other color" value="${Art.okHex(b.col) ? b.col : Art.look({ ...b }).col}" style="width:52px;height:36px;padding:0"></div>
  <label class="chk"><input type="checkbox" id="f-hide" ${b.hide ? 'checked' : ''}><span>Family only: keep this book off the public site</span></label>
  <div class="foot"><button id="save">${isNew ? 'Put it on the shelf' : 'Save'}</button><button class="quiet" data-do="close">Cancel</button></div>`);
  let col = b.col; const orig = { ...b };
  sheet.querySelectorAll('.sw button').forEach(q => q.onclick = () => { col = q.dataset.c; $('#f-col').value = col; sheet.querySelectorAll('.sw button').forEach(z => z.setAttribute('aria-pressed', z === q)); });
  $('#f-col').oninput = e => { col = e.target.value; }; sheet.oninput = () => { draft && (draft.b = collect()); };
  const collect = () => { const o = { ...b }; for (const [k] of F) { const e = $('#f-' + k); if (!e) continue; const v = e.value.trim(); if (v === '') delete o[k]; else o[k] = ['pg', 'tm', 'y1', 'y2'].includes(k) && /^\d+$/.test(v) ? +v : v; } if ($('#f-hide')?.checked) o.hide = true; else delete o.hide; if (col && col !== orig.col) { o.col = col; o.src = 'pick'; delete o.lc; delete o.deco; } return o; };
  if ($('#look')) $('#look').onclick = () => lookup(collect(), un, orig);
  $('#save').onclick = async () => {
    const o = collect(); if (!o.t) { $('#ferr').textContent = 'A book needs a title.'; sheet.scrollTop = 0; $('#f-t').focus(); return; } $('#save').disabled = true;
    try {
      if (isNew) {
        const flags = [...un].filter(k => String(o[k] ?? '') === String(orig[k] ?? '') && o[k] != null); if (flags.length) { o.fl = flags.join(','); o.n = [o.n, 'Confirm against the copy: ' + flags.map(k => F.find(f => f[0] === k)[1].toLowerCase()).join(', ')].filter(Boolean).join(' | '); }
        o.id = newId(); o.added = today(); if (info?.photos?.length && assets) { o.ap = []; for (const p of info.photos) try { o.ap.push((await assets.upload(p)).id); } catch { } if (!o.ap.length) delete o.ap; }
        dropId = o.id; await putIn(sid, [o], before); close(); render(true); toast(`Added to ${S.shelves[sid].name}.`, () => takeOut(sid, [o.id]));
      } else {
        for (const k of String(o.fl === '*' ? F.map(f => f[0]).join() : o.fl || '').split(',')) if (k && String(o[k] ?? '') !== String(orig[k] ?? '')) { o.fl = (o.fl === '*' ? F.map(f => f[0]) : o.fl.split(',')).filter(q => q !== k).join(','); if (!o.fl) delete o.fl; }
        const swap = v => change('shelves/' + sid, d => { const i = d.items.findIndex(q => q.id === b.id); if (i < 0) throw { message: 'That book has moved. Open it again.' }; d.items[i] = v; }); await swap(o); close(); render(true); toast('Saved.', () => swap(orig));
      }
    } catch (e) { if ($('#ferr')) { $('#ferr').textContent = why(e); $('#save').disabled = false; sheet.scrollTop = 0; } else toast(why(e)); }
  };
}
const aiWhy = e => ({ bad_key: 'The Claude API key didn’t work. Check it under Family settings, or type the book in.', no_credit: 'The Claude API account is out of credit. Add some at console.anthropic.com, or type the book in.', offline: 'Claude couldn’t be reached. Check your connection, or type the book in.', rate_limited: 'Claude is busy or the usage limit was reached. Try again later, or type it in.', image_rejected: 'That photo couldn’t be opened. Try a JPEG or PNG.', images_unavailable: 'Photos can’t be read in this view. You can type the book in.', invalid_json: 'The photo came back unreadable. Try a sharper, straighter one.', refused: 'Claude couldn’t read that photo. Try another.' }[e?.code] || 'Reading didn’t finish. Try again, or type it in.');
async function shrink(file, max = 1600) { const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .87)); }
const ASK = `You are cataloging a personal library from photos. The photos show ONE book: its title page, perhaps also its copyright page or cover.
Copy only what is printed in the photos. Never fill a gap from memory: if something is not visible, use null.
Rules: "title" includes the subtitle after a colon, in normal title case. "author" is First Last, several joined with "; ". "edition" is the printed edition statement such as "2nd ed." or null. "year_edition" is the year this edition or printing was issued. "year_first" is the first publication year, only if the copyright page states it. "pages" only if a page count is printed. "publisher" is the imprint name without "Inc." or city.
"unsure" lists the keys whose value you had to guess at because of blur, glare or ambiguity. "spine_color" is the cover's main color as #rrggbb if a cover or spine is visible, else null.
Reply with only this JSON: {"title":"","author":null,"translator":null,"illustrator":null,"publisher":null,"edition":null,"year_first":null,"year_edition":null,"pages":null,"spine_color":null,"unsure":[]}`;
const MAP = { title: 't', author: 'a', translator: 'tr', illustrator: 'il', publisher: 'pub', edition: 'ed', year_first: 'y1', year_edition: 'y2', pages: 'pg' };
async function readBook(blobs, signal) {
  const j = await sample.json(ASK, { images: blobs, cache: false, signal }); if (!j || typeof j !== 'object') throw { code: 'invalid_json' };
  const b = {}, missing = []; for (const [k, f] of Object.entries(MAP)) { const v = j[k]; if (v == null || v === '') missing.push(f); else b[f] = /^\d{1,4}$/.test(String(v)) && 'y1y2pg'.includes(f) ? +v : String(v).slice(0, 400); }
  if (Art.okHex(j.spine_color)) { b.col = j.spine_color.toLowerCase(); b.src = 'photo'; }
  return { b, missing, unsure: (Array.isArray(j.unsure) ? j.unsure : []).map(k => MAP[k]).filter(Boolean) };
}
async function byIsbn(n) {
  const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${n}&format=json&jscmd=data`); if (!r.ok) throw {}; const j = (await r.json())['ISBN:' + n]; if (!j?.title) throw { none: true };
  const names = l => (l || []).map(q => q.name).filter(Boolean).slice(0, 4).join('; '), y = /\b(1[5-9]\d\d|20\d\d)\b/.exec(j.publish_date || ''), b = { t: [j.title, j.subtitle].filter(Boolean).join(': '), a: names(j.authors), pub: names(j.publishers), n: `ISBN ${n}. Details from Open Library.` }; if (y) b.y2 = +y[1]; if (+j.number_of_pages) b.pg = +j.number_of_pages; for (const k in b) if (b[k] === '') delete b[k]; return b;
}
const busy = t => `<div class="read"><svg width="124" height="66" viewBox="-20 -62 134 68" aria-hidden="true">${Art.dogBody(0, 0, 1, Math.random() < .5 ? 'wednesday' : 'maple')}<text class="zz" x="-2" y="-46" font-size="16" fill="#8a5a38">?</text></svg><div><b>${esc(t)}</b><br><span>This usually takes under a minute.</span></div></div>`;
function addSheet(sid, before) {
  const pics = [null, null, null], can = !!sample && !!lim.images, slot = (i, a, c) => `<label class="shot"><span><b>${a}</b>${c}</span><input type="file" accept="image/*" data-i="${i}"></label>`;
  open('Add a book', `${can ? `<p>Take or choose a photo of the title page. The copyright page helps too, because it has the year and edition.</p><p class="err" id="ferr" role="alert"></p><div class="shots">${slot(0, 'Title page', 'Take or choose a photo')}${slot(1, 'Copyright page', 'Optional')}</div><div class="shots" style="grid-template-columns:1fr">${slot(2, 'Cover or spine', 'Optional, for its color')}</div><div id="rd"></div><div class="foot"><button id="rdBtn">Read the photos</button><button class="quiet" id="byHand">Type it in instead</button></div>` : '<p class="err" id="ferr" role="alert"></p><p>To read title-page photos, add a Claude API key under Family settings.</p>'}<form id="isbnF" style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px"><label class="f">${can ? 'Or use the ISBN' : 'ISBN'} <small>10 or 13 digits, on the back cover or copyright page</small><input id="isbn" inputmode="text" autocomplete="off"></label><div class="foot"><button class="${can ? 'quiet' : ''}" id="isbnGo">Look it up</button>${can ? '' : '<button type="button" class="quiet" id="byHand">Type it in instead</button>'}</div></form>`);
  $('#isbnF').onsubmit = async e => { e.preventDefault(); const n = $('#isbn').value.replace(/[^0-9xX]/g, '').toUpperCase(); if (!/^(\d{9}[\dX]|\d{13})$/.test(n)) { $('#ferr').textContent = 'An ISBN has 10 or 13 digits.'; sheet.scrollTop = 0; return; } $('#isbnGo').disabled = true; $('#ferr').textContent = ''; try { const b = await byIsbn(n); if (sheet.open) form(sid, b, { before, missing: ['tr', 'il', 'y1'], unsure: [] }); } catch (x) { if ($('#ferr')) { $('#ferr').textContent = x.none ? 'Open Library doesn’t have that ISBN. You can type the book in.' : 'Open Library couldn’t be reached. Try again, or type the book in.'; $('#isbnGo').disabled = false; sheet.scrollTop = 0; } } };
  $('#byHand').onclick = () => form(sid, {}, { before }); if (!can) return; sheet.querySelector('.shots+.shots .shot').style.minHeight = '70px';
  sheet.querySelectorAll('.shot input').forEach(q => q.onchange = async () => { const f = q.files[0]; if (!f) return; const l = q.parentElement; try { const b = await shrink(f); pics[+q.dataset.i] = b; l.style.backgroundImage = `url(${URL.createObjectURL(b)})`; l.classList.add('has'); l.querySelector('span').textContent = 'Change photo'; $('#ferr').textContent = ''; } catch { $('#ferr').textContent = aiWhy({ code: 'image_rejected' }); } });
  $('#rdBtn').onclick = async () => {
    const bl = pics.filter(Boolean); if (!bl.length) { $('#ferr').textContent = 'Add a photo first, or type the book in.'; return; }
    $('#rdBtn').disabled = true; $('#ferr').textContent = ''; $('#rd').innerHTML = busy('Reading the pages…'); job = new AbortController();
    try { const r = await readBook(bl, job.signal); if (!sheet.open) return; form(sid, r.b, { before, unsure: r.unsure, missing: r.missing, read: true, photos: bl.slice(0, 2) }); }
    catch (e) { if (e?.code === 'cancelled' || !$('#rd')) return; $('#rd').innerHTML = ''; $('#rdBtn').disabled = false; $('#ferr').textContent = aiWhy(e); }
  };
}
async function lookup(b, un, orig) {
  const out = $('#lookOut'); if (!b.t) { out.textContent = 'Fill in the title first.'; return; } $('#look').disabled = true; out.textContent = 'Searching…';
  try {
    const j = await sample.json(`Find the page count, first publication year and Goodreads page for this exact edition of a book. Search the web and use only what the results say, never memory.\nTitle: ${b.t}\nAuthor: ${b.a || 'unknown'}\nPublisher: ${b.pub || 'unknown'}\nEdition: ${b.ed || 'unknown'}\nEdition year: ${b.y2 || 'unknown'}\nReply with only this JSON: {"pages":null,"pages_url":null,"year_first":null,"year_first_url":null,"goodreads_url":null,"same_edition":false}. Use null for anything the results do not state. "same_edition" is true only if the page count is for this publisher and edition.`, { webSearch: true, cache: false });
    if (!$('#look')) return; const u = v => /^https:\/\//.test(v || '') ? v : null, notes = [];
    if (+j.pages && !$('#f-pg').value) { $('#f-pg').value = +j.pages; notes.push(`Pages from ${u(j.pages_url) || 'web search'}${j.same_edition ? '' : ' (another edition, approximate)'}`); if (!j.same_edition) { un.add('pg'); orig.pg = +j.pages; $('#f-pg').parentElement.classList.add('warn'); } }
    if (+j.year_first && !$('#f-y1').value) { $('#f-y1').value = +j.year_first; notes.push(`First published year from ${u(j.year_first_url) || 'web search'}`); }
    if (u(j.goodreads_url) && /goodreads\.com/.test(j.goodreads_url) && !$('#f-gr').value) $('#f-gr').value = j.goodreads_url;
    if (notes.length) $('#f-n').value = [$('#f-n').value, ...notes].filter(Boolean).join(' | '); out.textContent = notes.length || $('#f-gr').value ? 'Filled in. Sources are in Notes.' : 'Nothing certain turned up.'; draft && sheet.oninput?.();
  } catch (e) { if ($('#lookOut')) out.textContent = e?.code === 'rate_limited' ? 'Usage limit reached. Try later.' : 'The search didn’t finish.'; } if ($('#look')) $('#look').disabled = false;
}
// a pile of books at once: one title page photo each, into New arrivals
function pileSheet() {
  if (!sample || !lim.images) return addSheet('arrivals', null);
  open('Add books from photos', `<p>Choose up to 12 title-page photos, one book per photo. Each book goes into New arrivals, ready to shelve.</p><p class="err" id="ferr" role="alert"></p><label class="shot"><span><b>Choose the photos</b>One title page each</span><input type="file" accept="image/*" multiple id="many"></label><div id="rd" aria-live="polite" style="margin-top:14px"></div><div class="foot"><button class="quiet" id="one">Add just one, with more photos</button></div>`);
  $('#one').onclick = () => addSheet('arrivals', null);
  $('#many').onchange = async e => {
    const fs = [...e.target.files].slice(0, 12); if (!fs.length) return; e.target.disabled = true; const done = [], bad = []; job = new AbortController(); const sig = job.signal;
    for (const [i, f] of fs.entries()) { if (sig.aborted) return; if ($('#rd')) $('#rd').innerHTML = busy(`Reading book ${i + 1} of ${fs.length}…`); try { const pic = await shrink(f), r = await readBook([pic], sig); if (!r.b.t) throw 0; const o = { ...r.b, id: newId(), added: today() }; if (r.unsure.length) { o.fl = r.unsure.join(','); o.n = 'Confirm against the copy'; } if (assets) try { o.ap = [(await assets.upload(pic)).id]; } catch { } await putIn('arrivals', [o], null); done.push(o.t); } catch (x) { if (x?.code === 'cancelled') return; bad.push(f.name); if (['bad_key', 'no_credit', 'offline', 'rate_limited'].includes(x?.code)) { bad.push(aiWhy(x)); break; } } }
    if (!$('#rd')) return; $('#rd').innerHTML = `<p><b>${done.length} added to New arrivals.</b></p>${done.map(t => `<div class="chk">${esc(t)}</div>`).join('')}${bad.length ? `<p class="err">Couldn’t read: ${esc(bad.join(', '))}</p>` : ''}<button data-do="close">Done</button>`; render(true);
  };
}
// match a whole shelf to a photo: colors, sizes, what is missing and what is new
function matchSheet(sid) {
  const s = S.shelves[sid]; if (!sample || !lim.images) return toast('To read shelf photos, add a Claude API key under Family settings.');
  open('Match to a photo', `<p>Take a straight-on photo of this shelf. I’ll copy the spine colors and heights, and tell you which books I can’t see and which look new. Nothing changes until you say so.</p><p class="err" id="ferr" role="alert"></p><label class="shot"><span><b>Shelf photo</b>Take or choose</span><input type="file" accept="image/*" id="sp"></label><div id="rd" style="margin-top:14px"></div>`);
  $('#sp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; $('#rd').innerHTML = busy('Looking along the shelf…'); job = new AbortController();
    try {
      const bk = s.items.filter(isBook), pic = await shrink(f, 2000), j = await sample.json(`This photo shows one bookshelf. Match it to this catalog list, numbered from 0:\n${bk.map((b, i) => `${i}. ${b.t}${b.a ? ' / ' + b.a : ''}`).join('\n')}\n\nReport only what you can see. For each listed book you can see: "i" its number, "c" the spine's main color as #rrggbb, "x" the lettering color as #rrggbb, "h" its height from 40 to 100 where the tallest book is 100, "l" one of "up", "flat", "face". Listed books you cannot see go in "missing". Books you can read that are not listed go in "extra" with the number of the listed book just left of it in "after" (or -1). Trinkets go in "trinkets" with "k" one of ${Object.keys(Art.T).join(', ')} and "after". "order" lists the seen numbers left to right.\nReply with only JSON: {"seen":[{"i":0,"c":"#334455","x":"#ffffff","h":80,"l":"up"}],"missing":[],"extra":[{"title":"","author":null,"after":0}],"trinkets":[{"k":"bell","after":0}],"order":[]}`, { images: [pic], cache: false, signal: job.signal, modelTier: 'complex' });
      if (!$('#rd')) return; const seen = (j.seen || []).filter(q => bk[q.i] && Art.okHex(q.c)), miss = (j.missing || []).filter(i => bk[i]).map(i => bk[i]), extra = (j.extra || []).filter(q => q.title).slice(0, 40), tk = (j.trinkets || []).filter(q => Art.T[q.k] && !s.items.some(b => b.k === q.k)).slice(0, 8);
      const ck = (id, t, on) => `<label class="chk"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${t}</span></label>`;
      $('#rd').innerHTML = ck('m-col', `<b>Use the photo’s colors and sizes</b> for ${seen.length} of ${bk.length} books`, true) + ck('m-ord', 'Put the books in the photo’s order', false) + (miss.length ? '<p style="margin-top:10px"><b>I couldn’t see these.</b> Tick any that are gone, and they’ll wait in New arrivals.</p>' + miss.map((b, i) => ck('m-x' + i, esc(b.t), false)).join('') : '') + (extra.length ? '<p style="margin-top:10px"><b>These look new.</b> Tick to add.</p>' + extra.map((b, i) => ck('m-n' + i, esc(b.title + (b.author ? ', ' + b.author : '')), false)).join('') : '') + (tk.length ? '<p style="margin-top:10px"><b>Trinkets</b></p>' + tk.map((q, i) => ck('m-t' + i, Art.T[q.k].n, true)).join('') : '') + '<div class="foot" style="margin-top:12px"><button id="apply">Update the shelf</button><button class="quiet" data-do="close">Leave it</button></div>';
      $('#apply').onclick = async () => {
        const on = i => $('#' + i)?.checked, old = JSON.parse(JSON.stringify(s.items)), out = miss.filter((_, i) => on('m-x' + i)); $('#apply').disabled = true;
        try {
          if (out.length) await putIn('arrivals', out, null);
          await change('shelves/' + sid, d => {
            const by = new Map(d.items.map(b => [b.id, b])); if (on('m-col')) for (const q of seen) { const b = by.get(bk[q.i].id); if (!b) continue; b.col = q.c.toLowerCase(); if (Art.okHex(q.x)) b.lc = q.x.toLowerCase(); b.src = 'photo'; if (q.l === 'flat') { b.lay = 'flat'; delete b.h; delete b.w; } else { if (q.l === 'face') b.lay = 'face'; else delete b.lay; if (q.l !== 'face') b.h = Math.round(140 + (Math.min(100, Math.max(40, +q.h || 75)) - 40) / 60 * 144); } }
            const at = (n, add) => { const a = bk[n], i = a ? d.items.findIndex(b => b.id === a.id) : -1; d.items.splice(i + 1, 0, add); };
            extra.forEach((q, i) => { if (on('m-n' + i)) at(q.after, { id: newId(), t: String(q.title).slice(0, 300), ...(q.author ? { a: String(q.author).slice(0, 200) } : {}), added: today(), fl: 't,a', n: 'Added from a shelf photo. Confirm against the copy.' }); }); tk.forEach((q, i) => { if (on('m-t' + i)) at(q.after, { id: newId(), k: q.k, name: Art.T[q.k].n }); });
            if (on('m-ord') && Array.isArray(j.order)) { const rank = new Map(j.order.map((n, r) => [bk[n]?.id, r])); let last = -1; d.items = d.items.map((b, i) => { if (rank.has(b.id)) last = rank.get(b.id); return [rank.has(b.id) ? last : last + .5, i, b]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(q => q[2]); }
            d.items = d.items.filter(b => !out.some(o => o.id === b.id));
          }); close(); mode = 'view'; render(true); toast('Shelf updated.', async () => { await change('shelves/' + sid, d => { d.items = old; }); if (out.length) await takeOut('arrivals', out.map(b => b.id)); });
        } catch (x) { if ($('#ferr')) $('#ferr').textContent = why(x); if ($('#apply')) $('#apply').disabled = false; }
      };
    } catch (x) { if (x?.code === 'cancelled' || !$('#rd')) return; $('#rd').innerHTML = ''; $('#ferr').textContent = aiWhy(x); e.target.value = ''; }
  };
}
function trinketSheet() {
  let k = 'dog', pos = 'top'; const draw = () => { open('Add a trinket', `<div class="tk">${Object.entries(Art.T).map(([q, t]) => `<button data-k="${q}" aria-pressed="${q === k}"><svg width="72" height="60" viewBox="-6 -92 ${t.w + 14} 96" aria-hidden="true">${t.d(0, 0)}</svg>${t.n}</button>`).join('')}</div><label class="f">Name <small>optional</small><input id="tkName" placeholder="Grandma’s bell"></label><label class="f">Where it sits<select id="tkPos"><option value="top">On top of the books</option><option value="">Between books</option><option value="front">In front of the books</option></select></label><div class="foot"><button id="tkGo">Choose its spot</button></div>`); $('#tkPos').value = pos; sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const nm = $('#tkName').value; k = b.dataset.k; pos = ['dog', 'maple', 'candle', 'board', 'cat'].includes(k) ? 'top' : k === 'frame' ? 'front' : ''; draw(); $('#tkName').value = nm; sheet.querySelector(`[data-k=${k}]`).focus(); }); $('#tkGo').onclick = () => { pending = { k, name: $('#tkName').value.trim() || Art.T[k].n }; const p = $('#tkPos').value; if (p) pending[p] = true; close(); mode = 'view'; render(true); }; }; draw();
}

// ---------- rearranging places
function arrange(title, rows, o) {
  const paint = f => {
    open(title, `${o.intro || ''}<p class="err" id="ferr" role="alert"></p><ul class="arr">${rows.map((r, i) => `<li><button data-m="-1" data-i="${i}" aria-label="Move ${esc(r.name)} up" ${i ? '' : 'disabled'}>↑</button><button data-m="1" data-i="${i}" aria-label="Move ${esc(r.name)} down" ${i < rows.length - 1 ? '' : 'disabled'}>↓</button>${r.fixed ? `<span>${esc(r.name)}</span>` : `<input type="text" data-n="${i}" aria-label="Name" value="${esc(r.name)}">`}${o.extra ? o.extra(r, i) : ''}${r.can ? `<button class="bad" data-d="${i}" aria-label="Delete ${esc(r.name)}">×</button>` : ''}</li>`).join('')}</ul>${o.more || ''}<div class="foot"><button id="arrSave">Save</button><button class="quiet" data-do="close">Cancel</button></div>`);
    sheet.querySelectorAll('[data-n]').forEach(e => e.oninput = () => { rows[+e.dataset.n].name = e.value; }); sheet.querySelectorAll('[data-m]').forEach(e => e.onclick = () => { const i = +e.dataset.i, j = i + +e.dataset.m; if (!rows[j]) return; [rows[i], rows[j]] = [rows[j], rows[i]]; const t = sheet.scrollTop; paint(); sheet.scrollTop = t; sheet.querySelector(`[data-i="${j}"][data-m="${e.dataset.m}"]`)?.focus(); }); sheet.querySelectorAll('[data-d]').forEach(e => e.onclick = () => { o.gone?.push(rows[+e.dataset.d]); rows.splice(+e.dataset.d, 1); paint(); });
    o.wire?.(paint); if (f) sheet.querySelector(`[data-n="${f}"]`)?.focus();
    $('#arrSave').onclick = async () => { if (rows.some(r => !r.name.trim())) { $('#ferr').textContent = 'Every line needs a name.'; return; } $('#arrSave').disabled = true; try { await o.save(rows); close(); render(true); toast('Saved.'); } catch (e) { if ($('#ferr')) { $('#ferr').textContent = why(e); $('#arrSave').disabled = false; } } };
  }; paint();
}
const slug = () => newId();
function arrCase(id) {
  const c = S.cases[id], gone = [], st = { known: shelvesOf(id).every(s => s.known), wood: c.wood }; const rows = shelvesOf(id).map(s => ({ id: s.id, name: s.name, top: s.ord === 0, can: !s.items.length }));
  arrange('Arrange shelves', rows, { gone, intro: '<p>Top of the list is the top of the bookcase.</p>', extra: (r, i) => `<label style="display:flex;align-items:center;gap:4px"><input type="checkbox" data-t="${i}" ${r.top ? 'checked' : ''} style="width:20px;height:20px">Sits on top of the case</label>`, more: `<p><button class="quiet" style="color:#fff" id="more">Add a shelf</button></p><label class="chk"><input type="checkbox" id="known" ${st.known ? 'checked' : ''}><span>This matches the real order, top to bottom</span></label><label class="f" style="margin-top:8px">Wood color<input type="color" id="wood" value="${Art.okHex(c.wood) ? c.wood : '#7f4b36'}"></label>`,
    wire: p => { $('#more').onclick = () => { rows.push({ id: null, name: 'New shelf', can: true }); p(rows.length - 1); }; $('#known').onchange = e => { st.known = e.target.checked; }; $('#wood').oninput = e => { st.wood = e.target.value; }; sheet.querySelectorAll('[data-t]').forEach(e => e.onchange = () => { rows[+e.dataset.t].top = e.target.checked; }); },
    save: async rs => { let n = 0; const xl = shelvesOf(id)[0]?.xl || ['Home', c.name, '']; for (const r of rs) { const ord = r.top ? 0 : ++n, num = r.top ? 'Top surface' : String(ord); if (r.id) await change('shelves/' + r.id, d => { d.name = r.name.trim(); d.ord = ord; d.known = st.known; if (c.kind === 'case' && st.known) d.xl = [d.xl[0], d.xl[1] === '?' ? xl[1] : d.xl[1], num]; }); else await db.doc('shelves/' + slug(r.name)).set({ case: id, ord, name: r.name.trim(), known: true, xl: [xl[0], c.name, num], head: [`${c.name}, ${r.name.trim()}`], items: [] }); } for (const g of gone) if (g.id && !S.shelves[g.id]?.items.length) await db.doc('shelves/' + g.id).delete(); if (st.wood !== c.wood) await change('cases/' + id, d => { d.wood = st.wood; }); } });
}
function arrRoom(id) {
  const r = S.rooms[id]; let wall = r.wall; const rows = (r.items || []).map(i => { const [t, k] = i.split(':'); return t === 'case' ? { key: i, id: k, name: S.cases[k]?.name || k, can: !shelvesOf(k).length } : { key: i, fixed: true, can: true, name: Art.PROPS[k]?.n || k }; });
  arrange('Rearrange the room', rows, { intro: '<p>Top of the list is the left side of the room.</p>', more: `<div class="two"><label class="f">Add furniture<select id="addProp"><option value="">Choose…</option>${Object.entries(Art.PROPS).filter(([k]) => k !== 'rug').map(([k, p]) => `<option value="${k}">${p.n}</option>`).join('')}</select></label><label class="f">Add something for books<select id="addCase"><option value="">Choose…</option><option value="case">Bookcase</option><option value="night">Nightstand with shelves</option><option value="table">Table or stack</option></select></label></div><label class="f">Wall color<input type="color" id="wall" value="${Art.okHex(wall) ? wall : '#6a6a5a'}"></label>`,
    wire: p => { $('#addProp').onchange = e => { const k = e.target.value; if (k) { rows.push({ key: 'prop:' + k, fixed: true, can: true, name: Art.PROPS[k].n }); p(); } }; $('#addCase').onchange = e => { const k = e.target.value; if (k) { rows.push({ key: null, kind: k, name: { case: 'New bookcase', night: 'New nightstand', table: 'New table' }[k], can: true }); p(rows.length - 1); } }; $('#wall').oninput = e => { wall = e.target.value; }; },
    save: async rs => { const items = []; for (const q of rs) { if (q.key?.startsWith('case:') && q.name.trim() !== S.cases[q.id]?.name) await change('cases/' + q.id, d => { d.name = q.name.trim(); }); if (!q.key) { const cid = slug(q.name), nm = q.name.trim(); await db.doc('cases/' + cid).set({ name: nm, kind: q.kind, wood: '#8a5a3a' }); await db.doc('shelves/' + slug(nm)).set({ case: cid, ord: 1, name: q.kind === 'table' ? 'Stack' : 'First shelf', known: true, xl: [r.b === 'office' ? 'Office' : 'Home', nm, '1'], head: [nm], items: [] }); q.key = 'case:' + cid; } items.push(q.key); } await change('rooms/' + id, d => { d.items = items; d.wall = wall; }); } });
}
function arrHouse() {
  const rows = Object.values(S.rooms).sort((a, b) => a.b.localeCompare(b.b) || b.floor - a.floor || a.ord - b.ord).map(r => ({ id: r.id, name: r.name, pub: r.pub || '', w: r.b === 'office' ? 'o' : String(r.floor), can: !(r.items || []).some(i => i.startsWith('case:')) })), gone = [];
  arrange('Rooms and floors', rows, { gone, intro: '<p>Rooms on the same floor go left to right in this order.</p>', extra: (r, i) => `<select data-w="${i}" aria-label="Floor for ${esc(r.name)}">${[['3', 'Attic'], ['2', 'Upstairs'], ['1', 'Downstairs'], ['0', 'Basement'], ['o', 'Work office']].map(([v, t]) => `<option value="${v}" ${r.w === v ? 'selected' : ''}>${t}</option>`).join('')}</select><input type="text" data-pub="${i}" aria-label="Name visitors see for ${esc(r.name)}" placeholder="Visitors see: ${esc(r.name)}" value="${esc(r.pub)}">`, more: '<p>The second box is the name visitors see. Leave it empty to show the real one.</p><p><button class="quiet" style="color:#fff" id="more">Add a room</button></p>', wire: p => { $('#more').onclick = () => { rows.push({ id: null, name: 'New room', pub: '', w: '1', can: true }); p(rows.length - 1); }; sheet.querySelectorAll('[data-w]').forEach(e => e.onchange = () => { rows[+e.dataset.w].w = e.value; }); sheet.querySelectorAll('[data-pub]').forEach(e => e.oninput = () => { rows[+e.dataset.pub].pub = e.value; }); },
    save: async rs => { for (const [i, r] of rs.entries()) { const v = { name: r.name.trim(), b: r.w === 'o' ? 'office' : 'house', floor: r.w === 'o' ? 1 : +r.w, ord: i + 1 }, pub = r.pub.trim(); if (r.id) { const o = S.rooms[r.id]; if ((o.pub || '') !== pub || Object.keys(v).some(k => o[k] !== v[k])) await change('rooms/' + r.id, d => { Object.assign(d, v); if (pub) d.pub = pub; else delete d.pub; delete d.guess; }); } else await db.doc('rooms/' + slug(r.name)).set({ ...v, ...(pub ? { pub } : {}), wall: '#5d7a72', items: [] }); } for (const g of gone) if (g.id) await db.doc('rooms/' + g.id).delete(); } });
}

// ---------- search, Wednesday's pick, Excel
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search($('#q').value); } }); $('#q').addEventListener('search', () => { if ($('#q').value) search($('#q').value); });
function showBook(sid, id) { close(); $('#q').value = ''; $('#q').blur(); if (location.hash === '#shelf-' + sid) { find = id; render(true); } else { findNext = id; go('shelf-' + sid); } }
function search(q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return; const hits = []; for (const s of placed()) for (const b of s.items) if (isBook(b)) { const h = norm([b.t, b.a, b.pub, b.il, b.tr].join(' ')); if (w.every(x => h.includes(x))) hits.push([norm(b.t).startsWith(w[0]) ? 0 : 1, s, b]); } hits.sort((a, b) => a[0] - b[0]);
  open(hits.length ? `${nn(hits.length)} found` : 'No match', hits.length ? hits.slice(0, 60).map(([, s, b], i) => `<button class="res" data-r="${i}"><b>${esc(b.t)}</b>${esc([b.a, [S.cases[s.case]?.name, s.name].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</button>`).join('') + (hits.length > 60 ? '<p style="margin-top:12px">Showing the first 60. Add another word to narrow it.</p>' : '') : `<p>Nothing in the catalog matches “${esc(q)}”. Some shelves still have unreadable spines, so it could be hiding.</p>`);
  sheet.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const [, s, k] = hits[+b.dataset.r]; showBook(s.id, k.id); });
}
function pick(e, who = 'wednesday') {
  const l = placed().flatMap(s => s.items.filter(b => isBook(b) && !b.dc && !+b.tm && !/^[[(]/.test(b.t || '(')).map(b => [s, b])); if (!l.length) return; const [s, b] = l[Math.floor(Math.random() * l.length)], c = S.cases[s.case];
  open(`${NAME[who]} picked this one`, `<div class="read"><svg width="150" height="70" viewBox="-20 -56 134 62" aria-hidden="true">${Art.dogBody(0, 0, 1, who)}</svg><div><b style="font-size:21px;line-height:1.2;display:block">${esc(b.t)}</b>${esc(b.a || '')}</div></div><p>No reading date is recorded for it. It’s on ${esc([c?.name, s.name].filter(Boolean).join(', '))}.</p><div class="foot"><button id="show">Show me</button><button class="quiet" data-do="pick" data-who="${who}">Pick another</button></div>`); $('#show').onclick = () => showBook(s.id, b.id);
}
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const HEAD = ['#', 'Location', 'Bookcase', 'Shelf (top to bottom)', 'Title', 'Author(s)', 'Translator', 'Illustrator', 'Publisher', 'Edition', 'Year first published', 'Year of Edition', 'Pages', 'Goodreads URL', 'Date Completed', 'Times Read', 'Notes', 'Christopher instructions', 'Photo'], KEYS = ['t', 'a', 'tr', 'il', 'pub', 'ed', 'y1', 'y2', 'pg', 'gr', 'dc', 'tm', 'n', 'ci', 'ph'];
async function buildExcel() {
  if (!window.ExcelJS) await script('exceljs.min.js'); const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Library Catalog', { views: [{ state: 'frozen', ySplit: 1 }] }); ws.addRow(HEAD).font = { bold: true };
  [6, 10, 26, 14, 52, 32, 18, 18, 26, 18, 12, 12, 8, 36, 14, 8, 60, 30, 28].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const rooms = Object.values(S.rooms).sort((a, b) => (a.b === 'office' ? 0 : 1) - (b.b === 'office' ? 0 : 1) || a.floor - b.floor || a.ord - b.ord), order = rooms.flatMap(r => (r.items || []).filter(i => i.startsWith('case:')).flatMap(i => shelvesOf(i.slice(5)))); for (const s of placed()) if (!order.includes(s) && (s.items.length)) order.push(s);
  let n = 0; for (const s of order) { const bk = s.items.filter(isBook); if (!bk.length) continue; const h = ws.addRow([(s.head || []).join(' / ') || s.name]); h.font = { bold: true }; h.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E2D5' } }; for (const b of bk) { const r = ws.addRow([++n, ...s.xl.map(x => /^\d+$/.test(x) ? +x : x), ...KEYS.map(k => b[k] ?? null)]); if (b.fl) KEYS.forEach((k, i) => { if (flagged(b, k)) r.getCell(i + 5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }; }); } }
  for (const id of ['legend', 'photomap']) { const d = (await db.doc('docs/' + id).get()).data?.(); if (d) { const w = wb.addWorksheet(d.title); for (const r of d.rows) w.addRow(JSON.parse(r)); w.getColumn(1).width = 90; } } return { wb, n };
}
async function excel() { toast('Building the spreadsheet…'); try { const { wb, n } = await buildExcel(), data = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); await downloads.save({ filename: `Clarke_Office_Library_Catalog_${today().replace(/-/g, '_')}.xlsx`, data }); toast(`Saved a spreadsheet of ${nn(n)}.`); } catch (e) { toast(e?.code ? 'The download was not saved.' : 'The spreadsheet couldn’t be built. Check your connection and try again.'); } }

// ---------- buttons
const DO = { toArrivals: () => go('shelf-arrivals'), toRemoved: () => go('shelf-removed'), signIn: signInSheet, signOut: doSignOut, settings: settingsSheet, retry: () => Store.retry().catch(() => { }), close, pick, excel, arrCase: () => arrCase(cur().id), arrRoom: () => arrRoom(cur().id), arrHouse, pile: pileSheet, add: () => { mode = 'add'; render(true); }, edit: () => { mode = 'edit'; render(true); }, done: () => { mode = 'view'; sel.clear(); render(true); }, cancel: () => { mode = 'view'; pending = null; render(true); }, unsel: () => { sel.clear(); render(true); }, dropHand: () => { hand = null; render(true); }, trinket: trinketSheet, match: () => matchSheet(cur().id),
  carry: () => { const s = S.shelves[cur().id]; hand = { from: s.id, items: s.items.filter(b => sel.has(b.id)) }; sel.clear(); mode = 'view'; render(true); }, remove: () => { const s = S.shelves[cur().id]; removeThem(s.id, s.items.filter(b => sel.has(b.id))); },
  lay: async () => { const s = cur().id, ids = [...sel], old = JSON.parse(JSON.stringify(S.shelves[s].items)); try { await change('shelves/' + s, d => { const f = d.items.filter(b => ids.includes(b.id) && isBook(b)), down = f.some(b => b.lay !== 'flat'); for (const b of f) { delete b.on; delete b.w; delete b.h; if (down) b.lay = 'flat'; else delete b.lay; } }); render(true); toast('Changed.', () => change('shelves/' + s, d => { d.items = old; })); } catch (e) { toast(why(e)); } },
  rename: () => { const s = S.shelves[cur().id]; open('Rename shelf', `<p class="err" id="ferr" role="alert"></p><label class="f">Shelf name<input id="nm" value="${esc(s.name)}"></label><div class="foot"><button id="ok">Save</button></div>`); $('#ok').onclick = async () => { const v = $('#nm').value.trim(); if (!v) { $('#ferr').textContent = 'Give the shelf a name.'; return; } const old = s.name; try { await change('shelves/' + s.id, d => { d.name = v; }); close(); render(true); toast('Renamed.', () => change('shelves/' + s.id, d => { d.name = old; })); } catch (e) { $('#ferr').textContent = why(e); } }; } };
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.dataset.sel && !b.disabled) { $('#menu').hidden = true; $('#menuBtn').setAttribute('aria-expanded', false); DO[b.dataset.do]?.(e, b.dataset.who); } else if (!e.target.closest('#menuBtn')) $('#menu').hidden = true; const a = e.target.closest('a.rm'); if (a) { e.preventDefault(); leave(() => go(a.getAttribute('href').slice(1)), a); } });
$('#menuBtn').onclick = () => { const m = $('#menu'), it = (d, t, w) => `<button data-do="${d}"${w ? ` data-who="${w}"` : ''}>${t}</button>`; m.innerHTML = (access.open ? it('excel', 'Download as Excel') + (canEdit ? it('arrHouse', 'Rooms and floors') : '') : '') + (canEdit || S.shelves.arrivals?.items.length ? it('toArrivals', 'New arrivals') : '') + (canEdit ? it('toRemoved', 'Removed books') : '') + it('pick', 'Let Wednesday pick', 'wednesday') + it('pick', 'Let Maple pick', 'maple') + '<hr>' + (access.open ? it('settings', 'Family settings') + it('signOut', 'Sign out') : it('signIn', 'Family sign-in')); m.hidden = !m.hidden; $('#menuBtn').setAttribute('aria-expanded', !m.hidden); };
document.addEventListener('keydown', e => { const g = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('g[data-do]'); if (g) { e.preventDefault(); DO[g.dataset.do]?.(e, g.dataset.who); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.open) { $('#menu').hidden = true; if (hand || pending || mode !== 'view') { hand = pending = null; mode = 'view'; sel.clear(); render(true); } } });

// ---------- the family door: sign in, sign out, settings, first setup
const pwBox = (id, l, ac, small = '') => `<label class="f">${l}${small ? ` <small>${small}</small>` : ''}<input type="password" id="${id}" autocomplete="${ac}" autocapitalize="off" spellcheck="false"></label>`;
const showPw = '<label class="chk"><input type="checkbox" id="pwShow"><span>Show what I type</span></label>', user = '<input type="text" name="username" autocomplete="username" value="Clarke family" hidden>';
const wirePw = () => { $('#pwShow').onchange = e => sheet.querySelectorAll('input[data-p],input[type=password]').forEach(q => { q.dataset.p = 1; q.type = e.target.checked ? 'text' : 'password'; }); };
async function working(btn, label, fn) { const t = btn.textContent; btn.disabled = true; btn.textContent = label; $('#ferr').textContent = ''; try { await fn(); return true; } catch (e) { if ($('#ferr')) { $('#ferr').textContent = why(e); sheet.scrollTop = 0; } else toast(why(e)); return false; } finally { btn.disabled = false; btn.textContent = t; } }
const WORDS5 = 'acorn amber anchor apple arbor atlas autumn badger bakery bamboo banjo barley basil beacon beaver birch biscuit blossom bluebird bramble breeze bridge brook butter button cabin camel candle canoe canyon caramel cedar cello cherry chestnut cider cinnamon clover cobalt comet copper coral cotton cricket crimson crocus daisy dapple desert dragon drizzle ember fable falcon fennel fern fiddle finch flannel forest fossil fountain foxglove garden garnet ginger glacier goblet granite gravel hammock harbor harvest hazel heron hickory honey horizon indigo island ivory jasmine jigsaw juniper kettle kitten ladder lagoon lantern larch lavender ledger lemon lilac linen lobster locket lupine magnet mango marble marigold meadow melody mitten monsoon mosaic mulberry nectar nutmeg oatmeal ocean olive onyx orchard otter oyster paddle paper parade pebble pepper pickle pigeon pillow pine planet plum pocket pollen poppy prairie puddle pumpkin puzzle quartz quill quilt rabbit radish raven ribbon river robin rocket rosemary saddle saffron sage salmon sandal sapphire scarlet sequoia shadow silver sparrow spiral spruce squash starling stone summit sunset tangerine teapot thicket thimble thistle thunder timber topaz trellis trumpet tulip tundra turnip turtle valley velvet violet waffle walnut warbler willow window winter wisteria wren yarrow zephyr zinnia'.split(' ');
const suggest = () => { const r = crypto.getRandomValues(new Uint32Array(6)); return [...r].map(n => WORDS5[n % WORDS5.length]).join(' '); };
const weak = p => p.trim().length < 14 ? 'Use at least 14 characters. Five or six random words work well.' : /^(.)\1+$/.test(p) || new Set(p.toLowerCase()).size < 6 || /clarke|library|password|wednesday|maple|123456/i.test(p) ? 'That one is too easy to guess. Leave out family names, the dogs, and words like “library”.' : '';
const newPw = `${pwBox('pw1', 'New family password', 'new-password')}${pwBox('pw2', 'The same password again', 'new-password')}<p><button type="button" class="quiet" style="color:#fff" id="pwIdea">Suggest one</button> <b id="pwOut" style="overflow-wrap:anywhere"></b></p>${showPw}<p>The locked data sits in a public place, so this password is its only protection. Make it long and random, and don’t use it anywhere else.</p>`;
const wireNew = () => { wirePw(); $('#pwIdea').onclick = () => { const s = suggest(); $('#pw1').value = $('#pw2').value = s; $('#pwOut').textContent = s; }; }, checkNew = () => { const a = $('#pw1').value, w = weak(a); if (w) throw { message: w }; if (a !== $('#pw2').value) throw { message: 'The two passwords don’t match.' }; return a; };
function signInSheet() {
  open('Family sign-in', `<p class="err" id="ferr" role="alert"></p><form id="inF">${user}${pwBox('pw', 'Family password', 'current-password')}${showPw}<label class="chk"><input type="checkbox" id="stay" checked><span>Stay signed in on this device</span></label><div class="foot"><button id="inGo">Sign in</button><button type="button" class="quiet" data-do="close">Cancel</button></div></form>`); wirePw(); $('#pw').focus();
  $('#inF').onsubmit = async e => { e.preventDefault(); const p = $('#pw').value; if (!p.trim()) { $('#ferr').textContent = 'Type the family password.'; return; } if (await working($('#inGo'), 'Unlocking…', () => Store.signIn(p, $('#stay').checked))) { close(); toast('Welcome home. You can edit now.'); } };
}
async function doSignOut() { try { await Store.signOut(); go('home'); toast('Signed out.'); } catch (e) { toast('Your last changes haven’t been saved yet, so you’re still signed in. ' + why(e)); } }
const TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=Clarke+Library&description=Saves+edits+from+the+library+website&target_name=EconChrisClarke&expires_in=365&contents=write';
const tokenHelp = `<ol style="margin:0 0 12px;padding-left:22px"><li><a href="${TOKEN}" target="_blank" rel="noopener">Open GitHub’s new key page</a>. Most of it is filled in.</li><li>Under <b>Repository access</b>, choose <b>Only select repositories</b>, then <b>ClarkeLibrary</b>.</li><li>Check that <b>Contents</b> says <b>Read and write</b>, then press <b>Generate token</b> and copy it.</li></ol>`;
function settingsSheet() {
  open('Family settings', `<p class="err" id="ferr" role="alert"></p>
  <form id="aiF"><h3>Reading photos</h3><p>${access.ai ? 'A Claude API key is saved, so title pages and shelves can be read from photos.' : 'Add a Claude API key to read title pages and shelves from photos. It’s paid for by use, separately from a Claude subscription.'} Get one at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>, and set a low monthly limit there.</p>${pwBox('aiKey', access.ai ? 'Replace the Claude API key' : 'Claude API key', 'off')}<div class="foot"><button id="aiGo">Test and save</button>${access.ai ? '<button type="button" class="bad" id="aiNo">Remove it</button>' : ''}</div></form>
  <form id="tkF"><h3>Saving to GitHub</h3><p>${access.readOnly ? '<b>The saved key has expired or was removed, so nobody can edit.</b> ' : ''}The key lasts a year. To replace it:</p>${tokenHelp}${pwBox('tk', 'New GitHub key', 'off')}<div class="foot"><button id="tkGo">Save the key</button></div></form>
  ${access.readOnly ? '' : `<form id="pwF"><h3>Family password</h3><p>Changing it signs everyone else out.</p>${user}${pwBox('pw0', 'Current password', 'current-password')}${newPw}<div class="foot"><button id="pwGo">Change the password</button></div></form>`}`);
  $('#aiF').onsubmit = async e => { e.preventDefault(); const k = $('#aiKey').value.trim(); if (!k) { $('#ferr').textContent = 'Paste the Claude API key first.'; sheet.scrollTop = 0; return; } if (await working($('#aiGo'), 'Testing…', async () => { try { await AI(k).test(); } catch (x) { throw { message: aiWhy(x).replace(', or type the book in', '').replace(' under Family settings', '') }; } await Store.setKeys({ ai: k }); })) { close(); toast('Photos can be read now.'); } };
  if ($('#aiNo')) $('#aiNo').onclick = async () => { if (await working($('#aiNo'), 'Removing…', () => Store.setKeys({ ai: null }))) { close(); toast('The Claude key was removed.'); } };
  $('#tkF').onsubmit = async e => { e.preventDefault(); const k = $('#tk').value.trim(); if (!k) { $('#ferr').textContent = 'Paste the GitHub key first.'; sheet.scrollTop = 0; return; } if (await working($('#tkGo'), 'Saving…', () => Store.setKeys({ token: k }))) { close(); toast('The new GitHub key works.'); } };
  if ($('#pwF')) { wireNew(); $('#pwF').onsubmit = async e => { e.preventDefault(); if (await working($('#pwGo'), 'Changing…', async () => { const p = checkNew(); await Store.setPassword($('#pw0').value, p); })) { close(); toast('The family password was changed.'); } }; }
}
function setupSheet() {
  open('Set up family editing', `<p class="err" id="ferr" role="alert"></p><p>You do this once. Everything you put in here is locked in this browser before it’s sent to GitHub.</p><form id="suF">
  <h3>1. The private library</h3><label class="f">Choose clarke-library-private.json<input type="file" id="suFile" accept=".json,application/json"></label>
  <h3>2. A GitHub key, so edits can be saved</h3>${tokenHelp}${pwBox('tk', 'Paste the GitHub key', 'off')}
  <h3>3. The family password</h3>${user}${newPw}<label class="chk"><input type="checkbox" id="stay" checked><span>Stay signed in on this device</span></label>
  <div class="foot"><button id="suGo">Lock it and start</button></div></form>`); wireNew();
  $('#suF').onsubmit = async e => { e.preventDefault(); if (await working($('#suGo'), 'Locking…', async () => { const f = $('#suFile').files[0]; if (!f) throw { message: 'Choose the private library file first.' }; let t; try { t = JSON.parse(await f.text()); } catch { throw { code: 'badfile' }; } const k = $('#tk').value.trim(); if (!k) throw { message: 'Paste the GitHub key first.' }; const p = checkNew(); await Store.setup(t, k, p, null, $('#stay').checked); })) { close(); go('home'); toast('All set. Your family can sign in from the menu.'); } };
}

// ---------- start
const DL = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
let sayT; function status(s, e) {
  const p = $('#pill'); clearTimeout(sayT); if (s === 'signedout') return toast('The family password was changed. Sign in again from the menu.'); if (s === 'cantopen') return toast('You’re signed in, but the family library couldn’t be opened just now. ' + why(e));
  p.hidden = false; p.className = s; p.innerHTML = s === 'saving' ? 'Saving…' : s === 'saved' ? 'Saved' : `<span>Not saved. ${esc(why(e))}</span>${['key', 'noaccess'].includes(e?.code) ? '<button data-do="settings">Settings</button>' : e?.code === 'changed' ? '' : '<button data-do="retry">Try now</button>'}`; if (s === 'saved') sayT = setTimeout(() => { p.hidden = true; }, 2200);
}
function start() {
  const slow = setTimeout(() => { if (!got.shelves) view.innerHTML = '<p class="loading">Still looking for the key…</p>'; }, 10000); let first = true;
  for (const n of ['rooms', 'cases', 'shelves']) db.collection(n).onSnapshot(s => {
    let fresh = !got[n]; for (const c of s.docChanges()) { const id = c.doc.id; if (c.type === 'removed') { delete S[n][id]; raw.delete(n + id); fresh = true; } else { const j = JSON.stringify(c.doc.data()); if (raw.get(n + id) !== j) { raw.set(n + id, j); S[n][id] = { ...JSON.parse(j), id }; fresh = true; } } } if (n === 'shelves') for (const q of Object.values(S.shelves)) q.items ||= [];
    got[n] = true; if (got.rooms && got.cases && got.shelves) { clearTimeout(slow); if (first) { first = false; render(); } else if (fresh && !view.classList.contains('go')) render(true); }
  });
  Store.start({ status, mode: m => { access = m; canEdit = m.edit; sample = m.edit && m.ai ? AI(m.ai) : null; lim = sample ? { images: {}, webSearch: {} } : {}; downloads = m.open ? DL : null; if (!m.edit) { mode = 'view'; sel.clear(); hand = pending = null; } document.body.classList.toggle('family', m.open); $('#menu').hidden = true; if (got.shelves) render(true); } })
    .then(async () => { if (location.hash === '#setup') { if (await Store.hasSetup().catch(() => false)) toast('Family sign-in is already set up. Use the menu to sign in.'); else setupSheet(); history.replaceState(null, '', location.pathname); } }, e => { clearTimeout(slow); view.innerHTML = `<p class="loading">${esc(why(e))}</p>`; });
}
start();
