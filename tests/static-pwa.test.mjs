import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC_DIR = join(ROOT, 'public');

const REQUIRED_ASSETS = [
  'bkrent-symbol.png',
  'bkrent-logo.webp',
  'icon-192.png',
  'icon-512.png',
  'qr-bkrent-v3.png',
  'product-ht01.webp',
  'product-ht02.webp',
  'product-cn01.webp',
  'product-cn02.webp',
  'product-tt01.webp',
  'product-kt01.webp',
  'product-tt02.webp',
  'product-sk01.webp',
  'product-sh01.webp',
  'product-dv01.webp',
  'product-dv02.webp',
  'product-dv03.webp',
  'product-sv01.webp',
  'product-sv02.webp',
  'v2.css',
  'v2.js',
  'v3-engine.js',
  'manifest.webmanifest',
  'sw.js',
  'index.html',
  'v1.html',
];

function readPublic(relPath) {
  return readFileSync(join(PUBLIC_DIR, relPath), 'utf8');
}

describe('BKRent V3 static PWA & GitHub Pages subpath safety tests', () => {
  it('has all 18 synced V3 images, QR PNG, V3 scripts/styles, and PWA files in public/', () => {
    for (const file of REQUIRED_ASSETS) {
      assert.ok(existsSync(join(PUBLIC_DIR, file)), `Missing public/${file}`);
    }
  });

  it('has valid standalone manifest.webmanifest with 192x192 & 512x512 icons and relative start_url/scope', () => {
    const raw = readPublic('manifest.webmanifest');
    const manifest = JSON.parse(raw);

    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.name && manifest.short_name, 'manifest must specify name and short_name');
    assert.ok(
      manifest.start_url && !manifest.start_url.startsWith('/'),
      `start_url must be relative for subpath hosting, got: ${manifest.start_url}`
    );
    assert.ok(
      manifest.scope && !manifest.scope.startsWith('/'),
      `scope must be relative for subpath hosting, got: ${manifest.scope}`
    );

    assert.ok(Array.isArray(manifest.icons), 'manifest.icons must be an array');
    const icon192 = manifest.icons.find((i) => i.sizes === '192x192');
    const icon512 = manifest.icons.find((i) => i.sizes === '512x512');
    assert.ok(icon192, 'manifest must include a 192x192 icon');
    assert.ok(icon512, 'manifest must include a 512x512 icon');
    assert.equal(icon192.type, 'image/png');
    assert.equal(icon512.type, 'image/png');
    assert.ok(!icon192.src.startsWith('/'), `icon192.src must be relative, got: ${icon192.src}`);
    assert.ok(!icon512.src.startsWith('/'), `icon512.src must be relative, got: ${icon512.src}`);
  });

  it('configures sw.js without precaching /v2, using ignoreSearch: true and relative scope base', () => {
    const sw = readPublic('sw.js');

    assert.ok(!/['"`]\/v2['"`]/.test(sw), 'sw.js must NOT precache /v2');
    assert.match(sw, /ignoreSearch\s*:\s*true/, 'sw.js must use { ignoreSearch: true }');
    assert.match(
      sw,
      /self\.registration\.scope/,
      'sw.js must derive relative base from self.registration.scope'
    );
    assert.match(sw, /qr-bkrent-v3\.png/, 'sw.js should precache qr-bkrent-v3.png');
  });

  it('contains zero /cdn-cgi/ references and zero broken root-absolute asset links', () => {
    const filesToScan = [
      'index.html',
      'v1.html',
      'v2.js',
      'v2.css',
      'manifest.webmanifest',
      'sw.js',
    ];
    const rootAbsoluteAssetPattern =
      /(?:['"`(]|url\(\s*['"]?)\/(?:product-|v2\.|manifest\.|sw\.js|bkrent-|icon-)/;

    for (const file of filesToScan) {
      const content = readPublic(file);
      assert.ok(!content.includes('/cdn-cgi/'), `${file} must not contain /cdn-cgi/`);
      assert.ok(
        !rootAbsoluteAssetPattern.test(content),
        `${file} contains broken root-absolute asset link matching ${rootAbsoluteAssetPattern}`
      );
    }
  });

  it('keeps public/app/index.html as a lightweight redirect stub to ../', () => {
    const stubPath = join(PUBLIC_DIR, 'app', 'index.html');
    assert.ok(existsSync(stubPath), 'public/app/index.html must exist');
    const stub = readFileSync(stubPath, 'utf8');
    assert.ok(stub.length < 2048, `public/app/index.html should be a lightweight redirect stub (<2KB), got ${stub.length} bytes`);
    assert.ok(stub.includes('../'), 'public/app/index.html must redirect to ../');
    assert.ok(!/<main\b/i.test(stub), 'public/app/index.html must not duplicate full app shell');
  });

  it('wires GitHub Pages static localStorage fallback, #installBtn, and #qrBtn in v2.js / index.html', () => {
    const v2js = readPublic('v2.js');
    const indexHtml = readPublic('index.html');

    assert.match(v2js, /github\.io/, 'v2.js must detect github.io static hosting');
    assert.match(v2js, /localStorage/, 'v2.js must use localStorage in static mode');
    assert.match(v2js, /v3-engine\.js/, 'v2.js must share isomorphic v3-engine.js');
    assert.match(v2js, /createInitialState/, 'v2.js must use createInitialState in static mode');
    assert.match(v2js, /applyV3Action/, 'v2.js must use applyV3Action in static mode');
    assert.match(v2js, /installBtn/, 'v2.js must wire #installBtn');
    assert.match(v2js, /qrBtn/, 'v2.js must wire #qrBtn');
    assert.match(indexHtml, /apple-mobile-web-app-capable/, 'index.html should include iOS PWA meta tags');
  });
});
