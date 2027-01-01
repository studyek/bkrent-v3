import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const V3_PRODUCT_IMAGES = [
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
];

const EXPECTED_CATALOG_IDS = [
  'HT01', 'HT02', 'CN01', 'CN02', 'TT01', 'KT01', 'TT02', 'SK01', 'SH01',
  'DV01', 'DV02', 'DV03',
  'SV01', 'SV02',
];

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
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
    } catch {
      // retry until deadline
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}\n${logs.join('')}`);
}

async function apiJson(baseUrl, path, { method = 'GET', body, headers = {} } = {}) {
  const init = {
    method,
    headers: { ...headers },
  };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON response
  }
  return { res, text, json };
}

describe('BKRent V3 Node.js + SQLite acceptance & lifecycle tests', () => {
  let baseUrl = '';
  let child = null;
  let tempDataDir = '';
  const logs = [];

  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    tempDataDir = mkdtempSync(join(tmpdir(), 'bkrent-v3-test-'));

    child = spawn(
      process.execPath,
      [join(ROOT, 'scripts', 'local.mjs'), '--port', String(port), '--host', '127.0.0.1'],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          PORT: String(port),
          BKRENT_DATA_DIR: tempDataDir,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    child.stdout?.on('data', (chunk) => logs.push(chunk.toString()));
    child.stderr?.on('data', (chunk) => logs.push(chunk.toString()));

    await waitForReady(baseUrl, child, logs);
  });

  after(async () => {
    if (child && child.exitCode === null) {
      child.kill();
      await new Promise((resolveExit) => {
        const t = setTimeout(resolveExit, 2000);
        child.once('exit', () => {
          clearTimeout(t);
          resolveExit();
        });
      });
    }
    if (tempDataDir) {
      rmSync(tempDataDir, { recursive: true, force: true });
    }
  });

  it('serves all V3 page routes and trailing-slash subroutes with valid relative assets', async () => {
    const routes = ['/', '/app', '/v2', '/admin', '/delivery'];
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      assert.match(res.headers.get('content-type') || '', /text\/html/i, `${route} should be HTML`);
      const html = await res.text();
      assert.match(html, /v2\.css/, `${route} should reference v2.css`);
      assert.match(html, /v2\.js/, `${route} should reference v2.js`);
      assert.match(html, /manifest\.webmanifest/, `${route} should reference manifest.webmanifest`);
    }

    const trailingRoutes = ['/admin/', '/delivery/', '/v2/', '/app/'];
    for (const route of trailingRoutes) {
      const res = await fetch(`${baseUrl}${route}`, { redirect: 'follow' });
      assert.equal(res.status, 200, `Expected 200 after following ${route}`);
      assert.match(res.headers.get('content-type') || '', /text\/html/i, `${route} should resolve to HTML`);
      const resolvedBase = res.url;
      for (const relAsset of ['./v2.css?v=3', './v2.js?v=3', './manifest.webmanifest', './bkrent-symbol.png']) {
        const assetUrl = new URL(relAsset, resolvedBase).toString();
        const assetRes = await fetch(assetUrl);
        assert.equal(assetRes.status, 200, `Relative asset ${relAsset} from ${route} (${resolvedBase}) -> ${assetUrl} should return 200`);
      }
    }
  });

  it('preserves all V1 compatibility routes and V1 SQLite APIs', async () => {
    for (const route of ['/v1', '/quay', '/app-v1']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for V1 route ${route}`);
      assert.match(res.headers.get('content-type') || '', /text\/html/i);
    }

    for (const [trailing, target] of [
      ['/quay/', '/quay'],
      ['/v1/', '/v1'],
    ]) {
      const redir = await fetch(`${baseUrl}${trailing}?quay=1&t=check`, { redirect: 'manual' });
      assert.equal(redir.status, 302, `Expected 302 redirect for ${trailing}`);
      assert.equal(
        redir.headers.get('location'),
        `${target}?quay=1&t=check`,
        `Expected ${trailing} to redirect to ${target} preserving query string`
      );
      const followed = await fetch(`${baseUrl}${trailing}?quay=1&t=check`, { redirect: 'follow' });
      assert.equal(followed.status, 200);
      assert.match(followed.headers.get('content-type') || '', /text\/html/i);
    }

    const catalog = await apiJson(baseUrl, '/api/catalog');
    assert.equal(catalog.res.status, 200);
    assert.ok(Array.isArray(catalog.json?.products), 'V1 /api/catalog should return products array');
    assert.equal(catalog.json.products.length, 3);

    const createdRoom = await apiJson(baseUrl, '/api/rooms', {
      method: 'POST',
      body: { title: 'Phiên test V1', pickup: 'Cổng Trần Đại Nghĩa' },
    });
    assert.equal(createdRoom.res.status, 201);
    assert.match(createdRoom.json?.id || '', /^[a-f0-9]{10}$/);
    assert.match(createdRoom.json?.secret || '', /^[a-f0-9]{32}$/);

    const roomInfo = await apiJson(baseUrl, `/api/rooms/${createdRoom.json.id}`);
    assert.equal(roomInfo.res.status, 200);
    assert.equal(roomInfo.json?.room?.id, createdRoom.json.id);
    assert.equal(roomInfo.json?.products?.length, 3);
  });

  it('serves all 18 V3 images, QR code, PWA files, and V3 CSS/JS with exact Content-Types', async () => {
    const assetChecks = [
      ...V3_PRODUCT_IMAGES.map((name) => [name, /^image\/webp/i]),
      ['bkrent-logo.webp', /^image\/webp/i],
      ['bkrent-symbol.png', /^image\/png/i],
      ['icon-192.png', /^image\/png/i],
      ['icon-512.png', /^image\/png/i],
      ['qr-bkrent-v3.png', /^image\/png/i],
      ['manifest.webmanifest', /^application\/manifest\+json/i],
      ['sw.js', /javascript/i],
      ['v2.js', /javascript/i],
      ['v3-engine.js', /javascript/i],
      ['v2.css', /^text\/css/i],
    ];

    for (const [asset, mimePattern] of assetChecks) {
      const res = await fetch(`${baseUrl}/${asset}`);
      assert.equal(res.status, 200, `Expected 200 for /${asset}`);
      assert.match(
        res.headers.get('content-type') || '',
        mimePattern,
        `Unexpected Content-Type for /${asset}: ${res.headers.get('content-type')}`
      );
      const buf = new Uint8Array(await res.arrayBuffer());
      assert.ok(buf.byteLength > 0, `/${asset} should not be empty`);
      if (asset.endsWith('.png')) {
        assert.deepEqual(Array.from(buf.slice(0, 4)), [0x89, 0x50, 0x4e, 0x47], `/${asset} should have PNG magic header`);
      }
    }
  });

  it('creates a V3 session with 14 catalog items across rent/service/sale and validates GET + 404', async () => {
    const created = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    assert.equal(created.res.status, 200);
    assert.match(created.json?.id || '', /^[a-f0-9]{32}$/);
    assert.equal(created.json?.version, 0);

    const { state } = created.json;
    assert.ok(state && Array.isArray(state.catalog));
    assert.equal(state.catalog.length, 14);
    assert.deepEqual(
      state.catalog.map((item) => item.id),
      EXPECTED_CATALOG_IDS
    );

    const types = new Set(state.catalog.map((item) => item.type));
    assert.deepEqual(types, new Set(['rent', 'service', 'sale']));

    const fetched = await apiJson(baseUrl, `/api/v2/session/${created.json.id}`);
    assert.equal(fetched.res.status, 200);
    assert.equal(fetched.json.id, created.json.id);
    assert.equal(fetched.json.version, 0);

    const missing = await apiJson(baseUrl, '/api/v2/session/invalid-session-id');
    assert.equal(missing.res.status, 404);
  });

  it('rejects empty cart and duplicate item IDs whose combined qty exceeds stock with 400', async () => {
    const { json: session } = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    const id = session.id;
    let version = session.version;

    const emptyOrder = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: {
        version,
        action: 'order',
        data: { items: [], address: 'KTX Bách Khoa', delivery: 'delivery' },
      },
    });
    assert.equal(emptyOrder.res.status, 400);

    // CN02 has stock 2; requesting 2 + 1 across duplicate entries must be rejected with 400
    const dupExceed = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: {
        version,
        action: 'order',
        data: {
          items: [
            { id: 'CN02', qty: 2, duration: 1, unit: 'day' },
            { id: 'CN02', qty: 1, duration: 1, unit: 'day' },
          ],
          address: 'Thư viện Tạ Quang Bửu',
          delivery: 'delivery',
        },
      },
    });
    assert.equal(dupExceed.res.status, 400);

    // Ensure session version did not advance on 400s
    const afterFailed = await apiJson(baseUrl, `/api/v2/session/${id}`);
    assert.equal(afterFailed.json.version, version);
  });

  it('executes full 5-role lifecycle, OTP + proof checks, appointment flow, and stock release on refund', async () => {
    const { json: session } = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    const id = session.id;
    let version = session.version;

    const act = async (action, data, expectedStatus = 200) => {
      const r = await apiJson(baseUrl, `/api/v2/session/${id}`, {
        method: 'POST',
        body: { version, action, data },
      });
      assert.equal(r.res.status, expectedStatus, `Action ${action} (${data?.step || ''}) failed: ${r.text}`);
      if (expectedStatus === 200) {
        version = r.json.version;
      }
      return r;
    };

    // 1. Student places order covering rent + service + sale (SV01 stock=1)
    // Also include >4KB Vietnamese notes to verify raised body limit (65536 bytes)
    const longNotes = 'Ghi chú kiểm thử dung lượng lớn '.repeat(180);
    const ordered = await act('order', {
      items: [
        { id: 'HT01', qty: 1, duration: 2, unit: 'day' },
        { id: 'DV01', qty: 10, duration: 1, unit: 'day' },
        { id: 'SV01', qty: 1, duration: 1, unit: 'day' },
      ],
      address: 'Tòa C1 - ĐHBK Hà Nội',
      gps: '21.007,105.843',
      delivery: 'delivery',
      notes: longNotes,
    });

    const order = ordered.json.state.orders[0];
    assert.ok(order);
    assert.match(order.id, /^BK\d{7}$/);
    assert.match(order.otp, /^\d{6}$/);
    assert.equal(order.status, 'awaiting_payment');
    assert.equal(order.lines.length, 3);

    // Ordering SV01 again while active must fail (stock 1 reserved)
    await act(
      'order',
      { items: [{ id: 'SV01', qty: 1, duration: 1, unit: 'day' }], address: 'C1' },
      400
    );

    // 2. Admin confirms payment
    let stepRes = await act('transition', { id: order.id, step: 'confirm' });
    assert.equal(stepRes.json.state.orders[0].status, 'paid');

    // 3. Warehouse prepares items
    stepRes = await act('transition', { id: order.id, step: 'prepare' });
    assert.equal(stepRes.json.state.orders[0].status, 'ready');

    // 4. Manager assigns shipper
    stepRes = await act('transition', { id: order.id, step: 'assign', shipper: 'Shipper An' });
    assert.equal(stepRes.json.state.orders[0].status, 'assigned');
    assert.equal(stepRes.json.state.orders[0].shipper, 'Shipper An');

    // 5. Shipper dispatches
    stepRes = await act('transition', { id: order.id, step: 'dispatch' });
    assert.equal(stepRes.json.state.orders[0].status, 'delivering');

    // 6. Handover: wrong OTP -> 400; right OTP + proof -> out
    await act('transition', { id: order.id, step: 'handover', otp: '000000', proof: true }, 400);
    stepRes = await act('transition', {
      id: order.id,
      step: 'handover',
      otp: order.otp,
      proof: true,
      note: 'Đã giao tận tay tại sảnh C1',
    });
    assert.equal(stepRes.json.state.orders[0].status, 'out');
    assert.ok(stepRes.json.state.orders[0].proofs.some((p) => p.kind === 'handover'));

    // 7. Return appointment + student confirmation
    stepRes = await act('appointment', {
      id: order.id,
      place: 'Thư viện Tạ Quang Bửu',
      when: '17:00 hôm nay',
    });
    assert.equal(stepRes.json.state.orders[0].appointment.place, 'Thư viện Tạ Quang Bửu');
    assert.equal(stepRes.json.state.orders[0].appointment.confirmed, false);

    stepRes = await act('appointment_confirm', { id: order.id });
    assert.equal(stepRes.json.state.orders[0].appointment.confirmed, true);

    // 8. Return: wrong OTP -> 400; right OTP + proof -> returned
    await act('transition', { id: order.id, step: 'return', otp: '999999', proof: true }, 400);
    stepRes = await act('transition', {
      id: order.id,
      step: 'return',
      otp: order.otp,
      proof: true,
      note: 'Đủ phụ kiện, không trầy xước',
    });
    assert.equal(stepRes.json.state.orders[0].status, 'returned');
    assert.ok(stepRes.json.state.orders[0].proofs.some((p) => p.kind === 'return'));

    // 9. Admin refunds & completes
    stepRes = await act('transition', { id: order.id, step: 'refund' });
    assert.equal(stepRes.json.state.orders[0].status, 'completed');

    // Stock released upon completion -> SV01 can be ordered again
    const reordered = await act('order', {
      items: [{ id: 'SV01', qty: 1, duration: 1, unit: 'day' }],
      address: 'Cổng Parabol',
    });
    assert.equal(reordered.json.state.orders.length, 2);
  });

  it('releases reserved stock on cancel from awaiting_payment', async () => {
    const { json: session } = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    const id = session.id;
    let version = session.version;

    const first = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: {
        version,
        action: 'order',
        data: { items: [{ id: 'SV02', qty: 1, duration: 1, unit: 'day' }], address: 'D3-D5' },
      },
    });
    assert.equal(first.res.status, 200);
    version = first.json.version;
    const orderId = first.json.state.orders[0].id;

    // While awaiting_payment, SV02 is out of stock
    const blocked = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: {
        version,
        action: 'order',
        data: { items: [{ id: 'SV02', qty: 1, duration: 1, unit: 'day' }], address: 'D3-D5' },
      },
    });
    assert.equal(blocked.res.status, 400);

    // Cancel releases stock
    const cancelled = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'transition', data: { id: orderId, step: 'cancel' } },
    });
    assert.equal(cancelled.res.status, 200);
    assert.equal(cancelled.json.state.orders[0].status, 'cancelled');
    version = cancelled.json.version;

    const allowed = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: {
        version,
        action: 'order',
        data: { items: [{ id: 'SV02', qty: 1, duration: 1, unit: 'day' }], address: 'D3-D5' },
      },
    });
    assert.equal(allowed.res.status, 200);
  });

  it('handles C2C post, approve (rejecting non-pending with 400), request, chat, and 409 stale version', async () => {
    const { json: session } = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    const id = session.id;
    let version = session.version;

    const posted = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'post', data: { name: 'Giáo trình Giải tích 1', price: 35000, kind: 'Bán' } },
    });
    assert.equal(posted.res.status, 200);
    version = posted.json.version;
    const post = posted.json.state.posts[0];
    assert.equal(post.status, 'pending');

    // Approve pending post -> 200
    const approved = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'approve', data: { id: post.id } },
    });
    assert.equal(approved.res.status, 200);
    assert.equal(approved.json.state.posts[0].status, 'approved');
    version = approved.json.version;

    // Approving an already-approved (non-pending) post must return 400
    const reApprove = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'approve', data: { id: post.id } },
    });
    assert.equal(reApprove.res.status, 400);

    // Request
    const requested = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'request', data: { text: 'Cần thuê máy chiếu mini cuối tuần' } },
    });
    assert.equal(requested.res.status, 200);
    assert.equal(requested.json.state.requests.length, 1);
    version = requested.json.version;

    // Chat
    const chatted = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version, action: 'chat', data: { text: 'Đơn của em đang tới cổng Parabol nhé', role: 'Shipper' } },
    });
    assert.equal(chatted.res.status, 200);
    assert.equal(chatted.json.state.messages.length, 1);
    version = chatted.json.version;

    // Optimistic concurrency: stale version returns 409
    const stale = await apiJson(baseUrl, `/api/v2/session/${id}`, {
      method: 'POST',
      body: { version: version - 1, action: 'chat', data: { text: 'Stale write', role: 'Sinh viên' } },
    });
    assert.equal(stale.res.status, 409);
  });

  it('supports student email verification, promo codes, high-value check, deduction settlement, rating, disputes, and admin settings', async () => {
    const { json: session } = await apiJson(baseUrl, '/api/v2/session', { method: 'POST' });
    const id = session.id;
    let version = session.version;

    const act = async (action, data, expectedStatus = 200) => {
      const r = await apiJson(baseUrl, `/api/v2/session/${id}`, {
        method: 'POST',
        body: { version, action, data },
      });
      assert.equal(r.res.status, expectedStatus, `Action ${action} failed: ${r.text}`);
      if (expectedStatus === 200) version = r.json.version;
      return r;
    };

    // Student email verification rejects non-.edu.vn and accepts HUST/NEU/HUCE .edu.vn
    await act('verify_profile', { email: 'user@gmail.com' }, 400);
    const verified = await act('verify_profile', { email: 'phong.ph2417522@sis.hust.edu.vn' });
    assert.equal(verified.json.state.profile.email, 'phong.ph2417522@sis.hust.edu.vn');
    assert.equal(verified.json.state.profile.verified, true);

    // Admin settings update (rejects out-of-bounds deposit, accepts valid settings)
    await act('update_settings', { hours: '06:45 – 21:00', area: 'Quanh BK', deliveryTarget: 15, deposit: 95, commission: 10, freeShipping: true }, 400);
    const updatedCfg = await act('update_settings', { hours: '06:45 – 21:00', area: 'Quanh ĐHBK Hà Nội', deliveryTarget: 12, deposit: 50, commission: 10, freeShipping: true });
    assert.equal(updatedCfg.json.state.settings.deliveryTarget, 12);

    // Order with invalid promo -> 400; valid promo BKSINHVIEN + high-value Laptop (CN02) + service attachment -> 200
    await act('order', { items: [{ id: 'HT01', qty: 1, duration: 1, unit: 'day' }], promoCode: 'INVALID99' }, 400);
    const ordered = await act('order', {
      items: [
        { id: 'CN02', qty: 1, duration: 1, unit: 'day' },
        { id: 'DV02', qty: 1, duration: 1, unit: 'day' },
      ],
      address: 'Thư viện Tạ Quang Bửu',
      promoCode: 'BKSINHVIEN',
      attachmentName: 'Bao_cao_CH2021.docx (240 KB)',
      agreedTerms: true,
    });
    const order = ordered.json.state.orders[0];
    assert.equal(order.highValueCheck, true);
    assert.equal(order.promoCode, 'BKSINHVIEN');
    assert.ok(order.discount > 0 && order.total < order.subtotal);
    assert.equal(order.attachmentName, 'Bao_cao_CH2021.docx (240 KB)');
    assert.ok(order.termsAcceptedAt);

    // Advance to returned
    await act('transition', { id: order.id, step: 'confirm' });
    await act('transition', { id: order.id, step: 'prepare' });
    await act('transition', { id: order.id, step: 'assign', shipper: 'Nguyễn Minh (mẫu)' });
    await act('transition', { id: order.id, step: 'dispatch' });
    await act('transition', { id: order.id, step: 'handover', otp: order.otp, proof: true });
    await act('transition', { id: order.id, step: 'return', otp: order.otp, proof: true });

    // Refund deduction validation: missing reason -> 400; > deposit -> 400; valid deduction -> 200 + +10 points
    await act('transition', { id: order.id, step: 'refund', deduction: 50000, refundNote: '' }, 400);
    await act('transition', { id: order.id, step: 'refund', deduction: order.deposit + 1000, refundNote: 'Quá mức' }, 400);
    const settled = await act('transition', {
      id: order.id,
      step: 'refund',
      deduction: 20000,
      refundNote: 'Quá hạn 2 giờ (2 bên đã xác nhận)',
    });
    const doneOrder = settled.json.state.orders[0];
    assert.equal(doneOrder.status, 'completed');
    assert.equal(doneOrder.settlement.deduction, 20000);
    assert.equal(doneOrder.settlement.refunded, doneOrder.deposit - 20000);
    assert.equal(settled.json.state.profile.points, 130);

    // Rating 1-5 stars
    await act('rate', { id: order.id, stars: 6, comment: 'Bad' }, 400);
    const rated = await act('rate', { id: order.id, stars: 5, comment: 'Giao nhanh và minh bạch!' });
    assert.equal(rated.json.state.orders[0].rating.stars, 5);

    // Disputes open & resolve
    const openedDispute = await act('dispute', { orderId: order.id, reason: 'Kiểm tra lại mức phụ phí quá hạn' });
    const dispute = openedDispute.json.state.disputes[0];
    assert.equal(dispute.status, 'open');
    const resolved = await act('resolve_dispute', { id: dispute.id, resolution: 'Đã đối soát ảnh minh chứng' });
    assert.equal(resolved.json.state.disputes[0].status, 'resolved');
  });
});
