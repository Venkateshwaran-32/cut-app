'use strict';
/* CUT: food photo log. One job on the home screen: snap, done. Everything else is optional. */
const TZ = 'Asia/Singapore';
const $ = (s, r = document) => r.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs); addKids(el, kids); return el;
}
function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in (attrs || {})) { if (k === 'on') { for (const e in attrs.on) el.addEventListener(e, attrs.on[e]); } else if (attrs[k] != null) el.setAttribute(k, attrs[k]); }
  addKids(el, kids); return el;
}
function setAttrs(el, attrs) {
  for (const k in (attrs || {})) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'on') { for (const e in v) el.addEventListener(e, v[e]); }
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
function addKids(el, kids) {
  for (const k of kids.flat(Infinity)) { if (k == null || k === false || k === '') continue; el.append(k.nodeType ? k : document.createTextNode(String(k))); }
}

/* ---------- time ---------- */
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const sgDay = (d = new Date()) => dayFmt.format(new Date(d));
const sgHM = d => hmFmt.format(new Date(d));
const sgMin = d => { const [a, b] = sgHM(d).split(':').map(Number); return (a % 24) * 60 + b; };
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = day => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(day + 'T12:00:00Z').getUTCDay()];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDay = day => `${+day.slice(8)} ${MON[+day.slice(5, 7) - 1]}`;
function niceDay(day) { const t = sgDay(); if (day === t) return 'Today'; if (day === addDays(t, -1)) return 'Yesterday'; return `${dow(day)} ${shortDay(day)}`; }
function ago(ts) { const s = (Date.now() - new Date(ts).getTime()) / 1000; if (!isFinite(s)) return 'never'; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
const hm2min = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
const num = (n, d = 0) => (n == null || !isFinite(n)) ? '–' : Number(n).toLocaleString('en-SG', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

/* ---------- state ---------- */
const DEF = { kcal_target: 1800, protein_target_g: null, window_start: '13:00', window_end: '19:00', tdee_est: 2900 };
const S = {
  data: null, err: null, tab: 'snap', range: 35, queue: [], busy: false, trendDays: 14, trendTab: 'food', ringPrev: {},
  f: { range: '7', q: '', slot: [], place: [], status: [], conf: [], band: [], win: [], tags: [], flags: [], sort: 'new', day: null, open: false },
};
const settings = () => Object.assign({}, DEF, (S.data && S.data.settings) || {});
const latestWeight = () => { const w = ((S.data && S.data.weighins) || []).filter(x => x.kg != null); return w.length ? Number(w[w.length - 1].kg) : (settings().weight_kg || null); };
function proteinTarget() { const s = settings(); if (s.protein_target_g) return Number(s.protein_target_g); const w = latestWeight(); return w ? Math.round(w * 1.8 / 5) * 5 : null; }
const meals = () => (S.data && S.data.meals) || [];
const counted = m => m.kcal != null && (m.status === 'done' || m.status === 'needs_info');
function totals(list) {
  const t = { kcal: 0, low: 0, high: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, n: 0, waiting: 0 };
  for (const m of list) {
    if (!counted(m)) { if (m.status === 'pending') t.waiting++; continue; }
    t.n++; t.kcal += +m.kcal || 0; t.low += +(m.kcal_low ?? m.kcal) || 0; t.high += +(m.kcal_high ?? m.kcal) || 0;
    t.protein += +m.protein || 0; t.carbs += +m.carbs || 0; t.fat += +m.fat || 0; t.fibre += +m.fibre || 0;
  }
  return t;
}
const notFood = m => (m.tags || []).includes('not-food');
function outOfWindow(m) { if (notFood(m)) return false; const s = settings(); const a = hm2min(s.window_start), b = hm2min(s.window_end); if (a == null || b == null) return false; const t = sgMin(m.eaten_at); return t < a - 30 || t > b + 45; }
function autoSlot(d = new Date()) { const t = sgMin(d); if (t < 660) return 'breakfast'; if (t < 930) return 'lunch'; if (t < 1050) return 'snack'; if (t < 1290) return 'dinner'; return 'snack'; }

/* ---------- api ---------- */
async function api(op, data, timeout = 30000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), timeout);
  try {
    const r = await fetch('/api/db', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, data: data || {} }), signal: c.signal, credentials: 'same-origin' });
    if (r.status === 401) { location.href = '/login.html'; throw new Error('Signed out'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
    return j.data;
  } catch (e) { if (e.name === 'AbortError') throw new Error('Timed out'); throw e; }
  finally { clearTimeout(t); }
}
let loading = null;
function refresh(silent) {
  if (loading) return loading;
  const to = addDays(sgDay(), 1), from = addDays(sgDay(), -S.range);
  loading = api('bundle', { from, to }).then(d => { S.data = d; S.err = null; }).catch(e => { S.err = e.message; if (!silent) toast('Could not load: ' + e.message); })
    .finally(() => { loading = null; render(); });
  return loading;
}
async function act(fn, okMsg) {
  if (S.busy) return false; S.busy = true;
  try { await fn(); if (okMsg) toast(okMsg); await refresh(true); return true; }
  catch (e) { toast(e.message || 'Failed'); return false; }
  finally { S.busy = false; }
}

/* ---------- toast + sheet ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
let sheetOpen = false;
function openSheet(title, body) {
  const box = $('#sheet'); box.replaceChildren();
  const inner = h('div', { class: 'sheet-in', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-h' }, h('h2', null, title), h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: closeSheet } }, 'Close')),
    h('div', { class: 'sheet-b' }, body));
  box.append(inner); box.hidden = false; document.body.classList.add('lock');
  if (!sheetOpen) { sheetOpen = true; history.pushState({ sheet: 1 }, ''); }
  inner.scrollTop = 0;
}
function closeSheet() { if (sheetOpen) history.back(); }
function hideSheet() { sheetOpen = false; const box = $('#sheet'); box.hidden = true; box.replaceChildren(); document.body.classList.remove('lock'); render(); }
window.addEventListener('popstate', () => { if (sheetOpen) hideSheet(); else route(); });
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen) closeSheet(); });

/* ---------- upload queue (survives reloads and bad signal) ---------- */
const idb = {
  db: null,
  open() { return new Promise(res => { try { const r = indexedDB.open('cut', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'id' }); r.onsuccess = () => { idb.db = r.result; res(); }; r.onerror = () => res(); } catch (_) { res(); } }); },
  tx(mode, fn) { return new Promise(res => { if (!idb.db) return res(null); try { const t = idb.db.transaction('q', mode); const rq = fn(t.objectStore('q')); t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => res(null); } catch (_) { res(null); } }); },
  all() { return idb.tx('readonly', s => s.getAll()).then(x => x || []); },
  put(v) { return idb.tx('readwrite', s => s.put(v)); },
  del(id) { return idb.tx('readwrite', s => s.delete(id)); },
};
async function loadBitmap(file) {
  if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { /* fall through */ } }
  return await new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; });
}
function toJpeg(src, max, q) {
  const w = src.width || src.naturalWidth, hh = src.height || src.naturalHeight; if (!w || !hh) throw new Error('decode');
  const k = Math.min(1, max / Math.max(w, hh)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  const out = c.toDataURL('image/jpeg', q).split(',')[1] || ''; if (!out.startsWith('/9j/')) throw new Error('decode'); return out;
}
async function prepPhoto(file, max = 1280, q = 0.8) { // a label photo is sent larger so its small print stays readable
  const bmp = await loadBitmap(file);
  let full = toJpeg(bmp, max, q);
  if (max > 1280 && full.length > 1100000) full = toJpeg(bmp, 1280, 0.8);
  if (full.length > 1100000) full = toJpeg(bmp, 1280, 0.6);
  if (full.length > 1100000) full = toJpeg(bmp, 960, 0.6);
  const thumb = toJpeg(bmp, 360, 0.6);
  if (bmp.close) bmp.close();
  return { full, thumb };
}
async function exifTime(file) { // capture time written by the camera, so a gallery photo is logged when it was taken
  try {
    const buf = new DataView(await file.slice(0, 262144).arrayBuffer()); if (buf.getUint16(0) !== 0xFFD8) return null;
    let o = 2;
    while (o + 10 < buf.byteLength) {
      const mk = buf.getUint16(o), len = buf.getUint16(o + 2); if ((mk & 0xFF00) !== 0xFF00) return null;
      if (mk === 0xFFE1 && buf.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = buf.getUint16(t) === 0x4949, u16 = p => buf.getUint16(p, le), u32 = p => buf.getUint32(p, le);
        const find = (ifd, tag) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return e; } return null; };
        const ifd0 = t + u32(t + 4), ex = find(ifd0, 0x8769); let e = null;
        if (ex) { const sub = t + u32(ex + 8); e = find(sub, 0x9003) || find(sub, 0x9004); }
        if (!e) e = find(ifd0, 0x0132); if (!e) return null;
        const p = t + u32(e + 8); let str = ''; for (let i = 0; i < 19; i++) str += String.fromCharCode(buf.getUint8(p + i));
        const m = str.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/); if (!m) return null;
        const d = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); return isNaN(d) ? null : d;
      }
      o += 2 + len;
    }
  } catch (_) { /* no usable EXIF */ }
  return null;
}
async function addFiles(fileList, fromGallery) {
  const files = [...(fileList || [])].filter(f => f && (f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || ''))).slice(0, 4);
  if (!files.length) return;
  toast(files.length > 1 ? 'Preparing photos…' : 'Preparing photo…');
  const photos = [];
  for (const f of files) { try { photos.push(await prepPhoto(f)); } catch (_) { /* skip unreadable */ } }
  if (!photos.length) { toast('Could not read that image. Try the camera button.'); return; }
  let now = new Date();
  if (fromGallery) { const t = await exifTime(files[0]), age = t ? now - t : 0; if (t && age > 10 * 60000 && age < 7 * 86400000) { now = t; toast(`Logged at ${sgHM(t.toISOString())}, when the photo was taken.`); } }
  await enqueue({ id: uuid(), photos, eaten_at: now.toISOString(), slot: autoSlot(now), note: null });
}
async function enqueue(item) {
  item.state = 'queued'; item.tries = 0; S.queue.push(item); await idb.put(item); render(); pump();
  if (S.tab !== 'snap') { location.hash = '#snap'; }
}
let pumping = false, pumpT;
async function pump() {
  if (pumping) return; pumping = true; clearTimeout(pumpT);
  try {
    for (const it of [...S.queue]) {
      if (it.state === 'sending') continue;
      it.state = 'sending'; render();
      try {
        await api('meal_add', { id: it.id, photos: it.photos, eaten_at: it.eaten_at, slot: it.slot, note: it.note }, 90000);
        S.queue = S.queue.filter(x => x.id !== it.id); await idb.del(it.id);
        toast('Logged. Analysis lands in a few minutes.');
        await refresh(true);
      } catch (e) {
        it.tries++; it.state = 'error'; it.err = e.message; await idb.put(Object.assign({}, it, { state: 'queued' })); render();
        if (/too large|must be JPEG|bad /i.test(e.message)) continue; // will not succeed on retry; user can discard
        break;
      }
    }
  } finally {
    pumping = false;
    if (S.queue.some(x => x.state === 'error' && !/too large|must be JPEG|bad /i.test(x.err || ''))) pumpT = setTimeout(() => { S.queue.forEach(x => { if (x.state === 'error') x.state = 'queued'; }); pump(); }, Math.min(60000, 5000 * Math.max(1, S.queue[0] ? S.queue[0].tries : 1)));
  }
}
window.addEventListener('online', () => { S.queue.forEach(x => { if (x.state === 'error') x.state = 'queued'; }); pump(); });
$('#camIn').addEventListener('change', e => { const f = e.target.files; addFiles(f).finally(() => { e.target.value = ''; }); });
$('#galIn').addEventListener('change', e => { const f = e.target.files; addFiles(f, true).finally(() => { e.target.value = ''; }); });

/* ---------- shared bits ---------- */
function camIcon() { return sv('svg', { class: 'cam', viewBox: '0 0 24 24', width: 28, height: 28, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, sv('path', { d: 'M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z' }), sv('circle', { cx: 12, cy: 13.2, r: 3.6 })); }
const chip = (txt, cls) => h('span', { class: 'px-chip ' + (cls || '') }, txt);
const TAGC = { fried: 't', 'deep-fried': 't', 'sugary-drink': 't', sweet: 't', oily: 't', 'ultra-processed': 't', alcohol: 't', 'rice-heavy': 'o', 'refined-carb': 'o', 'low-protein': 'o', 'low-veg': 'o', 'high-protein': 'm', 'veg-rich': 'm', 'high-fibre': 'm', clean: 'm', legume: 'm', 'whole-grain': 'm', fruit: 'm' };
function thumbEl(m) {
  const id = m.photos && m.photos[0];
  if (!id) return h('div', { class: 'thumb ph', 'aria-hidden': 'true' }, 'Aa');
  return h('img', { class: 'thumb', src: `/api/photo?id=${id}&t=1`, alt: '', loading: 'lazy', decoding: 'async' });
}
/* ---------- drinks: a photo cannot show volume, so he sets it with a slider ---------- */
const ML_RE = /(\d+(?:\.\d+)?)\s?ml\b/i, VOL_QUICK = [150, 250, 400, 500, 700];
const VOL = { base: {}, keep: new Set(), probe: {}, want: {}, saving: {}, drag: false, t: 0 };
function volOf(m) { // { ml, by } when the entry is one drink and nothing else; by = 'you' once he has set or confirmed the amount
  if (!m || m.status !== 'done' || m.kcal == null || notFood(m) || !(m.tags || []).includes('drink')) return null;
  const a = m.analysis || VOL.probe[m.id] || null, items = a && Array.isArray(a.items) ? a.items : null, liq = a && a.liquid && +a.liquid.ml > 0 ? a.liquid : null;
  if (items && items.length > 1 && !liq) return null; // a drink next to food: no single volume to slide
  const set = /^\s*(\d{2,4})\s*ml\s*$/i.exec(m.portion || ''), t = ML_RE.exec(m.title || '');
  const ml = Math.round(set ? +set[1] : t ? +t[1] : liq ? +liq.ml : items && items.length === 1 ? +items[0].grams || 0 : 0);
  return ml >= 10 && ml <= 2000 ? { ml, by: set ? 'you' : 'guess' } : null;
}
function probeDrink(m) { // older entries keep the volume only inside the analysis, which the list does not carry
  if (VOL.probe[m.id] !== undefined) return; VOL.probe[m.id] = null;
  api('meal_get', { id: m.id }).then(f => { VOL.probe[m.id] = (f && f.analysis) || {}; render(); }).catch(() => { VOL.probe[m.id] = {}; });
}
function volBase(m, v) { // numbers the drink had when this session first saw it; every slide scales from these, so repeated changes do not drift
  let b = VOL.base[m.id];
  if (!b || b.at.ml !== v.ml || b.at.kcal !== +m.kcal) b = VOL.base[m.id] = { ml: v.ml, kcal: +m.kcal || 0, protein: +m.protein || 0, carbs: +m.carbs || 0, fat: +m.fat || 0, fibre: +m.fibre || 0, at: { ml: v.ml, kcal: +m.kcal } };
  return b;
}
function volAt(b, ml) { const r = ml / b.ml, r1 = x => Math.round(x * r * 10) / 10; return { kcal: Math.round(b.kcal * r), protein: r1(b.protein), carbs: r1(b.carbs), fat: r1(b.fat), fibre: r1(b.fibre) }; }
function volTitle(title, ml) { const t = title || 'Drink'; return (ML_RE.test(t) ? t.replace(ML_RE, ml + ' ml') : t.slice(0, 68) + ', ' + ml + ' ml').slice(0, 80); }
async function saveVolume(m, ml) { // latest value wins; a save already in flight is followed by one more with the newest number
  VOL.want[m.id] = ml; if (VOL.saving[m.id]) return false; VOL.saving[m.id] = true;
  let ok = false;
  try {
    while (VOL.want[m.id] != null) {
      const x = VOL.want[m.id]; VOL.want[m.id] = null;
      const b = VOL.base[m.id], n = volAt(b, x), changed = x !== b.at.ml, patch = { portion: x + ' ml' };
      if (changed) Object.assign(patch, { title: volTitle(m.title, x), kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat, fibre: n.fibre });
      await api('meal_update', { id: m.id, patch });
      b.at = { ml: x, kcal: changed ? n.kcal : b.at.kcal };
      toast(changed ? `Saved: ${num(x)} ml, ${num(n.kcal)} kcal.` : `${num(x)} ml confirmed.`);
    }
    VOL.keep.add(m.id); ok = true;
  } catch (e) { VOL.want[m.id] = null; toast(e.message || 'Could not save the amount.'); }
  finally { VOL.saving[m.id] = false; await refresh(true); }
  return ok;
}
function volumeBox(m, onSaved) {
  const v = volOf(m); if (!v) return null;
  const b = volBase(m, v), min = 50, step = 25;
  let ml = v.ml, max = Math.min(2000, Math.max(1000, Math.ceil(v.ml / 250) * 250)); // the track stops at 1 litre unless this drink is already bigger
  const range = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': 'Amount in millilitres' });
  const read = h('button', { class: 'vol-read', type: 'button', title: 'Tap to type an exact amount' });
  const ends = h('div', { class: 'vol-ends', 'aria-hidden': 'true' });
  const quick = VOL_QUICK.map(q => h('button', { class: 'px-chip', type: 'button', 'aria-label': q + ' millilitres', on: { click: () => { set(q); commit(); } } }, String(q)));
  const yes = v.by === 'you' ? null : h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => commit() } });
  const paint = () => {
    const n = volAt(b, ml);
    read.replaceChildren(h('b', null, num(ml) + ' ml'), h('span', null, `${num(n.kcal)} kcal · ${num(n.protein)} g protein`), h('u', null, 'type it'));
    range.style.setProperty('--p', Math.max(0, Math.min(100, (ml - min) / (max - min) * 100)) + '%');
    ends.replaceChildren(h('span', null, min + ' ml'), h('span', null, num(max) + ' ml'));
    quick.forEach((q, i) => q.classList.toggle('on', VOL_QUICK[i] === ml));
    if (yes) yes.textContent = `${num(ml)} ml is right`;
  };
  const set = x => { ml = Math.max(10, Math.min(2000, Math.round(x))); if (ml > max) { max = Math.min(2000, Math.ceil(ml / 250) * 250); range.max = String(max); } range.value = String(Math.max(min, ml)); paint(); };
  const commit = async () => { const ok = await saveVolume(m, ml); if (ok && onSaved) onSaved(); };
  range.value = String(Math.max(min, ml)); // an off-step guess such as 260 stays 260 until he moves the thumb
  range.addEventListener('input', () => { VOL.drag = true; VOL.t = Date.now(); ml = +range.value; paint(); });
  range.addEventListener('change', () => { VOL.drag = false; ml = +range.value; paint(); commit(); });
  for (const ev of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur']) range.addEventListener(ev, () => { setTimeout(() => { VOL.drag = false; }, 400); });
  const box = h('div', { class: 'vol-top' }, read);
  read.addEventListener('click', () => { // exact amounts the 25 ml steps cannot reach: 260, 330, 946
    const inp = h('input', { type: 'number', inputmode: 'numeric', min: '10', max: '2000', step: '1', value: String(ml), 'aria-label': 'Exact amount in millilitres' });
    const typed = h('label', { class: 'vol-type' }, inp, h('span', null, 'ml'));
    let closed = false;
    const close = save => { if (closed) return; closed = true; const x = Math.round(+inp.value); if (typed.isConnected) box.replaceChild(read, typed);
      if (!save || inp.value === '') return; if (!(x >= 10 && x <= 2000)) { toast('Between 10 and 2,000 ml.'); return; } if (x !== ml) { set(x); commit(); } };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); close(true); } else if (e.key === 'Escape') close(false); });
    inp.addEventListener('blur', () => close(true));
    box.replaceChild(typed, read); inp.focus(); inp.select();
  });
  paint();
  return h('div', { class: 'vol', on: { click: e => e.stopPropagation(), keydown: e => e.stopPropagation() } },
    h('p', { class: 'vol-h' }, v.by === 'you' ? 'Amount' : 'How much was it? A photo cannot show the volume.'),
    box, h('div', { class: 'vol-quick', role: 'group', 'aria-label': 'Common amounts in millilitres' }, quick), range, ends, yes);
}
function runningLine(m) { // worked out live from the log, so it stays right when another meal is edited or deleted
  const t = Date.parse(m.eaten_at), list = meals().filter(x => x.day === m.day && counted(x) && !notFood(x) && Date.parse(x.eaten_at) <= t);
  return `After this: ${num(list.reduce((a, x) => a + (+x.kcal || 0), 0))} of ${num(settings().kcal_target)} kcal · ${num(list.reduce((a, x) => a + (+x.protein || 0), 0))} g protein`;
}

/* ---------- label photo on a meal that is already logged ---------- */
async function photoB64(id, thumb) {
  const r = await fetch(`/api/photo?id=${id}${thumb ? '&t=1' : ''}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error('Could not load the earlier photo');
  const buf = new Uint8Array(await r.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
  const b64 = btoa(bin); if (!b64.startsWith('/9j/')) throw new Error('Could not read the earlier photo'); return b64;
}
async function relogWithLabels(m, labels, patch) {
  // The store has no "add a photo to this meal" operation yet, so the entry is logged again (same time, its own photos first, the label after) and the old copy removed.
  // The new copy goes in first: if anything fails half-way nothing is lost, at worst the entry shows twice.
  const photos = [];
  for (const pid of (m.photos || [])) photos.push({ full: await photoB64(pid, false), thumb: await photoB64(pid, true) });
  const id = uuid(), portion = patch.portion || m.portion || null;
  await api('meal_add', { id, photos: photos.concat(labels), eaten_at: m.eaten_at, slot: patch.slot || m.slot, place: patch.place || m.place, portion, note: patch.note || m.note || null }, 120000);
  try {
    if (portion && !/^[SML]$/.test(portion)) await api('meal_update', { id, patch: { portion } }); // a slider volume such as "400 ml"
    if (m.answer || (portion && !/^[SML]$/.test(portion))) await api('meal_reanalyze', { id, answer: m.answer || undefined });
  } catch (_) { /* the entry is in; the analyser simply has a little less to go on */ }
  try { await api('meal_delete', { id: m.id }); } catch (_) { throw new Error('Label added, but the old copy is still in the log. Delete it by hand.'); }
}

function mealCard(m) {
  const pending = m.status === 'pending', failed = m.status === 'failed';
  const title = m.title || (pending ? 'Analysing…' : failed ? 'Analysis failed' : (m.note || 'Meal'));
  const kc = counted(m) ? h('div', { class: 'meal-n' }, h('b', null, num(m.kcal)), ' kcal', notFood(m) ? null : h('span', null, ' · ' + num(m.protein) + ' g protein')) : null;
  const meta = [sgHM(m.eaten_at), m.slot, m.place].filter(Boolean).join(' · ');
  const chips = [];

  if (outOfWindow(m)) chips.push(chip('outside window', 't'));
  for (const t of (m.tags || []).filter(t => t !== 'not-food' || true).slice(0, 2)) chips.push(chip(t, TAGC[t] || ''));
  const vol = volOf(m), volBox = !!vol && (vol.by !== 'you' || VOL.keep.has(m.id));
  if (!vol && m.status === 'done' && m.kcal != null && !notFood(m) && (m.tags || []).includes('drink') && !m.portion && !ML_RE.test(m.title || '')) probeDrink(m);
  if (vol && !volBox && !ML_RE.test(m.title || '')) chips.unshift(chip(vol.ml + ' ml', 's'));
  if (m.edited) chips.push(chip('edited', 'g'));
  if (m.confidence === 'low' && counted(m) && !notFood(m) && !m.edited) chips.push(chip('rough guess', 'b'));
  const card = h('div', { class: 'px-card meal', role: 'button', tabindex: '0', 'aria-label': title + ', open details', on: { click: () => openMeal(m.id), keydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMeal(m.id); } } } },
    thumbEl(m),
    h('div', null,
      h('div', { class: 'meal-t' }, pending ? h('span', { class: 'pulse', 'aria-hidden': 'true' }) : null, title), kc,
      h('div', { class: 'meal-m' }, meta, pending ? ' · in the queue' : ''),
      chips.length ? h('div', { class: 'chips' }, chips.slice(0, 3)) : null),
    m.status === 'done' && counted(m) && !notFood(m) ? h('p', { class: 'meal-v' }, h('b', { class: 'meal-run' }, runningLine(m)), m.verdict && !m.edited ? m.verdict : null) : null);
  if (m.status === 'needs_info' && m.question && m.question.text) {
    const opts = (m.question.options || []).slice(0, 4);
    const send = a => act(() => api('meal_reanalyze', { id: m.id, answer: a }), 'Got it. Re-checking.');
    const other = h('button', { class: 'px-btn sm ghost other', type: 'button' }, 'Something else');
    const seg = h('div', { class: 'seg' }, opts.map(o => h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => send(String(o)) } }, String(o))), other);
    other.addEventListener('click', () => { // none of the options fit (e.g. it was pomegranate juice): type what it really is
      const inp = h('input', { type: 'text', maxlength: '120', enterkeyhint: 'send', placeholder: 'What it actually is, e.g. pomegranate juice', 'aria-label': 'What it actually is' });
      const go = h('button', { class: 'px-btn sm butter', type: 'button' }, 'Send');
      const submit = () => { const t = inp.value.trim(); if (t.length < 2) { toast('Type what it is first.'); inp.focus(); return; } send('None of the options. It is: ' + t); };
      go.addEventListener('click', submit);
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      seg.replaceChild(h('div', { class: 'ask-other' }, inp, go), other); inp.focus();
    });
    card.append(h('div', { class: 'ask', on: { click: e => e.stopPropagation() } }, h('p', null, m.question.text), seg));
  }
  if (failed) card.append(h('div', { class: 'ask', on: { click: e => e.stopPropagation() } }, h('p', null, 'The analyser could not read this one.'),
    h('div', { class: 'seg' }, h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => act(() => api('meal_reanalyze', { id: m.id }), 'Back in the queue.') } }, 'Try again'))));
  if (volBox) card.append(volumeBox(m));
  return card;
}
function queueCard(it) {
  const src = it.photos && it.photos[0] ? 'data:image/jpeg;base64,' + it.photos[0].thumb : null;
  const fatal = /too large|must be JPEG|bad /i.test(it.err || '');
  return h('div', { class: 'px-card meal', style: 'cursor:default' },
    src ? h('img', { class: 'thumb', src, alt: '' }) : h('div', { class: 'thumb ph' }, 'Aa'),
    h('div', null,
      h('div', { class: 'meal-h' }, h('span', { class: 'meal-t' }, h('span', { class: 'pulse', 'aria-hidden': 'true' }), it.state === 'error' ? (fatal ? 'Could not upload' : 'Waiting for signal') : 'Uploading…')),
      h('div', { class: 'meal-m' }, sgHM(it.eaten_at), it.state === 'error' ? (fatal ? ' · ' + it.err : ' · saved on this phone, retrying by itself') : ''),
      it.state === 'error' ? h('div', { class: 'seg' },
        fatal ? null : h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => { it.state = 'queued'; pump(); } } }, 'Retry now'),
        h('button', { class: 'px-btn sm ghost', type: 'button', on: { click: async () => { S.queue = S.queue.filter(x => x.id !== it.id); await idb.del(it.id); render(); } } }, 'Discard')) : null));
}
function barRow(label, val, target, cls, unit) {
  const pct = target ? Math.max(0, Math.min(100, val / target * 100)) : 0;
  return h('div', null, h('div', { class: 'barlab' }, h('span', null, label), h('span', null, h('b', null, num(val)), target ? ` / ${num(target)} ${unit}` : ` ${unit}`)),
    h('div', { class: 'bar ' + (cls || '') + (target && val > target * 1.05 && cls !== 'p' ? ' over' : '') }, h('i', { style: `width:${pct}%` })));
}

/* ---------- SNAP ---------- */

/* ---------- BURN + DEFICIT MODEL ---------- */
// Resting burn: Mifflin-St Jeor when height is known, Katch-McArdle when body fat is known, averaged when both are; weight-only rule otherwise.
function restingBurn() {
  const s = settings(), w = latestWeight(); if (!w) return null;
  const est = [], age = Number(s.age) || 30, ws = (S.data && S.data.weighins) || [];
  const bfRow = [...ws].reverse().find(x => x.bf_pct != null), bf = bfRow ? Number(bfRow.bf_pct) : (Number(s.start_bf) || null);
  if (s.height_cm) est.push(10 * w + 6.25 * Number(s.height_cm) - 5 * age + 5);
  if (bf) est.push(370 + 21.6 * w * (1 - bf / 100));
  if (!est.length) est.push(22 * w);
  return Math.round(est.reduce((a, b) => a + b, 0) / est.length / 10) * 10;
}
function fitbitHistory() { const t = sgDay(); return ((S.data && S.data.fitbit) || []).filter(x => x.day !== t && x.active_kcal != null).slice(-14); }
function avgActive() { const d = fitbitHistory(); return d.length ? d.reduce((a, x) => a + x.active_kcal, 0) / d.length : null; }
function kcalPerStep() { const d = fitbitHistory().filter(x => x.steps > 0), st = d.reduce((a, x) => a + x.steps, 0); return st > 5000 ? d.reduce((a, x) => a + x.active_kcal, 0) / st : null; }
// Burn for one day = resting + Fitbit active energy. No Fitbit data that day: resting + his recent average. No weight at all: the fixed estimate from settings.
function burnFor(day, fb) {
  const s = settings(), rest = restingBurn();
  if (rest == null) return { kcal: Number(s.tdee_est) || DEF.tdee_est, rest: null, active: null, measured: false };
  if (fb && fb.active_kcal != null) return { kcal: rest + fb.active_kcal, rest, active: fb.active_kcal, measured: true };
  const aa = avgActive(); return { kcal: aa != null ? Math.round(rest + aa) : (Number(s.tdee_est) || DEF.tdee_est), rest, active: null, measured: false };
}
// Deficit goal: his own number if he set one; otherwise what his calorie target delivers on a normal day of movement.
function deficitGoal() {
  const s = settings(); if (Number(s.deficit_goal) > 0) return Number(s.deficit_goal);
  const rest = restingBurn(), aa = avgActive();
  if (rest != null && aa != null) return Math.max(100, Math.round((rest + aa - s.kcal_target) / 50) * 50);
  return Math.max(100, (Number(s.tdee_est) || DEF.tdee_est) - s.kcal_target);
}
// Where today is heading: full-day resting burn + active so far + his usual movement for the hours left, minus what he eats
// (his full target while the eating window is still open, the real figure once it has closed). After 23:00 it is simply the day's result.
function todayProjection(t, fb) {
  const s = settings(), now = sgMin(new Date()), rest = restingBurn(), aa = avgActive(), endMin = hm2min(s.window_end);
  const open = endMin == null || now <= endMin, frac = Math.max(0, Math.min(1, (23 * 60 - now) / (16 * 60)));
  const active = fb && fb.active_kcal != null ? fb.active_kcal : null, eatPlan = open ? Math.max(t.kcal, s.kcal_target) : t.kcal;
  if (rest == null) return { has: false, proj: (Number(s.tdee_est) || DEF.tdee_est) - eatPlan, rest: null, active, projActive: null, eatPlan, open, frac, actual: null };
  const projActive = Math.round(active != null ? active + (aa || 0) * frac : (aa || 0));
  return { has: true, proj: rest + projActive - eatPlan, rest, active, projActive, eatPlan, open, frac, actual: rest + (active || 0) - t.kcal };
}

// Three open arcs (270 degrees, gap at the bottom) with the headline number in the middle.
function arcGauge(arcs, centre) {
  const svg = sv('svg', { viewBox: '0 0 200 200', class: 'gauge', role: 'img', 'aria-label': arcs.map(a => `${a.label} ${num(a.v)} of ${num(a.max)}`).join(', ') });
  arcs.forEach((a, i) => {
    const r = 92 - i * 19, C = 2 * Math.PI * r, L = C * 0.75, p = Math.max(0, Math.min(1, a.max ? a.v / a.max : 0)), from = S.ringPrev[a.key] == null ? 0 : S.ringPrev[a.key];
    const base = { cx: 100, cy: 100, r, fill: 'none', 'stroke-width': 15, 'stroke-linecap': 'round', transform: 'rotate(135 100 100)' };
    svg.append(sv('circle', Object.assign({}, base, { stroke: a.color, opacity: .18, 'stroke-dasharray': `${L} ${C}` })));
    const arc = sv('circle', Object.assign({}, base, { class: 'arc', stroke: a.color })); arc.style.strokeDasharray = `${Math.max(0.01, L * from)} ${C}`;
    svg.append(arc); S.ringPrev[a.key] = p;
    requestAnimationFrame(() => requestAnimationFrame(() => { arc.style.strokeDasharray = `${Math.max(0.01, L * p)} ${C}`; }));
  });
  svg.append(sv('text', { x: 100, y: 86, 'text-anchor': 'middle', class: 'g-eye' }, centre.eye), sv('text', { x: 100, y: 113, 'text-anchor': 'middle', class: 'g-num', fill: centre.color || 'var(--ink)' }, centre.num),
    sv('text', { x: 100, y: 156, 'text-anchor': 'middle', class: 'g-sub' }, centre.sub), sv('text', { x: 100, y: 173, 'text-anchor': 'middle', class: 'g-sub' }, centre.sub2));
  return svg;
}
function deficitCard(today, t, fb, win, pt, left) {
  const s = settings(), goal = deficitGoal(), P = todayProjection(t, fb), kps = kcalPerStep();
  const over = t.kcal > s.kcal_target * 1.02, steps = fb && fb.steps != null ? fb.steps : null, stepsGoal = Number(s.steps_goal) || 8000;
  const activeGoal = P.has ? Math.max(200, Math.round((goal + s.kcal_target - P.rest) / 50) * 50) : 400;
  const arcs = [
    { key: 'eat', label: 'Eaten', v: t.kcal, max: s.kcal_target, color: over ? 'var(--bad)' : 'var(--r-eat)' },
    { key: 'burn', label: 'Active burn', v: P.active || 0, max: activeGoal, color: 'var(--r-burn)' },
    { key: 'step', label: 'Steps', v: steps || 0, max: stepsGoal, color: 'var(--r-step)' }];
  const gap = goal - P.proj, need = gap > 0 && kps ? Math.ceil(gap / kps / 500) * 500 : null;
  const walk = gap <= 0 ? '' : need == null ? ' More movement today closes it.' : need > 15000 ? ' That is more than a day of walking, so check the deficit goal in More.' : ` About ${num(need)} extra steps would close it.`;
  let pill, line;
  if (!P.has) { pill = chip('rough estimate', 'b'); line = 'Log your weight in Body to turn this into a real number.'; }
  else if (!P.open && P.actual >= goal) { pill = chip('deficit met', 'm'); line = `You are at ${num(P.actual)} against a ${num(goal)} goal. Anything you move tonight adds to it.`; }
  else if (over) { pill = chip(`over by ${num(t.kcal - s.kcal_target)}`, 't'); line = gap > 25 ? `That leaves you ${num(gap)} short of your deficit goal.${walk}` : `Your movement has covered it: still heading for about ${num(P.proj)}.`; }
  else if (gap <= 25) { pill = chip('on track', 'm'); line = P.open ? `Stay within ${num(s.kcal_target)} kcal and keep your usual pace to finish near ${num(P.proj)}.` : `At ${num(P.actual)} now. Your usual evening movement takes it to about ${num(P.proj)}.`; }
  else { pill = chip(`short by ${num(gap)}`, 'o'); line = (P.frac > 0 ? 'Behind your usual movement for this time of day.' : 'Final for today.') + (P.frac > 0 ? walk : ''); }
  const lg = (a, val, of, sub) => h('div', { class: 'lg' }, h('i', { style: `background:${a.color}` }), h('div', null, h('span', null, a.label), h('b', null, val, of ? h('em', null, ' / ' + of) : null), sub ? h('small', null, sub) : null));
  const go = tab => () => { S.trendTab = tab; location.hash = '#trends'; };
  const how = !P.has ? `Using a fixed ${num(Number(s.tdee_est) || DEF.tdee_est)} kcal burn.` :
    `Worked out as ${num(P.rest)} resting + ${num(P.projActive)} active${P.frac > 0 && P.active != null ? ` by tonight (${num(P.active)} so far)` : ''} − ${num(P.eatPlan)} ${P.open && t.kcal < s.kcal_target ? 'if you eat your full target' : 'eaten'}.`;
  return h('section', { class: 'px-card ringcard' },
    h('div', { class: 'ring-top' }, h('div', { class: 'px-eyebrow' }, 'Today’s deficit'), h('div', { class: 'chips' }, win, t.waiting ? chip(`${t.waiting} analysing`, 'o') : null)),
    h('div', { class: 'ringrow' },
      h('button', { class: 'gaugebtn', type: 'button', 'aria-label': 'Open deficit trends', on: { click: go('food') } },
        arcGauge(arcs, { eye: P.frac > 0 || P.open ? 'Projected' : 'Today', num: num(P.proj), sub: 'kcal deficit', sub2: `goal ${num(goal)}`, color: P.proj < 0 ? 'var(--bad)' : 'var(--ink)' })),
      h('div', { class: 'legend2' },
        lg(arcs[0], num(t.kcal), num(s.kcal_target), left >= 0 ? `${num(left)} kcal left` : `${num(-left)} kcal over`),
        lg(arcs[1], P.active != null ? num(P.active) : '–', num(activeGoal), 'kcal, from Fitbit'),
        lg(arcs[2], steps != null ? num(steps) : '–', num(stepsGoal), fb && fb.synced_at ? 'synced ' + ago(fb.synced_at) : 'no Fitbit data yet'))),
    h('div', { class: 'ringstat' }, pill, h('span', null, line)),
    pt ? barRow('Protein', t.protein, pt, 'p', 'g') : h('div', { class: 'small muted' }, 'Protein so far: ', h('b', null, num(t.protein) + ' g'), ' · ', h('button', { class: 'link', type: 'button', on: { click: () => { location.hash = '#body'; } } }, 'add your weight to set a target')),
    h('div', { class: 'ringfoot' },
      h('details', null, h('summary', null, 'How this is worked out'),
        h('p', { class: 'small muted' }, how, ' Fitbit’s burn figure is an estimate, so read this as a guide and let the weight trend be the judge. ',
          P.has && !s.height_cm ? h('button', { class: 'link', type: 'button', on: { click: () => { location.hash = '#more'; } } }, 'Add your height for a tighter estimate.') : null)),
      weekChip(),
      fb && fb.sleep_min ? h('button', { class: 'px-chip s', type: 'button', on: { click: go('sleep') } }, 'slept ' + hm(fb.sleep_min) + ' ›') : null));
}
function viewSnap() {
  const today = sgDay(), s = settings(), list = meals().filter(m => m.day === today), t = totals(list);
  const left = s.kcal_target - t.kcal, pt = proteinTarget();
  const nowMin = sgMin(new Date()), a = hm2min(s.window_start), b = hm2min(s.window_end);
  let win = null;
  if (a != null && b != null) win = nowMin < a ? chip(`eating window opens ${s.window_start}`, 'b') : nowMin <= b ? chip(`window open till ${s.window_end}`, 'm') : chip(`window closed · next ${s.window_start}`, 't');
  const fb = ((S.data && S.data.fitbit) || []).find(x => x.day === today);
  const hero = deficitCard(today, t, fb, win, pt, left);

  const snap = h('section', { class: 'snapbox' },
    h('button', { class: 'px-btn snap', type: 'button', on: { click: () => $('#camIn').click() } }, camIcon(), 'Snap food'),
    h('div', { class: 'snap2' },
      h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: () => $('#galIn').click() } }, 'From gallery'),
      h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: openTypeSheet } }, 'Type it instead')));

  const out = [hero, snap];
  if (S.err && !S.data) out.push(h('div', { class: 'px-card card err-card' }, h('b', null, 'Could not load your log. '), S.err, h('div', { style: 'margin-top:10px' }, h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => refresh() } }, 'Retry'))));
  const hb = S.data && S.data.heartbeat, stale = !hb || (Date.now() - new Date(hb.ts).getTime()) > 20 * 60000;
  if (S.data && stale && (t.waiting || S.queue.length)) out.push(h('div', { class: 'px-card card flat small' }, h('b', null, 'Analysis is waiting on your Mac. '), `It last checked in ${hb ? ago(hb.ts) : 'never'}. Your photos are saved; they get analysed the moment the Mac is awake and online.`));
  out.push(h('h2', { class: 'sec' }, 'Today', h('small', null, `${list.length + S.queue.length} logged`)));
  const cards = [...S.queue.map(queueCard), ...list.map(mealCard)];
  out.push(cards.length ? h('div', { class: 'meals' }, cards) : h('div', { class: 'px-card flat empty' }, 'Nothing logged today. Snap your first meal.'));
  const sums = ((S.data && S.data.summaries) || []).filter(x => x.kind === 'day');
  const v = sums.find(x => x.key === today) || sums.find(x => x.key === addDays(today, -1));
  if (v && v.data) out.push(verdictCard(v, v.key === today ? 'Tonight’s verdict' : 'Yesterday’s verdict', v.key === today ? verdictLag(v, list, stale) : null));
  return out;
}
// Tonight's verdict is written by the Mac from the entries analysed at that moment. When an entry is still waiting, or one was
// edited since, say so on the card instead of letting an old verdict pass as current. The Mac rewrites it on its own.
function verdictLag(v, list, macOffline) {
  const d = v.data || {}, counted = list.filter(m => (m.status === 'done' || m.status === 'needs_info') && m.kcal != null && !(m.tags || []).includes('not-food'));
  const kcal = Math.round(counted.reduce((a, m) => a + Number(m.kcal || 0), 0)), waiting = list.filter(m => m.status === 'pending').length + S.queue.length;
  if (!waiting && counted.length === Number(d.meals) && Math.abs(kcal - Number(d.kcal)) <= 1) return null;
  const at = v.created_at ? hmFmt.format(new Date(v.created_at)) : null, w = at ? `Written at ${at}` : 'Written';
  if (waiting) return `${w}, before your latest entry, so it is out of date. It rewrites itself once ${macOffline ? 'your Mac is back online and analyses' : 'the Mac analyses'} ${waiting > 1 ? 'them' : 'it'}.`;
  return `${w}, before your last change, so the numbers below are out of date. It rewrites itself within 30 minutes.`;
}
function verdictCard(v, title, lag) {
  const d = v.data || {};
  return h('section', { class: 'px-card card verdict' }, h('div', { class: 'px-eyebrow' }, title + ' · ' + (v.kind === 'week' ? 'week of ' + shortDay(v.key) : shortDay(v.key))),
    lag ? h('p', { class: 'verdict-lag' }, lag) : null,
    h('p', null, d.text || ''), Array.isArray(d.tips) && d.tips.length ? h('ul', null, d.tips.slice(0, 4).map(x => h('li', null, String(x)))) : null);
}
function openTypeSheet() {
  const ta = h('textarea', { placeholder: 'e.g. 3 idli, sambar, 1 filter coffee with sugar', maxlength: '600', 'aria-label': 'What you ate' });
  const btn = h('button', { class: 'px-btn wide', type: 'button' }, 'Log it');
  btn.addEventListener('click', async () => {
    const note = ta.value.trim(); if (!note) { toast('Type what you ate first.'); return; }
    const now = new Date(); closeSheet();
    await enqueue({ id: uuid(), photos: [], eaten_at: now.toISOString(), slot: autoSlot(now), note });
  });
  openSheet('Type a meal', h('div', { class: 'f' }, h('p', { class: 'muted', style: 'margin:0' }, 'No photo? Write it roughly. The analyser estimates from the text.'), ta, btn));
  setTimeout(() => ta.focus(), 50);
}

/* ---------- meal detail ---------- */
async function openMeal(id) {
  const base = meals().find(x => x.id === id); if (!base) return;
  const body = h('div', { class: 'sheet-b' }); openSheet(base.title || 'Meal', body);
  let m = base;
  const paint = () => {
    const a = m.analysis || {}; const out = [];
    if (m.photos && m.photos.length) out.push(h('div', { class: 'photos' }, m.photos.map(p => h('img', { src: `/api/photo?id=${p}`, alt: 'Meal photo', loading: 'lazy' }))));
    out.push(h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'big' }, counted(m) ? num(m.kcal) : '–', h('small', null, 'kcal')),
      counted(m) && m.kcal_low != null && m.kcal_low !== m.kcal_high ? h('div', { class: 'small muted' }, `Honest range ${num(m.kcal_low)}–${num(m.kcal_high)} · ${m.confidence || 'unknown'} confidence`) : null),
      h('div', { class: 'small muted', style: 'text-align:right' }, niceDay(m.day), h('br'), sgHM(m.eaten_at), m.slot ? ' · ' + m.slot : '')));
    if (m.status === 'pending') out.push(h('div', { class: 'px-card card flat small' }, h('span', { class: 'pulse' }), 'In the queue. Analysis lands within a few minutes while your Mac is awake.'));
    if (m.status === 'failed') out.push(h('div', { class: 'px-card card flat small err-card' }, 'Analysis failed', m.error ? ': ' + m.error : '', '. Use “Re-check” below.'));
    if (counted(m)) out.push(h('div', { class: 'statline' }, [['Protein', m.protein], ['Carbs', m.carbs], ['Fat', m.fat], ['Fibre', m.fibre]].map(([k, v]) => h('div', { class: 'px-card flat stat' }, h('b', null, num(v) + 'g'), h('span', null, k)))));
    const vb = volumeBox(m, async () => { try { const f = await api('meal_get', { id: m.id }); if (f && sheetOpen && body.isConnected) { m = f; paint(); } } catch (_) { /* the list already has the new numbers */ } });
    if (vb) out.push(h('div', { class: 'px-card card flat' }, vb));
    if (a.verdict && !m.edited) out.push(h('div', { class: 'px-card card flat' }, h('div', { class: 'px-eyebrow' }, 'Verdict'), h('p', { style: 'margin:6px 0 0' }, a.verdict), a.swap ? h('p', { style: 'margin:8px 0 0' }, h('b', null, 'Better next time: '), a.swap) : null));
    else if (a.verdict) out.push(h('div', { class: 'px-card card flat small muted' }, 'The numbers were changed after the verdict was written, so it is hidden. “Re-check” at the bottom writes a new one.'));
    const isum = (Array.isArray(a.items) ? a.items : []).reduce((x, it) => x + (+it.kcal || 0), 0), ik = volOf(m) && m.edited && isum > 0 ? (+m.kcal || 0) / isum : 1; // a drink re-sized with the slider: list its items at the new size
    if (Array.isArray(a.items) && a.items.length) out.push(h('div', { class: 'px-card flat', style: 'overflow-x:auto' }, h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', { class: 'n' }, 'g'), h('th', { class: 'n' }, 'kcal'), h('th', { class: 'n' }, 'P'))),
      h('tbody', null, a.items.map(it => h('tr', null, h('td', null, it.name || '', it.note ? h('div', { class: 'small muted' }, it.note) : null), h('td', { class: 'n' }, num(it.grams * ik)), h('td', { class: 'n' }, num(it.kcal * ik)), h('td', { class: 'n' }, num(it.protein * ik))))))));
    if (Array.isArray(a.assumptions) && a.assumptions.length) out.push(h('div', { class: 'small muted' }, h('b', null, 'Assumed: '), a.assumptions.join(' · ')));
    if ((m.tags || []).length) out.push(h('div', { class: 'chips' }, m.tags.map(t => h('button', { class: 'px-chip ' + (TAGC[t] || ''), type: 'button', title: 'Show every meal with this tag', on: { click: () => { S.f = Object.assign(S.f, { tags: [t], range: '30', day: null, open: true }); closeSheet(); setTimeout(() => { location.hash = '#log'; }, 30); } } }, t))));
    if (m.note) out.push(h('div', { class: 'small' }, h('b', null, 'Your note: '), m.note));
    if (m.answer) out.push(h('div', { class: 'small' }, h('b', null, 'You answered: '), m.answer));

    // optional detail + fixes
    const note = h('textarea', { maxlength: '600', placeholder: 'Anything the photo does not show: “half the rice”, “fried in ghee”, “shared with a friend”' }); note.value = m.note || '';
    const seg = (name, opts, cur) => { const box = h('div', { class: 'seg', 'data-name': name }); for (const o of opts) { const b = h('button', { class: 'px-chip' + (cur === o ? ' on' : ''), type: 'button', 'aria-pressed': String(cur === o) }, o); b.addEventListener('click', () => { const on = b.classList.contains('on'); box.querySelectorAll('button').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); if (!on) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } }); box.append(b); } return box; };
    const picked = box => { const b = box.querySelector('.on'); return b ? b.textContent : null; };
    const sPortion = seg('portion', ['S', 'M', 'L'], m.portion), sPlace = seg('place', ['home', 'hall', 'hawker', 'restaurant', 'friends'], m.place), sSlot = seg('slot', ['breakfast', 'lunch', 'dinner', 'snack', 'drink'], m.slot);
    // a label photo: the pack's own numbers beat any estimate
    const room = Math.max(0, 4 - (m.photos || []).length), labels = [];
    const saveBtn = h('button', { class: 'px-btn butter wide', type: 'button' }, 'Save and re-check');
    const strip = h('div', { class: 'lab-strip' });
    const paintLabels = () => {
      strip.replaceChildren(...labels.map((p, i) => h('div', { class: 'lab' }, h('img', { src: 'data:image/jpeg;base64,' + p.thumb, alt: 'Label photo ' + (i + 1) }),
        h('button', { class: 'lab-x', type: 'button', 'aria-label': 'Take label photo ' + (i + 1) + ' off again', on: { click: () => { labels.splice(i, 1); paintLabels(); } } }, '×'))));
      saveBtn.textContent = labels.length ? 'Add label and re-check' : 'Save and re-check';
    };
    const pickLabel = cam => {
      if (labels.length >= Math.min(2, room)) { toast('That is the most label photos this entry can take.'); return; }
      const inp = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-label-in': cam ? 'cam' : 'gal' }); if (cam) inp.setAttribute('capture', 'environment');
      inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; toast('Preparing the label photo…'); try { labels.push(await prepPhoto(f, 1600, 0.85)); paintLabels(); } catch (_) { toast('Could not read that image. Try the camera button.'); } });
      body.append(inp); inp.click();
    };
    saveBtn.addEventListener('click', async () => {
      const patch = { note: note.value.trim() }; const a1 = picked(sPortion), a2 = picked(sPlace), a3 = picked(sSlot); if (a1) patch.portion = a1; if (a2) patch.place = a2; if (a3) patch.slot = a3;
      const ok = await act(async () => {
        if (labels.length) await relogWithLabels(m, labels, patch);
        else { await api('meal_update', { id: m.id, patch }); await api('meal_reanalyze', { id: m.id, note: patch.note || undefined }); }
      }, labels.length ? 'Label added. Re-checking with its numbers.' : 'Saved. Re-checking.'); if (ok) closeSheet(); });
    out.push(h('details', { class: 'px-card card flat' }, h('summary', null, h('b', null, 'Add detail or a label photo, and re-check')),
      h('div', { class: 'f', style: 'margin-top:12px' }, note,
        h('div', { class: 'fg' }, h('span', null, 'Nutrition label'),
          h('p', { class: 'small muted', style: 'margin:0' }, 'Photograph the nutrition panel on the pack. The analyser then uses the printed numbers instead of estimating.'),
          room ? h('div', { class: 'seg' }, h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: () => pickLabel(true) } }, camIcon(), 'Label photo'), h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: () => pickLabel(false) } }, 'From gallery')) : h('p', { class: 'small', style: 'margin:0' }, 'This entry already holds 4 photos, the most it can take.'),
          strip),
        volOf(m) ? null : h('div', { class: 'fg' }, h('span', null, 'Portion'), sPortion), h('div', { class: 'fg' }, h('span', null, 'Where'), sPlace), h('div', { class: 'fg' }, h('span', null, 'Meal'), sSlot), saveBtn)));
    const fk = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '20000', value: m.kcal ?? '' }), fp = h('input', { type: 'number', inputmode: 'decimal', min: '0', value: m.protein ?? '' }), fc = h('input', { type: 'number', inputmode: 'decimal', min: '0', value: m.carbs ?? '' }), ff = h('input', { type: 'number', inputmode: 'decimal', min: '0', value: m.fat ?? '' }), ft = h('input', { type: 'text', maxlength: '80', value: m.title || '' });
    const saveDish = h('input', { type: 'checkbox' });
    out.push(h('details', { class: 'px-card card flat' }, h('summary', null, h('b', null, 'Fix the numbers yourself')),
      h('div', { class: 'f', style: 'margin-top:12px' }, h('label', null, 'Name', ft), h('div', { class: 'f4' }, h('label', null, 'kcal', fk), h('label', null, 'P g', fp), h('label', null, 'C g', fc), h('label', null, 'F g', ff)),
        h('label', { style: 'display:flex;gap:10px;align-items:center' }, saveDish, h('span', null, 'Remember this as one of my dishes (the analyser reuses it)')),
        h('button', { class: 'px-btn mint wide', type: 'button', on: { click: async () => {
          if (fk.value === '') { toast('Enter the kcal.'); return; }
          const patch = { title: ft.value.trim() || m.title || 'Meal', kcal: fk.value, protein: fp.value, carbs: fc.value, fat: ff.value };
          const ok = await act(async () => { await api('meal_update', { id: m.id, patch }); if (saveDish.checked) await api('food_set', { name: patch.title, serving: '1 serving as logged', kcal: Math.round(+fk.value), protein: +fp.value || 0, carbs: +fc.value || 0, fat: +ff.value || 0 }); }, 'Numbers saved.'); if (ok) closeSheet(); } } }, 'Save numbers'))));
    let armed = false; const del = h('button', { class: 'px-btn ghost sm', type: 'button' }, 'Delete this meal');
    del.addEventListener('click', async () => { if (!armed) { armed = true; del.textContent = 'Tap again to delete'; del.classList.remove('ghost'); del.classList.add('danger'); setTimeout(() => { if (del.isConnected) { armed = false; del.textContent = 'Delete this meal'; del.classList.add('ghost'); del.classList.remove('danger'); } }, 4000); return; } const ok = await act(() => api('meal_delete', { id: m.id }), 'Deleted.'); if (ok) closeSheet(); });
    out.push(h('div', { class: 'row' }, m.status !== 'pending' ? h('button', { class: 'px-btn ghost sm', type: 'button', on: { click: async () => { const ok = await act(() => api('meal_reanalyze', { id: m.id }), 'Back in the queue.'); if (ok) closeSheet(); } } }, 'Re-check') : null, del));
    body.replaceChildren(...out);
  };
  paint();
  try { const full = await api('meal_get', { id }); if (full && sheetOpen && body.isConnected) { m = full; paint(); } } catch (_) { /* card data is enough */ }
}

/* ---------- LOG ---------- */
const FILTERS = {
  slot: ['breakfast', 'lunch', 'dinner', 'snack', 'drink'], place: ['home', 'hall', 'hawker', 'restaurant', 'friends', 'other'],
  status: ['pending', 'needs_info', 'done', 'failed'], conf: ['low', 'medium', 'high'], band: ['under 400', '400–700', 'over 700'],
  win: ['inside window', 'outside window'], flags: ['edited', 'typed', 'has photo', 'over-budget day'],
};
function filtered() {
  const f = S.f, today = sgDay(); let list = meals();
  if (f.day) list = list.filter(m => m.day === f.day);
  else if (f.range !== 'all') { const from = addDays(today, -(+f.range - 1)); list = list.filter(m => m.day >= from); }
  const q = f.q.trim().toLowerCase();
  if (q) list = list.filter(m => [m.title, m.note, m.answer, (m.tags || []).join(' '), m.slot, m.place].join(' ').toLowerCase().includes(q));
  if (f.slot.length) list = list.filter(m => f.slot.includes(m.slot));
  if (f.place.length) list = list.filter(m => f.place.includes(m.place));
  if (f.status.length) list = list.filter(m => f.status.includes(m.status));
  if (f.conf.length) list = list.filter(m => f.conf.includes(m.confidence));
  if (f.band.length) list = list.filter(m => counted(m) && f.band.some(b => b === 'under 400' ? m.kcal < 400 : b === 'over 700' ? m.kcal > 700 : (m.kcal >= 400 && m.kcal <= 700)));
  if (f.win.length) list = list.filter(m => f.win.includes(outOfWindow(m) ? 'outside window' : 'inside window'));
  if (f.tags.length) list = list.filter(m => f.tags.every(t => (m.tags || []).includes(t)));
  if (f.flags.length) {
    const s = settings(); const dayK = {}; for (const m of meals()) if (counted(m)) dayK[m.day] = (dayK[m.day] || 0) + m.kcal;
    list = list.filter(m => f.flags.every(fl => fl === 'edited' ? m.edited : fl === 'typed' ? m.kind === 'text' : fl === 'has photo' ? (m.photos || []).length > 0 : (dayK[m.day] || 0) > s.kcal_target));
  }
  list = [...list];
  if (f.sort === 'kcal') list.sort((a, b) => (b.kcal || 0) - (a.kcal || 0));
  else if (f.sort === 'protein') list.sort((a, b) => (b.protein || 0) - (a.protein || 0));
  else if (f.sort === 'old') list.sort((a, b) => new Date(a.eaten_at) - new Date(b.eaten_at));
  else list.sort((a, b) => new Date(b.eaten_at) - new Date(a.eaten_at));
  return list;
}
const activeCount = () => { const f = S.f; return f.slot.length + f.place.length + f.status.length + f.conf.length + f.band.length + f.win.length + f.tags.length + f.flags.length + (f.q.trim() ? 1 : 0) + (f.day ? 1 : 0); };
function clearFilters() { Object.assign(S.f, { q: '', slot: [], place: [], status: [], conf: [], band: [], win: [], tags: [], flags: [], day: null }); render(); }
function viewLog() {
  const f = S.f, list = filtered(), t = totals(list), days = new Set(list.filter(counted).map(m => m.day)).size || 0, s = settings();
  const rangeBtn = (v, lab) => h('button', { class: 'px-chip' + (!f.day && f.range === v ? ' on' : ''), type: 'button', 'aria-pressed': String(!f.day && f.range === v), on: { click: () => { f.range = v; f.day = null; const need = v === 'all' ? 400 : +v + 2; if (need > S.range) { S.range = need; render(); refresh(); } else render(); } } }, lab);
  const search = h('input', { type: 'search', placeholder: 'Search dish, note, tag', value: f.q, 'aria-label': 'Search meals', class: 'grow', id: 'logSearch' });
  search.addEventListener('input', () => { f.q = search.value; paintList(); });
  const n = activeCount();
  const head = h('section', { class: 'px-card filters' },
    h('div', { class: 'seg' }, rangeBtn('1', 'Today'), rangeBtn('7', '7 days'), rangeBtn('30', '30 days'), rangeBtn('90', '90 days'), rangeBtn('all', 'All')),
    h('div', { class: 'row' }, search,
      h('button', { class: 'px-btn sm ' + (f.open ? 'butter' : 'ghost'), type: 'button', 'aria-expanded': String(f.open), on: { click: () => { f.open = !f.open; render(); } } }, n ? `Filters · ${n}` : 'Filters')),
    f.day ? h('div', { class: 'row small' }, chip('Only ' + niceDay(f.day), 'b'), h('button', { class: 'link', type: 'button', on: { click: () => { f.day = null; render(); } } }, 'show all days')) : null);
  if (f.open) {
    const group = (key, label, opts) => h('div', { class: 'fg' }, h('span', null, label), h('div', { class: 'seg' }, opts.map(o => h('button', { class: 'px-chip' + (f[key].includes(o) ? ' on' : ''), type: 'button', 'aria-pressed': String(f[key].includes(o)), on: { click: () => { f[key] = f[key].includes(o) ? f[key].filter(x => x !== o) : [...f[key], o]; render(); } } }, o))));
    const tagCounts = {}; for (const m of meals()) for (const tg of (m.tags || [])) tagCounts[tg] = (tagCounts[tg] || 0) + 1;
    const tagOpts = [...new Set([...Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]), ...f.tags])];
    const sort = h('select', { 'aria-label': 'Sort' }, [['new', 'Newest first'], ['old', 'Oldest first'], ['kcal', 'Most kcal'], ['protein', 'Most protein']].map(([v, l]) => h('option', { value: v, selected: f.sort === v }, l)));
    sort.addEventListener('change', () => { f.sort = sort.value; render(); });
    head.append(...[group('slot', 'Meal', FILTERS.slot), group('place', 'Where', FILTERS.place), tagOpts.length ? group('tags', 'Tags (must have all)', tagOpts) : null, group('band', 'Size', FILTERS.band), group('win', 'Eating window', FILTERS.win),
      group('status', 'Status', FILTERS.status), group('conf', 'Confidence', FILTERS.conf), group('flags', 'Other', FILTERS.flags),
      h('div', { class: 'fg' }, h('span', null, 'Sort'), sort), n ? h('button', { class: 'px-btn sm ghost', type: 'button', on: { click: clearFilters } }, 'Clear all filters') : null].filter(Boolean));
  }
  const listBox = h('div', { class: 'meals', id: 'logList' });
  const statBox = h('div', { class: 'statline', id: 'logStats' });
  function paintList() {
    const l = filtered(), tt = totals(l), dd = new Set(l.filter(counted).map(m => m.day)).size || 0;
    statBox.replaceChildren(...[[num(l.length), 'meals'], [tt.n ? num(tt.kcal / tt.n) : '–', 'kcal / meal'], [dd ? num(tt.kcal / dd) : '–', 'kcal / day'], [dd ? num(tt.protein / dd) + 'g' : '–', 'protein / day']].map(([a, b]) => h('div', { class: 'px-card flat stat' }, h('b', null, a), h('span', null, b))));
    if (!l.length) { listBox.replaceChildren(h('div', { class: 'px-card flat empty' }, meals().length ? 'No meals match these filters.' : 'No meals yet. Snap one from the first tab.', activeCount() ? h('div', { style: 'margin-top:10px' }, h('button', { class: 'px-btn sm butter', type: 'button', on: { click: clearFilters } }, 'Clear filters')) : null)); return; }
    const out = []; let cur = null; const byDay = S.f.sort === 'new' || S.f.sort === 'old';
    for (const m of l.slice(0, 300)) {
      if (byDay && m.day !== cur) { cur = m.day; const dt = totals(l.filter(x => x.day === cur)); out.push(h('div', { class: 'daysep' }, h('b', null, niceDay(cur)), h('span', { class: dt.kcal > s.kcal_target ? 'over' : 'ok' }, `${num(dt.kcal)} kcal · ${num(dt.protein)}g P`))); }
      out.push(mealCard(m));
    }
    if (l.length > 300) out.push(h('div', { class: 'small muted' }, `Showing the first 300 of ${l.length}. Narrow the filters to see the rest.`));
    listBox.replaceChildren(...out);
  }
  paintList(); void t; void days;
  return [head, statBox, listBox];
}

/* ---------- TRENDS ---------- */
function dayRows(n) {
  const today = sgDay(), rows = [], by = {};
  for (const m of meals()) (by[m.day] = by[m.day] || []).push(m);
  const fb = {}; for (const x of ((S.data && S.data.fitbit) || [])) fb[x.day] = x;
  const wt = {}; for (const x of ((S.data && S.data.weighins) || [])) wt[x.day] = x;
  for (let i = n - 1; i >= 0; i--) { const d = addDays(today, -i), l = by[d] || [], t = totals(l); rows.push({ day: d, n: l.length, t, out: l.filter(outOfWindow).length, fb: fb[d], w: wt[d] }); }
  return rows;
}
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; for (const m of [1, 1.5, 2, 3, 4, 5, 6, 8, 10]) if (n <= m) return m * p; return 10 * p; }
function barChart(rows, get, target, title, sub, color) {
  const W = 360, H = 190, padL = 34, padB = 22, padT = 10, vals = rows.map(get), max = niceMax(Math.max(target || 0, ...vals.map(v => v || 0), 1));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title });
  for (const g of [0, 0.5, 1]) { const v = max * g; svg.append(sv('line', { x1: padL, x2: W, y1: y(v), y2: y(v), stroke: 'var(--grid)', 'stroke-width': 1.5 }), sv('text', { x: padL - 5, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, num(v))); }
  rows.forEach((r, i) => {
    if (r.future) return;
    const v = vals[i], x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72);
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(r.day)}: ${v == null ? 'nothing logged' : num(v)}`, on: { click: () => jumpDay(r.day), keydown: e => { if (e.key === 'Enter') jumpDay(r.day); } } });
    g.append(sv('rect', { x: padL + i * bw, y: padT, width: bw, height: H - padT - padB, fill: 'transparent' }));
    if (v == null || (r.n === 0 && !v)) g.append(sv('circle', { cx: x + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else g.append(sv('rect', { x, y: y(v), width: w, height: Math.max(2, y(0) - y(v)), fill: color(v, r), rx: 5 }));
    g.append(sv('title', null, `${niceDay(r.day)}: ${v == null ? 'nothing logged' : num(v)}`));
    svg.append(g);
    const step = Math.ceil(rows.length / 5), last = rows.length - 1; if ((i % step === 0 && last - i >= step * 0.75) || i === last) svg.append(sv('text', { x: padL + i * bw + bw / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, shortDay(r.day)));
  });
  if (target) svg.append(sv('line', { x1: padL, x2: W, y1: y(target), y2: y(target), stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }));
  return h('section', { class: 'px-card chart' }, h('h3', null, title, h('small', null, sub || '')), svg);
}
function weightChart() {
  const w = ((S.data && S.data.weighins) || []).filter(x => x.kg != null); if (!w.length) return null;
  const W = 360, H = 190, padL = 40, padB = 22, padT = 12, ks = w.map(x => +x.kg), lo = Math.min(...ks) - 0.6, hi = Math.max(...ks) + 0.6;
  const t0 = new Date(w[0].day + 'T12:00:00Z').getTime(), t1 = Math.max(new Date(w[w.length - 1].day + 'T12:00:00Z').getTime(), t0 + 86400000);
  const X = d => padL + (W - padL - 8) * ((new Date(d + 'T12:00:00Z').getTime() - t0) / (t1 - t0)), Y = k => padT + (H - padT - padB) * (1 - (k - lo) / (hi - lo));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Weight over time' });
  for (const g of [lo + 0.6, (lo + hi) / 2, hi - 0.6]) svg.append(sv('line', { x1: padL, x2: W, y1: Y(g), y2: Y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), sv('text', { x: padL - 5, y: Y(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, num(g, 1)));
  const avg = w.map((x, i) => { const from = addDays(x.day, -6); const win = w.filter(z => z.day >= from && z.day <= x.day); return { day: x.day, kg: win.reduce((a, z) => a + +z.kg, 0) / win.length }; });
  if (avg.length > 1) svg.append(sv('polyline', { points: avg.map(p => `${X(p.day)},${Y(p.kg)}`).join(' '), fill: 'none', stroke: 'var(--leaf)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  for (const x of w) svg.append(sv('rect', { x: X(x.day) - 4, y: Y(+x.kg) - 4, width: 8, height: 8, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 2.5, rx: 4 }, sv('title', null, `${niceDay(x.day)}: ${num(+x.kg, 1)} kg`)));
  svg.append(sv('text', { x: padL, y: H - 6, 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, shortDay(w[0].day)), sv('text', { x: W - 2, y: H - 6, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, shortDay(w[w.length - 1].day)));
  const first = avg[0].kg, last = avg[avg.length - 1].kg, weeks = (t1 - t0) / (7 * 86400000);
  return h('section', { class: 'px-card chart' }, h('h3', null, 'Weight', h('small', null, w.length > 1 ? `${num(last - first, 1)} kg · ${num((last - first) / Math.max(weeks, 0.15), 2)} kg/week · line = 7-day average` : 'first weigh-in logged')), svg);
}

/* ---------- SLEEP + ACTIVITY TRENDS ---------- */
const hm = m => m == null ? '–' : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`;
const clockOff = t => { const [H, M] = t.split(':').map(Number); return ((H * 60 + M) - 1080 + 1440) % 1440; }; // minutes after 18:00
const offClock = o => { const m = Math.round(o + 1080) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function chartFrame(title, sub, svg, legend) { return h('section', { class: 'px-card chart' }, h('h3', null, title, h('small', null, sub || '')), svg, legend ? h('div', { class: 'legend' }, legend.map(([c, l]) => h('span', null, h('i', { style: `background:${c}` }), l))) : null); }
function xLabels(svg, rows, padL, bw, H) { const step = Math.ceil(rows.length / 5), last = rows.length - 1; rows.forEach((r, i) => { if ((i % step === 0 && last - i >= step * 0.75) || i === last) svg.append(sv('text', { x: padL + i * bw + bw / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, shortDay(r.day))); }); }
function sleepStageChart(rows) {
  const W = 360, H = 200, padL = 30, padB = 22, padT = 10, max = Math.max(9, Math.ceil(Math.max(...rows.map(r => (r.fb && r.fb.sleep_min || 0) / 60)) + 0.5));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max), svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Hours asleep per night by sleep stage' });
  for (const g of [0, 3, 6, 9].filter(v => v <= max)) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), sv('text', { x: padL - 5, y: y(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, g + 'h'));
  rows.forEach((r, i) => {
    const sl = r.fb && r.fb.sleep, tot = r.fb && r.fb.sleep_min, x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72);
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', on: { click: () => openNight(r) } });
    g.append(sv('rect', { x: padL + i * bw, y: padT, width: bw, height: H - padT - padB, fill: 'transparent' }));
    if (!tot) g.append(sv('circle', { cx: x + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else {
      const parts = sl && sl.deep != null ? [[sl.deep, 'var(--st-deep)'], [sl.rem || 0, 'var(--st-rem)'], [sl.light || 0, 'var(--st-light)']] : [[tot, 'var(--st-light)']];
      let acc = 0; for (const [m, c] of parts) { if (!m) continue; const y1 = y((acc + m) / 60), y0 = y(acc / 60); g.append(sv('rect', { x, y: y1, width: w, height: Math.max(1, y0 - y1), fill: c })); acc += m; }
      g.append(sv('title', null, `${niceDay(r.day)}: ${hm(tot)}`));
    }
    svg.append(g);
  });
  xLabels(svg, rows, padL, bw, H);
  svg.append(sv('line', { x1: padL, x2: W, y1: y(7), y2: y(7), stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }));
  const avgPts = rows.map((r, i) => { const win = rows.slice(Math.max(0, i - 6), i + 1).filter(z => z.fb && z.fb.sleep_min); return win.length >= 3 && r.fb && r.fb.sleep_min ? `${padL + i * bw + bw / 2},${y(win.reduce((a, z) => a + z.fb.sleep_min, 0) / win.length / 60)}` : null; }).filter(Boolean);
  if (avgPts.length > 1) svg.append(sv('polyline', { points: avgPts.join(' '), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
  return chartFrame('Hours asleep', 'dashed = 7 h · line = 7-night average · tap a night', svg, [['var(--st-deep)', 'Deep'], ['var(--st-rem)', 'REM'], ['var(--st-light)', 'Light'], ['var(--ink)', '7-night average']]);
}
function bedtimeChart(rows) {
  const nights = rows.map(r => r.fb && r.fb.sleep && r.fb.sleep.main ? { b: clockOff(r.fb.sleep.main.start), w: clockOff(r.fb.sleep.main.end) } : null).map(n => n && n.w > n.b ? n : null);
  const ok = nights.filter(Boolean); if (!ok.length) return null;
  const lo = Math.floor((Math.min(...ok.map(n => n.b)) - 20) / 120) * 120, hi = Math.ceil((Math.max(...ok.map(n => n.w)) + 20) / 120) * 120;
  const W = 360, H = 210, padL = 42, padB = 22, padT = 10, bw = (W - padL) / rows.length, y = o => padT + (H - padT - padB) * ((o - lo) / (hi - lo));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Bedtime and wake time per night' });
  for (let o = lo; o <= hi; o += (hi - lo) > 720 ? 240 : 120) svg.append(sv('line', { x1: padL, x2: W, y1: y(o), y2: y(o), stroke: 'var(--grid)', 'stroke-width': 1.5 }), sv('text', { x: padL - 5, y: y(o) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, offClock(o)));
  rows.forEach((r, i) => { const n = nights[i], x = padL + i * bw + bw * .2, w = Math.max(2, bw * .6);
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', on: { click: () => openNight(r) } });
    g.append(sv('rect', { x: padL + i * bw, y: padT, width: bw, height: H - padT - padB, fill: 'transparent' }));
    if (n) g.append(sv('rect', { x, y: y(n.b), width: w, height: Math.max(3, y(n.w) - y(n.b)), rx: Math.min(6, w / 2), fill: n.b > 420 ? 'var(--tomato)' : n.b > 360 ? 'var(--orange)' : 'var(--mint)' }));
    svg.append(g); });
  xLabels(svg, rows, padL, bw, H);
  return chartFrame('Bedtime to wake-up', 'top of each bar = fell asleep, bottom = woke', svg, [['var(--mint)', 'Asleep by 00:00'], ['var(--orange)', 'By 01:00'], ['var(--tomato)', 'After 01:00']]);
}
function hypnogram(main) {
  const tl = main && main.tl; if (!Array.isArray(tl) || !tl.length) return null;
  const total = Math.max(...tl.map(x => x[1] + x[2]), 1), W = 320, padL = 44, laneH = 16, gap = 7, lanes = ['w', 'r', 'l', 'd'];
  const names = { w: 'Awake', r: 'REM', l: 'Light', d: 'Deep' }, col = { w: 'var(--st-awake)', r: 'var(--st-rem)', l: 'var(--st-light)', d: 'var(--st-deep)' };
  const H = lanes.length * (laneH + gap) + 16, svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hyp', role: 'img', 'aria-label': 'Sleep stages through the night' });
  lanes.forEach((k, i) => { const y = i * (laneH + gap); svg.append(sv('rect', { x: padL, y, width: W - padL, height: laneH, rx: 5, fill: 'currentColor', opacity: .08 }), sv('text', { x: 0, y: y + laneH - 4, class: 'hyp-l' }, names[k])); });
  for (const [k, off, dur] of tl) { const i = lanes.indexOf(k); if (i < 0) continue; svg.append(sv('rect', { x: padL + (W - padL) * off / total, y: i * (laneH + gap), width: Math.max(1.5, (W - padL) * dur / total), height: laneH, rx: 3, fill: col[k] })); }
  svg.append(sv('text', { x: padL, y: H - 2, class: 'hyp-l hyp-t' }, main.start), sv('text', { x: W, y: H - 2, 'text-anchor': 'end', class: 'hyp-l hyp-t' }, main.end));
  return svg;
}
function miniArc(p, label, sub) {
  const r = 40, C = 2 * Math.PI * r, L = C * 0.75, q = Math.max(0, Math.min(1, p)), base = { cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 11, 'stroke-linecap': 'round', transform: 'rotate(135 50 50)' };
  return sv('svg', { viewBox: '0 0 100 100', class: 'miniarc', role: 'img', 'aria-label': `${label} ${sub}` }, sv('circle', Object.assign({}, base, { stroke: 'currentColor', opacity: .18, 'stroke-dasharray': `${L} ${C}` })),
    sv('circle', Object.assign({}, base, { stroke: 'var(--st-light)', 'stroke-dasharray': `${Math.max(0.01, L * q)} ${C}` })), sv('text', { x: 50, y: 55, 'text-anchor': 'middle', class: 'ma-num' }, label), sv('text', { x: 50, y: 86, 'text-anchor': 'middle', class: 'ma-sub' }, sub));
}
function openNight(r) {
  const fb = r.fb || {}, sl = fb.sleep; if (!fb.sleep_min) { toast(`${niceDay(r.day)}: no sleep tracked`); return; }
  const m = sl && sl.main, row = (a, b) => h('tr', null, h('td', null, a), h('td', { class: 'n' }, b));
  openSheet('Night ending ' + niceDay(r.day), [
    h('div', { class: 'px-card flat card' }, h('div', { class: 'big' }, hm(fb.sleep_min)), h('div', { class: 'small muted' }, m ? `asleep ${m.start}, up ${m.end}` : 'total asleep')),
    m && m.tl ? h('div', { class: 'px-card flat card' }, h('div', { class: 'px-eyebrow', style: 'margin-bottom:10px' }, 'Through the night'), hypnogram(m)) : null,
    h('div', { class: 'px-card flat card' }, h('table', { class: 't' }, h('tbody', null,
      sl && sl.deep != null ? [row('Deep', hm(sl.deep)), row('REM', hm(sl.rem)), row('Light', hm(sl.light)), row('Awake in bed', hm(sl.awake))] : null,
      sl && (sl.naps || []).map(n => row(`Nap ${n.start}–${n.end}`, hm(n.asleep))),
      fb.steps != null ? row('Steps that day', num(fb.steps)) : null,
      r.t && r.t.n ? row('Eaten that day', num(r.t.kcal) + ' kcal') : null)))]);
}
function viewSleep(rows, n) {
  const tracked = rows.filter(r => r.fb && r.fb.sleep_min), out = [];
  if (!tracked.length) return [h('div', { class: 'px-card flat empty' }, 'No sleep tracked by your Fitbit in this period. Wear it to bed and it shows up here by itself.')];
  const mains = tracked.filter(r => r.fb.sleep && r.fb.sleep.main).map(r => ({ b: clockOff(r.fb.sleep.main.start), w: clockOff(r.fb.sleep.main.end), d: r.fb.sleep.deep, r: r.fb.sleep.rem }));
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, avg = mean(tracked.map(r => r.fb.sleep_min));
  const bAvg = mean(mains.map(x => x.b)), wAvg = mean(mains.map(x => x.w)), sd = mains.length > 2 ? Math.sqrt(mean(mains.map(x => (x.b - bAvg) ** 2))) : null;
  const short = tracked.filter(r => r.fb.sleep_min < 360).length, deep = mean(mains.filter(x => x.d != null).map(x => x.d));
  const last = [...tracked].reverse()[0], lm = last.fb.sleep && last.fb.sleep.main;
  const sl0 = last.fb.sleep || {}, tot0 = (sl0.deep || 0) + (sl0.rem || 0) + (sl0.light || 0), goalMin = Number(settings().sleep_goal_min) || 420;
  const stg = (k, lab, c) => sl0[k] != null ? h('div', { class: 'stg' }, h('i', { style: `background:${c}` }), h('span', null, lab), h('b', null, hm(sl0[k])), tot0 && k !== 'awake' ? h('small', null, num(sl0[k] / tot0 * 100) + '%') : h('small', null, 'in bed')) : null;
  out.push(h('section', { class: 'night', role: 'button', tabindex: '0', 'aria-label': 'Open last night', on: { click: () => openNight(last) } },
    h('div', { class: 'night-top' },
      h('div', null, h('div', { class: 'px-eyebrow' }, last.day === sgDay() ? 'Last night' : 'Latest night · ' + niceDay(last.day)), h('div', { class: 'big' }, hm(last.fb.sleep_min)), h('div', { class: 'night-sub' }, lm ? `Asleep ${lm.start} · up ${lm.end}` : '')),
      miniArc(last.fb.sleep_min / goalMin, num(last.fb.sleep_min / goalMin * 100) + '%', `of ${hm(goalMin)}`)),
    hypnogram(lm),
    sl0.deep != null ? h('div', { class: 'stgs' }, stg('deep', 'Deep', 'var(--st-deep)'), stg('rem', 'REM', 'var(--st-rem)'), stg('light', 'Light', 'var(--st-light)'), stg('awake', 'Awake', 'var(--st-awake)')) : null));
  const tile = (v, l) => h('div', { class: 'px-card flat tile' }, h('b', null, v), h('span', null, l));
  out.push(h('div', { class: 'tiles' },
    tile(hm(avg), `avg asleep · ${tracked.length} of ${n} nights tracked`),
    tile(`${short}/${tracked.length}`, 'nights under 6 h'),
    tile(bAvg != null ? offClock(bAvg) : '–', 'avg time you fall asleep'),
    tile(wAvg != null ? offClock(wAvg) : '–', 'avg wake-up'),
    tile(sd != null ? '±' + num(sd) + ' min' : '–', 'bedtime swing (lower = steadier)'),
    tile(hm(tracked.slice(-7).reduce((a, r) => a + Math.max(0, 420 - r.fb.sleep_min), 0)), 'sleep debt over your last 7 tracked nights (against 7 h)')));
  out.push(sleepStageChart(rows)); const bc = bedtimeChart(rows); if (bc) out.push(bc);
  // sleep against food: only days that have both a tracked night and logged meals
  const both = rows.filter(r => r.fb && r.fb.sleep_min && r.t.n > 0), lo = both.filter(r => r.fb.sleep_min < 360), okk = both.filter(r => r.fb.sleep_min >= 360);
  const line = g => g.length ? `${num(mean(g.map(r => r.t.kcal)))} kcal · ${num(mean(g.map(r => r.t.protein)))} g protein` : '–';
  out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Sleep against food'),
    lo.length >= 3 && okk.length >= 3 ? h('table', { class: 't', style: 'margin-top:8px' }, h('tbody', null,
      h('tr', null, h('td', null, `After under 6 h (${lo.length} days)`), h('td', { class: 'n' }, line(lo))), h('tr', null, h('td', null, `After 6 h or more (${okk.length} days)`), h('td', { class: 'n' }, line(okk)))))
      : h('p', { class: 'small muted', style: 'margin:8px 0 0' }, `Shows what you eat after short nights against normal ones. Needs 3 logged days on each side; so far ${lo.length} short and ${okk.length} normal.`)));
  return out;
}
function burnChart(rows) {
  const rest = restingBurn(); if (rest == null) return null;
  const d = rows.map(r => ({ r, a: r.fb && r.fb.active_kcal != null ? r.fb.active_kcal : null, e: r.t.n ? r.t.kcal : null }));
  if (!d.some(x => x.a != null)) return null;
  const W = 360, H = 210, padL = 42, padB = 22, padT = 10, max = niceMax(Math.max(...d.map(x => Math.max(x.a != null ? rest + x.a : 0, x.e || 0)), 1));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max), svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Calories burned against calories eaten, per day' });
  for (const g of [0, max / 2, max]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), sv('text', { x: padL - 5, y: y(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, num(g)));
  d.forEach((x, i) => { const bx = padL + i * bw + bw * .14, w = Math.max(2, bw * .72), g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(x.r.day)}: ${x.a != null ? 'burned ' + num(rest + x.a) : 'no Fitbit data'}${x.e != null ? ', ate ' + num(x.e) : ''}`, on: { click: () => jumpDay(x.r.day) } });
    g.append(sv('rect', { x: padL + i * bw, y: padT, width: bw, height: H - padT - padB, fill: 'transparent' }));
    if (x.a == null) g.append(sv('circle', { cx: bx + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else g.append(sv('rect', { x: bx, y: y(rest), width: w, height: y(0) - y(rest), fill: 'var(--r-burn)', opacity: .28 }), sv('rect', { x: bx, y: y(rest + x.a), width: w, height: Math.max(1, y(rest) - y(rest + x.a)), fill: 'var(--r-burn)' }));
    if (x.e != null) g.append(sv('rect', { x: bx - 2, y: y(x.e) - 2.5, width: w + 4, height: 5, rx: 2.5, fill: 'var(--ink)' }));
    svg.append(g); });
  xLabels(svg, rows, padL, bw, H);
  return chartFrame('Burned against eaten', `resting ${num(rest)} + Fitbit active · the gap above the dark mark is your deficit`, svg, [['var(--r-burn)', 'Active burn'], ['color-mix(in srgb, var(--r-burn) 28%, transparent)', 'Resting burn'], ['var(--ink)', 'Eaten']]);
}
function viewActivity(rows) {
  if (!rows.some(r => r.fb && r.fb.steps != null)) return [h('div', { class: 'px-card flat empty' }, 'No Fitbit activity in this period yet.')];
  const d = rows.filter(r => r.fb && r.fb.steps != null), mean = k => d.reduce((a, r) => a + (r.fb[k] || 0), 0) / d.length;
  const tile = (v, l) => h('div', { class: 'px-card flat tile' }, h('b', null, v), h('span', null, l));
  const last = d[d.length - 1], f = last.fb, goal = Number(settings().steps_goal) || 8000, rest = restingBurn(), wk = d.slice(-7), top = Math.max(goal, ...wk.map(r => r.fb.steps || 0));
  const stat = (lab, val) => h('div', { class: 'stg' }, h('span', null, lab), h('b', null, val));
  const hero = h('section', { class: 'night move' },
    h('div', { class: 'night-top' },
      h('div', null, h('div', { class: 'px-eyebrow' }, last.day === sgDay() ? 'Today so far' : niceDay(last.day)), h('div', { class: 'big' }, num(f.steps), h('small', null, 'steps')), h('div', { class: 'night-sub' }, f.synced_at ? 'Fitbit synced ' + ago(f.synced_at) : '')),
      miniArc(f.steps / goal, num(f.steps / goal * 100) + '%', `of ${num(goal)}`)),
    h('div', { class: 'spark', role: 'img', 'aria-label': 'Steps over the last 7 tracked days' }, wk.map(r => h('div', { class: 'sp' + (r === last ? ' on' : '') }, h('i', { style: `height:${Math.max(4, Math.round((r.fb.steps || 0) / top * 100))}%` }), h('span', null, shortDay(r.day).split(' ')[0])))),
    h('div', { class: 'stgs' }, stat('Active', f.active_kcal != null ? num(f.active_kcal) + ' kcal' : '–'), stat('Distance', f.distance_km != null ? num(f.distance_km, 1) + ' km' : '–'), stat('Zone min', f.azm != null ? num(f.azm) : '–'), stat('Total burn', rest != null && f.active_kcal != null ? num(rest + f.active_kcal) : '–')));
  return [hero,
    h('div', { class: 'tiles' }, tile(num(mean('steps')), 'avg steps a day'), tile(`${d.filter(r => r.fb.steps >= goal).length}/${d.length}`, `days at ${num(goal)}+ steps`), tile(num(mean('active_kcal')), 'avg active kcal a day'), tile(num(mean('distance_km'), 1) + ' km', 'avg distance a day')),
    burnChart(rows),
    barChart(rows, r => r.fb ? r.fb.steps : null, goal, 'Steps per day', `dashed line = ${num(goal)}`, v => v >= goal ? 'var(--mint)' : 'var(--grape)'),
    barChart(rows, r => r.fb ? r.fb.azm : null, 0, 'Active zone minutes', 'minutes with your heart rate up', () => 'var(--tomato)')].filter(Boolean);
}
/* ---------- WEEK CARD + CALORIES / DEFICIT / BANK CHARTS (v5, 9 Dec 2026, vk's spec) ---------- */
// One rule feeds every average, the week card, the bank and the tiles: a day counts once it is over (not today), on or after his
// start date, nothing on it is still being analysed, and at least half the calorie target was logged (less looks incomplete).
function dayCounts(r) {
  const s = settings();
  return !!r && !r.future && r.day < sgDay() && (!s.start_date || r.day >= s.start_date) && !r.t.waiting && r.t.kcal >= s.kcal_target * 0.5;
}
const dayDef = r => burnFor(r.day, r.fb).kcal - r.t.kcal;
const kcalRange = () => { const t = Number(settings().kcal_target) || 1800; return { lo: t - 300, hi: t * 1.02, t }; };
const sumOf = (a, f) => a.reduce((x, y) => x + f(y), 0);
const dWord = v => v >= 0 ? 'deficit' : 'surplus';
const kgOf = v => num(Math.abs(v) / 7700, 1);
let CLIP = 0;
function rowsBetween(from, to) {
  const today = sgDay(), rows = [], by = {}, fb = {}, wt = {};
  for (const m of meals()) (by[m.day] = by[m.day] || []).push(m);
  for (const x of ((S.data && S.data.fitbit) || [])) fb[x.day] = x;
  for (const x of ((S.data && S.data.weighins) || [])) wt[x.day] = x;
  for (let d = from; d <= to; d = addDays(d, 1)) { const l = d > today ? [] : (by[d] || []); rows.push({ day: d, n: l.length, t: totals(l), out: l.filter(outOfWindow).length, fb: fb[d], w: wt[d], future: d > today }); }
  return rows;
}
// Food charts start on his first day (never on the empty days before it) and always show at least a full week, future days left empty.
function foodAxis(n) {
  const s = settings(), today = sgDay(), back = addDays(today, -(n - 1));
  let first = s.start_date && s.start_date > back ? s.start_date : back; if (first > today) first = today;
  const end = addDays(first, 6) > today ? addDays(first, 6) : today;
  return rowsBetween(first, end);
}
const weekStart = day => addDays(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
function weekRange(mon) { const sun = addDays(mon, 6); return `${dow(mon)} ${mon.slice(5, 7) === sun.slice(5, 7) ? +mon.slice(8) : shortDay(mon)} – ${dow(sun)} ${shortDay(sun)}`; }
function weekSummary(mon) {
  const s = settings(), td = sgDay(), goal = deficitGoal(), K = kcalRange(), rows = rowsBetween(mon, addDays(mon, 6));
  const past = rows.filter(r => r.day < td && (!s.start_date || r.day >= s.start_date)), c = past.filter(dayCounts);
  if (!c.length) return null;
  const bank = Math.round(sumOf(c, dayDef));
  return { mon, n: c.length, left: past.length - c.length, avgEat: sumOf(c, r => r.t.kcal) / c.length, avgDef: bank / c.length, bank, goal, goalNow: goal * c.length,
    inRange: c.filter(r => r.t.kcal >= K.lo && r.t.kcal <= K.hi).length };
}
function weekCard() {
  const td = sgDay(), mon = weekStart(td), K = kcalRange(), rest = restingBurn();
  let w = weekSummary(mon), last = false;
  if (!w) { w = weekSummary(addDays(mon, -7)); last = !!w; }
  const eyebrow = h('div', { class: 'px-eyebrow' }, (last ? 'Last week · ' : 'This week · ') + weekRange(last ? addDays(mon, -7) : mon));
  if (!w) return h('section', { class: 'px-card card week' }, eyebrow, h('p', { class: 'muted', style: 'margin:0' }, 'Your week fills in after your first full day.'));
  const stat = (v, bad, label, sub) => h('div', { class: 'wk-stat' }, h('b', { class: bad ? 'bad' : '' }, num(Math.abs(v))), h('span', null, label, h('small', null, sub)));
  return h('section', { class: 'px-card card week' }, eyebrow,
    last ? h('p', { class: 'small muted', style: 'margin:0' }, 'This week fills in once today ends.') : null,
    h('div', { class: 'wk-stats' },
      stat(w.avgEat, false, 'avg eaten a day', `range ${num(K.lo)}–${num(K.t)}`),
      stat(w.avgDef, w.avgDef < 0, `avg ${dWord(w.avgDef)} a day`, `goal: ${num(w.goal)} deficit`),
      stat(w.bank, w.bank < 0, `${dWord(w.bank)} ${last ? 'that week' : 'so far'} · ≈ ${kgOf(w.bank)} kg`, `${last ? 'goal' : 'goal by now'} ${num(w.goalNow)} deficit`)),
    h('div', { class: 'chips' }, h('span', { class: 'px-chip ' + (w.inRange === w.n ? 'm' : w.inRange ? 'o' : 't') }, `${w.inRange} of ${w.n} day${w.n === 1 ? '' : 's'} in range`),
      w.left ? h('span', { class: 'px-chip' }, `${w.left} left out (looks incomplete)`) : null),
    h('details', null, h('summary', null, 'How this is worked out'),
      h('p', { class: 'small muted' }, `Burned = resting burn (~${rest != null ? num(rest) : '–'}, your BMR) + Fitbit active. Eating more than you burned is a surplus. Today counts once it ends. Days under ${num(K.t * 0.5)} kcal logged look incomplete and are left out. Photo and Fitbit numbers are estimates. Your weight trend has the final say.`)));
}
function weekChip() {
  const w = weekSummary(weekStart(sgDay())); if (!w) return null;
  return h('button', { class: 'px-chip ' + (w.bank < 0 ? 't' : w.bank < w.goalNow ? 'o' : 'm'), type: 'button', on: { click: () => { S.trendTab = 'food'; location.hash = '#trends'; window.scrollTo(0, 0); } } }, `Week: ${num(Math.abs(w.bank))} ${dWord(w.bank)} ›`);
}
const axisText = (x, y, s, anchor = 'end') => sv('text', { x, y, 'text-anchor': anchor, 'font-size': 11, fill: 'var(--ink-2)', 'font-family': 'inherit' }, s);
const haloText = (x, y, s, anchor, fill, weight) => sv('text', { x, y, 'text-anchor': anchor, 'font-size': 12, 'font-weight': weight || 700, fill: fill || 'var(--ink)', 'font-family': 'inherit', stroke: 'var(--paper)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'pointer-events': 'none' }, s);
// DEFICIT / SURPLUS tags at the right edge, drawn under the bars (the right-most slot is today, faded, or a future day).
// Each tag takes the first spot that clears the goal line and the end labels; if none does it is left out.
function zoneTags(svg, W, up, down, busy) {
  const free = yy => busy.every(b => Math.abs(b - (yy - 4)) >= 13);
  const t = (y, s) => sv('text', { x: W - 4, y, 'text-anchor': 'end', 'font-size': 10, 'font-weight': 700, 'letter-spacing': '.08em', fill: 'var(--ink-3)', 'font-family': 'inherit', 'pointer-events': 'none' }, s);
  for (const [cands, word] of [[up, 'DEFICIT'], [down, 'SURPLUS']]) { if (!cands) continue; const yy = cands.find(free); if (yy != null) svg.append(t(yy, word)); }
}
const hitSlot = (g, x, y, w, hgt) => g.append(sv('rect', { x, y, width: w, height: hgt, fill: 'transparent' }));
function kcalChart(rows) {
  const K = kcalRange(), td = sgDay(), whisk = rows.length <= 31;
  if (!rows.some(r => !r.future && r.t.n)) return null;
  const ext = {}; for (const r of rowsBetween(addDays(rows[0].day, -6), rows[rows.length - 1].day)) ext[r.day] = r;
  const roll = rows.map(r => { if (r.future || r.day >= td) return null; const c = []; for (let i = 0; i < 7; i++) { const z = ext[addDays(r.day, -i)]; if (dayCounts(z)) c.push(z.t.kcal); } return c.length ? c.reduce((a, b) => a + b, 0) / c.length : null; });
  const W = 360, H = 214, padL = 40, padB = 22, padT = 12;
  const max = niceMax(Math.max(K.t, ...rows.map(r => r.future || !r.t.n ? 0 : whisk ? Math.max(r.t.high, r.t.kcal) : r.t.kcal), 1));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max), cx = i => padL + i * bw + bw / 2;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Calories eaten per day against your ${num(K.lo)} to ${num(K.t)} range` });
  for (const g of [0, max / 2, max]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), axisText(padL - 5, y(g) + 4, num(g)));
  svg.append(sv('rect', { x: padL, y: y(K.t), width: W - padL, height: y(K.lo) - y(K.t), fill: 'var(--mint)', opacity: .14, 'pointer-events': 'none' }),
    sv('line', { x1: padL, x2: W, y1: y(K.t), y2: y(K.t), stroke: 'var(--mint)', 'stroke-width': 1.5, 'pointer-events': 'none' }));
  let grey = false;
  rows.forEach((r, i) => {
    if (r.future) return;
    const v = r.t.n ? r.t.kcal : null, x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72), isT = r.day === td, ok = dayCounts(r);
    const col = v == null ? null : v > K.hi ? 'var(--tomato)' : v < K.lo ? 'var(--grape)' : 'var(--mint)';
    const label = v == null ? 'nothing logged' : `ate ${num(v)}${r.t.high > r.t.low ? ` (range ${num(r.t.low)}–${num(r.t.high)})` : ''}${isT ? ' so far today' : ok ? '' : ', not counted (looks incomplete)'}`;
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(r.day)}: ${label}`, on: { click: () => jumpDay(r.day), keydown: e => { if (e.key === 'Enter') jumpDay(r.day); } } });
    hitSlot(g, padL + i * bw, padT, bw, H - padT - padB);
    if (v == null) g.append(sv('circle', { cx: cx(i), cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else {
      const bar = { x, y: y(v), width: w, height: Math.max(2, y(0) - y(v)), rx: 5 };
      if (isT) g.append(sv('rect', Object.assign({ fill: v > K.hi ? 'var(--tomato)' : 'var(--ink-3)', opacity: .4 }, bar)), sv('rect', Object.assign({ fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, bar)));
      else { if (!ok) grey = true; g.append(sv('rect', Object.assign({ fill: ok ? col : 'var(--ink-3)', opacity: ok ? 1 : .35 }, bar))); }
      if (whisk && r.t.high > r.t.low) { const c = cx(i), cap = Math.min(5, w / 3); g.append(sv('path', { d: `M${c},${y(r.t.low)}V${y(r.t.high)}M${c - cap},${y(r.t.low)}h${cap * 2}M${c - cap},${y(r.t.high)}h${cap * 2}`, stroke: 'var(--ink-3)', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' })); }
    }
    g.append(sv('title', null, `${niceDay(r.day)}: ${label}`));
    svg.append(g);
  });
  const pts = roll.map((v, i) => v == null ? null : [cx(i), y(v), v]).filter(Boolean);
  if (pts.length) {
    const P = pts.map(p => p[0] + ',' + p[1]).join(' '), [lx, ly, lv] = pts[pts.length - 1], right = lx < W - 80;
    if (pts.length > 1) svg.append(sv('polyline', { points: P, fill: 'none', stroke: 'var(--paper)', 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }),
      sv('polyline', { points: P, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
    svg.append(sv('circle', { cx: lx, cy: ly, r: 4, fill: 'var(--ink)', stroke: 'var(--paper)', 'stroke-width': 2, 'pointer-events': 'none' }), haloText(right ? lx + 8 : lx - 8, ly - 8, 'avg ' + num(lv), right ? 'start' : 'end'));
  }
  xLabels(svg, rows, padL, bw, H);
  const k = rows.filter(dayCounts).length;
  const legend = [['var(--mint)', 'In range'], ['var(--tomato)', `Over ${num(K.t)}`], ['var(--grape)', `Under ${num(K.lo)}`]];
  if (grey) legend.push(['color-mix(in srgb, var(--ink-3) 35%, transparent)', 'Not counted']);
  legend.push(['var(--ink)', '7-day average']);
  return chartFrame('Calories eaten', `band = your range ${num(K.lo)}–${num(K.t)} · line = 7-day average${k < 7 ? ` (${k} day${k === 1 ? '' : 's'} so far)` : ''} · tap a bar`, svg, legend);
}
function deficitChart(rows, goal) {
  const td = sgDay(), pts = rows.map(r => r.future || !r.t.n ? null : r.day === td ? todayProjection(r.t, r.fb).proj : dayDef(r)), vals = pts.filter(v => v != null); if (!vals.length) return null;
  const W = 360, H = 204, padL = 42, padB = 22, padT = 10, hi = niceMax(Math.max(goal, ...vals, 1)), mn = Math.min(0, ...vals), lo = mn < 0 ? -niceMax(-mn) : 0;
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Calorie deficit or surplus per day' });
  for (const g of [...new Set([lo, 0, hi])]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: g === 0 && lo < 0 ? 'var(--ink-3)' : 'var(--grid)', 'stroke-width': 1.5 }), axisText(padL - 5, y(g) + 4, num(Math.abs(g))));
  zoneTags(svg, W, [padT + 11, y(0) - 6], lo < 0 ? [H - padB - 5, y(0) + 14] : null, [y(goal)]);
  let grey = false;
  rows.forEach((r, i) => {
    if (r.future) return;
    const v = pts[i], x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72), isT = r.day === td, ok = dayCounts(r);
    const label = v == null ? 'nothing logged' : isT ? `${dWord(v)} ${num(Math.abs(v))}, projected for today` : `${dWord(v)} ${num(Math.abs(v))} (ate ${num(r.t.kcal)}, burned ~${num(burnFor(r.day, r.fb).kcal)})${ok ? '' : ', not counted (looks incomplete)'}`;
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(r.day)}: ${label}`, on: { click: () => jumpDay(r.day), keydown: e => { if (e.key === 'Enter') jumpDay(r.day); } } });
    hitSlot(g, padL + i * bw, padT, bw, H - padT - padB);
    if (v == null) g.append(sv('circle', { cx: x + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else { const col = v >= goal ? 'var(--mint)' : v >= 0 ? 'var(--orange)' : 'var(--tomato)'; if (!ok && !isT) grey = true;
      g.append(sv('rect', { x, y: Math.min(y(v), y(0)), width: w, height: Math.max(2, Math.abs(y(v) - y(0))), rx: 5, opacity: isT ? .45 : ok ? 1 : .35, fill: isT || ok ? col : 'var(--ink-3)' })); }
    g.append(sv('title', null, `${niceDay(r.day)}: ${label}`));
    svg.append(g);
  });
  xLabels(svg, rows, padL, bw, H);
  svg.append(sv('line', { x1: padL, x2: W, y1: y(goal), y2: y(goal), stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }));
  const legend = [['var(--mint)', 'Deficit, goal met'], ['var(--orange)', 'Deficit, under goal'], ['var(--tomato)', 'Surplus']];
  if (grey) legend.push(['color-mix(in srgb, var(--ink-3) 35%, transparent)', 'Not counted']);
  return chartFrame('Deficit per day', `burn (resting + Fitbit active) minus eaten · dashed = ${num(goal)} goal · faded = today, projected`, svg, legend);
}
// Running total of deficit (above 0) and surplus (below 0) over the counted days, against the goal pace.
function bankChart(rows, goal) {
  const td = sgDay(), pts = []; let cum = 0, gc = 0;
  rows.forEach((r, i) => { if (r.future || r.day >= td) return; const ok = dayCounts(r); if (ok) { cum += dayDef(r); gc += goal; } pts.push({ i, r, v: Math.round(cum), g: gc, ok }); });
  if (!pts.some(p => p.ok)) return null;
  const W = 360, H = 214, padL = 46, padB = 22, padT = 14, vs = [0, ...pts.map(p => p.v), ...pts.map(p => p.g)];
  const mx = Math.max(...vs), mn = Math.min(...vs), hi = mx > 0 ? niceMax(mx) : 0, lo = mn < 0 ? -niceMax(-mn) : 0;
  const bw = (W - padL) / rows.length, cx = i => padL + i * bw + bw / 2, y = v => padT + (H - padT - padB) * (1 - (v - lo) / ((hi - lo) || 1)), y0 = y(0), id = 'bank' + (++CLIP);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Running total of deficit and surplus against the goal pace' });
  for (const g of [...new Set([lo, 0, hi])]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: g === 0 ? 'var(--ink-3)' : 'var(--grid)', 'stroke-width': 1.5 }), axisText(padL - 5, y(g) + 4, num(Math.abs(g))));
  let yb = y(cum) + (cum >= 0 ? -10 : 18), yg = y(gc) - 8;
  if (yb > H - padB - 4) yb = y(cum) - 10; if (yb < padT + 10) yb = y(cum) + 18;
  if (Math.abs(yb - yg) < 16) yg = yb + (yg <= yb ? -16 : 16);
  zoneTags(svg, W, hi > 0 ? [padT + 11, y0 - 6] : null, lo < 0 ? [H - padB - 5, y0 + 14] : null, [yb - 4, yg - 4, y(gc)]);
  const line = [[padL, y0], ...pts.map(p => [cx(p.i), y(p.v)])], end = line[line.length - 1], P = line.map(p => p.join(',')).join(' ');
  const area = [...line, [end[0], y0]].map(p => p.join(',')).join(' ');
  svg.append(sv('defs', null, sv('clipPath', { id: id + 'u' }, sv('rect', { x: padL, y: padT, width: W - padL, height: Math.max(0, y0 - padT) })), sv('clipPath', { id: id + 'd' }, sv('rect', { x: padL, y: y0, width: W - padL, height: Math.max(0, H - padB - y0) }))),
    sv('polygon', { points: area, fill: 'var(--mint)', opacity: .2, 'clip-path': `url(#${id}u)`, 'pointer-events': 'none' }),
    sv('polygon', { points: area, fill: 'var(--tomato)', opacity: .2, 'clip-path': `url(#${id}d)`, 'pointer-events': 'none' }));
  const gl = [[padL, y0], ...pts.map(p => [cx(p.i), y(p.g)]), [W, y(gc)]];
  svg.append(sv('polyline', { points: gl.map(p => p.join(',')).join(' '), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }),
    sv('polyline', { points: P, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
  for (const p of pts) {
    const lab = `running total ${num(Math.abs(p.v))} ${dWord(p.v)}, goal pace ${num(p.g)} deficit${p.ok ? '' : ' (this day not counted)'}`;
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(p.r.day)}: ${lab}`, on: { click: () => jumpDay(p.r.day), keydown: e => { if (e.key === 'Enter') jumpDay(p.r.day); } } });
    hitSlot(g, padL + p.i * bw, padT, bw, H - padT - padB);
    g.append(sv('circle', { cx: cx(p.i), cy: y(p.v), r: 4.5, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 2.5 }), sv('title', null, `${niceDay(p.r.day)}: ${lab}`));
    svg.append(g);
  }
  svg.append(haloText(W - 4, yb, `${num(Math.abs(Math.round(cum)))} ${dWord(cum)} ≈ ${kgOf(cum)} kg`, 'end', cum < 0 ? 'var(--bad)' : 'var(--accent-ink)', 800), haloText(W - 4, yg, `goal ${num(gc)}`, 'end', 'var(--ink-2)', 700));
  xLabels(svg, rows, padL, bw, H);
  return chartFrame('Deficit bank', `running total since ${shortDay(rows[0].day)} · dashed = ${num(goal)} a day goal pace · 7,700 kcal ≈ 1 kg fat`, svg, [['var(--ink)', 'Your total'], ['repeating-linear-gradient(90deg, var(--ink) 0 5px, transparent 5px 9px)', 'Goal pace']]);
}
/* ---------- MACROS TAB (v6, 9 Dec 2026, vk's spec): Food = how much he eats, Macros = what it is made of ---------- */
const MAC = { items: {}, loading: false, src: 'fat' };
// Each macro's share of the day's calories, scaled so the three add up to that day's kcal (P x4, C x4, F x9).
function macroKcal(t) { const p = (+t.protein || 0) * 4, c = (+t.carbs || 0) * 4, f = (+t.fat || 0) * 9, s = p + c + f; return s > 0 ? { p: t.kcal * p / s, c: t.kcal * c / s, f: t.kcal * f / s } : { p: 0, c: 0, f: 0 }; }
function proteinBand() { const w = latestWeight(), t = proteinTarget(); if (!t) return null; return w ? { lo: Math.round(w * 1.6 / 5) * 5, hi: Math.round(w * 2.0 / 5) * 5, t } : { lo: t, hi: t, t }; }
const MCOL = { p: 'var(--sky)', c: 'var(--grape)', f: 'var(--orange)' };
function macroWeek(mon) {
  const td = sgDay(), s = settings(), c = rowsBetween(mon, addDays(mon, 6)).filter(r => r.day < td && (!s.start_date || r.day >= s.start_date) && dayCounts(r));
  if (!c.length) return null;
  const av = k => sumOf(c, r => +r.t[k] || 0) / c.length, mk = c.map(r => macroKcal(r.t)), kc = sumOf(mk, x => x.p + x.c + x.f) || 1, pb = proteinBand();
  return { n: c.length, p: av('protein'), c: av('carbs'), f: av('fat'), fib: av('fibre'), sp: sumOf(mk, x => x.p) / kc, sc: sumOf(mk, x => x.c) / kc, sf: sumOf(mk, x => x.f) / kc,
    cf: sumOf(mk, x => x.c + x.f) / c.length, onP: pb ? c.filter(r => r.t.protein >= pb.lo).length : null };
}
function macroWeekCard() {
  const td = sgDay(), mon = weekStart(td), K = kcalRange(), pb = proteinBand();
  let m = macroWeek(mon), last = false;
  if (!m) { m = macroWeek(addDays(mon, -7)); last = !!m; }
  const eyebrow = h('div', { class: 'px-eyebrow' }, (last ? 'Last week · ' : 'This week · ') + weekRange(last ? addDays(mon, -7) : mon));
  if (!m) return h('section', { class: 'px-card card week' }, eyebrow, h('p', { class: 'muted', style: 'margin:0' }, 'Macros fill in after your first full day.'));
  const stat = (v, label, sub, low) => h('div', { class: 'mc-stat' }, h('b', { class: low ? 'low' : '' }, num(v), h('small', null, ' g')), h('span', null, label), h('small', null, sub));
  const room = pb ? K.t - pb.t * 4 : null, pct = x => num(x * 100);
  return h('section', { class: 'px-card card week' }, eyebrow,
    last ? h('p', { class: 'small muted', style: 'margin:0' }, 'This week fills in once today ends.') : null,
    h('div', { class: 'mc-grid' },
      stat(m.p, 'protein a day', pb ? `your range ${num(pb.lo)}–${num(pb.hi)} g` : 'log your weight for a target', pb && m.p < pb.lo),
      stat(m.c, 'carbs a day', 'no target: shares the room with fat'),
      stat(m.f, 'fat a day', 'no target: shares the room with carbs'),
      stat(m.fib, 'fibre a day', 'no target set')),
    h('div', { class: 'mc-split', role: 'img', 'aria-label': `Calories from protein ${pct(m.sp)}%, carbs ${pct(m.sc)}%, fat ${pct(m.sf)}%` },
      h('i', { style: `width:${m.sp * 100}%;background:${MCOL.p}` }), h('i', { style: `width:${m.sc * 100}%;background:${MCOL.c}` }), h('i', { style: `width:${m.sf * 100}%;background:${MCOL.f}` })),
    h('div', { class: 'mc-split-l small' }, 'Calories from: ', h('b', { style: `color:var(--ink)` }, `protein ${pct(m.sp)}%`), ' · ', h('b', null, `carbs ${pct(m.sc)}%`), ' · ', h('b', null, `fat ${pct(m.sf)}%`)),
    room != null ? h('p', { class: 'mc-budget' }, `After ${num(pb.t)} g protein, ${num(K.t)} leaves ${num(room)} kcal for carbs and fat. ${last ? 'That week' : 'This week'}: `, h('b', { class: m.cf > room * 1.05 ? 'bad' : '' }, `${num(m.cf)} a day.`)) : null,
    pb ? h('div', { class: 'chips' }, h('span', { class: 'px-chip ' + (m.onP === m.n ? 'm' : m.onP ? 'o' : 't') }, `Protein on target: ${m.onP} of ${m.n} day${m.n === 1 ? '' : 's'}`)) : null);
}
function macroChart(rows) {
  const K = kcalRange(), td = sgDay(), pb = proteinBand();
  if (!rows.some(r => !r.future && r.t.n)) return null;
  const W = 360, H = 214, padL = 40, padB = 22, padT = 12, max = niceMax(Math.max(K.t, ...rows.map(r => r.future ? 0 : r.t.kcal), 1));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Calories per day split into protein, carbs and fat' });
  for (const g of [0, max / 2, max]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), axisText(padL - 5, y(g) + 4, num(g)));
  let grey = false;
  rows.forEach((r, i) => {
    if (r.future) return;
    const x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72), isT = r.day === td, ok = dayCounts(r), mk = macroKcal(r.t);
    const pct = v => r.t.kcal ? num(v / r.t.kcal * 100) : '0';
    const label = !r.t.n ? 'nothing logged' : `${num(r.t.kcal)} kcal · protein ${num(r.t.protein)} g (${pct(mk.p)}%) · carbs ${num(r.t.carbs)} g (${pct(mk.c)}%) · fat ${num(r.t.fat)} g (${pct(mk.f)}%)${isT ? ' · so far today' : ok ? '' : ' · not counted (looks incomplete)'}`;
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(r.day)}: ${label}`, on: { click: () => jumpDay(r.day), keydown: e => { if (e.key === 'Enter') jumpDay(r.day); } } });
    hitSlot(g, padL + i * bw, padT, bw, H - padT - padB);
    if (!r.t.n) g.append(sv('circle', { cx: x + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else if (!ok && !isT) { grey = true; g.append(sv('rect', { x, y: y(r.t.kcal), width: w, height: Math.max(2, y(0) - y(r.t.kcal)), rx: 4, fill: 'var(--ink-3)', opacity: .35 })); }
    else { let base = 0; for (const k of ['p', 'c', 'f']) { const v = mk[k]; if (v <= 0) continue; const top = y(base + v), bot = y(base) - (base > 0 ? 1.5 : 0);
        g.append(sv('rect', { x, y: top, width: w, height: Math.max(1, bot - top), rx: 3, fill: MCOL[k], opacity: isT ? .4 : 1 })); base += v; } }
    g.append(sv('title', null, `${niceDay(r.day)}: ${label}`));
    svg.append(g);
  });
  const dash = (v, txt) => { svg.append(sv('line', { x1: padL, x2: W, y1: y(v), y2: y(v), stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }), haloText(W - 4, y(v) - 6, txt, 'end', 'var(--ink-2)', 700)); };
  dash(K.t, `${num(K.t)} kcal`); if (pb) dash(pb.t * 4, `protein ${num(pb.t)} g`);
  xLabels(svg, rows, padL, bw, H);
  const legend = [[MCOL.p, 'Protein'], [MCOL.c, 'Carbs'], [MCOL.f, 'Fat']]; if (grey) legend.push(['color-mix(in srgb, var(--ink-3) 35%, transparent)', 'Not counted']);
  const sec = chartFrame('Where your calories come from', 'each bar = one day · dashed = 1,800 kcal and your protein · tap a bar', svg, legend);
  sec.append(h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'Grams are photo estimates. Each segment is scaled so the bar matches that day’s calories.'));
  return sec;
}
function proteinChart(rows) {
  const pb = proteinBand(), td = sgDay();
  if (!rows.some(r => !r.future && r.t.n)) return null;
  const W = 360, H = 200, padL = 34, padB = 22, padT = 10, max = niceMax(Math.max(pb ? pb.hi : 0, ...rows.map(r => r.future ? 0 : r.t.protein), 1));
  const bw = (W - padL) / rows.length, y = v => padT + (H - padT - padB) * (1 - v / max);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Protein per day against your range' });
  for (const g of [0, max / 2, max]) svg.append(sv('line', { x1: padL, x2: W, y1: y(g), y2: y(g), stroke: 'var(--grid)', 'stroke-width': 1.5 }), axisText(padL - 5, y(g) + 4, num(g)));
  if (pb) svg.append(sv('rect', { x: padL, y: y(pb.hi), width: W - padL, height: y(pb.lo) - y(pb.hi), fill: 'var(--sky)', opacity: .14, 'pointer-events': 'none' }));
  rows.forEach((r, i) => {
    if (r.future) return;
    const v = r.t.n ? r.t.protein : null, x = padL + i * bw + bw * .14, w = Math.max(2, bw * .72), isT = r.day === td, ok = dayCounts(r);
    const label = v == null ? 'nothing logged' : `${num(v)} g protein${isT ? ' so far today' : ok ? '' : ', not counted (looks incomplete)'}`;
    const g = sv('g', { class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${niceDay(r.day)}: ${label}`, on: { click: () => jumpDay(r.day), keydown: e => { if (e.key === 'Enter') jumpDay(r.day); } } });
    hitSlot(g, padL + i * bw, padT, bw, H - padT - padB);
    if (v == null) g.append(sv('circle', { cx: x + w / 2, cy: y(0) - 4, r: 1.6, fill: 'var(--ink-3)', opacity: .6 }));
    else g.append(sv('rect', { x, y: y(v), width: w, height: Math.max(2, y(0) - y(v)), rx: 5, fill: !ok && !isT ? 'var(--ink-3)' : !pb || v >= pb.lo ? 'var(--sky)' : 'var(--orange)', opacity: isT ? .4 : ok ? 1 : .35 }));
    g.append(sv('title', null, `${niceDay(r.day)}: ${label}`));
    svg.append(g);
  });
  if (pb) svg.append(sv('line', { x1: padL, x2: W, y1: y(pb.t), y2: y(pb.t), stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'pointer-events': 'none' }));
  xLabels(svg, rows, padL, bw, H);
  return chartFrame('Protein per day', pb ? (pb.lo !== pb.hi ? `band = ${num(pb.lo)}–${num(pb.hi)} g (1.6–2.0 g per kg) · dashed = ${num(pb.t)} g` : `dashed = ${num(pb.t)} g target`) : 'log your weight to get a target', svg,
    pb ? [['var(--sky)', 'In or above range'], ['var(--orange)', 'Below range']] : null);
}
// Item-level sources need each meal's full analysis (the bundle leaves it out): fetched once per meal and kept for the session.
function loadItems(list) {
  const need = list.filter(m => !MAC.items[m.id] || MAC.items[m.id].at !== (m.analyzed_at || '')); if (!need.length || MAC.loading) return need.length > 0;
  MAC.loading = true; let i = 0;
  const one = async () => { while (i < need.length) { const m = need[i++]; try { const d = await api('meal_get', { id: m.id }); MAC.items[m.id] = { at: m.analyzed_at || '', items: ((d && d.analysis && d.analysis.items) || []).filter(x => x && x.name) }; } catch (e) { MAC.items[m.id] = { at: m.analyzed_at || '', items: [] }; } } };
  Promise.all([one(), one(), one(), one()]).finally(() => { MAC.loading = false; if (S.tab === 'trends' && S.trendTab === 'macros') render(); });
  return true;
}
function sourcesCard(rows) {
  const from = rows[0].day, to = sgDay(), list = meals().filter(m => m.day >= from && m.day <= to && counted(m) && !notFood(m));
  const head = h('div', { class: 'mc-head' }, h('div', null, h('div', { class: 'px-eyebrow' }, 'Biggest sources'), h('div', { class: 'small muted' }, 'per item, from the photo analysis · rough on mixed plates')),
    h('div', { class: 'seg sm' }, [['fat', 'Fat'], ['carbs', 'Carbs']].map(([k, l]) => h('button', { class: 'px-chip' + (MAC.src === k ? ' on' : ''), type: 'button', 'aria-pressed': String(MAC.src === k), on: { click: () => { MAC.src = k; render(); } } }, l))));
  if (!list.length) return null;
  if (loadItems(list)) return h('section', { class: 'px-card card' }, head, h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Loading the item breakdown…'));
  const k = MAC.src, items = [];
  for (const m of list) for (const it of (MAC.items[m.id] || {}).items || []) if (+it[k] > 0) items.push({ m, it });
  items.sort((a, b) => +b.it[k] - +a.it[k]);
  if (!items.length) return h('section', { class: 'px-card card' }, head, h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Item breakdown not available for these meals.'));
  return h('section', { class: 'px-card card' }, head, h('table', { class: 't', style: 'margin-top:8px' },
    h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', { class: 'n' }, k === 'fat' ? 'Fat' : 'Carbs'), h('th', { class: 'n' }, 'kcal'))),
    h('tbody', null, items.slice(0, 8).map(({ m, it }) => h('tr', { class: 'tap', tabindex: '0', on: { click: () => openMeal(m.id), keydown: e => { if (e.key === 'Enter') openMeal(m.id); } } },
      h('td', null, it.name, h('div', { class: 'small muted' }, niceDay(m.day) + ' · ' + (m.title || 'Meal'))), h('td', { class: 'n' }, num(+it[k]) + ' g'), h('td', { class: 'n' }, it.kcal != null ? num(+it.kcal) : '–'))))));
}
function tagTable(rows, n) {
  const from = rows[0].day, period = meals().filter(m => m.day >= from && counted(m) && !notFood(m)), tg = {}, all = sumOf(period, m => +m.kcal || 0) || 1;
  for (const m of period) for (const t of (m.tags || [])) { (tg[t] = tg[t] || { n: 0, k: 0 }); tg[t].n++; tg[t].k += +m.kcal || 0; }
  const tags = Object.entries(tg).sort((a, b) => b[1].k - a[1].k).slice(0, 12);
  if (!tags.length) return null;
  return h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'What you actually eat'), h('div', { class: 'small muted' }, '% of kcal = share of your calories in meals with that tag (a meal can carry several)'),
    h('table', { class: 't', style: 'margin-top:8px' }, h('thead', null, h('tr', null, h('th', null, 'Tag'), h('th', { class: 'n' }, 'Meals'), h('th', { class: 'n' }, '% of kcal'), h('th', { class: 'n' }, 'Avg kcal'))),
      h('tbody', null, tags.map(([t, v]) => h('tr', { class: 'tap', tabindex: '0', on: { click: () => { Object.assign(S.f, { tags: [t], range: String(n), day: null, open: true }); location.hash = '#log'; } } },
        h('td', null, h('span', { class: 'px-chip ' + (TAGC[t] || '') }, t)), h('td', { class: 'n' }, v.n), h('td', { class: 'n' }, num(v.k / all * 100) + '%'), h('td', { class: 'n' }, num(v.k / v.n)))))));
}
function viewMacros(rows, n, tabs, seg) {
  const out = [tabs, macroWeekCard(), seg];
  if (!rows.some(r => !r.future && r.t.n)) { out.push(h('div', { class: 'px-card flat empty' }, 'No analysed meals in this period yet.')); return out; }
  for (const x of [macroChart(rows), proteinChart(rows), sourcesCard(rows), tagTable(rows, n)]) if (x) out.push(x);
  return out;
}
function jumpDay(day) { Object.assign(S.f, { day, q: '', slot: [], place: [], status: [], conf: [], band: [], win: [], tags: [], flags: [] }); location.hash = '#log'; }
function viewTrends() {
  const n = S.trendDays, s = settings(), pt = proteinTarget();
  if (n + 8 > S.range) { S.range = n + 8; refresh(true); }
  const seg = h('div', { class: 'seg' }, [14, 30, 90].map(d => h('button', { class: 'px-chip' + (n === d ? ' on' : ''), type: 'button', 'aria-pressed': String(n === d), on: { click: () => { S.trendDays = d; render(); } } }, d + ' days')));
  const tabs = h('div', { class: 'segtabs', role: 'tablist' }, [['food', 'Food'], ['macros', 'Macros'], ['sleep', 'Sleep'], ['move', 'Activity']].map(([k, l]) => h('button', { type: 'button', role: 'tab', class: S.trendTab === k ? 'on' : '', 'aria-selected': String(S.trendTab === k), on: { click: () => { S.trendTab = k; render(); window.scrollTo(0, 0); } } }, l)));
  if (S.trendTab === 'sleep') return [tabs, seg, ...viewSleep(dayRows(n), n)];
  if (S.trendTab === 'move') return [tabs, seg, ...viewActivity(dayRows(n))];
  const rows = foodAxis(n), past = rows.filter(r => !r.future), logged = past.filter(r => r.t.n > 0), goal = deficitGoal();
  if (S.trendTab === 'macros') return viewMacros(rows, n, tabs, seg);
  const out = [tabs, weekCard(), seg];
  if (!logged.length) { out.push(h('div', { class: 'px-card flat empty' }, 'No analysed meals in this period yet. Trends appear after your first few photos.')); const wc0 = weightChart(); if (wc0) out.push(wc0); return out; }
  const kc = kcalChart(rows); if (kc) out.push(kc);
  const dc = deficitChart(rows, goal); if (dc) out.push(dc);
  const bc = bankChart(rows, goal); if (bc) out.push(bc);
  const cr = past.filter(dayCounts), pDef = cr.length ? sumOf(cr, dayDef) / cr.length : null, aB = cr.length ? sumOf(cr, r => burnFor(r.day, r.fb).kcal) / cr.length : null;
  const mealsIn = past.reduce((a, r) => a + r.n, 0), outN = past.reduce((a, r) => a + r.out, 0), since = past.filter(r => !s.start_date || r.day >= s.start_date).length;
  const tile = (v, l) => h('div', { class: 'px-card flat tile' }, h('b', null, v), h('span', null, l));
  out.push(h('div', { class: 'tiles' },
    tile(aB != null ? num(aB) : '–', 'avg burned a day (resting + Fitbit)' + (aB != null ? '' : ': after your first full day')),
    tile(`${logged.length}/${Math.max(logged.length, since)}`, s.start_date && rows[0].day === s.start_date ? 'days with a logged meal since you started' : 'days with a logged meal'),
    tile(mealsIn ? num(100 - outN / mealsIn * 100) + '%' : '–', `meals inside ${s.window_start}–${s.window_end}`),
    tile(cr.length >= 5 ? num(Math.abs(pDef) * 7 / 7700, 2) + ' kg' : '–', cr.length >= 5 ? (pDef >= 0 ? 'projected fat loss per week at this pace' : 'projected fat gain per week at this pace') : `projected change per week: needs 5 full days (${cr.length} so far)`)));
  const wc = weightChart(); if (wc) out.push(wc);
  const period = meals().filter(m => m.day >= rows[0].day && counted(m));
  const top = [...period].sort((a, b) => b.kcal - a.kcal).slice(0, 5);
  if (top.length) out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Biggest meals'), h('table', { class: 't', style: 'margin-top:8px' }, h('tbody', null, top.map(m => h('tr', { class: 'tap', tabindex: '0', on: { click: () => openMeal(m.id) } }, h('td', null, m.title || 'Meal', h('div', { class: 'small muted' }, niceDay(m.day) + ' · ' + sgHM(m.eaten_at))), h('td', { class: 'n' }, num(m.kcal))))))));
  const wk = ((S.data && S.data.summaries) || []).filter(x => x.kind === 'week')[0];
  if (wk) out.push(verdictCard(wk, 'Weekly review'));
  return out;
}

/* ---------- BODY ---------- */
function viewBody() {
  const today = sgDay(), w = (S.data && S.data.weighins) || [], out = [];
  const kg = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: '30', max: '250', placeholder: 'kg', 'aria-label': 'Weight in kg' });
  const waist = h('input', { type: 'number', inputmode: 'decimal', step: '0.5', min: '40', max: '200', placeholder: 'waist cm (optional)', 'aria-label': 'Waist in cm' });
  const bf = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: '3', max: '70', placeholder: 'body fat % (optional)', 'aria-label': 'Body fat percent' });
  out.push(h('section', { class: 'px-card card f' }, h('div', { class: 'px-eyebrow' }, 'Weigh-in · optional, best at wake-up'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, kg), h('button', { class: 'px-btn mint', type: 'button', on: { click: () => { const v = parseFloat(kg.value); if (!(v >= 30 && v <= 250)) { toast('Enter your weight in kg.'); return; } act(() => api('weigh_set', { day: today, kg: v, waist_cm: parseFloat(waist.value) || null, bf_pct: parseFloat(bf.value) || null, method: 'scale' }), 'Weigh-in saved.'); } } }, 'Save')),
    h('details', null, h('summary', { class: 'small muted' }, 'Add waist or body-fat %'), h('div', { class: 'f2', style: 'margin-top:8px' }, waist, bf))));
  const wc = weightChart(); if (wc) out.push(wc);
  if (w.length) out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Weigh-ins'), h('table', { class: 't', style: 'margin-top:8px' }, h('tbody', null, [...w].reverse().slice(0, 10).map(x => h('tr', null, h('td', null, niceDay(x.day)), h('td', { class: 'n' }, x.kg != null ? num(+x.kg, 1) + ' kg' : '–'), h('td', { class: 'n' }, x.bf_pct != null ? num(+x.bf_pct, 1) + '%' : ''), h('td', { class: 'n' }, h('button', { class: 'link', type: 'button', 'aria-label': 'Delete weigh-in ' + x.day, on: { click: () => act(() => api('weigh_del', { day: x.day }), 'Removed.') } }, 'remove'))))))));
  const ci = ((S.data && S.data.checkins) || []).find(x => x.day === today) || {};
  const scale = (key, label, lo, hi, hint) => { const box = h('div', { class: 'seg' }); for (let i = lo; i <= hi; i++) { const b = h('button', { class: 'px-chip' + (ci[key] === i ? ' on' : ''), type: 'button', 'aria-pressed': String(ci[key] === i), 'aria-label': `${label} ${i}` }, String(i)); b.addEventListener('click', () => { const next = Object.assign({ day: today, hunger: ci.hunger ?? null, energy: ci.energy ?? null, sleep_h: ci.sleep_h ?? null, note: ci.note ?? null }, { [key]: i }); act(() => api('checkin_set', next)); }); box.append(b); } return h('div', { class: 'fg' }, h('span', null, label + ' · ' + hint), box); };
  out.push(h('section', { class: 'px-card card f' }, h('div', { class: 'px-eyebrow' }, 'Today’s check-in · optional, one tap each'),
    scale('hunger', 'Hunger', 1, 5, '1 none, 5 starving'), scale('energy', 'Energy', 1, 5, '1 dead, 5 great'),
    h('p', { class: 'small muted', style: 'margin:0' }, 'These scores sit next to your food tags so you can look for patterns later. This app does not give medical advice.')));
  const fbAll = (S.data && S.data.fitbit) || [], hb = (S.data && S.data.heartbeat) || {};
  if (fbAll.length) out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Fitbit · synced automatically'), h('table', { class: 't', style: 'margin-top:8px' }, h('thead', null, h('tr', null, h('th', null, 'Day'), h('th', { class: 'n' }, 'Steps'), h('th', { class: 'n' }, 'Active'), h('th', { class: 'n' }, 'Sleep'))), h('tbody', null, [...fbAll].reverse().slice(0, 7).map(x => h('tr', null, h('td', { style: 'white-space:nowrap' }, niceDay(x.day)), h('td', { class: 'n' }, num(x.steps)), h('td', { class: 'n' }, x.active_kcal != null ? num(x.active_kcal) : '–'), h('td', { class: 'n' }, x.sleep_min != null ? num(x.sleep_min / 60, 1) + ' h' : '–')))))));
  else out.push(h('section', { class: 'px-card card flat small' }, h('b', null, 'Fitbit: '), hb.fitbit && hb.fitbit.msg ? hb.fitbit.msg : 'not synced yet.'));
  const type = h('select', { 'aria-label': 'Activity type' }, ['walk', 'jog', 'hike', 'strength', 'swim', 'other'].map(x => h('option', { value: x }, x)));
  const mins = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '900', placeholder: 'min', 'aria-label': 'Minutes' });
  const acts = ((S.data && S.data.activities) || []).slice(0, 8);
  out.push(h('section', { class: 'px-card card f' }, h('div', { class: 'px-eyebrow' }, 'Log training · optional'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, type), h('div', { class: 'grow' }, mins), h('button', { class: 'px-btn sky', type: 'button', on: { click: () => { const mv = parseInt(mins.value, 10); if (!(mv > 0 && mv <= 900)) { toast('Enter the minutes.'); return; } act(() => api('activity_add', { day: today, type: type.value, minutes: mv }), 'Training logged.'); } } }, 'Add')),
    acts.length ? h('table', { class: 't' }, h('tbody', null, acts.map(x => h('tr', null, h('td', null, niceDay(x.day)), h('td', null, x.type), h('td', { class: 'n' }, x.minutes != null ? x.minutes + ' min' : ''), h('td', { class: 'n' }, h('button', { class: 'link', type: 'button', on: { click: () => act(() => api('activity_del', { id: x.id }), 'Removed.') } }, 'remove')))))) : null));
  return out;
}

/* ---------- MORE ---------- */
function viewMore() {
  const s = settings(), hb = (S.data && S.data.heartbeat) || null, out = [];
  const stale = !hb || (Date.now() - new Date(hb.ts).getTime()) > 20 * 60000;
  out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Pipeline'),
    h('table', { class: 't', style: 'margin-top:8px' }, h('tbody', null,
      h('tr', null, h('td', null, 'Mac analyser'), h('td', { class: 'n' }, hb ? (stale ? 'asleep or offline' : 'running') : 'never ran')),
      h('tr', null, h('td', null, 'Last check-in'), h('td', { class: 'n' }, hb ? ago(hb.ts) : '–')),
      h('tr', null, h('td', null, 'Waiting for analysis'), h('td', { class: 'n' }, String(meals().filter(m => m.status === 'pending').length))),
      h('tr', null, h('td', null, 'Fitbit sync'), h('td', { class: 'n' }, hb && hb.fitbit ? (hb.fitbit.ok ? 'working · ' + ago(hb.fitbit.ts) : 'needs your login') : '–')),
      h('tr', null, h('td', null, 'Resting burn estimate'), h('td', { class: 'n' }, restingBurn() ? num(restingBurn()) + ' kcal a day' : 'needs your weight')),
      hb && hb.last_error ? h('tr', null, h('td', { colspan: '2', class: 'small muted' }, 'Last error: ' + String(hb.last_error).slice(0, 200))) : null)),
    h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Photos upload instantly from anywhere. The analysis runs on your Mac every minute with Claude Code, and Fitbit syncs every 10 minutes, so results appear while the Mac is awake and online.')));
  const inp = (k, type, ph) => h('input', { type, inputmode: type === 'number' ? 'decimal' : null, value: s[k] ?? '', placeholder: ph || '', 'data-k': k });
  const form = h('section', { class: 'px-card card f' }, h('div', { class: 'px-eyebrow' }, 'Targets'),
    h('div', { class: 'f2' }, h('label', null, 'Calories per day', inp('kcal_target', 'number')), h('label', null, 'Protein target (g)', inp('protein_target_g', 'number', 'auto'))),
    h('div', { class: 'f2' }, h('label', null, 'Window opens', inp('window_start', 'time')), h('label', null, 'Window closes', inp('window_end', 'time'))),
    h('div', { class: 'f2' }, h('label', null, 'Height cm', inp('height_cm', 'number')), h('label', null, 'Age', inp('age', 'number', '21'))),
    h('div', { class: 'f2' }, h('label', null, 'Deficit goal (kcal a day)', inp('deficit_goal', 'number', 'auto ' + deficitGoal())), h('label', null, 'Fallback burn (kcal)', inp('tdee_est', 'number'))),
    h('label', null, 'Tell the analyser about your food (veg or non-veg, who cooks, usual oil, things you never eat)', (() => { const t = h('textarea', { maxlength: '800', 'data-k': 'analyser_notes' }); t.value = s.analyser_notes || ''; return t; })()));
  form.append(h('button', { class: 'px-btn mint wide', type: 'button', on: { click: () => {
    const next = Object.assign({}, (S.data && S.data.settings) || {});
    for (const el of form.querySelectorAll('[data-k]')) { const k = el.dataset.k, v = el.value.trim(); if (el.type === 'number') next[k] = v === '' ? null : Number(v); else next[k] = v || null; }
    if (!(next.kcal_target >= 800 && next.kcal_target <= 6000)) { toast('Calories per day should be between 800 and 6000.'); return; }
    if (hm2min(next.window_start) == null || hm2min(next.window_end) == null) { toast('Set both window times.'); return; }
    if (!next.tdee_est) next.tdee_est = DEF.tdee_est;
    act(() => api('settings_set', { settings: next }), 'Targets saved.'); } } }, 'Save targets'));
  out.push(form);
  const foods = (S.data && S.data.foods) || [];
  out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'My dishes · the analyser reuses these'), foods.length ? h('table', { class: 't', style: 'margin-top:8px' }, h('tbody', null, foods.map(fd => h('tr', null, h('td', null, fd.name, fd.serving ? h('div', { class: 'small muted' }, fd.serving) : null), h('td', { class: 'n' }, num(fd.kcal) + ' kcal'), h('td', { class: 'n' }, num(fd.protein) + 'g P'), h('td', { class: 'n' }, h('button', { class: 'link', type: 'button', on: { click: () => act(() => api('food_del', { id: fd.id }), 'Removed.') } }, 'remove')))))) : h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'None yet. Open a meal, fix its numbers, and tick “Remember this as one of my dishes”.')));
  out.push(h('section', { class: 'px-card card' }, h('div', { class: 'px-eyebrow' }, 'Tools'), h('div', { class: 'row', style: 'margin-top:10px' },
    h('a', { class: 'px-btn sm ghost', href: '/prd.html' }, 'Read the PRD'),
    h('button', { class: 'px-btn sm ghost', type: 'button', on: { click: exportCsv } }, 'Export CSV'),
    h('button', { class: 'px-btn sm ghost', type: 'button', on: { click: () => { const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); const nx = cur === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = nx; try { localStorage.setItem('cut-theme', nx); } catch (_) {} } } }, 'Light / dark'),
    h('a', { class: 'px-btn sm ghost', href: '/api/logout' }, 'Log out'))));
  return out;
}
function exportCsv() {
  const cols = ['day', 'time', 'slot', 'place', 'title', 'kcal', 'kcal_low', 'kcal_high', 'protein', 'carbs', 'fat', 'fibre', 'confidence', 'tags', 'status', 'edited', 'note'];
  const esc = v => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = meals().map(m => [m.day, sgHM(m.eaten_at), m.slot, m.place, m.title, m.kcal, m.kcal_low, m.kcal_high, m.protein, m.carbs, m.fat, m.fibre, m.confidence, (m.tags || []).join(' '), m.status, m.edited, m.note].map(esc).join(','));
  const blob = new Blob([cols.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' }); const name = `cut-meals-${sgDay()}.csv`, file = typeof File === 'function' ? new File([blob], name, { type: 'text/csv' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`Exported ${rows.length} meals.`);
}

/* ---------- render + routing ---------- */
const VIEWS = { snap: viewSnap, log: viewLog, trends: viewTrends, body: viewBody, more: viewMore };
function render() {
  if (sheetOpen) return; // sheet content owns the screen; repaint when it closes
  if (VOL.drag) return; // never rebuild a card under a thumb that is mid-slide; the save that follows repaints
  const view = $('#view'), ae = document.activeElement;
  if (ae && view.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== 'range' && S.data) { paintChrome(); return; } // never yank focus while typing (a slider is not typing: its card must show the saved numbers)
  const y = window.scrollY;
  let kids;
  if (!S.data && !S.err) kids = [h('p', { class: 'boot' }, 'Loading…')];
  else if (!S.data && S.tab !== 'snap') kids = [h('div', { class: 'px-card card err-card' }, h('b', null, 'Could not load. '), S.err || '', h('div', { style: 'margin-top:10px' }, h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => refresh() } }, 'Retry')))];
  else { try { kids = VIEWS[S.tab](); } catch (e) { console.error(e); kids = [h('div', { class: 'px-card card err-card' }, 'Something broke drawing this screen: ' + e.message, h('div', { style: 'margin-top:10px' }, h('button', { class: 'px-btn sm butter', type: 'button', on: { click: () => location.reload() } }, 'Reload')))]; } }
  view.replaceChildren(...kids.flat().filter(Boolean));
  paintChrome(); window.scrollTo(0, y);
}
function paintChrome() {
  document.querySelectorAll('#tabs a').forEach(a => { const on = a.dataset.tab === S.tab; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#topDay').textContent = `${dow(sgDay())} ${shortDay(sgDay())}`;
  const p = $('#pipe'), hb = S.data && S.data.heartbeat, waiting = meals().filter(m => m.status === 'pending').length + S.queue.length;
  const stale = !hb || (Date.now() - new Date(hb.ts).getTime()) > 20 * 60000;
  p.className = 'pipe ' + (!S.data ? 'warn' : stale ? (waiting ? 'bad' : 'warn') : '');
  p.replaceChildren(h('i'), !S.data ? (S.err ? 'offline' : '') : waiting ? `${waiting} analysing` : stale ? 'Mac asleep' : 'all analysed');
}
function route() {
  const t = (location.hash || '#snap').slice(1); const next = VIEWS[t] ? t : 'snap';
  const changed = next !== S.tab; S.tab = next; render(); if (changed) window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if (sheetOpen) return; route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(true); pump(); } });
setInterval(() => { if (document.hidden || sheetOpen || VOL.drag || Date.now() - VOL.t < 6000) return; const active = S.queue.length || meals().some(m => m.status === 'pending'); if (active || (Date.now() % 120000) < 15000) refresh(true); }, 15000);
window.addEventListener('error', e => { console.error('app error', e.message); });

(async function boot() {
  try { const th = localStorage.getItem('cut-theme'); if (th) document.documentElement.dataset.theme = th; } catch (_) {}
  S.tab = VIEWS[(location.hash || '').slice(1)] ? location.hash.slice(1) : 'snap';
  await idb.open(); S.queue = (await idb.all()).map(x => Object.assign(x, { state: 'queued' }));
  render(); await refresh(); pump();
})();

// ---- home-screen (standalone) app behaviour ----
const STANDALONE = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
if (STANDALONE) document.documentElement.classList.add('standalone');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
// No browser reload button on the home screen: tapping the status pill refreshes.
$('#pipe').addEventListener('click', () => { refresh(true); pump(); toast('Refreshed'); });
$('#pipe').style.cursor = 'pointer';
// Swipe a sheet down to close it (only when it is scrolled to the top).
(() => { let y0 = null; const sh = $('#sheet');
  sh.addEventListener('touchstart', e => { const box = sh.querySelector('.sheet-in'); y0 = box && box.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sh.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 110) closeSheet(); y0 = null; }, { passive: true });
})();
// Block pinch and double-tap zoom so it behaves like an app, not a page.
document.addEventListener('gesturestart', e => e.preventDefault());
