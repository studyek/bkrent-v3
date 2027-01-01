export const PRODUCT_CATALOG = [
  { id: 'HT01', name: 'Máy tính Casio FX-580VN X', category: 'Học tập', icon: '🧮', value: 700000, price: 25000, stock: 7, type: 'rent' },
  { id: 'HT02', name: 'Bộ dụng cụ vẽ kỹ thuật', category: 'Học tập', icon: '📐', value: 200000, price: 8000, stock: 8, type: 'rent' },
  { id: 'CN01', name: 'Sạc dự phòng 10.000 mAh', category: 'Công nghệ', icon: '🔋', value: 400000, price: 15000, stock: 4, type: 'rent' },
  { id: 'CN02', name: 'Laptop học tập', category: 'Công nghệ', icon: '💻', value: 6500000, price: 180000, stock: 2, type: 'rent' },
  { id: 'TT01', name: 'Đồng phục thể dục Bách Khoa', category: 'Trang phục', icon: '👕', value: 200000, price: 10000, stock: 10, type: 'rent' },
  { id: 'KT01', name: 'Đồng hồ vạn năng', category: 'Kỹ thuật', icon: '🔧', value: 350000, price: 12000, stock: 5, type: 'rent' },
  { id: 'TT02', name: 'Vợt cầu lông', category: 'Thể thao', icon: '🏸', value: 500000, price: 20000, stock: 4, type: 'rent' },
  { id: 'SK01', name: 'Tripod điện thoại', category: 'Sự kiện', icon: '📷', value: 300000, price: 12000, stock: 3, type: 'rent' },
  { id: 'SH01', name: 'Ô gấp chống mưa', category: 'Sinh hoạt', icon: '☂️', value: 150000, price: 6000, stock: 6, type: 'rent' },
  { id: 'DV01', name: 'In hộ tài liệu A4', category: 'Dịch vụ', icon: '🖨️', value: 0, price: 500, stock: 999, type: 'service' },
  { id: 'DV02', name: 'Chuẩn hóa format Word', category: 'Dịch vụ', icon: '📄', value: 0, price: 30000, stock: 999, type: 'service' },
  { id: 'DV03', name: 'Scan & đóng quyển', category: 'Dịch vụ', icon: '📚', value: 0, price: 10000, stock: 999, type: 'service' },
  { id: 'SV01', name: 'Giáo trình Cơ học kỹ thuật', category: 'Chợ sinh viên', icon: '📘', value: 90000, price: 90000, stock: 1, type: 'sale' },
  { id: 'SV02', name: 'Arduino Uno R3', category: 'Chợ sinh viên', icon: '🔌', value: 180000, price: 180000, stock: 1, type: 'sale' }
];

export const PROMO_CODES = {
  BKSINHVIEN: { code: 'BKSINHVIEN', type: 'percent', value: 10, maxDiscount: 20000, label: 'Giảm 10% phí thuê/dịch vụ (tối đa 20.000đ)' },
  CHAOBAN: { code: 'CHAOBAN', type: 'fixed', value: 5000, maxDiscount: 5000, label: 'Giảm trực tiếp 5.000đ đơn đầu tiên' }
};

export const HIGH_VALUE_THRESHOLD = 1000000;

const CLOSED_STATUSES = new Set(['returned', 'completed', 'cancelled']);
const VALID_UNITS = new Set(['hour', 'day', 'week']);
const UNIVERSITY_EMAIL_RE = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)*edu\.vn$/i;

function clean(value, maxLen = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function inferUniversity(email) {
  const lower = String(email || '').toLowerCase();
  if (lower.endsWith('hust.edu.vn')) return 'Đại học Bách khoa Hà Nội';
  if (lower.endsWith('neu.edu.vn')) return 'Đại học Kinh tế Quốc dân';
  if (lower.endsWith('huce.edu.vn')) return 'Đại học Xây dựng Hà Nội';
  return 'Trường đại học được hỗ trợ (.edu.vn)';
}

function randomDigits(length) {
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) {
    if (i === 0) out += String((buf[i] % 9) + 1);
    else out += String(buf[i] % 10);
  }
  return out;
}

export function calculatePromoDiscount(subtotal, rawCode) {
  const code = clean(rawCode, 32).toUpperCase();
  if (!code || !Object.hasOwn(PROMO_CODES, code)) {
    return { code: '', discount: 0, valid: !code };
  }
  const promo = PROMO_CODES[code];
  const raw = promo.type === 'percent'
    ? Math.floor((subtotal * promo.value) / 100 / 100) * 100
    : promo.value;
  const discount = Math.max(0, Math.min(subtotal, promo.maxDiscount, raw));
  return { code: promo.code, discount, valid: true };
}

export function createInitialState() {
  return {
    catalog: PRODUCT_CATALOG.map(p => ({ ...p })),
    orders: [],
    posts: [],
    requests: [],
    messages: [],
    disputes: [],
    profile: {
      email: 'sinhvien.demo@hust.edu.vn',
      university: 'Đại học Bách khoa Hà Nội',
      verified: true,
      points: 120
    },
    settings: {
      hours: '06:45 – 21:00',
      area: 'Quanh Đại học Bách khoa Hà Nội',
      freeShipping: true,
      deliveryTarget: 15,
      deposit: 50,
      commission: 10
    },
    audit: []
  };
}

export function getAvailableStock(state, productId) {
  const product = state.catalog.find(p => p.id === productId);
  if (!product) return 0;
  let reserved = 0;
  for (const o of state.orders) {
    if (CLOSED_STATUSES.has(o.status)) continue;
    for (const line of o.lines) {
      if (line.id === productId) reserved += Number(line.qty) || 0;
    }
  }
  return Math.max(0, product.stock - reserved);
}

export function calculateLineFee(product, qty, duration, unit) {
  if (product.type === 'rent') {
    const dayMult = unit === 'hour' ? duration / 24 : unit === 'week' ? duration * 7 : duration;
    const baseDaily = Math.min(product.price, Math.floor(product.value * 0.05));
    return Math.ceil((baseDaily * dayMult) / 100) * 100 * qty;
  }
  return Math.ceil(product.price / 100) * 100 * qty;
}

export function applyV3Action(state, action, data = {}, now = new Date().toISOString()) {
  if (!state || typeof state !== 'object') {
    return { ok: false, status: 400, error: 'Trạng thái phiên không hợp lệ' };
  }
  const payload = data && typeof data === 'object' ? data : {};
  const next = structuredClone(state);
  if (!Array.isArray(next.disputes)) next.disputes = [];
  if (!next.profile || typeof next.profile !== 'object') {
    next.profile = { email: 'sinhvien.demo@hust.edu.vn', university: 'Đại học Bách khoa Hà Nội', verified: true, points: 120 };
  }
  if (typeof next.profile.points !== 'number') next.profile.points = 120;
  const depositRate = (Number(next.settings?.deposit) > 0 ? Number(next.settings.deposit) : 50) / 100;

  if (action === 'verify_profile') {
    const email = clean(payload.email, 120).toLowerCase();
    if (!email || !UNIVERSITY_EMAIL_RE.test(email)) {
      return { ok: false, status: 400, error: 'Vui lòng dùng email sinh viên có đuôi .edu.vn (VD: ten@sis.hust.edu.vn)' };
    }
    const university = inferUniversity(email);
    next.profile = {
      ...next.profile,
      email,
      university,
      verified: true
    };
    next.audit.unshift({ time: now, msg: `Xác thực email SV ${email} (${university})` });
    return { ok: true, state: next };
  }

  if (action === 'order') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!items.length) {
      return { ok: false, status: 400, error: 'Cần tài khoản mẫu và giỏ hàng' };
    }

    const requestedById = new Map();
    const normalizedLines = [];
    let highValueCheck = false;

    for (const raw of items) {
      if (!raw || typeof raw !== 'object') {
        return { ok: false, status: 400, error: 'Dữ liệu sản phẩm trong giỏ không hợp lệ' };
      }
      const p = next.catalog.find(x => x.id === raw.id);
      if (!p) {
        return { ok: false, status: 400, error: 'Sản phẩm không tồn tại: ' + String(raw.id || '') };
      }
      const qty = Number(raw.qty);
      if (!Number.isInteger(qty) || qty < 1) {
        return { ok: false, status: 400, error: 'Số lượng phải là số nguyên >= 1' };
      }
      const unit = raw.unit === undefined ? 'day' : String(raw.unit);
      if (!VALID_UNITS.has(unit)) {
        return { ok: false, status: 400, error: 'Đơn vị thời gian không hợp lệ' };
      }
      const duration = raw.duration === undefined ? 1 : Number(raw.duration);
      if (!Number.isInteger(duration) || duration < 1 || duration > 720) {
        return { ok: false, status: 400, error: 'Thời lượng phải từ 1 đến 720' };
      }

      if (p.value >= HIGH_VALUE_THRESHOLD) highValueCheck = true;
      requestedById.set(p.id, (requestedById.get(p.id) || 0) + qty);
      const fee = calculateLineFee(p, qty, duration, unit);
      const deposit = p.type === 'rent' ? Math.round(p.value * depositRate) * qty : 0;
      normalizedLines.push({
        id: p.id,
        name: p.name,
        type: p.type,
        qty,
        duration,
        unit,
        fee,
        deposit
      });
    }

    for (const [pid, totalRequested] of requestedById.entries()) {
      const available = getAvailableStock(next, pid);
      if (totalRequested > available) {
        return { ok: false, status: 400, error: `Sản phẩm ${pid} chỉ còn ${available} trong kho` };
      }
    }

    const subtotal = normalizedLines.reduce((sum, l) => sum + l.fee, 0);
    const promo = calculatePromoDiscount(subtotal, payload.promoCode);
    if (!promo.valid) {
      return { ok: false, status: 400, error: 'Mã ưu đãi không hợp lệ (thử BKSINHVIEN hoặc CHAOBAN)' };
    }
    const total = Math.max(0, subtotal - promo.discount);
    const deposit = normalizedLines.reduce((sum, l) => sum + l.deposit, 0);
    let orderId = 'BK' + randomDigits(7);
    const existingIds = new Set(next.orders.map(o => o.id));
    while (existingIds.has(orderId)) {
      orderId = 'BK' + randomDigits(7);
    }

    const attachmentName = clean(payload.attachmentName, 180);
    const order = {
      id: orderId,
      lines: normalizedLines,
      subtotal,
      discount: promo.discount,
      promoCode: promo.code,
      total,
      deposit,
      status: 'awaiting_payment',
      address: clean(payload.address, 200) || 'Cổng Đại Cồ Việt (mẫu)',
      gps: Boolean(payload.gps),
      delivery: payload.delivery === 'pickup' ? 'pickup' : 'ship',
      created: now,
      history: [{
        time: now,
        msg: 'Tạo đơn' + (promo.code ? ` (áp mã ${promo.code})` : '') + (highValueCheck ? ' · Cần đối chiếu thẻ SV' : '')
      }],
      otp: randomDigits(6),
      shipper: '',
      appointment: null,
      proofs: [],
      notes: clean(payload.notes, 500),
      attachmentName,
      highValueCheck,
      termsAcceptedAt: payload.agreedTerms === false ? null : now,
      settlement: null,
      rating: null
    };

    next.orders.unshift(order);
    next.audit.unshift({ time: now, msg: 'Tạo ' + orderId + (promo.code ? ` (mã ${promo.code})` : '') });
    return { ok: true, state: next };
  }

  if (action === 'transition') {
    const order = next.orders.find(o => o.id === payload.id);
    if (!order) {
      return { ok: false, status: 400, error: 'Không tìm thấy đơn hàng' };
    }
    const step = String(payload.step || '');
    const rules = {
      confirm: { from: 'awaiting_payment', to: 'paid', msg: 'Xác nhận tiền mẫu', audit: 'Xác nhận tiền ' + order.id },
      prepare: { from: 'paid', to: 'ready', msg: 'Đã soạn đồ', audit: 'Soạn hàng ' + order.id },
      assign: { from: 'ready', to: 'assigned', msg: 'Đã điều phối', audit: 'Phân công ' + order.id },
      dispatch: { from: 'assigned', to: 'delivering', msg: 'Đang giao', audit: 'Giao đơn ' + order.id },
      handover: { from: 'delivering', to: 'out', msg: 'Đã bàn giao', audit: 'Bàn giao ' + order.id },
      return: { from: 'out', to: 'returned', msg: 'Đã nhận lại', audit: 'Thu hồi ' + order.id },
      refund: { from: 'returned', to: 'completed', msg: 'Đã quyết toán & hoàn cọc mẫu', audit: 'Hoàn tất ' + order.id },
      cancel: { from: 'awaiting_payment', to: 'cancelled', msg: 'Đã hủy', audit: 'Hủy ' + order.id }
    };

    const rule = rules[step];
    if (!rule) {
      return { ok: false, status: 400, error: 'Bước xử lý không hợp lệ' };
    }
    if (order.status !== rule.from) {
      return { ok: false, status: 400, error: 'Trạng thái đơn hiện tại không thể thực hiện bước này' };
    }

    if (step === 'assign') {
      const shipper = clean(payload.shipper, 100);
      if (!shipper) {
        return { ok: false, status: 400, error: 'Cần chọn hoặc nhập tên shipper' };
      }
      order.shipper = shipper;
    }

    if (step === 'handover' || step === 'return') {
      if (String(payload.otp ?? '').trim() !== order.otp) {
        return { ok: false, status: 400, error: 'Mã OTP không đúng' };
      }
      if (payload.proof) {
        order.proofs.push({
          kind: step,
          time: now,
          label: step === 'handover' ? 'Ảnh minh chứng mẫu lúc giao' : 'Ảnh minh chứng mẫu lúc trả',
          note: clean(payload.note, 300)
        });
      }
    }

    let historyMsg = rule.msg;
    let auditMsg = rule.audit;
    if (step === 'refund') {
      const rawDeduction = payload.deduction === undefined || payload.deduction === '' ? 0 : Number(payload.deduction);
      if (!Number.isFinite(rawDeduction) || rawDeduction < 0 || rawDeduction > order.deposit) {
        return { ok: false, status: 400, error: 'Mức khấu trừ phải nằm trong khoảng 0 đến tiền cọc của đơn' };
      }
      const deduction = Math.round(rawDeduction);
      const refunded = order.deposit - deduction;
      const refundNote = clean(payload.refundNote, 300) || (deduction > 0 ? 'Khấu trừ theo đối soát minh chứng hai bên' : 'Đồ nguyên vẹn, hoàn 100% tiền cọc');
      if (deduction > 0 && !clean(payload.refundNote, 300)) {
        return { ok: false, status: 400, error: 'Khi khấu trừ cọc cần ghi rõ căn cứ/lý do đối soát' };
      }
      order.settlement = { refunded, deduction, note: refundNote, time: now };
      next.profile.points = (Number(next.profile.points) || 0) + 10;
      historyMsg = deduction > 0
        ? `Quyết toán: hoàn cọc ${refunded.toLocaleString('vi-VN')}đ, khấu trừ ${deduction.toLocaleString('vi-VN')}đ (${refundNote})`
        : `Đã quyết toán & hoàn 100% cọc (${refunded.toLocaleString('vi-VN')}đ) · +10 điểm BKRent`;
      auditMsg = deduction > 0
        ? `Hoàn tất ${order.id} (khấu trừ ${deduction.toLocaleString('vi-VN')}đ)`
        : `Hoàn tất ${order.id} (hoàn đủ cọc)`;
    }

    order.status = rule.to;
    order.history.push({ time: now, msg: historyMsg });
    next.audit.unshift({ time: now, msg: auditMsg });
    return { ok: true, state: next };
  }

  if (action === 'appointment') {
    const order = next.orders.find(o => o.id === payload.id);
    if (!order || order.status !== 'out') {
      return { ok: false, status: 400, error: 'Chỉ cập nhật lịch trả cho đơn đang bàn giao' };
    }
    const when = clean(payload.when, 100);
    const place = clean(payload.place, 200);
    if (!when || !place) {
      return { ok: false, status: 400, error: 'Cần nhập đầy đủ thời gian và địa điểm trả' };
    }
    order.appointment = { place, when, confirmed: false };
    order.history.push({ time: now, msg: 'Shipper cập nhật lịch trả' });
    next.audit.unshift({ time: now, msg: 'Hẹn trả ' + order.id });
    return { ok: true, state: next };
  }

  if (action === 'appointment_confirm') {
    const order = next.orders.find(o => o.id === payload.id);
    if (!order || !order.appointment) {
      return { ok: false, status: 400, error: 'Đơn chưa có lịch hẹn trả để xác nhận' };
    }
    order.appointment.confirmed = true;
    order.history.push({ time: now, msg: 'Sinh viên xác nhận lịch trả' });
    next.audit.unshift({ time: now, msg: 'Xác nhận hẹn trả ' + order.id });
    return { ok: true, state: next };
  }

  if (action === 'rate') {
    const order = next.orders.find(o => o.id === payload.id);
    if (!order || order.status !== 'completed') {
      return { ok: false, status: 400, error: 'Chỉ đánh giá được đơn hàng đã hoàn tất' };
    }
    const stars = Number(payload.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return { ok: false, status: 400, error: 'Số sao đánh giá phải từ 1 đến 5' };
    }
    const comment = clean(payload.comment, 300);
    order.rating = { stars, comment, time: now };
    order.history.push({ time: now, msg: `Sinh viên đánh giá ${stars}/5 sao` });
    next.audit.unshift({ time: now, msg: `Đánh giá ${order.id}: ${stars}/5⭐` });
    return { ok: true, state: next };
  }

  if (action === 'dispute') {
    const reason = clean(payload.reason, 400);
    const orderId = clean(payload.orderId, 40);
    if (!reason) {
      return { ok: false, status: 400, error: 'Vui lòng nhập nội dung phản ánh / khiếu nại' };
    }
    const dispute = {
      id: 'KN' + randomDigits(5),
      orderId,
      reason,
      status: 'open',
      resolution: '',
      created: now
    };
    next.disputes.unshift(dispute);
    next.audit.unshift({ time: now, msg: `Mở khiếu nại ${dispute.id}` + (orderId ? ` (${orderId})` : '') });
    return { ok: true, state: next };
  }

  if (action === 'resolve_dispute') {
    const dispute = next.disputes.find(d => d.id === payload.id);
    if (!dispute) {
      return { ok: false, status: 400, error: 'Không tìm thấy khiếu nại' };
    }
    if (dispute.status === 'resolved') {
      return { ok: false, status: 400, error: 'Khiếu nại này đã được xử lý' };
    }
    dispute.status = 'resolved';
    dispute.resolution = clean(payload.resolution, 300) || 'Đã đối soát minh chứng và thống nhất xử lý với sinh viên';
    dispute.resolvedAt = now;
    next.audit.unshift({ time: now, msg: `Đóng khiếu nại ${dispute.id}` });
    return { ok: true, state: next };
  }

  if (action === 'update_settings') {
    const hours = clean(payload.hours, 60);
    const area = clean(payload.area, 120);
    const deliveryTarget = Number(payload.deliveryTarget);
    const deposit = Number(payload.deposit);
    const commission = Number(payload.commission);
    const freeShipping = Boolean(payload.freeShipping);
    if (!hours || !area) {
      return { ok: false, status: 400, error: 'Cần nhập giờ hoạt động và khu vực phục vụ' };
    }
    if (!Number.isInteger(deliveryTarget) || deliveryTarget < 5 || deliveryTarget > 60) {
      return { ok: false, status: 400, error: 'Mục tiêu giao hàng phải từ 5 đến 60 phút' };
    }
    if (!Number.isInteger(deposit) || deposit < 10 || deposit > 80) {
      return { ok: false, status: 400, error: 'Tỷ lệ đặt cọc phải từ 10% đến 80%' };
    }
    if (!Number.isInteger(commission) || commission < 0 || commission > 30) {
      return { ok: false, status: 400, error: 'Phí trung gian C2C phải từ 0% đến 30%' };
    }
    next.settings = { hours, area, freeShipping, deliveryTarget, deposit, commission };
    next.audit.unshift({ time: now, msg: `Cập nhật tham số: cọc ${deposit}%, C2C ${commission}%, giao <${deliveryTarget}p` });
    return { ok: true, state: next };
  }

  if (action === 'post') {
    const name = clean(payload.name, 140);
    const price = Number(payload.price);
    const kind = String(payload.kind || '');
    if (!name || !Number.isFinite(price) || price <= 0 || !['Bán', 'Cho thuê'].includes(kind)) {
      return { ok: false, status: 400, error: 'Kiểm tra tên sản phẩm, giá > 0 và hình thức đăng tin' };
    }
    next.posts.unshift({
      id: crypto.randomUUID(),
      name,
      price,
      kind,
      status: 'pending',
      created: now
    });
    next.audit.unshift({ time: now, msg: 'Tin mới cần duyệt' });
    return { ok: true, state: next };
  }

  if (action === 'approve') {
    const post = next.posts.find(p => p.id === payload.id);
    if (!post) {
      return { ok: false, status: 400, error: 'Không tìm thấy tin cần duyệt' };
    }
    if (post.status !== 'pending') {
      return { ok: false, status: 400, error: 'Tin này đã được duyệt hoặc xử lý trước đó' };
    }
    post.status = 'approved';
    next.audit.unshift({ time: now, msg: 'Duyệt tin ' + post.name });
    return { ok: true, state: next };
  }

  if (action === 'request') {
    const text = clean(payload.text, 400);
    if (!text) {
      return { ok: false, status: 400, error: 'Vui lòng nhập nội dung yêu cầu' };
    }
    next.requests.unshift({ text, time: now });
    next.audit.unshift({ time: now, msg: 'Yêu cầu tìm đồ mới' });
    return { ok: true, state: next };
  }

  if (action === 'chat') {
    const text = clean(payload.text, 400);
    const role = clean(payload.role, 60);
    if (!text || !role) {
      return { ok: false, status: 400, error: 'Thiếu nội dung hoặc vai trò chat' };
    }
    next.messages.push({ text, role, time: now });
    return { ok: true, state: next };
  }

  return { ok: false, status: 400, error: 'Thao tác không hợp lệ' };
}
