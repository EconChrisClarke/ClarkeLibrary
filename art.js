// Drawing code for the library: every book, trinket, bookcase, room and piece of furniture is inline SVG.
// Style: "Inked old library". Nothing here reads or writes data.
const Art = (() => {
  const K = '#1b0f0a';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const okHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (h, k) => '#' + rgb(h).map(v => Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k).toString(16).padStart(2, '0')).join('');
  const lum = h => { const [r, g, b] = rgb(h); return (r * .299 + g * .587 + b * .114) / 255; };
  const R = (x, y, w, h, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e}/>`;
  const P = (d, f = 'none', e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
  const C = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const ink = (w = 2.2) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

  const PAL = ['#25304f', '#6b2a20', '#2f6b68', '#55703f', '#0f4a2a', '#5a5a8c', '#8a3b2e', '#c69b74', '#2f77b0', '#7a5a2e', '#3f3a4a', '#dfc08f', '#94552f', '#3f7a68', '#7d2f4a', '#4a6a86', '#b98a3c', '#384a3a', '#a33f3a', '#e6dcc6'];
  const SMALL = /ace|signet|ballantine|del rey|bantam|dell|mentor|pocket|berkley|avon|penguin|puffin|tor\b|fawcett|vintage|scholastic paper|aladdin|yearling|dover/i;

  // --- how a book looks: photo-matched values when we have them, a steady stand-in when we don't
  const volume = t => { const m = String(t).match(/^(.*?)[,:]?\s*\b(?:Vol(?:ume|s)?\.?|Book|#)\s*#?([IVXLC]+|\d+|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten)\b[:.,]?\s*(.*)$/i); if (m) return { head: m[1].trim(), n: m[2], rest: m[3].trim() }; const r = String(t).match(/^(.{6,}?),? ([IVXL]+):\s*(.+)$/); return r ? { head: r[1], n: r[2], rest: r[3] } : null; };
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  let CAP = 0; // the headroom for books standing on a pile
  let FIT = 1; // how much thicker or thinner to draw standing books, so a shelf looks full
  const look = b => { const l = look0(b); return FIT === 1 && !CAP || b.lay ? l : { ...l, w: Math.round(l.w * FIT), h: CAP ? Math.min(l.h, CAP) : l.h }; };
  function look0(b) {
    if (b._l && b._lt === b.t) return b._l;
    const v = volume(b.t), key = v ? v.head : (b.a || '') + '|' + (b.pub || ''), h = hash(key), ht = hash(b.t);
    const small = SMALL.test(b.pub || '');
    const pg = +b.pg || 0;
    const col = okHex(b.col) ? b.col : PAL[(v || (b.a && b.pub) ? h : ht) % PAL.length];
    const l = {
      col, lc: okHex(b.fc) ? b.fc : okHex(b.lc) && Math.abs(lum(b.lc) - lum(col)) > .4 ? b.lc : lum(col) > .52 ? '#3a1c08' : '#ffe6a0',
      w: b.w || (b.lay === 'flat' ? 26 : Math.round(Math.min(60, Math.max(28, pg ? 24 + pg / 24 : 30 + ht % 11)))),
      h: b.h || (b.lay === 'flat' ? 200 + ht % 26 : small ? 176 + h % 16 : 206 + h % 54 + ht % 6),
      deco: b.deco || ((b.h || 200) < 172 ? 'rules' : small ? 'plain' : ['bands', 'bands', 'label', 'rules'][h % 4]), v
    };
    if (b.lay === 'face' && !b.w) { l.w = 132; l.h = 184; }
    Object.defineProperty(b, '_l', { value: l, configurable: true, writable: true }); Object.defineProperty(b, '_lt', { value: b.t, configurable: true, writable: true });
    return l;
  }
  // in a run of one series, each spine shows its own title rather than the series name
  const SERIES = /^(?:Horrible Histories|Phineas L\. MacGuire|William Shakespeare|The Lord of the Rings|The Chronicles of Narnia|I Survived|The Nutshell Library|Pete the Cat|A to Z Mysteries(?: Super Edition[^:]*)?|Magic Tree House[^:]*|Goosebumps HorrorLand[^:]*|Ken Jennings' Junior Genius Guides|(?:Ense[nñ]anzas de los Presidentes de la Iglesia|Teachings of Presidents of the Church)|The International Library of Music[^:]*)\s*[:,]\s*(.+)$/i;
  function spineTitle(b) {
    let t = String(b.t || 'Untitled'), v = volume(t);
    t = t.replace(/^\[(?:stacked|lying|spiral|article|journals|binder)[^\]]*\]\s*/i, '');
    // use what follows the volume number only when it reads as a title, never a stray bracket or "-VI (6 volumes)"
    const open = q => { const i = q.lastIndexOf('('); return (i >= 0 && q.indexOf(')', i) < 0 ? q.slice(0, i) : q).replace(/[\s,:;–—-]+$/, ''); };
    if (v) t = /^[a-z0-9'"¡¿‘“À-ÿ]/i.test(v.rest) && !/^(and|y|in|of|to) /.test(v.rest) && /[a-z]{3}/i.test(v.rest) && (v.rest.match(/\)/g) || []).length === (v.rest.match(/\(/g) || []).length ? v.rest : open(v.head) || t;
    const ser = String(b.t || '').match(SERIES); if (ser && ser[1].length > 2) t = ser[1];
    if (/^The Harvard Classics[^:]*:\s*\S/.test(b.t)) t = b.t.replace(/^[^:]*:\s*/, '');
    if (/^Harry Potter and /.test(t)) t = t.replace(/^Harry Potter and /, '');
    if (t.length > 30) t = t.replace(/\s*[(\[].*?[)\]]\s*$/, '').replace(/^(.{8,}?)[:;–—].*$/, '$1');
    return t || String(b.t || 'Untitled').replace(/^[(\[]+/, '').slice(0, 40);
  }
  const volNum = b => { const v = look(b).v; return v ? (WORDS[v.n.toLowerCase()] || v.n) : ''; };
  const CH = .52; // average glyph width of the spine face, in ems
  const FACE = { sans: 'style="font-family:&quot;Alegreya Sans&quot;,Arial,sans-serif;font-weight:800"', ital: 'style="font-family:Georgia,&quot;Times New Roman&quot;,serif;font-style:italic;font-weight:700"', type: 'style="font-family:&quot;Courier New&quot;,Courier,monospace;font-weight:700;letter-spacing:-.08em"' }; let LET = ''; // the lettering of the book being drawn
  const lettered = (b, f) => { LET = FACE[b.ff] || ''; const s = f(); LET = ''; return s; };
  function fit(t, len, max, min = 10.5) {
    let fs = Math.min(max, len / (t.length * CH));
    if (fs >= min) return [fs, t];
    const n = Math.floor(len / (min * CH)); return [min, t.slice(0, Math.max(1, n - 1)).trim() + '…'];
  }
  function vtext(t, cx, cy, len, w, col) {
    const one = Math.min(20, w * .62, len / (t.length * CH));
    if (one < 13 && w >= 28 && t.includes(' ')) {
      const ws = t.split(' '); let best = 1, bd = 1e9;
      for (let i = 1; i < ws.length; i++) { const d = Math.max(ws.slice(0, i).join(' ').length, ws.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
      const L = [ws.slice(0, best).join(' '), ws.slice(best).join(' ')], cap = Math.min(15, w * .38);
      const f = Math.min(...L.map(s => fit(s, len, cap, 9.5)[0]));
      if (f > one) return L.map((s, i) => `<text class="sp" ${LET} transform="translate(${cx + (i ? -1 : 1) * f * .5} ${cy}) rotate(90)" font-size="${f.toFixed(1)}" fill="${col}">${esc(fit(s, len, f, Math.min(f, 9.5))[1])}</text>`).join('');
    }
    const [fs, s] = fit(t, len, Math.min(20, w * .62));
    return `<text class="sp" ${LET} transform="translate(${cx} ${cy}) rotate(90)" font-size="${fs.toFixed(1)}" fill="${col}">${esc(s)}</text>`;
  }
  const hatch = (x, y, w, h, s = 5) => { let d = ''; for (let i = 0; i < h; i += s) d += `M${x} ${y + i + 4}l${w} -4`; return P(d, 'none', `stroke="${K}" stroke-width="1" opacity=".6"`); };
  const unread = t => /^\(|not legible|illegible/i.test(t || '');

  const spine = (b, x, base) => lettered(b, () => spine0(b, x, base)), flat = (b, ...r) => lettered(b, () => flat0(b, ...r)), face = (b, x, base) => lettered(b, () => face0(b, x, base));
  const star = (x, y, r, f) => P('M' + Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .45 : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L') + 'z', f, ink(.9));
  function spine0(b, x, base) {
    const { col, lc, w, h, deco } = look(b), y = base - h, gold = lum(col) > .52 ? mix(lc, 1) : '#ffd97a', vn = volNum(b);
    let o = R(x + 1, y + 1, w - 2, h - 1, mix(col, 1.08)) + R(x + w * .74, y + 1, w * .26 - 1, h - 1, mix(col, .58)) + (lum(col) > .52 ? '' : hatch(x + w * .64, y + 8, w * .11, h - 14, 5));
    let top = 26, bot = 28;
    if (deco === 'label') {
      const lh = Math.min(h - 66, Math.max(90, h * .62));
      for (const v of [h - 40, h - 14]) o += R(x - .5, y + v, w + 1, 5, mix(col, 1.25), ink(1.4)) + R(x + 3, y + v + 1.8, w * .5, 1.3, gold);
      const paper = okHex(b.lp) ? b.lp : b.deco === 'label' && okHex(b.lc) ? mix(b.lc, 1.16) : '#f3d9ae';
      o += R(x + 4.5, y + 13, w - 9, lh, paper, ink(1.6)) + `<rect x="${x + 7}" y="${y + 15.5}" width="${w - 14}" height="${lh - 5}" fill="none" stroke="#8a4a22" stroke-width=".8"/>`;
      o += vtext(spineTitle(b), x + w / 2, y + 13 + lh / 2, lh - 14, w - 5, okHex(b.fc) ? b.fc : lum(paper) < .45 ? '#ffe6a0' : '#2a1208');
      if (vn) o += `<text class="spn" x="${x + w / 2 - 1}" y="${y + h - 21}" font-size="${String(vn).length > 3 ? 9 : 12}" fill="${gold}">${esc(vn)}</text>`;
    } else if (deco === 'band') {
      const by = y + h * .62, bh = h * .24, p = okHex(b.lp) ? b.lp : '#a3283a';
      o += R(x + 2, by, w - 4, bh, p) + R(x + 2, by - 3, w - 4, 2, gold) + R(x + 2, by + bh + 1, w - 4, 2, gold) + R(x + 2, y + 24, w - 4, 1.6, gold) + `<text class="spn" x="${x + w / 2}" y="${by + bh / 2}" font-size="15" fill="#fff">${esc(vn)}</text>` + C(x + w / 2, y + 14, 3.6, gold) + C(x + w / 2, y + h - 14, 3.6, gold) + vtext(spineTitle(b), x + w / 2, y + 28 + (h * .62 - 34) / 2, h * .62 - 42, w, lc);
    } else {
      if (deco === 'bands') for (const v of [9, 20, h - 24, h - 13]) o += R(x - .5, y + v, w + 1, 5, mix(col, 1.2), ink(1.4)) + R(x + 3, y + v + 1.8, w * .5, 1.3, gold);
      else if (deco === 'rules') { top = 19; bot = 21; for (const v of [11, 15, h - 17, h - 13]) o += R(x + 3, y + v, w - 6, 1.6, gold); }
      else if (deco === 'half') { const p = okHex(b.lp) ? b.lp : mix(col, lum(col) > .4 ? .5 : 1.4), e = Math.min(46, h * .2); for (const v of [1, h - e]) o += R(x + 2, y + v, w - 4, e - 1, p); o += R(x + 2, y + e, w - 4, 2, gold) + R(x + 2, y + h - e - 2, w - 4, 2, gold); top = e + 4; bot = e + 4; }
      else if (deco === 'ornate') { o += `<rect x="${x + 4.5}" y="${y + 7}" width="${w - 9}" height="${h - 13}" rx="2" fill="none" stroke="${gold}" stroke-width="1.8"/><rect x="${x + 7.5}" y="${y + 25}" width="${w - 15}" height="${h - 49}" fill="none" stroke="${gold}" stroke-width=".9"/>`; for (const v of [16, h - 15]) o += P(`M${x + w / 2} ${y + v - 6}l5 6-5 6-5-6z`, gold); top = 28; bot = 28; }
      else if (deco === 'stars') { for (const v of [15, h - 15]) o += star(x + w / 2, y + v, Math.min(9, w * .3), gold); if (w > 38) for (const v of [29, h - 29]) o += star(x + w * .3, y + v, 4, gold) + star(x + w * .7, y + v, 4, gold); top = w > 38 ? 38 : 28; bot = top; }
      else if (deco === 'flowers') { for (const v of [16, h - 14]) o += flower(x + w / 2, y + v); top = 30; bot = 28; }
      else if (deco === 'stripe') { const p = okHex(b.lp) ? b.lp : lum(col) > .5 ? '#a3283a' : '#f3d9ae', id = 'z' + hash(b.id + b.t + p + w + h); o += `<clipPath id="${id}"><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="26"/><rect x="${x + 2}" y="${y + h - 30}" width="${w - 4}" height="28"/></clipPath><g clip-path="url(#${id})">` + P(Array.from({ length: Math.ceil((w + 30) / 12) }, (_, i) => [0, h - 32].map(v => `M${x + i * 12 - 30} ${y + v + 32}l32 -32h6l-32 32z`).join('')).join(''), p) + `</g>` + R(x + 2, y + 28, w - 4, 1.8, gold) + R(x + 2, y + h - 32, w - 4, 1.8, gold); top = 33; bot = 35; }
      else { o += R(x + 2, y + 2, w - 4, 11, mix(col, lum(col) > .5 ? .72 : 1.35)); top = 18; bot = 16; }
      if (vn) { const vy = Math.max(32, bot + 6); bot = vy + 14; o += `<text class="spn" x="${x + w / 2 - 1}" y="${y + h - vy}" font-size="${String(vn).length > 3 ? 9 : 13}" fill="${lc}">${esc(vn)}</text>`; }
      o += vtext(spineTitle(b), x + w / 2 - 1, y + top + (h - top - bot) / 2, h - top - bot - 8, w, lc);
    }
    if (unread(b.t)) o += `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="5 5" opacity=".7"/>`;
    o += `<rect class="edge" x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 1}" rx="2.5" fill="none" ${ink(2.6)}/>`;
    if (b.dc || +b.tm) o += P(`M${x + w * .3} ${y}v-9h7v9z`, '#c8322b', ink(1.3)); // read: a ribbon shows
    return o;
  }
  function flat0(b, x, y, len, th) {
    const { col, lc } = look(b), [fs, s] = fit(spineTitle(b), len - 34, 14.5, 11);
    return R(x + 1, y + 1, len - 2, th - 2, mix(col, 1.08)) + R(x + 1, y + th * .72, len - 2, th * .28 - 1, mix(col, .62)) + R(x + 7, y + 3, 3, th - 6, '#d8a84a') + R(x + len - 10, y + 3, 3, th - 6, '#d8a84a')
      + `<text class="fl" ${LET} x="${x + len / 2}" y="${y + th / 2}" font-size="${Math.min(fs, th * .64).toFixed(1)}" fill="${lc}">${esc(s)}</text><rect class="edge" x="${x + 1}" y="${y + 1}" width="${len - 2}" height="${th - 2}" rx="2" fill="none" ${ink(2.2)}/>`
      + (b.dc || +b.tm ? P(`M${x + len} ${y + th * .3}h9v6h-9z`, '#c8322b', ink(1.2)) : '');
  }
  // --- boxes. "bx" = the box a book is in (books side by side with the same one share it), "bc" its color, "bh" and "bw" extra height and width, "bs" 'closed' = the title shows on the box
  const some = (v, hi) => Math.max(0, Math.min(hi, +v || 0)), EX = b => b.bx && !b.k ? { w: 20 + some(b.bw, 160), h: 16 + some(b.bh, 160) } : { w: 0, h: 0 }, TALL = 306;
  const boxCol = b => { const c = look0(b).col; return okHex(b.bc) ? b.bc : mix(c, lum(c) > .5 ? .62 : lum(c) < .2 ? 1.3 : .68); };
  function boxRun(items, i) { // [first, end) of the books sharing the box of items[i]
    const ok = q => q && !q.k && !q.lay && !q.on && q.bx, b = items[i]; if (!ok(b)) return null; let a = i, z = i + 1; while (ok(items[a - 1]) && items[a - 1].bx === b.bx) a--; while (ok(items[z]) && items[z].bx === b.bx) z++; return [a, z];
  }
  const carton = (x, y, w, h, col) => R(x + 1, y + 1, w - 2, h - 1, mix(col, 1.1)) + R(x + w - 9, y + 1, 8, h - 1, mix(col, .74)) + R(x + 1, y + 1, w - 2, 2.5, mix(col, 1.35)) + R(x + 8, y + 8, w - 16, h - 15, mix(col, .3), ink(1.8)) + `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 1}" rx="2" fill="none" ${ink(2.6)}/>`;
  const lid = (b, t, x, base, w, h) => spine({ id: b.id, t, ff: b.ff, fc: b.bs === 'closed' ? b.fc : null, col: boxCol(b), w, h, deco: 'ornate' }, x, base);
  const solo = (b, x, base) => { if (!b.bx) return spine(b, x, base); const l = look(b), e = EX(b), w = l.w + e.w, h = Math.min(TALL, l.h + e.h), was = [FIT, CAP]; if (b.bs === 'closed') { FIT = 1; CAP = 0; const o = lid(b, b.t, x, base, w, h); [FIT, CAP] = was; return o; } return carton(x, base - h, w, h, boxCol(b)) + spine(b, x + e.w / 2, base - 7); };
  const flatB = (b, x, y, len, th) => { if (!b.bx) return flat(b, x, y, len, th); if (b.bs === 'closed') return flat({ id: b.id, t: b.t, ff: b.ff, fc: b.fc, lay: 'flat', col: boxCol(b) }, x, y, len, th); const e = EX(b), px = Math.min(e.h / 2 + 3, len * .3), py = Math.min(e.w / 2, th * .28); return carton(x, y, len, th, boxCol(b)) + flat(b, x + px, y + py, len - px * 2, th - py * 2); };
  const faceB = (b, x, base) => { if (!b.bx) return face(b, x, base); const l = look(b), e = EX(b), w = l.w + e.w, h = Math.min(TALL, l.h + e.h); if (b.bs === 'closed') return face({ id: b.id, t: b.t, a: b.a, ff: b.ff, fc: b.fc, lay: 'face', col: boxCol(b), w, h }, x, base); return carton(x, base - h, w, h, boxCol(b)) + face(b, x + e.w / 2 + 1, base - Math.max(8, (h - l.h) / 2)); };
  const flower = (a, b) => [0, 72, 144, 216, 288].map(d => `<ellipse cx="${a}" cy="${b - 5}" rx="3.6" ry="5" fill="#f0604c" transform="rotate(${d} ${a} ${b})" ${ink(1)}/>`).join('') + C(a, b, 2.4, '#ffd97a');
  function face0(b, x, base) {
    const { col, lc, w, h } = look(b), y = base - h; let o = R(x + 3, y + 3, w - 3, h - 3, K) + R(x, y, w - 4, h, mix(col, 1.06));
    if (b.deco === 'flowers') o += [[13, 17], [68, 19], [41, 11], [14, 174], [66, 180]].map(([p, q]) => flower(x + p, y + q)).join('');
    else if (b.deco === 'stars') o += [[14, 18], [w - 18, 18], [w / 2 - 2, 14], [14, h - 18], [w - 18, h - 18]].map(([p, q]) => star(x + p, y + q, 7, lc)).join('');
    else if (b.deco !== 'plain') o += `<rect x="${x + 7}" y="${y + 7}" width="${w - 18}" height="${h - 14}" fill="none" stroke="${lc}" stroke-width="1.4"/>`;
    const words = spineTitle(b).split(' '), lines = []; const maxc = Math.floor((w - 20) / 8.6);
    for (const q of words) { const L = lines[lines.length - 1]; if (L && (L + ' ' + q).length <= maxc) lines[lines.length - 1] += ' ' + q; else lines.push(q); }
    lines.slice(0, 6).forEach((s, i) => { o += `<text class="spn" ${LET} x="${x + (w - 4) / 2}" y="${y + h * .32 + i * 20}" font-size="${Math.min(17, (w - 18) / (s.length * CH)).toFixed(1)}" fill="${lc}">${esc(s)}</text>`; });
    if (b.a) { const [fs, s] = fit(String(b.a).split(/[;(]/)[0].trim(), w - 26, 11.5, 8.5); o += R(x + 8, y + h * .72, w - 20, 20, '#f7f1e4', ink(1)) + `<text class="spn" x="${x + (w - 4) / 2}" y="${y + h * .72 + 10}" font-size="${fs.toFixed(1)}" fill="#3a1c08">${esc(s)}</text>`; }
    return o + `<rect class="edge" x="${x}" y="${y}" width="${w - 4}" height="${h}" rx="2" fill="none" ${ink(2.8)}/>`;
  }

  // --- trinkets: each draws with its feet at (x, base) and says how wide it is
  // the two real dogs, asleep: Wednesday (Cane Corso mix, purple collar) and Maple (Australian shepherd mix)
  const DOGS = {
    wednesday: w => {
      const c = '#47454f', d = '#2f2d36', hi = '#77747f';
      return P('M86 -8c12 3 20 -2 18 -12 -1 -5 -5 -6 -6 -3 1 6 -4 8 -11 6', c, w(2.2))
        + P('M10 -2C2 -24 20 -44 46 -45c26 -1 44 14 44 36 0 6 -4 8 -9 8H16c-3 0 -5 0 -6 -1z', c, w(2.6))
        + P('M56 -1c-6 -14 2 -28 16 -28 11 0 18 9 18 19 0 6 -3 9 -8 9z', '#504e59', w(2)) + P('M34 -43q22 -4 38 6', 'none', `stroke="${hi}" stroke-width="2.6" stroke-linecap="round"`)
        + P('M40 -36l-3 9M48 -38l-3 11M46 -20l-2 8M54 -37l-1 7M76 -22l3 7M69 -22l2 6', 'none', `stroke="${d}" stroke-width="2" stroke-linecap="round"`)
        + P('M-4 -1q0 -7 9 -7h34q7 0 7 7z', c, w(2.2)) + P('M4 -1v-3M10 -1v-3', 'none', w(1.4))
        + P('M22 -36q20 7 21 29l-9 3q0 -18 -14 -24z', '#8456b3', w(2)) + C(40, -9, 2.6, '#d8d4dc', w(1.2))
        + P('M-12 -9c-3 -8 1 -13 5 -17 4 -8 13 -11 21 -9 9 2 14 10 13 18 -1 9 -9 13 -20 13 -10 0 -17 0 -19 -5z', c, w(2.6))
        + P('M-13 -8c-1 -7 4 -11 11 -11 6 0 10 4 10 9 0 6 -5 8 -11 8 -5 0 -9 -2 -10 -6z', '#5d5b66', w(1.8)) + P('M-12 -12q3 -4 8 -3 2 1 0 4 -4 3 -8 -1z', K)
        + P('M2 -22q4 3 8 0', 'none', w(2)) + P('M3 -29q4 -3 8 -1M6 -33q3 -2 6 -1', 'none', `stroke="${d}" stroke-width="1.8" stroke-linecap="round"`)
        + P('M13 -34c8 -4 17 2 18 12 1 9 -2 17 -8 17 -6 0 -7 -8 -7 -15 0 -6 -5 -8 -3 -14z', d, w(2.2)) + P('M20 -30q6 5 5 14', 'none', `stroke="${hi}" stroke-width="1.6" stroke-linecap="round"`);
    },
    maple: w => {
      const c = '#b4532a', d = '#7a3018', wh = '#fbf3e6';
      return P('M80 -10c10 -8 20 -6 24 2 2 5 -2 9 -8 8 -8 2 -16 1 -20 -2z', '#c4683a', w(2.2)) + P('M86 -7q8 -4 14 1M88 -3q6 -2 10 0', 'none', `stroke="${d}" stroke-width="1.6" stroke-linecap="round"`)
        + P('M10 -2C4 -20 18 -38 42 -39c22 0 42 14 44 34l3 3 -4 1 1 4 -7 -1H16c-3 0 -5 0 -6 -1z', c, w(2.6))
        + P('M38 -38c18 -5 38 6 43 21 -8 -5 -14 -4 -19 -9 -9 0 -20 -3 -24 -12z', d, 'opacity=".75"')
        + P('M58 -4q-5 -10 3 -18M66 -3q-3 -7 2 -13M36 -28l-3 8M44 -26l-2 9M50 -22l-1 8', 'none', `stroke="${d}" stroke-width="1.7" stroke-linecap="round"`)
        + P('M24 -32c12 3 21 13 21 26l-5 -2 -2 4 -5 -2 -3 4 -6 -3c-3 -9 -3 -19 0 -27z', wh, w(1.9)) + P('M36 -20l2 7M31 -14l1 6', 'none', 'stroke="#d9cbb8" stroke-width="1.6" stroke-linecap="round"')
        + P('M-4 -1q0 -7 9 -7h28q7 0 7 7z', c, w(2.2)) + P('M-4 -1q0 -7 8 -7h4q-3 3 -2 7z', wh, w(1.8)) + P('M62 -1q1 -7 10 -7h6q6 0 6 7z', c, w(2)) + P('M62 -1q1 -7 9 -7 -3 3 -2 7z', wh, w(1.6))
        + P('M-9 -9c-2 -5 1 -9 5 -12 3 -8 11 -12 19 -10 9 2 13 9 12 16 -1 8 -9 12 -18 12 -9 0 -16 -1 -18 -6z', c, w(2.6))
        + P('M-9 -9c1 4 6 6 13 6 4 0 7 -1 9 -2 -4 -1 -6 -4 -11 -4 -4 0 -8 2 -11 0z', wh) + P('M-10 -11q2 -4 7 -3 2 1 0 4 -4 2 -7 -1z', K) + P('M3 -17q4 3 8 0', 'none', w(2))
        + P('M13 -31c8 -3 16 3 17 12l3 5 -4 0 1 6 -5 -2 -2 5c-6 -1 -7 -7 -7 -13 0 -5 -5 -7 -3 -13z', '#8f3d1d', w(2.2)) + P('M19 -26q6 5 5 14M24 -24q4 5 4 10', 'none', `stroke="${d}" stroke-width="1.5" stroke-linecap="round"`);
    }
  };
  const dogBody = (x, y, s = 1, who = 'wednesday') => `<g transform="translate(${x} ${y}) scale(${s})">${(DOGS[who] || DOGS.wednesday)(v => ink(v / s))}</g>`;
  // Magazines: "ct" = how many, "vt" = standing. More of them makes a taller stack or a longer row; each stays as thin as it was
  const GLOSS = ['#d23b2c', '#f4f0e6', '#e7b52c', '#2f77b0', '#26262c', '#3f8f6a', '#e8862e', '#c9508a', '#6fb1c8', '#7a4b9a', '#c4c8cf', '#8fae4a'], MAGS = { lie: 44, stand: 60 };
  function mags(b) {
    const up = !!b.vt, n = Math.max(1, Math.min(up ? MAGS.stand : MAGS.lie, Math.round(+b.ct || 8))), th = up ? 7 : 6.4, w = up ? n * th : 196, look = i => { const k = hash((b.id || 'm') + '.' + i), c = GLOSS[k % GLOSS.length], prev = i && GLOSS[hash((b.id || 'm') + '.' + (i - 1)) % GLOSS.length]; return { k: k >>> 5, c: c === prev ? mix(c, lum(c) > .5 ? .82 : 1.35) : c }; };
    return { n, w, h: up ? 240 : n * th, d: (x, base) => { let o = ''; for (let i = 0; i < n; i++) {
      const { k, c } = look(i), t = lum(c) > .5 ? ['#a8322a', '#2b3a66', '#2a2a2e'][k % 3] : ['#fff6dc', '#ffd97a', '#ffffff'][k % 3];
      if (up) { const h = 226 + k % 5 * 3.4, X = x + i * th; o += R(X.toFixed(1), base - h, th, h, c, ink(1.3)) + R((X + 2.1).toFixed(1), base - h + 14, 2.8, 34 + k % 4 * 9, t) + R((X + 2.1).toFixed(1), base - 26, 2.8, 14, t); }
      else { const j = k % 7 * 1.6, X = x + j, y = base - (i + 1) * th, L = 184 + k % 3; o += R(X, y.toFixed(1), L, th, c, ink(1.2)) + R(X + 12, (y + 2).toFixed(1), 34 + k % 5 * 10, 2.4, t) + R(X + L - 32, (y + 2).toFixed(1), 18, 2.4, t); }
    } return o; } };
  }
  // --- keepsakes copied from the family's shelves. Drawn from the bottom left corner, up from y = 0
  const at = (x, b, s) => `<g transform="translate(${+x.toFixed(1)} ${+b.toFixed(1)})">${s}</g>`, E = (x, y, rx, ry, f, e = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${e}/>`, turn = (a, x, y, s) => `<g transform="translate(${x} ${y}) rotate(${a})">${s}</g>`;
  // Pictures for the frames: each fills a 100 x 100 square standing on the bottom edge, with a background that runs past it. Only the family's own cartoon selves
  const phiz = (x, y, r, skin, o = '') => E(x, y, r * .8, r, skin, ink(1.4)) + C(x - r * .3, y - r * .08, r * .075, K) + C(x + r * .3, y - r * .08, r * .075, K) + P(`M${x - r * .32} ${y + r * .38}q${r * .32} ${r * .34} ${r * .64} 0`, '#fff', ink(1.1)) + o, specs = (x, y, r) => P(`M${x - r * .56} ${y - r * .24}h${r * .48}v${r * .32}h-${r * .48}zM${x + r * .08} ${y - r * .24}h${r * .48}v${r * .32}h-${r * .48}zM${x - r * .08} ${y - r * .14}h${r * .16}`, 'none', ink(1.2));
  const beard = (x, y, r) => P(`M${x - r * .79} ${y}q${r * .02} ${r * 1.12} ${r * .79} ${r * 1.12}t${r * .79} -${r * 1.12}q-${r * .2} ${r * .3} -${r * .4} ${r * .22}h-${r * .78}q-${r * .2} ${r * .08} -${r * .4} -${r * .22}z`, '#b0663a', ink(1.3)) + P(`M${x - r * .3} ${y + r * .42}q${r * .3} ${r * .3} ${r * .6} 0z`, '#fff', ink(1)), wall = c => R(-120, -140, 340, 260, c), SKIN = '#efc3a2';
  const PICS = [
    ['Two in the park', () => wall('#54703f') + [[-30, -10], [0, -30], [30, 0], [96, -20], [130, 10], [-60, 20]].map(([x, y]) => C(x, y, 30, '#3f5a33')).join('') + R(74, -140, 17, 220, '#a5593a', ink(1.2)) + R(-120, 66, 340, 60, '#7fa04e') + P('M-6 104q2 -26 40 -28 34 2 36 28z', '#6a6f78', ink(1.6)) + E(70, 66, 21, 27, '#3a2418', ink(1.4)) + P('M46 104q4 -18 24 -18t26 18z', '#3f86a8', ink(1.6)) + phiz(70, 64, 17, SKIN) + P('M55 60q2 -17 16 -17t14 17q-6 -9 -14 -10 -8 2 -16 10z', '#3a2418') + specs(70, 65, 17) + phiz(33, 48, 23, SKIN) + beard(33, 50, 22) + P('M14.5 44q-1 -14 6 -19M51.5 44q1 -14 -6 -19', 'none', 'stroke="#b0663a" stroke-width="2.4"')],
    ['Couple', () => wall('#9fbe52') + [[-30, 10], [10, -20], [48, 4], [92, -14], [120, 30], [-10, 50], [104, 66], [-40, -40], [60, -60], [120, -60]].map(([x, y], i) => C(x, y, 24, ['#b9d066', '#86a944', '#cfdf82'][i % 3])).join('') + P('M40 106l4 -52q4 -10 20 -10t20 10l6 52z', '#d3e3ee', ink(1.6)) + P('M62 45h6l3 34 -6 9 -6 -9z', '#7d1f2c', ink(1.2)) + phiz(65, 25, 17, SKIN) + beard(65, 27, 16) + specs(65, 25, 17) + P('M14 66q-2 -34 18 -34t18 34v14h-36z', '#4a2c1c', ink(1.5)) + P('M10 106l3 -34q6 -8 19 -8t18 8l3 34z', '#42658c', ink(1.6)) + phiz(32, 50, 14, SKIN) + P('M20 48q0 -15 12 -15t12 15q-6 -8 -9 -9 -6 6 -15 9z', '#4a2c1c') + P('M46 84q8 -10 14 -8l2 5 -12 11z', SKIN, ink(1.2))],
    ['Little one', () => wall('#2f5aa0') + C(50, 40, 60, '#4a78bd', 'opacity=".6"') + P('M8 106q2 -26 42 -28 40 2 42 28z', '#a8352e', ink(1.8)) + P('M12 94h76', 'none', 'stroke="#f4f0e6" stroke-width="3"') + P('M42 78l8 9 8 -9z', '#8a2620', ink(1.4)) + E(50, 48, 25, 28, '#e3c46c', ink(1.6)) + phiz(50, 52, 23, '#f3cdb0') + P('M29 52q-4 -30 21 -31 25 1 21 31 -4 -14 -9 -17 -12 6 -25 1 -5 6 -8 16z', '#eed384', ink(1.4)) + C(40, 60, 3, '#e79a86', 'opacity=".7"') + C(60, 60, 3, '#e79a86', 'opacity=".7"')],
    ['Baby', () => wall('#2c3029') + E(50, 60, 60, 60, '#3b4137') + P('M33 48q-14 10 -10 26l8 2 6 -14zM67 48q14 10 10 26l-8 2 -6 -14z', '#a9c0dd', ink(1.5)) + C(27, 77, 4.5, SKIN, ink(1.2)) + C(73, 77, 4.5, SKIN, ink(1.2)) + P('M34 46h32q8 26 4 38 -20 10 -40 0 -4 -12 4 -38z', '#f7f3ea', ink(1.6)) + E(36, 90, 12, 7, '#f7f3ea', ink(1.5)) + E(64, 90, 12, 7, '#f7f3ea', ink(1.5)) + P('M36 47q14 9 28 0l-2 7q-12 7 -24 0z', '#a9c0dd', ink(1.2)) + phiz(50, 29, 18, '#f3cdb0') + P('M40 14q10 -6 20 0', 'none', 'stroke="#d9b06a" stroke-width="2.5" stroke-linecap="round"')],
    ['Family', () => wall('#b9dbe8') + R(-120, 78, 340, 50, '#8fb05a') + P('M28 98l3 -42q9 -8 18 0l3 42z', '#4f7f9a', ink(1.5)) + phiz(40, 38, 13, SKIN) + beard(40, 39, 12) + P('M50 98l4 -36q8 -8 16 0l4 36z', '#a8433a', ink(1.5)) + E(62, 46, 12, 14, '#4a2c1c', ink(1.2)) + phiz(62, 47, 11, SKIN) + P('M8 100l3 -26q8 -6 14 0l3 26z', '#e0a93c', ink(1.5)) + phiz(18, 63, 10, '#f3cdb0') + P('M9 60q1 -10 9 -10t9 10q-9 -5 -18 0z', '#eed384', ink(1)) + P('M74 100l3 -22q7 -6 12 0l3 22z', '#5f8f56', ink(1.5)) + phiz(83, 68, 9, '#f3cdb0') + P('M75 65q1 -9 8 -9t8 9q-8 -4 -16 0z', '#b98a4a', ink(1))],
    ['Wednesday and Maple', () => wall('#c79a63') + R(-120, 70, 340, 60, '#8a4a3a') + `<g transform="translate(14 62) scale(.66)">${dogBody(0, 0, 1, 'maple')}</g><g transform="translate(20 96) scale(.74)">${dogBody(0, 0, 1)}</g>`],
    ['Palouse hills', () => wall('#a9d3e6') + C(84, 14, 8, '#fff3c4') + P('M-120 56q60 -34 120 -8t110 -10 120 4v90h-350z', '#c9b24a', ink(1.2)) + P('M-120 74q70 -30 130 -6t120 -10 100 4v80h-350z', '#8fae4a', ink(1.2)) + P('M-120 92q60 -18 110 -6t130 -8 110 0v50h-350z', '#6d9440', ink(1.2)) + P('M-90 84q60 -14 110 -3M30 70q40 6 90 -4M-60 66q30 -10 60 -6', 'none', 'stroke="#fff3b0" stroke-width="1.3" opacity=".6"') + P('M54 66v-12l8 -7 8 7v12z', '#a8352e', ink(1.3)) + P('M52 55l10 -9 10 9', 'none', ink(1.8))],
    ['Sunset', () => SUNSET()]
  ];
  const trees = (from, to, seed) => { let d = `M${from} 47V40`; for (let x = from, i = 0; x < to; i++) { const w = 9 + hash(seed + i) % 9, h = 5 + hash(seed + 'h' + i) % 17; d += `q${w / 2} -${h * 1.7} ${w} 0`; x += w; } return P(d + 'l5 7z', '#2a1a14'); };
  const SUNSET = () => wall('#ef8a26') + R(-120, -140, 340, 118, '#cf4a1c') + P('M-120 -26q80 -8 150 2t190 -6v16q-90 10 -180 2t-160 4z', '#e0641f') + P('M-120 -4q70 -10 160 0t180 -6v9q-80 9 -170 2t-170 5z', '#c9421b', 'opacity=".8"') + P('M-120 18q90 -10 170 0t170 -4v12q-120 8 -340 3z', '#fbbd3c') + R(-120, 42, 340, 80, '#f9b233') + C(50, 37, 8, '#fff6c4') + trees(-124, 26, 'l') + trees(70, 220, 'q') + P('M-120 46h150l10 3 -30 3h-130zM220 46h-154l-12 4 40 3h126z', '#2a1a14') + P('M42 50h16l6 30h-26z', '#ffe88f', 'opacity=".75"') + P('M-120 62q60 -3 120 1M30 60q60 4 190 -1M-90 72q80 4 140 0M60 74q60 -3 160 2M-120 84q90 4 200 -1', 'none', 'stroke="#d9601f" stroke-width="1.8" opacity=".55" stroke-linecap="round"') + P(Array.from({ length: 46 }, (_, i) => `M${(-120 + i * 7.4).toFixed(1)} 104q${hash('r' + i) % 5 - 2} -${12 + hash('reed' + i) % 14} ${hash('e' + i) % 11 - 5} -${22 + hash('reed' + i) % 26}`).join(''), 'none', 'stroke="#3a1c10" stroke-width="1.3" stroke-linecap="round"');
  function picture(n, x, y, w, h) { const s = Math.min(w * 1.24, h) / 100, id = 'pc' + [x, y, w, h].map(v => Math.round(v * 10)).join('_'); return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(${(x + w / 2 - 50 * s).toFixed(2)} ${(y + h - 100 * s).toFixed(2)}) scale(${s.toFixed(3)})">${PICS[n][1]()}</g></g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" ${ink(1.8)}/>`; }
  const FRAMES = {
    laceframe: ['Black lace frame', 142, 214, 3, (w, h) => { let o = ''; const n = 13, m = 8; for (let i = 0; i < n; i++) for (const y of [5, h - 5]) o += C(6 + i * (w - 12) / (n - 1), y, 5.4, '#2b2b31', ink(1.4)); for (let i = 1; i < 18; i++) for (const x of [5, w - 5]) o += C(x, 5 + i * (h - 10) / 18, 5.4, '#2b2b31', ink(1.4)); o += R(5, 5, w - 10, h - 10, '#2b2b31', ink(2.2)); for (let i = 0; i < 9; i++) o += P(`M${14 + i * (w - 28) / 9} 11q5 7 10 0M${14 + i * (w - 28) / 9} ${h - 11}q5 -7 10 0`, 'none', 'stroke="#7d7d88" stroke-width="1.6"'); for (let i = 0; i < 14; i++) o += P(`M11 ${14 + i * (h - 28) / 14}q7 5 0 10M${w - 11} ${14 + i * (h - 28) / 14}q-7 5 0 10`, 'none', 'stroke="#7d7d88" stroke-width="1.6"'); return [o, 19]; }],
    wideframe: ['Red and orange frame', 236, 164, 0, (w, h) => [R(1, 1, w - 2, h - 1, '#5a1f24', `rx="2" ${ink(3)}`) + R(15, 15, w - 30, h - 30, '#e08a35', ink(2)) + P(`M15 15l19 19M${w - 15} 15l-19 19M15 ${h - 15}l19 -19M${w - 15} ${h - 15}l-19 -19`, 'none', ink(1.2)) + R(33, 33, w - 66, h - 66, '#fbf6ea'), 37]],
    oakframe: ['Oak frame with a white mat', 142, 176, 2, (w, h) => [R(1, 1, w - 2, h - 1, '#7a4a28', `rx="2" ${ink(3)}`) + R(6, 6, w - 12, h - 12, 'none', 'stroke="#b27a45" stroke-width="2.5"') + P(`M1 1l14 14M${w - 1} 1l-14 14M1 ${h}l14 -14M${w - 1} ${h}l-14 -14`, 'none', ink(1.2)) + R(14, 14, w - 28, h - 28, '#f6f0e0', ink(1.8)), 34]],
    walnutframe: ['Large walnut frame', 204, 256, 1, (w, h) => [R(1, 1, w - 2, h - 1, '#4a2418', `rx="2" ${ink(3)}`) + R(8, 8, w - 16, h - 16, 'none', 'stroke="#7d4630" stroke-width="3"') + P(`M1 1l16 16M${w - 1} 1l-16 16M1 ${h}l16 -16M${w - 1} ${h}l-16 -16`, 'none', ink(1.2)), 17]]
  };
  const framed = b => { const [n, w, h, own, back] = FRAMES[b.k], p = Math.max(0, Math.min(PICS.length - 1, b.ct ? Math.round(+b.ct) - 1 : own)); return { n, w, h, pic: p, d: (x, base) => { const [o, m] = back(w, h); return at(x, base - h, o + picture(p, m, m, w - m * 2, h - m * 2) + P(`M${m + 6} ${h - m - 14}L${m + Math.min(w, h) * .3} ${m + 6}`, 'none', 'stroke="#fff" stroke-width="5" opacity=".16"')); } }; };

  // fossil shells and rocks: "ct" = how many
  const shell = (k, x, y, s) => { const c = ['#9a917c', '#b3a27a', '#7f7a70', '#a89a86', '#8a8478', '#c0a878'][k % 6], w = 46 * s, h = 23 * s; return turn((k >> 3) % 31 - 15, x, y, P(`M${-w / 2} ${h * .1}q${w * .12} -${h * .62} ${w * .55} -${h * .6}t${w * .45} ${h * .55}q-${w * .1} ${h * .5} -${w * .52} ${h * .48}t-${w * .48} -${h * .43}z`, c, ink(1.6)) + P(`M${-w * .38} ${h * .08}q${w * .2} -${h * .38} ${w * .46} -${h * .34}M${-w * .28} ${h * .18}q${w * .2} -${h * .3} ${w * .5} -${h * .24}M${-w * .14} ${h * .3}q${w * .16} -${h * .22} ${w * .4} -${h * .18}`, 'none', `stroke="${mix(c, .62)}" stroke-width="1.3"`)); };
  const geode = (x, y) => P(`M${x - 24} ${y + 11}q-5 -20 9 -26 17 -10 30 2 13 9 8 24z`, '#cba59a', ink(1.8)) + P(`M${x - 13} ${y - 5}l9 -5 11 3 4 9 -9 6 -13 -3z`, '#c4cfe0', ink(1.2)) + [[-16, 5], [14, -7], [17, 5], [-8, -11], [3, 7]].map(([a, b]) => C(x + a, y + b, 1.5, '#8f6a62')).join(''), crystal = (x, y) => P(`M${x - 12} ${y + 10}l-2 -13 7 -9 5 5 6 -8 9 8 -1 16z`, '#8ea6cf', ink(1.7)) + P(`M${x - 7} ${y - 12}l1 20M${x + 4} ${y - 15}l-1 24M${x - 14} ${y - 3}l9 3M${x + 13} ${y - 7}l-8 5`, 'none', 'stroke="#dfe8f7" stroke-width="1.4"');
  function heapOf(b) { // the bottom row is longest; no more than five rows, so a big heap spreads out like the real one
    const n = countOf(b); let m = 1; const cap = m => { let t = 0; for (let r = 0; r < 5 && r < m; r++) t += m - r; return t; }; while (cap(m) < n) m++; const rows = []; let left = n; for (let r = 0; r < 5 && left > 0; r++) { const c = Math.min(m - r, left); rows.push(c); left -= c; } const w = Math.max(50, m * 31 + 16), h = 24 + (rows.length - 1) * 14;
    return { n: 'Fossil shells', w, h, d: (x, base) => { let o = '', i = n; for (let r = rows.length - 1; r >= 0; r--) { const c = rows[r], from = x + 8 + r * 15.5 + 15.5; for (let j = c - 1; j >= 0; j--) { i--; const k = hash((b.id || 'f') + '.' + i) >>> 2, X = from + j * 31 + k % 7 - 3, Y = base - 12 - r * 14; o += n > 5 && i % 13 === 4 ? geode(X, Y) : n > 8 && i % 17 === 11 ? crystal(X, Y) : shell(k, X, Y, .95 + k % 4 * .07); } } return o; } };
  }
  const ROCK = [[36, 'M1 0q-3 -16 12 -21 17 -5 22 9 3 9 -2 12z', '#8a5a4e'], [18, 'M1 0q-1 -11 7 -14 10 1 9 14z', '#c3cdc4'], [32, 'M1 0l3 -19 12 -8 11 5 4 13 -2 9z', '#d8c9b2'], [66, 'M1 0l4 -10 22 -4 24 2 13 5 1 7z', '#b4b09c'], [40, 'M3 0l8 -24 10 -16 13 18 4 22z', '#c9ab6a'], [34, 'M1 0q-2 -22 13 -30 15 0 18 17l1 13z', '#d6c4a4'], [40, 'M1 0l3 -13 8 -8 11 3 9 -5 7 12 -4 11z', '#7a6248'], [54, 'M1 0l7 -12 17 -8 20 4 8 10 -4 6z', '#a39c8c']];
  function rocksOf(b) { const n = countOf(b), l = Array.from({ length: n }, (_, i) => ROCK[i % 8]), w = l.reduce((s, r) => s + r[0] + 3, 0); return { n: 'Row of rocks', w, h: 42, d: (x, base) => { let X = x, o = ''; l.forEach(([rw, d, c], i) => { const f = i > 7 && i % 3 === 1, y = base; o += `<g transform="translate(${f ? X + rw : X} ${y})${f ? ' scale(-1 1)' : ''}">${P(d, i > 7 ? mix(c, i % 2 ? .9 : 1.08) : c, ink(1.8))}${P(`M${rw * .25} -5l${rw * .2} -5M${rw * .55} -4l${rw * .16} -6M${rw * .4} -${i % 8 === 3 ? 9 : 14}l${rw * .14} 2`, 'none', `stroke="${mix(c, .62)}" stroke-width="1.4"`)}</g>`; X += rw + 3; }); return o; } }; }

  const leaf = (x, y, len, a, c, f = .34) => turn(a, x, y, P(`M0 0q${len * f} -${len * .45} 0 -${len}q-${len * f} ${len * .55} 0 ${len}z`, c, ink(1.5)) + P(`M0 -3V-${len * .8}`, 'none', `stroke="${mix(c, .7)}" stroke-width="1.2"`)), petals = (x, y, n, len, w, c, off = 0) => Array.from({ length: n }, (_, i) => turn(off + i * 360 / n, x, y, P(`M0 0q${w} -${len * .5} 0 -${len}q-${w} ${len * .5} 0 ${len}z`, c, ink(1.2)))).join(''), thistle = (x, y, r) => Array.from({ length: 18 }, (_, i) => `M${x} ${y}l${(Math.cos(i * .349) * r).toFixed(1)} ${(Math.sin(i * .349) * r).toFixed(1)}`).reduce((s, d) => s + d, '').replace(/^.*$/, d => P(d, 'none', 'stroke="#3f6fb0" stroke-width="2.4" stroke-linecap="round"')) + C(x, y, r * .5, '#6f9ad0', ink(1.2));
  const sprig = (x, y, a, c, n = 7) => turn(a, x, y, P(`M0 0V-${n * 7 + 6}`, 'none', 'stroke="#5f7f56" stroke-width="2"') + Array.from({ length: n }, (_, i) => C(i % 2 ? 3 : -3, -10 - i * 7, 3.4, c, ink(1))).join(''));
  const KEEP = {
    bouquet: { n: 'Flower bouquet', w: 238, h: 226, d: (x, b) => at(x, b - 24, leaf(150, -118, 96, 14, '#7fa078', .16) + leaf(158, -110, 82, 48, '#5f8060', .14) + leaf(160, -100, 78, 72, '#6d8f68', .14) + leaf(60, -70, 66, -72, '#8fa9a4') + leaf(56, -52, 60, -96, '#7f9c98') + leaf(62, -92, 52, -40, '#5f8a78') + leaf(66, -34, 58, -122, '#9ab3ae') + leaf(110, -24, 56, 172, '#6f9088') + leaf(92, -22, 52, 198, '#8fa9a4') + leaf(132, -20, 50, 146, '#7f9c98') + sprig(40, -26, -98, '#e9efe0', 5) + sprig(176, -28, 112, '#cdb4c4', 6) + sprig(164, -20, 136, '#cdb4c4', 5) + [[150, -92, 20], [168, -84, 60], [140, -76, -30], [160, -66, 100], [138, -60, 170]].map(([a, c, r]) => leaf(a, c, 32, r, '#4d7a55', .5)).join('') + petals(192, -76, 7, 38, 26, '#f4dcc0') + petals(192, -76, 6, 26, 20, '#f9e8d2', 25) + C(192, -76, 8, '#e8bf94', ink(1.2)) + petals(186, -34, 7, 30, 20, '#f2d8bc', 12) + petals(186, -34, 5, 19, 15, '#f9e8d2', 40) + petals(100, -126, 14, 68, 22, '#f6efd6') + petals(100, -126, 13, 52, 19, '#fbf6e2', 14) + petals(100, -126, 11, 36, 15, '#fdf3c4', 5) + petals(100, -126, 8, 20, 10, '#f3dd8a', 20) + leaf(70, -62, 46, -20, '#a9beb8', .42) + leaf(82, -44, 40, 20, '#8fa9a4', .4) + sprig(52, -58, -24, '#8a78b0', 8) + sprig(66, -34, -36, '#8a78b0', 7) + thistle(124, -56, 19) + thistle(96, -32, 14) + leaf(118, -10, 50, -4, '#7f9c98', .4) + leaf(104, -6, 42, -52, '#8fa9a4', .4) + leaf(134, -8, 42, 46, '#6f9088', .4)) },
    tassel: { n: 'Graduation tassel', w: 34, h: 8, d: (x, b) => { const over = b < 300, top = over ? b : b - 304, k = over ? 34 : 100, strands = ['#8a5fb0', '#d08ab0', '#5a7fc0', '#a878c8', '#e0a0bc', '#6f8fd0', '#7d55a5', '#c890c0'].map((c, i) => P(`M${10 + i * 2} ${k + 26}q${(i - 3.5) * .5} 60 ${(i - 3.5) * 1.1} ${over ? 96 : 150}`, 'none', `stroke="${c}" stroke-width="2.8" stroke-linecap="round"`)).join(''); return `<g transform="translate(${x} ${top})">` + P(over ? `M9 0q-3 18 8 ${k}M25 0q3 18 -8 ${k}` : `M2 0Q8 60 17 ${k}M32 0Q26 60 17 ${k}`, 'none', ink(4)) + P(over ? `M9 0q-3 18 8 ${k}M25 0q3 18 -8 ${k}` : `M2 0Q8 60 17 ${k}M32 0Q26 60 17 ${k}`, 'none', 'stroke="#b07ab8" stroke-width="2"') + P(`M8 ${k + 24}l-3 ${over ? 100 : 154}h24l-3 -${over ? 100 : 154}z`, '#7a5a9a', ink(2)) + strands + E(17, k + 6, 8, 9, '#a878c8', ink(1.8)) + P(`M10.5 ${k + 3}q6 4 13 0M10 ${k + 8}q7 4 14 0`, 'none', 'stroke="#d08ab0" stroke-width="1.6"') + R(9, k + 14, 16, 12, '#cfd3da', ink(1.8)) + P(`M9 ${k + 18}h16M9 ${k + 22}h16`, 'none', ink(1.1)) + '</g>'; } },
    cube: { n: 'Globe in a glass cube', w: 70, h: 66, d: (x, b) => at(x, b, P('M4 -4V-50L18 -64H66V-16L52 -4Z', '#cfe6ea', `opacity=".55" ${ink(2.2)}`) + C(30, -28, 21, '#2f86c4', ink(2)) + P('M22 -42q8 -5 14 0 6 7 2 13l-4 4 -1 12q-5 5 -8 -2l-2 -11q-9 -8 -1 -16z', '#e8622e', ink(1.2)) + P('M38 -46q10 2 10 9l-6 1q-4 -4 -4 -10zM10 -32q5 2 4 8l-4 3q-2 -6 0 -11z', '#d98ab8', ink(1)) + P('M43 -30q7 0 7 5l-4 6q-5 -4 -3 -11z', '#d9c23c', ink(1)) + P('M4 -50H52V-4M52 -50L66 -64', 'none', ink(1.8)) + P('M10 -44V-14M46 -46h-9M60 -52v26', 'none', 'stroke="#fff" stroke-width="2.6" opacity=".7" stroke-linecap="round"')) },
    puzzle: { n: 'Wooden puzzle', w: 114, h: 66, d: (x, b) => { const box = (X, Y, w, h, c) => R(X, Y, w, h, c, ink(1.8)) + P(`M${X} ${Y}l8 -7h${w}l-8 7z`, mix(c, 1.28), ink(1.6)) + P(`M${X + w} ${Y}l8 -7v${h}l-8 7z`, mix(c, .66), ink(1.6)) + P(`M${X + 4} ${Y + h * .35}h${w - 9}M${X + 3} ${Y + h * .7}h${w - 8}`, 'none', `stroke="${mix(c, .74)}" stroke-width="1.2"`); return at(x, b, box(6, -44, 22, 20, '#7a4526') + box(76, -58, 24, 26, '#a35c30') + box(8, -24, 30, 14, '#8a5030') + box(36, -58, 28, 26, '#b06a38') + P('M18 -8l16 -22h50l16 22v8h-82z', '#94552e', ink(1.8)) + P('M34 -30l-16 22h24l12 -22z', '#b8733f', ink(1.5)) + box(4, -12, 18, 12, '#8a5030') + box(26, -20, 24, 20, '#b06a38') + box(62, -18, 22, 18, '#9a5a32') + box(88, -12, 16, 12, '#7a4526')); } },
    figure: { n: 'Pewter figure', w: 50, h: 102, d: (x, b) => at(x, b, P('M3 0q0 -7 9 -7h26q10 0 9 7z', '#7d7f86', ink(1.8)) + P('M14 -6q2 -26 1 -42h22q4 24 6 42z', '#a3a6ad', ink(2)) + P('M20 -44l-2 36M26 -44v37M32 -44l3 36', 'none', 'stroke="#6d7078" stroke-width="1.7"') + P('M12 -78q-9 12 -4 26l12 6 2 -8 -7 -5 5 -14zM38 -78q9 12 4 26l-12 6 -2 -8 7 -5 -5 -14z', '#b4b7be', ink(1.8)) + P('M13 -78q12 -7 24 0l1 32h-26z', '#adb0b7', ink(1.9)) + P('M18 -76q7 8 14 0', 'none', 'stroke="#6d7078" stroke-width="1.6"') + R(16, -60, 18, 13, '#8f929a', ink(1.8)) + P('M16 -60l4 -4h18l-4 4z', '#c6c9cf', ink(1.4)) + E(25, -89, 7.5, 9.5, '#b9bcc3', ink(1.8)) + P('M18 -88q0 14 7 14t7 -14q-3 4 -7 4t-7 -4z', '#8f929a', ink(1.3)) + P('M17.5 -92q1 -9 7.5 -9t7.5 9z', '#9a9da5', ink(1.6)) + P('M22 -90h1M27 -90h1', 'none', ink(1.8)) + P('M41 -40l2 28', 'none', 'stroke="#e6e8ec" stroke-width="2" opacity=".7"')) },
    mussel: { n: 'Blue shell', w: 134, h: 36, d: (x, b) => at(x, b, P('M2 -10Q30 -36 84 -34q34 2 48 20 -14 14 -58 13Q26 0 2 -10z', '#5d6470', ink(2.2)) + P('M30 -22Q62 -34 96 -31q22 3 33 16 -20 -10 -44 -8l6 -5 -18 3 4 -5 -20 5 5 -5z', '#9fb0d8', ink(1.2)) + P('M12 -11q40 9 108 1M20 -14q30 6 60 4', 'none', 'stroke="#3a404a" stroke-width="1.6"') + P('M92 -12l18 -3 3 6 -18 3z', '#d9cdb4', ink(1.1)) + P('M58 -28l30 -2', 'none', 'stroke="#e8eefb" stroke-width="2.2" stroke-linecap="round"')) },
    painting: { n: 'Sunset painting', w: 250, h: 178, d: (x, b) => at(x, b - 178, R(0, 0, 250, 178, '#fbf6ea', ink(2.4)) + `<g transform="translate(125 88)"><g transform="translate(-125 -88)">${picture(PICS.length - 1, 4, 4, 242, 170)}</g></g>` + C(6, 5, 3, '#2a1a14')) },
    fossils: { n: 'Fossil shells', w: 233, h: 80, make: heapOf }, rocks: { n: 'Row of rocks', w: 330, h: 42, make: rocksOf }
  };
  for (const k in FRAMES) KEEP[k] = { n: FRAMES[k][0], w: FRAMES[k][1], h: FRAMES[k][2], make: framed };
  for (const k in KEEP) KEEP[k].d ||= (x, b) => KEEP[k].make({ id: 'm', k }).d(x, b);
  // which can be made bigger, by having more of them: [to begin with, the most]
  const MANY = { magazines: [8, 44], fossils: [24, 60], rocks: [8, 16] }, mostOf = b => b.k === 'magazines' && b.vt ? MAGS.stand : MANY[b.k]?.[1] || 1, countOf = b => Math.max(1, Math.min(mostOf(b), Math.round(+b.ct || MANY[b.k]?.[0] || 1)));
  const toyOf = b => { const t = T[b.k] || T.bell; return t.make ? t.make(b) : { h: 60, ...t }; };
  const T = {
    bell: { n: 'Bell', w: 44, d: (x, b) => { const y = b - 51; x += 4; return C(x + 18, y + 46, 5, '#8a5f22', ink(2)) + P(`M${x + 18} ${y}q14 4 14 30l5 14h-38l5 -14q0 -26 14 -30z`, '#e0a93c', ink(2.6)) + P(`M${x + 24} ${y + 8}q4 8 4 22l3 8M${x + 4} ${y + 31}h28`, 'none', ink(1.6)) + P(`M${x + 11} ${y + 11}q-3 8 -3 14`, 'none', 'stroke="#fff3c8" stroke-width="2.6" stroke-linecap="round"'); } },
    frame: { n: 'Picture frame', w: 80, d: (x, b) => `<g transform="translate(${x + 2} ${b - 58}) scale(.77)">${R(0, 0, 96, 74, '#a83a34', ink(3.4))}${R(10, 10, 76, 54, '#cfe3e2', ink(2.4))}${P('M11 52q20 -14 38 -4t36 -8v23H11z', '#8fae6a')}<ellipse cx="48" cy="52" rx="16" ry="12" fill="#e09a48" ${ink(1.8)}/>${C(48, 33, 13, '#e09a48', ink(1.8))}<ellipse cx="36" cy="36" rx="4.5" ry="9" fill="#a8601f" ${ink(1.6)}/><ellipse cx="60" cy="36" rx="4.5" ry="9" fill="#a8601f" ${ink(1.6)}/><ellipse cx="48" cy="38" rx="6" ry="4.5" fill="#f6dfb4"/>${C(43, 31, 1.8, K)}${C(53, 31, 1.8, K)}${C(48, 36, 2.2, K)}</g>` },
    board: { n: 'Wooden board', w: 200, d: (x, b) => R(x, b - 15, 200, 15, '#e3b48a', `rx="6" ${ink(2.6)}`) + P(`M${x + 14} ${b - 7}h70M${x + 100} ${b - 9}h50M${x + 110} ${b - 5}h70`, 'none', 'stroke="#8a5a38" stroke-width="1.5"') },
    maple: { n: 'Maple', w: 108, d: (x, b) => dogBody(x + 10, b, 1, 'maple') + `<text class="zz" x="${x + 2}" y="${b - 38}" font-size="13" fill="#ffe9c0">z</text><text class="zz b" x="${x - 6}" y="${b - 52}" font-size="18" fill="#ffe9c0">Z</text>` },
    dog: { n: 'Wednesday', w: 118, d: (x, b) => dogBody(x + 14, b, 1) + `<text class="zz" x="${x + 2}" y="${b - 44}" font-size="13" fill="#ffe9c0">z</text><text class="zz b" x="${x - 6}" y="${b - 58}" font-size="18" fill="#ffe9c0">Z</text>` },
    candle: { n: 'Candle', w: 44, d: (x, b) => `<circle class="glow" cx="${x + 22}" cy="${b - 58}" r="46" fill="#ffc45e" opacity=".22"/><circle class="glow" cx="${x + 22}" cy="${b - 58}" r="26" fill="#ffd98a" opacity=".3"/>` + R(x + 15, b - 46, 14, 40, '#fbf0d2', ink(2.2)) + P(`M${x + 15} ${b - 40}q3 8 5 0t5 2 4 -3v-5h-14z`, '#fff') + `<g class="flame">${P(`M${x + 22} ${b - 74}q9 12 6 20 -2 6 -6 6t-6 -6q-3 -8 6 -20z`, '#ffb03c', ink(1.8))}${P(`M${x + 22} ${b - 64}q4 6 2 10 -2 3 -4 0 -2 -4 2 -10z`, '#fff3b0')}</g>` + R(x + 6, b - 8, 32, 7, '#d8a84a', `rx="3" ${ink(2.2)}`) },
    plant: { n: 'Plant', w: 66, d: (x, b) => ['M33 -34q-26 -8 -26 -38 22 4 26 38', 'M33 -34q26 -8 26 -38 -22 4 -26 38', 'M33 -34q-8 -30 0 -58 8 28 0 58'].map((d, i) => `<g transform="translate(${x} ${b})">${P(d, ['#4f8a45', '#3f7a3a', '#6aa84f'][i], ink(2.2))}</g>`).join('') + P(`M${x + 14} ${b - 36}h38l-5 35h-28z`, '#b8603c', ink(2.4)) + R(x + 11, b - 40, 44, 8, '#cf774f', ink(2.2)) },
    lamp: { n: 'Little lamp', w: 60, d: (x, b) => `<circle class="glow" cx="${x + 30}" cy="${b - 62}" r="48" fill="#ffc45e" opacity=".2"/>` + R(x + 27, b - 50, 6, 44, '#c9973a', ink(1.8)) + P(`M${x + 14} ${b - 48}l8 -34h16l8 34z`, '#f4d694', ink(2.4)) + P(`M${x + 14} ${b}q0 -9 16 -9t16 9z`, '#c9973a', ink(2.2)) },
    globe: { n: 'Globe', w: 72, d: (x, b) => C(x + 36, b - 46, 27, '#5d9ab0', ink(2.4)) + P(`M${x + 20} ${b - 60}q12 -8 20 0t-6 14 -14 2 0 -16zM${x + 42} ${b - 40}q12 -4 12 6t-14 8z`, '#7da05a', ink(1.4)) + P(`M${x + 52} ${b - 76}a34 34 0 1 1 -40 50M${x + 36} ${b - 12}v8M${x + 20} ${b - 2}h32`, 'none', ink(4)) },
    mug: { n: 'Mug', w: 50, d: (x, b) => P(`M${x + 34} ${b - 27}q14 0 13 10t-15 9`, 'none', ink(4.5)) + P(`M${x + 6} ${b - 36}h30v28q0 7 -7 7h-16q-7 0 -7 -7z`, '#a83a34', ink(2.4)) + P(`M${x + 14} ${b - 42}q-4 -6 0 -11t0 -11M${x + 26} ${b - 42}q-4 -6 0 -11t0 -11`, 'none', 'class="steam" stroke="#fff" stroke-width="2" opacity=".5" stroke-linecap="round"') },
    camel: { n: 'Carved camel', w: 128, d: (x, b) => `<g transform="translate(${x + 6} ${b})">${P('M18 -52l-6 50M34 -50l2 48M70 -50l-4 48M84 -52l8 50', 'none', ink(9))}${P('M18 -52l-6 50M34 -50l2 48M70 -50l-4 48M84 -52l8 50', 'none', 'stroke="#a8683a" stroke-width="5"')}${P('M10 -56q-2 -24 18 -30 14 -30 34 -2 16 -2 26 6 8 -6 10 -30 0 -10 8 -12l14 2q4 6 -4 8l-8 2q0 34 -16 46 -10 10 -30 12H24q-12 0 -14 -2z', '#b9743f', ink(2.6))}${P('M34 -92q12 -14 26 4l4 30H30z', '#c9508a', ink(2))}${P('M31 -66h32', 'none', 'stroke="#ffd97a" stroke-width="4" stroke-dasharray="4 4"')}${C(110, -112, 1.8, K)}</g>` },
    shells: { n: 'Seashells', w: 74, d: (x, b) => P(`M${x + 6} ${b}q-4 -24 16 -26t18 26z`, '#f1e0c4', ink(2)) + P(`M${x + 13} ${b - 2}l4 -18M${x + 22} ${b - 2}v-20M${x + 31} ${b - 2}l-4 -18`, 'none', 'stroke="#b8926a" stroke-width="1.6"') + P(`M${x + 44} ${b}q-2 -12 10 -16t18 6 -4 10z`, '#e6b9a0', ink(2)) },
    vase: { n: 'Vase of flowers', w: 84, d: (x, b) => P(`M${x + 24} ${b}q-14 -40 2 -74h32q16 34 2 74z`, '#f4f0e8', ink(2.6)) + P(`M${x + 42} ${b - 72}q-6 -40 -22 -50M${x + 42} ${b - 72}q0 -40 4 -60M${x + 42} ${b - 72}q8 -34 26 -44`, 'none', 'stroke="#3f7a3a" stroke-width="4"') + [[18, -124], [46, -136], [70, -118], [32, -104], [58, -100]].map(([p, q], i) => [0, 72, 144, 216, 288].map(d => `<ellipse cx="${x + p}" cy="${b + q - 9}" rx="6" ry="9" fill="${i % 2 ? '#f0d9d4' : '#fff6e8'}" transform="rotate(${d} ${x + p} ${b + q})" ${ink(1.4)}/>`).join('') + C(x + p, b + q, 4, '#e0a93c', ink(1.2))).join('') },
    clock: { n: 'Mantel clock', w: 76, d: (x, b) => P(`M${x + 8} ${b}v-34q0 -32 30 -32t30 32v34z`, '#7a4228', ink(2.6)) + C(x + 38, b - 36, 20, '#f7ecd2', ink(2.2)) + P(`M${x + 38} ${b - 36}v-13M${x + 38} ${b - 36}l9 5`, 'none', ink(2.2)) + R(x + 3, b - 6, 70, 6, '#5a2e1a', ink(2)) },
    train: { n: 'Toy train', w: 132, d: (x, b) => `<g transform="translate(${x + 4} ${b})">${P('M0 -30h40v22H0z', '#3f8fd0', ink(2.4))}${P('M-3 -36h46v6H-3z', '#2f6fae', ink(2))}${R(7, -25, 10, 9, '#ffe6a0', ink(1.6))}${R(23, -25, 10, 9, '#ffe6a0', ink(1.6))}${P('M40 -11h12', 'none', ink(3))}${P('M52 -46h24v38H52z', '#c8352e', ink(2.4))}${P('M48 -52h32v6H48z', '#9a2620', ink(2))}${R(58, -40, 12, 12, '#ffe6a0', ink(1.6))}${P('M76 -28h36q6 0 6 10v10H76z', '#c8352e', ink(2.4))}${P('M94 -28v-14h-4v-6h16v6h-4v14z', '#e0a93c', ink(2))}${P('M118 -8l8 6h-10z', '#e0a93c', ink(1.8))}${[9, 31, 62, 86, 106].map(c => C(c, -6, 6, '#e0a93c', ink(2)) + C(c, -6, 1.6, K)).join('')}</g>` },
    taxi: { n: 'Wooden taxi', w: 124, d: (x, b) => `<g transform="translate(${x + 4} ${b})">${P('M2 -30q0 -8 10 -8h20l4 -24h70q8 0 8 8v40q0 4 -4 4H6q-4 0 -4 -4z', '#d9a35c', ink(2.6))}${P('M30 -66h86v6H30z', '#c08a44', ink(2.2))}${C(56, -44, 8, '#3a2314', ink(2))}${C(82, -44, 8, '#3a2314', ink(2))}${P('M8 -28h22M44 -22h60M50 -28h40', 'none', 'stroke="#a8743a" stroke-width="1.6"')}${C(24, -10, 10, '#e6bd80', ink(2.6))}${C(94, -10, 10, '#e6bd80', ink(2.6))}${C(24, -10, 3, '#a8743a', ink(1.4))}${C(94, -10, 3, '#a8743a', ink(1.4))}</g>` },
    bear: { n: 'Polar bear', w: 104, d: (x, b) => `<g transform="translate(${x + 4} ${b})">${P('M30 -20l-6 20h16l4 -16M72 -20l2 20h16l-2 -26', '#e4dfd2', ink(2.2))}${P('M14 -44q4 -10 16 -8 10 -14 34 -12 30 2 30 34l-4 30H78l-6 -18H50l-6 18H30l-2 -24q-8 -2 -10 -10z', '#f4f0e6', ink(2.6))}${P('M2 -38q0 -14 12 -16l3 -5 5 4q12 2 10 15 -2 10 -14 10 -14 0 -16 -8z', '#f4f0e6', ink(2.4))}${P('M0 -39q2 -5 6 -3 0 5 -4 6z', K)}${C(14, -45, 1.8, K)}${P('M4 -33q5 3 9 0', 'none', ink(1.6))}</g>` },
    rabbit: { n: 'Carved rabbit', w: 96, d: (x, b) => `<g transform="translate(${x + 4} ${b})">${P('M8 0q-6 -22 8 -34 -2 -14 10 -16 14 -22 30 -16 -6 12 -20 18 22 -2 36 14 16 4 14 34z', '#cf9a56', ink(2.6))}${P('M34 0q-2 -18 14 -20 -2 -10 8 -12 10 -12 18 -6 -4 8 -12 10 10 8 8 28z', '#e2b679', ink(2.2))}${C(20, -38, 2.2, K)}${C(54, -22, 1.8, K)}${P('M12 -10q8 -8 14 -2M74 -8q6 -6 4 -14', 'none', 'stroke="#9a6a30" stroke-width="1.6"')}</g>` },
    bird: { n: 'Bird whistle', w: 84, d: (x, b) => `<g transform="translate(${x + 4} ${b})">${P('M8 -44q0 -12 12 -12 12 0 13 14 4 12 18 10 12 -2 20 -14l8 6q-8 22 -18 30 -8 12 -32 12Q8 0 8 -20z', '#b9682f', ink(2.6))}${P('M8 -46l-8 5 9 3z', '#7a3f18', ink(1.8))}${C(18, -46, 2, K)}${P('M28 -18q12 4 22 -4', 'none', 'stroke="#7a3f18" stroke-width="2.2" stroke-linecap="round"')}</g>` },
    magazines: { n: 'Magazines', w: 196, make: mags, d: (x, b) => mags({ id: 'm', ct: 7 }).d(x, b) },
    cat: { n: 'Cat', w: 62, d: (x, b) => P(`M${x + 14} ${b}q-4 -36 10 -46l-3 -16 10 7h8l10 -7 -3 16q14 10 10 46z`, '#4a4650', ink(2.4)) + C(x + 26, b - 48, 2.4, '#ffd97a') + C(x + 40, b - 48, 2.4, '#ffd97a') + P(`M${x + 31} ${b - 42}l2 2 2 -2M${x + 56} ${b - 2}q12 -2 8 -20`, 'none', ink(2.6)) },
    ...KEEP
  };

  // --- one shelf, full size. Returns the picture and where the plus signs go.
  const TOP = 34, FL = 342, H = 400, STACK = 10;
  // where a trinket on top of, or in front of, the books sits by itself: near the right end of the book it hangs on
  const perch = (b, last) => { const t = toyOf(b); return b.front ? Math.max(34, last.x + last.w - t.w * .75) : Math.max(36, last.x + last.w - t.w * (b.k === 'board' ? .62 : .8)); };
  const one = b => { const l = look0(b); return `<svg viewBox="-3 -12 ${l.w + 6} ${l.h + 16}" width="${(l.w + 6) * .62}" height="${(l.h + 16) * .62}" aria-hidden="true">${spine(b, 0, l.h)}</svg>`; };
  const span = items => shelf(items, '#7f4b36').w; // the room the books need at their natural size
  function shelf(items, wood, o = {}) {
    if (o.fill) { const [to, lo, hi] = o.fill, b = items.reduce((n, q) => n + (q.k || q.lay ? 0 : look0(q).w), 0), all = span(items); FIT = b ? Math.min(hi, Math.max(lo, (to - all + b) / b)) : 1; }
    const gap = o.add ? 50 : 0, slots = [], out = [], fronts = [], hot = [], overs = [], perched = [], pos = [], toys = {}, boxes = {}, keys = new Set(); let far = 0; let x = 40, last = { x: 40, w: 60, top: FL };
    // boxes: where each thing is drawn, so dragging needs no measuring. The still "hit" area keeps a book from slipping out from under the pointer as it lifts
    const tag = (b, s, name, x, y, w, h) => { boxes[b.id] = { x, y, w, h }; return `<g class="bk${b.k ? ' tk' : ''}${o.sel?.has(b.id) ? ' sel' : ''}${o.hold?.has(b.id) ? ' held' : ''}${o.find === b.id ? ' found' : ''}" data-id="${esc(b.id)}" role="button" tabindex="0" aria-label="${esc(name)}">${b.k ? '' : `<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"/>`}<g class="in">${s}</g></g>`; };
    const name = b => b.k ? (b.name || T[b.k]?.n || 'Trinket') + (MANY[b.k] ? `, ${countOf(b)}` : FRAMES[b.k] ? `: ${PICS[framed(b).pic][0]}` : '') : `${b.t}${b.a ? ', ' + b.a : ''}`;
    const slot = (i, sx, sy, how, say) => { slots.push({ i, x: sx, y: sy, how, say }); };
    const topOf = (from, w) => Math.min(FL, ...hot.filter(q => q.x < from + w && q.x + q.w > from).map(q => q.top));
    let i = 0;
    while (i < items.length) {
      const b = items[i];
      if (b.k && (b.front || b.top)) {
        perched.push([b, perch(b, last)]);
        i++; continue;
      }
      if (b.lay === 'over' && !b.k) { overs.push([b, x + gap + 10]); i++; continue; } // lies across the tops of the books after it
      if (b.lay === 'flat' && !b.k) {
        const g = [], head = i, run = items.slice(i).findIndex((q, n) => q.lay !== 'flat' || q.k || n && q.np), all = run < 0 ? items.length - i : run, most = all <= 13 ? 13 : STACK; while (i < items.length && items[i].lay === 'flat' && !items[i].k && !(g.length && items[i].np) && g.length < most) g.push([i, items[i++]]);
        const up = []; const deco = []; while (i < items.length && (items[i].on && items[i].lay !== 'flat' || items[i].k && (items[i].top || items[i].front) && items[i + 1]?.on)) { if (items[i].k && (items[i].top || items[i].front)) deco.push([up.length, items[i++]]); else up.push([i, items[i++]]); }
        const lens = g.map(([, q]) => look(q).h + EX(q).h), raw = g.map(([, q]) => look(q).w + EX(q).w), sumH = raw.reduce((a, c) => a + c, 0), tall = Math.max(0, ...up.map(([, q]) => q.k ? toyOf(q).h : look(q).h + EX(q).h)), squeeze = Math.min(1, 268 / sumH, tall ? Math.max(292 - tall, 21 * g.length) / sumH : 1), th = raw.map(t => t * squeeze), upW = up.reduce((s, [, q]) => s + (q.k ? toyOf(q).w : look(q).w + EX(q).w), 0) + up.length * gap;
        const L = Math.max(...lens, upW), ends = [], hgt = th.reduce((a, c) => a + c, 0); x += gap; let y = FL - hgt;
        if (gap) slot(head, x - gap / 2, FL - 74, 'beside', 'Put it left of the pile, before ' + name(items[head])); g.forEach(([n, q], j) => { slot(n, j ? j % 2 ? x + L + 2 : x - 4 : x + L * (up.length ? 1 : .5) + 2, j ? y : y - 16, 'pile', (j ? 'Lay it in the pile, on ' : 'Lay it on the pile, on ') + name(q)); const fw = Math.max(lens[j], upW), fx = x + (L - fw) / 2; out.push(tag(q, flatB(q, fx, y, fw, th[j]), name(q), fx, y, fw, th[j])); y += th[j]; });
        CAP = up.length ? Math.max(90, 294 - hgt) : 0; let ux = x; for (const [n, q] of up) { ux += gap; if (gap) slot(n, ux - gap / 2, FL - hgt - 60, 'up', 'Stand it on the pile, before ' + name(q)); const lw = q.k ? toyOf(q).w : look(q).w + EX(q).w, lh = q.k ? toyOf(q).h : look(q).h + EX(q).h; out.push(tag(q, q.k ? toyOf(q).d(ux, FL - hgt) : solo(q, ux, FL - hgt), name(q), ux, FL - hgt - lh, lw, lh)); hot.push({ x: ux, w: lw, top: FL - hgt - (q.k && q.k !== 'magazines' ? 50 : lh) }); ux += lw; ends.push(ux); } CAP = 0;
        hot.push({ x, w: L, top: FL - hgt }); for (const [n, q] of deco) perched.push([q, Math.max(36, (ends[n - 1] || x + 20) - toyOf(q).w * .8), FL - hgt]); pos.push({ id: items[head].id, i: head, end: i, x, w: Math.max(L, ux - x), top: FL - hgt }); last = { x, w: Math.max(L, ux - x) }; x += Math.max(L, ux - x) + 6; continue;
      }
      x += gap; if (gap) slot(i, x - gap / 2, FL - 74);
      if (b.k) { const t = toyOf(b); out.push(tag(b, t.d(x, FL), name(b), x, FL - t.h, t.w, t.h)); hot.push({ x, w: t.w, top: FL - t.h }); last = { x, w: t.w }; toys[b.id] = last; pos.push({ id: b.id, i, end: i + 1, x, w: t.w, top: FL - t.h }); x += t.w; }
      else if ((boxRun(items, i)?.[1] || 0) > i + 1) { // several books in one box
        const run = items.slice(i, boxRun(items, i)[1]), ls = run.map(q => look(q)), e = EX(b), w = ls.reduce((n, l) => n + l.w, 0) + e.w, h = Math.min(TALL, Math.max(...ls.map(l => l.h)) + e.h), shut = b.bs === 'closed', was = FIT; let key = b.bx; while (keys.has(key)) key += '+'; keys.add(key);
        FIT = 1; const pic = shut ? lid(b, volume(b.t)?.head || b.t, x, FL, w, h) : carton(x, FL - h, w, h, boxCol(b)); FIT = was; out.push(`<g class="box${run.every(q => o.sel?.has(q.id)) ? ' sel' : ''}" data-box="${esc(key)}">${pic}</g>`); boxes['box:' + key] = { x, y: FL - h, w, h };
        let bx = x + e.w / 2; run.forEach((q, j) => { const l = ls[j], bh = shut ? h : l.h, base = shut ? FL : FL - 7; out.push(tag(q, shut ? `<rect class="edge lid" x="${bx + 1}" y="${base - bh + 1}" width="${l.w - 2}" height="${bh - 1}" fill="none" ${ink(2.6)}/>` : spine(q, bx, base), name(q), bx, base - bh, l.w, bh)); const px = j ? bx : x, pw = (j === run.length - 1 ? x + w : bx + l.w) - px; pos.push({ id: q.id, i: i + j, end: i + j + 1, x: px, w: pw, top: FL - h }); last = { x: px, w: pw }; bx += l.w; });
        hot.push({ x, w, top: FL - h }); x += w; i += run.length - 1;
      }
      else { const l = look(b), e = EX(b), w = l.w + e.w, h = Math.min(b.bx ? TALL : 1e3, l.h + e.h); out.push(tag(b, b.lay === 'face' ? faceB(b, x, FL) : solo(b, x, FL), name(b), x, FL - h, w, h)); hot.push({ x, w, top: FL - h }); last = { x, w }; pos.push({ id: b.id, i, end: i + 1, x, w, top: FL - h }); x += w; }
      i++;
    }
    for (const [b, ox] of overs) { const l0 = look(b), e = EX(b), l = { w: l0.w + e.w, h: l0.h + e.h }, px = Math.max(34, Math.min(ox, x - l.h)), th = Math.min(l.w, b.w ? 60 : 28), y = Math.max(TOP + 6, topOf(px, l.h) - th); out.push(tag(b, flatB(b, px, y, l.h, th), name(b), px, y, l.h, th)); hot.push({ x: px, w: l.h, top: y }); }
    // on top and in front: drawn last, when every book's height is known. Later ones can rest on earlier ones.
    for (const [b, at, floor] of perched) {
      const t = toyOf(b), px = Math.max(30, at + (+b.dx || 0)); toys[b.id] = { x: px, w: t.w }; far = Math.max(far, px + t.w);
      if (b.front) fronts.push(tag(b, t.d(px, floor || FL), name(b), px, (floor || FL) - t.h, t.w, t.h)); else { const y = topOf(px + 4, t.w - 8); toys[b.id].y = y; fronts.push(tag(b, t.d(px, y), name(b), px, y - t.h, t.w, t.h)); hot.push({ x: px, w: t.w, top: y - (b.k === 'board' ? 15 : t.h) }); }
    }
    if (o.add) { slot(items.length, x + 30, FL - 74); x += 60; }
    FIT = 1; const W = Math.max(x + 34, far + 34, o.snug ? Math.min(o.minW || 0, Math.max(480, x + 90)) : o.minW || 0);
    // the case around the books
    const back = lum(wood) > .7 ? mix(wood, .8) : mix(wood, .72); let g = ''; if (o.open) g = R(0, FL, W, H - FL, wood) + R(0, FL, W, 12, mix(wood, 1.25)) + P(`M0 ${FL}H${W}M0 ${FL + 12}H${W}M1.5 ${FL}V${H}M${W - 1.5} ${FL}V${H}`, 'none', ink(2.4)); else {
    g = R(0, 0, W, H, wood) + R(26, TOP, W - 52, FL - TOP, back);
    for (let k = 1; k * 95 + 26 < W - 26; k++) g += P(`M${26 + k * 95} ${TOP}V${FL}`, 'none', `stroke="${mix(back, .7)}" stroke-width="2"`);
    g += P(`M26 ${TOP}H${W - 26}V${TOP + 15}L46 ${TOP + 15}V${FL}H26Z`, K, 'opacity=".55"') + hatch(46, TOP + 15, 16, FL - TOP - 20, 6) + hatch(W - 40, TOP + 18, 12, FL - TOP - 24, 6);
    g += R(0, 0, W, 8, mix(wood, 1.22)) + R(0, 14, W, 7, mix(wood, .76)) + P(`M0 14H${W}M0 21H${W}`, 'none', ink(2.2)); let d = ''; for (let k = 6; k < W - 10; k += 20) d += `M${k} 24h10v6h-10z`; g += P(d, mix(wood, .76), ink(1.4));
    const edge = o.edge || mix(wood, 1.3); g += R(0, FL, W, o.edge ? 14 : 7, edge) + P(`M1.5 1.5H${W - 1.5}V${H - 1.5}H1.5ZM26 ${TOP}H${W - 26}V${FL}H26ZM0 ${FL + (o.edge ? 14 : 7)}H${W}M8 40v300M18 60v220M${W - 9} 50v280M${W - 18} 90v200`, 'none', ink(2.4));
    let grain = ''; for (let k = 40; k < W - 200; k += 330) grain += `M${k} 374h210M${k + 20} 384h120`; g += P(grain, 'none', `stroke="${mix(wood, .6)}" stroke-width="2"`);
    }
    const plus = o.add ? slots.map((s, n) => `<g class="plus" data-slot="${s.i}" data-how="${s.how || ''}" role="button" tabindex="0" aria-label="${esc(s.say || (s.i < items.length ? 'Put it before ' + name(items[s.i]) : 'Put it at the right end'))}" style="animation-delay:${(n % 7) * .12}s"><circle cx="${s.x}" cy="${s.y}" r="24" fill="transparent"/><circle class="pc" cx="${s.x}" cy="${s.y}" r="${s.how === 'pile' ? 11 : 16}"/><path d="M${s.x - 6} ${s.y}h12M${s.x} ${s.y - 6}v12"/></g>`).join('') : '';
    const empty = items.length || o.add ? '' : `<text class="spn" x="${W / 2}" y="200" font-size="20" fill="#f7ecd2">Nothing here yet</text>`;
    return { w: W, h: H, pos, toys, boxes, svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="${esc(o.label || 'Shelf')}">${g}${empty}${out.join('')}${fronts.join('')}${plus}</svg>` };
  }

  // --- small books for bookcases seen from across the room
  const RAINBOW = ['#4f9a4a', '#e07b2f', '#e0a93c', '#c9508a', '#5a7fc0', '#d95a48', '#8a6ab0'];
  function row(items, x, base, w, h, big) {
    const over = new Map(), bs = []; for (const b of items) if (!b.front && !b.top) { if (b.lay === 'over') over.set(bs.length, b); else bs.push(b); } if (!bs.length) return '';
    const units = []; for (let i = 0; i < bs.length; i++) { const b = bs[i]; if (b.lay === 'flat' && !b.k) { const g = []; while (i < bs.length && bs[i].lay === 'flat' && !bs[i].k && g.length < 6) g.push(bs[i++]); i--; units.push({ g, w: 70 }); } else units.push({ b, w: b.k === 'magazines' ? b.vt ? mags(b).w : 110 : b.k ? Math.min(110, Math.max(34, toyOf(b).h > 100 ? toyOf(b).w * .5 : 34)) : b.lay === 'face' ? 60 : look(b).w + EX(b).w }); }
    const tot = units.reduce((s, u) => s + u.w, 0), sc = Math.min(w / tot, big ? .34 : .3), vs = (h - 3) / 292; let o = '', cx = x;
    for (const u of units) {
      const uw = u.w * sc, ov = u.b && over.get(bs.indexOf(u.b));
      if (ov) { const at = bs.indexOf(u.b), hi = Math.max(...bs.slice(at, at + 5).map(q => q.k ? toyOf(q).h : look(q).h)), th = 3; o += R((cx + 1).toFixed(1), Math.max(base - h, base - Math.min(h - 2, hi * vs) - th).toFixed(1), Math.min(look(ov).h * sc, x + w - cx).toFixed(1), th, look(ov).col, `stroke="${K}" stroke-width=".6"`); }
      if (u.g) { const th = Math.min(4.5, (h - 4) / u.g.length); u.g.forEach((b, j) => { o += R(cx.toFixed(1), (base - th * (u.g.length - j)).toFixed(1), Math.max(uw, 12).toFixed(1), th.toFixed(1), look(b).col, `stroke="${K}" stroke-width=".6"`); }); }
      else if (u.b.k === 'magazines') { const m = mags(u.b), k = Math.min(m.n, u.b.vt ? Math.max(1, Math.round(uw / 1.4)) : 9), hh = Math.min(h - 2, m.h * vs); for (let i = 0; i < k; i++) o += u.b.vt ? R((cx + i * uw / k).toFixed(1), (base - hh).toFixed(1), (uw / k).toFixed(1), hh.toFixed(1), GLOSS[hash(u.b.id + '.' + i) % GLOSS.length], `stroke="${K}" stroke-width=".4"`) : R(cx.toFixed(1), (base - (i + 1) * hh / k).toFixed(1), uw.toFixed(1), (hh / k).toFixed(1), GLOSS[hash(u.b.id + '.' + i) % GLOSS.length], `stroke="${K}" stroke-width=".4"`); }
      else if (FRAMES[u.b.k] || u.b.k === 'painting') { const hh = Math.min(h - 2, toyOf(u.b).h * vs), c = { laceframe: '#2b2b31', wideframe: '#5a1f24', oakframe: '#7a4a28', walnutframe: '#4a2418', painting: '#fbf6ea' }[u.b.k]; o += R((cx + .5).toFixed(1), (base - hh).toFixed(1), (uw - 1).toFixed(1), hh.toFixed(1), c, `stroke="${K}" stroke-width=".5"`) + R((cx + uw * .22).toFixed(1), (base - hh * .8).toFixed(1), (uw * .56).toFixed(1), (hh * .6).toFixed(1), u.b.k === 'painting' ? '#f08a24' : '#cfe0ea'); }
      else if (u.b.k) o += C(cx + uw / 2, base - 4, Math.min(4, uw / 2), '#e0a93c', `stroke="${K}" stroke-width=".7"`);
      else { const l = look(u.b), bh = Math.min(h - 2, l.h * vs); if (u.b.bx) o += R((cx - .8).toFixed(1), (base - Math.min(h - 1, bh + 2)).toFixed(1), (uw + 1.6).toFixed(1), Math.min(h - 1, bh + 2).toFixed(1), boxCol(u.b), `stroke="${K}" stroke-width=".6"`); o += R(cx.toFixed(1), (base - bh).toFixed(1), uw.toFixed(1), bh.toFixed(1), l.col, `stroke="${K}" stroke-width=".6"`); if (uw > 4) o += R((cx + uw * .2).toFixed(1), (base - bh * .8).toFixed(1), (uw * .5).toFixed(1), 1.2, lum(l.col) > .5 ? '#7a4a22' : '#ffd97a'); }
      cx += uw;
    }
    return o;
  }
  const plants = (x, y) => P(`M${x} ${y}h26l-4 -16h-18z`, '#b8603c', ink(1.6)) + P(`M${x + 13} ${y - 15}q-20 -4 -22 -26 18 4 22 26 -4 -22 6 -36 8 18 -4 36 6 -20 24 -22 -4 20 -26 22`, '#4f8a45', ink(1.5));
  // furniture that holds books. All stand on y=0 and grow upward.
  function caseSize(c, sh) { if (c.kind === 'case') { const n = Math.max(2, sh.length); return { w: n > 5 ? 176 : 164, h: Math.min(322, 70 + n * 42) }; } return { piano: { w: 206, h: 190 }, table: { w: 104, h: 160 }, night: { w: 104, h: 150 } }[c.kind] || { w: 150, h: 200 }; }
  function furniture(c, sh, x, y) {
    const { w, h } = caseSize(c, sh), wd = okHex(c.wood) ? c.wood : '#7f4b36', dk = mix(wd, .68); let o = '';
    if (c.kind === 'case') {
      const tops = sh.filter(s => s.ord === 0), rows = sh.filter(s => s.ord !== 0), n = Math.max(rows.length, 2), ih = (h - 34) / n;
      o += R(x, y - h, w, h, wd, ink(3)) + R(x + 10, y - h + 16, w - 20, h - 30, dk, ink(2)) + R(x - 5, y - h - 6, w + 10, 13, mix(wd, 1.16), ink(2.6)) + R(x - 3, y - 13, w + 6, 13, mix(wd, .84), ink(2.4));
      for (let i = 0; i < n; i++) { const b = y - h + 18 + ih * (i + 1); if (rows[i]) o += row(rows[i].items, x + 13, b - 3, w - 26, ih - 9); o += R(x + 10, b - 3, w - 20, 5, c.style === 'rainbow' ? RAINBOW[i % 7] : mix(wd, 1.12), ink(1.4)); }
      for (const s of tops) o += row(s.items, x + 14, y - h - 6, w - 30, 40, 1);
      if (c.style === 'plants') o += plants(x + 14, y - h - 6) + plants(x + 66, y - h - 6) + plants(x + 122, y - h - 6);
    } else if (c.kind === 'piano') {
      const top = sh.find(s => s.ord === 0), bench = sh.find(s => s.ord !== 0);
      o += R(x, y - 150, w - 20, 142, wd, ink(3)) + R(x - 4, y - 158, w - 12, 11, mix(wd, 1.15), ink(2.6)) + R(x + 14, y - 138, w - 48, 40, mix(wd, .82), ink(1.8)) + R(x - 4, y - 88, w - 12, 9, mix(wd, 1.12), ink(2.4)) + R(x + 4, y - 80, w - 28, 12, '#f7f1e4', ink(2));
      let k = ''; for (let i = 1; i < 19; i++) k += `M${x + 4 + i * 9.3} ${y - 80}v12`; o += P(k, 'none', 'stroke="#1b0f0a" stroke-width=".9"'); k = ''; for (let i = 0; i < 18; i++) if (![2, 6, 9, 13, 16].includes(i)) k += `M${x + 11 + i * 9.3} ${y - 80}h4.6v7h-4.6z`; o += P(k, K) + R(x + 10, y - 56, w - 40, 40, mix(wd, .82), ink(1.6)) + R(x + 2, y - 8, 14, 8, dk, ink(2)) + R(x + w - 38, y - 8, 14, 8, dk, ink(2));
      o += `<g transform="translate(${x + w - 62} ${y - 158}) scale(.62)">${T.lamp.d(0, 0)}</g>`; if (top) o += row(top.items, x + 10, y - 158, w - 88, 42, 1);
      o += R(x + 44, y - 40, 98, 15, mix(wd, 1.2), ink(2.4)) + P(`M${x + 52} ${y - 25}v24M${x + 134} ${y - 25}v24`, 'none', ink(6)) + (bench?.items.length ? R(x + 58, y - 30, 40, 3, '#f7f1e4') : '');
    } else if (c.kind === 'night') {
      const n = Math.max(1, sh.filter(s => s.ord !== 0).length), ih = 96 / n; o += R(x + 6, y - 112, w - 12, 106, wd, ink(3)) + R(x, y - 119, w, 11, mix(wd, 1.18), ink(2.6)) + P(`M${x + 14} ${y - 6}v6M${x + w - 14} ${y - 6}v6`, 'none', ink(6));
      sh.filter(s => s.ord !== 0).forEach((s, i) => { const b = y - 104 + ih * (i + 1); o += R(x + 13, b - ih + 6, w - 26, ih - 10, dk, ink(1.6)) + row(s.items, x + 15, b - 4, w - 30, ih - 15); }); for (const s of sh.filter(q => q.ord === 0)) o += row(s.items, x + 12, y - 119, w - 50, 30, 1);
      o += `<g transform="translate(${x + w - 44} ${y - 119}) scale(.66)">${T.lamp.d(0, 0)}</g>`;
    } else {
      const n = Math.max(1, sh.length), ww = w * (n > 1 ? 1.6 : 1); o += R(x, y - 74, ww, 11, mix(wd, 1.15), ink(2.6)) + P(`M${x + 10} ${y - 63}l-3 62M${x + ww - 10} ${y - 63}l3 62`, 'none', ink(6.5)) + R(x + 8, y - 24, ww - 16, 7, wd, ink(2));
      sh.forEach((s, i) => { const sx = x + 10 + i * (ww / n); const it = s.items.slice(0, 9); it.forEach((b, j) => { o += R(sx + (hash(b.id) % 7), y - 74 - 8 * (it.length - j), 58 + hash(b.id) % 12, 8, look(b).col, ink(1.3)); }); });
    }
    return o;
  }
  const PROPS = {
    stove: { n: 'Wood stove', w: 132, d: (x, y) => R(x + 6, y - 6, 120, 6, '#6a5a52', ink(2.4)) + R(x + 56, y - 330, 20, 206, '#2c2a2e', ink(2.4)) + R(x + 18, y - 124, 96, 14, '#3a383d', ink(2.6)) + R(x + 24, y - 110, 84, 90, '#2c2a2e', ink(3)) + R(x + 36, y - 98, 60, 48, '#5a1f12', ink(2.4)) + `<g class="flame">${P(`M${x + 44} ${y - 52}q-4 -20 10 -34 2 10 8 12 2 -12 10 -18 0 16 10 22 6 10 2 18z`, '#ff9a3c')}${P(`M${x + 56} ${y - 52}q-2 -12 8 -20 6 10 10 20z`, '#ffe08a')}</g>` + P(`M${x + 34} ${y - 20}v14M${x + 98} ${y - 20}v14`, 'none', ink(7)) + R(x + 40, y - 40, 52, 6, '#55525a', ink(1.6)) },
    wingback: { n: 'Beige wingback chair', w: 118, d: (x, y) => P(`M${x + 20} ${y - 60}q-8 -86 12 -98 27 -12 54 0 20 12 12 98z`, '#d9c4a0', ink(3)) + P(`M${x + 8} ${y - 14}v-56q0 -20 14 -20t14 20v22h46v-22q0 -20 14 -20t14 20v56z`, '#e6d4b2', ink(3)) + R(x + 34, y - 56, 50, 16, '#efe0c4', `rx="5" ${ink(2.4)}`) + P(`M${x + 18} ${y - 14}l-3 13M${x + 100} ${y - 14}l3 13`, 'none', ink(6)) + C(x + 59, y - 130, 2.4, K) + C(x + 44, y - 108, 2.4, K) + C(x + 74, y - 108, 2.4, K) },
    couch: { n: 'Couch', w: 236, d: (x, y) => P(`M${x + 16} ${y - 40}v-54q0 -16 16 -16h172q16 0 16 16v54z`, '#5b7285', ink(3)) + R(x + 34, y - 62, 82, 30, '#6d879c', `rx="7" ${ink(2.4)}`) + R(x + 120, y - 62, 82, 30, '#6d879c', `rx="7" ${ink(2.4)}`) + P(`M${x + 4} ${y - 10}v-52q0 -14 16 -14t16 14v30h164v-30q0 -14 16 -14t16 14v52z`, '#7a94a8', ink(3)) + R(x + 46, y - 86, 34, 32, '#d9843c', `rx="5" transform="rotate(-9 ${x + 62} ${y - 70})" ${ink(2.2)}`) + P(`M${x + 16} ${y - 10}v9M${x + 220} ${y - 10}v9`, 'none', ink(6)) },
    window: { n: 'Window', w: 120, d: (x, y) => R(x + 8, y - 270, 104, 132, '#f3e7cf', ink(3)) + R(x + 17, y - 261, 86, 114, '#27405e', ink(2)) + C(x + 80, y - 236, 12, '#ffe9b0') + P(`M${x + 18} ${y - 172}q24 -22 44 -8t40 -10v42H${x + 18}z`, '#3f6a4a') + P(`M${x + 60} ${y - 261}v114M${x + 17} ${y - 204}h86`, 'none', `stroke="#f3e7cf" stroke-width="6"`) + R(x + 1, y - 142, 118, 10, '#e2d2b0', ink(2.4)) },
    bed: { n: 'Bed', w: 210, d: (x, y) => R(x + 4, y - 122, 14, 122, '#6e442c', ink(2.8)) + R(x + 192, y - 74, 14, 74, '#6e442c', ink(2.8)) + R(x + 16, y - 50, 178, 26, '#5a3826', ink(2.4)) + P(`M${x + 18} ${y - 50}v-26q0 -8 10 -8h156q10 0 10 8v26z`, '#f3ead8', ink(2.6)) + P(`M${x + 78} ${y - 84}h108q9 0 9 9v41H${x + 78}z`, '#7d5a78', ink(2.6)) + P(`M${x + 78} ${y - 66}h116`, 'none', 'stroke="#a886a2" stroke-width="5"') + R(x + 22, y - 98, 50, 24, '#fff', `rx="8" ${ink(2.4)}`) },
    kidbed: { n: "Kid's bed", w: 176, d: (x, y) => R(x + 4, y - 96, 12, 96, '#e2d2b0', ink(2.6)) + R(x + 160, y - 66, 12, 66, '#e2d2b0', ink(2.6)) + P(`M${x + 15} ${y - 28}v-28q0 -7 9 -7h128q9 0 9 7v28z`, '#fff6e2', ink(2.6)) + P(`M${x + 62} ${y - 63}h92q8 0 8 8v31H${x + 62}z`, '#d98b3c', ink(2.6)) + [82, 106, 130].map((d, i) => C(x + d, y - 44 + (i % 2) * 8, 5, '#ffe08a', ink(1.4))).join('') + R(x + 20, y - 76, 38, 20, '#cfe3e2', `rx="7" ${ink(2.2)}`) },
    sofabed: { n: 'L-shaped couch bed', w: 292, d: (x, y) => {
      const D = '#45484e', M = '#555960', L = '#656a72'; // dark grey, with the long part coming toward us on the right
      return P(`M${x + 14} ${y - 40}v-60q0 -14 14 -14h236q14 0 14 14v60z`, D, ink(3)) + P(`M${x + 100} ${y - 112}v52M${x + 188} ${y - 112}v52`, 'none', ink(1.8))
        + P(`M${x + 24} ${y - 62}h168v14h-168z`, L, ink(2.4)) + R(x + 24, y - 48, 168, 38, M, ink(2.6)) + P(`M${x + 108} ${y - 62}v52`, 'none', ink(1.8)) + P(`M${x + 34} ${y - 10}v9M${x + 176} ${y - 10}v9`, 'none', ink(6))
        + P(`M${x + 4} ${y - 9}v-62q0 -12 13 -12t13 12v62z`, M, ink(3))
        + P(`M${x + 194} ${y - 62}h82l12 30h-106z`, L, ink(2.6)) + R(x + 182, y - 32, 106, 34, M, `rx="4" ${ink(3)}`) + P(`M${x + 192} ${y + 2}v6M${x + 278} ${y + 2}v6`, 'none', ink(5))
        + R(x + 36, y - 99, 58, 38, '#f3ead8', `rx="11" transform="rotate(-7 ${x + 65} ${y - 80})" ${ink(2.4)}`) + R(x + 80, y - 95, 50, 34, '#9db4c6', `rx="10" transform="rotate(8 ${x + 105} ${y - 78})" ${ink(2.4)}`) + P(`M${x + 48} ${y - 74}q16 5 34 -2`, 'none', ink(1.3))
        + P(`M${x + 202} ${y - 66}q24 -6 48 0l9 34 2 30q-9 6 -17 0t-19 1 -18 -1l-1 -30z`, '#2f6b68', ink(2.6)) + P(`M${x + 213} ${y - 66}l5 34v29M${x + 239} ${y - 67}l8 35 1 29`, 'none', 'stroke="#79b0a6" stroke-width="4"') + P(`M${x + 206} ${y - 32}q26 5 53 0`, 'none', ink(1.4));
    } },
    rug: { n: 'Rug', w: 60, d: () => '' },
    lampfloor: { n: 'Floor lamp', w: 70, d: (x, y) => `<circle class="glow" cx="${x + 35}" cy="${y - 190}" r="70" fill="#ffc45e" opacity=".18"/>` + R(x + 32, y - 170, 6, 164, '#c9973a', ink(2)) + P(`M${x + 12} ${y - 166}l10 -44h26l10 44z`, '#f4d694', ink(2.6)) + P(`M${x + 14} ${y}q0 -8 21 -8t21 8z`, '#c9973a', ink(2.4)) },
    plantbig: { n: 'Potted plant', w: 90, d: (x, y) => `<g transform="translate(${x + 4} ${y}) scale(1.25)">${T.plant.d(0, 0)}</g>` },
    dogbed: { n: 'Wednesday in her bed', w: 146, d: (x, y) => `<ellipse cx="${x + 72}" cy="${y - 8}" rx="70" ry="13" fill="#6b4a8a" ${ink(2.6)}/>` + dogBody(x + 26, y - 10, 1) },
    maplebed: { n: 'Maple in her bed', w: 138, d: (x, y) => `<ellipse cx="${x + 68}" cy="${y - 8}" rx="66" ry="13" fill="#3f7a68" ${ink(2.6)}/>` + dogBody(x + 22, y - 10, 1, 'maple') },
  };
  // --- a whole room. big: with name plates and click targets
  function room(r, cases, shelvesOf, big) {
    const FLR = 392, HH = 450; let x = 36, o = ''; const wall = okHex(r.wall) ? r.wall : '#6a6a5a';
    for (const it of r.items || []) {
      const [t, id] = String(it).split(':');
      if (t === 'case' && cases[id]) {
        const c = cases[id], sh = shelvesOf(id), z = caseSize(c, sh), w = c.kind === 'table' && sh.length > 1 ? z.w * 1.6 : z.w, art = furniture(c, sh, x, FLR);
        if (big) {
          const label = c.name, pw = Math.max(w, label.length * 8.6 + 22), nB = sh.reduce((s, q) => s + q.items.filter(b => !b.k).length, 0);
          const off = Math.max(0, (pw - w) / 2);
          o += `<g class="fur" data-case="${esc(id)}" role="button" tabindex="0" aria-label="${esc(label + ', ' + nB + ' books')}"><g transform="translate(${off} 0)">${art}</g>${R(x, FLR - 330, pw, 330, 'transparent')}<g class="tag">${R(x, FLR + 14, pw, 30, '#e2b24e', `rx="4" ${ink(2.2)}`)}<text class="spn" x="${x + pw / 2}" y="${FLR + 29.5}" font-size="16" fill="#2a1608">${esc(label)}</text></g></g>`; x += pw + 22;
        } else { o += art; x += w + 18; }
      } else if (t === 'prop' && PROPS[id]) { o += PROPS[id].d(x, FLR); x += PROPS[id].w + (big ? 22 : 14); }
    }
    const W = Math.max(x + 14, 240), L = -3000, Q = 7000; let paper = '';
    for (let a = -1200; a < W + 1200; a += 46) paper += `M${a} -900V286`;
    const bg = R(L, -2000, Q, 2000 + FLR, wall) + P(paper, 'none', `stroke="${mix(wall, .88)}" stroke-width="10"`) + R(L, FLR - 96, Q, 96, mix(wall, .72)) + P(`M${L} ${FLR - 96}h${Q}M${L} ${FLR - 86}h${Q}`, 'none', ink(2)) + R(L, FLR, Q, 2000, '#a8693f') + P(`M${L} ${FLR}h${Q}M${L} ${FLR + 24}h${Q}M${L} ${FLR + 50}h${Q}`, 'none', ink(1.6));
    return { w: W, h: HH, svg: `<svg viewBox="0 ${big ? 0 : 30} ${W} ${big ? HH : 392}" ${big ? `width="${W}" height="${HH}"` : 'preserveAspectRatio="xMidYMax meet"'} ${big ? `role="group" aria-label="${esc(r.name)}"` : 'aria-hidden="true"'}>${bg}${o}</svg>` };
  }
  return { K, esc, hash, mix, lum, okHex, boxRun, boxCol, toy: toyOf, mags, MAGS, MANY, mostOf, countOf, FRAMES, PICS, framed, look, spineTitle, volume, span, one, perch, shelf, room, row, T, PROPS, dogBody, ink, R, P, C, RAINBOW, furniture };
})();
