// This module is bundled with the rehearsal HTML. No public static assets.
import page from '../180-Live.html';

export default {
  fetch(request, env, ctx) {
    const headers = {
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    };
    // Only trust Cloudflare's authenticated request context, never client headers.
    if (!ctx.access) return new Response('Cloudflare Access required', {status: 403, headers});
    if (new URL(request.url).pathname !== '/') return new Response(null, {status: 404, headers});
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
    }
    headers['Content-Type'] = 'text/html; charset=utf-8';
    return new Response(request.method === 'HEAD' ? null : page, {headers});
  }
};
