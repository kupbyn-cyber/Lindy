// Thợ mặc định khi lên đơn (S67, S78). Hàm thuần: hoa hồng đi theo thợ của từng dòng nên đổi thợ mặc định không được tự
// đổi các món đã chọn.
import {
  type CatalogLookup,
  computeOrder,
  type DiscountInput,
  type ItemInput,
  type StaffShare,
  splitProportional,
} from './order-math'

/** Thợ gán cho món thêm mới: những người vừa chọn tay, không thì người đang lên đơn (nếu là thợ), không thì để trống. */
export function defaultStaffOf(staffIds: string[], picked: string[] | null, meId: string): StaffShare[] {
  const ids = (picked ?? []).filter((id) => staffIds.includes(id))
  if (ids.length > 0) return ids.map((userId) => ({ userId }))
  return staffIds.includes(meId) ? [{ userId: meId }] : []
}

/**
 * Chạm một thợ ở hàng "Ai làm?": bật hoặc tắt, luôn còn ít nhất một người. `replace`: lần chạm đầu thay người mặc định
 * thay vì cộng thêm (Linh, Nhung hay lên đơn hộ nên người mặc định thường không phải người làm).
 */
export function togglePicked(current: StaffShare[], id: string, replace: boolean): string[] {
  const ids = current.map((s) => s.userId)
  if (replace) return [id]
  if (!ids.includes(id)) return [...ids, id]
  return ids.length > 1 ? ids.filter((x) => x !== id) : ids
}

export const sameStaff = (a: StaffShare[], b: StaffShare[]) =>
  a.length === b.length && a.every((s) => b.some((x) => x.userId === s.userId))

/** Đơn mở lại mà mọi món cùng một nhóm thợ thì hàng "Ai làm?" bật sẵn đúng nhóm đó, không phải người đang mở đơn. */
export function sharedStaff(lines: { staff: StaffShare[] }[]): string[] | null {
  const first = lines[0]?.staff
  return first?.length && lines.every((l) => sameStaff(l.staff, first)) ? first.map((s) => s.userId) : null
}

type EvenLine = { staff: StaffShare[]; even?: boolean }

/**
 * Vị trí các dòng đổi sang `to` được bằng một chạm: đang có thợ, khác `to`, và tiền chưa chia tay. Dòng chia tay thì không
 * đụng vì đổi thợ là mất số tiền đã nhập.
 */
export const reassignable = (lines: EvenLine[], to: StaffShare[]): number[] =>
  to.length === 0
    ? []
    : lines.flatMap((l, i) =>
        (l.staff.length === 1 || (l.staff.length > 1 && l.even)) && !sameStaff(l.staff, to) ? [i] : [],
      )

/**
 * Tiền đang chia đúng bằng chia đều: mở lại đơn thì tiếp tục tự chia đều. So không kể thứ tự vì đồng lẻ dồn vào một người
 * mà server trả thợ theo số tiền giảm dần.
 */
export function isEven(staff: StaffShare[]): boolean {
  if (staff.length < 2 || staff.some((s) => s.amount == null)) return false
  const parts = splitProportional(
    sumOf(staff),
    staff.map(() => 1),
  ).sort((a, b) => b - a)
  const have = staff.map((s) => s.amount!).sort((a, b) => b - a)
  return have.every((x, i) => x === parts[i])
}

const sumOf = (staff: StaffShare[]) => staff.reduce((a, s) => a + (s.amount ?? 0), 0)

/**
 * Điền tiền từng thợ cho các dòng chia đều (S78): tính lại từ tiền thuần của dòng mỗi khi đổi giá, số lượng, giảm giá, nên
 * tổng luôn khớp. Dòng một thợ và dòng chia tay giữ nguyên.
 */
export function evenSplit<L extends ItemInput & { even?: boolean }>(
  items: L[],
  discounts: DiscountInput[],
  catalog: CatalogLookup,
): L[] {
  const auto = (l: L) => !!l.even && l.staff.length > 1
  if (!items.some(auto)) return items
  const computed = computeOrder({ items, discounts }, catalog).items
  return items.map((l, i) => {
    const c = computed[i]
    // Danh mục chưa tải xong thì chưa có giá: giữ số đang có
    if (!auto(l) || !c || c.grossAmount === 0) return l
    // Đang chia đều và khớp rồi thì giữ nguyên người nhận đồng lẻ, để đơn vừa mở không bị coi là đã sửa (S69)
    if (isEven(l.staff) && sumOf(l.staff) === c.netAmount) return l
    const parts = splitProportional(
      c.netAmount,
      l.staff.map(() => 1),
    )
    return { ...l, staff: l.staff.map((s, k) => ({ userId: s.userId, amount: parts[k]! })) }
  })
}
