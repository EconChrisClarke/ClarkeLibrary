// Changing how things look: a trinket's spot, and a book's size, colors, lettering and decoration.
// Loaded before app.js; everything here runs later, when app.js is ready.

// ---------- trinkets. "top" lies on the books, "front" stands before them, neither = stands between them.
// Those two hang on the book before them; "dx" shifts them from where they would sit by themselves.
const sits = b => b.top ? 'top' : b.front ? 'front' : '';
function layout(sid, items) { return Art.shelf(items, '#7f4b36', { ...(drawn[sid] || {}), add: false, sel: null, hold: null }); }
function placeTrinket(items, b, cx, how, sid) { // the shelf's items with trinket b centered at cx (in drawing units)
  const rest = items.filter(q => q.id !== b.id), t = Art.toy(b), pos = layout(sid, rest).pos, n = { ...b }; delete n.on; delete n.top; delete n.front; delete n.dx;
  if (!how) { const i = pos.find(p => cx < p.x + p.w / 2)?.i ?? rest.length; rest.splice(i, 0, n); return settlePiles(items, rest); }
  const a = pos.filter(p => p.x <= cx).at(-1); let i = a ? a.end : 0; while (i < rest.length && rest[i].k && (rest[i].top || rest[i].front)) i++;
  n[how] = true; const dx = Math.round(cx - t.w / 2 - Art.perch(n, a || { x: 40, w: 60 })); if (dx) n.dx = dx; rest.splice(i, 0, n); return settlePiles(items, rest);
}
let toy = null; // the trinket being placed: {sid, id}
const toyNow = () => toy && S.shelves[toy.sid]?.items.find(b => b.id === toy.id && b.k);
function pickToy(sid, id) { toy = { sid, id }; mode = 'view'; sel.clear(); render(true); }
function toyBar() { // called after every render
  let el = $('#toy'); const b = cur().p === 'shelf' && toy?.sid === cur().id && !hand && !pending && mode === 'view' && canEdit ? toyNow() : null;
  if (!b) { toy = null; el?.remove(); return; } view.querySelector(`.bk[data-id="${CSS.escape(b.id)}"]`)?.classList.add('toy');
  const held = document.activeElement?.closest?.('#toy') && document.activeElement.dataset.t; if (!el) { el = document.createElement('div'); el.id = 'toy'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Place the trinket'); $('#hand').after(el); }
  const how = sits(b), pic = d => `<svg viewBox="0 0 44 30" aria-hidden="true"><g fill="#8a6a48" stroke="#1b0f0a" stroke-width="1.6"><rect x="4" y="8" width="8" height="20"/><rect x="12" y="8" width="8" height="20"/>${how, d}</g></svg>`, bk = '<rect x="20" y="8" width="8" height="20"/><rect x="28" y="8" width="8" height="20"/>', red = 'fill="#d23b2c"', pic2 = d => `<svg viewBox="0 0 44 30" aria-hidden="true"><g fill="#d9a441" stroke="#1b0f0a" stroke-width="1.6">${d}</g></svg>`;
  const H = [['front', 'In front', bk + `<circle ${red} cx="20" cy="22" r="6"/>`], ['', 'Between', `<circle ${red} cx="26" cy="22" r="5.5"/><rect x="32" y="8" width="8" height="20"/>`], ['top', 'On top', bk + `<circle ${red} cx="20" cy="4.5" r="4"/>`]];
  el.innerHTML = `<b class="nm">${esc(b.name || Art.T[b.k]?.n)}</b><span class="g"><button data-t="l" aria-label="Move left">←</button><button data-t="r" aria-label="Move right">→</button></span><span class="g seg">${H.map(([k, t, d]) => `<button data-t="h${k}" aria-pressed="${how === k}">${pic(d)}${t}</button>`).join('')}</span>${Art.MANY[b.k] ? `<span class="g mg"><button data-t="less" aria-label="Fewer">−</button><b role="status">${Art.countOf(b)}</b><button data-t="more" aria-label="More">+</button></span>` : ''}${b.k === 'magazines' ? `<span class="g seg"><button data-t="lie" aria-pressed="${!b.vt}">${pic2('<rect x="6" y="8" width="32" height="5"/><rect x="6" y="13" width="32" height="5"/><rect x="6" y="18" width="32" height="5"/><rect x="6" y="23" width="32" height="5"/>')}Stacked</button><button data-t="stand" aria-pressed="${!!b.vt}">${pic2('<rect x="10" y="6" width="5" height="22"/><rect x="15" y="6" width="5" height="22"/><rect x="20" y="6" width="5" height="22"/><rect x="25" y="6" width="5" height="22"/>')}Standing</button></span>` : ''}${Art.FRAMES[b.k] ? `<span class="g mg"><button data-t="pp" aria-label="Picture before">‹</button><b role="status" class="pn">${Art.PICS[Art.framed(b).pic][0]}</b><button data-t="pn" aria-label="Next picture">›</button></span>` : ''}<span class="g"><button data-t="mv" class="lo">Other shelf</button><button data-t="nm" class="lo">Rename</button><button data-t="rm" class="lo">Remove</button><button data-t="ok">Done</button></span>`;
  if (held) el.querySelector(`[data-t="${held}"]`)?.focus();
  const st = $('.stage'), g = view.querySelector('.bk.toy'); if (g && st) { const q = g.getBoundingClientRect(), p = st.getBoundingClientRect(); if (q.left < p.left + 20) st.scrollLeft -= p.left + 60 - q.left; else if (q.right > p.right - 20) st.scrollLeft += q.right - p.right + 60; }
}
async function toyTo(cx, how) { const { sid, id } = toy, b = toyNow(); if (!b) return; try { await change('shelves/' + sid, d => { d.items = placeTrinket(d.items, b, cx, how, sid); }); } catch (e) { toast(why(e)); } render(true); }
const toyAt = () => { const L = layout(toy.sid, S.shelves[toy.sid].items), p = L.toys[toy.id]; return { L, cx: p ? p.x + p.w / 2 : 60 }; };
async function nudge(dir, step = 14) {
  const b = toyNow(); if (!b) return; const { L, cx } = toyAt(), how = sits(b);
  if (how) return toyTo(Math.max(44, Math.min(L.w - 50, cx + dir * step)), how);
  const it = S.shelves[toy.sid].items, i = it.findIndex(q => q.id === b.id), pos = L.pos.filter(p => p.id !== b.id), n = dir < 0 ? pos.filter(p => p.i < i).at(-1) : pos.find(p => p.i > i); if (!n) return toast(dir < 0 ? 'It’s at the left end.' : 'It’s at the right end.');
  await change('shelves/' + toy.sid, d => { const was = d.items, r = was.filter(q => q.id !== b.id), { on, ...c } = b; r.splice(dir < 0 ? n.i : n.end - 1, 0, c); d.items = settlePiles(was, r); }); render(true);
}
async function heap(step, vt) { // more or fewer magazines, or stacked / standing
  const b = toyNow(); if (!Art.MANY[b?.k]) return; const up = b.k === 'magazines' && (vt ?? !!b.vt), was = Art.countOf(b), top = Art.mostOf({ ...b, vt: up }), n = Math.max(1, Math.min(top, was + step)); if (step && n === was) { stopAgain(); return toast(step > 0 ? `${top} is as many as fit${b.k === 'magazines' && !up ? '. Stand them up, or add another stack' : ''}.` : 'One is the fewest.'); }
  const { cx } = toyAt(), how = sits(b), next = { ...b, ct: n }; if (up) next.vt = true; else delete next.vt;
  try { await change('shelves/' + toy.sid, d => { const i = d.items.findIndex(q => q.id === b.id); if (i < 0) return; d.items[i] = next; if (how && vt != null) d.items = placeTrinket(d.items, next, cx, how, toy.sid); }); } catch (e) { stopAgain(); toast(why(e)); } render(true);
}
async function nextPic(step) { const b = toyNow(), n = Art.PICS.length; if (!Art.FRAMES[b?.k]) return; try { await change('shelves/' + toy.sid, d => { const q = d.items.find(q => q.id === b.id); if (q) q.ct = (Art.framed(q).pic + step + n) % n + 1; }); } catch (e) { toast(why(e)); } render(true); } // "ct" of a frame = which picture
let again = null; const stopAgain = () => { clearInterval(again); clearTimeout(again); again = null; };
document.addEventListener('pointerdown', e => { const k = e.target.closest?.('#toy [data-t]')?.dataset.t; if (k === 'l' || k === 'r') { stopAgain(); again = setTimeout(() => { again = setInterval(() => nudge(k === 'l' ? -1 : 1), 110); }, 380); } else if (k === 'less' || k === 'more') { stopAgain(); again = setTimeout(() => { again = setInterval(() => heap(k === 'less' ? -1 : 1), 90); }, 380); } }); for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, stopAgain);
document.addEventListener('click', e => {
  const k = e.target.closest?.('#toy [data-t]')?.dataset.t; if (!k) return; const b = toyNow(), sid = toy?.sid; if (!b) return;
  if (k === 'l' || k === 'r') nudge(k === 'l' ? -1 : 1); else if (k === 'less' || k === 'more') heap(k === 'less' ? -1 : 1); else if (k === 'pp' || k === 'pn') nextPic(k === 'pn' ? 1 : -1); else if (k === 'lie' || k === 'stand') heap(0, k === 'stand'); else if (k[0] === 'h') toyTo(toyAt().cx, k.slice(1)); else if (k === 'ok') { toy = null; render(true); }
  else if (k === 'mv') { toy = null; render(true); moveSheet(sid, [b]); } else if (k === 'rm') { toy = null; removeThem(sid, [b]); }
  else if (k === 'nm') { open('Rename the trinket', `<label class="f">Name<input id="tn" value="${esc(b.name || '')}"></label><div class="foot"><button id="tnGo">Save</button><button class="quiet" data-do="close">Cancel</button></div>`); $('#tnGo').onclick = async () => { const v = $('#tn').value.trim(); close(); try { await change('shelves/' + sid, d => { const q = d.items.find(q => q.id === b.id); if (q) q.name = v || Art.T[b.k].n; }); } catch (x) { toast(why(x)); } render(true); }; }
});
addEventListener('keydown', e => { if (!toy || sheet.open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); nudge(e.key === 'ArrowLeft' ? -1 : 1); } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && Art.MANY[toyNow()?.k]) { e.preventDefault(); heap(e.key === 'ArrowUp' ? 1 : -1); } else if (e.key === 'Escape') { toy = null; render(true); } });

// ---------- a book's look
const DECOS = [['', 'Automatic'], ['bands', 'Raised bands'], ['rules', 'Gold lines'], ['plain', 'Plain'], ['label', 'Paper label'], ['band', 'Title band'], ['half', 'Leather ends'], ['ornate', 'Gilt frame'], ['stars', 'Stars'], ['flowers', 'Flowers'], ['stripe', 'Stripes']], ACCENT = ['label', 'band', 'half', 'stripe'];
const INKS = ['#ffe6a0', '#fff8e8', '#ffffff', '#e0a93c', '#c9ccd2', '#3a1c08', '#111111', '#8a1f1a', '#1f3f7a', '#1f5a3a'], FONTS = [['', 'Classic'], ['sans', 'Plain'], ['ital', 'Italic'], ['type', 'Typewriter']];
const setHead = b => (Art.volume(b.t)?.head || '').toLowerCase().trim();
function lookSheet(sid, ids, was) {
  const s = S.shelves[sid], bk = s.items.filter(b => ids.includes(b.id) && isBook(b)); if (!bk.length) return toast('Pick up a book first.'); const b = bk[0], many = bk.length > 1, wood = S.cases[s.case]?.wood || '#8a6a48', lay = b.lay || 'up', lying = lay === 'flat' || lay === 'over';
  const head = setHead(b), mates = many || !head ? [] : s.items.filter(q => isBook(q) && q.id !== b.id && setHead(q) === head), set = was?.set || {}, bset = was?.bset || {}; // set, bset: only what was touched, for the books and for the box
  // who is in the box: the picked books that stand, or everyone already in this book's box, or this book (with its whole set, if ticked)
  const upright = q => isBook(q) && !q.lay && !q.on, run = many ? null : Art.boxRun(s.items, s.items.indexOf(b)), inBox = run && run[1] - run[0] > 1 ? s.items.slice(...run) : null, boxed = () => many ? bk : inBox || [b, ...($('#lkM')?.checked && upright(b) ? mates.filter(upright) : [])], nid = newId();
  const now = q => { const o = { ...q }; for (const [k, v] of Object.entries(set)) v === null ? delete o[k] : o[k] = v; return o; }, L = () => Art.look(now(b));
  const crate = (q, i) => { const o = { ...q }; if (!('bs' in bset) && !q.bx) return o; if (bset.bs === null) { for (const k of BOX) delete o[k]; return o; } for (const [k, v] of Object.entries(bset)) v === null || v === '' ? delete o[k] : o[k] = v; if ('bs' in bset && (!o.bx || !inBox && boxed().length > 1 && upright(q))) o.bx = upright(q) ? nid : nid + 'x' + i; return o; };
  const lim = lying ? { h: ['Length', 110, 320], w: ['Thickness', 14, 60] } : lay === 'face' ? { h: ['Height', 90, 290], w: ['Width', 60, 240] } : { h: ['Height', 110, 290], w: ['Thickness', 14, 120] };
  const sw = (key, list, auto) => `<div class="sw" data-sw="${key}">${auto ? `<button type="button" class="auto" data-c="">Automatic</button>` : ''}${list.map(c => `<button type="button" data-c="${c}" aria-label="Color ${c}" style="background:${c}"></button>`).join('')}<input type="color" aria-label="Any other color" style="width:52px;height:36px;padding:0"></div>`;
  open(many ? `Change the look of ${bk.length} books` : 'Change its look', `<div id="lkP"></div><p class="err" id="ferr" role="alert"></p>
  ${['h', 'w'].map(k => `<label class="rg"><span>${lim[k][0]}</span><input type="range" data-r="${k}" min="${lim[k][1]}" max="${lim[k][2]}" step="2"></label>`).join('')}<button type="button" class="quiet sm" id="lkS">Use the automatic size</button>
  <p class="mh"><b>${lay === 'face' ? 'Cover' : 'Spine'} color</b></p>${sw('col', COLS)}<p class="mh"><b>Title color</b></p>${sw('fc', INKS, true)}
  <p class="mh"><b>Lettering</b></p><div class="chips" id="lkF">${FONTS.map(([k, t]) => `<button type="button" class="chip f-${k || 'std'}" data-f="${k}">${t}</button>`).join('')}</div>
  <p class="mh"><b>Decoration</b>${lying ? ' <small>shows when the book stands up</small>' : ''}</p><div class="decos" id="lkD"></div><div id="lkA"><p class="mh"><b>Accent color</b></p>${sw('lp', COLS, true)}</div>
  <div id="lkB"><p class="mh"><b>Box</b>${inBox ? ` <small>shared by ${inBox.length} books</small>` : ''}</p><div class="chips">${[['', 'No box'], ['open', lying || lay === 'face' ? 'In a box, open' : 'In a box, spines showing'], ['closed', 'In a closed box']].map(([k, t]) => `<button type="button" class="chip" data-b="${k}">${t}</button>`).join('')}${!many && !inBox && cur().p === 'shelf' && cur().id === sid ? '<button type="button" class="chip" id="lkW">In one box with other books…</button>' : ''}</div><div id="lkBx"><label class="rg"><span>Box ${lying ? 'length' : 'height'}</span><input type="range" data-bx="bh" min="0" max="110" step="2"></label><label class="rg"><span>Box ${lying ? 'depth' : 'width'}</span><input type="range" data-bx="bw" min="0" max="${lying ? 40 : 140}" step="2"></label><p class="mh"><b>Box color</b></p>${sw('bc', COLS, true)}</div>${inBox ? '<button type="button" class="quiet sm" id="lkO">Take just this book out</button>' : ''}</div>
  ${mates.length ? `<label class="chk"><input type="checkbox" id="lkM"><span>Do the same to the other ${mates.length === 1 ? 'book' : mates.length + ' books'} in this set on this shelf. A box holds them all together</span></label>` : ''}<div class="foot"><button id="lkGo">Save</button><button class="quiet" data-do="close">Cancel</button></div>`);
  const at = s.items.indexOf(b), p = lying && pilesOf(s.items).find(q => at >= q.from && at < q.end), near0 = () => inBox || boxed().length > 1 && !many ? s.items.filter(q => boxed().includes(q)).slice(0, 12) : many ? bk.slice(0, 9) : p ? s.items.slice(p.from, p.end) : s.items.slice(Math.max(0, at - 3), at + (lay === 'over' ? 6 : 4)).filter(q => q === b || isBook(q) && !q.on && q.lay !== 'flat'), chosen = new Set(ids);
  const paint = () => {
    const l = L(), who = new Set(boxed()), all = $('#lkM')?.checked, list = near0().map((q, i) => { let o = chosen.has(q.id) || all && mates.includes(q) ? now(q) : { ...q }; if (who.has(q)) o = crate(o, i); if (!p) { delete o.on; delete o.np; } return o; }), a = Art.shelf(list, wood, { minW: 0, open: true, found: null }); $('#lkP').innerHTML = `<div>${a.svg}</div>`; const box = $('#lkP svg'), g = box.querySelector(`[data-id="${CSS.escape(b.id)}"]`); box.querySelectorAll('[tabindex]').forEach(e => e.removeAttribute('tabindex')); if (!many) g?.classList.add('toy');
    for (const k of ['h', 'w']) { const e = sheet.querySelector(`[data-r=${k}]`); if (document.activeElement !== e || !(k in set) || set[k] === null) e.value = l[k]; }
    for (const [k, v] of [['col', l.col], ['fc', now(b).fc || ''], ['lp', now(b).lp || '']]) { const w = sheet.querySelector(`[data-sw=${k}]`); w.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q.dataset.c === v)); if (v) w.querySelector('input').value = v; }
    sheet.querySelectorAll('[data-f]').forEach(q => q.setAttribute('aria-pressed', q.dataset.f === (now(b).ff || ''))); const dc = now(b).deco || '';
    $('#lkD').innerHTML = DECOS.map(([k, t]) => { const o = { ...now(b), h: 150, w: 40 }; delete o.lay; k ? o.deco = k : delete o.deco; return `<button type="button" data-d="${k}" aria-pressed="${dc === k}">${Art.one(o)}${t}</button>`; }).join(''); $('#lkD').querySelectorAll('button').forEach(q => q.onclick = () => { set.deco = q.dataset.d || null; const y = sheet.scrollTop; paint(); sheet.scrollTop = y; });
    $('#lkA').hidden = !ACCENT.includes(l.deco); const bx = crate(b, 0), kind = bx.bx ? bx.bs || 'open' : ''; sheet.querySelectorAll('[data-b]').forEach(q => q.setAttribute('aria-pressed', q.dataset.b === kind)); $('#lkBx').hidden = !kind;
    for (const k of ['bh', 'bw']) { const e = sheet.querySelector(`[data-bx=${k}]`); if (document.activeElement !== e) e.value = bx[k] || 0; } const w = sheet.querySelector('[data-sw=bc]'); w.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q.dataset.c === (bx.bc || ''))); w.querySelector('input').value = Art.boxCol(bx);
  };
  sheet.querySelectorAll('[data-r]').forEach(e => e.oninput = () => { set[e.dataset.r] = +e.value; paint(); }); $('#lkS').onclick = () => { set.h = set.w = null; document.activeElement?.blur(); paint(); };
  sheet.querySelectorAll('[data-sw]').forEach(w => { const k = w.dataset.sw, to = k === 'bc' ? bset : set; w.querySelectorAll('button').forEach(q => q.onclick = () => { to[k] = q.dataset.c || null; paint(); }); w.querySelector('input').oninput = e => { to[k] = e.target.value; paint(); }; });
  sheet.querySelectorAll('[data-b]').forEach(q => q.onclick = () => { bset.bs = q.dataset.b === '' ? null : q.dataset.b === 'open' ? '' : 'closed'; paint(); if (q.dataset.b) $('#lkBx').scrollIntoView({ block: 'nearest' }); }); sheet.querySelectorAll('[data-bx]').forEach(e => e.oninput = () => { bset[e.dataset.bx] = +e.value || null; paint(); }); if ($('#lkM')) $('#lkM').onchange = paint;
  if ($('#lkW')) $('#lkW').onclick = () => { withOthers(b.id); toast('Tap the other books, then “Put in one box”.'); };
  sheet.querySelectorAll('[data-f]').forEach(q => q.onclick = () => { set.ff = q.dataset.f || null; paint(); });
  const save = async (fn, n) => {
    const old = JSON.parse(JSON.stringify(s.items)); $('#lkGo').disabled = true;
    try { await change('shelves/' + sid, d => { d.items = fn(d.items); }); close(); render(true); toast(n > 1 ? `Changed ${n} books.` : 'Changed.', () => change('shelves/' + sid, d => { const m = new Map(old.map(q => [q.id, q])), kept = d.items.filter(q => m.has(q.id)).length === old.length && d.items.length === old.length; d.items = kept ? old : d.items.map(q => m.get(q.id) || q); })); }
    catch (x) { $('#ferr').textContent = why(x); $('#lkGo').disabled = false; sheet.scrollTop = 0; }
  };
  $('#lkGo').onclick = () => {
    if (!Object.keys(set).length && !Object.keys(bset).length) return close(); const who = new Set([...ids, ...($('#lkM')?.checked ? mates.map(q => q.id) : [])]), in0 = new Set(boxed().map(q => q.bx).filter(Boolean)), box = 'bs' in bset ? boxed().map(q => q.id) : Object.keys(bset).length ? s.items.filter(q => in0.has(q.bx)).map(q => q.id) : [];
    save(items => {
      const was = items.map(q => ({ ...q })); let l = items.map(q => { let o = who.has(q.id) && isBook(q) && Object.keys(set).length ? { ...now(q), src: 'pick' } : { ...q }; const n = box.indexOf(q.id); if (n >= 0) o = crate(o, n); return o; });
      const in1 = l.filter(q => q.bx === nid); if (in1.length > 1) { const at = l.indexOf(in1[0]), n = l.slice(0, at).length; l = l.filter(q => q.bx !== nid); l.splice(n, 0, ...in1); settlePiles(was, l); } return l; // one box: its books stand together
    }, new Set([...(Object.keys(set).length ? who : []), ...box]).size);
  };
  if ($('#lkO')) $('#lkO').onclick = () => save(items => { const l = items.map(q => ({ ...q })), q = l.find(q => q.id === b.id), r = Art.boxRun(l, l.indexOf(q)); if (!r) return l; const end = l[r[1] - 1]; for (const k of BOX) delete q[k]; if (q === end) return l; const m = l.filter(x => x !== q); m.splice(m.indexOf(end) + 1, 0, q); return m; }, 1);
  if (was?.mates && $('#lkM')) $('#lkM').checked = true; Desk.on('look', () => ({ sid, ids, set, bset, mates: !!$('#lkM')?.checked }));
  paint();
}

// ---------- framing a shelf photo, so the shelves above and below stay out of it
function framer(files, box, was) { // draws one frame per photo; returns their crops as fractions
  const crops = files.map((_, i) => was?.[i] || { l: 0, t: 0, r: 1, b: 1 }), KEY = { l: ['Left', 'ArrowLeft', 'ArrowRight'], r: ['Right', 'ArrowLeft', 'ArrowRight'], t: ['Top', 'ArrowUp', 'ArrowDown'], b: ['Bottom', 'ArrowUp', 'ArrowDown'] };
  box.innerHTML = files.map((f, i) => `${files.length > 1 ? `<p class="mh"><b>Photo ${i + 1} of ${files.length}</b></p>` : ''}<div class="crop" data-i="${i}"><img alt="Your shelf photo" src="${URL.createObjectURL(f)}" draggable="false"><div class="frame">${Object.entries(KEY).map(([k, [n]]) => `<button type="button" class="e-${k}" data-e="${k}" aria-label="${n} edge. Use the arrow keys."></button>`).join('')}</div></div>`).join('');
  box.querySelectorAll('.crop').forEach(el => {
    const c = crops[+el.dataset.i], fr = el.querySelector('.frame'), put = () => { fr.style.inset = `${c.t * 100}% ${(1 - c.r) * 100}% ${(1 - c.b) * 100}% ${c.l * 100}%`; }, set = (k, v) => { const gap = .08; c[k] = k === 'l' ? Math.max(0, Math.min(c.r - gap, v)) : k === 'r' ? Math.min(1, Math.max(c.l + gap, v)) : k === 't' ? Math.max(0, Math.min(c.b - gap, v)) : Math.min(1, Math.max(c.t + gap, v)); put(); }; put(); let e = null, off = 0;
    el.addEventListener('pointerdown', q => { const r = el.getBoundingClientRect(), x = (q.clientX - r.left) / r.width, y = (q.clientY - r.top) / r.height, d = { l: Math.abs(x - c.l) * r.width, r: Math.abs(x - c.r) * r.width, t: Math.abs(y - c.t) * r.height, b: Math.abs(y - c.b) * r.height }; e = q.target.dataset?.e || Object.keys(d).sort((a, b) => d[a] - d[b])[0]; off = (e === 'l' || e === 'r' ? x : y) - c[e]; el.setPointerCapture(q.pointerId); q.preventDefault(); });
    el.addEventListener('pointermove', q => { if (!e) return; const r = el.getBoundingClientRect(); set(e, (e === 'l' || e === 'r' ? (q.clientX - r.left) / r.width : (q.clientY - r.top) / r.height) - off); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { e = null; });
    el.querySelectorAll('[data-e]').forEach(q => q.addEventListener('keydown', k => { const [, a, z] = KEY[q.dataset.e], d = k.key === a ? -1 : k.key === z ? 1 : 0; if (d) { k.preventDefault(); set(q.dataset.e, c[q.dataset.e] + d * .01); } }));
  });
  const show = () => box.nextElementSibling?.scrollIntoView({ block: 'nearest' }); box.querySelectorAll('img').forEach(i => { i.onload = show; });
  return crops;
}
