// Server-side only: the browser never sees FAT_SECRET or the Supabase key.
module.exports = async function rpc(op, data) {
  const r = await fetch(process.env.SUPABASE_URL + '/rest/v1/rpc/fat_rpc', {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: process.env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + process.env.SUPABASE_ANON_KEY },
    body: JSON.stringify({ p_secret: process.env.FAT_SECRET, p_op: op, p_data: data ?? {} }),
  });
  if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error('store ' + r.status + ' ' + t.slice(0, 200)); e.status = r.status; throw e; }
  return r.json();
};
