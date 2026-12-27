// Bản nháp trên màn lên đơn: nội dung gửi lên server và so xem đã khác bản đã lưu chưa (S69). Hàm thuần.
import type { DiscountInput, ItemInput, StaffShare } from './order-math'

/**
 * by: thợ mặc định lúc thêm dòng, để biết dòng còn nguyên hay đã sửa; dòng tải từ server không có.
 * even: nhiều thợ, tiền tự chia đều (S78); sửa tay một ô thì thôi.
 */
export type DraftLine = ItemInput & { key: string; by?: StaffShare[]; even?: boolean }

export function draftPayload(d: {
  customer: { id: string } | null
  serviceDate: string
  items: DraftLine[]
  discounts: DiscountInput[]
}) {
  return {
    customerId: d.customer?.id ?? null,
    serviceDate: d.serviceDate,
    items: d.items.map(({ key: _key, by: _by, even: _even, ...it }) => ({
      ...it,
      staff: it.staff.map((s) => (it.staff.length > 1 ? s : { userId: s.userId })),
    })),
    discounts: d.discounts,
  }
}

/** Dấu của nội dung đơn: bỏ ô trống, xếp tên trường, để thêm rồi bỏ một món không bị coi là đã sửa. */
export const draftMark = (payload: ReturnType<typeof draftPayload>): string =>
  JSON.stringify(payload, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([, x]) => x !== null && x !== undefined && x !== '')
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  )
