// CUT app shell cache: lets the home-screen app open with no signal so a photo can be queued.
// Network first, cache only as a fallback, so a new deploy is never hidden by an old copy.
const C = 'cut-shell-v1', SHELL = ['/', '/app.js', '/style.css', '/icon-180.png', '/manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u => fetch(u, { credentials: 'same-origin' }).then(r => (r.ok && !r.redirected) ? c.put(u, r) : null).catch(() => null))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = r.mode === 'navigate' ? '/' : u.pathname;
  if (!SHELL.includes(key)) return;
  e.respondWith((async () => {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(r, { signal: ctl.signal }); clearTimeout(t);
      if (res.ok && !res.redirected && res.type === 'basic') (await caches.open(C)).put(key, res.clone());
      return res;
    } catch (err) {
      const hit = await caches.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
