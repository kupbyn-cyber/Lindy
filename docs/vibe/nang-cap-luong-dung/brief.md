# Brief: Nâng cấp luồng dùng Lindy OS

- Trạng thái: Đã duyệt (26/12/2026, vợ anh Đức chọn từng mục; anh Đức: "làm liên tục đến khi xong")
- Chế độ: Đầy đủ
- Dự án: LINDY OS (`kupbyn-cyber/lindy`), gốc `main` 67eaa9e (đã có S66)
- Bản vẽ: https://21st.dev/a/04b2112d-17aa-4fe3-bd05-3f8210bd4691 (màn lên đơn 1A, Làm thêm, Tổng quan của Linh)

## Vấn đề
Giao diện ổn nhưng thứ tự và số chạm chưa khớp cách quán làm: combo chiếm 54% doanh thu mà nằm cuối màn lên đơn; ít nhất 214 dòng gõ tay trong 299 đơn tháng 12; Chốt quỹ là màn cụt; lịch chưa có ngày âm.

## Đổi
- [x] **Lên đơn (mẫu 1A).** Nhóm Hay dùng 8 món trên cùng, tự xếp theo 30 ngày gần nhất; tổng tiền trên nút Làm xong; khách, ngày, thợ gộp một dòng, chạm Đổi mới mở; bỏ nút Không lưu khỏi hàng nút chính, thoát khi chưa lưu thì hỏi lại. Vẫn tìm và mở được mọi nhóm dịch vụ.
- [x] **Món làm thêm.** Chạm chọn món, chạm chọn mức tiền, tính theo cả bộ hoặc từng ngón; có Số khác và Khác để nhập món lạ.
- [x] **Lịch âm ở màn Ngày.** Ngày âm chữ nhỏ dưới từng ngày; mùng 1 ghi kèm tháng ("1/12"); mùng 1 và rằm tô đỏ; dòng ngày đang chọn ghi thêm ngày âm.
- [x] **Lịch Tuần (mẫu A).** Danh sách theo ngày, đọc đủ tên, giờ, dịch vụ; ngày đông hiện 5 lịch rồi Xem thêm; tiêu đề ngày có ngày âm.
- [x] **Tổng quan của chủ.** Doanh thu, Cần xử lý (hiện sẵn từng việc, có nút), khách sắp tới, biểu đồ.
- [x] **Tổng quan của thợ.** Giữ bố cục cũ, thêm nhắc Ra ca.
- [x] **Thu tiền.** Bỏ chọn sẵn Chuyển khoản, buộc chạm Chuyển khoản hoặc Tiền mặt. Quán có thu tiền mặt.
- [x] **Ẩn Chốt quỹ** cùng ô Tiền trong quỹ và lời nhắc chốt quỹ ở Tổng quan.
- [x] **Danh sách đơn.** Lọc trạng thái thành nút có số đếm.
- [x] **Lỗi nhỏ từ đợt 4/12.** Vùng bấm link Chấm công và Mở lịch; nút chọn file ở Nhập dữ liệu cũ; giờ bị ngắt dòng ở chi tiết lịch; màn rộng giới hạn cột 640px.

## Giữ nguyên
- Lịch Ngày: mở từ 8:00, ô lịch ghi đủ giờ, phần đầu trang như cũ. Vì vậy bỏ 2 mục của đợt 4/12: ô hẹp chỉ ghi giờ bắt đầu, và mờ hai mép hàng ngày.
- Tab Danh sách của Lịch.
- Bộ màu, quy tắc mỗi màu một nghĩa.

## Ràng buộc
- Màn Sổ tiền **không được ẩn theo Chốt quỹ**: đó là nơi nhập tài khoản ngân hàng để hiện mã QR.
- Thay một phần S14 (Tổng quan), S29 (chọn sẵn Chuyển khoản), S52 (danh sách dịch vụ trong đơn): ghi quyết định mới vào `docs/DECISIONS.md`.
- Giữ quyền xem của thợ (K09), hỏi lại khi Ra ca, bậc duyệt giảm giá.
- Ngày âm tính theo múi giờ Việt Nam, có test ngày Tết 06/02/2027 và mùng 1 tháng Chạp 08/01/2027.

## Tiêu chí xong
- Từ màn đơn trống, thêm Combo móng thật 139k chỉ cần một chạm, không cuộn, ở khổ 390px.
- Thêm món Đá không phải gõ chữ nào.
- Chưa chạm cách thu thì không lưu được khoản thu.
- Không còn lối vào hay lời nhắc Chốt quỹ; QR vẫn hiện khi chọn Chuyển khoản.
- Lint, typecheck, test, build đều đạt (đã đạt 26/12/2026); thử trên iPhone thật (chưa làm).
- Sau 2 tuần, so lại: dòng gõ tay mỗi đơn (0,7), đơn gắn cờ giá (55%), ngày công thiếu giờ ra ca (28%).

## Giả định
- Nhắc Ra ca hiện trong app từ 30 phút trước giờ đóng cửa, không gửi thông báo đẩy.
- Ẩn Chốt quỹ chỉ ẩn trên giao diện, không xoá dữ liệu hay tính năng.

## Còn mở
1. Tên và khoảng giá các món làm thêm. Gợi ý từ món hay gõ tay tháng 12: Đá, Sao, Sticker, Nhũ, Fen nhũ, Úp, Phá móng, Chấm bi, Vẽ, Charm, Xà cừ. "Mm" có phải là Mắt mèo không?
2. Lịch Tuần mới gần giống tab Danh sách (14 ngày). Tạm giữ cả hai, dùng thử rồi quyết có gộp không.
