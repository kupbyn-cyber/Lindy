// Nâng cấp luồng dùng (S67, S74): món hay dùng và số đếm trên nút lọc đơn. Chỉ đọc, giữ quyền xem đơn K09.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ItemInput } from '../../src/lib/order-math'
import { addDays, toLocalDate } from '../../src/lib/time'
import { closeSql } from '../../src/server/db/client'
import { recordPayment } from '../../src/server/orders/payments'
import {
  cancelOrder,
  createOrder,
  getOrder,
  listOrders,
  markDone,
  popularItems,
} from '../../src/server/orders/service'
import { rid, type SeedKey, sessionOf } from '../helpers/auth'
import { ownerSql, seed } from '../helpers/db'

const owner = ownerSql()
const S: Partial<Record<SeedKey, Awaited<ReturnType<typeof sessionOf>>>> = {}
const id: Record<string, string> = {}
const today = toLocalDate(new Date())
const auth = (k: SeedKey) => S[k]!.auth
const uid = (k: SeedKey) => seed().users[k]!.id

beforeAll(async () => {
  for (const k of ['linh', 'nhung', 'chin', 'trang'] as const) S[k] = await sessionOf(k)
  for (const r of await owner<{ id: string; code: string }[]>`
    select id, code from services union all select id, code from combos`)
    id[r.code] = r.id
})
afterAll(async () => {
  await owner.end()
  await closeSql()
})

const svc = (code: string, k: SeedKey, quantity = 1): ItemInput => ({
  type: 'service',
  serviceId: id[code]!,
  quantity,
  staff: code === 'SP01' ? [] : [{ userId: uid(k) }],
})
const combo = (code: string, k: SeedKey): ItemInput => ({
  type: 'combo',
  comboId: id[code]!,
  staff: [{ userId: uid(k) }],
})

async function order(k: SeedKey, items: ItemInput[], serviceDate = today) {
  const { order } = await createOrder(auth(k), {
    createRequestId: rid(),
    customerId: null,
    serviceDate,
    items,
    discounts: [],
  })
  return order
}
const lines = async (k: SeedKey) =>
  new Map((await popularItems(auth(k))).items.map((x) => [x.key, x.lines] as const))

describe('S67 — món hay dùng', () => {
  it('đếm số dòng, không đếm số lượng; bỏ đơn huỷ, hàng bán, đơn quá 30 ngày', async () => {
    const before = await lines('linh')
    const at = (m: Map<string, number>, code: string, kind = 's') => m.get(`${kind}:${id[code]}`) ?? 0
    await order('nhung', [svc('DS01', 'nhung', 10), combo('CBO139', 'nhung'), svc('SP01', 'nhung')])
    await order('nhung', [svc('DS01', 'nhung', 5)], addDays(today, -29))
    await order('nhung', [svc('DS01', 'nhung', 5)], addDays(today, -30))
    const gone = await order('nhung', [combo('CBO139', 'nhung')])
    await cancelOrder(auth('linh'), gone.id, gone.version, 'thử huỷ')
    const after = await lines('linh')
    expect(at(after, 'DS01') - at(before, 'DS01')).toBe(2)
    expect(at(after, 'CBO139', 'c') - at(before, 'CBO139', 'c')).toBe(1)
    expect(after.has(`s:${id.SP01}`)).toBe(false)
  })

  it('K09 — thợ chỉ được đếm trên đơn mình đọc được', async () => {
    const chin = await lines('chin')
    const linh = await lines('linh')
    await order('trang', [svc('MI02', 'trang')])
    expect(await lines('chin')).toEqual(chin)
    const key = `s:${id.MI02}`
    expect((await lines('linh')).get(key) ?? 0).toBe((linh.get(key) ?? 0) + 1)
  })

  it('món ngừng bán không hiện', async () => {
    await order('nhung', [svc('CS03', 'nhung')])
    expect((await lines('linh')).has(`s:${id.CS03}`)).toBe(true)
    await owner`update services set is_active = false where id = ${id.CS03!}`
    try {
      expect((await lines('linh')).has(`s:${id.CS03}`)).toBe(false)
    } finally {
      await owner`update services set is_active = true where id = ${id.CS03!}`
    }
  })
})

describe('S74 — số trên nút lọc đơn', () => {
  it('khớp số dòng khi bấm từng nút, với chủ và với thợ', async () => {
    const day = addDays(today, -3)
    const counts = async () =>
      (await listOrders(auth('linh'), { from: day, to: day, withCounts: true })).counts!
    // DB test có thể còn đơn của lần chạy trước: so phần tăng thêm
    const before = await counts()
    await order('nhung', [svc('CB02', 'nhung')], day)
    const unpaid = await order('nhung', [svc('CB02', 'nhung')], day)
    await markDone(auth('nhung'), unpaid.id, unpaid.version)
    const paid = await order('nhung', [svc('CB02', 'nhung')], day)
    await markDone(auth('nhung'), paid.id, paid.version)
    await recordPayment(auth('nhung'), paid.id, { idempotencyKey: rid(), amount: 70000, method: 'cash' })
    expect((await getOrder(auth('nhung'), paid.id)).dueAmount).toBe(0)
    const off = await order('nhung', [svc('CB02', 'nhung')], day)
    await cancelOrder(auth('linh'), off.id, off.version, 'thử huỷ')

    for (const k of ['linh', 'trang'] as const) {
      const shown = (await listOrders(auth(k), { from: day, to: day, withCounts: true })).counts!
      for (const f of [
        'all',
        'in_progress',
        'awaiting_confirmation',
        'confirmed',
        'unpaid',
        'cancelled',
      ] as const) {
        const list = await listOrders(auth(k), { from: day, to: day, filter: f })
        expect(`${k} ${f} ${shown[f]}`).toBe(`${k} ${f} ${list.items.length}`)
      }
    }
    const after = await counts()
    expect(after.cancelled - before.cancelled).toBe(1)
    expect(after.unpaid - before.unpaid).toBe(1)
  })
})
