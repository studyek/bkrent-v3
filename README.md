# BKRent V3 — Sàn tiện ích sinh viên (Nhóm 1 · ĐHBK Hà Nội)

**BKRent V3** là nền tảng cho thuê đồ học tập, mua sắm, dịch vụ sinh viên và chợ C2C dành cho sinh viên Đại học Bách khoa Hà Nội. Dự án hỗ trợ đồng thời **hai chế độ chạy**:
- **Bản demo công khai trên GitHub Pages** (lưu trạng thái demo ngay trên trình duyệt, không cần cài server).
- **Bản server Node.js + SQLite cục bộ** (đồng bộ dữ liệu giữa nhiều thiết bị trong cùng mạng Wi-Fi).

---

## Đường dẫn truy cập nhanh

| Phiên bản / Tài nguyên | Đường dẫn |
| --- | --- |
| **Web Demo Công khai (GitHub Pages)** | [https://studyek.github.io/bkrent-v3/](https://studyek.github.io/bkrent-v3/) |
| **Mã QR trình chiếu (PNG)** | [`public/qr-bkrent-v3.png`](public/qr-bkrent-v3.png) |
| **Hướng dẫn demo 5 vai trò & 4 khu vực** | [HUONG-DAN.md](HUONG-DAN.md) |
| **Kế hoạch triển khai song song** | [PLAN.md](PLAN.md) |

> **Lưu ý:** Phiên bản V1 cũ vẫn được giữ nguyên tại giao diện [`./v1.html`](public/v1.html) (hoặc route `/v1`, `/quay` khi chạy server cục bộ) và repository `studyek/BKRent` ban đầu không bị thay đổi.

---

## Tính năng nổi bật của BKRent V3

- **4 Khu vực dịch vụ:** Cho thuê (9 món theo giờ/ngày/tuần), Mua sắm (Chợ sinh viên), Dịch vụ sinh viên (in ấn, format Word, scan đóng quyển), Chợ sinh viên C2C (đăng tin & duyệt tin).
- **5 Vai trò vận hành trong chế độ Demo:**
  - `Sinh viên` (`?role=student`)
  - `Quản trị` (`?role=admin`)
  - `Điều phối` (`?role=manager`)
  - `Nhân viên kho` (`?role=warehouse`)
  - `Shipper` (`?role=delivery`)
- **Cài đặt ứng dụng trên điện thoại (PWA):** Đầy đủ `manifest.webmanifest`, icon 192×192 / 512×512, Service Worker `sw.js`, nút **📲 Cài app** (`beforeinstallprompt` cho Android Chrome và hướng dẫn trực quan cho iOS Safari).
- **Mã QR sẵn sàng cho thuyết trình:** Bấm nút **Mã QR** ngay trên thanh công cụ demo để quét hoặc tải ảnh `qr-bkrent-v3.png`.

---

## Chạy cục bộ với Node.js + SQLite

Yêu cầu **Node.js 24 trở lên** (dùng sẵn `node:sqlite`, không cần `npm install` thư viện ngoài):

```bash
npm start
```

Sau khi khởi động, mở trình duyệt tại:
- **BKRent V3:** `http://localhost:8787/` (hoặc `/app`, `/v2`, `/admin`, `/delivery`)
- **BKRent V1 (tương thích ngược):** `http://localhost:8787/v1` và `http://localhost:8787/quay`
- Terminal cũng in ra địa chỉ IP mạng LAN/Wi-Fi để kết nối điện thoại kiểm thử đa thiết bị với SQLite (`.data/bkrent.sqlite`).

---

## Kiểm thử tự động

```bash
node --test tests/v3-api.test.mjs tests/static-pwa.test.mjs
python scripts/qr_tools.py --verify
python tests/verify-all.py
```
