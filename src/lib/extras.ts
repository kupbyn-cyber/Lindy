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

const k = (n: number) => n * 1000
/** Mức tiền khi món không có khoảng giá trong danh mục: số tròn hay gặp, không phải giá quán quy định. */
export const SET_STEPS = [10, 20, 30, 40, 50, 70, 100].map(k)
export const EACH_STEPS = [5, 10, 15, 20, 30].map(k)

export type ExtraItem = {
  label: string
  /** Món tương ứng trong danh mục; không có thì lưu thành dòng nhập tay đúng tên */
  service?: { id: string; unit: string; min: number; max: number }
}

/** Tên nút khi danh mục chưa có nhóm Làm thêm, kèm tên món cùng loại trong danh mục. */
const DEFAULTS: [label: string, catalogName?: string][] = [
  ['Đá', 'Đá các loại'],
  ['Sticker', 'Sticker'],
  ['Nhũ'],
  ['Fen nhũ'],
  ['Vẽ', 'Vẽ cơ bản'],
  ['Phá móng', 'Phá móng cũ'],
  ['Úp'],
  ['Sao'],
  ['Chấm bi'],
  ['Charm', 'Charm'],
  ['Xà cừ'],
]

type CatalogItem = {
  id: string
  name: string
  category: string
  unit: string
  priceMin: number
  priceMax: number
  isActive: boolean
  isRetail: boolean
}

/** Các nút Làm thêm: nhóm Làm thêm của danh mục, chưa có nhóm đó thì danh sách mặc định. */
export function extraItems(services: CatalogItem[]): ExtraItem[] {
  const on = services.filter((s) => s.isActive && !s.isRetail)
  const toItem = (label: string, s?: CatalogItem): ExtraItem => ({
    label,
    service: s && { id: s.id, unit: s.unit, min: s.priceMin, max: s.priceMax },
  })
  const group = on.filter((s) => isExtraCategory(s.category))
  if (group.length > 0) return group.map((s) => toItem(s.name, s))
  return DEFAULTS.map(([label, name]) =>
    toItem(
      label,
      on.find((s) => name && key(s.name) === key(name)),
    ),
  )
}

export type ExtraMode = 'set' | 'each'
/** Đơn vị khi tính từng cái một: theo danh mục, không có hoặc tính theo lần thì là ngón. */
export const eachUnit = (item: ExtraItem) =>
  item.service && item.service.unit !== 'lần' ? item.service.unit : 'ngón'

export function extraSteps(item: ExtraItem, mode: ExtraMode): number[] {
  const s = item.service
  if (s && (s.unit === 'lần') === (mode === 'set')) return amountSteps(s.min, s.max)
  return mode === 'set' ? SET_STEPS : EACH_STEPS
}

export type ExtraLine =
  | { type: 'service'; serviceId: string; quantity: number; unitPrice: number | null }
  | { type: 'custom'; name: string; amount: number }

/**
 * Dòng đơn của món làm thêm. Dùng đúng món trong danh mục khi tính được theo cách danh mục tính; còn lại là dòng nhập
 * tay đúng tên, ghi tổng tiền. `error` khi tổng thấp hơn giá thấp nhất của món tính theo lần.
 */
export function extraLine(
  item: ExtraItem,
  x: { mode: ExtraMode; quantity: number; price: number },
): { line: ExtraLine } | { below: number } {
  const total = x.mode === 'each' ? x.price * x.quantity : x.price
  const s = item.service
  if (s && s.unit === 'lần') {
    if (total < s.min) return { below: s.min }
    return {
      line: { type: 'service', serviceId: s.id, quantity: 1, unitPrice: total === s.min ? null : total },
    }
  }
  if (s && x.mode === 'each') {
    if (x.price < s.min) return { below: s.min }
    return {
      line: {
        type: 'service',
        serviceId: s.id,
        quantity: x.quantity,
        unitPrice: x.price === s.min ? null : x.price,
      },
    }
  }
  return { line: { type: 'custom', name: item.label, amount: total } }
}

/** Số dòng trong đơn thuộc món làm thêm này, gồm cả dòng nhập tay cùng tên. */
export const extraCount = (
  item: ExtraItem,
  lines: { type: string; serviceId?: string; name?: string }[],
): number =>
  lines.filter((l) =>
    l.type === 'service'
      ? !!item.service && l.serviceId === item.service.id
      : l.type === 'custom' && key(l.name ?? '') === key(item.label),
  ).length
