# Câu hỏi còn chờ

Cập nhật: 13/10/2026 sau Đợt 5. Trả lời xong câu nào thì chuyển sang `DECISIONS.md` và xoá khỏi đây.

## 1. Chuẩn bị máy để chạy local (anh làm)

- **PostgreSQL 16**: máy chưa có. Cần cài để chạy app ở local.
- **Git trên dòng lệnh**: máy có git đi kèm GitHub Desktop nhưng chưa nằm trong PATH. Nên cài Git for Windows để Claude Code dùng được lệnh git (hoặc chỉ dùng GitHub Desktop để đồng bộ).

## 2. Trước khi chạy thật trên Mắt Bão

- Tên miền (anh mua sau) và HTTPS: bắt buộc để có PWA và Web Push trên iPhone.
- Ngày chuyển hẳn từ Apple Calendar sang LINDY OS (nhập tay các lịch sắp tới, B15).
- Khoảng ngày dương lịch của mùa cọc Tết 2027 (19–28 tháng Chạp). Linh nhập trong Cài đặt.
- Tháng mở sổ; số dư mở sổ của Tiền mặt cs HTK và Tài khoản cs HTK.
- Lịch quán đóng cửa Tết 2027 (Linh nhập ở Cài đặt lịch → Ngày quán đóng cửa).
- Ngày vào làm, cách nhận lương (chuyển khoản / tiền mặt) của từng người; tháng bắt đầu tính lương trên app (Linh nhập ở Thêm → Nhân viên). Chạy song song với bảng lương Sheets ít nhất một tháng.
- Hệ số ngày lễ (Q30, hiện như ngày thường): chỉ cần khi anh muốn trả thêm ngày lễ.
- Bật sao lưu tự động trên Vibe Host; mở thử file XLSX xuất từ app trên máy tính và iPhone; in thử báo cáo tháng ra PDF.
- **Nhập dữ liệu cũ (Đợt 5B, đã có màn ghép cột):** khi app đã chạy ổn ở quán (Q42), Linh nhập thử một tab tháng thật; nếu số tiền, ngày có kiểu ghi app chưa đọc được thì gửi em file đó để bổ sung.

## 2b. Sau Đợt 6 (anh làm khi triển khai)

- Thử trên iPhone thật: vuốt trái/phải đổi ngày, chụm hai ngón phóng to lịch, hộp thoại nút X, trang chủ (cả tài khoản thợ), chế độ tối.
- Trên Mắt Bão: Thêm → Dữ liệu dùng thử → "Xoá dữ liệu hiện có rồi nạp gói thử" cho cả quán thử; xong thì "Xoá, bắt đầu dùng thật", nhập hồ sơ nhân viên thật (S17) và mở sổ tiền thật. Bật sao lưu Vibe Host trước khi bấm xoá.

## 2c. Sau Nâng cấp luồng dùng (S67–S74)

- **Bảng giá món làm thêm.** Muốn báo cáo sạch, Linh lập nhóm "Làm thêm" ở Danh mục dịch vụ. Nhập đủ các món một lượt: có món đầu tiên là danh sách nút mặc định biến mất. "Mm" hay gõ tay có phải là Mắt mèo không?
- **Lịch Tuần gần giống tab Danh sách.** Dùng thử hai tuần rồi quyết có gộp không.
- Thử trên iPhone thật: vuốt quay lại khi đơn chưa lưu, thanh nút hai dòng ở màn đơn (cả khi mở bàn phím), QR khi chọn Chuyển khoản, bảng số lượng và giá, ngày âm ở máy nhỏ.
- **Đo lại sau hai tuần dùng thật** (mốc tháng 12/2026): số dòng gõ tay mỗi đơn 0,7; đơn gắn cờ giá 55%; ngày công thiếu giờ ra ca 28%.
- Test `tests/integration/backup.test.ts` có lúc báo lỗi tuỳ thứ tự chạy: bản sao lưu gồm bảng `print_stations` có cột `token_hash`. Có từ trước đợt này; cần quyết bỏ cột đó khỏi bản sao lưu không.

## 2d. Sau Luồng làm việc trên điện thoại (S75–S79)

- Thử trên iPhone thật: màn Hôm nay lúc đông khách, nút Lên đơn, bảng khai bù giờ (bánh xe chọn giờ của Safari).
- **Đo lại sau một tuần:** từ giờ hẹn tới lúc tạo đơn (mốc 139 phút, 20 đơn ngày 26 và 27/12/2026); ngày thiếu giờ ra ca (mốc 25/86 ở tháng 12); tỉ lệ đơn chia thợ.
- Linh khoá bảng lương tháng 11 (hết ngày treo sau migration 0039).

## 3. Sau phản biện Đợt 3 (chờ anh quyết)

- **P62 — trả tip trước khi đối soát sao kê:** hiện Nhung trả tip tiền mặt cho thợ được ngay khi tip vừa ghi (tip ghi vào tài khoản ngân hàng, hiện ở "chuyển khoản chưa đối soát" khi chốt quỹ). Giữ như vậy, hay chỉ cho trả tip đã khớp sao kê (an toàn hơn, cuối ngày chậm hơn)?

## 4. Chưa cần ngay

- Ca nửa ngày (sáng hoặc chiều) tính 0,5 công hay 1 công. Hiện mọi người làm fulltime.
- Thời lượng chuẩn từng dịch vụ. Lịch đặt đã có mặc định 120 phút.
- Thuế, hóa đơn điện tử: chủ hỏi kế toán (ngoài phạm vi app).
- Logo mới (ngoài phạm vi app; đang dùng biểu tượng chữ L).
