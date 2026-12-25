// Công tắc tính năng tạm ẩn. Dùng chung cho giao diện; dữ liệu cũ và API giữ nguyên để bật lại không phải làm lại.

/** Phiếu xử lý (bảo hành, khiếu nại) và ưu đãi bù khiếu nại: tạm ẩn trong bản này (S28). Đổi thành true để bật lại. */
export const TICKETS_ENABLED: boolean = false

/**
 * Chốt quỹ tiền mặt cuối ngày: quán có thu tiền mặt nhưng không cần chốt quỹ (S71). Tắt thì ẩn mọi lối vào, ô Tiền trong
 * quỹ và lời nhắc chốt quỹ. Màn Sổ tiền vẫn giữ: nơi nhập tài khoản nhận chuyển khoản để hiện QR.
 */
export const CASH_CLOSE_ENABLED: boolean = false
