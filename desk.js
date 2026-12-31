// What is on the desk: the open sheet, everything typed into it, its photos, and what was picked up. Phones often throw a page
// away when you switch apps, even for a moment, and load it afresh when you come back. This puts it back the way it was.
// Kept on this device only, locked with the library's key. Sign-in and settings sheets are never kept, since they hold passwords.
const Desk = (() => {
  let tab; try { tab = sessionStorage.getItem('tab') || ''; } catch { } const known = !!tab; if (!tab) { tab = Math.random().toString(36).slice(2); try { sessionStorage.setItem('tab', tab); } catch { } }
  let sheetNow = null, ready = false, timer, last = '';
  // a sheet says how to open it again: k = which kind, get() = what it holds now, touched() = is there work in it worth offering again
  const on = (k, get, touched) => { sheetNow = { k, get, touched }; soon(); }, off = () => { sheetNow = null; soon(); };
  const soon = () => { clearTimeout(timer); timer = setTimeout(save, 200); };
  function state() {
    let s = null; if (sheetNow && sheet.open) try { s = { k: sheetNow.k, d: sheetNow.get(), touched: !!sheetNow.touched?.(), top: sheet.scrollTop }; } catch { }
    return { tab, hash: location.hash, y: Math.round(scrollY), x: Math.round(view.querySelector('.stage')?.scrollLeft || 0), mode, sel: [...sel], hand: hand ? { from: hand.from, ids: hand.items.map(b => b.id) } : null, pending, sheet: s };
  }
  function save() { clearTimeout(timer); if (!ready || !Store.isOpen()) return; const s = state(), j = JSON.stringify(s); if (j === last) return; last = j; return Store.stow('desk', { ...s, at: Date.now() }); }
  const pics = l => Store.stowPics(l && l.length ? l : null);
  async function restore() { // after signing in, which a returning page does by itself
    let d = null, p = null; try { d = await Store.stowed('desk'); p = d?.sheet ? await Store.stowedPics() : null; } catch { } ready = true; if (!d || !canEdit) return soon();
    const s = d.sheet, there = (d.hash || '#home') === (location.hash || '#home'), fresh = Date.now() - d.at < 12 * 36e5; if (d.tab === tab && known && there && fresh && !sheet.open) {
if (cur().p === 'shelf' && ['edit', 'add'].includes(d.mode) || d.hand || d.pending) {
        const l = d.hand && (S.shelves[d.hand.from]?.items || []).filter(b => d.hand.ids.includes(b.id)); if (l?.length) hand = { from: d.hand.from, items: l }; pending = d.pending; if (cur().p === 'shelf' && (d.mode !== 'add' || hand || pending || !d.hand)) mode = d.mode;
        const ids = new Set(S.shelves[cur().id]?.items.map(b => b.id)); d.sel.filter(i => ids.has(i)).forEach(i => sel.add(i)); render(true);
      }
      const st = view.querySelector('.stage'); if (st && d.x) st.scrollLeft = d.x; scrollTo(0, d.y); if (s) reopen(s, p || []);
    } else if (s?.touched && Date.now() - d.at < 7 * 864e5) { offer(s, p || []); return; } // another tab, or a browser that was closed: ask first
    soon();
  }
  function offer(s, p) { const n = s.d.b?.t; toast(n ? `You were still working on “${n.slice(0, 50)}”.` : 'You had unsaved work open.', () => { if (sheet.open) close(); reopen(s, p); return true; }, 'Continue', 20000); }
  const seek = (id, sid) => { for (const k of [sid, ...Object.keys(S.shelves)]) { const b = S.shelves[k]?.items.find(q => q.id === id); if (b) return [k, b]; } return []; };
  function reopen({ k, d, top }, p) {
    try {
      if (k === 'form') {
        if (d.isNew) form(S.shelves[d.sid] ? d.sid : 'arrivals', d.b, { ...d.info, orig: d.orig, photos: p });
        else { // the book may have changed meanwhile, on another device: keep that, and lay what was typed over it
          const [sid, now] = seek(d.orig.id, d.sid); if (!now || sid === 'removed') return toast('The book you were editing is no longer on a shelf.'); form(sid, onto(now, d.orig, d.b), { ...d.info, orig: { ...now } }); if (d.reading && p.length) sheet.reread?.(p);
        }
      } else if (k === 'card') { const [sid, b] = seek(d.id, d.sid); if (!b) return; card(sid, b.id); }
      else if (k === 'add') addSheet(S.shelves[d.sid] ? d.sid : 'arrivals', d.before, { ...d, pics: d.has.map(i => i < 0 ? null : p[i]) });
      else if (k === 'look') lookSheet(d.sid, d.ids, d); else if (k === 'turn') turnSheet(d.sid, d.ids); else if (k === 'search') search(d.q); else if (k === 'trinket') trinketSheet();
      else if (k === 'move') { const l = (S.shelves[d.from]?.items || []).filter(b => d.ids.includes(b.id)); if (l.length) moveSheet(d.from, l, d.q); }
      else if (k === 'match') { if (S.shelves[d.sid]) matchSheet(d.sid, { ...d, files: p }); } else if (k === 'arrange') ({ case: arrCase, room: arrRoom, house: arrHouse }[d.which])(d.id, d);
      sheet.scrollTop = top || 0; requestAnimationFrame(() => { sheet.scrollTop = top || 0; });
    } catch (e) { console.warn(e); if (sheet.open) close(); }
  }
  const begin = () => { for (const n of ['input', 'change', 'click']) sheet.addEventListener(n, soon); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save); document.addEventListener('freeze', save); addEventListener('hashchange', soon); document.addEventListener('click', soon); };
  return { begin, on, off, soon, save, pics, restore };
})();
// what changed between `a` and `b`, applied to `now`
function onto(now, a, b) { const o = { ...now }; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { if (b[k] === undefined) delete o[k]; else o[k] = b[k]; } return o; }
// Switching apps can also cut off a question to Claude halfway. If that happens, ask again once the page is back in front.
async function steady(fn) {
  let away = document.hidden; const see = () => { if (document.hidden) away = true; }; document.addEventListener('visibilitychange', see);
  try { return await fn(); } catch (e) { if (e?.code !== 'offline' || !away) throw e; while (document.hidden) await new Promise(r => document.addEventListener('visibilitychange', r, { once: true })); await new Promise(r => setTimeout(r, 600)); return await fn(); } finally { document.removeEventListener('visibilitychange', see); }
}
