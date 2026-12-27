import { describe, expect, it } from 'vitest'
import { groupByDay, orderNote, type SlipOrder } from '../../src/lib/payslip-days'

const o = (code: number, serviceDate: string, base: number, over: Partial<SlipOrder> = {}): SlipOrder => ({
  orderId: `o${code}`,
  code,
  serviceDate,
  customerName: 'Khách',
  services: ['Combo'],
  withStaff: [],
  moved: false,
  refund: false,
  base,
  ...over,
})

describe('S79 — phiếu lương gom theo ngày', () => {
  it('ngày mới nhất trước, đơn mới nhất trước, tổng ngày cộng đủ kể cả khoản âm', () => {
    const orders = [
      o(1, '2026-12-01', 100000),
      o(3, '2026-12-27', 200000),
      o(4, '2026-12-27', -50000, { refund: true }),
      o(2, '2026-11-30', 70000, { moved: true }),
    ]
    const days = groupByDay(orders)
    expect(days.map((d) => d.date)).toEqual(['2026-12-27', '2026-12-01', '2026-11-30'])
    expect(days[0]).toMatchObject({ total: 150000 })
    expect(days[0]!.orders.map((x) => x.code)).toEqual([4, 3])
    expect(days.reduce((a, d) => a + d.total, 0)).toBe(orders.reduce((a, x) => a + x.base, 0))
  })
  it('dòng phụ: một món ghi tên, nhiều món ghi số, kèm thợ cùng làm và ghi chú tiền', () => {
    expect(orderNote(o(1, '2026-12-01', 1))).toBe('Combo')
    expect(orderNote(o(1, '2026-12-01', 1, { services: ['A', 'B'], withStaff: ['Chin'], moved: true }))).toBe(
      '2 món, cùng Chin, dời từ tháng đã khoá',
    )
  })
})
