// Xếp món Hay dùng lên đầu màn lên đơn (S67). Hàm thuần để có test.
import { isExtraCategory } from './extras'

type Item = { key: string; kind: 'service' | 'combo'; category: string; isRetail?: boolean }

const MIN_COMBOS = 2

/**
 * `n` món đầu: theo thứ tự hay dùng, luôn giữ chỗ cho ít nhất 2 combo (thợ ít làm combo vẫn thấy), thiếu thì bù combo rồi
 * dịch vụ theo thứ tự danh mục. Bỏ hàng bán và nhóm Làm thêm (có hàng nút riêng).
 */
export function pickPopular<T extends Item>(entries: T[], popularKeys: string[], n = 8): T[] {
  const usable = entries.filter((e) => !e.isRetail && !isExtraCategory(e.category))
  const byKey = new Map(usable.map((e) => [e.key, e]))
  const ranked = popularKeys.flatMap((k) => byKey.get(k) ?? [])
  const seen = new Set(ranked.map((e) => e.key))
  const rest = usable.filter((e) => !seen.has(e.key))
  const isCombo = (e: T) => e.kind === 'combo'
  const all = [...ranked, ...rest.filter(isCombo), ...rest.filter((e) => !isCombo(e))]
  const top = all.slice(0, n)
  const spare = all.slice(n).filter(isCombo)
  while (top.filter(isCombo).length < MIN_COMBOS && spare.length > 0) {
    const last = top.findLastIndex((e) => !isCombo(e))
    if (last < 0) break
    top.splice(last, 1)
    top.push(spare.shift()!)
  }
  return top
}
