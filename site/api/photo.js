const rpc = require('./_rpc');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
module.exports = async (req, res) => {
  const id = String(req.query.id || '');
  if (!UUID.test(id)) return res.status(400).end('bad id');
  try {
    const d = await rpc('photo', { id, thumb: req.query.t === '1' });
    if (!d || !d.b64) return res.status(404).end('not found');
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    return res.status(200).send(Buffer.from(d.b64, 'base64'));
  } catch (e) { return res.status(502).end('store error'); }
};
