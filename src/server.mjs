import { api } from './api.mjs';

const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml'
};

const v3Routes = new Set(['/', '/app', '/v2', '/admin', '/delivery']);
const trailingSlashRedirects = new Set([
  '/app/',
  '/v2/',
  '/admin/',
  '/delivery/',
  '/v1/',
  '/quay/',
  '/app-v1/'
]);
const v1Routes = new Set(['/v1', '/quay', '/app-v1']);
const binaryExts = new Set(['png', 'webp', 'ico']);

export function app(assets) {
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        const { pathname, search } = url;
        if (pathname.startsWith('/api/')) return await api(request, env.DB);
        if (!['GET', 'HEAD'].includes(request.method)) {
          return new Response('Method not allowed', { status: 405 });
        }

        if (trailingSlashRedirects.has(pathname)) {
          const target = pathname.slice(0, -1) + search;
          return new Response(null, { status: 302, headers: { Location: target } });
        }

        let name;
        if (v3Routes.has(pathname)) {
          name = 'index.html';
        } else if (v1Routes.has(pathname)) {
          name = 'v1.html';
        } else {
          name = pathname.slice(1);
          if (!Object.hasOwn(assets, name)) {
            const stripped = name.replace(/^(?:admin|delivery|v2|app|v1|quay|app-v1)\//, '');
            if (stripped && Object.hasOwn(assets, stripped)) {
              name = stripped;
            }
          }
        }

        if (!Object.hasOwn(assets, name)) {
          return new Response('Không tìm thấy trang', { status: 404 });
        }

        const ext = name.split('.').at(-1)?.toLowerCase() ?? '';
        const data = binaryExts.has(ext)
          ? Uint8Array.from(atob(assets[name]), s => s.charCodeAt(0))
          : assets[name];

        return new Response(request.method === 'HEAD' ? null : data, {
          headers: {
            'Content-Type': types[ext] || 'application/octet-stream',
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy':
              "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
          }
        });
      } catch (e) {
        console.error('BKRent request failed', e.message);
        return Response.json(
          { error: 'Máy chủ tạm thời không xử lý được yêu cầu. Vui lòng thử lại.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }
  };
}
