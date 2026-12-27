# Phản biện: Làm lại giao diện mobile Lindy OS (gói C)

- Ngày: 28/12/2026
- Số vòng: 1 (vòng 2 thay bằng soát lại trên code đã viết, vì anh cho làm liên tục)
- Kết quả: 15 lỗi, sửa 15, bác bỏ 0
- Kết luận của agent: plan dùng được sau khi sửa

## Vòng 1
| # | Mức | Loại | Gói | Vấn đề | Xử lý |
|---|------|------|-----|--------|-------|
| L1 | Nghiêm trọng | Thiếu điểm dừng | 5 | Đẩy migration mà không sao lưu, không thử nâng cấp | Chạy `check-upgrade.ts --from=0038` trước khi đẩy; sao lưu xem Nhật ký triển khai |
| L2 | Nghiêm trọng | Thiếu bước | 2, 3 | Nhóm 3 khách có 1 đơn thì 2 khách còn lại biến mất | Thêm `guestsLeft`, đếm qua `app.appointment_orders`; có test |
| L3 | Vừa | Rủi ro | 4 | Chia lẻ 3 thợ mở lại bị mất chia đều hoặc thành chưa lưu | So không kể thứ tự, khớp rồi thì giữ số đã lưu; có test |
| L4 | Vừa | Tiêu chí mơ hồ | 5, 9 | health ready không chứng minh bản mới đã lên | So tên file asset trong HTML `/dang-nhap` |
| L5 | Vừa | Thiếu phạm vi | 1, 3 | Nhung không thấy nhắc thiếu ra ca | Đặt nhắc trong `AttendanceCard`, dùng chung |
| L6 | Vừa | Thiếu bước | 6 | Bỏ AppBar làm lệch Lịch Ngày, Khách, mất vùng an toàn | Đưa vào gói 6 |
| L7 | Vừa | Sai pattern | 7 | Lịch không có lọc theo người, chỉ lọc trạng thái | Giữ bộ lọc trạng thái; báo anh |
| L8 | Vừa | Rủi ro | 1 | Bật cờ cho thợ làm ngày nghỉ thật thành đi làm | Bỏ công tắc, chỉ đặt cho Chủ bằng migration |
| L9 | Vừa | Thiếu bước | 1 | Duyệt công, bảng công, MCP không cho biết Linh không chấm công | Thêm `exempt`, chữ "Không chấm công", mô tả tool |
| L10 | Vừa | Thiếu phạm vi | 4, 5, 9 | Ba tiêu chí của brief chưa có chỗ kiểm | Đếm chạm bằng trình duyệt; đọc ngày treo tháng 11 sau khi lên; iPhone thật ghi OPEN_QUESTIONS |
| L11 | Vừa | Tiêu chí mơ hồ | 2 | Test quá giờ phụ thuộc giờ chạy | Test đặt giờ đóng cửa quanh giờ hiện tại |
| L12 | Vừa | Kích thước gói | 8 | Gói quá to | Tách ba phần, mỗi phần một commit |
| L13 | Nhỏ | Rủi ro | 8 | Vuốt đóng bảng khi đang lưu | Bảng tự về chỗ nếu vẫn mở; chỉ kéo từ đầu bảng |
| L14 | Nhỏ | Rủi ro | 2 | Lịch chưa cọc mất dấu 2 tiếng | Dùng chung điều kiện quá giờ |
| L15 | Nhỏ | Thiếu bước | 5 | Không ghi mã cũ nào bị thay | Ghi rõ trong DECISIONS |

## Còn mở
Thử trên iPhone thật.
