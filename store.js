// Where the library lives, and how it is protected.
//   data branch: library.json  what everyone sees (built from an allowed list of fields)
//                catalog.enc   the whole library, gzipped and encrypted (AES-GCM) with a random library key
//                family.json   that library key and the saving key, encrypted with a key made from the family password (PBKDF2)
// Nothing readable without the password is private, and nothing private is ever written to library.json.
const Store = (() => {
  const REPO = 'EconChrisClarke/ClarkeLibrary', BR = 'data', API = 'https://api.github.com/repos/' + REPO, RAW = `https://raw.githubusercontent.com/${REPO}/${BR}/`, ITER = 1000000, KINDS = ['rooms', 'cases', 'shelves', 'docs'];
  const te = new TextEncoder(), td = new TextDecoder(), S = crypto.subtle;
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
  const pipe = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));

  // ---------- locks
  const kekOf = async (pw, salt, iter) => S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await S.importKey('raw', te.encode(pw.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const lock = async (key, bytes) => { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, bytes)), o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return b64(o); };
  const unlock = async (key, s) => { const u = un64(s); return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))); };
  const dekOf = raw => S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const sealLib = async (key, m) => lock(key, await pipe(te.encode(JSON.stringify(toTree(m))), new CompressionStream('gzip'))), openLib = async (key, s) => toMap(JSON.parse(td.decode(await pipe(await unlock(key, s), new DecompressionStream('gzip')))));

  // ---------- this device: the sign-in key (which scripts can use but not copy out) and any edits not yet saved
  const idb = (mode, fn) => new Promise((ok, no) => { const q = indexedDB.open('clarke-library', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = () => no(q.error); q.onsuccess = () => { const t = q.result.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { q.result.close(); ok(r?.result); }; t.onerror = () => { q.result.close(); no(t.error); }; }; });
  const keep = (k, v) => idb('readwrite', s => v === null ? s.delete(k) : s.put(v, k)).catch(() => { }), kept = k => idb('readonly', s => s.get(k)).catch(() => undefined);

  // ---------- the library in memory: 'shelves/id' -> document
  const toMap = t => { const m = new Map(); for (const k of KINDS) for (const [id, d] of Object.entries(t[k] || {})) m.set(k + '/' + id, d); return m; };
  const toTree = m => { const t = { rooms: {}, cases: {}, shelves: {}, docs: {} }; for (const p of [...m.keys()].sort()) { const [k, id] = p.split('/'); t[k][id] = m.get(p); } return t; };
  let cur = new Map(), base = new Map(), head = null, fam = null, ends = null, on = {}, timer = null, busy = null, tries = 0, readOnly = false; const ears = [];
  const isOpen = () => !!ends;
  function show(next) { const old = cur; cur = next; for (const e of ears) e.next(changes(e.c, old, next)); }
  const snap = (p, d) => ({ id: p.split('/')[1], exists: d !== undefined, data: () => copy(d), metadata: { fromCache: false } });
  const changes = (c, a, b) => { const l = [], pre = c + '/'; let n = 0; for (const [p, d] of b) if (p.startsWith(pre)) { n++; if (!a.has(p) || !same(a.get(p), d)) l.push({ type: a.has(p) ? 'modified' : 'added', doc: snap(p, d) }); } for (const p of a.keys()) if (p.startsWith(pre) && !b.has(p)) l.push({ type: 'removed', doc: snap(p) }); return { size: n, metadata: { fromCache: false }, docChanges: () => l }; };
  function put(p, d) { if (!isOpen() || readOnly) throw { code: 'invalid_argument' }; const m = new Map(cur); d === undefined ? m.delete(p) : m.set(p, copy(d)); show(m); stash(); later(1200); }
  const db = {
    doc: p => ({ get: async () => snap(p, cur.get(p)), set: async d => put(p, d), delete: async () => put(p, undefined) }),
    collection: c => ({ limit() { return this; }, onSnapshot(next) { ears.push({ c, next }); if (cur.size) next(changes(c, new Map(), cur)); return () => { }; } })
  };

  // ---------- what the public may see
  const KEEP = ['id', 'num', 't', 'a', 'tr', 'il', 'pub', 'ed', 'y1', 'y2', 'pg', 'gr', 'tm', 'col', 'lc', 'h', 'w', 'lay', 'on', 'np', 'deco', 'lp', 'k', 'name', 'top', 'front'], SHOWN = ['t', 'a', 'tr', 'il', 'pub', 'ed', 'y1', 'y2', 'pg', 'gr'];
  // Everything except the children's names. Older files are compared by their own rules: v 1 left out notes and reading dates, v 1 and 2 left out books marked family only, v 1 to 3 had no title color, lettering or trinket shift, v 1 to 4 no boxes, v 1 to 5 no magazines.
  function publicOf(m, v = V) {
    const more = v > 1 ? ['dc', 'n', 'ci'] : [], looks = [...v > 3 ? ['fc', 'ff', 'dx'] : [], ...v > 4 ? ['bx', 'bc', 'bh', 'bw', 'bs'] : [], ...v > 5 ? ['ct', 'vt'] : []], pv = m.get('docs/private') || {}, words = (pv.words || []).map(w => w.replace(/[^\p{L}\p{N} '-]/gu, '')).filter(Boolean), re = words.length ? new RegExp(`(?<!\\p{L})(${words.join('|')})(?=(?:['’]?s)?(?!\\p{L}))`, 'giu') : null;
    const named = s => { if (!re || !s) return false; let t = String(s); for (const a of pv.allow || []) t = t.split(a).join(''); re.lastIndex = 0; return re.test(t); }, tidy = s => re ? String(s ?? '').replace(re, 'Kid') : s, pick = (o, ks) => { const r = {}; for (const k of ks) if (o[k] !== undefined && o[k] !== null && o[k] !== '') r[k] = o[k]; return r; };
    const out = { rooms: {}, cases: {}, shelves: {} }, sorted = [...m.keys()].sort();
    for (const p of sorted) {
      const [k, id] = p.split('/'), d = m.get(p);
      if (k === 'rooms') out.rooms[id] = { ...pick(d, ['b', 'floor', 'ord', 'wall']), name: d.pub || tidy(d.name), items: d.items || [] };
      else if (k === 'cases') out.cases[id] = { ...pick(d, ['kind', 'wood', 'style']), name: tidy(d.name) };
      else if (k === 'shelves' && id !== 'removed') out.shelves[id] = {
        case: d.case, ord: d.ord, name: tidy(d.name), known: true, items: (d.items || []).filter(b => !(v < 3 && b.hide) && !SHOWN.some(f => named(b[f]))).map(b => {
          const q = pick(b, [...KEEP, ...looks, ...more]); for (const k of more) if (q[k]) q[k] = tidy(q[k]); if (b.k) q.name = tidy(b.name); if (b.dc && !q.tm) q.tm = 1; const fl = b.fl === '*' ? [...SHOWN, ...more] : String(b.fl || '').split(','), f = [...SHOWN, ...more].filter(x => fl.includes(x) && q[x] !== undefined); if (f.length) q.fl = f.join(','); return q;
        })
      };
    }
    return JSON.stringify(v > 1 ? { v, ...out } : out);
  }

  // ---------- two people at once: keep both sets of changes
  function mergeItems(b, o, t) {
    const B = new Map(b.map(x => [x.id, x])), O = new Map(o.map(x => [x.id, x])), T = new Map(t.map(x => [x.id, x])), ids = l => l.map(x => x.id).filter(i => B.has(i)), keep3 = l => ids(l).filter(i => O.has(i) && T.has(i)), moved = !same(keep3(o), keep3(b)), lead = moved ? o : t, other = moved ? t : o, L = moved ? O : T, X = moved ? T : O;
    const out = lead.filter(x => X.has(x.id) || !B.has(x.id)).map(x => { const mine = O.get(x.id), theirs = T.get(x.id), was = B.get(x.id); return mine && theirs ? (was && same(mine, was) ? theirs : mine) : x; });
    other.forEach((x, i) => { if (L.has(x.id) || B.has(x.id)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const n = out.findIndex(q => q.id === other[j].id); if (n >= 0) { at = n + 1; break; } } out.splice(at, 0, x); });
    return out;
  }
  function merge(b, o, t) {
    const m = new Map(); for (const p of new Set([...o.keys(), ...t.keys()])) {
      const B = b.get(p), O = o.get(p), T = t.get(p); let r;
      if (same(O, T) || same(T, B)) r = O; else if (same(O, B)) r = T; else if (O === undefined || T === undefined) r = O || T;
      else { r = { ...T }; for (const k of new Set([...Object.keys(O), ...Object.keys(T)])) if (!same(O[k], B?.[k])) { if (O[k] === undefined) delete r[k]; else r[k] = O[k]; } if (p.startsWith('shelves/')) r.items = mergeItems(B?.items || [], O.items || [], T.items || []); }
      if (r !== undefined) m.set(p, r);
    } // a book moved by one person and edited by another must not end up on two shelves
    const seen = new Map(); for (const [p, d] of m) if (p.startsWith('shelves/')) for (const x of d.items || []) { if (!seen.has(x.id)) seen.set(x.id, []); seen.get(x.id).push(p); }
    for (const [id, ps] of seen) if (ps.length > 1) { const has = (M, p) => (M.get(p)?.items || []).some(x => x.id === id), win = ps.find(p => has(o, p) && !has(b, p)) || ps.find(p => has(t, p) && !has(b, p)) || ps[0]; for (const p of ps) if (p !== win) m.set(p, { ...m.get(p), items: m.get(p).items.filter(x => x.id !== id) }); }
    // and an edit survives even if the other person moved that book
    const all = M => { const r = new Map(); for (const [p, d] of M) if (p.startsWith('shelves/')) for (const x of d.items || []) r.set(x.id, x); return r; }, wb = all(b), wo = all(o), wt = all(t);
    for (const [p, d] of m) if (p.startsWith('shelves/') && d.items?.some(x => wb.has(x.id) && same(x, wb.get(x.id)) && [wo, wt].some(w => w.has(x.id) && !same(w.get(x.id), x)))) m.set(p, { ...d, items: d.items.map(x => { const was = wb.get(x.id); return was && same(x, was) ? [wo, wt].map(w => w.get(x.id)).find(y => y && !same(y, was)) || x : x; }) });
    return m;
  }

  // ---------- GitHub
  async function gh(path, o = {}) {
    const h = { Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, tok = o.token ?? ends?.token; if (tok && !o.anon) h.Authorization = 'Bearer ' + tok; if (o.body) h['Content-Type'] = 'application/json';
    if (!o.method) path += (path.includes('?') ? '&' : '?') + 't=' + Date.now(); // never a saved copy
    let r; try { r = await fetch(API + path, { method: o.method || 'GET', headers: h, body: o.body && JSON.stringify(o.body), cache: 'no-store' }); } catch { throw { code: 'offline' }; }
    if (r.ok) return o.raw ? r.text() : r.json(); const e = await r.json().catch(() => ({})); throw { status: r.status, code: r.status === 401 ? 'key' : r.status === 403 && /rate limit/i.test(e.message || '') || r.status === 429 ? 'slow' : r.status === 403 || r.status === 404 && o.body ? 'noaccess' : r.status === 409 || r.status === 422 ? 'raced' : r.status === 404 ? 'missing' : 'github', message: e.message };
  }
  const file = async (name, ref, o) => { try { return await gh(`/contents/${name}?ref=${ref}`, { raw: true, ...o }); } catch (e) { if (['key', 'noaccess', 'slow'].includes(e.code)) { const r = await fetch(RAW.replace(/data\/$/, ref + '/') + name, { cache: 'no-store' }).catch(() => null); if (r?.ok) return r.text(); } throw e; } };
  const tip = async o => (await gh('/git/ref/heads/' + BR, o)).object.sha;
  async function commit(files, parent, msg, o) {
    const tree = []; for (const [path, content] of Object.entries(files)) if (content === null) tree.push({ path, mode: '100644', type: 'blob', sha: null }); else tree.push({ path, mode: '100644', type: 'blob', sha: (await gh('/git/blobs', { method: 'POST', body: { content, encoding: 'utf-8' }, ...o })).sha });
    const c0 = await gh('/git/commits/' + parent, o), t = await gh('/git/trees', { method: 'POST', body: { base_tree: c0.tree.sha, tree }, ...o }), c = await gh('/git/commits', { method: 'POST', body: { message: msg, tree: t.sha, parents: [parent] }, ...o });
    await gh('/git/refs/heads/' + BR, { method: 'PATCH', body: { sha: c.sha, force: false }, ...o }); return c.sha;
  }

  // ---------- saving in the background
  const dirty = () => { for (const [p, d] of cur) if (base.get(p) !== d && !same(base.get(p), d)) return true; for (const p of base.keys()) if (!cur.has(p)) return true; return false; };
  // V = the format of library.json. A page left open for hours can be running older code, which would quietly undo newer data. So a page that meets
  // a newer V than its own stops saving and asks to be refreshed. (catalog.enc used to be library.enc: the new name stops pages from before this rule.)
  const V = 6, ENC = 'catalog.enc'; let seen = V, legacy = false, force = false;
  const say = (s, e) => on.status?.(s, e); let lastPub = null, stashT;
  const stash = () => { clearTimeout(stashT); stashT = setTimeout(stashNow, 150); };
  async function stashNow() { clearTimeout(stashT); if (!isOpen()) return; if (!dirty()) return keep('pending', null); const o = {}, b = {}; for (const p of new Set([...cur.keys(), ...base.keys()])) if (!same(cur.get(p), base.get(p))) { o[p] = cur.get(p) ?? null; b[p] = base.get(p) ?? null; } await keep('pending', await lock(ends.dek, te.encode(JSON.stringify({ o, b })))); }
  function later(ms) { clearTimeout(timer); say('saving'); timer = setTimeout(saveQuiet, ms); }
  async function save() {
    if (busy) return busy; if (!isOpen() || !dirty() && !force) return; clearTimeout(timer);
    busy = (async () => {
      for (let n = 0; ; n++) try {
        const now = await tip(); if (now !== head) { const theirs = await openFull(ends.dek, now), m = merge(base, cur, theirs); base = theirs; head = now; lastPub = null; show(m); if (!dirty() && !force) break; }
        const mine = cur, files = { [ENC]: await sealLib(ends.dek, mine), ...(legacy ? { 'library.enc': null } : {}) }, pub = publicOf(mine); if (pub !== lastPub) files['library.json'] = pub;
        head = await commit(files, head, 'Update the library'); base = mine; lastPub = pub; seen = V; legacy = force = false; break;
      } catch (e) { if (e.code === 'raced' && n < 5) { await new Promise(r => setTimeout(r, 300 + Math.random() * 900)); continue; } if (e.name === 'OperationError') e = { code: 'changed' }; throw e; }
    })();
    try { await busy; busy = null; tries = 0; stash(); if (dirty()) later(600); else say('saved'); }
    catch (e) { busy = null; say('failed', e); if (!['key', 'noaccess', 'changed', 'old'].includes(e.code)) timer = setTimeout(saveQuiet, Math.min(60000, 4000 * 2 ** tries++)); throw e; }
  }
  const saveQuiet = () => save()?.catch?.(() => { });
  async function refresh() { if (!isOpen() || busy || document.hidden) return; if (dirty()) return saveQuiet(); try { const now = await tip(); if (now === head || busy || dirty()) return; const t = await openFull(ends.dek, now); if (busy || dirty()) return; head = now; base = t; lastPub = null; show(t); } catch (e) { if (e.name === 'OperationError') say('failed', { code: 'changed' }); else if (e.code === 'old') say('failed', e); } }
  setInterval(refresh, 60000); addEventListener('focus', refresh); addEventListener('online', saveQuiet); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (isOpen() && dirty()) saveQuiet(); } else refresh(); });
  addEventListener('beforeunload', e => { if (isOpen() && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- library.json is the catalog, and anyone who can write to the repository (Claude, on request) may edit it directly.
  // catalog.enc adds what visitors don't see. When the two differ, library.json wins for everything it shows, and private details stay put.
  function takeIn(F, P1) {
    const P0 = JSON.parse(publicOf(F, P1.v || 1)), m = new Map(F), gone = [], stray = [], full = new Map(), was = new Map(), now = new Set();
    for (const [p, d] of F) if (p.startsWith('shelves/')) for (const x of d.items || []) full.set(x.id, x);
    for (const s of Object.values(P0.shelves)) for (const x of s.items) was.set(x.id, x);
    for (const s of Object.values(P1.shelves)) for (const x of s.items || []) now.add(x.id);
    const patch = (d, a, b, skip = []) => { d = { ...d }; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!skip.includes(k) && !same(a[k], b[k])) { if (b[k] === undefined) delete d[k]; else d[k] = b[k]; } return d; };
    const item = y => { const f = full.get(y.id), x = was.get(y.id); return !f ? y : x ? patch(f, x, y) : (({ hide, ...r }) => r)({ ...f, ...y }); };
    for (const k of ['rooms', 'cases', 'shelves']) {
      for (const [id, a] of Object.entries(P0[k])) if (!P1[k][id]) { if (k === 'shelves') stray.push(...(m.get('shelves/' + id).items || []).filter(x => !was.has(x.id) && !now.has(x.id))); m.delete(k + '/' + id); }
      for (const [id, b] of Object.entries(P1[k])) {
        const p = k + '/' + id, a = P0[k][id], f = F.get(p); if (a && same(a, b)) continue; if (!a || !f) { m.set(p, k === 'shelves' ? { ...b, items: (b.items || []).map(item) } : b); continue; }
        const d = patch(f, a, b, k === 'rooms' ? ['name'] : k === 'shelves' ? ['items'] : []); if (k === 'rooms' && a.name !== b.name) { if (f.pub || f.name !== a.name) d.pub = b.name; else d.name = b.name; }
        if (k === 'shelves' && !same(a.items, b.items)) { const l = (b.items || []).map(item), o = f.items || []; o.forEach((x, i) => { if (was.has(x.id) || now.has(x.id)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const n = l.findIndex(q => q.id === o[j].id); if (n >= 0) { at = n + 1; break; } } l.splice(at, 0, x); }); d.items = l; }
        m.set(p, d);
      }
    }
    for (const id of was.keys()) if (!now.has(id) && !full.get(id).k) gone.push(full.get(id));
    const rm = m.get('shelves/removed') || { case: '', ord: 0, name: 'Removed books', known: true, xl: ['', '', ''], head: [], items: [] }, kept_ = (rm.items || []).filter(x => !now.has(x.id)); if (gone.length || kept_.length !== (rm.items || []).length) m.set('shelves/removed', { ...rm, items: [...kept_, ...gone] });
    if (stray.length) { const ar = m.get('shelves/arrivals') || { case: '', ord: 0, name: 'New arrivals', known: true, xl: ['', '', ''], head: [], items: [] }; m.set('shelves/arrivals', { ...ar, items: [...(ar.items || []), ...stray] }); }
    return m;
  }
  async function openFull(dek, ref, o) {
    let was = false; const [e, p] = await Promise.all([file(ENC, ref, o).catch(x => { if (x.code !== 'missing') throw x; was = true; return file('library.enc', ref, o); }), file('library.json', ref, o)]); let P; try { P = JSON.parse(p); } catch { throw { message: 'The catalog file can’t be read just now. Try again in a few minutes.' }; } if ((P.v || 1) > V) throw { code: 'old' };
    const F = await openLib(dek, e); seen = P.v || 1; legacy = was; return takeIn(F, P);
  }

  // ---------- signing in and out
  const readFam = async () => { try { return JSON.parse(await file('family.json', BR, { anon: true })); } catch (e) { if (e.code === 'missing') return null; throw e; } };
  const tell = () => on.mode?.({ open: isOpen(), edit: isOpen() && !readOnly, ai: ends?.ai || null, readOnly });
  async function enter(kek, f) {
    const s = JSON.parse(td.decode(await unlock(kek, f.box))), e = { kek, dek: await dekOf(un64(s.dek)), token: s.token, ai: s.ai || null, raw: s }; let now, ro = false;
    try { now = await tip({ token: e.token }); } catch (x) { if (x.code === 'offline') throw x; if (x.code !== 'key' && x.code !== 'noaccess') throw x; ro = true; now = BR; }
    let m = await openFull(e.dek, now, ro ? { anon: true } : { token: e.token }); ends = e; fam = f; readOnly = ro; base = m; head = now; lastPub = null; tries = 0;
    const p = ro ? null : await kept('pending'); if (p) try { const { o, b } = JSON.parse(td.decode(await unlock(e.dek, p))), O = new Map(m), B = new Map(m); for (const [k, v] of Object.entries(o)) v === null ? O.delete(k) : O.set(k, v); for (const [k, v] of Object.entries(b)) v === null ? B.delete(k) : B.set(k, v); m = merge(B, O, base); } catch { keep('pending', null); }
    tell(); show(m); force = !ro && (seen < V || legacy); if (dirty() || force) later(200); if (ro) say('failed', { code: 'key' });
  }
  // For a minute or so after a password change GitHub can hand out the old key file, so look again before calling a password wrong.
  async function settle(kekFor) {
    for (let n = 0, f, kek, salt; ; n++) {
      f = await readFam(); if (!f) throw { code: 'nosetup' }; if (f.salt !== salt) { kek = await kekFor(f); salt = f.salt; }
      try { await enter(kek, f); return kek; } catch (e) { if (e.name !== 'OperationError' || n >= 2) throw e; } await new Promise(r => setTimeout(r, 1500));
    }
  }
  const remember = (kek, f) => Promise.all([keep('kek', kek), keep('fam', kek && f)]);
  async function signIn(pw, stay) { let kek; try { kek = await settle(f => kekOf(pw, un64(f.salt), f.iter)); } catch (e) { throw e.name === 'OperationError' ? { code: 'wrong' } : e; } await remember(stay ? kek : null, fam); }
  // the desk (see desk.js): what was open on this device, so it can be put back
  const stow = async (k, v) => { if (isOpen()) await keep(k, await lock(ends.dek, te.encode(JSON.stringify(v)))); }, stowed = async k => { const x = await kept(k); return x && isOpen() ? JSON.parse(td.decode(await unlock(ends.dek, x))) : null; }, stowPics = l => keep('deskpics', l), stowedPics = () => kept('deskpics');
  async function signOut() { if (dirty() && !readOnly) await save(); await remember(null); await keep('pending', null); await keep('desk', null); await keep('deskpics', null); ends = fam = null; base = new Map(); head = null; readOnly = false; clearTimeout(timer); tell(); await loadPublic(); }
  async function loadPublic() { let t; for (const u of [RAW + 'library.json', 'library.json']) try { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) { t = await r.json(); break; } } catch { } if (!t) throw { message: 'The library could not be loaded. Check your connection and reload the page.' }; show(toMap(t)); }
  async function start(h) { on = h; tell(); const kek = await kept('kek'); if (kek) try { const mine = await kept('fam'), f = await readFam(); if (f && mine && f.salt !== mine.salt) try { return await enter(kek, mine); } catch (e) { if (e.name !== 'OperationError') throw e; } if (f) return await settle(() => kek); } catch (e) { if (e.name === 'OperationError') { await remember(null); setTimeout(() => say('signedout'), 600); } else setTimeout(() => say('cantopen', e), 600); } await loadPublic(); }

  // ---------- first setup, and changing the keys or the password
  const box = async (kek, s) => lock(kek, te.encode(JSON.stringify(s))), famFile = (salt, b) => JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), box: b });
  async function setup(tree, token, pw, ai, stay) {
    if (await readFam()) throw { code: 'already' }; for (const k of ['rooms', 'cases', 'shelves', 'docs']) if (!tree?.[k]) throw { code: 'badfile' }; const m = toMap(tree); if (!m.size) throw { code: 'badfile' };
    const salt = crypto.getRandomValues(new Uint8Array(16)), raw = crypto.getRandomValues(new Uint8Array(32)), kek = await kekOf(pw, salt, ITER), dek = await dekOf(raw), s = { dek: b64(raw), token, ai: ai || null }, now = await tip({ token }), f = famFile(salt, await box(kek, s));
    await commit({ 'family.json': f, [ENC]: await sealLib(dek, m), 'library.json': publicOf(m) }, now, 'Set up family editing', { token }); await enterAfter(kek, f, stay);
  }
  const enterAfter = async (kek, f, stay) => { await remember(stay ? kek : null, JSON.parse(f)); for (let i = 0; ; i++) try { return await enter(kek, JSON.parse(f)); } catch (e) { if (i > 3) throw e; await new Promise(r => setTimeout(r, 700)); } };
  async function setKeys(ch) { // ch: {token} and/or {ai}
    if (!isOpen()) throw { code: 'wrong' }; const s = { ...ends.raw, ...ch }, f = famFile(un64(fam.salt), await box(ends.kek, s)).replace(/"iter":\d+/, `"iter":${fam.iter}`), token = s.token, was = ends; if (!readOnly && dirty()) await (ch.token ? stashNow() : save()); const now = await tip({ token }); if (!same((await readFam())?.salt, fam.salt)) throw { code: 'changed' };
    await commit({ 'family.json': f }, now, 'Update the family keys', { token }); await enterAfter(was.kek, f, !!(await kept('kek')));
  }
  async function setPassword(pw) { // a signed-in device already holds the key, so the old password isn't needed
    if (!isOpen()) throw { code: 'wrong' }; const f0 = await readFam(); let s; try { s = JSON.parse(td.decode(await unlock(ends.kek, f0.box))); } catch { throw { code: 'changed' }; } if (dirty()) await save(); await refresh();
    const salt = crypto.getRandomValues(new Uint8Array(16)), raw = crypto.getRandomValues(new Uint8Array(32)), kek = await kekOf(pw, salt, ITER), dek = await dekOf(raw), now = await tip(), m = await openFull(ends.dek, now), f = famFile(salt, await box(kek, { ...s, dek: b64(raw) }));
    await commit({ 'family.json': f, [ENC]: await sealLib(dek, m), ...(legacy ? { 'library.enc': null } : {}) }, now, 'Change the family password'); await enterAfter(kek, f, !!(await kept('kek')));
  }
  return { db, stow, stowed, stowPics, stowedPics, start, signIn, signOut, setup, setKeys, setPassword, hasSetup: async () => !!(await readFam()), retry: () => { tries = 0; say('saving'); return save(); }, isOpen, dirty, stays: async () => !!(await kept('kek')), _t: { takeIn, merge, publicOf, toMap, cur: () => cur } };
})();
