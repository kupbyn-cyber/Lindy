// Món làm thêm và mức tiền chạm nhanh khi lên đơn (S68). Hàm thuần, không gọi server.
import { foldVietnamese } from './text'

/** Nhóm danh mục chứa món làm thêm: có nhóm này thì các nút Làm thêm lấy đúng từ đó. */
export const EXTRA_CATEGORY = 'Làm thêm'

const key = (s: string) => foldVietnamese(s).replace(/\s+/g, ' ').trim()

/** Tên nhóm gõ tự do ở màn Danh mục nên so không dấu, không phân biệt hoa thường, khoảng trắng. */
export const isExtraCategory = (category: string) => key(category) === key(EXTRA_CATEGORY)

const STEPS = [5000, 7000, 8000, 10000, 15000, 20000, 30000, 40000, 50000, 70000, 100000, 150000, 200000]
const MAX_STEPS = 7

/** Mức tiền gợi ý trong khoảng giá của món, luôn có giá thấp nhất và cao nhất, tối đa 7 mức. */
export function amountSteps(min: number, max: number): number[] {
  if (max <= min) return [min]
  const mid = STEPS.filter((s) => s > min && s < max)
  while (mid.length > MAX_STEPS - 2) mid.splice(Math.floor(mid.length / 2), 1)
  return [min, ...mid, max]
}
