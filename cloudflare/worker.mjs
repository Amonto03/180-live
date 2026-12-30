// This module is bundled with the rehearsal HTML. No public static assets.
import page from './rehearsal.html';

export default {
  fetch(request) {
    const headers = {
      'Cache-Control': 'private, no-store, no-transform',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; connect-src 'none'",
      'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    };
    if (new URL(request.url).pathname !== '/') return new Response(null, {status: 404, headers});
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
    }
    headers['Content-Type'] = 'text/html; charset=utf-8';
    return new Response(request.method === 'HEAD' ? null : page, {headers});
  }
};
