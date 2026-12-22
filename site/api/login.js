const crypto = require('crypto');
const rpc = require('./_rpc');

// Global brute-force lockout: 20 wrong passwords in an hour (any IP) blocks all logins until the hour ends.
const MAX_FAILS = 20, WINDOW_MS = 60 * 60 * 1000, K = 'sec/login_fail';
async function lockState() {
  try { const d = await rpc('kv_get', { k: K }); return d && typeof d === 'object' ? d : { count: 0, since: 0 }; }
  catch (_) { return null; }
}
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return res.status(403).json({ error: 'cross-site request refused' }); } catch (_) { return res.status(403).json({ error: 'bad origin' }); } }
  const pw = String((req.body && req.body.password) || '').slice(0, 200);
  const want = process.env.SITE_PASSWORD || '';
  const st = await lockState();
  if (!st) return res.status(503).json({ error: 'login temporarily unavailable' });
  const now = Date.now();
  const inWindow = now - (st.since || 0) < WINDOW_MS;
  if (inWindow && (st.count || 0) >= MAX_FAILS) {
    const mins = Math.ceil((WINDOW_MS - (now - st.since)) / 60000);
    return res.status(429).json({ error: `too many wrong attempts; try again in ${mins} min` });
  }
  const ok = pw.length === want.length && want.length > 0 && crypto.timingSafeEqual(Buffer.from(pw), Buffer.from(want));
  if (!ok) {
    const next = inWindow ? { count: (st.count || 0) + 1, since: st.since } : { count: 1, since: now };
    try { await rpc('kv_set', { k: K, v: next }); } catch (_) {}
    await new Promise(r => setTimeout(r, 800));
    return res.status(401).json({ error: 'wrong password' });
  }
  if (st.count) { try { await rpc('kv_set', { k: K, v: { count: 0, since: 0 } }); } catch (_) {} }
  const token = crypto.createHmac('sha256', process.env.COOKIE_SECRET).update(want).digest('hex');
  res.setHeader('Set-Cookie', `__Host-cut=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}`);
  return res.json({ ok: true });
};
