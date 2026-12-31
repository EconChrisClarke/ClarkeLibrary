// The camera, inside the page: photos of pages and shelves, and book barcodes. Staying in the page matters on a phone,
// where opening the camera app can make the browser throw this page away. Loaded before app.js.
const Isbn = (() => {
  const clean = s => String(s || '').replace(/[^0-9xX]/g, '').toUpperCase(), sum = (d, w) => [...d].reduce((n, c, i) => n + (c === 'X' ? 10 : +c) * w(i), 0);
  const ok = n => /^\d{9}[\dX]$/.test(n) ? sum(n, i => 10 - i) % 11 === 0 : /^97[89]\d{10}$/.test(n) && sum(n, i => i % 2 ? 3 : 1) % 10 === 0;
  const to13 = n => { if (n.length !== 10) return n; const d = '978' + n.slice(0, 9); return d + (10 - sum(d, i => i % 2 ? 3 : 1) % 10) % 10; }, to10 = n => { if (!/^978/.test(n) || n.length !== 13) return ''; const d = n.slice(3, 12), c = (11 - sum(d, i => 10 - i) % 11) % 11; return d + (c === 10 ? 'X' : c); };
  const find = t => { for (const m of String(t || '').matchAll(/ISBN(?:-1[03])?[:\s]*([\dXx][\dXx -]{8,16}[\dXx])/gi)) { const n = clean(m[1]); for (const q of [n.slice(0, 13), n.slice(0, 10)]) if (ok(q)) return q; } return ''; };

  // An EAN-13 bar code read along single lines of a picture. Used where the browser has no reader of its own (iPhones, most computers).
  const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => [...s].map(Number)), G = L.map(p => [...p].reverse()), FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  function digit(r, at, sets) { // the best digit for four bar widths, and how far off it is
    const w = r[at] + r[at + 1] + r[at + 2] + r[at + 3]; let best = null, next = 9; for (const [name, set] of sets) for (let d = 0; d < 10; d++) { let e = 0; for (let k = 0; k < 4; k++) e += Math.abs(r[at + k] * 7 / w - set[d][k]); if (!best || e < best.e) { next = best ? best.e : 9; best = { d, name, e }; } else if (e < next) next = e; } return best.e < 1.9 && next - best.e > .15 ? best : null;
  }
  function runsToCode(r) { // r = widths of runs, starting with a dark one: 3 guard, 24, 5 middle, 24, 3 guard
    for (let s = 0; s + 59 <= r.length; s += 2) {
      let w = 0; for (let k = s; k < s + 59; k++) w += r[k]; const m = w / 95; if (m < 1.1) continue; if ([0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58].some(k => r[s + k] < m * .3 || r[s + k] > m * 2.1)) continue;
      const a = []; let par = '', bad = false; for (let k = 0; k < 6 && !bad; k++) { const q = digit(r, s + 3 + k * 4, [['L', L], ['G', G]]); q ? (a.push(q.d), par += q.name) : bad = true; } for (let k = 0; k < 6 && !bad; k++) { const q = digit(r, s + 32 + k * 4, [['L', L]]); q ? a.push(q.d) : bad = true; } if (bad) continue;
      const f = FIRST.indexOf(par); if (f < 0) continue; const n = [f, ...a]; if (n.reduce((t, d, i) => t + d * (i % 2 ? 3 : 1), 0) % 10 === 0) return n.join('');
    } return '';
  }
  function line(v) { // brightness along a line -> run widths, with edges placed between pixels
    const n = v.length, W = Math.max(12, Math.round(n / 28)), lo = new Float32Array(n), hi = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 255, b = 0; for (let j = Math.max(0, i - W), z = Math.min(n - 1, i + W); j <= z; j++) { if (v[j] < a) a = v[j]; if (v[j] > b) b = v[j]; } lo[i] = a; hi[i] = b; }
    const out = []; let dark = null, from = 0; for (let i = 0; i < n; i++) { const t = (lo[i] + hi[i]) / 2, flat = hi[i] - lo[i] < 24, d = !flat && v[i] < t; if (dark === null) { dark = d; continue; } if (d !== dark) { const p = v[i - 1], q = v[i], x = p === q ? i : i - 1 + Math.min(1, Math.max(0, (t - p) / (q - p))) + .5; out.push([dark, x - from]); from = x; dark = d; } } out.push([dark, n - from]); if (out.length && !out[0][0]) out.shift(); return out.map(q => q[1]);
  }
  function read(img) { // {data, width, height} -> 13 digits or ''
    const { data: p, width: w, height: h } = img, tally = {}; for (const across of [true, false]) { const n = across ? w : h, m = across ? h : w; for (let k = 1; k < 24; k++) { const c = Math.round(m * k / 24), v = new Float32Array(n); for (let i = 0; i < n; i++) { let t = 0; for (let d = -1; d <= 1; d++) { const y = Math.min(m - 1, Math.max(0, c + d)), at = (across ? y * w + i : i * w + y) * 4; t += p[at] * .3 + p[at + 1] * .59 + p[at + 2] * .11; } v[i] = t / 3; } const r = line(v), q = runsToCode(r) || runsToCode((r.length % 2 ? r : r.slice(0, -1)).reverse()); if (q) { tally[q] = (tally[q] || 0) + 1; if (tally[q] > 1) return q; } } } return Object.keys(tally)[0] || '';
  }
  return { clean, ok, to13, to10, find, read };
})();

const Cam = (() => {
  const api = () => !!navigator.mediaDevices?.getUserMedia, touch = matchMedia('(pointer:coarse)').matches; let has = touch && api();
  if (api() && !touch) navigator.mediaDevices.enumerateDevices().then(l => { has = l.some(d => d.kind === 'videoinput'); }, () => { }); // a computer: only if it has a camera
  const box = document.createElement('dialog'); box.id = 'cam'; document.body.append(box); let now = null;

  // one session: the live picture, a hint, and whatever buttons are asked for. Ends with a value, or null when closed
  function session(title, hint, foot, begin) {
    return new Promise(done => {
      box.innerHTML = `<div class="bar"><h2>${title}</h2><button type="button" class="x" data-c="no" aria-label="Close the camera">×</button></div><div class="eye"><video playsinline muted autoplay></video><canvas hidden></canvas><div class="aim" hidden></div></div><p class="hint" role="status">${hint}</p><div class="cf">${foot}</div>`;
      const video = box.querySelector('video'), s = { video, box, hint: t => { box.querySelector('.hint').textContent = t; }, on: (k, f) => { const e = box.querySelector(`[data-c=${k}]`); if (e) e.onclick = f; }, stream: null, over: false, stops: [] };
      const stop = () => { s.stream?.getTracks().forEach(t => t.stop()); s.stream = null; };
      const end = v => { if (s.over) return; s.over = true; now = null; stop(); document.removeEventListener('visibilitychange', back); s.stops.forEach(f => f()); if (box.open) box.close(); box.innerHTML = ''; done(v); }; s.end = end; now = s;
      async function live() {
        try {
          const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } }); if (s.over) return st.getTracks().forEach(t => t.stop()); stop(); s.stream = st; video.srcObject = st; await video.play().catch(() => { });
          const tr = st.getVideoTracks()[0], cap = tr.getCapabilities?.() || {}; if (cap.focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { }); const lamp = box.querySelector('[data-c=lamp]'); if (lamp && cap.torch) { lamp.hidden = false; let lit = false; lamp.onclick = () => { lit = !lit; tr.applyConstraints({ advanced: [{ torch: lit }] }).catch(() => { }); lamp.setAttribute('aria-pressed', lit); }; }
        } catch (e) {
          if (s.over) return; box.classList.add('none'); s.hint(e.name === 'NotAllowedError' ? 'The browser isn’t allowed to use the camera. You can allow it in the browser’s settings for this site, or use one of these.' : 'The camera couldn’t be started. You can use one of these.'); s.blocked?.();
        }
      }
      const back = () => { if (!document.hidden && !s.still && (!s.stream || s.stream.getVideoTracks()[0]?.readyState === 'ended')) live(); else if (!document.hidden) video.play().catch(() => { }); };
      box.classList.remove('none'); box.oncancel = e => { e.preventDefault(); end(null); }; box.onclose = () => end(null); s.on('no', () => end(null)); document.addEventListener('visibilitychange', back); box.showModal(); s.live = live; begin(s); live();
    });
  }
  const frame = (v, w = v.videoWidth, h = v.videoHeight, c = document.createElement('canvas')) => { c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, w, h); return c; };
  const other = (max, app) => `<span class="alt" hidden>${app ? '<label class="btn">Use the camera app<input type="file" accept="image/*" capture="environment" data-file></label>' : ''}<label class="btn">Choose a photo<input type="file" accept="image/*" ${max > 1 ? 'multiple' : ''} data-file></label></span>`;

  // photos: resolves to a list of files, or null
  const photo = ({ max = 1, title = 'Take a photo', hint = 'Hold the page flat and fill the picture with it.' } = {}) => session(title, hint, `<button type="button" class="snap" data-c="snap" aria-label="Take the photo"></button><button type="button" class="quiet" data-c="lamp" hidden>Light</button><span class="keep" hidden><button type="button" data-c="use">Use this photo</button>${max > 1 ? '<button type="button" class="quiet" data-c="more">Keep it and take another</button>' : ''}<button type="button" class="quiet" data-c="redo">Retake</button></span>${other(max, touch)}`, s => {
    const got = [], pic = box.querySelector('canvas'), show = on => { s.still = on; pic.hidden = !on; s.video.hidden = on; box.querySelector('.keep').hidden = !on; box.querySelector('[data-c=snap]').hidden = on; }; let shot = null;
    s.on('snap', () => { if (!s.video.videoWidth) return; frame(s.video, undefined, undefined, pic); show(true); navigator.vibrate?.(20); shot = new Promise(r => pic.toBlob(b => r(new File([b], `photo-${got.length + 1}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', .92)); s.hint(max > 1 && got.length ? `Photo ${got.length + 1}. Sharp and readable?` : 'Sharp and readable?'); });
    s.on('redo', () => { show(false); s.hint(hint); }); s.on('use', async () => { got.push(await shot); s.end(got); }); s.on('more', async () => { got.push(await shot); if (got.length >= max) return s.end(got); show(false); s.hint(`${got.length} taken. ${got.length === max - 1 ? 'One more to go.' : `Up to ${max}.`}`); });
    s.blocked = () => { box.querySelector('[data-c=snap]').hidden = true; box.querySelector('.alt').hidden = false; }; box.querySelectorAll('[data-file]').forEach(e => e.onchange = () => e.files.length && s.end([...got, ...e.files].slice(0, max)));
  });

  // a book's bar code: resolves to an ISBN, or null. ask(blob) = optional: have the printed number read from a picture
  const scan = ask => session('Scan the barcode', 'Hold the barcode on the back cover inside the frame.', `<button type="button" class="quiet" data-c="lamp" hidden>Light</button>${ask ? '<button type="button" class="quiet" data-c="text">No barcode? Read the printed ISBN</button>' : ''}<button type="button" class="quiet" data-c="no2">Type it instead</button>${other(1, touch)}`, s => {
    box.querySelector('.aim').hidden = false; s.on('no2', () => s.end(null)); let timer, busy = false, was = '', odd = 0, own = null; const c = document.createElement('canvas'); s.stops.push(() => clearTimeout(timer));
    const native = (async () => { try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) own = new BarcodeDetector({ formats: ['ean_13'] }); } catch { } })();
    const codes = async src => { if (own) try { return (await own.detect(src)).map(q => q.rawValue); } catch { own = null; } const n = Isbn.read(src.getContext('2d').getImageData(0, 0, src.width, src.height)); return n ? [n] : []; };
    const judge = n => { if (Isbn.ok(n)) { if (n === was || own) { navigator.vibrate?.(40); s.end(n); return true; } was = n; } else if (++odd > 2) s.hint('That barcode is a store price code, not an ISBN. Look for one that starts with 978, sometimes inside the front cover, or type the ISBN.'); return false; };
    const loop = async () => { if (s.over) return; const v = s.video; if (v.videoWidth && !busy && !document.hidden) { const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); frame(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k), c); for (const n of await codes(c)) if (judge(n)) return; } if (!s.over) timer = setTimeout(loop, 110); }; native.then(loop);
    const read = async blob => { if (busy) return; busy = true; s.hint('Reading the number…'); try { const n = Isbn.clean(await ask(blob)); if (s.over) return; if (Isbn.ok(n)) return s.end(n); s.hint('I couldn’t find a complete ISBN there. Move closer and try again, or type it.'); } catch (e) { if (!s.over) s.hint(e?.say || 'The number couldn’t be read just now. You can type it.'); } busy = false; };
    s.on('text', () => { if (s.video.videoWidth) frame(s.video).toBlob(read, 'image/jpeg', .9); });
    s.blocked = () => { box.querySelector('.alt').hidden = false; box.querySelector('.aim').hidden = true; const t = box.querySelector('[data-c=text]'); if (t) t.hidden = true; };
    box.querySelectorAll('[data-file]').forEach(e => e.onchange = async () => { const f = e.files[0]; e.value = ''; if (!f) return; try { const im = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1800 / Math.max(im.width, im.height)); await native; for (const n of await codes(frame(im, Math.round(im.width * k), Math.round(im.height * k)))) if (Isbn.ok(n)) return s.end(n); if (ask) return read(f); s.hint('No ISBN barcode in that photo. Try a closer one, or type the number.'); } catch { s.hint('That photo couldn’t be opened.'); } });
  });
  return { photo, scan, get has() { return has; }, get open() { return box.open; }, close: () => now?.end(null) };
})();
