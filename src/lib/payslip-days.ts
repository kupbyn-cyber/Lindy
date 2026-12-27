// Phiếu lương gom đơn theo ngày làm dịch vụ (S79): ngày mới nhất trên cùng, mỗi ngày một tổng để thợ so với sổ tay của
// mình. Hàm thuần.
import type { Payslip } from '~/server/payroll/service'

export type SlipOrder = Payslip['orders'][number]
export type SlipDay = { date: string; total: number; orders: SlipOrder[] }

export function groupByDay(orders: SlipOrder[]): SlipDay[] {
  const days = new Map<string, SlipDay>()
  for (const o of orders) {
    const d = days.get(o.serviceDate) ?? { date: o.serviceDate, total: 0, orders: [] }
    d.total += o.base
    d.orders.push(o)
    days.set(o.serviceDate, d)
  }
  const out = [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1))
  for (const d of out) d.orders.sort((a, b) => b.code - a.code)
  return out
}

/** "Combo móng thật 139k, cùng Chin" hoặc "3 món, cùng Chin" */
export function orderNote(o: SlipOrder): string {
  return [
    o.services.length > 1 ? `${o.services.length} món` : o.services[0],
    o.withStaff.length ? `cùng ${o.withStaff.join(', ')}` : null,
    o.moved ? 'dời từ tháng đã khoá' : null,
    o.refund ? 'có hoàn tiền' : null,
  ]
    .filter(Boolean)
    .join(', ')
}
