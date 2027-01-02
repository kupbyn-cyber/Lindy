// S85 — tự huỷ ngày nghỉ đã duyệt: hiệu lực ngay, chọn từng ngày, báo Linh, Nhung. Cơ sở thử riêng "CS41".
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addDays, addMonths, monthRange, toLocalDate } from '../../src/lib/time'
import { actOnLeave, createLeave, staffOff } from '../../src/server/attendance/leave'
import { checkInWithPhoto } from '../../src/server/attendance/photo'
import { dayBoard, myMonth, myToday } from '../../src/server/attendance/service'
import { closeSql, withUser } from '../../src/server/db/client'
import { AppError, fromDbError } from '../../src/server/http/errors'
import { saveProfile } from '../../src/server/staff/service'
import { rid, type SeedKey, sessionOf } from '../helpers/auth'
import { expectPgError, ownerSql, seed } from '../helpers/db'

const owner = ownerSql()
type S = Awaited<ReturnType<typeof sessionOf>>
const S: Partial<Record<SeedKey, S>> = {}
const today = toLocalDate(new Date())
let cs = ''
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

beforeAll(async () => {
  const [org] = await owner<{ id: string }[]>`select id from organizations limit 1`
  const [b] = await owner<{ id: string }[]>`
    insert into branches (organization_id, code, name, short_label)
    values (${org!.id}, 'CS41', 'Zz cơ sở thử huỷ nghỉ', 'CS41') returning id`
  cs = b!.id
  await owner`insert into branch_booking_settings (branch_id) values (${cs})`
  await owner`insert into payroll_settings (branch_id) values (${cs})`
  for (const [k, role] of [
    ['linh', 'owner'],
    ['nhung', 'manager'],
    ['chin', 'staff_booking_plus'],
    ['trang', 'staff'],
  ] as const) {
    await owner`
      insert into user_branch_roles (user_id, branch_id, role_id, granted_by_label)
      select ${uid(k)}, ${cs}, id, 'test' from roles where code = ${role}`
    S[k] = await sessionOf(k)
  }
  for (const k of ['linh', 'nhung', 'chin', 'trang'] as const)
    await saveProfile(auth('linh'), {
      branchId: cs,
      userId: uid(k),
      startDate: addDays(today, -120),
      endDate: null,
      payMethod: 'cash',
    })
})
afterAll(async () => {
  await owner`update user_branch_roles set revoked_at = now() where branch_id = ${cs}`
  await owner.end()
  await closeSql()
})

/** Đăng ký rồi Nhung duyệt */
async function approved(
  k: SeedKey,
  from: string,
  to = from,
  hours?: [string, string],
): Promise<Awaited<ReturnType<typeof createLeave>>> {
  const l = await createLeave(auth(k), {
    branchId: cs,
    createRequestId: rid(),
    fromDate: from,
    toDate: to,
    reason: 'Về quê',
    startTime: hours?.[0] ?? null,
    endTime: hours?.[1] ?? null,
  })
  if (l.status === 'approved') return l
  await actOnLeave(auth('nhung'), l.id, 'approve', { version: l.version })
  return view(k, l.id)
}
async function view(k: SeedKey, id: string) {
  const [r] = await owner<{ fromDate: string }[]>`select from_date::text from leave_requests where id = ${id}`
  const m = await myMonth(auth(k), { branchId: cs, month: r!.fromDate.slice(0, 7) })
  return m.leaves.find((l) => l.id === id)!
}
const live = (k: SeedKey, from: string, to: string) => owner<
  { fromDate: string; toDate: string; decidedBy: string; splitFrom: string | null }[]
>`
  select from_date::text, to_date::text, decided_by, split_from from leave_requests
  where branch_id = ${cs} and user_id = ${uid(k)} and status = 'approved'
    and from_date <= ${to}::date and to_date >= ${from}::date order by from_date`
const notices = (k: SeedKey, type: string) => owner<{ title: string; body: string }[]>`
  select title, body from notification_recipients
  where branch_id = ${cs} and user_id = ${uid(k)} and type = ${type} order by created_at desc`
const jpeg = () => {
  const b = new Uint8Array(2048).fill(1)
  b.set([0xff, 0xd8, 0xff, 0xe0])
  return b
}

describe('S85 — tự huỷ', () => {
  it('Thợ huỷ ngày nghỉ sắp tới: hiệu lực ngay, không cần lý do, Lịch hết hiện nghỉ, có lịch sử', async () => {
    const d = addDays(today, 5)
    const l = await approved('trang', d)
    expect(l.can.cancel).toBe(true)
    expect((await staffOff(auth('trang'), { branchId: cs, date: d })).off).toHaveLength(1)
    const c = await actOnLeave(auth('trang'), l.id, 'cancel', { version: l.version })
    expect(c).toMatchObject({ status: 'cancelled', can: { cancel: false } })
    expect((await staffOff(auth('trang'), { branchId: cs, date: d })).off).toEqual([])
    const m = await myMonth(auth('trang'), { branchId: cs, month: d.slice(0, 7) })
    expect(m.days.find((x) => x.date === d)?.status).toBe('future')
    const [a] = await owner<{ n: number }[]>`
      select count(*)::int as n from audit_logs where entity_id = ${l.id} and action = 'leave.days_cancelled'`
    expect(a!.n).toBe(1)
    // Xin lại đúng ngày đó được
    const again = await approved('trang', d)
    await actOnLeave(auth('trang'), again.id, 'cancel', { version: again.version })
  })

  it('Linh, Nhung nhận báo xin và huỷ; người xin nhận kết quả; người bấm không tự nhận', async () => {
    for (const k of ['linh', 'nhung'] as const) {
      expect((await notices(k, 'leave.requested'))[0]?.title).toContain('xin nghỉ')
      expect((await notices(k, 'leave.cancelled'))[0]?.title).toContain('không nghỉ nữa')
    }
    expect((await notices('trang', 'leave.result'))[0]?.title).toBe('Đơn nghỉ được duyệt')
    expect(await notices('trang', 'leave.cancelled')).toEqual([])
    expect(await notices('chin', 'leave.requested')).toEqual([])
    // Màn hình khoá không có lý do nghỉ
    const push = await owner<{ pushBody: string }[]>`
      select push_body from notification_events where branch_id = ${cs} and type like 'leave.%'`
    expect(push.some((p) => p.pushBody.includes('Về quê'))).toBe(false)
  })

  it('Đơn 5 ngày, bỏ ngày giữa: còn hai đơn đã duyệt, giữ người duyệt; bảng công đúng từng ngày', async () => {
    const d = (n: number) => addDays(today, 20 + n)
    const l = await approved('trang', d(0), d(4))
    await actOnLeave(auth('trang'), l.id, 'cancel', { version: l.version, days: [d(2)] })
    const left = await live('trang', d(0), d(4))
    expect(left.map((x) => [x.fromDate, x.toDate])).toEqual([
      [d(0), d(1)],
      [d(3), d(4)],
    ])
    for (const x of left) expect(x).toMatchObject({ decidedBy: uid('nhung'), splitFrom: l.id })
    const off = async (x: string) => (await staffOff(auth('nhung'), { branchId: cs, date: x })).off.length
    expect([await off(d(1)), await off(d(2)), await off(d(3))]).toEqual([1, 0, 1])
  })

  it('Đơn đang nghỉ dở: ngày đã qua giữ nguyên, chỉ huỷ được từ hôm nay', async () => {
    const from = addDays(today, -2)
    const to = addDays(today, 1)
    const l = await approved('chin', from, to)
    expect(l.cancelDays).toEqual([today, to])
    expect(
      (await err(actOnLeave(auth('chin'), l.id, 'cancel', { version: l.version, days: [from] }))).status,
    ).toBe(422)
    await expectPgError(
      withUser(
        uid('chin'),
        (tx) => tx`select app.leave_cancel_days(${l.id}, ${l.version}, ${[from]}::date[], 'x')`,
      ),
      '42501',
    )
    await actOnLeave(auth('chin'), l.id, 'cancel', { version: l.version })
    expect((await live('chin', from, to)).map((x) => [x.fromDate, x.toDate])).toEqual([
      [from, addDays(today, -1)],
    ])
  })

  it('Vào ca có ảnh trong ngày nghỉ rồi mới huỷ: công tự duyệt Đi làm', async () => {
    const l = await approved('trang', today)
    const before = await checkInWithPhoto(auth('trang'), cs, jpeg())
    expect(before.day).toMatchObject({ status: 'leave', decided: null })
    await actOnLeave(auth('trang'), l.id, 'cancel', { version: l.version })
    expect((await myToday(auth('trang'), cs)).day).toMatchObject({
      status: 'worked',
      autoApproved: true,
      hasLeave: false,
    })
  })

  it('Huỷ nghỉ hôm nay mà không vào ca: chờ duyệt, không thành ngày công', async () => {
    const l = await approved('chin', today)
    await actOnLeave(auth('chin'), l.id, 'cancel', { version: l.version })
    expect((await myToday(auth('chin'), cs)).day).toMatchObject({ status: 'pending', decided: null })
  })

  it('Nghỉ theo giờ: trước giờ thì tự huỷ, đã tới giờ thì không; Nhung huỷ được, cần lý do', async () => {
    const soon = await approved('trang', addDays(today, 3), undefined, ['10:00', '12:00'])
    await actOnLeave(auth('trang'), soon.id, 'cancel', { version: soon.version })
    const past = await approved('trang', addDays(today, -1), undefined, ['10:00', '12:00'])
    expect(past.can.cancel).toBe(false)
    expect((await err(actOnLeave(auth('trang'), past.id, 'cancel', { version: past.version }))).status).toBe(
      403,
    )
    await expectPgError(
      withUser(
        uid('trang'),
        (tx) =>
          tx`select app.leave_cancel_days(${past.id}, ${past.version}, ${[addDays(today, -1)]}::date[], null)`,
      ),
      '42501',
    )
    expect((await err(actOnLeave(auth('nhung'), past.id, 'cancel', { version: past.version }))).status).toBe(
      422,
    )
    const c = await actOnLeave(auth('nhung'), past.id, 'cancel', { version: past.version, note: 'Có đi làm' })
    expect(c.status).toBe('cancelled')
  })

  it('Nghỉ theo giờ hôm nay, đã qua giờ bắt đầu: không tự huỷ', async () => {
    const l = await approved('chin', addDays(today, 1), undefined, ['10:00', '12:00'])
    // Dời giờ về quá khứ bằng quyền chủ DB, không phụ thuộc lúc chạy test
    await owner`alter table leave_requests disable trigger leave_guard`
    await owner`update leave_requests set from_date = ${today}::date, to_date = ${today}::date, start_time = '00:00'::time + interval '9 hours' where id = ${l.id}`
    await owner`alter table leave_requests enable trigger leave_guard`
    const [t] = await owner<{ late: boolean }[]>`
      select (now() at time zone 'Asia/Ho_Chi_Minh')::time >= '09:00' as late`
    const v = await view('chin', l.id)
    expect(v.can.cancel).toBe(!t!.late)
    await actOnLeave(auth('nhung'), l.id, 'cancel', { version: v.version, note: 'Dọn dữ liệu thử' })
  })
})

describe('S85 — huỷ giúp, quyền, tháng khoá', () => {
  it('Nhung thấy nghỉ đã duyệt từ hôm nay, huỷ giúp cần lý do; người nghỉ được báo', async () => {
    const d = addDays(today, 8)
    const l = await approved('trang', d)
    const board = await dayBoard(auth('nhung'), { branchId: cs })
    const row = board.upcomingLeaves.find((x) => x.id === l.id)!
    expect(row).toMatchObject({ mine: false, can: { cancel: true } })
    expect((await err(actOnLeave(auth('nhung'), l.id, 'cancel', { version: l.version }))).status).toBe(422)
    await actOnLeave(auth('nhung'), l.id, 'cancel', { version: l.version, note: 'Trang báo đi làm' })
    expect((await notices('trang', 'leave.result'))[0]).toMatchObject({
      title: expect.stringContaining('đã huỷ ngày nghỉ của bạn'),
      body: expect.stringContaining('Trang báo đi làm'),
    })
  })

  it('Thợ không huỷ được nghỉ người khác, không lách bằng SQL; bản cũ thì báo tải lại', async () => {
    const d = addDays(today, 9)
    const l = await approved('trang', d)
    expect((await err(actOnLeave(auth('chin'), l.id, 'cancel', { version: l.version }))).status).toBe(404)
    await expectPgError(
      withUser(
        uid('chin'),
        (tx) => tx`select app.leave_cancel_days(${l.id}, ${l.version}, ${[d]}::date[], 'x')`,
      ),
      '42501',
    )
    await expectPgError(
      withUser(uid('trang'), (tx) => tx`update leave_requests set status = 'cancelled' where id = ${l.id}`),
      '42501',
    )
    // Giả đơn "phần còn lại" để tự duyệt: vẫn thành chờ duyệt
    const [fake] = await withUser(
      uid('trang'),
      (tx) => tx<{ status: string; splitFrom: string | null }[]>`
        insert into leave_requests (branch_id, user_id, from_date, to_date, reason, status, create_request_id, split_from)
        values (${cs}, ${uid('trang')}, ${addDays(d, 1)}::date, ${addDays(d, 1)}::date, 'x', 'approved', ${rid()}, ${l.id})
        returning status, split_from`,
    )
    expect(fake).toMatchObject({ status: 'requested', splitFrom: null })
    expect((await err(actOnLeave(auth('trang'), l.id, 'cancel', { version: l.version + 5 }))).status).toBe(
      409,
    )
    await expectPgError(
      withUser(uid('chin'), (tx) => tx`select app.emit_leave_result(${l.id}, 'x', 'x', 'x')`),
      '42501',
    )
  })

  it('Đơn vắt qua tháng đã khoá: ngày tháng khoá giữ nguyên, ngày tháng này vẫn huỷ được', async () => {
    const prev = monthRange(addMonths(today.slice(0, 7), -1))
    const first = addDays(prev.last, 1)
    const l = await approved('nhung', prev.last, first)
    await owner`insert into payroll_periods (branch_id, month, locked_by) values (${cs}, ${prev.first}::date, ${uid('linh')})`
    const v = (await dayBoard(auth('linh'), { branchId: cs })).upcomingLeaves.find((x) => x.id === l.id)
    if (v) expect(v.cancelDays).toEqual([first])
    expect(
      (
        await err(
          actOnLeave(auth('linh'), l.id, 'cancel', { version: l.version, note: 'x', days: [prev.last] }),
        )
      ).status,
    ).toBe(422)
    await actOnLeave(auth('linh'), l.id, 'cancel', { version: l.version, note: 'Có đi làm', days: [first] })
    expect((await live('nhung', prev.last, first)).map((x) => [x.fromDate, x.toDate])).toEqual([
      [prev.last, prev.last],
    ])
  })
})
