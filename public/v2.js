import {
  createInitialState,
  applyV3Action,
  calculatePromoDiscount,
  PROMO_CODES,
  HIGH_VALUE_THRESHOLD
} from './v3-engine.js';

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
const money = n => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + 'đ';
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
let promoCode = '';
let attachmentName = '';
let agreedTerms = true;
let chatDraft = '';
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
  // Đã ẩn dòng thông báo chế độ demo theo yêu cầu giao diện sản phẩm.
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
  if (!Array.isArray(s.disputes)) s.disputes = [];
  if (!s.profile) s.profile = { email: 'sinhvien.demo@hust.edu.vn', university: 'Đại học Bách khoa Hà Nội', verified: true, points: 120 };
  if (typeof s.profile.points !== 'number') s.profile.points = 120;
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

function getSettings() {
  return s?.settings || {
    hours: '06:45 – 21:00',
    area: 'Quanh Đại học Bách khoa Hà Nội',
    freeShipping: true,
    deliveryTarget: 15,
    deposit: 50,
    commission: 10
  };
}

function getPolicySections() {
  const cfg = getSettings();
  return [
    {
      key: 'rental',
      title: 'Thuê & giá trần',
      heading: '1. Điều khoản thuê đồ & Chính sách giá trần',
      points: [
        'Giá thuê theo ngày luôn được cam kết không vượt quá 5% giá trị tham chiếu của sản phẩm; khách hàng có thể linh hoạt chọn gói thuê theo giờ, ngày hoặc tuần.',
        `Khu vực phục vụ: ${cfg.area}; khung giờ hoạt động ${cfg.hours} hàng ngày; ${cfg.freeShipping ? 'miễn phí vận chuyển trong khu vực áp dụng' : 'phí giao hàng hiển thị công khai trước khi đặt'} với cam kết giao hỏa tốc mục tiêu dưới ${cfg.deliveryTarget} phút khi còn hàng.`,
        'Ngay khi đơn hàng được xác nhận, hệ thống tự động giữ tồn kho tương ứng để đảm bảo đúng sản phẩm và số lượng cho khách hàng.',
        'Khách hàng có thể lựa chọn giao tận nơi (gửi địa chỉ hoặc vị trí GPS) hoặc nhận trực tiếp tại điểm tập kết BKRent gần trường.'
      ]
    },
    {
      key: 'deposit',
      title: 'Cọc & hoàn cọc',
      heading: `2. Chính sách đặt cọc ${cfg.deposit}% & Hoàn cọc minh bạch`,
      points: [
        `Mức đặt cọc áp dụng đối với dịch vụ thuê đồ là ${cfg.deposit}% giá trị tham chiếu sản phẩm. Tiền cọc được BKRent quản lý tách biệt hoàn toàn với doanh thu và chỉ dùng làm tài sản bảo đảm cho giao dịch thuê.`,
        'Tại thời điểm bàn giao và thu hồi, nhân viên giao nhận cùng khách hàng đối chiếu mã xác nhận OTP và chụp ảnh minh chứng tình trạng thiết bị lưu tập trung trên hệ thống.',
        'Thời gian và địa điểm trả đồ do hai bên thống nhất trực tiếp; nhân viên giao nhận cập nhật lịch hẹn lên hệ thống để khách hàng xác nhận và theo dõi đồng bộ.',
        'Ngay sau khi kiểm tra sản phẩm nguyên vẹn, BKRent hoàn trả 100% tiền cọc qua tài khoản thanh toán ban đầu và cộng +10 điểm tích lũy thành viên cho mỗi đơn hàng hoàn tất.'
      ]
    },
    {
      key: 'late_damage',
      title: 'Hủy, quá hạn & hư hỏng',
      heading: '3. Chính sách hủy đơn, trả quá hạn & Xử lý hư hỏng',
      points: [
        'Hủy đơn miễn phí 100% trước khi đơn hàng được xuất kho (khi đơn ở trạng thái Chờ xác nhận). Trường hợp hủy sau khi đã soạn hàng hoặc đang giao, phí xử lý phát sinh sẽ được thông báo rõ trước khi xác nhận.',
        'Trả đồ quá hạn: hệ thống gửi nhắc hạn trước thời điểm trả; thời gian vượt hạn được tính phụ phí minh bạch theo đơn giá thuê niêm yết tương ứng với khung giờ/ngày phát sinh.',
        'Hư hỏng, thiếu phụ kiện hoặc thất lạc: BKRent căn cứ vào ảnh minh chứng bàn giao – thu hồi để xác định mức bồi hoàn thực tế. Hai bên thống nhất xác nhận khoản khấu trừ có căn cứ trước khi hoàn phần cọc còn lại; BKRent không mặc định trừ toàn bộ tiền cọc.',
        'Mọi phản ánh hoặc tranh chấp đều được tiếp nhận tại mục Hỗ trợ và xử lý dựa trên dữ liệu lịch sử đơn, OTP và ảnh minh chứng lưu trên hệ thống.'
      ]
    },
    {
      key: 'c2c',
      title: 'Chợ sinh viên C2C',
      heading: `4. Quy chế Chợ sinh viên (C2C) & Phí trung gian ${cfg.commission}%`,
      points: [
        'Sinh viên có thể đăng tin bán hoặc cho thuê các vật dụng học tập, thiết bị cá nhân không sử dụng thường xuyên. Mọi tin đăng đều qua quy trình kiểm duyệt của BKRent trước khi hiển thị công khai.',
        `BKRent đóng vai trò đơn vị trung gian đảm bảo an toàn giao dịch: đối chiếu danh tính người tham gia, điều phối giao nhận, giữ cọc ${cfg.deposit}% đối với đơn thuê và hỗ trợ giải quyết khiếu nại.`,
        `Phí dịch vụ trung gian áp dụng là ${cfg.commission}% trên giá trị giao dịch thành công (không tính phí trung gian trên khoản tiền cọc hoàn trả).`,
        'Người đăng tin chịu trách nhiệm cung cấp thông tin trung thực về tình trạng vật dụng, nguồn gốc hợp pháp và tuân thủ nội quy nhà trường.'
      ]
    },
    {
      key: 'service_doc',
      title: 'Dịch vụ tài liệu',
      heading: '5. Quy định dịch vụ in ấn & Chuẩn hóa định dạng tài liệu',
      points: [
        'BKRent cung cấp dịch vụ in hộ, photocopy, scan, đóng quyển và chuẩn hóa định dạng báo cáo Word, bài thuyết trình theo bảng giá niêm yết (báo giá trước khi thực hiện đối với yêu cầu phức tạp).',
        'Cam kết liêm chính học thuật: BKRent chỉ tiếp nhận in ấn và căn chỉnh hình thức trình bày trên tài liệu do sinh viên tự biên soạn; từ chối mọi yêu cầu làm hộ bài tập, đồ án hoặc bài thi.',
        'Tệp tài liệu khách hàng gửi lên chỉ phục vụ trực tiếp cho đơn dịch vụ tương ứng và được xóa định kỳ sau khi hoàn tất bàn giao.'
      ]
    },
    {
      key: 'privacy',
      title: 'Bảo mật dữ liệu',
      heading: '6. Xác thực tài khoản & Chính sách bảo mật thông tin',
      points: [
        'Người dùng xác thực tài khoản bằng email sinh viên chính thức của các trường đại học được hỗ trợ (.edu.vn). Đối với tài sản giá trị cao (từ 1.000.000đ như laptop, thiết bị chuyên dụng), nhân viên giao nhận đối chiếu trực tiếp thẻ sinh viên khi bàn giao.',
        'BKRent tuân thủ nguyên tắc tối giản dữ liệu cá nhân: không yêu cầu tải lên ảnh CCCD ngoài phạm vi cần thiết; thông tin vị trí GPS và ảnh bàn giao chỉ sử dụng cho mục đích điều phối giao nhận, đối soát cọc và giải quyết khiếu nại.',
        'Toàn bộ thông tin tài khoản, lịch sử giao dịch và tệp tài liệu được bảo mật tập trung và không chia sẻ cho bên thứ ba khi chưa có sự đồng ý của khách hàng, trừ trường hợp có yêu cầu hợp pháp từ cơ quan có thẩm quyền.',
        'Khách hàng có quyền tra cứu lịch sử đơn hàng, cập nhật thông tin cá nhân hoặc gửi yêu cầu khóa/xóa tài khoản bất kỳ lúc nào qua bộ phận Chăm sóc khách hàng BKRent.'
      ]
    }
  ];
}

function openPolicyModal(activeKey = 'rental') {
  const sections = getPolicySections();
  const current = sections.find(x => x.key === activeKey) || sections[0];
  open(
    '<h2>Điều khoản sử dụng &amp; Chính sách BKRent</h2>'
    + '<p class="meta">Áp dụng thống nhất cho toàn bộ dịch vụ Cho thuê, Mua sắm, Dịch vụ sinh viên và Chợ sinh viên (C2C) trên nền tảng BKRent.</p>'
    + '<div class="policyTabs">'
    + sections.map(sec => '<button type="button" data-policy-tab="' + sec.key + '" class="' + (sec.key === current.key ? 'active' : '') + '">' + esc(sec.title) + '</button>').join('')
    + '</div>'
    + '<div class="policyCard">'
    + '<h3>' + esc(current.heading) + '</h3>'
    + '<ul class="policyList">' + current.points.map(pt => '<li>' + esc(pt) + '</li>').join('') + '</ul>'
    + '</div>'
    + '<p class="note">Cần hỗ trợ hoặc giải đáp điều khoản? Liên hệ bộ phận CSKH BKRent (06:45 – 21:00) tại mục <b>Hỗ trợ</b>, hotline <b>024 3869 2026</b> hoặc email <b>hotro@bkrent.vn</b>.</p>'
  );
  mb.querySelectorAll('[data-policy-tab]').forEach(btn => {
    btn.onclick = () => openPolicyModal(btn.dataset.policyTab);
  });
}

function openProfileModal() {
  const p = s.profile || { email: 'sinhvien.demo@hust.edu.vn', university: 'Đại học Bách khoa Hà Nội', verified: true, points: 120 };
  open(
    '<h2>Tài khoản &amp; Xác thực sinh viên</h2>'
    + '<div class="policyCard">'
    + '<p><b>Trạng thái:</b> <span class="tag">' + (p.verified ? '✓ Đã xác thực Email SV' : 'Chưa xác thực') + '</span></p>'
    + '<p><b>Email:</b> ' + esc(p.email) + '</p>'
    + '<p><b>Trường:</b> ' + esc(p.university || 'Đại học Bách khoa Hà Nội') + '</p>'
    + '<p><b>Điểm tích lũy BKRent:</b> <strong class="price">' + Number(p.points || 0) + ' điểm</strong> <span class="meta">(+10 điểm / đơn hoàn tất)</span></p>'
    + '</div>'
    + '<div class="inputs" style="margin-top:12px">'
    + '<label>Thử xác thực email sinh viên khác (.edu.vn)<input id="verifyEmail" type="email" value="' + esc(p.email) + '" placeholder="ten.sv@sis.hust.edu.vn"></label>'
    + '<p class="meta">Hỗ trợ email các trường cụm Bách – Kinh – Xây (<code>@sis.hust.edu.vn</code>, <code>@hust.edu.vn</code>, <code>@neu.edu.vn</code>, <code>@huce.edu.vn</code>). Không thu thập CCCD trong bản MVP.</p>'
    + '<button type="button" id="verifySubmit">Xác thực ngay (Demo)</button>'
    + '</div>'
  );
  $('#verifySubmit').onclick = async () => {
    if (await act('verify_profile', { email: $('#verifyEmail').value })) {
      openProfileModal();
    }
  };
}

function openDemoGuideModal() {
  const latest = s.orders[0] || null;
  const steps = [
    { num: 1, title: 'Sinh viên đặt đơn (chọn đồ, mã ưu đãi, tick Điều khoản)', role: 'student', tab: 'home', done: Boolean(latest) },
    { num: 2, title: 'Quản trị xác nhận chuyển khoản mẫu', role: 'admin', tab: 'work', done: latest && ['paid', 'ready', 'assigned', 'delivering', 'out', 'returned', 'completed'].includes(latest.status) },
    { num: 3, title: 'Nhân viên kho kiểm tra tồn kho & soạn hàng', role: 'warehouse', tab: 'work', done: latest && ['ready', 'assigned', 'delivering', 'out', 'returned', 'completed'].includes(latest.status) },
    { num: 4, title: 'Điều phối phân công shipper giao hỏa tốc', role: 'manager', tab: 'work', done: latest && ['assigned', 'delivering', 'out', 'returned', 'completed'].includes(latest.status) },
    { num: 5, title: 'Shipper bắt đầu giao, nhập OTP & ảnh minh chứng bàn giao', role: 'delivery', tab: 'work', done: latest && ['out', 'returned', 'completed'].includes(latest.status) },
    { num: 6, title: 'Shipper nhập lịch trả ↔ Sinh viên xác nhận lịch trả', role: 'delivery', tab: 'work', done: latest && Boolean(latest.appointment?.confirmed) },
    { num: 7, title: 'Shipper thu hồi đồ (OTP + ảnh minh chứng lúc trả)', role: 'delivery', tab: 'work', done: latest && ['returned', 'completed'].includes(latest.status) },
    { num: 8, title: 'Quản trị đối soát hoàn cọc & Sinh viên đánh giá 1–5⭐', role: 'admin', tab: 'work', done: latest && latest.status === 'completed' }
  ];
  const nextStep = steps.find(st => !st.done) || steps[steps.length - 1];
  open(
    '<h2>Kịch bản trình diễn MVP (8 bước)</h2>'
    + '<p class="meta">' + (latest ? 'Đơn gần nhất: <b>' + esc(latest.id) + '</b> · Trạng thái: <span class="tag">' + labels[latest.status] + '</span>' : 'Chưa có đơn trong phiên — bắt đầu từ Bước 1 (chọn Casio hoặc Đồng phục thể dục BK).') + '</p>'
    + '<div class="demoSteps">'
    + steps.map(st =>
      '<div class="demoStep ' + (st.done ? 'done' : st.num === nextStep.num ? 'current' : '') + '">'
      + '<div class="grow"><b>Bước ' + st.num + ': ' + esc(st.title) + '</b><div class="meta">Vai trò: ' + roles[st.role] + (st.done ? ' · Đã xong' : st.num === nextStep.num ? ' · Bước kế tiếp' : '') + '</div></div>'
      + '<button type="button" class="' + (st.num === nextStep.num ? '' : 'secondary') + '" data-jump-role="' + st.role + '" data-jump-tab="' + st.tab + '">Mở ' + roles[st.role] + '</button>'
      + '</div>'
    ).join('')
    + '</div>'
    + '<p class="note">Mẹo thuyết trình: Mở thêm mục <b>📜 Điều khoản</b> và tab <b>Quản trị → Cài đặt</b> để minh họa tính minh bạch cọc 50%, giá trần ≤ 5%/ngày và tham số linh hoạt.</p>'
  );
  mb.querySelectorAll('[data-jump-role]').forEach(btn => {
    btn.onclick = () => {
      role = btn.dataset.jumpRole;
      $('#role').value = role;
      tab = btn.dataset.jumpTab;
      modal.close();
      render();
    };
  });
}

function openProductModal(productId) {
  const p = s.catalog.find(x => x.id === productId);
  if (!p) return;
  const img = productImages[p.id];
  const cfg = getSettings();
  const avail = getStock(p);
  const dailyFee = fee(p, { qty: 1, duration: 1, unit: 'day' });
  const hourFee = fee(p, { qty: 1, duration: 2, unit: 'hour' });
  const weekFee = fee(p, { qty: 1, duration: 1, unit: 'week' });
  const dep = p.type === 'rent' ? Math.round(p.value * (cfg.deposit / 100)) : 0;

  open(
    '<div class="productDetail">'
    + '<div class="detailPhotoWrap"><img class="detailPhoto" src="' + img.src + '" alt="' + esc(p.name) + '"></div>'
    + '<span class="tag">' + esc(p.category) + ' · Mã ' + esc(p.id) + '</span>'
    + '<h2 style="margin:8px 0 4px">' + esc(p.name) + '</h2>'
    + '<p class="meta">Nguồn ảnh tham khảo: <a href="' + esc(img.source) + '" target="_blank" rel="noopener noreferrer">' + esc(img.credit) + '</a></p>'
    + (p.type === 'rent'
      ? '<div class="policyCard">'
        + '<p><b>Giá trị tham chiếu:</b> ' + money(p.value) + ' · <b>Đặt cọc (' + cfg.deposit + '%):</b> ' + money(dep) + '</p>'
        + '<p><b>Bảng giá thuê mẫu (≤ 5%/ngày):</b> 2 giờ: ' + money(hourFee) + ' · 1 ngày: <b>' + money(dailyFee) + '</b> · 1 tuần: ' + money(weekFee) + '</p>'
        + '<p><b>Tồn kho khả dụng:</b> ' + avail + ' / ' + p.stock + ' sản phẩm</p>'
        + '</div>'
      : p.type === 'service'
        ? '<div class="policyCard"><p><b>Đơn giá cơ bản:</b> ' + money(p.price) + ' (báo giá chi tiết theo số trang/yêu cầu phức tạp).</p><p>Hỗ trợ tải file mô phỏng tại giỏ hàng. Chỉ hỗ trợ in ấn &amp; định dạng, không làm hộ bài kiểm tra.</p></div>'
        : '<div class="policyCard"><p><b>Giá bán mẫu:</b> ' + money(p.price) + ' · <b>Còn lại:</b> ' + avail + '</p><p>Giao dịch qua trung gian BKRent (phí trung gian ' + cfg.commission + '%, có kiểm duyệt tin).</p></div>')
    + (p.value >= HIGH_VALUE_THRESHOLD ? '<p class="note">⚠️ <b>Tài sản giá trị cao:</b> Yêu cầu kiểm tra trực tiếp thẻ sinh viên khi bàn giao (theo Điều khoản mục 6).</p>' : '')
    + '<div class="row actionRow">'
    + '<button type="button" id="modalAddCart" ' + (!avail ? 'disabled' : '') + '>' + (p.type === 'service' ? 'Thêm dịch vụ vào giỏ' : p.type === 'sale' ? 'Mua ngay' : 'Thuê ngay') + '</button>'
    + '<button type="button" class="secondary" id="modalViewPolicy">Xem điều khoản</button>'
    + '</div>'
    + '</div>'
  );
  $('#modalAddCart').onclick = () => {
    addToCart(p.id);
    modal.close();
  };
  $('#modalViewPolicy').onclick = () => openPolicyModal(p.type === 'service' ? 'service_doc' : p.type === 'sale' ? 'c2c' : 'deposit');
}

function addToCart(productId) {
  const p = s.catalog.find(x => x.id === productId);
  if (!p || !getStock(p)) return;
  const old = cart.find(l => l.id === p.id);
  if (old) {
    if (old.qty < getStock(p)) old.qty++;
  } else {
    cart.push({ id: p.id, qty: 1, duration: 1, unit: 'day' });
  }
  tab = 'cart';
  render();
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
  const cfg = getSettings();
  const dep = Math.round(p.value * (cfg.deposit / 100));
  return '<article class="card">'
    + '<div class="thumb cardClickable" data-detail="' + p.id + '" title="Xem chi tiết sản phẩm"><img class="productPhoto" src="' + img.src + '" alt="' + esc(p.name) + ' — ảnh tham khảo" loading="lazy" decoding="async"><small>' + esc(p.category) + '</small></div>'
    + '<div class="content">'
    + '<h3 class="cardClickable" data-detail="' + p.id + '">' + esc(p.name) + '</h3>'
    + '<div class="price">' + money(p.price) + (p.type === 'rent' ? '<small class="meta"> / ngày</small>' : '') + '</div>'
    + '<span class="meta">' + (p.type === 'rent' ? 'Cọc ' + money(dep) + ' (' + cfg.deposit + '%) · Còn ' + getStock(p) : p.type === 'service' ? 'Giá tham khảo · theo yêu cầu' : 'Tin sinh viên · mẫu') + '</span>'
    + (p.value >= HIGH_VALUE_THRESHOLD ? '<span class="badgeWarn">Cần kiểm tra thẻ SV</span>' : '')
    + '<a class="photoCredit" href="' + esc(img.source) + '" target="_blank" rel="noopener noreferrer">Ảnh: ' + esc(img.credit) + '</a>'
    + '<button type="button" data-add="' + p.id + '" ' + (!getStock(p) ? 'disabled' : '') + '>' + (p.type === 'service' ? 'Đặt dịch vụ' : p.type === 'sale' ? 'Mua ngay' : 'Thuê ngay') + '</button>'
    + '</div></article>';
}

function home() {
  const cfg = getSettings();
  const titles = { home: 'Sản phẩm nổi bật', rent: 'Đồ cho thuê', sale: 'Sản phẩm mua bán', service: 'Dịch vụ sinh viên', market: 'Chợ sinh viên' };
  const ps = s.catalog
    .filter(p => tab === 'home' || (tab === 'rent' && p.type === 'rent') || (tab === 'sale' && p.type === 'sale') || (tab === 'service' && p.type === 'service') || (tab === 'market' && p.category === 'Chợ sinh viên'))
    .filter(p => (category === 'Tất cả' || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase()));
  const cats = ['Tất cả', ...new Set(s.catalog.map(p => p.category))];
  const approvedPosts = s.posts.filter(p => p.status === 'approved');
  return (tab === 'home'
    ? '<section class="hero"><div><small>GIAO HỎA TỐC · ' + (cfg.freeShipping ? 'MIỄN PHÍ' : 'NHANH') + ' QUANH BK</small><h1>Thiếu đồ học tập?<br>BKRent có ngay.</h1><p>Thuê đồ (≤ 5%/ngày), mua bán và đặt dịch vụ sinh viên. Mục tiêu giao dưới ' + cfg.deliveryTarget + ' phút · Cọc ' + cfg.deposit + '% hoàn minh bạch.</p><div class="row"><button type="button" data-tab="rent">Khám phá đồ cho thuê</button><button type="button" class="secondary heroBtnSec" id="heroPolicyBtn">Điều khoản &amp; cọc ' + cfg.deposit + '%</button></div></div><img src="./bkrent-logo.webp" alt="Logo BKRent"></section>'
    : '')
    + nav(navItems)
    + '<div class="sectionHead"><h2>' + titles[tab] + '</h2><span class="meta">' + ps.length + ' kết quả · Ảnh tham khảo</span></div>'
    + (tab === 'market' ? '<div class="panel row"><div class="grow"><b>Đăng đồ bạn muốn bán hoặc cho thuê</b><div class="meta">BKRent duyệt tin · giữ cọc an toàn · phí trung gian ' + cfg.commission + '%</div></div><button type="button" id="postBtn">Đăng tin</button></div>' : '')
    + '<div class="chips">' + cats.map(c => '<button type="button" data-cat="' + esc(c) + '" class="' + (category === c ? 'active' : '') + '">' + esc(c) + '</button>').join('') + '</div><br>'
    + '<div class="grid">' + (ps.map(card).join('') || '<p>Không tìm thấy sản phẩm.</p>') + '</div>'
    + (tab === 'market'
      ? '<h2 style="margin-top:24px">Tin từ sinh viên đã duyệt (' + approvedPosts.length + ')</h2>'
        + (approvedPosts.map(p =>
          '<div class="panel row"><div class="grow"><b>' + esc(p.name) + '</b> <span class="tag">Đã duyệt · Phí C2C ' + cfg.commission + '%</span><div class="meta">' + money(p.price) + ' · ' + esc(p.kind) + ' · Giao dịch qua trung gian BKRent</div></div><button type="button" class="secondary" data-inquire="' + esc(p.name) + '">Nhắn trao đổi</button></div>'
        ).join('') || '<div class="panel empty">Chưa có tin sinh viên nào được duyệt. Hãy bấm <b>Đăng tin</b> rồi chuyển sang <b>Quản trị → Duyệt tin</b> để demo luồng C2C.</div>')
      : '')
    + '<div class="sectionHead"><h2>Không tìm thấy món cần thiết?</h2><button type="button" class="secondary" id="requestBtn">Gửi yêu cầu</button></div>';
}

function fee(p, l) {
  return Math.ceil((p.type === 'rent' ? Math.min(p.price, Math.floor(p.value * 0.05)) * (l.unit === 'hour' ? l.duration / 24 : l.unit === 'week' ? l.duration * 7 : l.duration) : p.price) / 100) * 100 * l.qty;
}

function cartView() {
  const cfg = getSettings();
  const depRate = cfg.deposit / 100;
  const lines = cart.map(l => ({ l, p: s.catalog.find(p => p.id === l.id) })).filter(x => x.p);
  const subtotal = lines.reduce((a, { p, l }) => a + fee(p, l), 0);
  const promo = calculatePromoDiscount(subtotal, promoCode);
  const total = Math.max(0, subtotal - promo.discount);
  const dep = lines.reduce((a, { p, l }) => a + (p.type === 'rent' ? Math.round(p.value * depRate) * l.qty : 0), 0);
  const hasService = lines.some(({ p }) => p.type === 'service');
  const hasHighValue = lines.some(({ p }) => p.value >= HIGH_VALUE_THRESHOLD);

  return nav(navItems)
    + '<h1>Giỏ hàng</h1>'
    + '<div class="split">'
    + '<section>'
    + (lines.map(({ p, l }) =>
      '<div class="panel"><div class="row"><img class="cartPhoto" src="' + productImages[p.id].src + '" alt="' + esc(p.name) + '"><div class="grow"><b>' + esc(p.name) + '</b><div class="meta">' + money(fee(p, l)) + (p.type === 'rent' ? ' · Cọc ' + money(Math.round(p.value * depRate) * l.qty) : '') + '</div></div><button type="button" class="secondary" data-remove="' + p.id + '">Xóa</button></div>'
      + '<div class="row"><label>Số lượng<input type="number" min="1" max="' + getStock(p) + '" value="' + l.qty + '" data-qty="' + p.id + '"></label>'
      + (p.type === 'rent'
        ? '<label>Thời lượng<input type="number" min="1" max="720" value="' + l.duration + '" data-duration="' + p.id + '"></label><label>Đơn vị<select data-unit="' + p.id + '"><option value="hour" ' + (l.unit === 'hour' ? 'selected' : '') + '>Giờ</option><option value="day" ' + (l.unit === 'day' ? 'selected' : '') + '>Ngày</option><option value="week" ' + (l.unit === 'week' ? 'selected' : '') + '>Tuần</option></select></label>'
        : '')
      + '</div></div>'
    ).join('') || '<div class="panel empty">Giỏ hàng trống. Chọn sản phẩm ở mục <b>Cho thuê</b>, <b>Mua sắm</b> hoặc <b>Dịch vụ</b>.</div>')
    + (hasService
      ? '<div class="panel"><h3>📎 Tệp tài liệu dịch vụ (mô phỏng)</h3><p class="meta">Chỉ ghi nhận tên file trong phiên demo, không tải tệp thật lên máy chủ.</p><input type="file" id="serviceFile" accept=".pdf,.doc,.docx,.ppt,.pptx">' + (attachmentName ? '<p class="meta" style="margin-top:8px">Đã chọn: <b>' + esc(attachmentName) + '</b></p>' : '') + '</div>'
      : '')
    + '</section>'
    + '<section class="panel"><h2>Thông tin nhận hàng</h2>'
    + (hasHighValue ? '<p class="note">⚠️ Đơn có tài sản giá trị cao (≥ 1.000.000đ): cần xuất trình <b>Thẻ sinh viên</b> để đối chiếu trực tiếp khi nhận đồ.</p>' : '')
    + '<div class="inputs">'
    + '<label>Phương thức<select id="method"><option value="ship">' + (cfg.freeShipping ? 'Giao miễn phí quanh BK (< ' + cfg.deliveryTarget + ' phút)' : 'Giao hàng quanh BK') + '</option><option value="pickup">Tự đến kho BKRent</option></select></label>'
    + '<label>Địa chỉ mẫu<input id="address" value="Cổng Đại Cồ Việt (mẫu)"></label>'
    + '<button type="button" class="secondary" id="gps">📍 ' + (gps ? 'Đã ghim GPS mẫu' : 'Ghim GPS mẫu') + '</button>'
    + '<label>Ghi chú yêu cầu (không nhập dữ liệu thật)<textarea id="notes" placeholder="Ví dụ: In 2 mặt, đóng ghim, giao trước 7h30"></textarea></label>'
    + '<div class="promoRow"><input id="promoInput" value="' + esc(promoCode) + '" placeholder="Mã ưu đãi (BKSINHVIEN / CHAOBAN)"><button type="button" class="secondary" id="applyPromo">Áp dụng</button></div>'
    + (promo.code ? '<span class="meta" style="color:#137333">✓ Đã áp mã <b>' + esc(promo.code) + '</b> (-' + money(promo.discount) + ')</span>' : '<span class="meta">Gợi ý mã demo: <code>BKSINHVIEN</code> (-10%) hoặc <code>CHAOBAN</code> (-5.000đ)</span>')
    + '</div><hr>'
    + '<div class="row"><span class="grow">Tiền hàng/thuê</span><b>' + money(subtotal) + '</b></div>'
    + (promo.discount ? '<div class="row"><span class="grow">Ưu đãi (' + esc(promo.code) + ')</span><b style="color:#137333">-' + money(promo.discount) + '</b></div>' : '')
    + '<div class="row"><span class="grow">Cọc (' + cfg.deposit + '%)</span><b>' + money(dep) + '</b></div>'
    + '<div class="row"><span class="grow">Vận chuyển</span><b>' + (cfg.freeShipping ? 'Miễn phí' : 'Theo khu vực') + '</b></div><hr>'
    + '<div class="row"><b class="grow">Tổng thanh toán mẫu</b><b class="price">' + money(total + dep) + '</b></div>'
    + '<label class="termsBox"><input type="checkbox" id="agreeTerms" class="checkInline" ' + (agreedTerms ? 'checked' : '') + '> <span>Tôi đồng ý với <button type="button" class="linkBtn inlineLink" id="cartPolicyLink">Điều khoản thuê, Chính sách cọc ' + cfg.deposit + '% &amp; Hủy/Hư hỏng</button> của BKRent.</span></label>'
    + '<p class="note">Chuyển khoản QR minh họa. Không có tài khoản nhận tiền thật.</p>'
    + '<button type="button" id="checkout" class="orange fullWidth" ' + (!lines.length ? 'disabled' : '') + '>Đặt đơn demo</button>'
    + '</section></div>';
}

function orderCard(o) {
  const actions = [];
  const steps = {
    admin: { awaiting_payment: ['confirm', 'Xác nhận chuyển khoản'], returned: ['refund', 'Đối soát & hoàn cọc'] },
    manager: { ready: ['assign', 'Phân công shipper'] },
    warehouse: { paid: ['prepare', 'Xác nhận soạn hàng'] },
    delivery: { assigned: ['dispatch', 'Bắt đầu giao'], delivering: ['handover', 'Xác nhận bàn giao'], out: ['return', 'Xác nhận thu hồi'] },
    student: { awaiting_payment: ['cancel', 'Hủy đơn miễn phí'] }
  };
  const step = steps[role]?.[o.status];
  if (step) actions.push('<button type="button" data-step="' + step[0] + '" data-id="' + o.id + '">' + step[1] + '</button>');
  if (role === 'delivery' && o.status === 'out') actions.push('<button type="button" class="secondary" data-appointment="' + o.id + '">Nhập lịch trả</button>');
  if (role === 'student' && o.appointment && !o.appointment.confirmed) actions.push('<button type="button" data-confirm-appointment="' + o.id + '">Xác nhận lịch trả</button>');
  if (role === 'student' && o.status === 'completed' && !o.rating) actions.push('<button type="button" class="secondary" data-rate="' + o.id + '">⭐ Đánh giá dịch vụ</button>');

  return '<article class="panel"><div class="row"><b class="grow">' + esc(o.id) + (o.highValueCheck ? ' <span class="badgeWarn">Kiểm tra thẻ SV</span>' : '') + '</b><span class="tag">' + labels[o.status] + '</span></div><hr>'
    + o.lines.map(l => '<div class="row"><span class="grow">' + esc(l.name) + ' × ' + l.qty + '</span><b>' + money(l.fee) + '</b></div>').join('')
    + (o.discount ? '<p class="meta" style="color:#137333">Ưu đãi mã ' + esc(o.promoCode) + ': -' + money(o.discount) + '</p>' : '')
    + '<p class="meta">Cọc: ' + money(o.deposit) + ' · Tổng: ' + money(o.total + o.deposit) + ' · ' + dt(o.created) + '</p>'
    + '<p>📍 ' + esc(o.address) + (o.gps ? ' · GPS mẫu' : '') + ' · ' + (o.delivery === 'pickup' ? 'Tự nhận tại kho' : 'Giao miễn phí') + '</p>'
    + (o.attachmentName ? '<p class="meta">📎 Tệp đính kèm mẫu: <b>' + esc(o.attachmentName) + '</b></p>' : '')
    + (o.notes ? '<p class="meta">📝 Ghi chú: ' + esc(o.notes) + '</p>' : '')
    + (o.shipper ? '<p>Shipper: ' + esc(o.shipper) + '</p>' : '')
    + (role === 'student' && ['delivering', 'out'].includes(o.status) ? '<p class="note">OTP giao nhận mẫu: <strong>' + o.otp + '</strong></p>' : '')
    + (o.appointment ? '<p>Hẹn trả: ' + esc(o.appointment.when) + ' · ' + esc(o.appointment.place) + ' · ' + (o.appointment.confirmed ? 'Đã xác nhận' : 'Chờ SV xác nhận') + '</p>' : '')
    + (o.settlement ? '<p class="note">💰 Quyết toán cọc: Hoàn <b>' + money(o.settlement.refunded) + '</b>' + (o.settlement.deduction > 0 ? ' · Khấu trừ <b>' + money(o.settlement.deduction) + '</b>' : '') + ' — ' + esc(o.settlement.note) + '</p>' : '')
    + (o.rating ? '<p class="meta">⭐ Đánh giá: <b>' + '★'.repeat(o.rating.stars) + '☆'.repeat(5 - o.rating.stars) + '</b>' + (o.rating.comment ? ' — "' + esc(o.rating.comment) + '"' : '') + '</p>' : '')
    + o.proofs.map(x => '<p class="meta">✓ ' + esc(x.label) + (x.note ? ' (' + esc(x.note) + ')' : '') + ' · ' + dt(x.time) + '</p>').join('')
    + '<details><summary>Lịch sử đơn (' + o.history.length + ' mốc)</summary><ul class="timeline">' + o.history.map(h => '<li>' + dt(h.time) + ' — ' + esc(h.msg) + '</li>').join('') + '</ul></details>'
    + '<div class="row actionRow">' + actions.join('') + '</div></article>';
}

function settingsView() {
  const cfg = getSettings();
  const canEdit = role === 'admin';
  return '<div class="panel">'
    + '<h2>Tham số vận hành &amp; Chính sách kinh doanh</h2>'
    + '<p class="meta">Các mức phí, tỷ lệ cọc và thời gian phục vụ có thể điều chỉnh linh hoạt trong trang quản trị mà không cần sửa mã nguồn.</p>'
    + '<div class="inputs">'
    + '<label>Giờ hoạt động<input id="cfgHours" value="' + esc(cfg.hours) + '" ' + (canEdit ? '' : 'disabled') + '></label>'
    + '<label>Khu vực phục vụ thí điểm<input id="cfgArea" value="' + esc(cfg.area) + '" ' + (canEdit ? '' : 'disabled') + '></label>'
    + '<div class="row">'
    + '<label class="grow">Mục tiêu giao hàng (phút)<input id="cfgTarget" type="number" min="5" max="60" value="' + cfg.deliveryTarget + '" ' + (canEdit ? '' : 'disabled') + '></label>'
    + '<label class="grow">Tỷ lệ đặt cọc (%)<input id="cfgDeposit" type="number" min="10" max="80" value="' + cfg.deposit + '" ' + (canEdit ? '' : 'disabled') + '></label>'
    + '<label class="grow">Phí trung gian C2C (%)<input id="cfgCommission" type="number" min="0" max="30" value="' + cfg.commission + '" ' + (canEdit ? '' : 'disabled') + '></label>'
    + '</div>'
    + '<label><input id="cfgFreeShip" type="checkbox" class="checkInline" ' + (cfg.freeShipping ? 'checked' : '') + ' ' + (canEdit ? '' : 'disabled') + '> Miễn phí vận chuyển trong khu vực thí điểm</label>'
    + (canEdit
      ? '<button type="button" id="saveSettings">Lưu tham số vận hành</button>'
      : '<p class="note">Chuyển sang vai trò <b>Quản trị</b> để chỉnh sửa tham số kinh doanh.</p>')
    + '</div></div>';
}

function dashboard() {
  const all = s.orders;
  const openOrders = all.filter(o => !['completed', 'cancelled'].includes(o.status));
  const revenue = all.filter(o => o.status === 'completed').reduce((x, o) => x + o.total, 0);
  const held = openOrders.filter(o => o.status !== 'awaiting_payment').reduce((x, o) => x + o.deposit, 0);
  const openDisputes = (s.disputes || []).filter(d => d.status === 'open').length;
  const choices = [
    ['work', 'Đơn hàng'],
    ['inventory', 'Kho hàng'],
    ['moderation', 'Duyệt tin'],
    ['support', 'Hỗ trợ' + (openDisputes ? ' (' + openDisputes + ')' : '')],
    ['settings', 'Cài đặt'],
    ['audit', 'Nhật ký']
  ];
  return '<div class="sectionHead"><h1>' + roles[role] + ' · Trung tâm vận hành</h1><span class="tag">Phiên demo</span></div>'
    + '<div class="summary"><div class="panel">Đơn đang mở<strong>' + openOrders.length + '</strong></div><div class="panel">Doanh thu mẫu<strong>' + money(revenue) + '</strong></div><div class="panel">Cọc đang giữ<strong>' + money(held) + '</strong></div><div class="panel">Tin chờ duyệt / KN<strong>' + s.posts.filter(p => p.status === 'pending').length + ' / ' + openDisputes + '</strong></div></div>'
    + nav(choices)
    + (tab === 'inventory'
      ? '<div class="panel tablewrap"><h2>Kho sản phẩm mẫu</h2><table><thead><tr><th>Mã</th><th>Sản phẩm</th><th>Giá trị</th><th>Giá ngày</th><th>Tồn khả dụng</th></tr></thead><tbody>' + s.catalog.map(p => '<tr><td>' + p.id + '</td><td>' + esc(p.name) + '</td><td>' + money(p.value) + '</td><td>' + money(p.price) + '</td><td>' + getStock(p) + ' / ' + p.stock + '</td></tr>').join('') + '</tbody></table></div>'
      : tab === 'moderation'
        ? '<h2>Tin sinh viên</h2>' + (s.posts.map(p => '<div class="panel row"><div class="grow"><b>' + esc(p.name) + '</b><p>' + money(p.price) + ' · ' + esc(p.kind) + ' · ' + esc(p.status) + '</p></div>' + (p.status === 'pending' && role === 'admin' ? '<button type="button" data-approve="' + p.id + '">Duyệt</button>' : '') + '</div>').join('') || '<div class="panel empty">Chưa có tin</div>')
        : tab === 'settings'
          ? settingsView()
          : tab === 'audit'
            ? '<div class="panel">' + (s.audit.map(a => '<p>' + dt(a.time) + ' · ' + esc(a.msg) + '</p>').join('') || 'Chưa có nhật ký') + '</div>'
            : tab === 'support'
              ? support()
              : '<h2>Đơn hàng</h2>' + (all.map(orderCard).join('') || '<div class="panel empty">Chưa có đơn hàng. Chuyển sang Sinh viên để đặt đơn mẫu.</div>'));
}

function support() {
  const cfg = getSettings();
  const disputes = s.disputes || [];
  return '<div class="split">'
    + '<div>'
    + '<div class="panel"><h2>Chat hỗ trợ trực tiếp</h2>'
    + '<p class="meta">Phục vụ ' + esc(cfg.hours) + ' · Hotline: <b>024 3869 2026</b></p>'
    + (s.messages.map(m => '<p><b>' + esc(m.role) + ':</b> ' + esc(m.text) + '</p>').join('') || '<p class="meta">Chưa có tin nhắn trong phiên.</p>')
    + '<label>Tin nhắn mẫu<input id="msg" value="' + esc(chatDraft) + '" placeholder="Nhập câu hỏi về đơn hàng, cọc hoặc sản phẩm..."></label><br><button type="button" id="sendMsg">Gửi</button></div>'
    + '<div class="panel"><h2>Khiếu nại &amp; Giải quyết tranh chấp</h2>'
    + '<p class="meta">Đối soát dựa trên mã đơn, OTP và ảnh minh chứng bàn giao/thu hồi.</p>'
    + (disputes.map(d =>
      '<div class="policyCard" style="margin-bottom:10px"><div class="row"><b class="grow">' + esc(d.id) + (d.orderId ? ' · Đơn ' + esc(d.orderId) : '') + '</b><span class="tag">' + (d.status === 'resolved' ? 'Đã xử lý' : 'Đang mở') + '</span></div>'
      + '<p style="margin:6px 0">' + esc(d.reason) + '</p>'
      + (d.resolution ? '<p class="meta">✓ Kết quả: ' + esc(d.resolution) + '</p>' : '')
      + (role === 'admin' && d.status === 'open' ? '<button type="button" class="secondary" data-resolve-dispute="' + esc(d.id) + '">Xác nhận đã xử lý</button>' : '')
      + '</div>'
    ).join('') || '<p class="meta">Chưa có khiếu nại nào.</p>')
    + '<button type="button" class="secondary" id="disputeBtn">Gửi phản ánh / Khiếu nại</button></div>'
    + '</div>'
    + '<div>'
    + '<div class="panel"><h2>Yêu cầu tìm đồ</h2>'
    + (s.requests.map(r => '<p>' + esc(r.text) + ' · ' + dt(r.time) + '</p>').join('') || '<p class="meta">Chưa có yêu cầu tìm đồ mới.</p>')
    + '<button type="button" id="requestBtn">Gửi yêu cầu</button></div>'
    + '<div class="panel"><h2>Điều khoản &amp; Chính sách</h2>'
    + '<p class="meta">Tra cứu quy định thuê đồ, cọc ' + cfg.deposit + '%, hoàn cọc, hủy đơn, Chợ SV ' + cfg.commission + '% và bảo mật dữ liệu.</p>'
    + '<div class="chips">'
    + '<button type="button" data-policy="rental">Giá trần ≤ 5%</button>'
    + '<button type="button" data-policy="deposit">Cọc ' + cfg.deposit + '%</button>'
    + '<button type="button" data-policy="late_damage">Hư hỏng / Quá hạn</button>'
    + '<button type="button" data-policy="c2c">C2C ' + cfg.commission + '%</button>'
    + '<button type="button" data-policy="privacy">Bảo mật dữ liệu</button>'
    + '</div></div>'
    + '</div></div>';
}

function renderMobileNav() {
  const navEl = $('#tabs');
  if (!navEl) return;
  const cartQty = cart.reduce((n, l) => n + l.qty, 0);
  const items = role === 'student'
    ? [
      ['home', '🏠', 'Trang chủ'],
      ['rent', '🎒', 'Cho thuê'],
      ['cart', '🛒', 'Giỏ' + (cartQty ? ' (' + cartQty + ')' : '')],
      ['orders', '📦', 'Đơn hàng'],
      ['support', '💬', 'Hỗ trợ']
    ]
    : [
      ['work', '📋', 'Đơn hàng'],
      ['inventory', '📦', 'Kho'],
      ['support', '💬', 'Hỗ trợ'],
      ['settings', '⚙️', 'Cài đặt']
    ];
  navEl.innerHTML = items.map(([k, ic, label]) =>
    '<button type="button" data-mob-tab="' + k + '" class="' + (tab === k ? 'active' : '') + '"><span>' + ic + '</span><small>' + label + '</small></button>'
  ).join('');
  navEl.querySelectorAll('[data-mob-tab]').forEach(btn => {
    btn.onclick = () => {
      tab = btn.dataset.mobTab;
      category = 'Tất cả';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });
}

function renderHeaderMeta() {
  const cfg = getSettings();
  const areaEl = $('#areaLabel');
  const hoursEl = $('#hoursLabel');
  const profileEl = $('#profileBtn');
  if (areaEl) areaEl.textContent = '📍 ' + cfg.area;
  if (hoursEl) hoursEl.textContent = cfg.hours + ' · ' + (cfg.freeShipping ? 'Giao miễn phí' : 'Giao nhanh');
  if (profileEl && s?.profile) {
    profileEl.textContent = '✓ ' + s.profile.email.split('@')[0] + ' · ' + Number(s.profile.points || 0) + 'đ';
    profileEl.title = s.profile.email + ' (' + (s.profile.university || 'ĐHBK Hà Nội') + ')';
  }
}

function render() {
  if (!s) return;
  $('#cartCount').textContent = cart.reduce((n, l) => n + l.qty, 0);
  renderHeaderMeta();
  main.innerHTML = role === 'student'
    ? (tab === 'cart'
      ? cartView()
      : tab === 'orders'
        ? nav(navItems) + '<h1>Đơn của tôi</h1>' + (s.orders.map(orderCard).join('') || '<div class="panel empty">Bạn chưa đặt đơn.</div>')
        : tab === 'support'
          ? nav(navItems) + support()
          : home())
    : dashboard();
  renderMobileNav();
  bind();
}

function bind() {
  main.querySelectorAll('[data-tab]').forEach(e => {
    e.onclick = () => { tab = e.dataset.tab; category = 'Tất cả'; query = ''; render(); };
  });
  main.querySelectorAll('[data-cat]').forEach(e => {
    e.onclick = () => { category = e.dataset.cat; render(); };
  });
  main.querySelectorAll('[data-detail]').forEach(e => {
    e.onclick = () => openProductModal(e.dataset.detail);
  });
  main.querySelectorAll('[data-add]').forEach(e => {
    e.onclick = () => addToCart(e.dataset.add);
  });
  main.querySelectorAll('[data-policy]').forEach(e => {
    e.onclick = () => openPolicyModal(e.dataset.policy);
  });
  if ($('#heroPolicyBtn')) {
    $('#heroPolicyBtn').onclick = () => openPolicyModal('deposit');
  }
  main.querySelectorAll('[data-inquire]').forEach(e => {
    e.onclick = () => {
      chatDraft = 'Mình quan tâm tin "' + e.dataset.inquire + '" trên Chợ sinh viên BKRent.';
      tab = 'support';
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
  if ($('#serviceFile')) {
    $('#serviceFile').onchange = e => {
      const f = e.target.files?.[0];
      attachmentName = f ? `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)` : '';
      render();
    };
  }
  if ($('#applyPromo')) {
    $('#applyPromo').onclick = () => {
      const val = ($('#promoInput')?.value || '').trim().toUpperCase();
      if (!val) {
        promoCode = '';
        render();
        return;
      }
      if (!Object.hasOwn(PROMO_CODES, val)) {
        toast('Mã ưu đãi không hợp lệ. Thử BKSINHVIEN hoặc CHAOBAN.');
        return;
      }
      promoCode = val;
      toast('Đã áp mã ' + val);
      render();
    };
  }
  if ($('#agreeTerms')) {
    $('#agreeTerms').onchange = e => { agreedTerms = e.target.checked; };
  }
  if ($('#cartPolicyLink')) {
    $('#cartPolicyLink').onclick = () => openPolicyModal('rental');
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
      if (!agreedTerms) {
        toast('Vui lòng đồng ý với Điều khoản & Chính sách BKRent trước khi đặt đơn.');
        return;
      }
      const ok = await act('order', {
        items: cart,
        address: $('#address').value,
        gps,
        delivery: $('#method').value,
        notes: $('#notes').value,
        promoCode,
        attachmentName,
        agreedTerms: true
      });
      if (ok) {
        cart = [];
        promoCode = '';
        attachmentName = '';
        tab = 'orders';
        render();
        open('<h2>Thanh toán mẫu</h2><div class="qrbox"><b>QR CHUYỂN KHOẢN · DEMO</b><p>Không chứa thông tin ngân hàng, không chuyển tiền thật.</p></div><p>Chuyển sang vai trò <b>Quản trị</b> (hoặc mở <b>Kịch bản demo</b>) để xác nhận thanh toán.</p>');
      }
    };
  }
  main.querySelectorAll('[data-step]').forEach(e => {
    e.onclick = () => {
      const step = e.dataset.step;
      const oid = e.dataset.id;
      const o = s.orders.find(x => x.id === oid);
      if (step === 'refund') {
        open(
          '<h2>Đối soát &amp; hoàn cọc đơn ' + esc(o.id) + '</h2>'
          + '<p class="meta">Tiền cọc đang giữ: <b>' + money(o.deposit) + '</b></p>'
          + '<div class="inputs">'
          + '<label>Kết quả kiểm tra hiện trạng<select id="refundMode"><option value="full">Đồ nguyên vẹn — Hoàn 100% cọc (' + money(o.deposit) + ')</option><option value="deduct">Phát sinh hư hỏng / quá hạn có minh chứng</option></select></label>'
          + '<div id="deductBox" hidden>'
          + '<label>Mức khấu trừ có căn cứ (VNĐ)<input id="deduction" type="number" min="0" max="' + o.deposit + '" value="0"></label>'
          + '<label>Căn cứ đối soát minh chứng<input id="refundNote" placeholder="VD: Quá hạn 2 giờ hoặc thiếu cáp sạc (2 bên đã xác nhận)"></label>'
          + '</div>'
          + '<p class="note">Sau khi hoàn tất, tiền cọc được đối soát minh bạch và sinh viên nhận +10 điểm tích lũy.</p>'
          + '<button type="button" id="refundOk">Xác nhận quyết toán</button>'
          + '</div>'
        );
        $('#refundMode').onchange = ev => {
          $('#deductBox').hidden = ev.target.value !== 'deduct';
        };
        $('#refundOk').onclick = async () => {
          const isDeduct = $('#refundMode').value === 'deduct';
          const deduction = isDeduct ? Number($('#deduction').value || 0) : 0;
          const refundNote = isDeduct ? $('#refundNote').value : 'Đồ nguyên vẹn, hoàn 100% tiền cọc';
          if (await act('transition', { id: oid, step: 'refund', deduction, refundNote })) {
            modal.close();
          }
        };
        return;
      }
      if (['handover', 'return', 'assign'].includes(step)) {
        open(
          '<h2>' + esc(e.textContent) + '</h2>'
          + (step === 'assign'
            ? '<label>Shipper mẫu<select id="shipper"><option>Nguyễn Minh (mẫu)</option><option>Trần An (mẫu)</option></select></label>'
            : '<p class="note">Dùng ảnh minh chứng giả lập cho buổi chấm, không chụp người hoặc tài liệu thật.</p>'
              + (o.highValueCheck && step === 'handover' ? '<p class="note">⚠️ Đơn có tài sản giá trị cao: hãy xác nhận đã đối chiếu Thẻ sinh viên.</p>' : '')
              + '<label>OTP mẫu<input id="otp" placeholder="Xem mã trong vai trò sinh viên" value="' + esc(o.otp) + '"></label>'
              + '<label><input id="proof" type="checkbox" class="checkInline" checked> Ghi nhận ảnh minh chứng mẫu</label>'
              + '<label>Ghi chú hiện trạng<input id="proofNote" value="Đủ phụ kiện, tình trạng tốt (mẫu)"></label>')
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
  main.querySelectorAll('[data-rate]').forEach(e => {
    e.onclick = () => {
      const oid = e.dataset.rate;
      open(
        '<h2>Đánh giá giao dịch ' + esc(oid) + '</h2>'
        + '<div class="inputs">'
        + '<label>Mức độ hài lòng<select id="rateStars"><option value="5">★★★★★ (5/5 — Rất hài lòng)</option><option value="4">★★★★☆ (4/5 — Tốt)</option><option value="3">★★★☆☆ (3/5 — Bình thường)</option><option value="2">★★☆☆☆ (2/5 — Cần cải thiện)</option><option value="1">★☆☆☆☆ (1/5 — Không hài lòng)</option></select></label>'
        + '<label>Nhận xét mẫu<textarea id="rateComment" placeholder="VD: Giao nhanh dưới 15 phút, máy tính hoạt động tốt, hoàn cọc rõ ràng."></textarea></label>'
        + '<button type="button" id="rateOk">Gửi đánh giá</button>'
        + '</div>'
      );
      $('#rateOk').onclick = async () => {
        if (await act('rate', { id: oid, stars: Number($('#rateStars').value), comment: $('#rateComment').value })) modal.close();
      };
    };
  });
  main.querySelectorAll('[data-approve]').forEach(e => {
    e.onclick = () => act('approve', { id: e.dataset.approve });
  });
  main.querySelectorAll('[data-resolve-dispute]').forEach(e => {
    e.onclick = () => {
      const did = e.dataset.resolveDispute;
      open('<h2>Xử lý khiếu nại ' + esc(did) + '</h2><div class="inputs"><label>Kết quả xử lý / đối soát<textarea id="resolveNote">Đã đối soát ảnh minh chứng giao–trả và thống nhất phương án với sinh viên.</textarea></label><button type="button" id="resolveOk">Đóng khiếu nại</button></div>');
      $('#resolveOk').onclick = async () => {
        if (await act('resolve_dispute', { id: did, resolution: $('#resolveNote').value })) modal.close();
      };
    };
  });
  if ($('#disputeBtn')) {
    $('#disputeBtn').onclick = () => {
      const orderOpts = '<option value="">Không gắn mã đơn</option>' + s.orders.map(o => '<option value="' + esc(o.id) + '">' + esc(o.id) + ' (' + labels[o.status] + ')</option>').join('');
      open('<h2>Gửi phản ánh / Khiếu nại</h2><div class="inputs"><label>Mã đơn liên quan<select id="disputeOrder">' + orderOpts + '</select></label><label>Nội dung phản ánh<textarea id="disputeReason" placeholder="VD: Cần kiểm tra lại hiện trạng thiết bị hoặc thời gian hoàn cọc..."></textarea></label><button type="button" id="disputeOk">Gửi yêu cầu</button></div>');
      $('#disputeOk').onclick = async () => {
        if (await act('dispute', { orderId: $('#disputeOrder').value, reason: $('#disputeReason').value })) modal.close();
      };
    };
  }
  if ($('#saveSettings')) {
    $('#saveSettings').onclick = () => act('update_settings', {
      hours: $('#cfgHours').value,
      area: $('#cfgArea').value,
      deliveryTarget: Number($('#cfgTarget').value),
      deposit: Number($('#cfgDeposit').value),
      commission: Number($('#cfgCommission').value),
      freeShipping: $('#cfgFreeShip').checked
    });
  }
  if ($('#postBtn')) {
    $('#postBtn').onclick = () => {
      const cfg = getSettings();
      open(
        '<h2>Đăng tin sinh viên (C2C)</h2>'
        + '<div class="inputs">'
        + '<label>Tên sản phẩm<input id="postName" placeholder="VD: Giáo trình Giải tích 1"></label>'
        + '<label>Giá (VNĐ)<input id="postPrice" type="number" min="1" placeholder="35000"></label>'
        + '<label>Hình thức<select id="postKind"><option>Bán</option><option>Cho thuê</option></select></label>'
        + '<label class="termsBox"><input type="checkbox" id="postAgree" class="checkInline" checked> <span>Tôi cam kết thông tin trung thực và đồng ý với <button type="button" class="linkBtn inlineLink" id="postPolicyLink">Quy chế Chợ sinh viên (phí trung gian ' + cfg.commission + '%)</button>.</span></label>'
        + '<button type="button" id="postOK">Gửi duyệt</button>'
        + '</div>'
      );
      $('#postPolicyLink').onclick = () => openPolicyModal('c2c');
      $('#postOK').onclick = async () => {
        if (!$('#postAgree').checked) {
          toast('Vui lòng đồng ý với Quy chế Chợ sinh viên trước khi đăng tin.');
          return;
        }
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
    $('#sendMsg').onclick = async () => {
      const text = $('#msg').value;
      if (await act('chat', { text, role: roles[role] })) {
        chatDraft = '';
      }
    };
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
    promoCode = '';
    attachmentName = '';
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
$('#policyBtn')?.addEventListener('click', () => openPolicyModal('rental'));
$('#profileBtn')?.addEventListener('click', () => openProfileModal());
$('#demoGuideBtn')?.addEventListener('click', () => openDemoGuideModal());
document.querySelectorAll('footer [data-policy]').forEach(btn => {
  btn.addEventListener('click', () => openPolicyModal(btn.dataset.policy));
});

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
