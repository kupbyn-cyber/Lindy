# Phản biện: Nâng cấp luồng dùng

- Ngày: 26/12/2026
- Số vòng: 2
- Kết quả: 20 lỗi, nhận cả 20, tự sửa 20
- Anh Đức uỷ quyền làm liên tục trong đêm, nên lỗi đụng phạm vi không hỏi được: lấy phương án giữ gần cái đang có nhất, ghi lại để anh soát.

## Vòng 1
Kết luận của agent: plan dùng được sau khi sửa.

| # | Mức | Loại | Gói | Vấn đề | Xử lý |
|---|---|---|---|---|---|
| L1 | Nghiêm trọng | Rủi ro | 2 | Đổi thợ mặc định kéo theo dòng cũ, hoa hồng vào nhầm người | Tự sửa: chỉ áp cho món thêm sau, có nút riêng để áp cho món đã chọn, thêm ca thử |
| L2 | Vừa | Rủi ro | 1, 2 | Thợ ít làm combo có thể không thấy combo trong Hay dùng | Tự sửa: giữ chỗ ít nhất 2 combo |
| L3 | Vừa | Rủi ro | 3 | Món làm thêm bỏ qua món cùng loại đã có trong danh mục | Tự sửa: từng ngón thì dùng đúng món danh mục; ghi rõ giới hạn của số đo |
| L4 | Vừa | Thiếu phạm vi | 3 | Nhóm "Làm thêm" mất chọn cả bộ/từng ngón; mức giá có thể rỗng | Tự sửa |
| L5 | Vừa | Rủi ro | 2 | Món theo ngón chạm một cái ra 1 ngón giá thấp nhất | Tự sửa: mở bảng số lượng, giá |
| L6 | Vừa | Thiếu bước | 2, 3 | Chưa có trạng thái đang tải | Tự sửa |
| L7 | Vừa | Vượt phạm vi | 6 | Lịch Tuần giấu lịch khi lọc Đã huỷ, Không đến | Tự sửa: chỉ thu gọn khi lọc Tất cả, mở được tại chỗ |
| L8 | Vừa | Vượt phạm vi | 7 | Mất số "Đã thu" (S14) | Tự sửa: giữ đủ số cũ |
| L9 | Vừa | Rủi ro | 7 | Thẻ tải sau làm màn nhảy; mất lối vào từng lịch | Tự sửa: khung chờ, mở danh sách tại chỗ |
| L10 | Vừa | Rủi ro | 5 | Ẩn Chốt quỹ mất chỗ trả tip cũ | Tự sửa: chuyển thẻ trả tip sang Sổ tiền |
| L11 | Nhỏ | Thiếu bước | 4 | Mốc so thay đổi chưa tính xung đột, lý do sửa | Tự sửa |
| L12 | Nhỏ | Sai thứ tự | 2, 3 | Hằng nhóm "Làm thêm" tạo muộn | Tự sửa |
| L13 | Nhỏ | Kích thước gói | 2 | Gói 2 quá to | Tự sửa: tách 2a, 2b |
| L14 | Nhỏ | Thiếu phạm vi | 9 | Thử iPhone, đo sau 2 tuần chưa ghi nhận | Tự sửa |

## Vòng 2
Kết luận của agent: plan dùng được sau khi sửa. Không có lỗi nghiêm trọng, không có rủi ro mất dữ liệu hay lỗ quyền.

| # | Mức | Loại | Gói | Vấn đề | Xử lý |
|---|---|---|---|---|---|
| L1 | Vừa | Mâu thuẫn | 3 | Món tính theo cái, hình (Charm) luôn thành dòng nhập tay | Tự sửa: luật theo "đơn vị khác lần", thêm ca Charm × 3 |
| L2 | Vừa | Rủi ro | 2a | Hàng bán (Kìm) mở bảng có mức giá, có thợ thì đơn báo lỗi | Tự sửa: chỉ có số lượng, không gán thợ |
| L3 | Vừa | Thiếu bước | 2a, 2b | Chạm lại món giá khoảng dễ thêm dòng thứ hai; mở lại đơn không bỏ được bằng chạm | Tự sửa: chạm lại là sửa, có nút Bỏ món; so với người đang lên đơn khi không có bản ghi |
| L4 | Nhỏ | Thiếu file | 7 | Thiếu `AttentionPanel.tsx` trong danh sách sửa | Tự sửa |
| L5 | Nhỏ | Mô tả | 5 | "Ô Tiền trong quỹ" chưa gồm các ô số dư | Code đã ẩn đủ cả hai; sửa câu chữ, ghi vào Giả định |
| L6 | Nhỏ | Chỗ khác gọi | 1 | `counts` lọt vào công cụ MCP `lindy_list_orders`, dễ bị đọc sai | Tự sửa: chỉ tính khi màn danh sách yêu cầu |

## Còn mở
Không.
