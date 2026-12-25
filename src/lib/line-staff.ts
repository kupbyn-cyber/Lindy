// Thợ mặc định khi lên đơn (S67). Hàm thuần: hoa hồng đi theo thợ của từng dòng nên đổi thợ mặc định không được tự
// đổi các món đã chọn.
import type { StaffShare } from './order-math'

/** Thợ gán cho món thêm mới: người vừa chọn tay, không thì người đang lên đơn (nếu là thợ), không thì để trống. */
export function defaultStaffOf(staffIds: string[], picked: string | null, meId: string): StaffShare[] {
  const id = picked && staffIds.includes(picked) ? picked : staffIds.includes(meId) ? meId : null
  return id ? [{ userId: id }] : []
}

export const sameStaff = (a: StaffShare[], b: StaffShare[]) =>
  a.length === b.length && a.every((s) => b.some((x) => x.userId === s.userId))

/** Vị trí các dòng đổi sang `to` được bằng một chạm: đúng một thợ, khác `to`. Dòng chia nhiều thợ thì không đụng. */
export const reassignable = (lines: { staff: StaffShare[] }[], to: StaffShare[]): number[] =>
  to.length !== 1 ? [] : lines.flatMap((l, i) => (l.staff.length === 1 && !sameStaff(l.staff, to) ? [i] : []))
