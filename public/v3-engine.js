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

const CLOSED_STATUSES = new Set(['returned', 'completed', 'cancelled']);
const VALID_UNITS = new Set(['hour', 'day', 'week']);

function clean(value, maxLen = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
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

export function createInitialState() {
  return {
    catalog: PRODUCT_CATALOG.map(p => ({ ...p })),
    orders: [],
    posts: [],
    requests: [],
    messages: [],
    profile: { email: 'sinhvien.demo@hust.edu.vn', verified: true },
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

  if (action === 'order') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!items.length) {
      return { ok: false, status: 400, error: 'Cần tài khoản mẫu và giỏ hàng' };
    }

    const requestedById = new Map();
    const normalizedLines = [];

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

      requestedById.set(p.id, (requestedById.get(p.id) || 0) + qty);
      const fee = calculateLineFee(p, qty, duration, unit);
      const deposit = p.type === 'rent' ? Math.round(p.value * 0.5) * qty : 0;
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

    const total = normalizedLines.reduce((sum, l) => sum + l.fee, 0);
    const deposit = normalizedLines.reduce((sum, l) => sum + l.deposit, 0);
    let orderId = 'BK' + randomDigits(7);
    const existingIds = new Set(next.orders.map(o => o.id));
    while (existingIds.has(orderId)) {
      orderId = 'BK' + randomDigits(7);
    }

    const order = {
      id: orderId,
      lines: normalizedLines,
      total,
      deposit,
      status: 'awaiting_payment',
      address: clean(payload.address, 200) || 'Cổng Đại Cồ Việt (mẫu)',
      gps: Boolean(payload.gps),
      delivery: payload.delivery === 'pickup' ? 'pickup' : 'ship',
      created: now,
      history: [{ time: now, msg: 'Tạo đơn' }],
      otp: randomDigits(6),
      shipper: '',
      appointment: null,
      proofs: [],
      notes: clean(payload.notes, 500)
    };

    next.orders.unshift(order);
    next.audit.unshift({ time: now, msg: 'Tạo ' + orderId });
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

    order.status = rule.to;
    order.history.push({ time: now, msg: rule.msg });
    next.audit.unshift({ time: now, msg: rule.audit });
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
