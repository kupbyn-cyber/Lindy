// S66 (migration 0038) — luật đọc viết lại cho nhanh phải cho thấy ĐÚNG những dòng như quyền gốc: đối chiếu từng bảng với
// app.order_visible, app.can_view_account cho Chủ, Quản lý, thợ, người cơ sở khác và người đã bị thu hồi vai trò.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ItemInput } from '../../src/lib/order-math'
import { toLocalDate } from '../../src/lib/time'
import { closeSql, withUser } from '../../src/server/db/client'
import { recordPayment } from '../../src/server/orders/payments'
import { refundOrder } from '../../src/server/orders/refunds'
import { confirmOrder, createOrder } from '../../src/server/orders/service'
import { rid, type SeedKey, sessionOf } from '../helpers/auth'
import { ownerSql, seed } from '../helpers/db'

const owner = ownerSql()
const KEYS = ['linh', 'nhung', 'chin', 'trang', 'mai'] as const
const S: Partial<Record<SeedKey, Awaited<ReturnType<typeof sessionOf>>>> = {}
const uid = (k: SeedKey) => seed().users[k]!.id

beforeAll(async () => {
  for (const k of KEYS) S[k] = await sessionOf(k)
  const [s] = await owner<{ id: string }[]>`select id from services where code = 'CB02'`
  const item = (k: SeedKey): ItemInput => ({
    type: 'service',
    serviceId: s!.id,
    quantity: 1,
    staff: [{ userId: uid(k) }],
  })
  // Trang tạo, Chin làm; Nhung tạo, Trang làm; Nhung tạo và làm (có giảm giá, thu tiền, phiếu hoàn)
  for (const [by, staff] of [
    ['trang', 'chin'],
    ['nhung', 'trang'],
    ['nhung', 'nhung'],
  ] as const) {
    const { order } = await createOrder(S[by]!.auth, {
      createRequestId: rid(),
      customerId: null,
      serviceDate: toLocalDate(new Date()),
      items: [item(staff)],
      discounts: [{ scope: 'order', kind: 'manual', percent: 10, reason: 'Thử' }],
    })
    const c = await confirmOrder(S.nhung!.auth, order.id, order.version)
    await recordPayment(S.nhung!.auth, c.id, { idempotencyKey: rid(), amount: 63000, method: 'transfer' })
    await refundOrder(S.linh!.auth, c.id, {
      idempotencyKey: rid(),
      amount: 10000,
      method: 'transfer',
      reason: 'Thử',
    })
  }
})
afterAll(async () => {
  await owner.end()
  await closeSql()
})

type Rows = Record<string, string[]>

/** Dòng người này thật sự đọc được, qua RLS. */
const seen = (userId: string) =>
  withUser(userId, async (tx) => {
    const [r] = await tx<{ data: Rows }[]>`select json_build_object(
      'orders', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from orders x),
      'items', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_items x),
      'discounts', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_discounts x),
      'alloc', (select coalesce(json_agg(x::text order by x::text), '[]') from order_staff_allocations x),
      'payments', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payments x),
      'refunds', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_refunds x),
      'refundAlloc', (select coalesce(json_agg(x::text order by x::text), '[]') from order_refund_allocations x),
      'tickets', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_service_tickets x),
      'ledger', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from money_ledger_entries x)) as data`
    return r!.data
  })

/** Dòng phải thấy theo quyền gốc, hỏi hàm cho từng dòng bằng tài khoản chủ DB (không qua RLS). */
const expected = (userId: string) =>
  owner.begin(async (tx) => {
    await tx`select set_config('app.user_id', ${userId}, true)`
    const [r] = await tx<{ data: Rows }[]>`select json_build_object(
      'orders', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from orders x where app.order_visible(x.id)),
      'items', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_items x where app.order_visible(x.order_id)),
      'discounts', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_discounts x where app.order_visible(x.order_id)),
      'alloc', (select coalesce(json_agg(x::text order by x::text), '[]') from order_staff_allocations x where app.order_visible(x.order_id)),
      'payments', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payments x where app.order_visible(x.order_id)),
      'refunds', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_refunds x where app.order_visible(x.order_id)),
      'refundAlloc', (select coalesce(json_agg(x::text order by x::text), '[]') from order_refund_allocations x where app.order_visible(x.order_id)),
      'tickets', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from order_service_tickets x where app.order_visible(x.order_id)),
      'ledger', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from money_ledger_entries x where app.can_view_account(x.money_account_id))) as data`
    return r!.data
  })

describe('S66 — luật đọc nhanh không đổi ai thấy gì', () => {
  it.each(KEYS)('%s thấy đúng các dòng theo quyền gốc', async (k) => {
    expect(await seen(uid(k))).toEqual(await expected(uid(k)))
  })

  it('thợ không thấy đơn người khác, không thấy sổ tiền; cơ sở khác không thấy gì của HTK', async () => {
    const all = await seen(uid('linh'))
    const chin = await seen(uid('chin'))
    expect(all.orders!.length).toBeGreaterThanOrEqual(3)
    expect(all.refundAlloc!.length).toBeGreaterThan(0)
    expect(all.ledger!.length).toBeGreaterThan(0)
    expect(chin.orders!.length).toBeGreaterThan(0)
    expect(chin.orders!.length).toBeLessThan(all.orders!.length)
    expect(chin.ledger).toEqual([])
    const [htk] = await owner<{ n: number }[]>`select count(*)::int as n from orders
      where branch_id = ${seed().branchIds.HTK!} and id::text = any(${(await seen(uid('mai'))).orders!})`
    expect(htk!.n).toBe(0)
  })

  it('bị thu hồi vai trò hoặc khoá tài khoản thì không đọc được dòng nào', async () => {
    const id = uid('nhung')
    const none = (r: Rows) => Object.values(r).every((x) => x.length === 0)
    const roles = await owner<{ id: string }[]>`
      select id from user_branch_roles where user_id = ${id} and revoked_at is null`
    const ids = roles.map((r) => r.id)
    try {
      await owner`update user_branch_roles set revoked_at = now() where id = any(${ids}::uuid[])`
      expect(none(await seen(id))).toBe(true)
    } finally {
      await owner`update user_branch_roles set revoked_at = null where id = any(${ids}::uuid[])`
    }
    try {
      await owner`update users set is_active = false where id = ${id}`
      expect(none(await seen(id))).toBe(true)
    } finally {
      await owner`update users set is_active = true where id = ${id}`
    }
    expect((await seen(id)).orders!.length).toBeGreaterThan(0)
  })
})
