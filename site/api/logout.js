module.exports = async (req, res) => {
  res.setHeader('Set-Cookie', '__Host-cut=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
  res.statusCode = 302;
  res.setHeader('Location', '/login.html');
  res.end();
};
