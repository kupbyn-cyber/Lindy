# Kế hoạch: Làm lại giao diện mobile Lindy OS (gói C)

- Trạng thái: Hoàn thành (28/12/2026)
- Brief: ./brief.md
- Dự án: `kupbyn-cyber/lindy`
- Nhánh git: vibe/hom-nay-cua-tho
- Lệnh kiểm tra: build `bun run build` · lint `bun run lint && bun run typecheck` · test `npx vitest run`
- Hiện trạng trước khi làm: build pass · lint pass · typecheck pass · test 556/557, hỏng sẵn 1 (`backup.test.ts`, `token_hash` của `print_stations`, đã ghi ở OPEN_QUESTIONS 2c)

## Cách làm tổng thể
Đợt 1 thêm một migration (giờ ra ca khai bù, cờ không chấm công), sửa điều kiện "quá giờ" ở server, rồi làm màn Hôm nay của thợ, hàng chọn nhiều thợ ở màn lên đơn, phiếu lương gom theo ngày. Đợt 2 đổi thang chữ và kiểu khối ở một chỗ (`tokens.json`, `components.css`, `components/ui`), đổi khung app (bỏ AppBar, chuông vào tiêu đề), rồi rà từng màn. Đẩy `main` hai lần: sau gói 5 và sau gói 9.

## Quyết định kỹ thuật
- Giờ khai bù lưu cột riêng `attendance_days.declared_out_at`, `declared_at`; `check_out_at` (giờ máy chủ) không đụng tới (brief chốt).
- Khai bù: chính người đó, ngày trước hôm nay, đã vào ca, chưa có giờ ra ca, tháng chưa khoá lương; giờ sau giờ vào, cùng ngày; khai lại được khi còn hợp lệ, mỗi lần một dòng `audit_logs`. Không ảnh hưởng công, lương (anh chốt không cần duyệt).
- Không chấm công là cờ `staff_profiles.attendance_exempt` (mặc định false). `app.attendance_grid` trả `worked` thay `pending` cho người có cờ, ngày đã qua hoặc hôm nay, không có nghỉ. Công thức lương chỉ đếm `out/leave/unexcused` là vắng nên số tiền không đổi; chỉ hết `pending_days`. Migration bật cờ cho hồ sơ của tài khoản vai trò Chủ. Không có công tắc trên giao diện (phản biện L8).
- Quá giờ: qua giờ kết thúc hẹn hơn 2 tiếng, hoặc đã qua giờ kết thúc và quán đã đóng cửa. Áp cho Cần xử lý và thông báo `appointment.overdue`. Dòng khách ở Hôm nay vẫn ghi "quá giờ N phút" tính từ giờ kết thúc hẹn như bản vẽ. (Giả định: 2 tiếng tính từ giờ kết thúc, vì đơn thường mở 139 phút sau giờ bắt đầu, tính từ giờ bắt đầu thì hơn nửa số đơn vẫn bị báo nhầm.)
- Nhiều thợ: dòng đơn có cờ `even` chỉ ở máy khách; tiền chia tính lại từ tiền thuần của dòng mỗi lần đổi giá, giảm giá. Sửa tay một ô thì mất cờ. Server không đổi luật (vẫn nhận số tiền từng thợ, tổng phải khớp).
- Hoa hồng theo ngày: server thêm tên khách, tên món, thợ cùng làm vào `payslip.orders`; gom nhóm ở máy khách bằng hàm thuần.
- Không thêm thư viện.

## Danh sách gói
| # | Gói | Phụ thuộc | Dừng hỏi anh |
|---|-----|-----------|--------------|
| 1 | Migration 0039, server công và khai bù | — | Không (anh cho làm liền) |
| 2 | Quá giờ, Khách tới giờ / sắp tới | — | Không |
| 3 | Màn Hôm nay của thợ | 1, 2 | Không |
| 4 | Lên đơn chọn nhiều thợ | — | Không |
| 5 | Lương theo ngày, tài liệu, đẩy lần 1 | 1–4 | Không (anh cho đẩy) |
| 6 | Token, thành phần, khung app | 5 | Không |
| 7 | Của tôi, Hôm nay, Đơn hàng, Lịch, Lương theo bản vẽ | 6 | Không |
| 8 | Rà các màn còn lại, bảng trượt vuốt đóng, giao diện tối | 7 | Không |
| 9 | Chuẩn giao diện, đo lại, đẩy lần 2 | 8 | Không (anh cho đẩy) |

## Chi tiết gói

### ☑ Gói 1 — Migration 0039, server công và khai bù
- Mục tiêu: DB biết giờ khai bù và người không chấm công.
- File: tạo `db/migrations/0039_khai_bu_ra_ca.sql`, `tests/acceptance/khai-bu-ra-ca.test.ts` · sửa `src/server/attendance/{service,schema}.ts`, `src/routes/api/attendance/$action.ts`, `src/server/staff/{service,schema}.ts`, `src/routes/api/people/*`, `src/routes/_app/them/nhan-vien.tsx`, `src/components/cong/{views,AttendanceCard}.tsx`
- Các bước:
  1. Cột `declared_out_at`, `declared_at` + CHECK (phải có `check_in_at`, không có `check_out_at`, sau giờ vào, hai cột cùng có hoặc cùng trống).
  2. `app.attendance_declare_out(p_branch, p_date, p_time)`; `app.attendance_check_out` giữ nguyên.
  3. Cột `attendance_exempt`, viết lại `app.attendance_grid` cùng chữ ký.
  4. `myToday` thêm `exempt`, `missingOut` (7 ngày gần nhất, mới nhất trước, tháng chưa khoá). `dayOf` thêm `declaredOut`, `canDeclareOut`.
  5. POST `/api/attendance/declare-out` `{date, time}`.
  6. Chấm công: ngày thiếu hiện "Thiếu ra ca" và nút Khai bù; ngày đã khai ghi "ra ca 21:05 (khai bù)". Người không chấm công thấy một dòng giải thích, không có thẻ Vào ca.
- Xong khi: lint, typecheck, test mới pass; test gồm: chỉ khai cho mình, không khai hôm nay, không khai trước giờ vào, không khai ngày đã có giờ ra, không khai tháng đã khoá; bật cờ thì `pendingDays` về 0 mà `grossPay` không đổi, khoá lương được.

### ☑ Gói 2 — Quá giờ, khách tới giờ, khách sắp tới
- File: tạo `src/lib/today.ts`, `tests/unit/today.test.ts` · sửa `src/server/appointments/{service,overdue}.ts`, `src/components/lich/TodaySummary.tsx`, `tests/acceptance/*` có liên quan
- Các bước:
  1. SQL quá giờ dùng chung cho `attentionList` và `notifyOverdue` (giờ đóng cửa theo `branch_booking_settings`, múi giờ cơ sở). Lịch có yêu cầu huỷ mà chưa quá giờ vẫn nằm ở `customerCancel`.
  2. `splitToday(items, now)` → `due` (giờ hẹn ≤ bây giờ, chưa có đơn), `next` (giờ hẹn > bây giờ), `done`.
  3. Tổng quan của Linh, Nhung: thêm nhóm "Tới giờ, chưa lên đơn" trên "Khách sắp tới".
- Xong khi: test đơn vị của `splitToday`; test nghiệp vụ: trễ 1 tiếng khi quán mở thì chưa báo, trễ 2 tiếng 1 phút thì báo, quá giờ và quán đóng cửa thì báo.

### ☑ Gói 3 — Màn Hôm nay của thợ
- File: tạo `src/components/home/StaffToday.tsx`, `src/lib/create-order.ts` · sửa `src/routes/_app/index.tsx`, `src/routes/_app/lich/$id.tsx`, `src/routes/_app.tsx`
- Các bước:
  1. Tài khoản không có `revenue.read_branch`: tiêu đề và mục dưới đáy là "Hôm nay". Thứ tự: chưa vào ca → thẻ Vào ca; Tới giờ, chưa lên đơn; Sắp tới + Đã xong; Ra ca, thiếu ra ca; việc cần xử lý; ba số tiền; biểu đồ.
  2. Nút Lên đơn: lịch 1 khách gọi `create-order` rồi mở đơn; lịch nhiều khách mở chi tiết lịch với hộp chọn khách mở sẵn (`?tao=1`). Khách đang có yêu cầu huỷ: chip, chạm vào xem lịch, không có nút.
  3. Người không có quyền tạo đơn không thấy nút.
- Xong khi: 390px lúc 20:40 với khách hẹn 18:00 thì dòng đó nằm nửa trên màn, không cuộn; bấm hai lần không ra hai đơn.

### ☑ Gói 4 — Lên đơn chọn nhiều thợ
- File: sửa `src/lib/line-staff.ts`, `src/lib/order-draft.ts`, `src/components/don-hang/{OrderEditor,ExtraSheet}.tsx`, `tests/unit/{line-staff,order-draft}.test.ts`
- Các bước:
  1. `defaultStaffOf` nhận mảng; hàng "Ai làm?" luôn hiện, chạm bật tắt, luôn còn ít nhất một người. Linh, Nhung: chạm đầu tiên thay người mặc định.
  2. `evenSplit(items, discounts, lookup)` điền tiền các dòng `even`.
  3. Dòng nhiều thợ chia đều hiện một câu "Trang 69.500đ, Chin 69.500đ" và nút Sửa tiền; sửa tay thì mở ô nhập như cũ.
  4. Nút "Áp cho N món" nhận nhiều thợ, không đụng dòng đã chia tay.
  5. Đơn Đang làm mở lại: dòng có tiền chia đúng bằng chia đều thì vẫn `even`.
- Xong khi: 3 món, hai thợ: tối đa 2 chạm chọn thợ; đổi giá hoặc thêm giảm giá thì tiền chia tự khớp, tổng từng dòng luôn bằng tiền thuần.

### ☑ Gói 5 — Lương theo ngày, tài liệu, đẩy lần 1
- File: tạo `src/lib/payslip-days.ts`, `tests/unit/payslip-days.test.ts` · sửa `src/server/payroll/service.ts`, `src/components/luong/Payslip.tsx`, `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`, `CLAUDE.md`
- Các bước: nhóm theo ngày mới nhất trước, tổng ngày; hai ngày gần nhất mở sẵn (3 dòng rồi "N đơn nữa"), ngày cũ thu gọn; dòng dời tháng, hoàn tiền giữ nhãn; bản in bung hết. Ghi S75–S80.
- Xong khi: tổng các ngày = cơ sở hoa hồng; build, lint, test pass; gộp `main`, đẩy, `/api/health` ready.

### ☑ Gói 6 — Token, thành phần, khung app
- File: sửa `design/design-system/tokens.json`, `scripts/gen-tokens.ts` (nếu cần), `src/styles/*`, `src/components/ui/index.tsx`, `src/routes/_app.tsx`
- Các bước: thang chữ 34/28/22/17/15/13; bỏ AppBar, chuông vào `ScreenHeader` của màn chính; tiêu đề màn chính, màn con mỗi loại một vị trí; thẻ không viền bo 18px; nhóm danh sách `lo-group`; nút phụ nền xám; phân đoạn nền xám, mục chọn trắng, vùng chạm 44px; tab đang chọn tô đậm biểu tượng.
- Xong khi: quét 35 loại màn ở 360, 390px không tràn ngang; tương phản ≥ 4.5:1 sáng và tối.

### ☑ Gói 7 — Năm màn theo bản vẽ
- File: sửa `src/routes/_app/{index,them/index,don-hang/index,lich/index,them/luong}.tsx`, `src/components/{home,lich,luong,don-hang}/*`
- Các bước: theo 6 bản vẽ Apple-*. Giữ bộ lọc trạng thái ở Lịch và ở Đơn hàng (Lịch chưa từng có lọc theo người). Thợ: tab Của tôi có số liệu từng mục; Linh, Nhung: tab Thêm có nhóm Của tôi trên cùng.
- Xong khi: đặt cạnh bản vẽ khớp bố cục; mọi lối vào cũ còn đủ.

### ☑ Gói 8 — Rà các màn còn lại
- File: các màn trong `src/routes/_app/**`, `src/components/**`, `src/routes/{dang-nhap,doi-mat-khau}.tsx`
- Các bước: chụp từng màn, sửa chỗ lệch; bảng trượt kéo xuống để đóng (tay nắm và đầu bảng, không cướp cuộn của nội dung).
- Xong khi: 35 loại màn × vai × 360/390 × sáng/tối không tràn, không chữ nội dung dưới 13px.

### ☑ Gói 9 — Chuẩn giao diện, đo lại, đẩy lần 2
- File: sửa `design/design-system/README.md`, tạo `DESIGN.md`, sửa `docs/DECISIONS.md`
- Xong khi: chữ 13px dưới 25% số ký tự; tiêu đề hai mức; lint, typecheck, test, build pass; đẩy `main`, health ready.

## Đối chiếu brief
| Mục trong brief | Gói |
|-----------------|-----|
| Màn Hôm nay của thợ | 3, 7 |
| Khách sắp tới, quá giờ | 2 |
| Chọn nhiều thợ, chia đều | 4 |
| Thiếu ra ca, khai bù | 1, 3 |
| Linh không chấm công | 1 |
| Lương theo ngày | 5, 7 |
| Bỏ thanh LINDY OS, tiêu đề, thang chữ, khối, màu đen, vùng bấm | 6 |
| Của tôi | 7 |
| Vuốt đóng bảng trượt | 8 |
| 35 loại màn, giao diện tối | 8 |

## Rủi ro
- Lương: đổi `attendance_grid` chạm vào công thức. Test so `grossPay` trước và sau khi bật cờ.
- Migration chạy lúc container khởi động; chỉ thêm cột, thay hàm, cập nhật một dòng hồ sơ. Lùi code về bản trước vẫn chạy được với DB mới.
- Tiền chia thợ: luật tổng khớp kiểm ở server và DB như cũ, sai thì chặn lưu chứ không lưu sai.
- Đổi cỡ chữ toàn app dễ tràn ở 360px: quét tự động mọi màn.

## Giả định
- Biểu đồ 30 ngày của thợ giữ ở cuối màn Hôm nay (bản vẽ không có, brief không nói bỏ).
- Nhắc thiếu ra ca chỉ xét 7 ngày gần nhất để không dồn việc cũ.
- Chủ, quản lý vẫn gọi tab đầu là Tổng quan.

## Phản biện
1 vòng, 15 lỗi, sửa cả 15. Đáng kể nhất: nhóm nhiều khách bị mất dấu (L2), chia lẻ ba thợ (L3), bỏ công tắc không chấm công (L8), kiểm bản mới bằng tên file asset (L4). Chi tiết: ./review.md

## Nhật ký triển khai
- 28/12/2026: anh duyệt cả bốn điểm trong chat, yêu cầu làm liên tục tới khi lên web thật rồi thêm "làm luôn cả đi" (gồm đợt 2). Các điểm duyệt giữa chừng coi như đã duyệt.
- 28/12/2026, đợt 1 (gói 1–5) đã lên web: commit a1c1315, migration 0039. Không vào được Vibe Host nên **chưa sao lưu DB trước migration**; migration chỉ thêm cột, hàm, và đã thử nâng cấp từ 0038 đạt.
- 28/12/2026, đợt 2 (gói 6–9): quét 201 lượt màn (35 loại màn, ba vai, 390 và 360px, sáng và tối) không tràn ngang, không chữ dưới 4.5:1, không ô nhập dưới 16px. Chữ 13px trở xuống còn 3% số ký tự (không kể thanh dưới). Tiêu đề chỉ còn hai kiểu vị trí. Lên một đơn có thu tiền vẫn 5 chạm.
- Lệch bản vẽ: giữ biểu đồ 30 ngày; Làm thêm hiện sẵn; Hay dùng 8 món; thanh lên đơn có cả nút Lưu.
- Chưa thử trên iPhone thật (Safari, chế độ ghim màn hình chính).
