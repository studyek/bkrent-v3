# BKRent V3 — Hướng dẫn Demo 5 Vai trò, 4 Khu vực, Cài App & Mã QR

Tài liệu dành cho **Nhóm 1 (Đại học Bách khoa Hà Nội)** khi trình diễn, bảo vệ đồ án hoặc chạy thử trên điện thoại.

---

## 1. Mở BKRent V3 & Quét mã QR

- **Bản demo công khai (GitHub Pages):** `https://studyek.github.io/bkrent-v3/`
  - Hoạt động trực tiếp trên mọi trình duyệt (điện thoại & máy tính), tự động lưu phiên demo vào `localStorage` và đồng bộ giữa các tab trên cùng trình duyệt.
- **Mã QR trình chiếu:** Mở file `public/qr-bkrent-v3.png` hoặc bấm nút **Mã QR** ngay trên thanh thông báo màu xanh nhạt ở đầu trang web để đưa lên slide/màn hình cho giảng viên và sinh viên quét trực tiếp.
- **Link mở nhanh theo vai trò:**
  - Sinh viên: `https://studyek.github.io/bkrent-v3/?role=student`
  - Quản trị: `https://studyek.github.io/bkrent-v3/?role=admin`
  - Điều phối: `https://studyek.github.io/bkrent-v3/?role=manager`
  - Nhân viên kho: `https://studyek.github.io/bkrent-v3/?role=warehouse`
  - Shipper: `https://studyek.github.io/bkrent-v3/?role=delivery`

---

## 2. Kịch bản Demo 4 Khu vực & 5 Vai trò (Chuẩn V3)

### Bước 1: Trải nghiệm 4 Khu vực ở vai trò **Sinh viên**
1. Trên giao diện **Sinh viên**, duyệt qua các tab:
   - **Cho thuê:** Máy tính Casio FX-580VN X, Bộ dụng cụ vẽ kỹ thuật, Sạc dự phòng 10.000 mAh, Laptop học tập, Đồng phục thể dục Bách Khoa, Đồng hồ vạn năng, Vợt cầu lông, Tripod điện thoại, Ô gấp chống mưa.
   - **Mua sắm:** Giáo trình Cơ học kỹ thuật, Arduino Uno R3.
   - **Dịch vụ sinh viên:** In hộ tài liệu A4, Chuẩn hóa format Word, Scan & đóng quyển.
   - **Chợ sinh viên:** Bấm **Đăng tin** để gửi tin rao bán/cho thuê C2C mới (trạng thái `pending`, chờ Quản trị duyệt).
2. Chọn một món đồ (ví dụ *Máy tính Casio FX-580VN X*) → bấm **Thuê ngay** để vào **Giỏ hàng**.
3. Chỉnh số lượng, thời lượng (Giờ / Ngày / Tuần), thử bấm **Ghim GPS mẫu**, nhập ghi chú rồi bấm **Đặt đơn demo**.
4. Hệ thống tạo đơn mới ở trạng thái **Chờ xác nhận tiền** (`awaiting_payment`) cùng mã `BKxxxxxxx` và mã OTP mẫu 6 chữ số.

### Bước 2: Quy trình 5 Vai trò khép kín một đơn hàng
Dùng hộp chọn vai trò ở góc phải trên cùng (cạnh nút **Chế độ demo**) để chuyển nhanh giữa 5 vai trò:

1. **Quản trị (`admin`):**
   - Trong tab **Đơn hàng**, bấm **Xác nhận chuyển khoản** (`awaiting_payment → paid`).
   - Sang tab **Duyệt tin**, bấm **Duyệt** cho tin sinh viên vừa đăng ở Chợ sinh viên.
2. **Nhân viên kho (`warehouse`):**
   - Kiểm tra tồn kho khả dụng ở tab **Kho hàng**, sau đó tại tab **Đơn hàng**, bấm **Xác nhận soạn hàng** (`paid → ready`).
3. **Điều phối (`manager`):**
   - Bấm **Phân công shipper** (`ready → assigned`), chọn shipper mẫu (ví dụ *Nguyễn Minh (mẫu)*).
4. **Shipper (`delivery`):**
   - Bấm **Bắt đầu giao** (`assigned → delivering`).
   - Chuyển nhanh sang **Sinh viên** → tab **Đơn của tôi** để xem **OTP giao nhận mẫu** (6 chữ số).
   - Quay lại **Shipper**, bấm **Xác nhận bàn giao** (`delivering → out`), nhập OTP (được điền sẵn hỗ trợ demo) và tích chọn **Ghi nhận ảnh minh chứng mẫu**.
   - Bấm **Nhập lịch trả** để hẹn thời gian/địa điểm trả đồ tại Cổng Đại Cồ Việt.
   - Chuyển sang **Sinh viên** bấm **Xác nhận lịch trả**, rồi quay lại **Shipper** bấm **Xác nhận thu hồi** (`out → returned`).
5. **Quản trị (`admin`):**
   - Bấm **Hoàn cọc & kết thúc** (`returned → completed`). Doanh thu mẫu tăng, cọc được hoàn và tồn kho khả dụng được cộng lại đầy đủ.

---

## 3. Cài đặt ứng dụng BKRent V3 lên điện thoại (PWA)

Trang web trên HTTPS (`https://studyek.github.io/bkrent-v3/`) hỗ trợ cài đặt thành ứng dụng độc lập (`display: standalone`):

- **Android (Chrome / Edge):**
  1. Mở URL `https://studyek.github.io/bkrent-v3/` bằng Chrome.
  2. Bấm nút **📲 Cài app** trên thanh công cụ (hoặc nút **Cài đặt ngay** trên banner di động) để xác nhận cài đặt gốc của trình duyệt, hoặc vào menu **⋮ → Cài đặt ứng dụng / Thêm vào màn hình chính**.
- **iPhone / iPad (Safari):**
  1. Mở URL `https://studyek.github.io/bkrent-v3/` bằng trình duyệt **Safari**.
  2. Bấm biểu tượng **Chia sẻ (Share)** → chọn **Thêm vào MH chính (Add to Home Screen)** → bấm **Thêm**.
  3. Có thể bấm **📲 Cài app** trên giao diện web bất kỳ lúc nào để xem lại hướng dẫn trực quan.

---

## 4. Chạy bản Server Node.js + SQLite cục bộ (Multi-device Wi-Fi)

Khi cần trình diễn đồng bộ **thực sự giữa nhiều thiết bị** (máy tính làm Quản trị/Kho, điện thoại làm Sinh viên/Shipper) qua SQLite:

1. Cài **Node.js 24+** (không cần `npm install`).
2. Chạy `npm start` trong thư mục dự án.
3. Mở địa chỉ **Cùng Wi-Fi** in trong terminal (ví dụ `http://192.168.x.x:8787/`) trên máy tính, bấm **Chia sẻ phiên** và gửi link `?demo=...` sang điện thoại cùng mạng Wi-Fi.
4. Bản V1 cũ vẫn truy cập được ở `./v1.html` (`/v1` và `/quay`).
