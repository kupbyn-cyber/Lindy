// Migration 0041 — đối chiếu luật đọc RLS viết lại cho 18 bảng nóng với quyền gốc (app.has_perm, app.has_branch,
// app.attendance_reader, app.payroll_reader, app.advance_reader, app.expense_reader) cho Chủ, Quản lý, thợ lịch,
// thợ thường, người cơ sở khác, người bị thu hồi vai trò và tài khoản bị khoá.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toLocalDate } from '../../src/lib/time'
import { closeSql, withUser } from '../../src/server/db/client'
import { rid, type SeedKey, sessionOf } from '../helpers/auth'
import { ownerSql, seed } from '../helpers/db'

const owner = ownerSql()
const KEYS = ['linh', 'nhung', 'chin', 'trang', 'mai'] as const
const S: Partial<Record<SeedKey, Awaited<ReturnType<typeof sessionOf>>>> = {}
const uid = (k: SeedKey) => seed().users[k]!.id
const today = toLocalDate(new Date())
const monthStart = `${today.slice(0, 8)}01`

beforeAll(async () => {
  for (const k of KEYS) S[k] = await sessionOf(k)
  const htk = seed().branchIds.HTK!
  const cs2 = seed().branchIds.CS2!
  const trangId = uid('trang')
  const chinId = uid('chin')
  const maiId = uid('mai')

  // Tạo dữ liệu tối thiểu cho các bảng chưa có dữ liệu từ seed mặc định
  await owner`
    insert into staff_profiles (branch_id, user_id, start_date, pay_method)
    values (${htk}, ${trangId}, ${monthStart}::date, 'cash'),
           (${htk}, ${chinId}, ${monthStart}::date, 'transfer'),
           (${cs2}, ${maiId}, ${monthStart}::date, 'cash')
    on conflict (branch_id, user_id) do nothing`
  await owner`
    insert into staff_policy_versions (branch_id, user_id, effective_month, base_salary, commission_bps, leave_days, updated_by)
    values (${htk}, ${trangId}, ${monthStart}::date, 4000000, 1000, 2, ${uid('linh')}),
           (${htk}, ${chinId}, ${monthStart}::date, 4500000, 1500, 2, ${uid('linh')})
    on conflict do nothing`
  await owner`
    insert into leave_requests (branch_id, user_id, from_date, to_date, reason, create_request_id)
    values (${htk}, ${trangId}, ${today}::date, ${today}::date, 'RLS test', ${rid()})
    on conflict do nothing`
  await owner`
    insert into employee_advances (branch_id, user_id, amount, reason, request_month, payroll_month, create_request_id)
    values (${htk}, ${trangId}, 200000, 'RLS test', ${monthStart}::date, ${monthStart}::date, ${rid()})
    on conflict do nothing`
  await owner`
    insert into expense_requests (branch_id, requested_by, category_code, amount, note, create_request_id)
    values (${htk}, ${trangId}, 'supplies', 50000, 'RLS test', ${rid()})
    on conflict do nothing`
  await owner`
    insert into attendance_days (branch_id, user_id, work_date, check_in_at)
    values (${htk}, ${trangId}, ${today}::date, now())
    on conflict (branch_id, user_id, work_date) do nothing`
})
afterAll(async () => {
  await owner.end()
  await closeSql()
})

type Rows = Record<string, string[]>

const seen = (userId: string) =>
  withUser(userId, async (tx) => {
    const [r] = await tx<{ data: Rows }[]>`select json_build_object(
      'appointments', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from appointments x),
      'deposits', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from appointment_deposits x),
      'staffProfiles', (select coalesce(json_agg(x.user_id::text || ':' || x.branch_id::text order by x.user_id::text), '[]') from staff_profiles x),
      'attendance', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from attendance_days x),
      'attendancePhotos', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from attendance_photos x),
      'leaves', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from leave_requests x),
      'staffPolicy', (select coalesce(json_agg(x.user_id::text || ':' || x.branch_id::text || ':' || x.effective_month::text order by x.user_id::text, x.effective_month::text), '[]') from staff_policy_versions x),
      'payrollRev', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_revenue_entries x),
      'payrollAdj', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_adjustments x),
      'payrollLines', (select coalesce(json_agg(x.branch_id::text || ':' || x.user_id::text || ':' || x.month::text order by x.user_id::text), '[]') from payroll_lines x),
      'payrollPayouts', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_payouts x),
      'advances', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from employee_advances x),
      'expenses', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from expense_requests x),
      'vouchers', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_vouchers x),
      'transfers', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_transfers x),
      'reconciliations', (select coalesce(json_agg(x.entry_id::text order by x.entry_id::text), '[]') from money_ledger_reconciliations x),
      'dayCloses', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_day_closes x),
      'recipients', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from notification_recipients x)) as data`
    return r!.data
  })

const expected = (userId: string) =>
  owner.begin(async (tx) => {
    await tx`select set_config('app.user_id', ${userId}, true)`
    const [r] = await tx<{ data: Rows }[]>`select json_build_object(
      'appointments', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from appointments x where app.has_perm(x.branch_id, 'appointments.read_branch')),
      'deposits', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from appointment_deposits x where app.has_perm(x.branch_id, 'appointments.read_branch')),
      'staffProfiles', (select coalesce(json_agg(x.user_id::text || ':' || x.branch_id::text order by x.user_id::text), '[]') from staff_profiles x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.attendance_reader(x.branch_id))),
      'attendance', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from attendance_days x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.attendance_reader(x.branch_id))),
      'attendancePhotos', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from attendance_photos x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.attendance_reader(x.branch_id))),
      'leaves', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from leave_requests x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.attendance_reader(x.branch_id))),
      'staffPolicy', (select coalesce(json_agg(x.user_id::text || ':' || x.branch_id::text || ':' || x.effective_month::text order by x.user_id::text, x.effective_month::text), '[]') from staff_policy_versions x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.has_perm(x.branch_id, 'payroll.read_all_branch'))),
      'payrollRev', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_revenue_entries x where app.payroll_reader(x.branch_id, x.staff_user_id) or (x.staff_user_id is null and app.has_perm(x.branch_id, 'payroll.read_all_branch'))),
      'payrollAdj', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_adjustments x where app.payroll_reader(x.branch_id, x.user_id)),
      'payrollLines', (select coalesce(json_agg(x.branch_id::text || ':' || x.user_id::text || ':' || x.month::text order by x.user_id::text), '[]') from payroll_lines x where app.payroll_reader(x.branch_id, x.user_id)),
      'payrollPayouts', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from payroll_payouts x where app.payroll_reader(x.branch_id, x.user_id)),
      'advances', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from employee_advances x where app.has_branch(x.branch_id) and (x.user_id = app.uid() or app.advance_reader(x.branch_id))),
      'expenses', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from expense_requests x where app.has_branch(x.branch_id) and (app.expense_reader(x.branch_id) or x.requested_by = app.uid())),
      'vouchers', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_vouchers x where app.has_perm(x.branch_id, 'money_accounts.read_balance')),
      'transfers', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_transfers x where app.has_perm(x.branch_id, 'money_accounts.read_balance')),
      'reconciliations', (select coalesce(json_agg(x.entry_id::text order by x.entry_id::text), '[]') from money_ledger_reconciliations x where app.has_perm(x.branch_id, 'money_accounts.read_balance')),
      'dayCloses', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from cash_day_closes x where app.has_perm(x.branch_id, 'money_accounts.read_balance')),
      'recipients', (select coalesce(json_agg(x.id::text order by x.id::text), '[]') from notification_recipients x where x.user_id = app.uid() and app.has_branch(x.branch_id))) as data`
    return r!.data
  })

describe('0041 — luật đọc nhanh cho 18 bảng nóng không đổi ai thấy gì', () => {
  it.each(KEYS)('%s thấy đúng các dòng theo quyền gốc', async (k) => {
    expect(await seen(uid(k))).toEqual(await expected(uid(k)))
  })

  it('bị thu hồi vai trò hoặc khoá tài khoản thì không đọc được dòng nào', async () => {
    const id = uid('trang')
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
    expect((await seen(id)).staffPolicy!.length).toBeGreaterThan(0)
  })
})
