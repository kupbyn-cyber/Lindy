---
version: alpha
name: LINDY OS
description: App nội bộ Lindy Nailash Studio trên điện thoại. Sinh từ design/design-system/tokens.json, giao diện sáng.
colors:
  primary: "#111113"
  surface: "#f2f2f4"
  surface-raised: "#ffffff"
  surface-sunken: "#e6e6ea"
  seg-on: "#ffffff"
  line: "#dfdfe3"
  line-strong: "#85858c"
  ink: "#111113"
  ink-muted: "#5e5e65"
  accent: "#111113"
  on-accent: "#ffffff"
  accent-soft: "#dcdce1"
  success: "#0a7050"
  success-soft: "#ddf4ec"
  warning: "#9c4a00"
  warning-soft: "#fcebda"
  danger: "#c81e2c"
  danger-soft: "#fde5e7"
  progress: "#0b5fb3"
  progress-soft: "#e0eefc"
  waiting: "#5b3fc4"
  waiting-soft: "#ece7fc"
  cal-closed: "#ececee"
  cal-booked-bg: "#efd5da"
  cal-booked-bar: "#b8336a"
  cal-booked-ink: "#5e1434"
  cal-booked-sub: "#7d2a4c"
  cal-active-bg: "#d3e4d6"
  cal-active-bar: "#1f8a52"
  cal-active-ink: "#0f4a2b"
  cal-active-sub: "#1d6b43"
  cal-done-bg: "#ececee"
  cal-done-bar: "#85858c"
  cal-done-ink: "#2f2f33"
  cal-done-sub: "#5e5e65"
  cal-cancel-bg: "#f1f1f3"
  cal-cancel-bar: "#c4c4c9"
  cal-cancel-ink: "#5e5e65"
  cal-deposit-bar: "#b86f0e"
  cal-deposit-ink: "#7a4306"
  cal-now: "#d0261b"
  on-cal-now: "#ffffff"
typography:
  wordmark:
    fontFamily: Cormorant Garamond
    fontSize: 20px
    fontWeight: 600
    lineHeight: 24px
  wordmark-lg:
    fontFamily: Cormorant Garamond
    fontSize: 64px
    fontWeight: 600
    lineHeight: 56px
  hero-money:
    fontFamily: Be Vietnam Pro
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
  display-money:
    fontFamily: Be Vietnam Pro
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
  title2:
    fontFamily: Be Vietnam Pro
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
  screen-title:
    fontFamily: Be Vietnam Pro
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
  heading:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  body:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 400
    lineHeight: 22px
  body-strong:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  amount:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  label:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  caption:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  overline:
    fontFamily: Be Vietnam Pro
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  button-label:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  input-text:
    fontFamily: Be Vietnam Pro
    fontSize: 16px
    fontWeight: 400
    lineHeight: 22px
  nav-label:
    fontFamily: Be Vietnam Pro
    fontSize: 11px
    fontWeight: 500
    lineHeight: 13px
  small:
    fontFamily: Be Vietnam Pro
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
rounded:
  sm: 6px
  md: 12px
  lg: 18px
  xl: 20px
  full: 9999px
spacing:
  s1: 4px
  s2: 8px
  s3: 12px
  s4: 16px
  s6: 24px
  s8: 32px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button-label}"
    rounded: "{rounded.full}"
    height: 44px
  group:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
---

# LINDY OS

Nguồn chuẩn là `design/design-system/tokens.json` và `design/design-system/README.md`; file này là bản tóm tắt cho công cụ và người mới. Đổi token thì sửa `tokens.json`, chạy `bun scripts/gen-tokens.ts`, rồi cập nhật bảng ở trên.

## Overview

Sổ tay của quán nail trên điện thoại. Đen trắng, phẳng, chữ to dễ đọc, dùng một tay giữa hai khách. Màn mở ra là việc cần làm ngay, không phải bảng số liệu.

## Colors

Nền xám nhạt, khối trắng, chữ và nút đen. Màu chỉ dùng cho trạng thái (chip, vạch lịch) và luôn đi kèm chữ. Giao diện tối theo cài đặt máy.

## Typography

Be Vietnam Pro cho cả app. Sáu cỡ: 28, 26, 20, 16, 14, 12; 11 chỉ cho thanh dưới. Nội dung là 16, thông tin phụ là 14. Số tiền dùng số thẳng hàng. Cormorant Garamond chỉ cho chữ LINDY OS.

## Layout

Lề 16px. Khoảng cách là bội số của 4. Màn chính tiêu đề 28px; màn con có nút quay lại và tiêu đề 16px dính trên. Tiêu đề nhóm đứng ngoài khối trắng. Từ 768px là một cột 640px canh giữa.

## Elevation & Depth

Phân lớp bằng nền xám và khối trắng, không bóng. Bóng chỉ cho bảng trượt, hộp thoại, thông báo nổi.

## Shapes

Nút tròn hai đầu. Khối bo 18px, ô nhập 12px, ô lịch 6px.

## Components

Dùng thành phần ở `src/components/ui/` và lớp `lo-*` ở `src/styles/components.css`. Vùng chạm từ 44px. Mỗi khối tối đa một nút đen.

## Do's and Don'ts

- Dùng token, không viết màu hay cỡ chữ cứng.
- Không dùng đường kẻ để chia nhóm; dùng khối.
- Không để màn cuộn ngang; không cắt tên khách, số tiền khi còn chỗ xuống dòng.
- Đang chọn thì nền đen chữ trắng; phân đoạn thì mục chọn nền trắng.
