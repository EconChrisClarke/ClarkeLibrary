// The Clarke Library. Visitors look around; family members sign in from the menu to edit and to see private details.
// Data comes from store.js as documents:
//   rooms/<id>    {b, floor, ord, name, pub, wall, items:["case:<id>"|"prop:<kind>"]}   pub = the name visitors see
//   cases/<id>    {name, kind, wood, style}
//   shelves/<id>  {case, ord, name, known, xl:[Location,Bookcase,Shelf], head, items:[book|trinket, left to right]}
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
const why = e => ({ old: 'This page has been open a while and the site has changed. Refresh to keep editing.', unavailable: 'The library can’t be reached right now. Nothing was changed. Try again in a moment.', quota_exceeded: 'The library’s storage is full, so this could not be saved.', invalid_argument: 'Sign in from the menu to change the library.', offline: 'You seem to be offline. Check your connection and try again.', key: 'The GitHub key has expired or was removed. Put in a new one under Family settings.', noaccess: 'That GitHub key can’t save to the library. It needs the ClarkeLibrary repository, with Contents set to Read and write.', slow: 'GitHub is asking us to slow down. Try again in a few minutes.', wrong: 'That isn’t the family password. If it was changed in the last few minutes, wait five minutes and try again.', nosetup: 'Family sign-in hasn’t been set up yet.', already: 'Family sign-in is already set up. Use the menu to sign in.', badfile: 'That isn’t the private library file.', changed: 'The family password was changed on another device. Sign out and sign in again.', missing: 'GitHub couldn’t find the library. Try again in a moment.', github: 'GitHub had a problem. Try again in a moment.', raced: 'Someone else was saving at the same moment. Try again.', revoked: 'The connection was lost. Reload the page.', resource_exhausted: 'Too many changes at once. Wait a moment and try again.' }[e?.code] || e?.message || 'Something went wrong. Try again.');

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
// ---------- how books sit. A run of flat books is one pile, top book first; "np" starts a new pile. Books with "on" stand on the pile before them.
const isFlat = b => b && !b.k && b.lay === 'flat';
function pilesOf(items) { // [{from, flats, end}]: end is just past the books and trinkets standing on it
  const out = []; for (let i = 0; i < items.length;) { if (!isFlat(items[i])) { i++; continue; } const p = { from: i, flats: [items[i++]] }; while (isFlat(items[i]) && !items[i].np) p.flats.push(items[i++]); while (i < items.length && !isFlat(items[i]) && (items[i].on || items[i].k && (items[i].top || items[i].front) && items[i + 1]?.on)) i++; p.end = i; out.push(p); } return out;
}
function settlePiles(was, items, as = new Map()) { // after a change: piles that were apart stay apart, and nothing "stands on" a pile that has gone
  const home = new Map(); pilesOf(was).forEach((p, n) => p.flats.forEach(b => home.set(b.id, n))); for (const [id, v] of as) home.set(id, v); let base = false;
  items.forEach((b, i) => { const p = items[i - 1]; if (isFlat(b)) { if (isFlat(p) && home.get(p.id) !== home.get(b.id)) b.np = true; else delete b.np; base = true; delete b.on; } else { delete b.np; if (b.on && !base) delete b.on; if (!b.on && !(b.k && (b.top || b.front))) base = false; } }); return items;
}
const lie = b => { delete b.on; delete b.w; b.lay = 'flat'; }, rise = b => { if (b.lay) delete b.w; delete b.on; delete b.lay; };
// where: null = the right end, an id = before it, or {id, how}: 'pile' = lying in that pile just above that book, 'under' = just below it, 'up' = standing on the pile, 'last' = standing right of the others on it, 'beside' = left of the pile
const insert = (items, add, where, group) => { // group: which pile each lying book came from, when several move together
  const was = items.slice(); let { id, how } = where && typeof where === 'object' ? where : { id: where }; let i = id ? items.findIndex(b => b.id === id) : -1; if (i < 0) i = items.length; const as = new Map(), ps = pilesOf(items), n = ps.findIndex(p => i >= p.from && i < p.end);
  if (n >= 0 && how === 'under') { how = 'pile'; i++; } if (n >= 0 && how === 'last') { how = 'up'; i = ps[n].end; }
  for (const a of add) { if (n >= 0 && how === 'pile') { if (a.k) a.on = true; else { lie(a); as.set(a.id, n); } } else if (n >= 0 && how === 'up') { if (!isFlat(a)) a.on = true; } else if (!how && items[i]?.on && !isFlat(a)) a.on = true; if (isFlat(a) && !as.has(a.id)) as.set(a.id, group?.get(a.id) || 'new'); }
  if (n >= 0 && how === 'pile' && add.some(a => a.k)) { items.splice(ps[n].end, 0, ...add.filter(a => a.k)); add = add.filter(a => !a.k); } items.splice(i, 0, ...add); settlePiles(was, items, as);
};
function sit(items, ids, how, pile) { // turn the picked books: 'stand' | 'flat' | 'face' | 'over', or 'pile' | 'up' on the pile whose top book is `pile`
  const was = items.map(b => ({ ...b })), picked = items.filter(b => ids.includes(b.id) && isBook(b)), rest = items.filter(b => !picked.includes(b)), as = new Map(); if (!picked.length) return items;
  const at = items.indexOf(picked[0]), old = pilesOf(items).find(p => at >= p.from && at < p.end); let i = items.slice(0, at).filter(b => rest.includes(b)).length;
  if (how === 'pile' || how === 'up') { const p = pilesOf(rest).find(q => q.flats.some(b => b.id === pile)); if (!p) throw { message: 'That pile has changed. Try again.' }; const n = pilesOf(was).findIndex(q => q.flats.some(b => b.id === pile)); i = how === 'pile' ? p.from : p.end; for (const b of picked) if (how === 'pile') { lie(b); as.set(b.id, n); } else { rise(b); b.on = true; } }
  else {
    const left = old && pilesOf(rest).find(p => p.flats.some(b => old.flats.includes(b))); if (left) i = left.end; // off a pile: down on the shelf, just right of it
    for (const b of picked) if (how === 'flat') { lie(b); as.set(b.id, 'new'); } else { rise(b); if (how !== 'stand') { b.lay = how; delete b.w; } }
    if (how === 'over') for (let k = 0; k < 4 && !(rest[i] && !rest[i].k && !rest[i].lay) && i > 0 && !rest[i - 1].k && !rest[i - 1].lay; k++) i--; // it needs books under it
  }
  rest.splice(i, 0, ...picked); items.splice(0, items.length, ...rest); return settlePiles(was, items, as);
}
const putIn = (sid, add, before) => change('shelves/' + sid, d => { const was = d.items; d.items = d.items.filter(b => !add.some(a => a.id === b.id)); settlePiles(was, d.items); insert(d.items, add, before); });
const takeOut = (sid, ids) => change('shelves/' + sid, d => { const was = d.items; d.items = settlePiles(was, was.filter(b => !ids.includes(b.id))); });
const after = (sid, id) => { const it = S.shelves[sid]?.items || [], i = it.findIndex(b => b.id === id); return it[i + 1]?.id || null; };
let hush = 0; // while a move is under way, the page waits and is drawn once, when it's done
async function moveTo(from, to, moved, before) { const ids = moved.map(b => b.id); unbox(moved, S.shelves[from]?.items || []); hush++; try { await putIn(to, moved, before); if (from !== to) await takeOut(from, ids); } finally { hush--; } }
// Books that move together keep how they were stacked: piles stay apart, and what stood on a pile that comes along still does
function bundle(going, home) {
  const ids = new Set(going.map(b => b.id)), group = new Map(), stay = new Set(); pilesOf(home).forEach((p, n) => { const fl = p.flats.filter(b => ids.has(b.id)); fl.forEach(b => group.set(b.id, 'g' + n)); if (fl.length) home.slice(p.from, p.end).forEach(b => stay.add(b.id)); });
  for (const b of going) { delete b.np; if (!stay.has(b.id)) delete b.on; } return group;
}
// a book that goes while others stay behind leaves their box
const BOX = ['bx', 'bc', 'bh', 'bw', 'bs'], unbox = (going, home) => { const ids = new Set(going.map(b => b.id)); for (const b of going) if (b.bx && home.some(q => q.bx === b.bx && !ids.has(q.id))) for (const k of BOX) delete b[k]; return going; };

let toastT; function toast(msg, undo, label = 'Undo', ms = 0, also = null) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || (undo ? 9000 : 5000));
  if (undo) { const b = document.createElement('button'); b.textContent = label; b.onclick = async () => { t.hidden = true; try { await undo(); if (label === 'Undo') toast('Undone.'); } catch (e) { toast(why(e)); } }; t.append(b); }
  if (also) { const b = document.createElement('button'); b.className = 'quiet'; b.textContent = also[0]; b.onclick = () => { t.hidden = true; also[1](); }; t.append(b); }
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
const drawn = {}; // how each shelf was last drawn, so a trinket lands where it's seen
const edgeOf = (c, s) => c?.style === 'rainbow' && s.ord ? Art.RAINBOW[(s.ord - 1) % 7] : null;
function casePage(id) {
  const c = S.cases[id]; if (!c) return home(); const sh = shelvesOf(id), r = roomOf(id), loose = sh.filter(s => !s.known);
  view.innerHTML = `<div class="wrap">${crumb([['home', 'All rooms'], ...(r ? [['room-' + r.id, r.name]] : [])])}<div class="head"><div><h1>${esc(c.name)}</h1><p>${nn(sum(sh))} on ${(n => n + (n === 1 ? ' shelf' : ' shelves'))(sh.filter(s => s.ord !== 0).length)}${sh.some(s => s.ord === 0) ? ' and the top' : ''}. ${hand ? 'Choose where it goes.' : 'Tap a shelf to see it up close.' + (canEdit ? matchMedia('(pointer:coarse)').matches ? ' To move a book, hold it until it lifts. Then drag it, or let go and tap its new spot.' : ' Drag a book to move it, or hold it, let go, and click its new spot.' : '')}</p></div>${canEdit ? '<div class="acts"><button class="quiet" data-do="arrCase">Arrange shelves</button></div>' : ''}</div>
  ${canEdit && loose.length ? `<div class="note"><p>${loose.length === 1 ? 'One shelf’s place' : 'The top-to-bottom order of ' + loose.length + ' shelves'} hasn’t been confirmed yet.</p>${canEdit ? '<button data-do="arrCase">Set the order</button>' : ''}</div>` : ''}
  ${hop(id)}<div id="cs"></div>${hop(id, true)}</div>`;
  // the case is as wide as its books need, and thinner shelves get slightly thicker books, so there's little bare wood
  const wood = Art.okHex(c.wood) ? c.wood : '#7f4b36', room = $('#cs').clientWidth - 8, least = innerWidth < 640 ? .383 : .44, need = sh.map(s => Art.span(s.items)).sort((a, b) => a - b);
  const V = Math.round(Math.min(room / least, Math.max(560, (need[need.length >> 1] || 0) * 1.12, (need.at(-1) || 0) * .72))), k = Math.min(.62, Math.max(least, room / V));
  const row = s => `<a class="row" data-sid="${s.id}" href="#shelf-${s.id}"><div class="win">${Art.shelf(s.items, wood, drawn[s.id] = { minW: V, fill: [V - 6, .72, 1.5], edge: edgeOf(c, s), open: s.ord === 0 }).svg}</div><div class="band"><span class="plate">${esc(s.name)} <small>${nn(books(s))}</small></span></div></a>${hand ? `<button class="here" data-put="${s.id}" aria-label="Put it on ${esc(s.name)}">Put ${hand.items.length === 1 ? 'it' : 'them'} here</button>` : ''}`, tops = sh.filter(s => s.ord === 0), rest = sh.filter(s => s.ord !== 0);
  $('#cs').innerHTML = `<div class="cs" style="--w:${wood};--k:${k};width:${Math.floor(Math.min(room, V * k)) + 8}px">${tops.length ? `<div class="tops">${tops.map(row).join('')}</div>` : ''}${rest.length || !tops.length ? `<div class="case">${rest.map(row).join('') || '<p style="padding:20px">No shelves yet.</p>'}</div>` : ''}</div>`;
  view.querySelectorAll('.row').forEach(a => { a.querySelectorAll('[tabindex]').forEach(e => e.removeAttribute('tabindex')); a.querySelector('svg').setAttribute('aria-hidden', 'true'); }); view.querySelectorAll('[data-put]').forEach(b => { b.onclick = () => chooseSpot(b.dataset.put); });
  if (dropId) { const g = view.querySelector(`.row [data-id="${CSS.escape(dropId)}"]`); if (g) { g.classList.add('drop'); clearTimeout(dropT); dropT = setTimeout(() => { dropId = null; }, 650); } }
}
function redrawRows(sids) { // after a drag: just the shelves that changed, so the bookcase keeps its size and place
  const c = S.cases[cur().id], wood = Art.okHex(c?.wood) ? c.wood : '#7f4b36'; for (const sid of new Set(sids)) { const r = view.querySelector(`.row[data-sid="${CSS.escape(sid)}"]`), s = S.shelves[sid]; if (!r || !s || !drawn[sid]) continue; r.querySelector('.win').innerHTML = Art.shelf(s.items, wood, drawn[sid]).svg; r.querySelectorAll('.win [tabindex]').forEach(e => e.removeAttribute('tabindex')); r.querySelector('svg').setAttribute('aria-hidden', 'true'); r.querySelector('.plate small').textContent = nn(books(s)); }
  const p = view.querySelector('.head p'); if (p) p.textContent = p.textContent.replace(/^[\d,]+ books?/, nn(sum(shelvesOf(cur().id))));
}
let anchor = null; // the book picked up last, for shift-click
const picked = s => s.items.filter(b => sel.has(b.id)), between = s => { const l = s.items.map((b, i) => sel.has(b.id) && isBook(b) ? i : -1).filter(i => i >= 0); return l.length < 2 ? [] : s.items.slice(l[0], l.at(-1)).filter(b => isBook(b) && !sel.has(b.id)); };
const oneBox = s => { const l = picked(s).filter(isBook), r = l[0] && Art.boxRun(s.items, s.items.indexOf(l[0])); return !!r && l.length > 1 && r[1] - r[0] === l.length && l.every(b => b.bx === l[0].bx); };
function editBar(s) {
  const n = sel.size, bk = picked(s).filter(isBook), gap = between(s).length, touch = matchMedia('(pointer:coarse)').matches; if (!n) return `<p>Tap books to pick them up. For a whole row, tap its first and last book.${touch ? '' : ' Or drag them.'}</p><button class="quiet" data-do="all">Pick up all</button><button class="quiet" data-do="trinket">Add a trinket</button><button class="quiet" data-do="rename">Rename shelf</button><button data-do="done">Done</button>`;
  return `<p><b>${n} picked up.</b>${bk.length === 1 && n === 1 ? ' Tap the last book of a row to take the ones between too.' : ''}</p>${gap ? `<button data-do="between">Add the ${gap === 1 ? 'one' : gap} between</button>` : ''}<button data-do="carry">Move</button>${bk.length > 1 ? `<button class="quiet" data-do="${oneBox(s) ? 'unboxAll' : 'boxUp'}">${oneBox(s) ? 'Take out of the box' : 'Put in one box'}</button>` : ''}${bk.length ? '<button class="quiet" data-do="turn">Turn or stack</button><button class="quiet" data-do="look">Change look</button>' : n === 1 ? '<button class="quiet" data-do="toy">Shift it</button>' : ''}<button class="bad" data-do="remove">Remove</button><button class="quiet" data-do="unsel">Put back</button>`;
}
async function boxUp(out) {
  const sid = cur().id, s = S.shelves[sid], bk = picked(s).filter(isBook), ids = bk.map(b => b.id), lying = bk.filter(b => b.lay || b.on).length, old = JSON.parse(JSON.stringify(s.items)), had = bk.find(b => b.bx) || {}, bx = newId();
  try {
    await change('shelves/' + sid, d => { if (out) { for (const b of d.items) if (ids.includes(b.id)) for (const k of BOX) delete b[k]; return; } sit(d.items, ids, 'stand'); for (const b of d.items) if (ids.includes(b.id)) { for (const k of BOX) { if (had[k] == null) delete b[k]; else b[k] = had[k]; } b.bx = bx; } });
    render(true); const g = view.querySelector('.box') && view.querySelector(`.bk[data-id="${CSS.escape(ids[0])}"]`); g?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    toast(out ? 'Out of the box.' : `${ids.length} books in one box.${lying ? ` ${lying === 1 ? 'One that was' : lying + ' that were'} lying down now ${lying === 1 ? 'stands' : 'stand'}.` : ''} “Change look” sets its color and size.`, () => change('shelves/' + sid, d => { const m = new Map(old.map(b => [b.id, b])); d.items = d.items.length === old.length && d.items.every(b => m.has(b.id)) ? old : d.items.map(b => m.get(b.id) || b); }));
  } catch (e) { toast(why(e)); }
}
const withOthers = id => { close(); mode = 'edit'; sel.clear(); sel.add(id); anchor = id; render(true); }; // from one book's sheets: start a group with it
function shelfPage(id, keep) {
  const s = S.shelves[id]; if (!s) return home(); const c = S.cases[s.case], r = c && roomOf(s.case), sibs = c ? shelvesOf(s.case) : [], at = sibs.findIndex(q => q.id === id), loose = !c, x = keep ? $('.stage')?.scrollLeft : 0;
  const adding = canEdit && (mode === 'add' || !!hand || !!pending), sh = Math.round(Math.min(460, Math.max(290, innerHeight * (innerWidth < 640 ? .5 : .54)))), n = sel.size, nb = c && beside(s.case), near = nb && shelvesOf(nb.prev.id).length && shelvesOf(nb.next.id).length ? nb : null;
  const a = Art.shelf(s.items, c?.wood || '#8a6a48', drawn[id] = { add: adding, sel, hold: hand?.from === id ? new Set(hand.items.map(b => b.id)) : null, find, minW: Math.floor(document.documentElement.clientWidth / sh * 400), fill: [Math.floor(document.documentElement.clientWidth / sh * 400) - 6, 1, 1.5], snug: true, open: !!c && s.ord === 0, edge: edgeOf(c, s), label: s.name });
  const bar = adding ? `<p><b>${hand ? 'Tap a plus sign to put ' + (hand.items.length === 1 ? 'it' : 'them') + ' down.' : pending ? 'Tap a plus sign for its spot.' : 'Where does the new book go? Tap a plus sign.'}</b></p>${hand ? '' : '<button class="quiet" data-do="cancel">Cancel</button>'}`
    : mode === 'edit' ? editBar(s)
      : id === 'removed' ? '<p>Tap a book to put it back in New arrivals.</p>' : !canEdit ? '' : `<button data-do="${id === 'arrivals' ? 'pile' : 'add'}">${id === 'arrivals' ? 'Add books from photos' : 'Add a book'}</button><button class="quiet" data-do="edit">${id === 'arrivals' ? 'Pick up books to shelve' : 'Edit shelf'}</button>${id === 'arrivals' ? '' : '<button class="quiet" data-do="match">Update from a photo</button>'}`;
  view.innerHTML = `<div class="wrap">${crumb([['home', 'All rooms'], ...(r ? [['room-' + r.id, r.name]] : []), ...(c ? [['case-' + s.case, c.name]] : [])])}<div class="head"><div><h1>${esc(s.name)}</h1><p>${nn(books(s))}${s.drift ? '. These change often, so “Update from a photo” is the quick way to update them.' : loose && id === 'arrivals' ? ' waiting for a spot.' : '.'}</p></div></div></div>
  <div class="stage shelf" style="--sh:${sh}px;--w:${Art.okHex(c?.wood) ? c.wood : '#8a6a48'};--wall:${Art.okHex(r?.wall) ? r.wall : '#2a5a52'}" tabindex="-1">${a.svg}</div><div class="wrap" style="padding-top:0"><div class="bar">${bar}${c && (!adding || hand) && !n ? `<div class="updown">${at > 0 ? `<a class="btn" href="#shelf-${sibs[at - 1].id}">${c.kind === 'case' ? 'Shelf above' : 'Previous'}</a>` : near ? `<a class="btn far" href="#shelf-${shelvesOf(near.prev.id).at(-1)?.id}">Previous bookcase</a>` : ''}${at < sibs.length - 1 ? `<a class="btn" href="#shelf-${sibs[at + 1].id}">${c.kind === 'case' ? 'Shelf below' : 'Next'}</a>` : near ? `<a class="btn far" href="#shelf-${shelvesOf(near.next.id)[0]?.id}">Next bookcase</a>` : ''}</div>` : ''}</div></div>`;
  const st = $('.stage'); if (keep) st.scrollLeft = x;
  st.querySelectorAll('.bk').forEach(g => press(g, e => { const b = s.items.find(q => q.id === g.dataset.id); if (!b || adding) return; if (id === 'removed') return restore(b); if (mode === 'edit') { const a = e?.shiftKey && anchor !== b.id ? s.items.findIndex(q => q.id === anchor && sel.has(q.id)) : -1; if (a >= 0) { const z = s.items.indexOf(b); s.items.slice(Math.min(a, z), Math.max(a, z) + 1).filter(isBook).forEach(q => sel.add(q.id)); } else sel.has(b.id) ? sel.delete(b.id) : sel.add(b.id); anchor = b.id; return shelfPage(id, true); } b.k ? canEdit && pickToy(id, b.id) : card(id, b.id); }));
  st.querySelectorAll('.plus').forEach(g => press(g, () => spot(id, s.items[+g.dataset.slot]?.id ? { id: s.items[+g.dataset.slot].id, how: g.dataset.how } : null)));
  const f = dropId || find; if (f) { const g = st.querySelector(`[data-id="${CSS.escape(f)}"]`); if (g) { const q = g.getBoundingClientRect(), p = st.getBoundingClientRect(); st.scrollLeft += q.left - p.left - p.width / 2 + q.width / 2; const ago = Date.now() - dropAt; if (dropId) { if (ago > 700) dropAt = Date.now(); g.classList.add('drop'); g.style.animationDelay = `-${ago > 700 ? 0 : ago}ms`; clearTimeout(dropT); dropT = setTimeout(() => { dropId = null; }, 650); } } }
}
const press = (g, fn) => { g.addEventListener('click', fn); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } }); };
function leave(fn, from) { const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; if (calm || !from) return fn(); const r = from.getBoundingClientRect(), v = view.getBoundingClientRect(); view.style.transformOrigin = `${r.left + r.width / 2 - v.left}px ${r.top + r.height / 2 - v.top}px`; view.classList.add('go'); setTimeout(() => { view.classList.remove('go'); fn(); }, 190); }
const cur = () => { const m = /^#(room|case|shelf)-([a-z0-9-]+)$/.exec(location.hash); return m ? { p: m[1], id: m[2] } : { p: 'home' }; };
function render(keep) {
  if (!got.rooms || !got.cases || !got.shelves) return; const { p, id } = cur(), moved = location.hash !== lastHash; if (!moved && hush) return; if (!moved && Drag.busy()) return Drag.later();
  if (moved) { mode = 'view'; sel.clear(); toy = null; if (!keep) scrollTo(0, 0); } lastHash = location.hash;
  if (!Object.keys(S.rooms).length) { view.innerHTML = '<p class="loading">The shelves are empty. No rooms have been added yet.</p>'; return; }
  ({ room: roomPage, case: casePage, shelf: shelfPage, home }[p])(id, !moved);
  if (moved) { view.classList.remove('come'); void view.offsetWidth; view.style.transformOrigin = '50% 30%'; view.classList.add('come'); }
  handBar(); Drag.redrawn();
  toyBar();
}
addEventListener('hashchange', () => { find = findNext; findNext = null; render(); view.focus({ preventScroll: true }); }); let findNext = null, rz, dropAt = 0, dropT; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const p = cur().p; if (p === 'shelf' || p === 'case' || p === 'home' && drawnTall !== isTall()) render(true); }, 200); });

// ---------- a chosen spot: put down what is in hand, place a trinket, or start a new book
async function spot(sid, before) {
  try {
    if (hand) {
      const h = hand, ids = h.items.map(b => b.id); const mate = ids.includes(before?.id) && (before.how === 'pile' || before.how === 'up') && pilesOf(S.shelves[sid].items).find(p => p.flats.some(b => b.id === before.id))?.flats.find(b => !ids.includes(b.id)); if (ids.includes(before?.id) && !mate) { hand = null; return render(true); }
      if (mate) before = { id: mate.id, how: before.how }; mode = 'view'; return putDown(sid, before);
    }
    if (pending) { const t = { id: newId(), ...pending }; pending = null; dropId = t.id; await putIn(sid, [t], before); toy = { sid, id: t.id }; render(true); return toast('Placed.', () => takeOut(sid, [t.id])); }
    mode = 'view'; addSheet(sid, before); render(true);
  } catch (e) { render(true); toast(why(e)); }
}
async function restore(b) { try { await moveTo('removed', 'arrivals', [{ ...b }], null); render(true); toast('Back in New arrivals.'); } catch (e) { toast(why(e)); } }

// ---------- sheets
const open = (title, html) => { Desk.off(); sheet.reread = sheet.oninput = null; sheet.innerHTML = `<div class="in"><button class="x" data-do="close" aria-label="Close">×</button><h2 id="sheetTitle">${esc(title)}</h2>${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const close = () => { draft = null; job?.abort(); Desk.off(); Desk.pics(null); if (sheet.open) sheet.close(); }; sheet.addEventListener('close', () => { if (sheet.open) return; draft = null; job?.abort(); Desk.off(); Desk.pics(null); });
sheet.addEventListener('click', e => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (!draft && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close(); } });
const F = [['t', 'Title'], ['a', 'Author'], ['tr', 'Translator'], ['il', 'Illustrator'], ['pub', 'Publisher'], ['ed', 'Edition'], ['y1', 'Year first published'], ['y2', 'Year of this edition'], ['pg', 'Pages'], ['gr', 'Goodreads link'], ['dc', 'Date completed'], ['tm', 'Times read'], ['n', 'Notes'], ['ci', 'Christopher instructions']];
const flagged = (b, k) => b.fl === '*' || String(b.fl || '').split(',').includes(k);
function card(sid, id) {
  const s = S.shelves[sid], b = s.items.find(q => q.id === id); if (!b) return; const c = S.cases[s.case];
  const val = (k, v) => k === 'gr' && /^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">Open on Goodreads</a>` : esc(v);
  open(b.t || 'Untitled', `<dl class="facts">${F.slice(1).filter(([k]) => b[k] != null && b[k] !== '').map(([k, l]) => `<dt>${l}</dt><dd><span class="${flagged(b, k) ? 'flag' : ''}">${val(k, b[k])}</span></dd>`).join('')}<dt>Where</dt><dd>${esc([c?.name, s.name].filter(Boolean).join(', '))}</dd></dl>
  ${b.fl ? '<p><span class="flag">Yellow</span> means the detail still needs checking against the copy.</p>' : ''}${canEdit ? `<p style="color:#6d5236">Spine ${b.src === 'photo' ? 'color and height come from your photo.' : b.src === 'pick' ? 'look was chosen by hand.' : 'color is a stand-in until the shelf is updated from a photo.'}</p>` : ''}
  ${canEdit ? '<div class="foot"><button data-a="edit">Edit details</button><button class="quiet" data-a="move">Move</button><button class="quiet" data-a="turn">Turn or stack</button><button class="quiet" data-a="look">Change its look</button><button class="bad" data-a="rm">Remove</button></div>' : ''}`);
  Desk.on('card', () => ({ sid, id })); const on = (a, f) => { const q = sheet.querySelector(`[data-a=${a}]`); if (q) q.onclick = f; };
  on('edit', () => form(sid, { ...b }, null)); on('move', () => moveSheet(sid, [b])); on('turn', () => turnSheet(sid, [b.id])); on('look', () => lookSheet(sid, [b.id])); on('rm', () => { close(); removeThem(sid, [b]); });
}
function turnSheet(sid, ids) { // stand, lay flat, stack
  const s = S.shelves[sid], bk = s.items.filter(b => ids.includes(b.id) && isBook(b)); if (!bk.length) return toast('Pick up a book first. Trinkets can’t be turned.'); const many = bk.length > 1, ps = pilesOf(s.items).map(p => p.flats.filter(b => !ids.includes(b.id))).filter(f => f.length);
  const pic = d => `<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M2 45h60" stroke="#1b0f0a" stroke-width="3"/><g fill="#c9b48c" stroke="#1b0f0a" stroke-width="2">${d.replace(/@/g, 'fill="#d23b2c"')}</g></svg>`, st = x => `<rect x="${x}" y="12" width="9" height="32"/>`, fl = y => `<rect x="14" y="${y}" width="36" height="8"/>`;
  const O = (how, t, d) => `<button type="button" class="how" data-how="${how}">${pic(d)}<span>${t}</span></button>`, now = bk.every(b => b.lay === bk[0].lay && !!b.on === !!bk[0].on) ? bk[0].on ? 'on' : bk[0].lay || 'stand' : '';
  open(many ? `Turn or stack ${bk.length} books` : 'Turn or stack', `<p>${many ? '' : `<b>${esc(bk[0].t)}</b>`}</p><p class="err" id="ferr" role="alert"></p><p class="mh"><b>On the shelf</b></p><div class="hows">${now === 'stand' ? '' : O('stand', 'Stand up', st(14) + '<rect @ x="26" y="8" width="11" height="36"/>' + st(40))}${O('flat', many ? 'Lay flat, in one new pile' : 'Lay flat', '<rect @ x="10" y="34" width="42" height="10"/>')}${now === 'face' ? '' : O('face', 'Cover facing out', '<rect @ x="18" y="8" width="27" height="36"/>')}${now === 'over' ? '' : O('over', 'Lay across the tops of the books beside it', st(14) + st(24) + st(34) + '<rect @ x="10" y="3" width="38" height="8"/>')}</div>
  <p class="mh"><b>On a pile</b></p>${ps.length ? `${ps.length > 1 ? `<label class="f">Which pile?<select id="hp">${ps.map(f => `<option value="${esc(f[0].id)}">${f.length === 1 ? '' : f.length + ' books, '}${f.length === 1 ? '' : 'top one: '}${esc(Art.spineTitle(f[0]).slice(0, 60))}</option>`).join('')}</select></label>` : ''}<div class="hows">${O('pile', 'Lay on top of the pile', fl(36) + fl(28) + '<rect @ x="14" y="19" width="36" height="9"/>')}${O('up', 'Stand on top of the pile', fl(36) + fl(28) + '<rect @ x="27" y="2" width="10" height="26"/>')}</div>${ps.length === 1 ? `<p><small>The pile with ${esc(Art.spineTitle(ps[0][0]).slice(0, 60))} on top.</small></p>` : ''}` : `<p>There’s no pile here yet. Lay a book flat to start one.</p>`}<div class="foot"><button type="button" class="quiet" data-do="close">Cancel</button></div>`);
  Desk.on('turn', () => ({ sid, ids })); sheet.querySelectorAll('[data-how]').forEach(e => e.onclick = async () => {
    const how = e.dataset.how, pile = how === 'pile' || how === 'up' ? $('#hp')?.value || ps[0][0].id : null, old = JSON.parse(JSON.stringify(S.shelves[sid].items));
    try { await change('shelves/' + sid, d => { sit(d.items, ids, how, pile); }); close(); dropId = bk[0].id; sel.clear(); render(true); toast({ stand: 'Standing up.', flat: 'Laid flat.', face: 'Cover facing out.', over: 'Laid across the tops.', pile: 'On the pile.', up: 'Standing on the pile.' }[how], () => change('shelves/' + sid, d => { d.items = old; })); } catch (x) { $('#ferr').textContent = why(x); sheet.scrollTop = 0; }
  });
}
async function removeThem(sid, list) {
  const back = after(sid, list[list.length - 1].id); mode = 'view'; sel.clear();
  try { const bk = list.filter(isBook); if (bk.length) await putIn('removed', bk, null); await takeOut(sid, list.map(b => b.id)); render(true); toast(list.length === 1 ? 'Removed.' : `Removed ${list.length}.`, async () => { await putIn(sid, list, back); if (bk.length) await takeOut('removed', bk.map(b => b.id)); }); } catch (e) { toast(why(e)); }
}
// the book form: used for typing by hand, checking what was read from a photo, and editing
let draft = null, job = null;
const COLS = ['#25304f', '#2f77b0', '#2f6b68', '#0f4a2a', '#55703f', '#6b2a20', '#a33f3a', '#c8602e', '#dfc08f', '#e6dcc6', '#b98a3c', '#7a5a2e', '#5a5a8c', '#7d2f4a', '#2c2a2e', '#f4f0e6'];
// ISBN: typed, or scanned from the bar code
const askIsbn = () => sample && lim.images ? async blob => { const j = await steady(async () => sample.json('Find the ISBN printed in this photo of a book. Copy its digits exactly as printed. If it is cut off or unclear, or there is none, use null. If both kinds are printed, give the 13-digit one. Reply with only this JSON: {"isbn":null}', { images: [await shrink(blob, 1800)] })).catch(e => { throw { say: aiWhy(e).replace(/, or type the book in|You can type the book in/, ', or type it') }; }); return j?.isbn || ''; } : null;
const isbnBox = (label, v = '', scan = true) => `<div class="isbn"><label class="f">${label}<input id="isbn" placeholder="10 or 13 digits" inputmode="text" autocomplete="off" value="${esc(v)}"></label><button type="button" class="quiet" id="isbnGo">Look it up</button>${scan && Cam.has ? `<button type="button" class="quiet" id="isbnScan">${BARS}Scan the barcode</button>` : ''}</div><p class="err" id="isbnE" role="alert"></p>`, BARS = '<svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true"><path d="M2 1v16M5 1v16M9 1v16M11 1v16M15 1v16M19 1v16M22 1v16" stroke="currentColor" stroke-width="1.7"/></svg>';
function wireIsbn(then) {
  const say = t => { if ($('#isbnE')) { $('#isbnE').textContent = t; if (t) $('#isbnE').scrollIntoView({ block: 'nearest' }); } }, go = async () => {
    const n = Isbn.clean($('#isbn').value); if (!/^(\d{9}[\dX]|\d{13})$/.test(n)) return say('An ISBN has 10 or 13 digits.'); const b = $('#isbnGo'); b.disabled = true; b.textContent = 'Looking…'; say('');
    try { const r = await byIsbn(n); if ($('#isbnGo') === b) then(n, r); } catch (x) { if ($('#isbnGo') === b) { b.disabled = false; b.textContent = 'Look it up'; say(x.none ? Isbn.ok(n) ? 'Open Library doesn’t have that ISBN. You can type the details, or use a photo.' : 'Open Library doesn’t have that number, and its last digit doesn’t fit the rest. Check it for a typo.' : 'Open Library couldn’t be reached. Try again in a moment.'); } }
  }, scan = async () => { const n = await Cam.scan(askIsbn()); if (n && $('#isbn')) { $('#isbn').value = n; Desk.soon(); go(); } };
  $('#isbnGo').onclick = go; $('#isbn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; if ($('#isbnScan')) $('#isbnScan').onclick = scan;
}
// books already in the library that look like this one, likeliest first. Different volumes of a set are different books
function twins(b, skip) {
  if (!b.t || /^[[(]/.test(b.t)) return []; const n = Isbn.find(b.n), n13 = n && Isbn.to13(n), out = [];
  for (const s of Object.values(S.shelves)) if (s.id !== 'removed') for (const q of s.items) if (isBook(q) && q.id !== skip && !/^[[(]/.test(q.t || '(')) { let k = alike(q, b.t, b.a); if (n13) { const m = Isbn.find(q.n); if (m && Isbn.to13(m) === n13) k = 1.1; } if (k <= 1 && part(q.t) !== part(b.t)) k = part(q.t) && part(b.t) ? 0 : Math.min(k, .88); if (k > .86) out.push({ k, s, b: q }); }
  return out.sort((x, y) => y.k - x.k).slice(0, 4);
}
const placeOf = s => [S.cases[s.case]?.name, s.name].filter(Boolean).join(', ');
const blank = v => v == null || v === '' || /^[[(]/.test(v);
function form(sid, b, info) {
  const isNew = !b.id, before = info?.before ?? null, un = new Set(info?.unsure || []), miss = new Set(isNew ? info?.missing || [] : []), read = !!info?.read, orig = info?.orig || { ...b }, alt = { ...(info?.alt || {}) }, filled = new Set(info?.filled || []), sure = new Set(info?.sure || []), was = k => !isNew && read && String(orig[k] ?? '') !== String(b[k] ?? ''); draft = { sid, before, isNew, b, info };
  const inp = ([k, l]) => { const w = un.has(k) || (!isNew && !sure.has(k) && flagged(b, k)), m = read && !w && miss.has(k), v = esc(b[k] ?? ''); return `<label class="f${w ? ' warn' : ''}">${l}${w ? ' <small>please check</small>' : m ? ' <small>not on the photo</small>' : ''}${filled.has(k) && v ? ' <small class="was">from Open Library</small>' : was(k) ? ` <small class="was">from the photo. ${orig[k] == null ? 'It was empty.' : 'Before: ' + esc(orig[k])}</small>` : ''}${k === 'n' || k === 'ci' ? `<textarea id="f-${k}" rows="2">${v}</textarea>` : `<input id="f-${k}" value="${v}" ${k === 'pg' || k === 'tm' ? 'inputmode="numeric"' : ''} ${k === 'dc' ? 'placeholder="2026-12-25"' : ''}>`}${alt[k] != null ? `<span class="alt" data-alt="${k}">Open Library says <b>${esc(alt[k])}</b> <button type="button" class="quiet sm" data-use="${k}">Use it</button></span>` : ''}</label>`; };
  open(isNew ? (read ? 'Check what I read' : 'New book') : 'Edit details', `<p class="err" id="ferr" role="alert"></p>${read && isNew ? '<p>Yellow boxes are my best reading but need your eye.</p>' : read ? '<p><b>I’ve filled in what the photo shows.</b> Check it, then press Save.</p>' : ''}${info?.said ? `<p class="said">${info.said}</p>` : ''}<div id="twin" role="status"></div>${isNew ? '' : `<p class="mh"><b>${read ? 'Read another photo' : 'Fill in from a photo'}</b> of the title page, copyright page, cover or spine.</p>${shoot('phIn', 'Take or choose', 'Up to 3', true)}<div id="phOut"></div>`}${isbnBox(isNew ? 'ISBN' : 'Or by ISBN', info?.isbn ?? Isbn.find(b.n))}${F.slice(0, 2).map(inp).join('')}<div class="two">${F.slice(2, 9).map(inp).join('')}</div>${inp(F[9])}
  ${lim.webSearch ? '<p><button class="quiet" style="color:#fff" type="button" id="look">Look up pages and Goodreads link</button> <span id="lookOut"></span></p>' : ''}<div class="two">${F.slice(10, 12).map(inp).join('')}</div>${inp(F[12])}${isNew ? '' : inp(F[13])}
  <b>Spine color</b><div class="sw">${COLS.map(c => `<button type="button" data-c="${c}" aria-label="Color ${c}" aria-pressed="${b.col === c}" style="background:${c}"></button>`).join('')}<input type="color" id="f-col" aria-label="Any other color" value="${Art.okHex(b.col) ? b.col : Art.look({ ...b }).col}" style="width:52px;height:36px;padding:0"></div>
  <div id="twin2"></div><div class="foot"><button id="save">${isNew ? 'Put it on the shelf' : 'Save'}</button><button class="quiet" data-do="close">Cancel</button></div>`);
  let col = b.col;
  sheet.querySelectorAll('.sw button').forEach(q => q.onclick = () => { col = q.dataset.c; $('#f-col').value = col; sheet.querySelectorAll('.sw button').forEach(z => z.setAttribute('aria-pressed', z === q)); draft && (draft.b = collect()); });
  $('#f-col').oninput = e => { col = e.target.value; }; sheet.oninput = e => { draft && (draft.b = collect()); const fk = /^f-(\w+)$/.exec(e?.target?.id || '')?.[1]; if (fk && filled.delete(fk)) e.target.parentElement.querySelector('.was')?.remove(); if (isNew && ['f-t', 'f-a', 'f-n'].includes(e?.target?.id)) { clearTimeout(twT); twT = setTimeout(same, 350); } }; let twT, reading = false;
  const collect = () => { const o = { ...b }; for (const [k] of F) { const e = $('#f-' + k); if (!e) continue; const v = e.value.trim(); if (v === '') delete o[k]; else o[k] = ['pg', 'tm', 'y1', 'y2'].includes(k) && /^\d+$/.test(v) ? +v : v; } delete o.hide; if (col && col !== b.col) { o.col = col; o.src = 'pick'; delete o.lc; if (b.src !== 'pick') delete o.deco; } return o; };
  const again = x => ({ before, missing: [...miss], unsure: [...un], sure: [...sure], filled: [...filled], alt, read, orig, photos: info?.photos, isbn: $('#isbn')?.value, ...x });
  Desk.on('form', () => ({ sid, isNew, b: collect(), orig, reading, info: { ...again({ photos: undefined, orig: undefined }), said: info?.said } }), () => { const o = collect(); return isNew ? !!o.t : JSON.stringify(o) !== JSON.stringify(orig); }); if (isNew && info?.photos) Desk.pics(info.photos);
  // Is it in the library already? Checked for every new book, however it was entered, and again as the title is typed
  const same = () => {
    const l = isNew && $('#twin') ? twins(collect()) : []; if (!$('#twin') || !isNew) return; const sureOne = l[0]?.k >= .9, spine = q => [q.a, q.ed, q.y2 || q.y1].filter(Boolean).join(', ');
    $('#twin').innerHTML = l.length ? `<div class="twin"><b>${sureOne ? 'You already have this book' : 'You may already have this book'}</b>${l.map((x, i) => `<div class="tw"><span><b>${esc(x.b.t)}</b>${spine(x.b) ? '<br>' + esc(spine(x.b)) : ''}<br><em>${x.s.id === sid ? 'On this shelf already' : esc(placeOf(x.s))}</em></span><span class="tb">${sid !== 'arrivals' && x.s.id !== sid ? `<button type="button" class="sm" data-tw="${i}">Move that one here</button>` : ''}<button type="button" class="quiet sm" data-ts="${i}">Don’t add, show me that one</button></span></div>`).join('')}</div>` : '';
    $('#twin2').innerHTML = l.length ? `<p class="mh"><b>${sureOne ? 'Already in the library:' : 'Maybe already in the library:'}</b> ${esc(l[0].s.id === sid ? 'on this shelf' : placeOf(l[0].s))}.</p>` : ''; $('#save').textContent = l.length ? 'Add it as another copy' : 'Put it on the shelf';
    $('#twin').querySelectorAll('[data-ts]').forEach(e => e.onclick = () => { const x = l[+e.dataset.ts]; showBook(x.s.id, x.b.id); }); $('#twin').querySelectorAll('[data-tw]').forEach(e => e.onclick = () => { const x = l[+e.dataset.tw]; close(); hand = { from: x.s.id, items: [x.b] }; spot(sid, before); });
  }; same();
  // details for this ISBN: empty boxes are filled in, and where the two differ you choose
  wireIsbn((n, got) => {
    const now = collect(), other = now.t && !blank(now.t) && !alike(now, got.t) && !alike(got, now.t), next = { ...now }, says = {}, put = []; delete got.n;
    if (other && !(info?.wrong === n)) return form(sid, now, again({ isbn: n, wrong: n, said: `<b>That ISBN belongs to “${esc(got.t)}”</b>${got.a ? ' by ' + esc(got.a) : ''}. If that’s the right book, press Look it up again.` }));
    for (const [k, v] of Object.entries(got)) if (blank(now[k])) { next[k] = v; put.push(k); } else if (plain(String(now[k])) !== plain(String(v))) says[k] = v;
    if (!String(now.n || '').replace(/[- ]/g, '').includes(n)) next.n = [now.n, `ISBN ${n}. ${put.length || isNew ? 'Details from Open Library.' : 'Checked against Open Library.'}`].filter(Boolean).join(' | '); const names = l => l.map(k => F.find(f => f[0] === k)[1].toLowerCase().replace('goodreads', 'Goodreads')).join(', '), d = Object.keys(says);
    form(sid, next, again({ isbn: n, alt: says, filled: [...filled, ...put], missing: isNew ? ['tr', 'il', 'y1'].filter(k => !next[k]) : [], said: `<b>Open Library has it.</b> ${put.length ? `Filled in: ${names(put)}. ` : ''}${d.length ? `It says something different for ${names(d)}. Yours is kept unless you press “Use it”.` : put.length ? '' : 'It agrees with what’s here.'}` }));
  });
  sheet.querySelectorAll('[data-use]').forEach(e => e.onclick = x => { x.preventDefault(); const k = e.dataset.use; $('#f-' + k).value = alt[k]; delete alt[k]; filled.add(k); e.closest('.alt').remove(); draft && (draft.b = collect()); Desk.soon(); if (isNew) same(); });
  if ($('#phIn')) {
    const run = async fs => {
      $('#ferr').textContent = ''; $('#phOut').innerHTML = busy('Reading the photo…'); $('#save').disabled = true; reading = true; job = new AbortController(); const sig = job.signal;
      try {
        const pics = []; for (const f of fs) try { pics.push(await shrink(f)); } catch { throw { code: 'image_rejected' }; } Desk.pics(pics); Desk.save(); const r = await steady(() => readBook(pics, sig)); if (!$('#phIn') || sig.aborted) return; const now = collect(), { col: c, src, ...got } = r.b; if (!Object.keys(got).length && !c) throw { code: 'invalid_json' };
        const next = { ...now, ...got }; if (c && now.src !== 'photo') { next.col = c; next.src = src; delete next.lc; delete next.deco; } form(sid, next, again({ read: true, alt: {}, filled: [...filled].filter(k => !(k in got)), unsure: r.unsure, sure: [...sure, ...Object.keys(got)].filter(k => !r.unsure.includes(k)) }));
      } catch (x) { if (x?.code === 'cancelled' || !$('#phOut') || sig.aborted) return; reading = false; $('#phOut').innerHTML = ''; $('#save').disabled = false; $('#ferr').textContent = aiWhy(x); sheet.scrollTop = 0; }
    }; sheet.reread = run;
    wireShoot('phIn', 3, 'Hold the page flat and fill the picture with it.', run, () => { $('#phOut').innerHTML = '<p>To read photos here, the site needs a Claude API key. <button type="button" class="quiet" style="color:#fff" data-do="settings">Add a key</button></p>'; });
  }
  if ($('#look')) $('#look').onclick = () => lookup(collect(), un, orig);
  $('#save').onclick = async () => {
    const o = collect(); if (!o.t) { $('#ferr').textContent = 'A book needs a title.'; sheet.scrollTop = 0; $('#f-t').focus(); return; } $('#save').disabled = true;
    try {
      if (isNew) {
        const flags = [...un].filter(k => String(o[k] ?? '') === String(orig[k] ?? '') && o[k] != null); if (flags.length) { o.fl = flags.join(','); o.n = [o.n, 'Confirm against the copy: ' + flags.map(k => F.find(f => f[0] === k)[1].toLowerCase()).join(', ')].filter(Boolean).join(' | '); }
        o.id = newId(); o.added = today(); if (info?.photos?.length && assets) { o.ap = []; for (const p of info.photos) try { o.ap.push((await assets.upload(p)).id); } catch { } if (!o.ap.length) delete o.ap; }
        dropId = o.id; await putIn(sid, [o], before); close(); render(true); toast(`Added to ${S.shelves[sid].name}.`, () => takeOut(sid, [o.id]));
      } else {
        const fl = new Set(orig.fl === '*' ? F.map(f => f[0]) : String(orig.fl || '').split(',').filter(Boolean)); for (const [k] of F) { const v = String(o[k] ?? ''); if (un.has(k) && v === String(b[k] ?? '')) fl.add(k); else if (sure.has(k) || v !== String(orig[k] ?? '')) fl.delete(k); } if (orig.fl !== '*' || fl.size < F.length) { if (fl.size) o.fl = [...fl].join(','); else delete o.fl; }
        let old; const swap = fn => { const at = (S.shelves[sid]?.items.some(q => q.id === b.id) ? sid : Object.keys(S.shelves).find(k => k !== 'removed' && S.shelves[k].items.some(q => q.id === b.id))); if (!at) throw { message: 'That book is no longer on a shelf.' }; return change('shelves/' + at, d => { const i = d.items.findIndex(q => q.id === b.id); if (i < 0) throw { message: 'That book has moved. Open it again.' }; d.items[i] = fn(d.items[i]); }); }; await swap(q => { old = q; return onto(q, orig, o); }); close(); render(true); toast('Saved.', () => swap(() => old));
      }
    } catch (e) { if ($('#ferr')) { $('#ferr').textContent = why(e); $('#save').disabled = false; sheet.scrollTop = 0; } else toast(why(e)); }
  };
}
const aiWhy = e => ({ bad_key: 'The Claude API key didn’t work. Check it under Family settings, or type the book in.', no_credit: 'The Claude API account is out of credit. Add some at console.anthropic.com, or type the book in.', offline: 'Claude couldn’t be reached. Check your connection, or type the book in.', rate_limited: 'Claude is busy or the usage limit was reached. Try again later, or type it in.', image_rejected: 'That photo couldn’t be opened. Try a JPEG or PNG.', images_unavailable: 'Photos can’t be read in this view. You can type the book in.', invalid_json: 'The photo came back unreadable. Try a sharper, straighter one.', refused: 'Claude couldn’t read that photo. Try another.' }[e?.code] || 'Reading didn’t finish. Try again, or type it in.');
async function shrink(file, max = 1600, q = { l: 0, t: 0, r: 1, b: 1 }) { const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), w = im.width * (q.r - q.l), h = im.height * (q.b - q.t), k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, im.width * q.l, im.height * q.t, w, h, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .87)); }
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
  const keys = [...new Set([n, ...(Isbn.ok(n) ? [Isbn.to13(n), Isbn.to10(n)] : [])])].filter(Boolean), r = await fetch(`https://openlibrary.org/api/books?bibkeys=${keys.map(k => 'ISBN:' + k).join()}&format=json&jscmd=data`, AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {}); if (!r.ok) throw {}; const all = await r.json(), j = keys.map(k => all['ISBN:' + k]).find(q => q?.title); if (!j) throw { none: true };
  const names = l => (l || []).map(q => q.name).filter(Boolean).slice(0, 4).join('; '), y = /\b(1[5-9]\d\d|20\d\d)\b/.exec(j.publish_date || ''), gr = j.identifiers?.goodreads?.[0], b = { t: [j.title, j.subtitle].filter(Boolean).join(': '), a: names(j.authors), pub: names(j.publishers), n: `ISBN ${n}. Details from Open Library.` }; if (y) b.y2 = +y[1]; if (+j.number_of_pages) b.pg = +j.number_of_pages; if (/^\d+$/.test(gr || '')) b.gr = 'https://www.goodreads.com/book/show/' + gr; for (const k in b) if (b[k] === '') delete b[k]; return b;
}
const busy = t => `<div class="read"><svg width="124" height="66" viewBox="-20 -62 134 68" aria-hidden="true">${Art.dogBody(0, 0, 1, Math.random() < .5 ? 'wednesday' : 'maple')}<text class="zz" x="-2" y="-46" font-size="16" fill="#8a5a38">?</text></svg><div><b>${esc(t)}</b><br><span>This usually takes under a minute.</span></div></div>`;
function addSheet(sid, before, was) {
  const pics = [null, null, null], can = !!sample && !!lim.images, slot = (i, a, c) => `<div class="shot tile" data-i="${i}"><span><b>${a}</b>${c}</span><div class="pair">${Cam.has ? `<button type="button" class="sm" data-cam="${i}">Take a photo</button>` : ''}<label class="btn quiet sm">${Cam.has ? 'Choose one' : 'Choose a photo'}<input type="file" accept="image/*" data-i="${i}"></label></div></div>`; let reading = false;
  open('Add a book', `<p class="err" id="ferr" role="alert"></p>${isbnBox('<b>By ISBN</b>', was?.isbn)}${can ? `<p class="mh orr"><b>Or by photo.</b> The title page is the one that matters. The copyright page helps too, because it has the year and edition.</p><div class="shots">${slot(0, 'Title page', '')}${slot(1, 'Copyright page', 'Optional')}${slot(2, 'Cover or spine', 'Optional, for its color')}</div><div id="rd"></div>` : '<p class="mh orr">To read title-page photos too, add a Claude API key under Family settings.</p>'}<div class="foot">${can ? '<button id="rdBtn">Read the photos</button>' : ''}<button class="quiet" id="byHand">Type it in instead</button></div>`);
  Desk.on('add', () => { let n = 0; return { sid, before, isbn: $('#isbn')?.value || '', has: pics.map(p => p ? n++ : -1), reading }; }, () => pics.some(Boolean));
  wireIsbn((n, b) => form(sid, b, { before, isbn: n, filled: Object.keys(b).filter(k => k !== 'n'), missing: ['tr', 'il', 'y1'], unsure: [], said: '<b>Open Library has it.</b> Check the details against the copy.' }));
  $('#byHand').onclick = () => form(sid, {}, { before, isbn: $('#isbn').value }); if (!can) return;
  const set = (i, b) => { pics[i] = b; const l = sheet.querySelector(`.tile[data-i="${i}"]`); l.style.backgroundImage = `url(${URL.createObjectURL(b)})`; l.classList.add('has'); $('#ferr').textContent = ''; }, take = async (i, f) => { try { set(i, await shrink(f)); Desk.pics(pics.filter(Boolean)); Desk.soon(); } catch { $('#ferr').textContent = aiWhy({ code: 'image_rejected' }); } };
  sheet.querySelectorAll('.tile input').forEach(q => q.onchange = () => q.files[0] && take(+q.dataset.i, q.files[0])); sheet.querySelectorAll('[data-cam]').forEach(q => q.onclick = async () => { const i = +q.dataset.cam, f = await Cam.photo({ title: ['The title page', 'The copyright page', 'The cover or spine'][i] }); if (f && $('#rd')) take(i, f[0]); });
  const read = async () => {
    const bl = pics.filter(Boolean); if (!bl.length) { $('#ferr').textContent = 'Add a photo first, or type the book in.'; sheet.scrollTop = 0; return; }
    $('#rdBtn').disabled = true; $('#ferr').textContent = ''; $('#rd').innerHTML = busy('Reading the pages…'); reading = true; Desk.soon(); job = new AbortController(); const sig = job.signal;
    try { const r = await steady(() => readBook(bl, sig)); if (!sheet.open || !$('#rd') || sig.aborted) return; form(sid, r.b, { before, unsure: r.unsure, missing: r.missing, read: true, photos: bl.slice(0, 2) }); }
    catch (e) { if (e?.code === 'cancelled' || !$('#rd') || sig.aborted) return; reading = false; $('#rd').innerHTML = ''; $('#rdBtn').disabled = false; $('#ferr').textContent = aiWhy(e); sheet.scrollTop = 0; }
  }; $('#rdBtn').onclick = read; (was?.pics || []).forEach((p, i) => p && set(i, p)); if (was?.reading && pics.some(Boolean)) read();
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
  open('Add books from photos', `<p>Choose up to 12 title-page photos, one book per photo. Each book goes into New arrivals, ready to shelve.</p><p class="err" id="ferr" role="alert"></p>${shoot('many', 'Choose the photos', 'One title page each')}<div id="rd" aria-live="polite" style="margin-top:14px"></div><div class="foot"><button class="quiet" id="one">Add just one, with more photos</button></div>`);
  $('#one').onclick = () => addSheet('arrivals', null);
  wireShoot('many', 12, 'One title page per photo.', async fs => {
    sheet.querySelectorAll('.shot').forEach(q => { q.closest('.shots')?.setAttribute('hidden', ''); q.hidden = true; }); const done = [], bad = [], have = []; job = new AbortController(); const sig = job.signal;
    for (const [i, f] of fs.entries()) { if (sig.aborted) return; if ($('#rd')) $('#rd').innerHTML = busy(`Reading book ${i + 1} of ${fs.length}…`); try { const pic = await shrink(f), r = await steady(() => readBook([pic], sig)); if (!r.b.t) throw 0; const o = { ...r.b, id: newId(), added: today() }; if (r.unsure.length) { o.fl = r.unsure.join(','); o.n = 'Confirm against the copy'; } if (assets) try { o.ap = [(await assets.upload(pic)).id]; } catch { } const tw = twins(o)[0]; if (tw?.k >= .9) { have.push([o, tw]); continue; } await putIn('arrivals', [o], null); done.push(o.t + (tw ? ` (you may already have it: ${placeOf(tw.s)})` : '')); } catch (x) { if (x?.code === 'cancelled') return; bad.push(f.name); if (['bad_key', 'no_credit', 'offline', 'rate_limited'].includes(x?.code)) { bad.push(aiWhy(x)); break; } } }
    if (!$('#rd')) return; $('#rd').innerHTML = `<p><b>${done.length} added to New arrivals.</b></p>${done.map(t => `<div class="chk">${esc(t)}</div>`).join('')}${have.length ? `<div class="twin"><b>${have.length === 1 ? 'You already have this one, so I left it out' : `You already have these ${have.length}, so I left them out`}</b>${have.map(([o, x], i) => `<div class="tw"><span><b>${esc(o.t)}</b><br><em>${esc(placeOf(x.s))}</em></span><span class="tb"><button type="button" class="quiet sm" data-ha="${i}">Add another copy</button></span></div>`).join('')}</div>` : ''}${bad.length ? `<p class="err">Couldn’t read: ${esc(bad.join(', '))}</p>` : ''}<button data-do="close">Done</button>`; $('#rd').querySelectorAll('[data-ha]').forEach(e => e.onclick = async () => { e.disabled = true; try { await putIn('arrivals', [have[+e.dataset.ha][0]], null); e.textContent = 'Added'; render(true); } catch (x) { e.disabled = false; toast(why(x)); } }); render(true);
  }, null);
}
// ---------- one shelf, set right from photos: which books, in what order, how they lie, their colors and sizes
const memo = f => { const m = new Map(); return t => { if (m.size > 9000) m.clear(); let r = m.get(t); if (r === undefined) m.set(t, r = f(t)); return r; }; };
const plain = memo(t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim());
const words = memo(t => plain(t).split(' ').filter(w => w && !['the', 'a', 'an', 'of', 'and', 'vol', 'volume', 'book'].includes(w))), figs = t => (plain(t).match(/\b\d+\b/g) || []).join();
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 }, volume = memo(t => { const m = /\b(?:vols?|volume|book|part|year)\s+(\d+|[ivx]+)\b/.exec(plain(t)); return m ? String(ROMAN[m[1]] || m[1]) : ''; });
const COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'], part = memo(t => { const l = []; for (const w of plain(t).split(' ')) { const n = COUNT.indexOf(w) + 1 || ROMAN[w] && w !== 'i' && ROMAN[w] || /^\d{1,3}$/.test(w) && +w; if (n) l.push(n); } const m = /\b(?:vol|volume|book|part|set)\s+([a-z])\b/.exec(plain(t)); if (m) l.push(m[1] === 'i' ? 1 : m[1]); return l.join(); });
const headTail = memo(t => { const m = /^([^:(]*)[:(]?(.*)$/s.exec(String(t || '')); return [words(m[1]), words(m[2])]; });
function alike(b, t, a) { // 0 = a different book, 1 = surely the same
  const x = words(b.t), y = words(t), full = plain(b.t) === plain(t); if (!y.length || !x.length) return full ? 1 : 0;
  const dice = (p, q) => { const P = new Set(p), Q = new Set(q); return 2 * [...P].filter(w => Q.has(w)).length / (P.size + Q.size || 1); }, [xh, xt] = headTail(b.t), [yh, yt] = headTail(t);
  if (!full) { if (volume(b.t) && volume(t) && volume(b.t) !== volume(t)) return 0; if (figs(b.t) && figs(t) && figs(b.t) !== figs(t)) return 0; }
  let s = full ? 1 : dice(x, y); if (!full) { if (xt.length && yt.length) { if (dice(xt, yt) < .5) s = 0; } else if (xt.length || yt.length) s = Math.max(s, dice(xh, yh) * .95, dice(xt.length ? xt : xh, yt.length ? yt : yh) * .92); }
  const names = v => plain(v).split(' ').filter(w => w.length > 2 && !['eds', 'comp', 'trans', 'the', 'and'].includes(w)); if (a && b.a && names(a).length) { const N = new Set(names(b.a)); if (!names(a).some(w => N.has(w))) return 0; return s >= .7 ? s : 0; } return s >= (y.length > 1 ? .85 : .97) ? s * .95 : 0;
}
const SHELFASK = (bk, n, where = '') => `${n > 1 ? `These ${n} photos show ONE bookshelf in parts, from left to right. A book that appears in two photos counts once.` : 'This photo is of one bookshelf.'}${where ? ` It is ${where}.` : ''} List the books on that one shelf, and no others.

Photos often catch more than the shelf they are meant for. First find the main shelf: the single board, running left to right, that fills the middle of the picture and carries the largest, most complete books. Usually many of the catalog books below stand on it. Then leave out, without mentioning them, all books that rest on a different board (cut-off spines along the top or bottom edge of the photo are nearly always on the shelf above or below), in a neighboring bookcase, on a table or on the floor. Books in a pile, or lying across the tops of others, still belong to the main shelf if that board holds them up.

The catalog has these books on this shelf, numbered from 0, but the shelf may have been rearranged, and books may have come or gone:
${bk.map((b, i) => `${i}. ${b.t}${b.a ? ' / ' + b.a : ''}`).join('\n') || '(none)'}

"books" holds every physical book on the main shelf, strictly left to right. For each: "i" is its catalog number, or null if it is not in the list. Give each number once: a second copy gets null. "t" and "a" are the title and author as printed on the spine, only when "i" is null. If a spine cannot be read, and it is not in the list, give "t" null. Never guess a title. "c" is the spine's main color and "x" the lettering color as #rrggbb. "h" is its height from 40 to 100 where the tallest book is 100. "l" is "up" (standing), "face" (cover facing out), "flat" (in a flat pile: list the pile from top to bottom), "on" (standing on top of the flat pile listed just before it), or "over" (lying across the tops of standing books: list it just before the first book it rests on). "o" is true only when you are unsure whether the book stands on the main shelf or on another one.
"trinkets" holds things on the main shelf that are not books, "k" one of ${Object.keys(Art.T).join(', ')}, with "after" = how many books are to its left.
Reply with only JSON: {"books":[{"i":0,"t":null,"a":null,"c":"#334455","x":"#ffffff","h":80,"l":"up"}],"trinkets":[{"k":"bell","after":0}]}`;
const shoot = (id, a, c, slim) => { const file = (i, t, u, more) => `<label class="shot${slim ? ' slim' : ''}"><span><b>${t}</b>${u}</span><input type="file" accept="image/*" ${more} id="${i}"></label>`; return Cam.has ? `<div class="shots two2"><button type="button" class="shot${slim ? ' slim' : ''}" id="${id}C"><span><b>Take a photo</b>Use the camera</span></button>${file(id, 'Choose photos', c, 'multiple')}</div>` : file(id, a, c, 'multiple'); };
function wireShoot(id, max, hint, run, no) { // run(files) for photos taken here or chosen; no() when photos can't be read yet
  const f = $('#' + id), c = $('#' + id + 'C'); if (no && !(sample && lim.images)) { for (const q of [f, c]) if (q) q.onclick = e => { e.preventDefault(); no(); }; return; }
  f.onchange = () => { const l = [...f.files]; f.value = ''; if (l.length) run(l.sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, max)); }; if (c) c.onclick = async () => { const l = await Cam.photo({ max, hint }); if (l?.length && $('#' + id) === f) run(l); };
}
const noKey = what => `<p>To read ${what} here, the site needs a Claude API key. It’s paid for by use, usually a few cents a photo.</p><div class="foot"><button data-do="settings">Add a key</button><button class="quiet" data-do="close">Not now</button></div>`;
function planShelf(sid, j) { // what the photo says, matched against this shelf and then the whole catalog
  const s = S.shelves[sid], bk = s.items.filter(isBook), used = new Set(), rows = []; let blurry = 0;
  for (const q of Array.isArray(j.books) ? j.books.slice(0, 250) : []) if (Number.isInteger(q?.i) && bk[q.i] && !used.has(bk[q.i].id)) { used.add(bk[q.i].id); rows.push({ q, b: bk[q.i], from: sid }); } else rows.push({ q: q || {} });
  const rest = Object.values(S.shelves).flatMap(z => z.items.filter(isBook).map(b => ({ b, from: z.id })));
  for (const r of rows) if (!r.b) { if (!r.q.t) { blurry++; r.skip = true; continue; } let best = null; for (const c of rest) { if (used.has(c.b.id)) continue; let v = alike(c.b, r.q.t, r.q.a); if (!v) continue; v += c.from === sid ? .3 : c.from === 'arrivals' ? .02 : c.from === 'removed' ? -.02 : 0; if (!best || v > best.v) best = { ...c, v }; } if (best) { used.add(best.b.id); r.b = best.b; r.from = best.from; } }
  return { rows, blurry, unseen: bk.filter(b => !used.has(b.id)), tk: (Array.isArray(j.trinkets) ? j.trinkets : []).filter(q => Art.T[q?.k] && !s.items.some(b => b.k === q.k)).slice(0, 8) };
}
function buildShelf(sid, p, o) { // the shelf's new contents. o: {look, act: row -> 'move' | 'new' | '', gone: Set of ids, tk: index -> bool}
  const old = S.shelves[sid].items, list = [], at = []; p.rows.forEach((r, i) => {
    at[i] = list.length; const act = r.skip ? '' : r.from === sid ? 'move' : o.act(i); if (!act) return; const q = r.q, b = act === 'move' ? { ...r.b } : { id: newId(), t: String(q.t).slice(0, 300), ...(q.a ? { a: String(q.a).slice(0, 200) } : {}), added: today(), fl: 't,a', n: 'Added from a shelf photo. Confirm against the copy.' };
    if ((o.look && b.src !== 'pick' || act === 'new') && Art.okHex(q.c)) { b.col = q.c.toLowerCase(); if (Art.okHex(q.x)) b.lc = q.x.toLowerCase(); b.src = 'photo'; if (['up', 'on'].includes(q.l)) { b.h = Math.round(140 + (Math.min(100, Math.max(40, +q.h || 75)) - 40) / 60 * 144); } }
    if (q.l) { const was = b.lay || 'up', now = q.l === 'on' ? 'up' : q.l; if (['flat', 'face', 'over'].includes(now)) b.lay = now; else delete b.lay; if (q.l === 'on') b.on = true; else delete b.on; if (was !== now && was !== 'up') { delete b.w; if (now !== 'up') delete b.h; } else if (was !== now) delete b.w; } list.push(b);
  }); at[p.rows.length] = list.length;
  p.tk.map((q, i) => [q, i]).filter(([, i]) => o.tk(i)).reverse().forEach(([q]) => list.splice(at[Math.min(p.rows.length, Math.max(0, +q.after || 0))], 0, { id: newId(), k: q.k, name: Art.T[q.k].n }));
  const has = id => list.findIndex(x => x.id === id); old.forEach((x, i) => { if (has(x.id) >= 0 || o.gone.has(x.id)) return; let n = 0; for (let k = i - 1; k >= 0; k--) { const h = has(old[k].id); if (h >= 0) { n = h + 1; break; } } list.splice(n, 0, x); }); return list;
}
const doubt = r => r.q.o ? ' <small class="was">may be on another shelf in the photo</small>' : '';
const whereIs = s => { const c = S.cases[s.case], l = c ? shelvesOf(s.case).filter(q => q.ord !== 0) : [], n = l.findIndex(q => q.id === s.id); return c ? `the shelf called "${s.name}" in "${c.name}"${n >= 0 && l.length > 1 ? `, number ${n + 1} of ${l.length} from the top` : s.ord === 0 ? ', on top of the case' : ''}` : ''; };
function matchSheet(sid, was) {
  const s = S.shelves[sid], can = !!sample && !!lim.images; if (!can) return open('Update from a photo', noKey('shelf photos'));
  open('Update from a photo', `<p>Take a straight-on photo of the whole shelf. For a long shelf, choose up to 4 close-ups, in order from left to right. You’ll see what I found before anything changes.</p><p class="err" id="ferr" role="alert"></p>${shoot('sp', 'Shelf photo', 'Up to 4, left to right')}<div id="rd" style="margin-top:14px"></div>`);
  let phase = '', files = [], crops = [], j = null, asked = null, vals = null; const bkIds = () => S.shelves[sid].items.filter(isBook).map(b => b.id).join();
  Desk.on('match', () => { const v = {}; sheet.querySelectorAll('#rd [id^=m-]').forEach(e => { v[e.id] = e.type === 'checkbox' ? e.checked : e.value; }); return { sid, phase, crops, j, asked, vals: v }; }, () => !!phase);
  const spGo = (fs, c0) => {
    phase = 'frame'; files = fs; Desk.pics(fs); $('#ferr').textContent = ''; $('#rd').previousElementSibling.hidden = true;
    $('#rd').innerHTML = `<p><b>Frame just this shelf.</b> Drag the edges so the shelves above and below are outside. If it’s already right, go ahead.</p><div id="crops"></div><div class="foot"><button id="spRead">Read this shelf</button><button class="quiet" data-do="match">Choose another photo</button></div>`; crops = framer(fs, $('#crops'), c0); $('#spRead').onclick = () => spRead(fs, crops);
  };
  const spRead = async (fs, crops, had) => {
    phase = 'read'; $('#ferr').textContent = ''; $('#rd').innerHTML = busy('Looking along the shelf…'); job = new AbortController(); const sig = job.signal; Desk.save();
    try {
      const pics = []; if (!had) for (const [i, f] of fs.entries()) try { pics.push(await shrink(f, 2400, crops[i])); } catch { throw { code: 'image_rejected' }; }
      if (had) j = had; else { asked = bkIds(); j = await steady(() => sample.json(SHELFASK(S.shelves[sid].items.filter(isBook), pics.length, whereIs(s)), { images: pics, signal: sig })); } if (!$('#rd') || sig.aborted) return; phase = 'check'; const p = planShelf(sid, j), seen = p.rows.filter(r => !r.skip); if (!seen.length) throw { code: 'invalid_json' };
      const ck = (id, t, on) => `<label class="chk"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${t}</span></label>`, here = seen.filter(r => r.from === sid).length, title = (t, a) => esc(t + (a ? ', ' + a : '')), place = id => esc([S.cases[S.shelves[id].case]?.name, S.shelves[id].name].filter(Boolean).join(', '));
      const moved = p.rows.map((r, i) => [r, i]).filter(([r]) => r.from && r.from !== sid), fresh = p.rows.map((r, i) => [r, i]).filter(([r]) => !r.skip && !r.b);
      $('#rd').innerHTML = `<p><b>${nn(here)} already on this shelf</b> will go in the photo’s order.</p>${ck('m-col', 'Use the photo’s colors and sizes', true)}`
        + (moved.length ? `<p class="mh"><b>From other shelves</b></p>${[...new Set(moved.map(([r]) => r.from))].map(k => { const l = moved.filter(([r]) => r.from === k); return `<div class="grp">${l.length > 1 ? `<p>${l.length} from ${place(k)} <button type="button" class="quiet sm" data-none="m-a">Leave all ${l.length} out</button></p>` : ''}${l.map(([r, i]) => `<label class="f">${title(r.b.t, r.b.a)}${doubt(r)}<select id="m-a${i}"><option value="move">Move it here from ${place(r.from)}</option><option value="new">This is another copy</option><option value="" ${r.q.o ? 'selected' : ''}>Leave it out</option></select></label>`).join('')}</div>`; }).join('')}` : '')
        + (fresh.length ? `<div class="grp"><p class="mh"><b>New to the catalog</b>${fresh.length > 1 ? ' <button type="button" class="quiet sm" data-none="m-n">Untick all</button>' : ''}</p>${fresh.map(([r, i]) => ck('m-n' + i, title(r.q.t, r.q.a) + doubt(r), !r.q.o)).join('')}</div>` : '')
        + (p.unseen.length ? `<div class="grp"><p class="mh"><b>Not in the photo: ${nn(p.unseen.length)}</b>${p.unseen.length > 1 ? ' <button type="button" class="quiet sm" data-none="m-x">Keep them all here</button>' : ''}</p><p>Ticked books go to New arrivals. Untick any that are still on this shelf.</p>${p.unseen.map((b, i) => ck('m-x' + i, title(b.t), true)).join('')}</div>` : '')
        + (p.blurry ? `<p class="mh">${p.blurry === 1 ? 'One spine' : p.blurry + ' spines'} couldn’t be read${p.unseen.length ? ', and could be among the books not found. Check those before you go on' : ''}. A closer photo may help.</p>` : '') + (p.tk.length ? `<p class="mh"><b>Trinkets</b></p>${p.tk.map((q, i) => ck('m-t' + i, Art.T[q.k].n, true)).join('')}` : '')
        + '<div class="foot" style="margin-top:12px"><button id="apply">Update the shelf</button><button class="quiet" data-do="close">Leave it</button></div>';
      sheet.querySelectorAll('[data-none]').forEach(q => q.onclick = () => { q.closest('.grp').querySelectorAll('select').forEach(x => { x.value = ''; }); q.closest('.grp').querySelectorAll('input').forEach(x => { x.checked = false; }); });
      if (had && vals) for (const [id, v] of Object.entries(vals)) { const e = document.getElementById(id); if (e) e.type === 'checkbox' ? e.checked = v : e.value = v; } vals = null; Desk.soon();
      $('#apply').onclick = async () => {
        $('#apply').disabled = true; const on = id => !!$('#' + id)?.checked, act = i => $('#m-a' + i) ? $('#m-a' + i).value : on('m-n' + i) ? 'new' : '', out = p.unseen.filter((_, i) => on('m-x' + i));
        const undo = new Map(), touch = async (id, fn) => { if (!undo.has(id)) undo.set(id, JSON.parse(JSON.stringify(S.shelves[id].items))); await change('shelves/' + id, d => { d.items = fn(d.items); }); };
        try {
          const list = buildShelf(sid, p, { look: on('m-col'), act, gone: new Set(out.map(b => b.id)), tk: i => on('m-t' + i) }), take = new Map(); moved.forEach(([r, i]) => { if (act(i) === 'move') take.set(r.from, [...(take.get(r.from) || []), r.b.id]); });
          await touch(sid, () => list); for (const [id, ids] of take) await touch(id, l => l.filter(b => !ids.includes(b.id))); if (out.length) await touch('arrivals', l => [...l, ...unbox(out.map(({ on: _, np: _n, ...b }) => b), undo.get(sid))]);
          close(); mode = 'view'; render(true); toast('Shelf updated.', async () => { for (const [id, l] of undo) await change('shelves/' + id, d => { d.items = l; }); });
        } catch (x) { if ($('#ferr')) { $('#ferr').textContent = why(x); sheet.scrollTop = 0; } if ($('#apply')) $('#apply').disabled = false; }
      };
    } catch (x) { if (x?.code === 'cancelled' || !$('#rd') || sig.aborted) return; spGo(files, crops); $('#ferr').textContent = aiWhy(x); sheet.scrollTop = 0; }
  }; wireShoot('sp', 4, 'Stand back, square to the shelf, and get all of it in.', fs => spGo(fs));
  if (was?.files?.length) { asked = was.asked; if (was.phase === 'check' && was.j && asked === bkIds()) { files = was.files; crops = was.crops; vals = was.vals; $('#rd').previousElementSibling.hidden = true; spRead(files, crops, was.j); } else { spGo(was.files, was.crops); if (was.phase === 'read') spRead(files, crops); } }
}
function trinketSheet() {
  let k = 'dog', pos = 'top'; const draw = () => { open('Add a trinket', `<div class="tk">${Object.entries(Art.T).map(([q, t]) => `<button data-k="${q}" aria-pressed="${q === k}"><svg width="72" height="60" viewBox="-6 -92 ${t.w + 14} 96" aria-hidden="true">${t.d(0, 0)}</svg>${t.n}</button>`).join('')}</div><label class="f">Name <small>optional</small><input id="tkName" placeholder="Grandma’s bell"></label><label class="f">Where it sits<select id="tkPos"><option value="top">On top of the books</option><option value="">Between books</option><option value="front">In front of the books</option></select></label><div class="foot"><button id="tkGo">Choose its spot</button></div>`); $('#tkPos').value = pos; Desk.on('trinket', () => ({})); sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const nm = $('#tkName').value; k = b.dataset.k; pos = ['dog', 'maple', 'candle', 'board', 'cat'].includes(k) ? 'top' : k === 'frame' ? 'front' : ''; draw(); $('#tkName').value = nm; sheet.querySelector(`[data-k=${k}]`).focus(); }); $('#tkGo').onclick = () => { pending = { k, name: $('#tkName').value.trim() || Art.T[k].n }; const p = $('#tkPos').value; if (p) pending[p] = true; close(); mode = 'view'; render(true); }; }; draw();
}

// ---------- rearranging places
function arrange(title, rows, o) {
  const paint = f => {
    open(title, `${o.intro || ''}<p class="err" id="ferr" role="alert"></p><ul class="arr">${rows.map((r, i) => `<li><button data-m="-1" data-i="${i}" aria-label="Move ${esc(r.name)} up" ${i ? '' : 'disabled'}>↑</button><button data-m="1" data-i="${i}" aria-label="Move ${esc(r.name)} down" ${i < rows.length - 1 ? '' : 'disabled'}>↓</button>${r.fixed ? `<span>${esc(r.name)}</span>` : `<input type="text" data-n="${i}" aria-label="Name" value="${esc(r.name)}">`}${o.extra ? o.extra(r, i) : ''}${r.can ? `<button class="bad" data-d="${i}" aria-label="Delete ${esc(r.name)}">×</button>` : ''}</li>`).join('')}</ul>${o.more || ''}<div class="foot"><button id="arrSave">Save</button><button class="quiet" data-do="close">Cancel</button></div>`);
    sheet.querySelectorAll('[data-n]').forEach(e => e.oninput = () => { rows[+e.dataset.n].name = e.value; }); sheet.querySelectorAll('[data-m]').forEach(e => e.onclick = () => { const i = +e.dataset.i, j = i + +e.dataset.m; if (!rows[j]) return; [rows[i], rows[j]] = [rows[j], rows[i]]; const t = sheet.scrollTop; paint(); sheet.scrollTop = t; sheet.querySelector(`[data-i="${j}"][data-m="${e.dataset.m}"]`)?.focus(); }); sheet.querySelectorAll('[data-d]').forEach(e => e.onclick = () => { o.gone?.push(rows[+e.dataset.d]); rows.splice(+e.dataset.d, 1); paint(); });
    Desk.on('arrange', () => ({ ...o.desk(), rows, gone: o.gone })); o.wire?.(paint); if (f) sheet.querySelector(`[data-n="${f}"]`)?.focus();
    $('#arrSave').onclick = async () => { if (rows.some(r => !r.name.trim())) { $('#ferr').textContent = 'Every line needs a name.'; return; } $('#arrSave').disabled = true; try { await o.save(rows); close(); render(true); toast('Saved.'); } catch (e) { if ($('#ferr')) { $('#ferr').textContent = why(e); $('#arrSave').disabled = false; } } };
  }; paint();
}
const slug = () => newId();
function arrCase(id, was) {
  const c = S.cases[id], gone = was?.gone || [], st = was?.st || { known: shelvesOf(id).every(s => s.known), wood: c.wood }; const rows = was?.rows || shelvesOf(id).map(s => ({ id: s.id, name: s.name, top: s.ord === 0, can: !s.items.length }));
  arrange('Arrange shelves', rows, { gone, desk: () => ({ which: 'case', id, st }), intro: '<p>Top of the list is the top of the bookcase.</p>', extra: (r, i) => `<label style="display:flex;align-items:center;gap:4px"><input type="checkbox" data-t="${i}" ${r.top ? 'checked' : ''} style="width:20px;height:20px">Sits on top of the case</label>`, more: `<p><button class="quiet" style="color:#fff" id="more">Add a shelf</button></p><label class="chk"><input type="checkbox" id="known" ${st.known ? 'checked' : ''}><span>This matches the real order, top to bottom</span></label><label class="f" style="margin-top:8px">Wood color<input type="color" id="wood" value="${Art.okHex(st.wood) ? st.wood : '#7f4b36'}"></label>`,
    wire: p => { $('#more').onclick = () => { rows.push({ id: null, name: 'New shelf', can: true }); p(rows.length - 1); }; $('#known').onchange = e => { st.known = e.target.checked; }; $('#wood').oninput = e => { st.wood = e.target.value; }; sheet.querySelectorAll('[data-t]').forEach(e => e.onchange = () => { rows[+e.dataset.t].top = e.checked; }); },
    save: async rs => { let n = 0; const xl = shelvesOf(id)[0]?.xl || ['Home', c.name, '']; for (const r of rs) { const ord = r.top ? 0 : ++n, num = r.top ? 'Top surface' : String(ord); if (r.id) await change('shelves/' + r.id, d => { d.name = r.name.trim(); d.ord = ord; d.known = st.known; if (c.kind === 'case' && st.known) d.xl = [d.xl[0], d.xl[1] === '?' ? xl[1] : d.xl[1], num]; }); else await db.doc('shelves/' + slug(r.name)).set({ case: id, ord, name: r.name.trim(), known: true, xl: [xl[0], c.name, num], head: [`${c.name}, ${r.name.trim()}`], items: [] }); } for (const g of gone) if (g.id && !S.shelves[g.id]?.items.length) await db.doc('shelves/' + g.id).delete(); if (st.wood !== c.wood) await change('cases/' + id, d => { d.wood = st.wood; }); } });
}
function arrRoom(id, was) {
  const r = S.rooms[id]; let wall = was?.wall || r.wall; const rows = was?.rows || (r.items || []).map(i => { const [t, k] = i.split(':'); return t === 'case' ? { key: i, id: k, name: S.cases[k]?.name || k, can: !shelvesOf(k).length } : { key: i, fixed: true, can: true, name: Art.PROPS[k]?.n || k }; });
  arrange('Rearrange the room', rows, { desk: () => ({ which: 'room', id, wall }), intro: '<p>Top of the list is the left side of the room.</p>', more: `<div class="two"><label class="f">Add furniture<select id="addProp"><option value="">Choose…</option>${Object.entries(Art.PROPS).filter(([k]) => k !== 'rug').map(([k, p]) => `<option value="${k}">${p.n}</option>`).join('')}</select></label><label class="f">Add something for books<select id="addCase"><option value="">Choose…</option><option value="case">Bookcase</option><option value="night">Nightstand with shelves</option><option value="table">Table or stack</option></select></label></div><label class="f">Wall color<input type="color" id="wall" value="${Art.okHex(wall) ? wall : '#6a6a5a'}"></label>`,
    wire: p => { $('#addProp').onchange = e => { const k = e.target.value; if (k) { rows.push({ key: 'prop:' + k, fixed: true, can: true, name: Art.PROPS[k].n }); p(); } }; $('#addCase').onchange = e => { const k = e.target.value; if (k) { rows.push({ key: null, kind: k, name: { case: 'New bookcase', night: 'New nightstand', table: 'New table' }[k], can: true }); p(rows.length - 1); } }; $('#wall').oninput = e => { wall = e.target.value; }; },
    save: async rs => { const items = []; for (const q of rs) { if (q.key?.startsWith('case:') && q.name.trim() !== S.cases[q.id]?.name) await change('cases/' + q.id, d => { d.name = q.name.trim(); }); if (!q.key) { const cid = slug(q.name), nm = q.name.trim(); await db.doc('cases/' + cid).set({ name: nm, kind: q.kind, wood: '#8a5a3a' }); await db.doc('shelves/' + slug(nm)).set({ case: cid, ord: 1, name: q.kind === 'table' ? 'Stack' : 'First shelf', known: true, xl: [r.b === 'office' ? 'Office' : 'Home', nm, '1'], head: [nm], items: [] }); q.key = 'case:' + cid; } items.push(q.key); } await change('rooms/' + id, d => { d.items = items; d.wall = wall; }); } });
}
function arrHouse(_, was) {
  const rows = was?.rows || Object.values(S.rooms).sort((a, b) => a.b.localeCompare(b.b) || b.floor - a.floor || a.ord - b.ord).map(r => ({ id: r.id, name: r.name, pub: r.pub || '', w: r.b === 'office' ? 'o' : String(r.floor), can: !(r.items || []).some(i => i.startsWith('case:')) })), gone = was?.gone || [];
  arrange('Rooms and floors', rows, { gone, desk: () => ({ which: 'house' }), intro: '<p>Rooms on the same floor go left to right in this order.</p>', extra: (r, i) => `<select data-w="${i}" aria-label="Floor for ${esc(r.name)}">${[['3', 'Attic'], ['2', 'Upstairs'], ['1', 'Downstairs'], ['0', 'Basement'], ['o', 'Work office']].map(([v, t]) => `<option value="${v}" ${r.w === v ? 'selected' : ''}>${t}</option>`).join('')}</select><input type="text" data-pub="${i}" aria-label="Name visitors see for ${esc(r.name)}" placeholder="Visitors see: ${esc(r.name)}" value="${esc(r.pub)}">`, more: '<p>The second box is the name visitors see. Leave it empty to show the real one.</p><p><button class="quiet" style="color:#fff" id="more">Add a room</button></p>', wire: p => { $('#more').onclick = () => { rows.push({ id: null, name: 'New room', pub: '', w: '1', can: true }); p(rows.length - 1); }; sheet.querySelectorAll('[data-w]').forEach(e => e.onchange = () => { rows[+e.dataset.w].w = e.value; }); sheet.querySelectorAll('[data-pub]').forEach(e => e.oninput = () => { rows[+e.dataset.pub].pub = e.value; }); },
    save: async rs => { for (const [i, r] of rs.entries()) { const v = { name: r.name.trim(), b: r.w === 'o' ? 'office' : 'house', floor: r.w === 'o' ? 1 : +r.w, ord: i + 1 }, pub = r.pub.trim(); if (r.id) { const o = S.rooms[r.id]; if ((o.pub || '') !== pub || Object.keys(v).some(k => o[k] !== v[k])) await change('rooms/' + r.id, d => { Object.assign(d, v); if (pub) d.pub = pub; else delete d.pub; delete d.guess; }); } else await db.doc('rooms/' + slug(r.name)).set({ ...v, ...(pub ? { pub } : {}), wall: '#5d7a72', items: [] }); } for (const g of gone) if (g.id) await db.doc('rooms/' + g.id).delete(); } });
}

// ---------- search, Wednesday's pick, Excel
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search($('#q').value); } }); $('#q').addEventListener('search', () => { if ($('#q').value) search($('#q').value); });
function showBook(sid, id) { close(); $('#q').value = ''; $('#q').blur(); if (location.hash === '#shelf-' + sid) { find = id; render(true); } else { findNext = id; go('shelf-' + sid); } }
function search(q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return; const hits = []; for (const s of placed()) for (const b of s.items) if (isBook(b)) { const h = norm([b.t, b.a, b.pub, b.il, b.tr].join(' ')); if (w.every(x => h.includes(x))) hits.push([norm(b.t).startsWith(w[0]) ? 0 : 1, s, b]); } hits.sort((a, b) => a[0] - b[0]);
  open(hits.length ? `${nn(hits.length)} found` : 'No match', hits.length ? hits.slice(0, 60).map(([, s, b], i) => `<button class="res" data-r="${i}"><b>${esc(b.t)}</b>${esc([b.a, [S.cases[s.case]?.name, s.name].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</button>`).join('') + (hits.length > 60 ? '<p style="margin-top:12px">Showing the first 60. Add another word to narrow it.</p>' : '') : `<p>Nothing in the catalog matches “${esc(q)}”. Some shelves still have unreadable spines, so it could be hiding.</p>`);
  Desk.on('search', () => ({ q })); sheet.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const [, s, k] = hits[+b.dataset.r]; showBook(s.id, k.id); });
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
const DO = { handEnd: () => putDown(cur().id, null), between: () => { const s = S.shelves[cur().id]; between(s).forEach(b => sel.add(b.id)); render(true); }, all: () => { S.shelves[cur().id].items.filter(isBook).forEach(b => sel.add(b.id)); render(true); }, boxUp: () => boxUp(), unboxAll: () => boxUp(true), toArrivals: () => go('shelf-arrivals'), toRemoved: () => go('shelf-removed'), signIn: signInSheet, signOut: doSignOut, settings: settingsSheet, retry: () => Store.retry().catch(() => { }), close, pick, excel, arrCase: () => arrCase(cur().id), arrRoom: () => arrRoom(cur().id), arrHouse, pile: pileSheet, add: () => { mode = 'add'; render(true); }, edit: () => { mode = 'edit'; render(true); }, done: () => { mode = 'view'; sel.clear(); render(true); }, cancel: () => { mode = 'view'; pending = null; render(true); }, unsel: () => { sel.clear(); render(true); }, dropHand: () => { if (Drag.holding()) return Drag.cancel(); hand = null; render(true); }, trinket: trinketSheet, match: () => matchSheet(cur().id),
  carry: () => { const s = S.shelves[cur().id]; moveSheet(s.id, s.items.filter(b => sel.has(b.id))); }, listHand: () => { const q = Drag.holding() ? Drag.give() : hand; moveSheet(q.from, q.items); }, remove: () => { const s = S.shelves[cur().id]; removeThem(s.id, s.items.filter(b => sel.has(b.id))); },
  look: () => lookSheet(cur().id, [...sel]), toy: () => pickToy(cur().id, [...sel][0]), renew, turn: () => turnSheet(cur().id, [...sel]),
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
const newPw = `${pwBox('pw1', 'New family password', 'new-password')}${pwBox('pw2', 'The same password again', 'new-password')}<p><button type="button" class="quiet" style="color:#fff" id="pwIdea">Suggest one</button> <b id="pwOut" style="overflow-wrap:anywhere"></b></p>${showPw}<p>Any password works. A longer one is harder for a stranger to guess. Don’t reuse one from another account.</p>`;
const wireNew = () => { wirePw(); $('#pwIdea').onclick = () => { const s = suggest(); $('#pw1').value = $('#pw2').value = s; $('#pwOut').textContent = s; }; }, checkNew = () => { const a = $('#pw1').value; if (!a.trim()) throw { message: 'Type a password first.' }; if (a !== $('#pw2').value) throw { message: 'The two passwords don’t match.' }; return a; };
function signInSheet() {
  open('Family sign-in', `<p class="err" id="ferr" role="alert"></p><form id="inF">${user}${pwBox('pw', 'Family password', 'current-password')}${showPw}<label class="chk"><input type="checkbox" id="stay" checked><span>Stay signed in on this device</span></label><div class="foot"><button id="inGo">Sign in</button><button type="button" class="quiet" data-do="close">Cancel</button></div><p><small>Forgot it? On any device that’s still signed in, open Menu, then Family settings, and choose a new one.</small></p></form>`); wirePw(); $('#pw').focus();
  $('#inF').onsubmit = async e => { e.preventDefault(); const p = $('#pw').value; if (!p.trim()) { $('#ferr').textContent = 'Type the family password.'; return; } if (await working($('#inGo'), 'Unlocking…', () => Store.signIn(p, $('#stay').checked))) { close(); toast('Welcome home. You can edit now.'); } };
}
async function doSignOut() { try { await Store.signOut(); go('home'); toast('Signed out.'); } catch (e) { toast('Your last changes haven’t been saved yet, so you’re still signed in. ' + why(e)); } }
const TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=Clarke+Library&description=Saves+edits+from+the+library+website&target_name=EconChrisClarke&expires_in=365&contents=write';
const tokenHelp = `<ol style="margin:0 0 12px;padding-left:22px"><li><a href="${TOKEN}" target="_blank" rel="noopener">Open GitHub’s new key page</a>. Most of it is filled in.</li><li>Under <b>Repository access</b>, choose <b>Only select repositories</b>, then <b>ClarkeLibrary</b>.</li><li>Check that <b>Contents</b> says <b>Read and write</b>, then press <b>Generate token</b> and copy it.</li></ol>`;
function settingsSheet() {
  open('Family settings', `<p class="err" id="ferr" role="alert"></p>
  <form id="aiF"><h3>Reading photos</h3><p>${access.ai ? 'A Claude API key is saved, so title pages and shelves can be read from photos.' : 'Add a Claude API key to read title pages and shelves from photos. It’s paid for by use, separately from a Claude subscription.'} Get one at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>, and set a low monthly limit there.</p>${pwBox('aiKey', access.ai ? 'Replace the Claude API key' : 'Claude API key', 'off')}<div class="foot"><button id="aiGo">Test and save</button>${access.ai ? '<button type="button" class="bad" id="aiNo">Remove it</button>' : ''}</div></form>
  <form id="tkF"><h3>Saving to GitHub</h3><p>${access.readOnly ? '<b>The saved key has expired or was removed, so nobody can edit.</b> ' : ''}The key lasts a year. To replace it:</p>${tokenHelp}${pwBox('tk', 'New GitHub key', 'off')}<div class="foot"><button id="tkGo">Save the key</button></div></form>
  ${access.readOnly ? '' : `<form id="pwF"><h3>Family password</h3><p>You don’t need the old one. Changing it signs everyone else out.</p>${user}${newPw}<div class="foot"><button id="pwGo">Change the password</button></div></form>`}`);
  $('#aiF').onsubmit = async e => { e.preventDefault(); const k = $('#aiKey').value.trim(); if (!k) { $('#ferr').textContent = 'Paste the Claude API key first.'; sheet.scrollTop = 0; return; } if (await working($('#aiGo'), 'Testing…', async () => { try { await AI(k).test(); } catch (x) { throw { message: aiWhy(x).replace(', or type the book in', '').replace(' under Family settings', '') }; } await Store.setKeys({ ai: k }); })) { close(); toast('Photos can be read now.'); } };
  if ($('#aiNo')) $('#aiNo').onclick = async () => { if (await working($('#aiNo'), 'Removing…', () => Store.setKeys({ ai: null }))) { close(); toast('The Claude key was removed.'); } };
  $('#tkF').onsubmit = async e => { e.preventDefault(); const k = $('#tk').value.trim(); if (!k) { $('#ferr').textContent = 'Paste the GitHub key first.'; sheet.scrollTop = 0; return; } if (await working($('#tkGo'), 'Saving…', () => Store.setKeys({ token: k }))) { close(); toast('The new GitHub key works.'); } };
  if ($('#pwF')) { wireNew(); $('#pwF').onsubmit = async e => { e.preventDefault(); if (await working($('#pwGo'), 'Changing…', async () => { const p = checkNew(); await Store.setPassword(p); })) { close(); toast('The family password was changed.'); } }; }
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
  p.hidden = false; p.className = s; p.innerHTML = s === 'saving' ? 'Saving…' : s === 'saved' ? 'Saved' : `<span>Not saved. ${esc(why(e))}</span>${['key', 'noaccess'].includes(e?.code) ? '<button data-do="settings">Settings</button>' : e?.code === 'changed' ? '' : e?.code === 'old' ? '<button data-do="renew">Refresh</button>' : '<button data-do="retry">Try now</button>'}`; if (s === 'saved') sayT = setTimeout(() => { p.hidden = true; }, 2200);
}
// a page left open for hours picks up a new version of the site by itself, but never in the middle of something
const MINE = document.querySelector('script[src^="app.js"]')?.getAttribute('src'); let looked = Date.now();
async function renew() { try { await fetch(location.pathname, { cache: 'reload' }); } catch { } location.reload(); }
async function checkSite() {
  if (document.hidden || Date.now() - looked < 600000) return; looked = Date.now();
  try { const t = await (await fetch(location.pathname, { cache: 'no-store' })).text(), now = /src="(app\.js[^"]*)"/.exec(t)?.[1]; if (!now || now === MINE || sessionStorage.getItem('site') === now) return; if (sheet.open || Drag.busy() || hand || pending || mode !== 'view' || Store.dirty() || Store.isOpen() && !await Store.stays()) { looked = Date.now() - 540000; return; } sessionStorage.setItem('site', now); renew(); } catch { }
}
addEventListener('focus', checkSite); document.addEventListener('visibilitychange', checkSite); setInterval(checkSite, 60000);
function start() {
  const slow = setTimeout(() => { if (!got.shelves) view.innerHTML = '<p class="loading">Still looking for the key…</p>'; }, 10000); let first = true;
  for (const n of ['rooms', 'cases', 'shelves']) db.collection(n).onSnapshot(s => {
    let fresh = !got[n]; for (const c of s.docChanges()) { const id = c.doc.id; if (c.type === 'removed') { delete S[n][id]; raw.delete(n + id); fresh = true; } else { const j = JSON.stringify(c.doc.data()); if (raw.get(n + id) !== j) { raw.set(n + id, j); S[n][id] = { ...JSON.parse(j), id }; fresh = true; } } } if (n === 'shelves') for (const q of Object.values(S.shelves)) q.items ||= [];
    got[n] = true; if (got.rooms && got.cases && got.shelves) { clearTimeout(slow); if (first) { first = false; render(); } else if (fresh && !view.classList.contains('go')) render(true); }
  });
  Desk.begin(); Store.start({ status, mode: m => { access = m; canEdit = m.edit; sample = m.edit && m.ai ? AI(m.ai) : null; lim = sample ? { images: {}, webSearch: {} } : {}; downloads = m.open ? DL : null; if (!m.edit) { mode = 'view'; sel.clear(); hand = pending = null; } document.body.classList.toggle('family', m.open); $('#menu').hidden = true; if (got.shelves) render(true); } })
    .then(async () => { await Desk.restore(); if (location.hash === '#setup') { if (await Store.hasSetup().catch(() => false)) toast('Family sign-in is already set up. Use the menu to sign in.'); else setupSheet(); history.replaceState(null, '', location.pathname); } }, e => { clearTimeout(slow); view.innerHTML = `<p class="loading">${esc(why(e))}</p>`; });
}
start();
