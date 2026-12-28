# Kế hoạch tối ưu tốc độ tải trang — LINDY OS

Ngày: 28/12/2026. Mục tiêu: tối ưu tốc độ tải trang đầu, chuyển tab, gọi API và truy vấn DB trên hạ tầng Vibe Host Starter (0,3 vCPU, 512 MB RAM, 1 GB disk) cho nhân sự dùng iPhone Safari/PWA.

## Giai đoạn 1 — HTTP Compression, Self-Hosted Fonts & Caching Headers
1. Bật `compressPublicAssets: { gzip: true, brotli: true }` và `routeRules` (`Cache-Control: public, max-age=31536000, immutable` cho `/assets/**`, `/fonts/**`; `no-cache` cho `/sw.js`) trong `vite.config.ts`.
2. Thêm middleware nén động gzip (`src/server/http/compress.ts`, `node:zlib` level 4) cho HTML SSR streaming (`Z_SYNC_FLUSH`) và JSON/text/csv/svg (> 1 KB), bỏ qua SSE/ảnh/HEAD/304, giữ nhiều `Set-Cookie`, append `Vary: Accept-Encoding`, weaken `ETag`.
3. Self-host `Be Vietnam Pro` (400/500/600/700, `vietnamese` + `latin` giữ đúng `unicode-range`) và `Cormorant Garamond` subset `"LINDY OS"` (~1.6 KB) vào `public/fonts/`, tạo `src/styles/fonts.css`, bỏ Google Fonts khỏi `__root.tsx`, `headers.ts` và `oauth-http.ts`.
4. Không thêm `fetch` listener vào `public/sw.js` để tránh cold-boot overhead trên iOS Safari và rủi ro cache lỗi 502.

## Giai đoạn 2 — Điều hướng Frontend, Waterfall, SSE & Trải nghiệm mượt
5. Cache `getMeFn()` trong `queryClient` (`src/lib/me-query.ts`, `staleTime: 60_000`, `retry: false`), xoá `['me']` khi trả `null` và sau khi đổi mật khẩu, `qc.clear()` khi đăng nhập và đăng xuất.
6. Sửa waterfall ở Tổng quan (`/`): truyền `enabled` vào `useAttention(canManageBooking)`, gọi song song ở top level `Overview`, bỏ request thừa của thợ.
7. Chống bão refetch khi quay lại app (`src/lib/live.ts`): tách `onOnline` khỏi `onVisible`, chỉ `refreshAll()` khi `!healthy` ở `onVisible`. Giữ nguyên `money` SSE invalidate `['orders']`.
8. Route `loader` prefetch không chặn (client-only) cho `/`, `/don-hang/`, `/lich/`, `/khach/`. **Không** prefetch và đặt `preload: false` cho `/don-hang/$id`, `/lich/$id`, `/khach/$id` để bảo vệ `[P34]`/`[P38]`.
9. Dynamic `import('~/lib/photo-frame')` bên trong `PhotoSheet.onFile()` (giữ `<input type="file">` đồng bộ cho iOS Safari); `React.lazy` cho `TransferQr` (placeholder `208px`) và `CheckInCamera`; skeleton thay `"Đang tải…"` trên các màn chính. Không dùng `content-visibility: auto` trên `.lo-row`.

## Giai đoạn 3 — Backend SQL, Auth, Photos, Cold Start & Migration `0041`
10. Gộp `loadSession()` thành 1 câu SQL (explicit camelCase JSON keys, hỗ trợ 0 cơ sở). Gộp `withUser()` thành 1 câu `select set_config('role', 'app_user', true), set_config('app.user_id', ...)`. Giữ pool `max: 10`.
11. `attendanceAttention()` đếm `status = 'pending'` bằng SQL từ `greatest(start_month, locked_until + 1)`. Viết lại `totals()` bằng CTE đã pre-aggregate và phạm vi theo `o`. Loại bỏ gọi trùng `totals()`, `byStaff()`, `payroll_view()` trong `overview()`. Gom truy vấn 1 dòng trong `detailOf()`.
12. `ETag` + `304` cho `/api/attachments/$id` và `/api/attendance/photo/$id` (mở ngoại lệ `private, no-cache` trong `headers.ts`, kiểm `purged_at is not null` mà không đọc TOAST `data`). Truyền `LINDY_RELEASE_DONE=1` từ `Dockerfile` sau `node release.mjs` để bỏ chạy lại admin migration, vẫn rút biến bí mật và cập nhật `hasAccounts`.
13. Migration `db/migrations/0041_toi_uu_hieu_nang.sql`: thêm `app.branches_with_any(text[])`, viết lại 18 chính sách `FOR SELECT` dạng InitPlan (giữ nguyên toàn bộ quyền), thêm 2 partial covering index kèm `INCLUDE (id, ...)`. Không dùng `pg_trgm` và `CONCURRENTLY`.
