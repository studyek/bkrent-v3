# BKRent V3 — Kế hoạch Triển khai & Đồng bộ Song song (Implementation & Parallel Execution Plan)

**Nhóm thực hiện / Team:** Nhóm 1 — Đại học Bách khoa Hà Nội (HUST)  
**Mục tiêu / Objective:** Đồng bộ trọn vẹn phiên bản **BKRent V3** từ bản live tham chiếu (`https://bkrent-campus-mvp.phungphong341.chatgpt.site/`) về hệ thống Node.js + SQLite cục bộ (giữ nguyên repo V1 `studyek/BKRent`), xuất bản bản web demo công khai lên repo mới `studyek/bkrent-v3` qua GitHub Pages (`https://studyek.github.io/bkrent-v3/`), hỗ trợ cài đặt ứng dụng di động (PWA) và tạo mã QR mới phục vụ thuyết trình.

---

## 1. Kiến trúc Dual-Runtime & Đường dẫn Tương đối (Dual-Runtime Architecture)

Để cùng một bộ mã nguồn `public/` chạy mượt mà trên cả **hai môi trường**:
1. **Local Node.js >=24 + SQLite (`node:sqlite`)**: `http://localhost:8787/` — đồng bộ đa thiết bị cùng mạng Wi-Fi qua REST API `/api/v2/session` và `/api/v2/session/:id` với optimistic concurrency (`version`).
2. **GitHub Pages (Static HTTPS)**: `https://studyek.github.io/bkrent-v3/` — tự động phát hiện static host (`.github.io`, `file:`, `?mode=demo-local`, hoặc fallback khi không có backend JSON) và dùng chung engine nghiệp vụ `public/v3-engine.js` trực tiếp với `localStorage` + `BroadcastChannel` + `storage` events (0 lỗi 404, 0 request `/api/` thừa).

### Quy ước tài nguyên & Bảo vệ V1
- Toàn bộ asset trong `public/` dùng **đường dẫn tương đối** (`./v2.css?v=3`, `./v2.js?v=3`, `./bkrent-symbol.png`, `./product-*.webp`, `./manifest.webmanifest`, `./sw.js`, `./qr-bkrent-v3.png`) để hoạt động đồng nhất ở cả `/` và `/bkrent-v3/`.
- Giao diện V1 được bảo tồn tại `public/v1.html` + `public/ui.js` + `public/style.css` cùng các route `/v1`, `/quay`, `/app-v1`.
- Repo gốc `studyek/BKRent` (V1) được bảo vệ tuyệt đối, chỉ đẩy code V3 lên repo public mới `studyek/bkrent-v3`.

---

## 2. Phân rã Công việc Song song (Parallel Execution Workstreams)

### Milestone 1 — Triển khai song song 3 luồng (3 Concurrent Workers)

| Luồng | Phạm vi & Tệp sở hữu | Nhiệm vụ chính |
| --- | --- | --- |
| **Worker 1A**<br>*(Frontend V3, Dual-Runtime Engine, PWA & Docs)* | `PLAN.md`, `README.md`, `HUONG-DAN.md`, `public/index.html`, `public/v1.html`, `public/app/index.html`, `public/v2.js`, `public/v2.css`, `public/v3-engine.js`, `public/ui.js`, `public/manifest.webmanifest`, `public/sw.js`, 18 ảnh `public/*.webp`/`*.png` | - Lưu trữ V1 sang `public/v1.html` & cập nhật `public/ui.js`<br>- Tải đầy đủ 18 ảnh sản phẩm/logo/icon từ bản live V3<br>- Xây dựng engine dùng chung `public/v3-engine.js` (14 sản phẩm, 5 vai trò, 4 khu vực, kiểm tra tồn kho cộng dồn, state machine đơn hàng, duyệt tin C2C, lịch hẹn trả, chat, yêu cầu tìm đồ)<br>- Đồng bộ `index.html`, `v2.css`, `v2.js` (gỡ bỏ Cloudflare `/cdn-cgi/`, chuyển đường dẫn `./`, hỗ trợ dual-runtime, luồng cài PWA & modal QR) |
| **Worker 1B**<br>*(Backend Node.js + SQLite & GitHub Pages Workflow)* | `package.json`, `drizzle/0000_bkrent.sql`, `src/api.mjs`, `src/server.mjs`, `scripts/local.mjs`, `.github/workflows/pages.yml` | - Thêm bảng `v2_sessions` vào SQLite schema & khởi tạo tự động trong `scripts/local.mjs`<br>- Dựng các endpoint `/api/v2/session` và `/api/v2/session/:id` dùng `applyV3Action` với kiểm soát `version` (HTTP 409) & giới hạn payload 64 KB<br>- Bổ sung MIME `.webp`, CSP sạch, route `/`, `/app`, `/v2`, `/admin`, `/delivery` & redirect dấu `/` cuối<br>- Tạo workflow `.github/workflows/pages.yml` triển khai thư mục `public/` lên GitHub Pages |
| **Worker 1C**<br>*(QR Code Generator & Verifier)* | `public/qr-bkrent-v3.png`, `scripts/qr_tools.py` | - Sinh mã QR độ phân giải cao (>= 600x600 px, quiet zone 4 module) trỏ tới `https://studyek.github.io/bkrent-v3/`<br>- Viết script tự động kiểm chứng giải mã bằng `cv2.QRCodeDetector()` |

### Milestone 2 — Kiểm thử Tự động & Đối chiếu Hành vi (Automated Verification & Parity)
- `node --test tests/v3-api.test.mjs tests/static-pwa.test.mjs`: kiểm tra unit/integration cho `v3-engine.js`, API SQLite V3, V1 compatibility, và hợp đồng PWA/đường dẫn tương đối.
- `python scripts/qr_tools.py --verify`: kiểm chứng file `public/qr-bkrent-v3.png` giải mã chính xác URL `https://studyek.github.io/bkrent-v3/`.
- `python tests/verify-all.py`: khởi chạy server cục bộ, kiểm tra HTTP 200 trên toàn bộ route + 18 ảnh + QR, chạy full luồng 5 vai trò & 4 khu vực, và kiểm tra headless browser (0 lỗi console, 0 lỗi 404).

### Milestone 3 — Xuất bản GitHub Public Repo & Kiểm chứng Live
1. Tạo repository public mới `studyek/bkrent-v3` (giữ nguyên repo V1 `studyek/BKRent`).
2. Chuyển remote `origin` sang `https://github.com/studyek/bkrent-v3.git` và đẩy nhánh `main`.
3. Kích hoạt GitHub Pages (`build_type=workflow`) và theo dõi deploy hoàn tất.
4. Kiểm chứng HTTP 200 trên `https://studyek.github.io/bkrent-v3/`, kiểm tra toàn bộ ảnh, `manifest.webmanifest`, `sw.js`, `qr-bkrent-v3.png` và luồng demo trực tiếp trên trình duyệt.

---

## 3. Nghiệp vụ BKRent V3 (5 Vai trò & 4 Khu vực)

- **4 Khu vực dịch vụ:**
  1. **Cho thuê** (`rent`): 9 món học tập, công nghệ, trang phục, kỹ thuật, thể thao, sự kiện, sinh hoạt (tính cọc 50% và trừ/hoàn tồn kho theo trạng thái).
  2. **Mua sắm** (`sale`): Giáo trình Cơ học kỹ thuật, Arduino Uno R3.
  3. **Dịch vụ sinh viên** (`service`): In hộ tài liệu A4, Chuẩn hóa format Word, Scan & đóng quyển.
  4. **Chợ sinh viên** (`market`): Đăng tin bán/cho thuê C2C và duyệt tin qua Quản trị.
- **5 Vai trò demo:**
  1. **Sinh viên (`student`)**: Tìm kiếm, lọc danh mục, thêm giỏ hàng, đặt đơn demo, hủy đơn chờ thanh toán, xem OTP nhận/trả, xác nhận lịch trả, đăng tin C2C, gửi yêu cầu & chat.
  2. **Quản trị (`admin`)**: Xác nhận chuyển khoản (`confirm`), duyệt tin C2C (`approve`), hoàn cọc & kết thúc đơn (`refund`).
  3. **Điều phối (`manager`)**: Phân công shipper (`assign`).
  4. **Nhân viên kho (`warehouse`)**: Xác nhận soạn hàng (`prepare`) và kiểm tra tồn kho.
  5. **Shipper (`delivery`)**: Bắt đầu giao (`dispatch`), bàn giao kèm OTP & ảnh minh chứng (`handover`), hẹn lịch trả (`appointment`), thu hồi đồ (`return`).
