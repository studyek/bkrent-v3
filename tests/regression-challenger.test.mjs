import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(err => (err ? reject(err) : resolvePort(port)));
    });
  });
}

async function waitForReady(baseUrl, child, logs) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}\n${logs.join('')}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/catalog`);
      if (res.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}\n${logs.join('')}`);
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, text, json };
}

describe('BKRent V3 challenger boundary, concurrency & regression checks', () => {
  let baseUrl = '';
  let child = null;
  const logs = [];

  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(
      process.execPath,
      [join(ROOT, 'scripts', 'local.mjs'), '--port', String(port), '--host', '127.0.0.1'],
      { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    child.stdout?.on('data', c => logs.push(c.toString()));
    child.stderr?.on('data', c => logs.push(c.toString()));
    await waitForReady(baseUrl, child, logs);
  });

  after(async () => {
    if (child && child.exitCode === null) {
      child.kill();
      await new Promise(res => {
        const t = setTimeout(res, 2000);
        child.once('exit', () => {
          clearTimeout(t);
          res();
        });
      });
    }
  });

  it('enforces atomic optimistic concurrency across 10 parallel POSTs with the same version', async () => {
    const created = await postJson(`${baseUrl}/api/v2/session`, {});
    assert.equal(created.status, 200);
    const sid = created.json.id;

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        postJson(`${baseUrl}/api/v2/session/${sid}`, {
          version: 0,
          action: 'chat',
          data: { text: `Parallel-${idx}`, role: 'Sinh viên' },
        })
      )
    );

    const ok = results.filter(r => r.status === 200);
    const conflict = results.filter(r => r.status === 409);
    assert.equal(ok.length, 1, `Expected exactly 1x200, got ${ok.length}`);
    assert.equal(conflict.length, 9, `Expected 9x409, got ${conflict.length}`);

    const current = await (await fetch(`${baseUrl}/api/v2/session/${sid}`)).json();
    assert.equal(current.version, 1);
    assert.equal(current.state.messages.length, 1);
  });

  it('accumulates duplicate product IDs in order lines before stock validation and handles >4KB Vietnamese UTF-8 payloads', async () => {
    const created = await postJson(`${baseUrl}/api/v2/session`, {});
    const sid = created.json.id;

    // HT01 stock=7: 4 + 4 = 8 -> 400
    const over = await postJson(`${baseUrl}/api/v2/session/${sid}`, {
      version: 0,
      action: 'order',
      data: {
        items: [
          { id: 'HT01', qty: 4, duration: 1, unit: 'day' },
          { id: 'HT01', qty: 4, duration: 2, unit: 'day' },
        ],
        address: 'Cổng Parabol',
      },
    });
    assert.equal(over.status, 400);

    // HT01 stock=7: 3 + 4 = 7 with >8KB Vietnamese notes -> 200
    const vnNotes = 'Đơn đặt hàng dụng cụ học tập Đại học Bách khoa Hà Nội. '.repeat(120);
    assert.ok(Buffer.byteLength(vnNotes, 'utf8') > 4096);
    const exact = await postJson(`${baseUrl}/api/v2/session/${sid}`, {
      version: 0,
      action: 'order',
      data: {
        items: [
          { id: 'HT01', qty: 3, duration: 1, unit: 'day' },
          { id: 'HT01', qty: 4, duration: 2, unit: 'day' },
        ],
        address: 'Cổng Parabol',
        notes: vnNotes,
      },
    });
    assert.equal(exact.status, 200);
  });

  it('regression: public/app/index.html redirect stub must preserve location.search and location.hash', () => {
    const stubHtml = readFileSync(join(ROOT, 'public', 'app', 'index.html'), 'utf8');
    // Static <meta http-equiv="refresh" content="0; url=../"> drops ?role=admin&mode=demo-local and #role=...
    assert.match(
      stubHtml,
      /location\.search|redirect\.js/i,
      'public/app/index.html drops query string and hash on static hosts (SPEC.md §3.2 requires preserving location.search and location.hash)'
    );
  });

  it('regression: POST /api/v2/session/:id must reject boolean version=false with 409 instead of coercing to 0', async () => {
    const created = await postJson(`${baseUrl}/api/v2/session`, {});
    const sid = created.json.id;

    const res = await postJson(`${baseUrl}/api/v2/session/${sid}`, {
      version: false,
      action: 'chat',
      data: { text: 'boolean version coercion check', role: 'Sinh viên' },
    });
    assert.equal(
      res.status,
      409,
      `Expected 409 for non-integer boolean version=false, got ${res.status}`
    );
  });
});
