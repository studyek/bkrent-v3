# BKRent — Hướng dẫn demo và vận hành

BKRent có ba lối vào dùng chung cơ sở dữ liệu. Trang `/` là chợ đồ thuê trên web. Trang `/app` là giao diện sinh viên có thể thêm vào màn hình chính. Trang `/quay` dành cho người trực, quản lý bàn giao trên máy tính hoặc điện thoại.

## Demo trên hai thiết bị

1. Mở **Quầy** ở `/quay`. Điền tên phiên và điểm nhận trả. Bấm **Tạo phiên thuê**.
2. Trong **Mời sinh viên và lưu khóa quầy**, sao chép link mời và gửi sang điện thoại sinh viên. Lưu riêng **mã phiên** và **khóa quầy** để mở lại trên thiết bị khác. Khi giao ca, chuyển riêng hai thông tin này cho thành viên phụ trách.
3. Trên điện thoại sinh viên, mở link. Tìm máy tính khoa học, sạc dự phòng hoặc bộ dụng cụ vẽ. Chọn **Đặt thuê**, nhập tên hiển thị và chọn 1 hoặc 2 giờ.
4. Trên web của quầy, mở đơn **Chờ xác nhận**, bấm **Xác nhận**. Trên điện thoại, mở **Đơn của tôi** để xem mã phiếu và trạng thái **Sẵn sàng nhận**.
5. Khi khách đến quầy, đối chiếu mã phiếu và tình trạng đồ rồi bấm **Đã giao đồ**. Đồng hồ hạn trả bắt đầu từ bước này.
6. Khi khách mang đồ lại, kiểm tra và bấm **Đã nhận lại đồ**. App hiển thị **Đã trả** và món được cộng lại vào tồn kho.
7. Để thử lại từ đầu, có thể tạo phiên mới. Để quay lại dữ liệu cũ, mở quầy bằng mã phiên và khóa đã lưu.

Trang tự lấy trạng thái mới khoảng mỗi 4 giây khi đang hiển thị. Nút **Cập nhật** cho phép kiểm tra ngay. Đơn chờ xác nhận và đơn sẵn sàng đều giữ tồn kho. Hủy đơn trước khi giao sẽ nhả món đồ.

### Đưa app lên màn hình chính

- **iPhone:** mở bản HTTPS trong Safari, chọn **Chia sẻ → Thêm vào MH chính**.
- **Android:** mở bản HTTPS trong Chrome, chọn **Cài app** nếu trình duyệt hiện lời mời hoặc dùng menu ⋮ để cài/thêm vào màn hình chính.
- Nếu app mở màn hình nhập mã phiên lần đầu, dán mã 10 ký tự lấy từ link hoặc từ quầy. Dùng cùng một trình duyệt hoặc app đã tạo đơn để xem lịch sử, vì phiếu sinh viên được nhận diện bằng mã theo dõi lưu trong trình duyệt.

## Chạy nội bộ bằng Wi-Fi để demo khi bảo vệ

Dùng cách này khi muốn người chấm xem trên hai thiết bị mà bản trực tuyến đang ở chế độ riêng tư.

1. Cài Node.js 24 trở lên và giải nén bộ mã nguồn.
2. Mở Terminal hoặc PowerShell trong thư mục có `package.json`, chạy `npm start`. Dự án không cần tải thư viện npm.
3. Trên máy tính, mở `http://localhost:8787/quay`. Để link mời dùng được trên điện thoại, **mở lại quầy bằng địa chỉ “Cùng Wi-Fi” mà terminal in ra trước khi tạo phiên**. Có thể bỏ qua địa chỉ mạng ảo và chọn IP Wi-Fi của máy.
4. Kết nối hai thiết bị vào cùng Wi-Fi. Nếu Windows hỏi cho phép Node.js nhận kết nối, chọn mạng riêng đang dùng. Nếu mạng trường chặn liên lạc giữa hai thiết bị, thử dùng mạng riêng/hotspot đã kiểm tra trước buổi bảo vệ.
5. Giữ cửa sổ terminal mở khi demo. Đơn trên bản nội bộ được giữ trong `.data/bkrent.sqlite`; bản trực tuyến dùng cơ sở dữ liệu riêng. Khi chạy HTTP nội bộ, mở trực tiếp bằng trình duyệt. Cài PWA theo hướng dẫn HTTPS ở trên.

Nếu gửi link mà điện thoại không mở được, kiểm tra link có chứa địa chỉ IP Wi-Fi của máy chủ thay cho `localhost`, hai thiết bị cùng mạng và terminal vẫn đang chạy.

## Phạm vi đưa vào báo cáo

| Ý tưởng trong bài | Nội dung thể hiện trong MVP |
|---|---|
| Trạm SOS mini | Một điểm nhận trả được cấu hình theo phiên, danh mục, giữ tồn kho và web quản lý bàn giao |
| Trạm online | Sinh viên tìm món, gửi yêu cầu, nhận phiếu và theo dõi trạng thái trên web/app |
| Giao gấp và Chợ mượn gấp C2C | Hạng mục phát triển tiếp theo. Có thể mô tả giả thuyết về thời gian giao và nguồn đồ từ sinh viên |
| Xác thực và cọc | Giao diện hiển thị phí/cọc minh họa. MVP dùng tên hiển thị và mã phiếu, chưa tích hợp thanh toán, định danh hay mở tủ |

Giá, cọc và tồn kho ban đầu là bộ dữ liệu minh họa. Trình bày lần chạy thử như **kiểm thử chức năng**. Nếu nhóm thử với người dùng, ghi thời điểm, tác vụ, thời gian hoàn thành, lỗi và phản hồi thật trước khi viết mục kết quả MVP.

Với một ngày còn lại, phân công 5 người phỏng vấn 4 sinh viên/người. Mỗi người ghi đủ câu hỏi và câu trả lời. Dùng Google Form hiện có để bổ sung dữ liệu định lượng, rồi đưa bản phỏng vấn ẩn danh vào phụ lục. Khi quay hoặc chụp demo, dùng một tên giả và kiểm tra cả hai màn hình.

## Tham chiếu thiết kế

Tham khảo trải nghiệm duyệt danh mục của [Chợ Tốt](https://www.chotot.com/) và áp dụng [Unslop của Damir Sokolovsky](https://github.com/heydamir/unslop) vào bố cục, chữ và màu của BKRent.
