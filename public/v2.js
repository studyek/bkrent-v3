import { createInitialState, applyV3Action } from './v3-engine.js';

const GITHUB_PAGES_URL = 'https://studyek.github.io/bkrent-v3/';
const LOCAL_SESSIONS_KEY = 'bkrent-v3-sessions-v1';
const LOCAL_ACTIVE_ID_KEY = 'bkrent-v2-id';

const productImages = {
  HT01: { src: './product-ht01.webp', source: 'https://www.casio.com/intl/scientific-calculators/product.FX-580VNX/', credit: 'CASIO' },
  CN01: { src: './product-cn01.webp', source: 'https://mypawsadventure.sg/product/anker-power-a1388/', credit: 'My Paws Adventure' },
  CN02: { src: './product-cn02.webp', source: 'https://cellphones.com.vn/laptop-dell-latitude-5420-16gb-cu-dep.html', credit: 'CellphoneS' },
  HT02: { src: './product-ht02.webp', source: 'https://item.rakuten.co.jp/deer-shop/2qs-seizuset/', credit: 'Rakuten / deer-shop' },
  TT01: { src: './product-tt01.webp', source: 'https://hust.edu.vn/vi/news/hoat-dong-chung/bach-khoa-ha-noi-ra-mat-bo-suu-tap-dong-phuc-mang-dam-dau-an-bach-khoa-654644.html', credit: 'Đại học Bách khoa Hà Nội' },
  KT01: { src: './product-kt01.webp', source: 'https://allegro.pl/oferta/multimetr-reczny-cyfrowy-miernik-ciaglosci-napiecia-rms-ncv-woltomierz-lcd-17603292857', credit: 'Allegro' },
  TT02: { src: './product-tt02.webp', source: 'https://www.directbadminton.co.uk/yonex-nanoray-700fx-badminton-racket-whitered-5B50', credit: 'Direct Badminton' },
  SK01: { src: './product-sk01.webp', source: 'https://store.kingcom.com.vn/products/ulanzi-mt-33-chan-tripod-bach-tuoc-danh-cho-may-anh-dien-thoai-ballhead-xoay-360', credit: 'Kingcom Store' },
  SH01: { src: './product-sh01.webp', source: 'https://topumbrella.com/info/240', credit: 'TopUmbrella' },
  DV01: { src: './product-dv01.webp', source: 'https://nguyenvu.store/san-pham/may-in-hp-laserjet-mfp-135w-4zb83a/', credit: 'Nguyễn Vũ Store' },
  DV02: { src: './product-dv02.webp', source: 'https://www.aprender21.com.ar/blog/microsoft-word-guia', credit: 'Aprender21' },
  DV03: { src: './product-dv03.webp', source: 'https://snapklik.com/en-ca/product/burostyle-td-1200r-binding-machine-3-1-pitch-wire-binding-machine-34-round-holes-punch-12-sheets-bind-120-sheets-with-sturdy-metal-construction/0I724P6730EU5', credit: 'Snapklik' },
  SV01: { src: './product-sv01.webp', source: 'https://lic.humg.edu.vn/Catalog/BibInfo.aspx?bib_id=29125', credit: 'Thư viện Đại học Mỏ – Địa chất' },
  SV02: { src: './product-sv02.webp', source: 'https://store-usa.arduino.cc/products/arduino-uno-rev3', credit: 'Arduino' }
};

const $ = s => document.querySelector(s);
const main = $('#main');
const modal = $('#modal');
const mb = $('#modalBody');
const money = n => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const dt = t => new Date(t).toLocaleString('vi-VN');

const labels = {
  awaiting_payment: 'Chờ xác nhận tiền',
  paid: 'Đã xác nhận tiền',
  ready: 'Đã soạn đồ',
  assigned: 'Đã phân công',
  delivering: 'Đang giao',
  out: 'Đã bàn giao',
  returned: 'Đã thu hồi',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy'
};

const roles = {
  student: 'Sinh viên',
  admin: 'Quản trị',
  manager: 'Điều phối',
  warehouse: 'Nhân viên kho',
  delivery: 'Shipper'
};

function resolveInitialRole() {
  const searchParams = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const paramRole = searchParams.get('role') || hashParams.get('role');
  if (paramRole && Object.hasOwn(roles, paramRole)) return paramRole;
  const p = location.pathname.replace(/\/+$/, '');
  if (p.endsWith('/admin')) return 'admin';
  if (p.endsWith('/delivery')) return 'delivery';
  return 'student';
}

function readStore(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function isStaticHost() {
  const modeParam = new URLSearchParams(location.search).get('mode');
  return (
    location.hostname.endsWith('.github.io') ||
    location.protocol === 'file:' ||
    modeParam === 'demo-local'
  );
}

let id = new URLSearchParams(location.search).get('demo') || readStore(LOCAL_ACTIVE_ID_KEY, '');
let version = 0;
let s = null;
let role = resolveInitialRole();
let tab = role === 'student' ? 'home' : 'work';
let category = 'Tất cả';
let query = '';
let cart = [];
let gps = false;
let busy = false;
let localMode = isStaticHost();
let deferredInstallPrompt = null;

$('#role').value = role;

const syncChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bkrent-v3-sync') : null;

function randomSessionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

function readLocalSessions() {
  try {
    const raw = readStore(LOCAL_SESSIONS_KEY, '{}');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalSessions(sessions) {
  writeStore(LOCAL_SESSIONS_KEY, JSON.stringify(sessions));
}

function localGetOrCreate(requestedId, fresh = false) {
  const sessions = readLocalSessions();
  const validId = typeof requestedId === 'string' && /^[a-f0-9]{32}$/.test(requestedId) ? requestedId : '';
  if (!fresh && validId && sessions[validId]) {
    return sessions[validId];
  }
  const targetId = !fresh && validId ? validId : randomSessionId();
  const row = {
    id: targetId,
    version: 0,
    state: createInitialState(),
    updated: Date.now()
  };
  sessions[targetId] = row;
  writeLocalSessions(sessions);
  syncChannel?.postMessage({ id: targetId, version: 0 });
  return row;
}

function localAct(sessionId, expectedVersion, action, data) {
  const sessions = readLocalSessions();
  const current = sessions[sessionId] || localGetOrCreate(sessionId, false);
  if (Number(expectedVersion) !== current.version) {
    throw new Error('Phiên đã thay đổi. Hãy tải lại.');
  }
  const result = applyV3Action(current.state, action, data);
  if (!result.ok) {
    throw new Error(result.error || 'Thao tác không hợp lệ');
  }
  const nextRow = {
    id: sessionId,
    version: current.version + 1,
    state: result.state,
    updated: Date.now()
  };
  sessions[sessionId] = nextRow;
  writeLocalSessions(sessions);
  syncChannel?.postMessage({ id: sessionId, version: nextRow.version });
  return nextRow;
}

function updateRuntimeLabel() {
  const label = $('#runtimeLabel');
  if (!label) return;
  label.textContent = localMode
    ? 'Chế độ demo trình duyệt (GitHub Pages / Offline) · Dữ liệu lưu trên thiết bị, không tiền thật.'
    : 'Phiên minh chứng MVP · Dữ liệu mẫu đồng bộ SQLite cục bộ, không chuyển tiền hoặc nhập dữ liệu cá nhân thật.';
}

function toast(t) {
  const e = $('#toast');
  e.textContent = t;
  e.style.display = 'block';
  clearTimeout(e.timer);
  e.timer = setTimeout(() => { e.style.display = 'none'; }, 3000);
}

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    const err = new Error('Không có API backend');
    err.fallbackStatic = true;
    throw err;
  }
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Lỗi kết nối');
  return d;
}

function adopt(d) {
  id = d.id;
  version = d.version;
  s = d.state;
  writeStore(LOCAL_ACTIVE_ID_KEY, id);
}

async function init(fresh = false) {
  updateRuntimeLabel();
  if (localMode) {
    adopt(localGetOrCreate(id, fresh));
    const u = new URL(location.href);
    u.searchParams.set('demo', id);
    history.replaceState(null, '', u);
    render();
    return;
  }
  try {
    const data = !fresh && id
      ? await api('./api/v2/session/' + encodeURIComponent(id)).catch(err => {
        if (err.fallbackStatic) throw err;
        return api('./api/v2/session', {});
      })
      : await api('./api/v2/session', {});
    adopt(data);
    const u = new URL(location.href);
    u.searchParams.set('demo', id);
    history.replaceState(null, '', u);
    render();
  } catch (e) {
    if (e.fallbackStatic || e instanceof TypeError) {
      localMode = true;
      updateRuntimeLabel();
      adopt(localGetOrCreate(id, fresh));
      const u = new URL(location.href);
      u.searchParams.set('demo', id);
      history.replaceState(null, '', u);
      render();
      return;
    }
    main.innerHTML = '<div class="panel">Không kết nối được hệ thống. <button id="retry" type="button">Thử lại</button></div>';
    $('#retry').onclick = () => init(fresh);
  }
}

async function act(action, data = {}) {
  if (busy) return false;
  busy = true;
  try {
    if (localMode) {
      adopt(localAct(id, version, action, data));
      render();
      toast('Đã lưu phiên demo trên trình duyệt');
      return true;
    }
    adopt(await api('./api/v2/session/' + encodeURIComponent(id), { version, action, data }));
    render();
    toast('Đã đồng bộ');
    return true;
  } catch (e) {
    toast(e.message);
    if (!localMode) {
      try {
        adopt(await api('./api/v2/session/' + encodeURIComponent(id)));
        render();
      } catch {}
    } else {
      const row = localGetOrCreate(id, false);
      adopt(row);
      render();
    }
    return false;
  } finally {
    busy = false;
  }
}

function open(html) {
  mb.innerHTML = '<div class="row"><span class="grow"></span><button class="secondary" id="closeModal" type="button">Đóng</button></div>' + html;
  if (!modal.open) modal.showModal();
  $('#closeModal').onclick = () => modal.close();
}

const navItems = [
  ['home', 'Trang chủ'],
  ['rent', 'Cho thuê'],
  ['sale', 'Mua sắm'],
  ['service', 'Dịch vụ sinh viên'],
  ['market', 'Chợ sinh viên'],
  ['orders', 'Đơn của tôi'],
  ['support', 'Hỗ trợ']
];

const nav = items => '<div class="nav">' + items.map(([v, n]) => '<button type="button" data-tab="' + v + '" class="' + (tab === v ? 'active' : '') + '">' + n + '</button>').join('') + '</div>';

const getStock = p => Math.max(
  0,
  p.stock - s.orders
    .filter(o => !['returned', 'completed', 'cancelled'].includes(o.status))
    .flatMap(o => o.lines)
    .filter(l => l.id === p.id)
    .reduce((a, l) => a + l.qty, 0)
);

function card(p) {
  const img = productImages[p.id];
  return '<article class="card"><div class="thumb"><img class="productPhoto" src="' + img.src + '" alt="' + esc(p.name) + ' — ảnh tham khảo" loading="lazy" decoding="async"><small>' + esc(p.category) + '</small></div><div class="content"><h3>' + esc(p.name) + '</h3><div class="price">' + money(p.price) + (p.type === 'rent' ? '<small class="meta"> / ngày</small>' : '') + '</div><span class="meta">' + (p.type === 'rent' ? 'Cọc ' + money(p.value * 0.5) + ' · Còn ' + getStock(p) : p.type === 'service' ? 'Giá tham khảo · theo yêu cầu' : 'Tin sinh viên · mẫu') + '</span><a class="photoCredit" href="' + esc(img.source) + '" target="_blank" rel="noopener noreferrer">Ảnh: ' + esc(img.credit) + '</a><button type="button" data-add="' + p.id + '" ' + (!getStock(p) ? 'disabled' : '') + '>' + (p.type === 'service' ? 'Đặt dịch vụ' : p.type === 'sale' ? 'Mua ngay' : 'Thuê ngay') + '</button></div></article>';
}

function home() {
  const titles = { home: 'Sản phẩm nổi bật', rent: 'Đồ cho thuê', sale: 'Sản phẩm mua bán', service: 'Dịch vụ sinh viên', market: 'Chợ sinh viên' };
  const ps = s.catalog
    .filter(p => tab === 'home' || (tab === 'rent' && p.type === 'rent') || (tab === 'sale' && p.type === 'sale') || (tab === 'service' && p.type === 'service') || (tab === 'market' && p.category === 'Chợ sinh viên'))
    .filter(p => (category === 'Tất cả' || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase()));
  const cats = ['Tất cả', ...new Set(s.catalog.map(p => p.category))];
  return (tab === 'home'
    ? '<section class="hero"><div><small>GIAO HỎA TỐC · MIỄN PHÍ QUANH BK</small><h1>Thiếu đồ học tập?<br>BKRent có ngay.</h1><p>Thuê đồ, mua bán và đặt dịch vụ sinh viên. Giao nhanh mục tiêu dưới 15 phút trong khu vực thí điểm.</p><button type="button" data-tab="rent">Khám phá đồ cho thuê</button></div><img src="./bkrent-logo.webp" alt="Logo BKRent"></section>'
    : '')
    + nav(navItems)
    + '<div class="sectionHead"><h2>' + titles[tab] + '</h2><span class="meta">' + ps.length + ' kết quả · Ảnh tham khảo</span></div>'
    + (tab === 'market' ? '<div class="panel row"><div class="grow"><b>Đăng đồ bạn muốn bán hoặc cho thuê</b><div class="meta">BKRent duyệt tin · phí trung gian 10%</div></div><button type="button" id="postBtn">Đăng tin</button></div>' : '')
    + '<div class="chips">' + cats.map(c => '<button type="button" data-cat="' + esc(c) + '" class="' + (category === c ? 'active' : '') + '">' + esc(c) + '</button>').join('') + '</div><br>'
    + '<div class="grid">' + (ps.map(card).join('') || '<p>Không tìm thấy sản phẩm.</p>') + '</div>'
    + (tab === 'market' ? '<h2>Tin từ sinh viên</h2>' + s.posts.filter(p => p.status === 'approved').map(p => '<div class="panel"><b>' + esc(p.name) + '</b> · ' + money(p.price) + ' · ' + esc(p.kind) + '</div>').join('') : '')
    + '<div class="sectionHead"><h2>Không tìm thấy món cần thiết?</h2><button type="button" class="secondary" id="requestBtn">Gửi yêu cầu</button></div>';
}

function fee(p, l) {
  return Math.ceil((p.type === 'rent' ? Math.min(p.price, Math.floor(p.value * 0.05)) * (l.unit === 'hour' ? l.duration / 24 : l.unit === 'week' ? l.duration * 7 : l.duration) : p.price) / 100) * 100 * l.qty;
}

function cartView() {
  const lines = cart.map(l => ({ l, p: s.catalog.find(p => p.id === l.id) })).filter(x => x.p);
  const total = lines.reduce((a, { p, l }) => a + fee(p, l), 0);
  const dep = lines.reduce((a, { p, l }) => a + (p.type === 'rent' ? Math.round(p.value * 0.5) * l.qty : 0), 0);
  return nav(navItems) + '<h1>Giỏ hàng</h1><div class="split"><section>' + (lines.map(({ p, l }) => '<div class="panel"><div class="row"><img class="cartPhoto" src="' + productImages[p.id].src + '" alt="' + esc(p.name) + '"><div class="grow"><b>' + esc(p.name) + '</b><div class="meta">' + money(fee(p, l)) + '</div></div><button type="button" class="secondary" data-remove="' + p.id + '">Xóa</button></div><div class="row"><label>Số lượng<input type="number" min="1" max="' + getStock(p) + '" value="' + l.qty + '" data-qty="' + p.id + '"></label>' + (p.type === 'rent' ? '<label>Thời lượng<input type="number" min="1" max="720" value="' + l.duration + '" data-duration="' + p.id + '"></label><label>Đơn vị<select data-unit="' + p.id + '"><option value="hour" ' + (l.unit === 'hour' ? 'selected' : '') + '>Giờ</option><option value="day" ' + (l.unit === 'day' ? 'selected' : '') + '>Ngày</option><option value="week" ' + (l.unit === 'week' ? 'selected' : '') + '>Tuần</option></select></label>' : '') + '</div></div>').join('') || '<div class="panel empty">Giỏ hàng trống.</div>') + '</section><section class="panel"><h2>Thông tin nhận hàng</h2><div class="inputs"><label>Phương thức<select id="method"><option value="ship">Giao miễn phí quanh BK</option><option value="pickup">Tự đến kho</option></select></label><label>Địa chỉ mẫu<input id="address" value="Cổng Đại Cồ Việt (mẫu)"></label><button type="button" class="secondary" id="gps">📍 ' + (gps ? 'Đã ghim GPS mẫu' : 'Ghim GPS mẫu') + '</button><label>Ghi chú yêu cầu (không nhập dữ liệu thật)<textarea id="notes" placeholder="Ví dụ: In 2 mặt, đóng ghim"></textarea></label></div><hr><div class="row"><span class="grow">Tiền hàng/thuê</span><b>' + money(total) + '</b></div><div class="row"><span class="grow">Cọc (50%)</span><b>' + money(dep) + '</b></div><div class="row"><span class="grow">Vận chuyển</span><b>Miễn phí</b></div><hr><div class="row"><b class="grow">Tổng thanh toán mẫu</b><b class="price">' + money(total + dep) + '</b></div><p class="note">Chuyển khoản QR minh họa. Không có tài khoản nhận tiền thật.</p><button type="button" id="checkout" class="orange" ' + (!lines.length ? 'disabled' : '') + '>Đặt đơn demo</button></section></div>';
}

function orderCard(o) {
  const actions = [];
  const steps = {
    admin: { awaiting_payment: ['confirm', 'Xác nhận chuyển khoản'], returned: ['refund', 'Hoàn cọc & kết thúc'] },
    manager: { ready: ['assign', 'Phân công shipper'] },
    warehouse: { paid: ['prepare', 'Xác nhận soạn hàng'] },
    delivery: { assigned: ['dispatch', 'Bắt đầu giao'], delivering: ['handover', 'Xác nhận bàn giao'], out: ['return', 'Xác nhận thu hồi'] },
    student: { awaiting_payment: ['cancel', 'Hủy đơn'] }
  };
  const step = steps[role]?.[o.status];
  if (step) actions.push('<button type="button" data-step="' + step[0] + '" data-id="' + o.id + '">' + step[1] + '</button>');
  if (role === 'delivery' && o.status === 'out') actions.push('<button type="button" class="secondary" data-appointment="' + o.id + '">Nhập lịch trả</button>');
  if (role === 'student' && o.appointment && !o.appointment.confirmed) actions.push('<button type="button" data-confirm-appointment="' + o.id + '">Xác nhận lịch trả</button>');
  return '<article class="panel"><div class="row"><b class="grow">' + esc(o.id) + '</b><span class="tag">' + labels[o.status] + '</span></div><hr>'
    + o.lines.map(l => '<div class="row"><span class="grow">' + esc(l.name) + ' × ' + l.qty + '</span><b>' + money(l.fee) + '</b></div>').join('')
    + '<p class="meta">Cọc: ' + money(o.deposit) + ' · Tổng: ' + money(o.total + o.deposit) + ' · ' + dt(o.created) + '</p>'
    + '<p>📍 ' + esc(o.address) + (o.gps ? ' · GPS mẫu' : '') + ' · ' + (o.delivery === 'pickup' ? 'Tự nhận' : 'Giao miễn phí') + '</p>'
    + (o.shipper ? '<p>Shipper: ' + esc(o.shipper) + '</p>' : '')
    + (role === 'student' && ['delivering', 'out'].includes(o.status) ? '<p class="note">OTP giao nhận mẫu: <strong>' + o.otp + '</strong></p>' : '')
    + (o.appointment ? '<p>Hẹn trả: ' + esc(o.appointment.when) + ' · ' + esc(o.appointment.place) + ' · ' + (o.appointment.confirmed ? 'Đã xác nhận' : 'Chờ SV xác nhận') + '</p>' : '')
    + o.proofs.map(x => '<p class="meta">✓ ' + esc(x.label) + ' · ' + dt(x.time) + '</p>').join('')
    + '<details><summary>Lịch sử đơn</summary><ul class="timeline">' + o.history.map(h => '<li>' + dt(h.time) + ' — ' + esc(h.msg) + '</li>').join('') + '</ul></details>'
    + '<div class="row actionRow">' + actions.join('') + '</div></article>';
}

function dashboard() {
  const all = s.orders;
  const openOrders = all.filter(o => !['completed', 'cancelled'].includes(o.status));
  const revenue = all.filter(o => o.status === 'completed').reduce((x, o) => x + o.total, 0);
  const held = openOrders.filter(o => o.status !== 'awaiting_payment').reduce((x, o) => x + o.deposit, 0);
  const choices = [['work', 'Đơn hàng'], ['inventory', 'Kho hàng'], ['moderation', 'Duyệt tin'], ['support', 'Hỗ trợ'], ['audit', 'Nhật ký']];
  return '<div class="sectionHead"><h1>' + roles[role] + ' · Trung tâm vận hành</h1><span class="tag">Phiên demo</span></div>'
    + '<div class="summary"><div class="panel">Đơn đang mở<strong>' + openOrders.length + '</strong></div><div class="panel">Doanh thu mẫu<strong>' + money(revenue) + '</strong></div><div class="panel">Cọc đang giữ<strong>' + money(held) + '</strong></div><div class="panel">Tin chờ duyệt<strong>' + s.posts.filter(p => p.status === 'pending').length + '</strong></div></div>'
    + nav(choices)
    + (tab === 'inventory'
      ? '<div class="panel tablewrap"><h2>Kho sản phẩm mẫu</h2><table><thead><tr><th>Mã</th><th>Sản phẩm</th><th>Giá trị</th><th>Giá ngày</th><th>Tồn khả dụng</th></tr></thead><tbody>' + s.catalog.map(p => '<tr><td>' + p.id + '</td><td>' + esc(p.name) + '</td><td>' + money(p.value) + '</td><td>' + money(p.price) + '</td><td>' + getStock(p) + ' / ' + p.stock + '</td></tr>').join('') + '</tbody></table></div>'
      : tab === 'moderation'
        ? '<h2>Tin sinh viên</h2>' + (s.posts.map(p => '<div class="panel row"><div class="grow"><b>' + esc(p.name) + '</b><p>' + money(p.price) + ' · ' + esc(p.kind) + ' · ' + esc(p.status) + '</p></div>' + (p.status === 'pending' && role === 'admin' ? '<button type="button" data-approve="' + p.id + '">Duyệt</button>' : '') + '</div>').join('') || '<div class="panel empty">Chưa có tin</div>')
        : tab === 'audit'
          ? '<div class="panel">' + (s.audit.map(a => '<p>' + dt(a.time) + ' · ' + esc(a.msg) + '</p>').join('') || 'Chưa có nhật ký') + '</div>'
          : tab === 'support'
            ? support()
            : '<h2>Đơn hàng</h2>' + (all.map(orderCard).join('') || '<div class="panel empty">Chưa có đơn hàng. Chuyển sang Sinh viên để đặt đơn mẫu.</div>'));
}

function support() {
  return '<div class="split"><div class="panel"><h2>Chat hỗ trợ</h2>' + s.messages.map(m => '<p><b>' + esc(m.role) + ':</b> ' + esc(m.text) + '</p>').join('') + '<label>Tin nhắn mẫu<input id="msg"></label><br><button type="button" id="sendMsg">Gửi</button></div><div class="panel"><h2>Yêu cầu tìm đồ</h2>' + s.requests.map(r => '<p>' + esc(r.text) + ' · ' + dt(r.time) + '</p>').join('') + '<button type="button" id="requestBtn">Gửi yêu cầu</button></div></div>';
}

function render() {
  if (!s) return;
  $('#cartCount').textContent = cart.reduce((n, l) => n + l.qty, 0);
  main.innerHTML = role === 'student'
    ? (tab === 'cart'
      ? cartView()
      : tab === 'orders'
        ? nav(navItems) + '<h1>Đơn của tôi</h1>' + (s.orders.map(orderCard).join('') || '<div class="panel empty">Bạn chưa đặt đơn.</div>')
        : tab === 'support'
          ? nav(navItems) + support()
          : home())
    : dashboard();
  bind();
}

function bind() {
  main.querySelectorAll('[data-tab]').forEach(e => {
    e.onclick = () => { tab = e.dataset.tab; category = 'Tất cả'; query = ''; render(); };
  });
  main.querySelectorAll('[data-cat]').forEach(e => {
    e.onclick = () => { category = e.dataset.cat; render(); };
  });
  main.querySelectorAll('[data-add]').forEach(e => {
    e.onclick = () => {
      const p = s.catalog.find(p => p.id === e.dataset.add);
      const old = cart.find(l => l.id === p.id);
      if (old) {
        if (old.qty < getStock(p)) old.qty++;
      } else {
        cart.push({ id: p.id, qty: 1, duration: 1, unit: 'day' });
      }
      tab = 'cart';
      render();
    };
  });
  main.querySelectorAll('[data-remove]').forEach(e => {
    e.onclick = () => { cart = cart.filter(l => l.id !== e.dataset.remove); render(); };
  });
  for (const key of ['qty', 'duration', 'unit']) {
    main.querySelectorAll('[data-' + key + ']').forEach(e => {
      e.onchange = () => {
        const l = cart.find(l => l.id === e.dataset[key]);
        if (!l) return;
        l[key] = key === 'unit' ? e.value : Math.max(1, Number(e.value) || 1);
        render();
      };
    });
  }
  if ($('#gps')) {
    $('#gps').onclick = () => {
      gps = true;
      $('#gps').textContent = '📍 Đã ghim GPS mẫu (cổng Đại Cồ Việt)';
      toast('Định vị mẫu; không thu vị trí thật');
    };
  }
  if ($('#checkout')) {
    $('#checkout').onclick = async () => {
      const ok = await act('order', { items: cart, address: $('#address').value, gps, delivery: $('#method').value, notes: $('#notes').value });
      if (ok) {
        cart = [];
        tab = 'orders';
        render();
        open('<h2>Thanh toán mẫu</h2><div class="qrbox"><b>QR CHUYỂN KHOẢN · DEMO</b><p>Không chứa thông tin ngân hàng, không chuyển tiền thật.</p></div><p>Chuyển sang vai trò Quản trị để xác nhận thanh toán.</p>');
      }
    };
  }
  main.querySelectorAll('[data-step]').forEach(e => {
    e.onclick = () => {
      const step = e.dataset.step;
      const oid = e.dataset.id;
      const o = s.orders.find(x => x.id === oid);
      if (['handover', 'return', 'assign'].includes(step)) {
        open(
          '<h2>' + esc(e.textContent) + '</h2>'
          + (step === 'assign'
            ? '<label>Shipper mẫu<select id="shipper"><option>Nguyễn Minh (mẫu)</option><option>Trần An (mẫu)</option></select></label>'
            : '<p class="note">Dùng ảnh minh chứng giả lập cho buổi chấm, không chụp người hoặc tài liệu thật.</p><label>OTP mẫu<input id="otp" placeholder="Xem mã trong vai trò sinh viên" value="' + esc(o.otp) + '"></label><label><input id="proof" type="checkbox" class="checkInline"> Ghi nhận ảnh minh chứng mẫu</label><label>Ghi chú hiện trạng<input id="proofNote" value="Đủ phụ kiện, tình trạng tốt (mẫu)"></label>')
          + '<br><button type="button" id="stepOk">Xác nhận</button>'
        );
        $('#stepOk').onclick = async () => {
          if (await act('transition', { id: oid, step, shipper: $('#shipper')?.value, otp: $('#otp')?.value, proof: $('#proof')?.checked, note: $('#proofNote')?.value })) {
            modal.close();
          }
        };
      } else {
        act('transition', { id: oid, step });
      }
    };
  });
  main.querySelectorAll('[data-appointment]').forEach(e => {
    e.onclick = () => {
      open('<h2>Thỏa thuận trả đồ</h2><label>Thời gian<input type="datetime-local" id="when"></label><label>Địa điểm mẫu<input id="place" value="Cổng Đại Cồ Việt"></label><br><button type="button" id="appointmentOk">Lưu lịch trả</button>');
      $('#appointmentOk').onclick = async () => {
        if (await act('appointment', { id: e.dataset.appointment, when: $('#when').value, place: $('#place').value })) modal.close();
      };
    };
  });
  main.querySelectorAll('[data-confirm-appointment]').forEach(e => {
    e.onclick = () => act('appointment_confirm', { id: e.dataset.confirmAppointment });
  });
  main.querySelectorAll('[data-approve]').forEach(e => {
    e.onclick = () => act('approve', { id: e.dataset.approve });
  });
  if ($('#postBtn')) {
    $('#postBtn').onclick = () => {
      open('<h2>Đăng tin sinh viên</h2><div class="inputs"><label>Tên sản phẩm<input id="postName"></label><label>Giá (VNĐ)<input id="postPrice" type="number" min="1"></label><label>Hình thức<select id="postKind"><option>Bán</option><option>Cho thuê</option></select></label><button type="button" id="postOK">Gửi duyệt</button></div>');
      $('#postOK').onclick = async () => {
        if (await act('post', { name: $('#postName').value, price: $('#postPrice').value, kind: $('#postKind').value })) modal.close();
      };
    };
  }
  if ($('#requestBtn')) {
    $('#requestBtn').onclick = () => {
      open('<h2>Gửi yêu cầu tìm đồ</h2><label>Yêu cầu mẫu<textarea id="requestText"></textarea></label><br><button type="button" id="requestOK">Gửi</button>');
      $('#requestOK').onclick = async () => {
        if (await act('request', { text: $('#requestText').value })) modal.close();
      };
    };
  }
  if ($('#sendMsg')) {
    $('#sendMsg').onclick = () => act('chat', { text: $('#msg').value, role: roles[role] });
  }
}

function openQrModal() {
  open(
    '<div class="qrModal">'
    + '<h2>Mã QR BKRent V3 (Nhóm 1 · ĐHBK Hà Nội)</h2>'
    + '<p class="meta">Quét mã bằng camera điện thoại để mở trực tiếp bản demo công khai trên GitHub Pages hoặc cài app.</p>'
    + '<img class="qrImage" src="./qr-bkrent-v3.png" alt="Mã QR BKRent V3 trên GitHub Pages">'
    + '<a class="qrUrl" href="' + GITHUB_PAGES_URL + '" target="_blank" rel="noopener noreferrer">' + GITHUB_PAGES_URL + '</a>'
    + '<div class="row">'
    + '<button type="button" id="copyQrUrl">Sao chép URL</button>'
    + '<a class="button secondary" href="./qr-bkrent-v3.png" download="qr-bkrent-v3.png">Tải ảnh QR</a>'
    + '</div>'
    + '</div>'
  );
  $('#copyQrUrl').onclick = async () => {
    try {
      await navigator.clipboard.writeText(GITHUB_PAGES_URL);
      toast('Đã sao chép URL GitHub Pages');
    } catch {
      toast(GITHUB_PAGES_URL);
    }
  };
}

function openInstallModal() {
  open(
    '<h2>Cài đặt ứng dụng BKRent V3 trên điện thoại</h2>'
    + '<div class="installSteps">'
    + '<div><h3>📱 Android (Google Chrome / Edge)</h3><ol><li>Mở trang BKRent V3 bằng Chrome.</li><li>Bấm nút <b>Cài đặt ngay</b> (nếu trình duyệt hỗ trợ) hoặc mở menu <b>⋮</b> → chọn <b>Cài đặt ứng dụng</b> / <b>Thêm vào màn hình chính</b>.</li></ol></div>'
    + '<div><h3>🍎 iPhone / iPad (Safari)</h3><ol><li>Mở trang BKRent V3 bằng trình duyệt <b>Safari</b>.</li><li>Bấm biểu tượng <b>Chia sẻ (Share)</b> ở thanh dưới cùng.</li><li>Chọn <b>Thêm vào MH chính (Add to Home Screen)</b> → bấm <b>Thêm</b>.</li></ol></div>'
    + '</div>'
    + '<div class="row actionRow">'
    + '<button type="button" id="openQrFromInstall">Xem mã QR mở trên điện thoại</button>'
    + '</div>'
  );
  $('#openQrFromInstall').onclick = () => openQrModal();
}

async function triggerInstall() {
  if (deferredInstallPrompt) {
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => ({ outcome: 'dismissed' }));
    if (choice?.outcome === 'accepted') {
      toast('Đang cài đặt ứng dụng BKRent...');
    }
    updateInstallUi();
    return;
  }
  openInstallModal();
}

function updateInstallUi() {
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  const banner = $('#pwaBanner');
  if (!banner) return;
  let dismissed = false;
  try { dismissed = sessionStorage.getItem('bkrent-banner-dismissed') === '1'; } catch {}
  const isMobileViewport = window.innerWidth <= 900;
  banner.hidden = isStandalone || dismissed || (!deferredInstallPrompt && !isMobileViewport);
}

$('#role').onchange = e => {
  role = e.target.value;
  tab = role === 'student' ? 'home' : 'work';
  render();
};

$('#cartBtn').onclick = () => {
  role = 'student';
  $('#role').value = role;
  tab = 'cart';
  render();
};

$('#searchBtn').onclick = () => {
  query = $('#search').value;
  role = 'student';
  $('#role').value = role;
  tab = 'home';
  category = 'Tất cả';
  render();
};

$('#search').onkeydown = e => {
  if (e.key === 'Enter') $('#searchBtn').click();
};

$('#share').onclick = () => {
  open('<h2>Chia sẻ phiên demo</h2><p>Mở cùng link này trên điện thoại hoặc máy khác. Trên bản GitHub Pages, mỗi trình duyệt giữ một phiên cục bộ độc lập.</p><input id="shareLink" readonly class="fullWidth" value="' + esc(location.href) + '"><br><br><button type="button" id="copy">Sao chép link</button>');
  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Đã sao chép');
    } catch {
      $('#shareLink').select();
    }
  };
};

$('#reset').onclick = () => {
  open('<h2>Tạo phiên demo mới?</h2><p>Phiên mới bắt đầu với kho mẫu và danh sách đơn trống.</p><button type="button" id="fresh">Tạo phiên</button>');
  $('#fresh').onclick = () => {
    modal.close();
    cart = [];
    tab = 'home';
    role = 'student';
    $('#role').value = role;
    init(true);
  };
};

$('#switchMode').onclick = () => open(
  '<h2>Chế độ hoạt động</h2>'
  + '<p><b>Demo đang bật:</b> tự do chuyển 5 vai trò, 4 khu vực, kho mẫu, không tiền thật.</p>'
  + '<p><b>Môi trường hiện tại:</b> ' + (localMode ? 'Trình duyệt tĩnh (GitHub Pages / Offline) — lưu trạng thái bằng localStorage + BroadcastChannel.' : 'Server Node.js + SQLite cục bộ.') + '</p>'
  + '<button type="button" class="secondary" disabled>Vận hành thật (chưa cấu hình)</button>'
);

$('#installBtn').onclick = () => triggerInstall();
$('#pwaBannerBtn').onclick = () => triggerInstall();
$('#pwaBannerClose').onclick = () => {
  try { sessionStorage.setItem('bkrent-banner-dismissed', '1'); } catch {}
  $('#pwaBanner').hidden = true;
};
$('#qrBtn').onclick = () => openQrModal();

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  updateInstallUi();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  toast('Đã cài BKRent vào màn hình chính');
  updateInstallUi();
});

window.addEventListener('resize', updateInstallUi);

if (syncChannel) {
  syncChannel.onmessage = ev => {
    if (!localMode || !id || ev.data?.id !== id) return;
    const sessions = readLocalSessions();
    if (sessions[id] && sessions[id].version !== version) {
      adopt(sessions[id]);
      render();
    }
  };
}

window.addEventListener('storage', ev => {
  if (!localMode || !id || ev.key !== LOCAL_SESSIONS_KEY) return;
  const sessions = readLocalSessions();
  if (sessions[id] && sessions[id].version !== version) {
    adopt(sessions[id]);
    render();
  }
});

init().then(updateInstallUi);

setInterval(async () => {
  if (localMode || !id || busy || modal.open || tab === 'cart' || document.activeElement?.matches('input,select,textarea')) return;
  try {
    const d = await api('./api/v2/session/' + encodeURIComponent(id));
    if (d.version !== version) {
      adopt(d);
      render();
    }
  } catch (e) {
    if (e.fallbackStatic || e instanceof TypeError) {
      localMode = true;
      updateRuntimeLabel();
    }
  }
}, 5000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
