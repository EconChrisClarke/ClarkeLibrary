// Optional: reading title pages with Claude, using the family's own API key (kept encrypted, see store.js).
const AI = (key => {
  const URL_ = 'https://api.anthropic.com/v1/messages', MODEL = 'claude-sonnet-5-6';
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  async function call(body, signal) {
    let r; try { r = await fetch(URL_, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) }); } catch (e) { throw { code: e.name === 'AbortError' ? 'cancelled' : 'offline' }; }
    const j = await r.json().catch(() => ({})); if (r.ok) return j; const m = j.error?.message || '';
    throw { code: r.status === 401 || r.status === 403 ? 'bad_key' : /credit|billing/i.test(m) ? 'no_credit' : r.status === 429 || r.status === 529 ? 'rate_limited' : /image/i.test(m) ? 'image_rejected' : 'failed', message: m };
  }
  async function json(prompt, o = {}) {
    const content = []; for (const b of o.images || []) content.push({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await b64(b) } }); content.push({ type: 'text', text: prompt });
    const messages = [{ role: 'user', content }], body = { model: MODEL, max_tokens: 16000, messages }; if (o.webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }];
    let j; for (let i = 0; i < 4; i++) { j = await call(body, o.signal); if (j.stop_reason !== 'pause_turn') break; messages.push({ role: 'assistant', content: j.content }); }
    if (j.stop_reason === 'refusal') throw { code: 'refused' }; const t = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''), a = t.indexOf('{'), z = t.lastIndexOf('}'); try { return JSON.parse(t.slice(a, z + 1)); } catch { throw { code: 'invalid_json' }; }
  }
  return { json, test: () => call({ model: MODEL, max_tokens: 2000, messages: [{ role: 'user', content: 'Reply with the word ready.' }] }) };
});
