import { describe, expect, it } from 'vitest'
import { type DraftLine, draftMark, draftPayload } from '../../src/lib/order-draft'

const line = (o: Partial<Extract<DraftLine, { type: 'service' }>> = {}): DraftLine => ({
  key: 'l1',
  type: 'service',
  serviceId: 'son',
  quantity: 1,
  unitPrice: 70000,
  staff: [{ userId: 'a' }],
  ...o,
})
const draft = (items: DraftLine[], o = {}) => ({
  customer: null,
  serviceDate: '2026-12-26',
  items,
  discounts: [],
  ...o,
})
const mark = (items: DraftLine[], o = {}) => draftMark(draftPayload(draft(items, o)))

describe('S69 — đơn có thay đổi chưa lưu', () => {
  it('không gửi mã dòng, thợ mặc định lên server', () => {
    const p = draftPayload(draft([line({ by: [{ userId: 'a' }] })]))
    expect(p.items[0]).not.toHaveProperty('key')
    expect(p.items[0]).not.toHaveProperty('by')
  })
  it('một thợ thì bỏ số tiền chia, nhiều thợ thì giữ', () => {
    expect(draftPayload(draft([line({ staff: [{ userId: 'a', amount: 5 }] })])).items[0]!.staff).toEqual([
      { userId: 'a' },
    ])
    const two = [
      { userId: 'a', amount: 5 },
      { userId: 'b', amount: 6 },
    ]
    expect(draftPayload(draft([line({ staff: two })])).items[0]!.staff).toEqual(two)
  })
  it('khác mã dòng, ô trống, thứ tự trường: coi như chưa đổi', () => {
    expect(mark([line({ key: 'l9', belowReason: '' })])).toBe(mark([line({ belowReason: null })]))
    const { type, ...rest } = line()
    expect(mark([{ ...rest, type } as DraftLine])).toBe(mark([line()]))
  })
  it('đổi món, thợ, ngày, khách, giảm giá: đã đổi', () => {
    const base = mark([line()])
    expect(mark([])).not.toBe(base)
    expect(mark([line({ quantity: 2 })])).not.toBe(base)
    expect(mark([line({ staff: [{ userId: 'b' }] })])).not.toBe(base)
    expect(mark([line()], { serviceDate: '2026-12-25' })).not.toBe(base)
    expect(mark([line()], { customer: { id: 'k' } })).not.toBe(base)
    expect(mark([line()], { discounts: [{ scope: 'order', kind: 'preset_5' }] })).not.toBe(base)
  })
})
