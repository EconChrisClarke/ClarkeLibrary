// The front page: a thatched garden cottage with the economics office beside it.
// Drawn from the live rooms and bookcases, in a wide layout and a tall one for phones. Nothing here reads or writes data.
const Cottage = (() => {
  const { K, esc, mix, R, P, C, ink, T, PROPS, furniture, dogBody, okHex } = Art;
  let uid = 0, defs = {}; const use = (k, f) => { if (!defs[k]) defs[k] = `<g id="gd-${k}">${f()}</g>`; return `<use href="#gd-${k}"/>`; }, hx6 = c => c.slice(1); // repeated plants are drawn once and reused
  const clip = (d, s) => { const c = 'cg' + (++uid); return `<clipPath id="${c}"><path d="${d}"/></clipPath><g clip-path="url(#${c})">${s}</g>`; };
  const at = (x, y, s, g) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">${g}</g>`, f1 = n => +n.toFixed(1);
  const rnd = seed => { let r = seed * 7919 % 2147483647 || 7; return () => (r = r * 16807 % 2147483647) / 2147483647; };
  const line = (d, c, w, o = '') => P(d, 'none', `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${o}`), twig = (d, c, w) => line(d, K, w + 3.4) + line(d, c, w);

  // ---------- flowers. Each stands on (0,0) and grows up
  const G1 = '#3f7a35', G2 = '#5a9a45', REDS = ['#8e1f33', '#a3243b', '#7a1830', '#b5304a'], PURP = ['#5b2f86', '#7a4aa8', '#4a2670', '#9468bf'];
  const F = {
    tulip: c => line('M0 0v-34', K, 5) + line('M0 0v-34', G1, 2.6) + P('M-2 0q-14 -10 -13 -30 12 8 13 30zM2 0q12 -12 12 -26 -11 8 -12 26z', G2, ink(1.6)) + P('M-9 -52q-3 21 9 21t9 -21q-5 2 -5 6 -2 -9 -4 -10 -2 1 -4 10 0 -4 -5 -6z', c, ink(1.8)) + line('M-3 -46q-1 7 1 11', mix(c, 1.35), 1.6),
    iris: c => line('M0 0v-46', K, 5) + line('M0 0v-46', G1, 2.6) + P('M-2 0q-12 -20 -15 -40 14 14 16 40zM2 0q9 -22 14 -46 0 28 -11 46z', G2, ink(1.6)) + P('M-1 -50q-15 -3 -18 10 -1 9 6 9 9 -4 12 -19zM1 -50q15 -3 18 10 1 9 -6 9 -9 -4 -12 -19z', c, ink(1.7)) + P('M0 -50q-8 8 -5 19 5 6 10 0 3 -11 -5 -19z', mix(c, 1.16), ink(1.6)) + P('M0 -50q-12 -8 -9 -21 7 -1 9 8 2 -9 9 -8 3 13 -9 21z', mix(c, 1.42), ink(1.7)) + line('M0 -47v7M-7 -46l-4 4M7 -46l4 4', '#f0c24a', 2.4),
    allium: c => line('M0 0v-48', K, 4.6) + line('M0 0v-48', G1, 2.4) + P('M0 0q-12 -6 -16 -20M0 0q12 -6 14 -18', 'none', `stroke="${G2}" stroke-width="4" stroke-linecap="round"`) + C(0, -58, 12, c, ink(1.8)) + [[-5, -62], [3, -65], [6, -57], [-2, -56], [-7, -54], [2, -50]].map(([x, y]) => C(x, y, 1.9, mix(c, 1.5))).join(''),
    lavender: c => [[-9, -34, -10], [-4, -44, -4], [2, -40, 3], [8, -34, 10]].map(([x, h, q]) => line(`M0 0Q${x / 2} ${h / 2} ${x} ${h}`, G1, 2.2) + `<ellipse cx="${x + q / 5}" cy="${h - 6}" rx="3.8" ry="10" transform="rotate(${q} ${x} ${h})" fill="${c}" ${ink(1.4)}/>`).join(''),
    rosebush: (c, n = 3) => P('M-30 0q-9 -16 4 -24 0 -17 17 -16 9 -10 21 0 17 -2 16 15 12 10 3 25z', G1, ink(2.2)) + line('M-20 -14q6 -6 12 -2M8 -10q6 -6 12 -2', mix(G1, .7), 2) + [[-14, -28], [6, -34], [20, -20], [-3, -16], [-24, -12]].slice(0, n + 2).map(([x, y]) => at(x, y, 1, bloom(c))).join('')
  };
  const bloom = c => use('b' + hx6(c), () => C(0, 0, 8, c, ink(1.7)) + line('M-3 1q0 -5 4 -4 4 2 1 6 -5 3 -8 -1 -1 -6 4 -8', mix(c, 1.5), 1.5));
  const clematis = c => use('c' + hx6(c), () => [0, 60, 120, 180, 240, 300].map(a => `<ellipse cx="0" cy="-6" rx="3.8" ry="6.4" transform="rotate(${a})" fill="${c}" ${ink(1.2)}/>`).join('') + C(0, 0, 2.6, '#f0d98a', ink(1)));
  // a lilac shrub, about 130 wide and 150 tall
  const cone = c => use('l' + hx6(c), () => P('M0 2q-13 -3 -12 -14 -6 -7 1 -14 -1 -9 6 -13 1 -8 5 -11 4 3 5 11 7 4 6 13 7 7 1 14 1 11 -12 14z', c, ink(1.8)) + [[-5, -7], [4, -5], [-1, -14], [6, -16], [-6, -19], [1, -24], [4, -31], [-3, -32], [0, -40]].map(([x, y]) => C(x, y, 2.1, mix(c, 1.45))).join(''));
  const lilac = () => use('lilac', () => line('M-8 0q2 -30 -10 -52M4 0q0 -34 6 -60M12 0q4 -26 22 -46', K, 10) + line('M-8 0q2 -30 -10 -52M4 0q0 -34 6 -60M12 0q4 -26 22 -46', '#7a5236', 6) + P('M-58 -36q-16 -24 6 -40 -6 -28 22 -34 8 -26 36 -18 28 -6 32 20 26 8 18 34 16 20 -4 36 -18 14 -36 2 -20 14 -38 0 -22 14 -36 0z', G1, ink(2.8)) + line('M-40 -60q8 -8 16 -2M10 -52q8 -8 16 -2M-10 -96q8 -8 16 -2M34 -84q8 -8 14 -2', mix(G1, .7), 2.6)
    + [[-46, -52, -26, 0], [-24, -44, -8, 1], [2, -40, 4, 2], [28, -46, 14, 0], [48, -58, 28, 1], [-36, -88, -18, 2], [-8, -78, 0, 0], [20, -86, 10, 1], [44, -96, 24, 2], [-14, -118, -8, 1], [14, -122, 10, 0]].map(([x, y, a, i]) => `<g transform="translate(${x} ${y}) rotate(${a})">${cone(['#9a78c8', '#7d58b0', '#b596da'][i])}</g>`).join(''));
  const leaf = i => use('leaf' + i, () => `<path d="M0 0q3 -11 13 -9 5 8 -3 13 -8 3 -10 -4z" fill="${[G1, G2, '#2f6a35'][i]}" ${ink(1.3)}/>`), plant = (k, c) => use(k + hx6(c), () => F[k](c));
  // a planted strip. mix of kinds and dark reds / purples, repeatable
  const BED = ['tulip', 'iris', 'rosebush', 'tulip', 'allium', 'iris', 'lavender', 'rosebush', 'iris', 'tulip'];
  function bed(x0, x1, y, seed, s = 1, step = 25, kinds = BED) {
    if (x1 - x0 < 20) return ''; const r = rnd(seed), l = []; let d = `M${x0} ${y + 7}`; for (let x = x0; x < x1; x += 22) d += `q11 ${-14 - r() * 8} ${Math.min(22, x1 - x)} 0`;
    for (let x = x0 + 10, i = Math.floor(r() * 9); x < x1 - 6; x += step * s * (.8 + r() * .4), i++) { const k = kinds[i % kinds.length], red = k === 'rosebush' ? true : k === 'iris' || k === 'allium' || k === 'lavender' ? false : r() < .6, c = (red ? REDS : PURP)[Math.floor(r() * 4)]; l.push([x, y - r() * 7, k, c, s * (.88 + r() * .24)]); }
    return P(d + `V${y + 12}H${x0}z`, G1, ink(2)) + l.sort((a, b) => a[1] - b[1]).map(([x, b, k, c, z]) => at(x, b, f1(z), plant(k, c))).join('') + P(d.replace(`M${x0} ${y + 7}`, `M${x0} ${y + 13}`) + `v6H${x0}z`, G2, ink(1.8));
  }
  // climbing roses, clematis and ivy, from the ground at (x,y0) up to y1
  function vine(x, y0, y1, seed, w = 13, lean = 0) {
    const r = rnd(seed), pt = (t, k) => [x + lean * t + Math.sin(t * (9 + k * 3) + k * 2.1 + seed) * w * (.5 + .35 * k) * (.6 + .4 * t), y0 + (y1 - y0) * t], n = Math.ceil((y0 - y1) / 22); let o = '', lv = '', bl = '';
    for (const k of [0, 1]) { let d = ''; for (let i = 0; i <= n; i++) { const [a, b] = pt(i / n, k); d += (i ? 'L' : 'M') + f1(a) + ' ' + f1(b); } o += twig(d, k ? '#4a7a35' : '#6b4a2c', k ? 2.6 : 4); }
    const N = Math.ceil((y0 - y1) / 11); for (let i = 1; i <= N; i++) { const k = i % 2, [a, b] = pt(i / N, k), s = r() < .5 ? -1 : 1, z = .8 + r() * .5; lv += `<g transform="translate(${f1(a)} ${f1(b)}) scale(${f1(z * s)} ${f1(z)})">${leaf(i % 3)}</g>`; if (i % 3 === 0) bl += at(a - s * 5, b + 3, f1(.75 + r() * .3), i % 6 ? bloom(REDS[Math.floor(r() * 4)]) : clematis(PURP[Math.floor(r() * 4)])); }
    return o + lv + bl;
  }
  // the same vine running sideways under the eaves
  const swag = (x0, x1, y, seed) => { const r = rnd(seed), n = Math.ceil(Math.abs(x1 - x0) / 13), sg = x1 > x0 ? 1 : -1; let d = `M${x0} ${y}`, o = ''; for (let i = 1; i <= n; i++) { const a = x0 + sg * i * 13, b = y + Math.sin(i * .9 + seed) * 4; d += `L${f1(a)} ${f1(b)}`; o += `<path d="M0 0q3 -10 12 -8 4 7 -3 12 -7 3 -9 -4z" transform="translate(${f1(a)} ${f1(b)}) scale(${i % 2 ? .9 : -.9} ${i % 4 < 2 ? .9 : -.9})" fill="${[G1, G2, '#2f6a35'][i % 3]}" ${ink(1.2)}/>`; if (i % 4 === 2) o += at(a, b + 2, .75, r() < .6 ? bloom(REDS[i % 4]) : clematis(PURP[i % 4])); } return twig(d, '#4a7a35', 2.4) + o; };
  const fence = (a, b, y) => { let q = twig(`M${a} ${y - 14}H${b}M${a} ${y - 31}H${b}`, '#fbf6ea', 5); for (let t = a + 5; t < b - 12; t += 23) q += P(`M${t} ${y}v-37l7.5 -10 7.5 10v37z`, '#fbf6ea', ink(2.2)); return q; };
  const cloud = (x, y, s) => at(x, y, s, P('M0 0q-24 -30 14 -38 8 -34 44 -20 30 -26 50 8 40 -4 34 32 14 22 -14 24H12q-12 0 -12 -6z', '#eef3e6', ink(3)));
  const arbor = (x, y, w, h, seed) => { const l = x - w / 2, r = x + w / 2, d = `M${l} ${y}V${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${r} ${y - h + w / 2}V${y}`, d2 = `M${l + 13} ${y}V${y - h + w / 2}A${w / 2 - 13} ${w / 2 - 13} 0 0 1 ${r - 13} ${y - h + w / 2}V${y}`; let o = twig(d, '#fbf6ea', 5) + twig(d2, '#fbf6ea', 4), c = ''; for (let q = y - 16; q > y - h + w / 2; q -= 22) c += `M${l} ${q}h13M${r - 13} ${q}h13`; const R0 = w / 2 - 6, n = 13, z = rnd(seed); o += line(c, K, 5) + line(c, '#fbf6ea', 2.6); let g = ''; for (let i = 0; i <= n; i++) { const t = Math.PI * (1 - i / n), a = x + R0 * Math.cos(t), b = y - h + w / 2 - R0 * Math.sin(t); g += `<path d="M0 0q3 -12 14 -10 5 9 -3 14 -9 3 -11 -4z" transform="translate(${f1(a)} ${f1(b)}) rotate(${i * 27})" fill="${i % 2 ? G1 : G2}" ${ink(1.3)}/>` + (i % 2 ? '' : at(a, b, 1.05, bloom(REDS[Math.floor(z() * 4)]))); } return o + vine(l + 6, y, y - h + w / 2, seed, 6) + vine(r - 6, y, y - h + w / 2, seed + 3, 6) + g; };
  const barrow = () => line('M-34 -34L-66 -44M-30 -26L-60 -34', K, 8) + line('M-34 -34L-66 -44M-30 -26L-60 -34', '#a8693f', 4.4) + [[-20, 0], [-6, 1], [8, 2], [20, 3]].map(([x, i]) => at(x, -34, .8, i % 2 ? F.iris(PURP[i]) : F.tulip(REDS[i]))).join('') + at(0, -32, .7, F.rosebush(REDS[1], 2)) + P('M-38 -38H36L24 -12H-24z', '#8e1f33', ink(2.6)) + line('M-20 -12v12M6 -12L20 -8', K, 5) + C(24, -10, 11, '#6a6a70', ink(2.6)) + C(24, -10, 3, '#d9c9ae', ink(1.4));
  const birdbath = () => P('M-7 -46h14l5 40h-24z', '#c9c0ae', ink(2.4)) + R(-18, -8, 36, 8, '#b5ab98', ink(2.4)) + P('M-32 -58q4 16 32 16t32 -16z', '#d6cdbb', ink(2.6)) + `<ellipse cx="0" cy="-58" rx="32" ry="6.5" fill="#7fb8cc" ${ink(2.4)}/>` + at(14, -60, .5, P('M-18 -6q2 -16 18 -16 8 -8 14 0l8 3 -8 3q-2 16 -18 16 -12 0 -14 -6l-16 -6z', '#8a5fb8', ink(3.6)) + C(12, -20, 2, K));
  const can = () => line('M16 -26L38 -42', K, 9) + line('M16 -26L38 -42', '#6a8a9a', 5) + P('M-14 -30a15 15 0 0 1 28 0', 'none', ink(4.4)) + P('M-18 -30h36l-3 30h-30z', '#7a9aaa', ink(2.4)) + P('M32 -50l14 8 -5 6 -13 -9z', '#7a9aaa', ink(2));
  const skep = () => P('M-26 0q-6 -44 26 -50 32 6 26 50z', '#d9a94a', ink(2.6)) + line('M-26 -12h52M-26 -24h52M-20 -36h40', '#a3762a', 2.4) + P('M-7 0v-7a7 7 0 0 1 14 0v7z', '#3a2314', ink(1.8)) + [[-36, -46], [34, -56], [42, -26]].map(([x, y]) => at(x, y, 1, `<ellipse cx="0" cy="-4" rx="3" ry="4.6" fill="#eaf3f6" ${ink(1)}/><ellipse cx="0" cy="0" rx="5.4" ry="3.8" fill="#f0c24a" ${ink(1.2)}/>` + line('M-1 -3v6M2 -3v6', K, 1.3))).join('');
  const pot = (c, k) => at(0, -24, .72, F[k](c)) + P('M-14 -27h28l-4 27h-20z', '#b8603c', ink(2.2)) + R(-16, -31, 32, 7, '#cf774f', ink(2));
  const butterfly = c => P('M0 0q-14 -14 -14 -2 0 8 14 4 -8 10 0 10 4 0 0 -12zM0 0q14 -14 14 -2 0 8 -14 4 8 10 0 10 -4 0 0 -12z', c, ink(1.4)) + line('M0 -3v12', K, 2.4);

  // ---------- the office tower, after Bryan Hall's at WSU: red brick, tall blind arches, scrolls under a red-lit clock, bracketed cornice
  function tower(cx, base, w, H) {
    const k = w / 100, h = H / k; let q = '', o = ''; for (let j = 0; j * 9 < h; j++) { q += `M-50 ${-j * 9}h100`; for (let i = 0; i < 6; i++) q += `M${-50 + i * 20 + (j % 2) * 10} ${-j * 9}v-9`; }
    o += R(-50, -h, 100, h, '#9c3a2e') + clip(`M-50 ${-h}h100v${h}h-100z`, P(q, 'none', 'stroke="#7a2a22" stroke-width="1.2"')) + R(-50, -h, 100, h, 'none', ink(3.6));
    const top = -h + 122; for (const x of [-30, 0, 30]) { const low = Math.min(-10, top + 200); o += P(`M${x - 11} ${low}V${top}a11 11 0 0 1 22 0V${low}z`, x ? '#83302a' : '#3a1f1c', ink(2.2)) + (x ? [22, 62].filter(d => top + d + 30 < low).map(d => R(x - 3.5, top + d, 7, 28, '#ffd98a', ink(1.6))).join('') : ''); }
    o += at(-9.5, top + 40, .54, T.bell.d(0, 0)) + line(`M-11 ${top + 6}h22`, '#7a5236', 4);
    o += R(-54, -h + 94, 108, 9, '#ead9bd', ink(2.4)) + C(0, -h + 52, 42, '#e0483c', 'opacity=".22"') + R(-50, -h + 4, 100, 90, '#8c332a', ink(2.4)) + P(`M-40 ${-h + 94}q-6 -14 6 -16 12 2 8 10 -6 4 -8 -2M40 ${-h + 94}q6 -14 -6 -16 -12 2 -8 10 6 4 8 -2`, 'none', `stroke="${K}" stroke-width="7" stroke-linecap="round"`) + P(`M-40 ${-h + 94}q-6 -14 6 -16 12 2 8 10 -6 4 -8 -2M40 ${-h + 94}q6 -14 -6 -16 -12 2 -8 10 6 4 8 -2`, 'none', 'stroke="#f3e7cf" stroke-width="3.6" stroke-linecap="round"');
    o += C(0, -h + 52, 33, '#f3e7cf', ink(3)) + C(0, -h + 52, 28, '#fbf3e0', ink(2.2)) + C(0, -h + 52, 28, '#e0483c', 'opacity=".12"') + line([...Array(12)].map((_, i) => { const t = i * Math.PI / 6; return `M${f1(23 * Math.sin(t))} ${f1(-h + 52 - 23 * Math.cos(t))}L${f1(26 * Math.sin(t))} ${f1(-h + 52 - 26 * Math.cos(t))}`; }).join(''), '#8e1f33', 2.4) + line(`M0 ${-h + 52}V${-h + 34}M0 ${-h + 52}l12 8`, K, 3.6) + C(0, -h + 52, 3, K);
    o += R(-60, -h - 8, 120, 13, '#ead9bd', ink(2.6)) + [-50, -25, 0, 25, 50].map(x => P(`M${x - 4.5} ${-h + 5}h9v7l-4.5 5 -4.5 -5z`, '#f3e7cf', ink(1.7))).join('') + P(`M-74 ${-h - 8}L0 ${-h - 48}L74 ${-h - 8}z`, '#a8432f', ink(3.4)) + line(`M-50 ${-h - 14}h100M-32 ${-h - 24}h64M-14 ${-h - 34}h28`, '#83302a', 2.2) + line(`M0 ${-h - 48}v-44`, K, 4) + P(`M1 ${-h - 90}h34l-8 9 8 9h-34z`, '#8e1f33', ink(2.2));
    return at(cx, base, f1(k * 100) / 100, o);
  }
  function thatch(x0, x1, y, h, n, seed) {
    const W = x1 - x0, X = t => f1(x0 + W * t), cx = (x0 + x1) / 2, d = `M${x0} ${y}Q${X(.02)} ${f1(y - h * .42)} ${X(.075)} ${f1(y - h * .52)}Q${X(.15)} ${f1(y - h * .94)} ${X(.29)} ${f1(y - h * .97)}Q${cx} ${f1(y - h * 1.12)} ${X(.71)} ${f1(y - h * .97)}Q${X(.85)} ${f1(y - h * .94)} ${X(.925)} ${f1(y - h * .52)}Q${X(.98)} ${f1(y - h * .42)} ${x1} ${y}Q${X(.965)} ${y + 13} ${X(.935)} ${y - 9}Q${X(.7)} ${y + 5} ${cx} ${y}Q${X(.3)} ${y + 5} ${X(.065)} ${y - 9}Q${X(.035)} ${y + 13} ${x0} ${y}Z`, r = rnd(seed); let s = '';
    for (let i = 0; i < W / 7; i++) { const a = x0 + r() * W, b = y - r() * h; s += `M${f1(a)} ${f1(b)}l${f1((a - cx) / W * 14)} 14`; }
    let rg = `M${X(.3)} ${f1(y - h * .965)}Q${cx} ${f1(y - h * 1.12)} ${X(.7)} ${f1(y - h * .965)}`; const m = Math.max(4, Math.round(W * .4 / 34) * 2); for (let i = 1; i < m; i++) rg += `L${f1(x0 + W * (.7 - .4 * i / m))} ${f1(y - h * (i % 2 ? .76 : .9))}`;
    let o = P(d, '#cf9f48') + clip(d, line(s, '#8a672b', 2.4)) + P(d, 'none', ink(4.6)) + P(rg + 'z', '#b5842c', ink(3)); const dw = Math.min(118, W * .3);
    for (let i = 0; i < n; i++) { const a = x0 + W * (n === 1 ? .5 : .17 + .66 * i / (n - 1)), b = y - h * .2; o += P(`M${f1(a - dw / 2)} ${b}Q${f1(a - dw * .38)} ${f1(b - h * .5)} ${a} ${f1(b - h * .52)}T${f1(a + dw / 2)} ${b}Q${a} ${b - 9} ${f1(a - dw / 2)} ${b}z`, '#dcb05c', ink(3.6)) + R(f1(a - 21), f1(b - h * .37), 42, 30, '#ffd98a', ink(3)) + line(`M${a} ${f1(b - h * .37)}v30M${f1(a - 21)} ${f1(b - h * .37 + 15)}h42`, K, 2.2); }
    return o;
  }

  // ---------- rooms
  const caseH = (c, sh) => { const top = sh.some(s => s.ord === 0 && s.items.length); return c.kind === 'case' ? Math.min(322, 70 + Math.max(2, sh.length) * 42) + 7 + Math.max(top ? 46 : 0, c.style === 'plants' ? 44 : 0) : c.kind === 'piano' ? 214 : c.kind === 'table' ? 150 : 186; };
  const caseW = (c, sh) => c.kind === 'case' ? (Math.max(3, sh.length) > 5 ? 186 : 174) : c.kind === 'piano' ? 200 : c.kind === 'table' && sh.length > 1 ? 168 : c.kind === 'table' || c.kind === 'night' ? 108 : 150;
  const PH = { stove: 330, wingback: 162, couch: 102, window: 274, bed: 124, kidbed: 98, sofabed: 118, lampfloor: 214, plantbig: 118, dogbed: 66, maplebed: 60, rug: 0 };
  const goods = (r, cases, so) => (r.items || []).map(i => { const [t, k] = String(i).split(':'), c = cases[k]; if (t === 'case' && c) { const sh = so(k); return { w: caseW(c, sh), h: caseH(c, sh), d: furniture(c, sh, 5, 0) }; } return PROPS[k] && k !== 'rug' ? { w: PROPS[k].w, h: PH[k] || 200, d: PROPS[k].d(0, 0) } : null; }).filter(Boolean);
  const units = l => l.reduce((a, g) => a + g.w, 0) || 120, fixed = l => 20 + 5 * Math.max(0, l.length - 1), tallest = l => Math.max(0, ...l.map(g => g.h));
  // split one long room's furniture over n lines, as evenly as possible, keeping its order
  const split = (l, n) => { if (n < 2) return [l]; let best = null; const go = (i, left, acc) => { if (left === 1) { const a = [...acc, l.slice(i)], m = Math.max(...a.map(units)); if (!best || m < best.m) best = { m, a }; return; } for (let j = i + 1; j <= l.length - left + 1; j++) go(j, left - 1, [...acc, l.slice(i, j)]); }; go(0, n, []); return best.a; };
  // rooms on one floor -> rows of cells that fit W. S = the size we would like, min = the smallest we accept
  function rows(list, W, S, min, hall, tall) {
    const out = []; let row = []; const need = c => c.hall ? c.min : fixed(c.g), lw = c => Math.max(96, c.r.name.length * (tall ? 7.9 : 9) + 22);
    const scale = cs => { const rs = cs.filter(c => !c.hall); return rs.length ? (W - cs.reduce((a, c) => a + need(c), 0) - 6 * (cs.length - 1)) / rs.reduce((a, c) => a + units(c.g), 0) : S; };
    const close = () => { if (row.length) out.push(row); row = []; };
    const fits = cs => scale(cs) >= min && cs.reduce((a, q) => a + (q.hall ? q.min : lw(q)) + 6, -6) <= W;
    for (const c of list) { const spot = tall && row.length ? [...out, row].find(q => fits([...q, c])) : null; if (spot) { spot.push(c); continue; } if (row.length && !fits([...row, c])) close(); row.push(c); }
    if (hall) { const h = { hall: 1, min: tall ? 118 : 190 }; if (row.length && !fits([...row, h])) close(); row.push(h); }
    close();
    return out.map(cs => {
      const solo = cs.length === 1 && !cs[0].hall; let s = Math.min(S, scale(cs)), lines = null;
      if (solo && scale(cs) < min) { let n = 2; do { lines = split(cs[0].g, n); s = Math.min(S, ...lines.map(l => (W - fixed(l)) / units(l))); } while (s < min && ++n <= Math.min(5, cs[0].g.length)); }
      if (tall && solo && !lines && W - (units(cs[0].g) * s + fixed(cs[0].g)) > 116) cs.push({ hall: 1, stairs: 1, min: 112 });
      const nat = cs.map(c => c.hall ? c.min : Math.max(lw(c), units(c.g) * s + fixed(c.g))), over = nat.reduce((a, b) => a + b, 0) + 6 * (cs.length - 1) - W, tot = nat.reduce((a, b) => a + b, 0); cs.forEach((c, i) => { c.w = nat[i] - over * nat[i] / tot; });
      const hh = (lines || cs.filter(c => !c.hall).map(c => c.g)).map(l => Math.max(lines ? 74 : 0, tallest(l) * s + 13)), door = cs.some(c => c.hall && !c.stairs);
      return { cs, s, lines: lines && lines.map((g, i) => ({ g, h: hh[i] })), h: lines ? hh.reduce((a, b) => a + b, 0) + 11 * (lines.length - 1) : Math.max(door ? 136 : tall ? 112 : 124, ...hh) };
    });
  }
  const put = (l, x, w, fl, s) => { const free = w - 20 - units(l) * s, gap = l.length > 1 ? Math.min(30, free / (l.length - 1)) : 0; let c = x + 10 + (free - gap * (l.length - 1)) / 2; return l.map(g => { const o = at(c, fl, Math.round(s * 1000) / 1000, g.d); c += g.w * s + gap; return o; }).join(''); };
  const plate = (x, w, y, name, n, big) => {
    const lbl = `${n.toLocaleString()} ${n === 1 ? 'book' : 'books'}`, EM = .53, fs = Math.min(big, (w - 16) / (name.length * EM)), nw = name.length * fs * EM, ls = big * .86, lw = lbl.length * ls * .45, one = w > nw + lw + 44, pw = one ? nw + lw + 38 : Math.max(nw, lw) + 18, px = x + (w - pw) / 2, h = one ? 29 : 36;
    return R(f1(px), y, f1(pw), h, '#e2b24e', `rx="4" ${ink(2)}`) + `<text class="pn" x="${f1(one ? px + 13 + nw / 2 : x + w / 2)}" y="${y + (one ? 14.5 : 11.5)}" font-size="${f1(fs)}">${esc(name)}</text><text class="pc2" x="${f1(one ? px + pw - 13 - lw / 2 : x + w / 2)}" y="${y + (one ? 14.5 : 26.5)}" font-size="${f1(ls)}">${lbl}</text>`;
  };
  function cell(c, row, x, y, count, big) {
    const w = c.w, h = row.h, fl = y + h, box = `M${f1(x)} ${f1(y)}h${f1(w)}v${f1(h + 10)}h${f1(-w)}z`, paper = (col, st = 24) => { let d = ''; for (let a = x + 13; a < x + w; a += st) d += `M${f1(a)} ${f1(y)}v${f1(h)}`; return R(f1(x), f1(y), f1(w), f1(h + 10), col) + P(d, 'none', `stroke="${mix(col, .88)}" stroke-width="5"`); }, floor = b => R(f1(x), f1(b), f1(w), 11, '#a8693f') + line(`M${f1(x)} ${f1(b)}h${f1(w)}`, K, 1.8), dark = b => R(f1(x), f1(b - 38), f1(w), 38, mix(wall, .72)) + line(`M${f1(x)} ${f1(b - 38)}h${f1(w)}`, K, 1.5);
    if (c.hall) {
      const col = '#d9c08a', st = c.stairs || w > 176, n = 8, rise = (h - 30) / n, run = c.stairs ? (w - 26) / n : Math.min(17, (w - 106) / n), sx = c.stairs ? 14 : 100; let s = '', o = '';
      if (st) { for (let i = 0; i < n; i++) s += `v${f1(-rise)}h${f1(run)}`; o += P(`M${sx} 0${s}H${f1(w)}V0z`, '#c79a66', ink(2.4)) + P([1, 3, 5, 7].map(i => `M${f1(sx + run * (i + .5))} ${f1(-rise * (i + 1))}v-38`).join(''), 'none', ink(2.6)) + P(`M${f1(sx + run)} ${f1(-rise * 2 - 32)}L${f1(sx + run * 8.2)} ${f1(-rise * 9.2 - 32)}`, 'none', ink(5.4)); }
      if (!c.stairs) { const dx = st ? 14 : w / 2 - 37; o += at(dx, 0, 1, P('M0 0v-88a37 37 0 0 1 74 0v88z', '#6a1f45', ink(3)) + P('M15 -70v-17a22 22 0 0 1 44 0v17z', '#ffd98a', ink(2.2)) + P('M15 -58h44v44h-44z', 'none', ink(2)) + C(64, -44, 3.6, '#e2b24e', ink(1.6)) + C(37, -86, 11, '#3f7a35', ink(1.6)) + [0, 72, 144, 216, 288].map(a => C(f1(37 + 11 * Math.sin(a / 57.3)), f1(-86 - 11 * Math.cos(a / 57.3)), 3.6, '#a3243b', ink(1))).join('')); if (!st && w > 130) o += at(16, 0, .9, pot(REDS[1], 'tulip')) + at(w - 16, 0, .9, pot(PURP[1], 'iris')); }
      return clip(box, paper(col) + at(x, fl, 1, o) + floor(fl)) + P(box, 'none', ink(3));
    }
    const wall = okHex(c.r.wall) ? c.r.wall : '#6a6a5a'; let o = paper(wall);
    if (row.lines) { let b = y; row.lines.forEach((l, i) => { b += l.h; o += dark(b) + floor(b) + put(l.g, x, w, b, row.s); b += 11; if (i < row.lines.length - 1) o += line(`M${f1(x)} ${f1(b)}h${f1(w)}`, K, 1.8) + R(f1(x), f1(b), f1(w), 6, K, 'opacity=".25"'); }); }
    else o += dark(fl) + floor(fl) + put(c.g, x, w, fl, row.s);
    const n = count(c.r);
    return `<a class="rm" href="#room-${esc(c.r.id)}" aria-label="${esc(c.r.name)}, ${n} books">${clip(box, `<g class="in2">${o}${R(f1(x), f1(y), f1(w), 8, K, 'opacity=".25"')}</g>`)}<path class="fr" d="${box}" fill="none" ${ink(3)}/>${plate(x, w, f1(fl + 13), c.r.name, n, big)}</a>`;
  }
  const stack = (rs, x, y, beam, count, big) => { let o = ''; for (const r of rs) { let c = x; for (const q of r.cs) { q.x = c; o += cell(q, r, c, y, count, big); c += q.w + 6; } y += r.h + beam; } return { o, y }; };
  const walls = (x, w, y0, G, rs, y, beam, side) => { let o = R(x, y0, w, G - y0, '#f0e2c4', ink(4)) + R(x, y0, side, G - y0, '#efe0c0', ink(2)) + R(x + w - side, y0, side, G - y0, '#efe0c0', ink(2)); rs.forEach((r, i) => { y += r.h; const last = i === rs.length - 1; o += R(x, y, w, beam + (last ? 0 : 2), last ? '#a89a88' : '#7a5236', ink(2.6)); if (last) { let d = ''; for (let a = x + 40, j = 0; a < x + w; a += 46, j++) d += `M${a} ${y}v${beam}`; o += line(d + `M${x} ${f1(y + beam / 2)}h${w}`, '#8a7c6a', 2); } y += beam; }); return o; };
  const floors = l => [...new Set(l.map(r => r.floor))].sort((a, b) => b - a);
  const chimney = (x, y, w, h) => { let q = ''; for (let j = 0; j * 12 < h; j++) q += `M${x} ${y + j * 12}h${w}M${x + (j % 2 ? w * .3 : w * .65)} ${y + j * 12}v12`; return R(x, y, w, h, '#a8604a') + clip(`M${x} ${y}h${w}v${h}h${-w}z`, line(q, '#7d4434', 1.6)) + R(x, y, w, h, 'none', ink(4)) + R(x - 7, y - 10, w + 14, 15, '#c0775e', ink(3.6)) + line(`M${x + w / 2} ${y - 16}q-14 -14 0 -28t0 -26`, '#fff', 8, 'opacity=".4"'); };
  const helper = (who, x, y, s, txt, fs) => { const w = txt.length * fs * .475 + 20, cx = x + 52 * s; return `<g class="ask" role="button" tabindex="0" data-do="pick" data-who="${who}" aria-label="${txt}">${R(f1(cx - 80 * s), f1(y - 56 * s), f1(160 * s), f1(56 * s + 46), 'transparent')}<ellipse cx="${f1(cx)}" cy="${y + 2}" rx="${f1(70 * s)}" ry="7" fill="${K}" opacity=".22"/>${dogBody(x, y, s, who)}<rect class="lb" x="${f1(cx - w / 2)}" y="${y + 12}" width="${f1(w)}" height="30" rx="4" fill="#2a1608"/><text class="lt" x="${f1(cx)}" y="${y + 27.5}" font-size="${fs}">${txt}</text></g>`; };
  const arrivals = (x, y, s, n, fs) => { const t = 'New arrivals' + (n ? ` (${n})` : ''), w = t.length * fs * .475 + 20, cx = x + 48 * s; return `<a class="ask" href="#shelf-arrivals" aria-label="${t}">${R(f1(cx - 60 * s), f1(y - 62 * s), f1(120 * s), f1(62 * s + 46), 'transparent')}${at(x, y, s, P('M12 -32l8 -24h18l-4 26zM60 -30l4 -26 17 3 -6 25z', '#a83a34', ink(2.6)) + P('M40 -32v-22h16v24z', '#2f6b68', ink(2.6)) + P('M0 -34h96v34H0z', '#b98a5a', ink(2.6)) + line('M0 -23h96M0 -12h96', K, 2.6))}<rect class="lb" x="${f1(cx - w / 2)}" y="${y + 12}" width="${f1(w)}" height="30" rx="4" fill="#2a1608"/><text class="lt" x="${f1(cx)}" y="${y + 27.5}" font-size="${fs}">${t}</text></a>`; };
  const path = pts => { const n = pts.length, y0 = pts[0][1], side = (l, q) => l.slice(1).map((p, i) => { const o = l[i], m = (o[1] + p[1]) / 2; return `C${f1(o[0] + q * o[2] / 2)} ${f1(m)} ${f1(p[0] + q * p[2] / 2)} ${f1(m)} ${f1(p[0] + q * p[2] / 2)} ${p[1]}`; }).join(''), back = [...pts].reverse(), d = `M${f1(pts[0][0] - pts[0][2] / 2)} ${y0}${side(pts, -1)}L${f1(back[0][0] + back[0][2] / 2)} ${back[0][1]}${side(back, 1)}z`, r = rnd(Math.round(y0)); let s = '';
    for (let i = 1; i < n; i++) { const [xa, ya, wa] = pts[i - 1], [xb, yb, wb] = pts[i]; for (let y = ya + 6; y < yb; y += 11) { const t = (y - ya) / (yb - ya), e = t * t * (3 - 2 * t), w = wa + (wb - wa) * e; s += `<ellipse cx="${f1(xa + (xb - xa) * e + (r() - .5) * w * .62)}" cy="${f1(y)}" rx="${f1(8 + r() * 7)}" ry="${f1(4 + r() * 2.5)}" fill="#b8a78c" stroke="#8f8068" stroke-width="1.6"/>`; } }
    return P(d, '#cdbc9c') + clip(d, s) + P(d, 'none', ink(3)); };

  // ---------- the two scenes
  function draw({ house, office, cases, shelvesOf, count, arr, tall }) {
    uid = 0; defs = {}; const mk = l => l.map(r => ({ r, g: goods(r, cases, shelvesOf) })), fl = floors(house), A = [], L = -1600, Q = 5000; let o = '';
    if (!tall) {
      const W = 1500, beam = 52, big = 18, hx = 52, hw = 1090, side = 34, ix = hx + side, iw = hw - side * 2, y0 = 262;
      for (const f of fl) A.push(...rows(mk(house.filter(r => r.floor === f)), iw, .47, .3, f === fl[fl.length - 1]));
      const G = Math.round(A.reduce((a, r) => a + r.h + beam, y0)), H = G + 424, B = floors(office).flatMap(f => rows(mk(office.filter(r => r.floor === f)), 262, .47, .3)), ox = 1186, ow = 290, oh = B.reduce((a, r) => a + r.h + beam, 0), oy = G - oh;
      o += R(L, -400, Q, H + 400, '#9ccbd6') + R(L, 170, Q, 200, '#bfe0dc') + R(L, 360, Q, 400, '#d6ebdc') + cloud(70, 178, .8) + cloud(1010, 96, .8) + cloud(-260, 140, 1.1) + cloud(1640, 170, 1.2);
      o += P(`M${L} ${G - 120}q700 -150 1500 -60t1500 -30 2000 20V${H + 400}H${L}z`, '#a9cd86', ink(3)) + P(`M${L} ${G - 70}q900 -90 1900 -20t3100 -20V${H + 400}H${L}z`, '#8fbf7a', ink(3)) + P(`M${L} ${G - 6}q1500 -16 5000 0V${H + 400}H${L}z`, '#6aa85a', ink(3));
      o += at(16, G + 14, 1.35, lilac()) + at(1165, G - 2, 1.15, lilac()) + at(1496, G + 14, 1.4, lilac()) + at(-170, G + 30, 1.5, lilac()) + at(1700, G + 30, 1.5, lilac());
      if (B.length) { o += tower(ox + ow / 2, oy - 30, 104, 262); o += walls(ox, ow, oy - 8, G, B, oy, beam, 14) + stack(B, ox + 14, oy, beam, count, big).o + thatch(ox - 30, ox + ow + 30, oy + 4, 84, 0, 5); }
      o += chimney(420, 92, 58, 90) + walls(hx, hw, y0 - 12, G, A, y0, beam, side) + stack(A, ix, y0, beam, count, big).o + thatch(hx - 34, hx + hw + 34, y0 + 4, 140, 4, 3);
      const last = A[A.length - 1], hc = last && last.cs.find(c => c.hall), dx = hc ? hc.x + 51 : 700, gx = 1000;
      o += vine(hx + 14, G + 6, y0 - 6, 3, 17) + vine(hx + 2, G + 6, y0 + 60, 8, 12) + vine(hx + hw - 14, G + 6, y0 - 6, 5, 17) + vine(hx + hw - 2, G + 6, y0 + 40, 11, 12) + swag(hx + 20, hx + 250, y0 + 6, 2) + swag(hx + hw - 20, hx + hw - 230, y0 + 6, 6);
      if (B.length) o += vine(ox + 6, G + 6, oy + 2, 14, 11) + vine(ox + ow - 6, G + 6, oy - 4, 17, 12) + vine(ox + ow / 2 + 42, oy - 74, oy - 236, 21, 9, 4) + vine(ox + ow / 2 - 44, oy - 74, oy - 170, 23, 8);
      const by = G + 80, dg = G + 186, op = ox + ow / 2; // flower beds, then the lawn where the dogs sleep
      o += path([[dx, G, 78], [gx, G + 190, 84], [gx, H + 10, 128]]) + (B.length ? path([[op, G, 54], [op + 44, G + 200, 62], [op + 30, H + 10, 100]]) : '');
      o += bed(hx - 10, dx - 50, by, 4) + bed(dx + 50, hx + hw + 8, by, 9) + (B.length ? bed(ox - 8, op - 36, by, 12) + bed(op + 40, ox + ow + 14, by, 15) : '');
      o += `<ellipse cx="640" cy="${dg + 10}" rx="118" ry="22" fill="#5b3b26" ${ink(2.6)}/>` + at(640, dg - 2, 1, birdbath()) + bed(536, 612, dg + 8, 41, .86, 21) + bed(668, 746, dg + 8, 44, .86, 21) + bed(570, 716, dg + 22, 47, .72, 20, ['lavender', 'tulip', 'lavender', 'iris']);
      o += helper('wednesday', 150, dg, 1.2, 'Let Wednesday pick a book', 17) + at(430, dg + 12, 1.15, barrow()) + helper('maple', gx + 122, dg, 1.2, 'Let Maple pick a book', 17) + (arr === null ? at(850, dg + 8, 1.05, skep()) : arrivals(790, dg, 1.15, arr, 17)) + at(1462, dg + 8, 1.05, skep()) + at(64, dg + 14, 1.1, can());
      for (const x of [-420, -170, -10, 384, 640, 1474, 1640, 1900]) o += at(x, H - 78, .94, lilac());
      o += fence(L, gx - 78, H - 74) + fence(gx + 78, op - 24, H - 74) + fence(op + 86, W + 1500, H - 74) + arbor(gx, H - 62, 168, 176, 31);
      o += bed(-700, gx - 84, H - 18, 21, 1.28, 25) + bed(gx + 84, op - 26, H - 18, 26, 1.28, 25) + bed(op + 92, W + 760, H - 18, 29, 1.28, 25) + at(520, G + 122, 1.2, butterfly('#8a5fb8')) + at(330, G + 116, 1, butterfly('#b5304a')) + at(1100, G + 140, 1.1, butterfly('#9468bf'));
      return { W, H, svg: wrap(W, H, o) };
    }
    const W = 390, beam = 50, big = 15.5, hx = 12, hw = 366, side = 18, ix = hx + side, iw = hw - side * 2, y0 = 236;
    for (const f of fl) { const rs = rows(mk(house.filter(r => r.floor === f)), iw, .47, .38, f === fl[fl.length - 1], 1); A.push(...rs); }
    const G = Math.round(A.reduce((a, r) => a + r.h + beam, y0)), B = floors(office).flatMap(f => rows(mk(office.filter(r => r.floor === f)), 250, .47, .3, 0, 0)), oh = B.reduce((a, r) => a + r.h + beam, 0), dogsY = G + 186, tH = Math.max(318, oh + 124), G2 = B.length ? dogsY + 138 + tH : dogsY + 70, oy = G2 - oh, H = G2 + 350;
    o += R(L, -400, Q, H + 400, '#9ccbd6') + R(L, 150, Q, 180, '#bfe0dc') + R(L, 320, Q, 400, '#d6ebdc') + cloud(328, 78, .46) + cloud(-150, 160, 1) + cloud(440, 210, 1.1) + cloud(20, 136, .42);
    o += P(`M${L} ${G - 190}q700 -90 1750 -40t3300 0V${H + 400}H${L}z`, '#a9cd86', ink(3)) + P(`M${L} ${G - 60}q900 -50 1750 -10t3300 0V${H + 400}H${L}z`, '#8fbf7a', ink(3)) + P(`M${L} ${G - 4}h5000V${H + 400}H${L}z`, '#6aa85a', ink(3));
    o += at(-34, G + 8, 1.1, lilac()) + at(424, G + 8, 1.1, lilac()) + at(-180, G + 20, 1.4, lilac()) + at(570, G + 20, 1.4, lilac());
    o += chimney(268, 104, 40, 74) + walls(hx, hw, y0 - 10, G, A, y0, beam, side) + stack(A, ix, y0, beam, count, big).o + thatch(hx - 12, hx + hw + 12, y0 + 4, 112, 2, 3);
    const last = A[A.length - 1], hc = last && last.cs.find(c => c.hall && !c.stairs), dx = hc ? (hc.w > 176 ? hc.x + 51 : hc.x + hc.w / 2) : 195;
    o += vine(hx + 5, G + 4, y0 - 4, 3, 10) + vine(hx, G + 4, y0 + 260, 8, 8) + vine(hx + hw - 5, G + 4, y0 - 4, 5, 10) + vine(hx + hw, G + 4, y0 + 330, 11, 9) + swag(hx + 12, hx + 96, y0 + 6, 2) + swag(hx + hw - 12, hx + hw - 88, y0 + 6, 6);
    const by = G + 78;
    o += path([[dx, G, 62], [196, G + 130, 50], [196, B.length ? G2 - oh - 30 : H + 10, 58]]) + bed(-60, Math.min(dx - 38, 192), by, 4, .98, 24) + bed(dx + 40, 460, by, 9, .98, 24);
    o += helper('wednesday', 58, dogsY, 1.02, 'Let Wednesday pick a book', 14) + helper('maple', 246, dogsY, 1.02, 'Let Maple pick a book', 14);
    if (B.length) { const m = oy - 92; o += at(92, m, .92, birdbath()) + bed(34, 74, m + 6, 41, .7, 19) + bed(112, 158, m + 6, 44, .7, 19) + at(34, m - 34, .9, butterfly('#b5304a')); }
    if (B.length) {
      const ox = 10, ow = 278, tx = 334, tw = 88; o += at(-26, G2 + 6, .95, lilac()) + at(420, G2 + 6, 1, lilac());
      o += tower(tx, G2, tw, tH) + walls(ox, ow, oy - 8, G2, B, oy, beam, 14) + stack(B, ox + 14, oy, beam, count, big).o + thatch(ox - 16, ox + ow + 14, oy + 4, 74, 0, 5);
      o += vine(ox + 6, G2 + 4, oy, 14, 9) + vine(ox + ow - 2, G2 + 4, oy + 4, 17, 9) + vine(tx + 36, G2 + 4, G2 - tH + 130, 21, 8) + vine(tx - 26, G2 + 4, G2 - tH * .5, 23, 7);
      o += path([[ox + ow / 2 + 10, G2, 58], [195, G2 + 150, 62], [195, H + 10, 96]]) + bed(-60, ox + ow / 2 - 26, G2 + 78, 12, .98, 24) + bed(ox + ow / 2 + 48, 450, G2 + 78, 15, .98, 24);
    }
    const y2 = G2 + 166; o += (arr === null ? at(326, y2, .95, birdbath()) : arrivals(284, y2, .98, arr, 14)) + at(92, y2 + 6, .95, barrow()) + at(52, y2 + 66, .78, skep());
    o += at(-22, H - 70, .72, lilac()) + at(424, H - 70, .8, lilac()) + fence(L, 195 - 62, H - 66) + fence(195 + 62, W + 1500, H - 66) + arbor(195, H - 56, 136, 150, 31) + bed(-500, 195 - 66, H - 16, 21, 1.15, 24) + bed(195 + 66, W + 500, H - 16, 26, 1.15, 24) + at(140, G + 112, 1, butterfly('#8a5fb8'));
    return { W, H, svg: wrap(W, H, o) };
  }
  const wrap = (W, H, o) => `<svg class="scene" viewBox="0 0 ${W} ${H}" role="group" aria-label="The house and the economics office. Choose a room."><defs>${Object.values(defs).join('')}</defs>${o}</svg>`;
  return { draw };
})();
