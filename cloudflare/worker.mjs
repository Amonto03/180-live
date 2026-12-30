// The YouTube helper is a static asset to keep the Worker bundle small.
import zip from './receiver.zip';
import page from './rehearsal.html';

export default {
  async fetch(request, env) {
    const headers = {
      'Cache-Control': 'private, no-store, no-transform',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; connect-src http://127.0.0.1:18180 ws://127.0.0.1:18182",
      'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    };
    const path = new URL(request.url).pathname;
    if (!['/', '/receiver.zip', '/youtube.zip'].includes(path)) return new Response(null, {status: 404, headers});
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
    }
    if (path === '/youtube.zip') {
      // Pass only the allowlisted path and method. Always serve the complete package.
      const asset = await env.ASSETS.fetch(new Request(new URL(path, request.url), {method: request.method}));
      if (asset.status !== 200) return new Response(null, {status: 404, headers});
      headers['Content-Type'] = 'application/zip';
      headers['Content-Disposition'] = 'attachment; filename="180-Live-YouTube.zip"';
      return new Response(request.method === 'HEAD' ? null : asset.body, {headers});
    }
    if (path === '/receiver.zip') {
      headers['Content-Type'] = 'application/zip';
      headers['Content-Disposition'] = 'attachment; filename="180-Live-Receiver-4.zip"';
      return new Response(request.method === 'HEAD' ? null : zip, {status: 200, headers});
    }
    headers['Content-Type'] = 'text/html; charset=utf-8';
    return new Response(request.method === 'HEAD' ? null : page, {headers});
  }
};
