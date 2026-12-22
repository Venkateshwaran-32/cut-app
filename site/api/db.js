const rpc = require('./_rpc');

// Only these ops are reachable from the browser. worker_* and raw kv_* stay server/Mac-side.
const OPS = new Set(['bundle', 'meal_add', 'meal_get', 'meal_update', 'meal_reanalyze', 'meal_delete', 'weigh_set', 'weigh_del',
  'activity_add', 'activity_del', 'checkin_set', 'food_set', 'food_del', 'settings_set']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

module.exports = async (req, res) => {
  if (req.method !== 'POST') return bad(res, 'POST only', 405);
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return bad(res, 'cross-site request refused', 403); } catch (_) { return bad(res, 'bad origin', 403); } }
  const body = req.body && typeof req.body === 'object' ? req.body : null;
  if (!body) return bad(res, 'bad body');
  let op = String(body.op || ''); let data = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {};
  if (!OPS.has(op)) return bad(res, 'unknown op');
  if ('id' in data && !UUID.test(String(data.id))) return bad(res, 'bad id');

  if (op === 'meal_add') {
    const photos = Array.isArray(data.photos) ? data.photos : [];
    if (photos.length > 4) return bad(res, 'max 4 photos');
    for (const p of photos) {
      if (!p || typeof p.full !== 'string' || typeof p.thumb !== 'string') return bad(res, 'bad photo');
      if (p.full.length > 1200000 || p.thumb.length > 120000) return bad(res, 'photo too large', 413);
      if (!p.full.startsWith('/9j/') || !p.thumb.startsWith('/9j/') || !B64.test(p.full) || !B64.test(p.thumb)) return bad(res, 'photo must be JPEG');
    }
    const note = typeof data.note === 'string' ? data.note.trim().slice(0, 600) : null;
    if (!photos.length && !note) return bad(res, 'need a photo or a note');
    const t = data.eaten_at ? new Date(data.eaten_at) : new Date();
    if (isNaN(t) || t > new Date(Date.now() + 5 * 60000) || t < new Date(Date.now() - 400 * 86400000)) return bad(res, 'bad time');
    const pick = (v, set) => (set.includes(v) ? v : null);
    data = { id: data.id, photos: photos.map(p => ({ full: p.full, thumb: p.thumb })), note: note || null, eaten_at: t.toISOString(),
      slot: pick(data.slot, ['breakfast', 'lunch', 'dinner', 'snack', 'drink']), place: pick(data.place, ['home', 'hall', 'hawker', 'restaurant', 'friends', 'other']),
      portion: pick(data.portion, ['S', 'M', 'L']), kind: photos.length ? 'meal' : 'text' };
  }
  if (op === 'meal_update') {
    const p = data.patch && typeof data.patch === 'object' ? data.patch : {};
    const out = {};
    for (const k of ['title', 'note', 'slot', 'place', 'portion']) if (typeof p[k] === 'string') out[k] = p[k].trim().slice(0, 600);
    for (const k of ['kcal', 'protein', 'carbs', 'fat', 'fibre']) if (p[k] !== undefined && p[k] !== null && p[k] !== '') { const n = Number(p[k]); if (!isFinite(n) || n < 0 || n > 20000) return bad(res, 'bad ' + k); out[k] = k === 'kcal' ? Math.round(n) : Math.round(n * 10) / 10; }
    if (Array.isArray(p.tags)) out.tags = p.tags.filter(x => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 20);
    if (p.eaten_at) { const t = new Date(p.eaten_at); if (isNaN(t)) return bad(res, 'bad time'); out.eaten_at = t.toISOString(); }
    data = { id: data.id, patch: out };
  }
  if (op === 'meal_reanalyze') data = { id: data.id, answer: typeof data.answer === 'string' ? data.answer.slice(0, 300) : undefined, note: typeof data.note === 'string' ? data.note.slice(0, 600) : undefined };
  if (op === 'settings_set') {
    const s = data.settings && typeof data.settings === 'object' ? data.settings : null;
    if (!s || JSON.stringify(s).length > 4000) return bad(res, 'bad settings');
    op = 'kv_set'; data = { k: 'settings', v: s };
  }
  for (const k of ['day', 'from', 'to']) if (k in data && !/^\d{4}-\d{2}-\d{2}$/.test(String(data[k]))) return bad(res, 'bad ' + k);
  try { return res.json({ ok: true, data: await rpc(op, data) }); }
  catch (e) { console.error(op, e.message); return bad(res, 'store error, try again', 502); }
};
