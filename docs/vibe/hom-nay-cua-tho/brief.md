# Brief: Làm lại giao diện mobile Lindy OS (gói C)

- Trạng thái: Đã duyệt (28/12/2026)
- Chế độ: Đầy đủ
- Dự án: LINDY OS (`kupbyn-cyber/lindy`), gốc `main` f053017
- Căn cứ: `claude/audit-mobile-nhan-su-2026-12-28.md`
- Bản vẽ: https://claude.ai/artifact/UF9zSNmCtThVjCManmuZNA, hàng cuối "Bản làm lại theo chuẩn Apple"

## Vấn đề
Quán mở đơn lúc tính tiền, app lại nghĩ mở đơn lúc khách ngồi xuống, nên thợ phải đi tìm khách sắp trả tiền và app báo nhầm "quá giờ". Giao diện dày, chữ nhỏ, tiêu đề nhảy vị trí giữa các màn.

## Người dùng
Thợ, quản lý, chủ quán. iPhone, cầm một tay, giữa lúc làm khách. Khoảng 11 lịch, 12 đơn một ngày.

## Hướng đã chọn
Gói C, bố cục mẫu A, **giữ đen trắng** (anh bỏ 3 bộ màu mận, ngọc bích, sơn đỏ vì không sang bằng màu cũ). Cái mới nằm ở bố cục, thang chữ và cách gom nhóm theo chuẩn Apple.

## Phạm vi
**Đợt 1: luồng làm việc**
- [ ] Màn Hôm nay của thợ: "Tới giờ, chưa lên đơn" ở đầu, mỗi khách một nút Lên đơn; Sắp tới; số khách đã xong thu gọn; ra ca; ba số tiền.
- [ ] Khách sắp tới chỉ gồm khách chưa tới giờ. Báo quá giờ khi trễ hơn 2 tiếng hoặc quán đã đóng cửa.
- [ ] Lên đơn: chọn nhiều thợ một lần, món thêm sau tự chia đều, sửa tay từng dòng khi cần.
- [ ] Ra ca: hiện "Thiếu ra ca" ở Chấm công và nhắc hôm sau; người đó tự khai giờ, ghi là giờ khai bù.
- [ ] Linh không cần chấm công: ngày Linh không vào ca không tính là ngày treo, không chặn khoá lương.
- [ ] Lương: gom theo ngày, mới nhất trước, có tên khách và tổng ngày.

**Đợt 2: giao diện**
- [ ] Bỏ thanh LINDY OS và nhãn cơ sở ở mọi màn; chữ LINDY OS chỉ còn ở màn đăng nhập. Chuông vào hàng tiêu đề.
- [ ] Tiêu đề một vị trí ở mọi màn: màn chính 34px, màn con 17px.
- [ ] Thang chữ còn 6 cỡ: 34, 28, 22, 17, 15, 13. Tên và số tiền 17px, dòng phụ 15px. Thanh dưới giữ 11px.
- [ ] Gom nhóm bằng khối trắng bo 18px trên nền xám, bỏ viền thẻ; nút phụ nền xám, không viền.
- [ ] Màu đen chỉ cho nút chính, lựa chọn trong form và ngày đang chọn trên lịch. Phân đoạn dùng nền xám, mục chọn nền trắng.
- [ ] Vùng bấm từ 44px, kể cả link SĐT và phân đoạn cao 40px có vùng chạm mở rộng.
- [ ] Tab Thêm của thợ thành **Của tôi**, hiện sẵn số liệu từng mục. Linh, Nhung giữ thêm nhóm quản lý ở dưới.
- [ ] Bảng trượt vuốt xuống để đóng.
- [ ] Áp cho cả 35 loại màn, cả giao diện tối.

## Để sau
- Chữ to theo cài đặt cỡ chữ của iPhone.
- Gom Sổ tiền theo ngày.

## Giữ nguyên
- Bộ màu và nghĩa của từng màu trạng thái. Be Vietnam Pro. Lịch Ngày mở từ 8:00, ô lịch ghi đủ giờ. Ngày âm.
- Quyền xem K09, bậc duyệt giảm giá, buộc chọn cách thu, hỏi lại khi rời đơn chưa lưu.

## Tiêu chí xong
- 20:40, khách hẹn 18:00 chưa có đơn hiện ở nửa trên màn Hôm nay, không cuộn, khổ 390px.
- Đơn một combo, một thợ: tối đa 5 lần chạm từ Hôm nay tới khi lưu tiền.
- Đơn 3 món, hai thợ chia đều: chọn thợ tối đa 2 lần chạm (nay 9).
- Khoá được lương tháng 11.
- Vị trí tiêu đề: màn chính một mức, màn con một mức (nay tổng cộng 6 mức).
- Không chữ nội dung nào dưới 13px; chữ 13px dưới 25% số ký tự (nay 60%).
- Lint, typecheck, test, build đạt; quét 360, 390px, sáng và tối; thử iPhone thật.

## Ràng buộc
- Khai bù giờ ra ca cần migration và quyền mới ở DB; lưu riêng giờ khai và người khai, không sửa giờ máy chủ đã ghi.
- Ghi quyết định mới thay một phần S14, S51, S73 và quy tắc bố cục trong `design/design-system/README.md`.
- Code không có màu viết cứng ở các màn, nên đợt 2 chủ yếu sửa `tokens.json`, `components.css`, `components/ui`.

## Anh chốt ngày 28/12/2026
- Thanh điều hướng ở đáy màn.
- Khai bù giờ ra ca không cần Nhung duyệt, app ghi rõ là giờ khai bù.
- Linh không chấm công, số tiền lương tính như hiện nay.
- Lúc đầu đợt 2 để sau Tết; vài phút sau anh đổi ý: **làm luôn cả hai đợt, đẩy lên web thật, làm liên tục không dừng hỏi**. Vẫn đẩy hai lần, luồng trước rồi giao diện, để lùi được từng phần.
- Bản vẽ thiếu bộ lọc trạng thái ở Lịch và ở Đơn hàng: phải giữ lại cả hai. (Lúc chốt ghi nhầm là lọc theo người; Lịch không có lọc này.)
