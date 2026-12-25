# Kế hoạch: Tăng tốc Tổng quan (S66)

- Trạng thái: Gói 1, 2 đã gộp vào `main` (26/12/2026, anh Đức duyệt). Gói 3 (đo trên app thật) đang chờ.
- Nhánh git: `vibe/tang-toc-tong-quan`
- Anh Đức duyệt 25/12/2026: "vào app màn doanh thu load rất lâu; xong đơn khoảng 1 phút mới nhảy tiền".

## Nguyên nhân
1. Luật đọc (RLS) của đơn, khoản thu, phần chia thợ, phiếu hoàn, sổ tiền gọi hàm kiểm quyền cho từng dòng. Càng nhiều đơn càng chậm.
2. Tổng quan tải mọi thứ trong một lần gọi; xong hết mới hiện tiền.
3. Xong đơn, thu tiền phát nhiều tín hiệu sát nhau; mỗi tín hiệu bắt mọi máy đang mở Tổng quan tải lại từ đầu.

## Gói
| # | Gói | File chính |
|---|---|---|
| 1 | Luật đọc tính quyền một lần cho cả câu truy vấn; không đổi ai thấy gì, không đổi dữ liệu | `db/migrations/0038_rls_nhanh.sql`, `tests/security/rls-nhanh.test.ts` |
| 2 | Số tiền đầu trang tải riêng, hiện trước (`GET /api/home`); gộp tín hiệu thành một lượt tải; làm xong, thu, hoàn, huỷ thì tải lại số tiền ngay trên máy đó | `src/server/reports/service.ts`, `src/lib/live-queue.ts`, `src/lib/live.ts`, `src/lib/orders.ts`, `src/routes/_app/index.tsx` |
| 3 | Đo trên app thật; kiểm tra `/api/events` (SSE) có qua được proxy của hosting không | sau khi triển khai |

## Kết quả đo (local, 875 đơn giả, PostgreSQL giới hạn 0,3 nhân)
| | Trước | Sau |
|---|---|---|
| Truy vấn cả màn Tổng quan, một người | khoảng 2 giây | khoảng 0,3 giây |
| 4 máy cùng tải lại sau một đơn | 37,9 giây (3 lượt mỗi máy) | 1,3 giây (gộp còn 1 lượt), số tiền có sau 0,8 giây |
| Trình duyệt: thợ xong đơn → máy Linh nhảy tiền | chưa đo | khoảng 0,5 giây |

Dữ liệu Linh, Nhung, Chin, Trang đọc được giống hệt trước và sau migration.

## Khi triển khai
1. Sao lưu DB trước (có migration 0038), rồi mới gộp vào `main`.
2. Mở Tổng quan trên điện thoại, đo lại; xong một đơn trên máy khác xem bao lâu thì nhảy tiền.
3. Cần quay lại: khôi phục điều kiện policy cũ ở migration 0009, 0011, 0014; không có dữ liệu nào phải hoàn tác.
