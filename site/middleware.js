import { next } from '@vercel/edge';

export const config = {
  matcher: ['/((?!api/login|api/logout|login\\.html|login\\.js|robots\\.txt|manifest\\.webmanifest|icon-180\\.png|icon-512\\.png|_vercel|favicon\\.ico).*)'],
};

async function expected() {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(process.env.COOKIE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(process.env.SITE_PASSWORD));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default async function middleware(request) {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)__Host-cut=([a-f0-9]{64})/);
  if (m && m[1] === (await expected())) return next();
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return new Response(JSON.stringify({ error: 'not signed in' }), { status: 401, headers: { 'content-type': 'application/json' } });
  return Response.redirect(new URL('/login.html', request.url), 302);
}
