// S76 — khai bù giờ ra ca; S77 — người không phải chấm công. Cơ sở thử riêng "CS39".
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addDays, addMonths, monthRange, toLocalDate, toLocalTime } from '../../src/lib/time'
import { actOnLeave, createLeave } from '../../src/server/attendance/leave'
import {
  attendanceAttention,
  dayBoard,
  declareOut,
  monthSheet,
  myMonth,
  myToday,
} from '../../src/server/attendance/service'
import { closeSql, withUser } from '../../src/server/db/client'
import { AppError, fromDbError } from '../../src/server/http/errors'
import { lockMonth, payrollMonth } from '../../src/server/payroll/service'
import { listPeople, savePolicy, saveProfile } from '../../src/server/staff/service'
import { rid, type SeedKey, sessionOf } from '../helpers/auth'
import { expectPgError, ownerSql, seed } from '../helpers/db'

const owner = ownerSql()
type S = Awaited<ReturnType<typeof sessionOf>>
const S: Partial<Record<SeedKey, S>> = {}
const today = toLocalDate(new Date())
const thisMonth = today.slice(0, 7)
const M = addMonths(thisMonth, -2)
const yesterday = addDays(today, -1)
let cs39 = ''

const auth = (k: SeedKey) => S[k]!.auth
const uid = (k: SeedKey) => seed().users[k]!.id
async function err(p: Promise<unknown>): Promise<AppError> {
  try {
    await p
  } catch (e) {
    if (e instanceof AppError) return e
    const db = fromDbError(e)
    if (db) return db
    throw e
  }
  throw new Error('Mong lỗi nhưng chạy được.')
}

/** Vào ca 9:05 ngày d, không có giờ ra */
const checkedIn = (k: SeedKey, d: string, out: string | null = null) => owner`
  insert into attendance_days (branch_id, user_id, work_date, check_in_at, check_out_at, status, decided_by, decided_at)
  values (${cs39}, ${uid(k)}, ${d}::date, (${d}::date + time '09:05') at time zone 'Asia/Ho_Chi_Minh',
          (${d}::date + ${out}::time) at time zone 'Asia/Ho_Chi_Minh', 'worked', ${uid('linh')}, now())
  on conflict (branch_id, user_id, work_date) do nothing`

beforeAll(async () => {
  const [org] = await owner<{ id: string }[]>`select id from organizations limit 1`
  const [b] = await owner<{ id: string }[]>`
    insert into branches (organization_id, code, name, short_label)
    values (${org!.id}, 'CS39', 'Zz cơ sở thử khai bù', 'CS39') returning id`
  cs39 = b!.id
  await owner`insert into branch_booking_settings (branch_id) values (${cs39})`
  await owner`insert into payroll_settings (branch_id, start_month, draft_day) values (${cs39}, ${`${M}-01`}::date, 1)`
  for (const [k, role] of [
    ['linh', 'owner'],
    ['nhung', 'manager'],
    ['trang', 'staff'],
  ] as const) {
    await owner`
      insert into user_branch_roles (user_id, branch_id, role_id, granted_by_label)
      select ${uid(k)}, ${cs39}, id, 'test' from roles where code = ${role}`
    S[k] = await sessionOf(k)
  }
  for (const k of ['linh', 'trang'] as const) {
    await saveProfile(auth('linh'), {
      branchId: cs39,
      userId: uid(k),
      startDate: `${M}-01`,
      endDate: null,
      payMethod: 'transfer',
    })
    await savePolicy(auth('linh'), {
      branchId: cs39,
      userId: uid(k),
      effectiveMonth: `${M}-01`,
      baseSalary: 3_500_000,
      commissionBps: 2500,
      leaveDays: 3,
      managerKpi: false,
    })
  }
})
afterAll(async () => {
  await owner`update user_branch_roles set revoked_at = now() where branch_id = ${cs39}`
  await owner.end()
  await closeSql()
})

const declare = (k: SeedKey, date: string, time: string) =>
  declareOut(auth(k), { branchId: cs39, date, time })

describe('S76 — khai bù giờ ra ca', () => {
  it('hôm sau nhắc ngày thiếu, khai xong hết nhắc; giờ máy chủ không bị sửa, có lịch sử', async () => {
    await checkedIn('trang', yesterday)
    await checkedIn('trang', addDays(today, -2), '21:03')
    const before = await myToday(auth('trang'), cs39)
    expect(before.missingOut.map((m) => m.date)).toEqual([yesterday])

    const after = await declare('trang', yesterday, '21:10')
    expect(after.missingOut).toEqual([])
    const day = (await myMonth(auth('trang'), { branchId: cs39, month: yesterday.slice(0, 7) })).days.find(
      (d) => d.date === yesterday,
    )!
    expect(day.checkOut).toBeNull()
    expect(toLocalTime(day.declaredOut!)).toBe('21:10')
    expect(day.status).toBe('worked')

    // Khai lại được, mỗi lần một dòng lịch sử
    await declare('trang', yesterday, '20:45')
    const logs = await owner`
      select details from audit_logs where branch_id = ${cs39} and action = 'attendance.out_declared' order by id`
    expect(logs).toHaveLength(2)
    expect(logs[0]!.details.before).toBeNull()
    expect(logs[1]!.details.before).not.toBeNull()
  })

  it('Nhung thấy giờ khai bù của thợ ở Duyệt công', async () => {
    const b = await dayBoard(auth('nhung'), { branchId: cs39, date: yesterday })
    const p = b.people.find((x) => x.userId === uid('trang'))!
    expect(p.checkOut).toBeNull()
    expect(toLocalTime(p.declaredOut!)).toBe('20:45')
  })

  it('chặn: hôm nay, trước giờ vào, chưa vào ca, đã có giờ ra, ngày tương lai', async () => {
    await checkedIn('trang', today)
    expect((await err(declare('trang', today, '21:00'))).message).toMatch(/Hôm nay/)
    expect((await err(declare('trang', addDays(today, 1), '21:00'))).status).toBe(422)
    expect((await err(declare('trang', yesterday, '08:00'))).message).toMatch(/sau giờ vào ca/)
    expect((await err(declare('trang', addDays(today, -2), '21:00'))).message).toMatch(/đã có giờ ra ca/)
    expect((await err(declare('trang', addDays(today, -5), '21:00'))).message).toMatch(/chưa vào ca/)
  })

  it('chỉ khai cho chính mình; không cập nhật thẳng vào bảng được', async () => {
    // Nhung khai cùng ngày: không có dòng công của Nhung nên không đụng dòng của Trang
    expect((await err(declare('nhung', yesterday, '22:00'))).message).toMatch(/chưa vào ca/)
    await expectPgError(
      withUser(
        uid('trang'),
        (tx) => tx`update attendance_days set declared_out_at = now() where branch_id = ${cs39}`,
      ),
      '42501',
    )
  })
})

describe('S77 — Linh không phải chấm công', () => {
  const lineOf = async (month: string) =>
    (await payrollMonth(auth('linh'), { branchId: cs39, month })).lines.find((l) => l.userId === uid('linh'))!

  it('bật cờ: hết ngày treo, tiền lương không đổi một đồng, ngày nghỉ vẫn trừ', async () => {
    const { first, last } = monthRange(M)
    // Trang đủ công cả tháng; Linh nghỉ có phép một ngày, còn lại không vào ca
    await owner`
      insert into attendance_days (branch_id, user_id, work_date, status, decided_by, decided_at)
      select ${cs39}, ${uid('trang')}, g::date, 'worked', ${uid('linh')}, now()
      from generate_series(${first}::date, ${last}::date, interval '1 day') g`
    const leave = await createLeave(auth('linh'), {
      branchId: cs39,
      createRequestId: rid(),
      fromDate: `${M}-10`,
      toDate: `${M}-10`,
      reason: 'Việc nhà',
    })
    if (leave.status === 'requested')
      await actOnLeave(auth('linh'), leave.id, 'approve', { version: leave.version })

    const before = await lineOf(M)
    expect(before.pendingDays).toBeGreaterThan(20)
    expect((await err(lockMonth(auth('linh'), { branchId: cs39, month: M }))).message).toMatch(/chưa duyệt/)

    await owner`
      update staff_profiles set attendance_exempt = true where branch_id = ${cs39} and user_id = ${uid('linh')}`

    const after = await lineOf(M)
    expect(after.pendingDays).toBe(0)
    expect({ ...after, pendingDays: 0 }).toEqual({ ...before, pendingDays: 0 })
    expect(after.absentDays).toBe(1)
  })

  it('không có thẻ Vào ca, không vào danh sách chờ duyệt; bảng công ghi rõ', async () => {
    const t = await myToday(auth('linh'), cs39)
    expect(t).toMatchObject({ exempt: true, canCheckIn: false, missingOut: [] })
    const b = await dayBoard(auth('nhung'), { branchId: cs39, date: yesterday })
    expect(b.people.find((p) => p.userId === uid('linh'))).toMatchObject({ exempt: true, status: 'worked' })
    expect((await myToday(auth('trang'), cs39)).exempt).toBe(false)
    const sheet = await monthSheet(auth('nhung'), { branchId: cs39, month: M })
    expect(sheet.people.find((p) => p.userId === uid('linh'))!.counts.pending).toBe(0)
    const n = await withUser(uid('nhung'), (tx) => attendanceAttention(tx, auth('nhung'), cs39))
    // Còn lại chỉ là ngày của Trang
    expect(n.pendingDays).toBeGreaterThan(0)
  })

  it('khoá được lương; tháng đã khoá thì không khai bù nữa', async () => {
    await checkedIn('trang', `${M}-05`)
    await owner`
      update attendance_days set check_in_at = (${`${M}-05`}::date + time '09:00') at time zone 'Asia/Ho_Chi_Minh'
      where branch_id = ${cs39} and user_id = ${uid('trang')} and work_date = ${`${M}-05`}::date`
    const m = await lockMonth(auth('linh'), { branchId: cs39, month: M })
    expect(m.status).toBe('locked')
    expect((await err(declare('trang', `${M}-05`, '21:00'))).message).toMatch(/đã khoá bảng lương/)
  })

  it('sửa hồ sơ không làm mất cờ', async () => {
    await saveProfile(auth('linh'), {
      branchId: cs39,
      userId: uid('linh'),
      startDate: `${M}-01`,
      endDate: null,
      payMethod: 'cash',
    })
    const p = (await listPeople(auth('linh'), cs39)).people.find((x) => x.userId === uid('linh'))!
    expect(p.profile).toMatchObject({ payMethod: 'cash', attendanceExempt: true })
  })
})
