// This module is bundled with the rehearsal HTML. No public static assets.
import zip from './receiver.zip';
import page from './rehearsal.html';

export default {
  fetch(request) {
    const headers = {
      'Cache-Control': 'private, no-store, no-transform',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; connect-src http://127.0.0.1:18180",
      'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    };
    const path = new URL(request.url).pathname;
    if (path !== '/' && path !== '/receiver.zip') return new Response(null, {status: 404, headers});
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
    }
    if (path === '/receiver.zip') {
      headers['Content-Type'] = 'application/zip';
      headers['Content-Disposition'] = 'attachment; filename="180-Live-Receiver-3.zip"';
      return new Response(request.method === 'HEAD' ? null : zip, {status: 200, headers});
    }
    headers['Content-Type'] = 'text/html; charset=utf-8';
    return new Response(request.method === 'HEAD' ? null : page, {headers});
  }
};
