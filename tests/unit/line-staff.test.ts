import { describe, expect, it } from 'vitest'
import {
  defaultStaffOf,
  evenSplit,
  isEven,
  reassignable,
  sameStaff,
  sharedStaff,
  togglePicked,
} from '../../src/lib/line-staff'
import { type DraftLine, draftMark, draftPayload } from '../../src/lib/order-draft'
import { type CatalogLookup, computeOrder, type DiscountInput } from '../../src/lib/order-math'

const s = (...ids: string[]) => ids.map((userId) => ({ userId }))

describe('S67, S78 — thợ mặc định', () => {
  it('mở lại đơn: mọi món cùng nhóm thợ thì bật sẵn nhóm đó, khác nhau hay chưa có món thì không', () => {
    expect(sharedStaff([{ staff: s('a', 'b') }, { staff: s('b', 'a') }])).toEqual(['a', 'b'])
    expect(sharedStaff([{ staff: s('a') }, { staff: s('b') }])).toBeNull()
    expect(sharedStaff([{ staff: [] }])).toBeNull()
    expect(sharedStaff([])).toBeNull()
  })
  it('chọn tay trước, rồi người đang lên đơn, không có thì trống', () => {
    expect(defaultStaffOf(['a', 'b'], ['b'], 'a')).toEqual(s('b'))
    expect(defaultStaffOf(['a', 'b'], ['a', 'b'], 'a')).toEqual(s('a', 'b'))
    expect(defaultStaffOf(['a', 'b'], null, 'a')).toEqual(s('a'))
    expect(defaultStaffOf(['a', 'b'], null, 'chu')).toEqual([])
    // Người đã chọn không còn trong danh sách thợ
    expect(defaultStaffOf(['a', 'b'], ['nghi'], 'a')).toEqual(s('a'))
  })
  it('chạm bật tắt, luôn còn ít nhất một người; người lên đơn hộ thì chạm đầu là thay', () => {
    expect(togglePicked(s('a'), 'b', false)).toEqual(['a', 'b'])
    expect(togglePicked(s('a', 'b'), 'a', false)).toEqual(['b'])
    expect(togglePicked(s('a'), 'a', false)).toEqual(['a'])
    expect(togglePicked(s('nhung'), 'b', true)).toEqual(['b'])
    expect(togglePicked([], 'b', false)).toEqual(['b'])
  })
  it('đổi được dòng một thợ khác và dòng chia đều; dòng chia tay, hàng bán, dòng chưa có thợ giữ nguyên', () => {
    const lines = [
      { staff: s('a') },
      { staff: s('b') },
      { staff: s('a', 'c'), even: false },
      { staff: [] },
      { staff: s('a', 'c'), even: true },
    ]
    expect(reassignable(lines, s('b'))).toEqual([0, 4])
    expect(reassignable(lines, s('a', 'b'))).toEqual([0, 1, 4])
    expect(reassignable(lines, [])).toEqual([])
  })
  it('so thợ không kể thứ tự', () => {
    expect(sameStaff(s('a', 'b'), s('b', 'a'))).toBe(true)
    expect(sameStaff(s('a'), [])).toBe(false)
  })
})

describe('S78 — chia đều tự động', () => {
  const catalog: CatalogLookup = { service: () => undefined, combo: () => undefined }
  const line = (amount: number, staff: string[], over: Partial<DraftLine> = {}) =>
    ({ key: 'k', type: 'custom', name: 'Món', amount, staff: s(...staff), even: true, ...over }) as DraftLine
  const split = (items: DraftLine[], discounts: DiscountInput[] = []) => {
    const out = evenSplit(items, discounts, catalog)
    return { out, computed: computeOrder({ items: out, discounts }, catalog) }
  }

  it('ba món, hai thợ: tổng từng dòng luôn bằng tiền thuần, không lỗi', () => {
    const { out, computed } = split([139000, 70001, 20000].map((a) => line(a, ['trang', 'chin'])))
    expect(computed.errors).toEqual([])
    expect(out[0]!.staff.map((x) => x.amount)).toEqual([69500, 69500])
    for (const [i, l] of out.entries())
      expect(l.staff.reduce((a, x) => a + x.amount!, 0)).toBe(computed.items[i]!.netAmount)
  })

  it('đổi giá, thêm giảm giá cả bill: tiền chia tự khớp lại', () => {
    const first = split([line(139000, ['trang', 'chin'])]).out
    const raised = split([{ ...first[0]!, amount: 200000 } as DraftLine])
    expect(raised.computed.errors).toEqual([])
    expect(raised.out[0]!.staff.map((x) => x.amount)).toEqual([100000, 100000])
    const off = split(raised.out, [{ scope: 'order', kind: 'preset_10' }])
    expect(off.computed.errors).toEqual([])
    expect(off.out[0]!.staff.map((x) => x.amount)).toEqual([90000, 90000])
  })

  it('dòng chia tay và dòng một thợ không bị đụng', () => {
    const tay = line(100000, [], {
      staff: [
        { userId: 'a', amount: 80000 },
        { userId: 'b', amount: 20000 },
      ],
      even: false,
    })
    const mot = line(50000, ['a'], { even: false })
    expect(evenSplit([tay, mot], [], catalog)).toEqual([tay, mot])
  })

  it('mở lại đơn chia lẻ cho 3 thợ (server trả theo tiền giảm dần): vẫn là chia đều, không thành chưa lưu', () => {
    const saved = [
      { userId: 'c', amount: 66668 },
      { userId: 'a', amount: 66666 },
      { userId: 'b', amount: 66666 },
    ]
    expect(isEven(saved)).toBe(true)
    const l = line(200000, [], { staff: saved })
    const mark = (items: DraftLine[]) =>
      draftMark(draftPayload({ customer: null, serviceDate: '2026-12-28', items, discounts: [] }))
    expect(mark(evenSplit([l], [], catalog))).toBe(mark([l]))
    expect(
      isEven([
        { userId: 'a', amount: 80000 },
        { userId: 'b', amount: 20000 },
      ]),
    ).toBe(false)
  })
})
