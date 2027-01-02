// Đăng ký nghỉ (Đợt 4A, bước 4.6; PRD §8, Q27, Q28). Mọi người đăng ký; Nhung, Linh duyệt / từ chối; Nhung, Linh
// đăng ký cho mình thì duyệt luôn, có audit. Người đăng ký huỷ được khi chưa duyệt; đơn đã duyệt thì tự huỷ từng ngày từ
// hôm nay, có hiệu lực ngay; Nhung, Linh huỷ giúp được, có lý do (S85).
// Trigger leave_guard trong DB kiểm lại cùng luật, trùng ngày, tháng đã khoá.
import { cancelNeedsNote } from '~/lib/attendance'
import { formatIsoDate, isIsoDate, weekdayShort } from '~/lib/time'
import type { Auth } from '../auth/context'
import { hasPerm, requireBranch } from '../auth/context'
import { type Tx, withUser } from '../db/client'
import { conflict, forbidden, invalid, notFound } from '../http/errors'
import { emitEvent, emitLeaveResult } from '../notifications/emit'
import { LEAVE_SELECT, type LeaveView, leaveView } from './service'

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s)

/**
 * Người nghỉ ngày `date` cho đầu màn Lịch (S32): ai xem được lịch cơ sở đều đọc được để chủ động sắp lịch. Chỉ tên và
 * đã duyệt / chờ duyệt (hàm DB app.staff_off_on kiểm quyền lại, không trả lý do).
 */
export async function staffOff(auth: Auth, input: { branchId?: string; date: string }) {
  const branch = requireBranch(auth, input.branchId)
  if (!hasPerm(auth, branch.id, 'appointments.read_branch')) throw forbidden('Không có quyền xem lịch.')
  if (!isIsoDate(input.date)) throw invalid('Ngày không hợp lệ.')
  const rows = await withUser(
    auth.userId,
    (tx) => tx<
      {
        displayName: string
        status: 'approved' | 'requested'
        startTime: string | null
        endTime: string | null
      }[]
    >`
      select display_name, status, start_time, end_time from app.staff_off_hours_on(${branch.id}::uuid, ${input.date}::date)
      order by display_name`,
  )
  const label = (r: (typeof rows)[number]) =>
    r.startTime ? `${r.displayName} (${r.startTime}–${r.endTime})` : r.displayName
  return {
    date: input.date,
    off: rows.filter((r) => r.status === 'approved').map(label),
    pending: rows.filter((r) => r.status === 'requested').map(label),
  }
}

type Row = Parameters<typeof leaveView>[1]

const LEAVE_URL = '/lich/cham-cong'
const dayText = (d: string) => `${weekdayShort(d)} ${formatIsoDate(d).slice(0, 5)}`
/** "T2 05/01", "T2 05/01 đến T4 07/01", "T2 05/01 (13:00–15:00)" */
function spanText(l: { fromDate: string; toDate: string; startTime: string | null; endTime: string | null }) {
  const hours = l.startTime ? ` (${l.startTime}–${l.endTime})` : ''
  return `${dayText(l.fromDate)}${l.toDate !== l.fromDate ? ` đến ${dayText(l.toDate)}` : ''}${hours}`
}
/** Ngày huỷ không nhất thiết liền nhau: đủ cả đơn thì ghi khoảng, không thì liệt kê */
const daysText = (l: Row, days: string[]) =>
  l.startTime || days.length === 1 + Math.round((Date.parse(l.toDate) - Date.parse(l.fromDate)) / 86_400_000)
    ? spanText(l)
    : days.length > 5
      ? `${days.length} ngày từ ${dayText(days[0]!)}`
      : days.map(dayText).join(', ')

export async function createLeave(
  auth: Auth,
  input: {
    branchId?: string
    createRequestId: string
    fromDate: string
    toDate: string
    reason: string
    startTime?: string | null
    endTime?: string | null
  },
): Promise<LeaveView> {
  const branch = requireBranch(auth, input.branchId)
  if (!hasPerm(auth, branch.id, 'attendance.own')) throw forbidden('Không có quyền đăng ký nghỉ.')
  const { startTime, endTime } = input
  if (startTime != null || endTime != null) {
    const validTime = (v: string | null | undefined): v is string =>
      !!v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
    if (
      !validTime(startTime) ||
      !validTime(endTime) ||
      input.fromDate !== input.toDate ||
      startTime < '09:00' ||
      endTime > '21:00' ||
      endTime <= startTime
    )
      throw invalid('Chọn khoảng nghỉ trong cùng ngày, từ 09:00 đến 21:00, giờ kết thúc sau giờ bắt đầu.')
  }
  if (!isIsoDate(input.fromDate) || !isIsoDate(input.toDate)) throw invalid('Ngày nghỉ không hợp lệ.')
  if (input.toDate < input.fromDate) throw invalid('Đến ngày phải từ ngày bắt đầu trở đi.')
  return withUser(auth.userId, async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into leave_requests (branch_id, user_id, from_date, to_date, reason, create_request_id, start_time, end_time)
      values (${branch.id}, ${auth.userId}, ${input.fromDate}::date, ${input.toDate}::date, ${input.reason.trim()},
              ${input.createRequestId}, ${startTime ?? null}::time, ${endTime ?? null}::time)
      on conflict (user_id, create_request_id) do nothing
      returning id`
    // Bấm hai lần cùng mã: trả đơn đã lưu
    const id =
      row?.id ??
      (
        await tx<{ id: string }[]>`
          select id from leave_requests where user_id = ${auth.userId} and create_request_id = ${input.createRequestId}`
      )[0]?.id
    if (!id) throw invalid('Không lưu được đơn nghỉ. Tải lại trang.')
    const [r] = await tx<Row[]>`${LEAVE_SELECT(tx)} where l.id = ${id}`
    if (
      !row &&
      r &&
      (r.branchId !== branch.id ||
        r.fromDate !== input.fromDate ||
        r.toDate !== input.toDate ||
        r.startTime !== (startTime ?? null) ||
        r.endTime !== (endTime ?? null) ||
        r.reason !== input.reason.trim())
    )
      throw invalid('Mã yêu cầu đã dùng cho đơn nghỉ khác. Tải lại trang.')
    if (row && r) {
      const approved = r.status === 'approved'
      await emitEvent(tx, {
        branchId: branch.id,
        type: 'leave.requested',
        entityType: 'leave_request',
        entityId: r.id,
        title: approved ? `${auth.displayName} đăng ký nghỉ` : `${auth.displayName} xin nghỉ, chờ duyệt`,
        body: `${spanText(r)} · ${r.reason}`,
        // Màn hình khoá: không ghi lý do nghỉ
        pushBody: `${auth.displayName} ${approved ? 'đăng ký' : 'xin'} nghỉ ${spanText(r)}.`,
        url: approved ? LEAVE_URL : `${LEAVE_URL}?tab=duyet`,
      })
    }
    return leaveView(auth, r!)
  })
}

export type LeaveAction = 'approve' | 'reject' | 'cancel'

const TARGET: Record<LeaveAction, Row['status']> = {
  approve: 'approved',
  reject: 'rejected',
  cancel: 'cancelled',
}

export async function actOnLeave(
  auth: Auth,
  id: string,
  action: LeaveAction,
  input: { version: number; note?: string | null; days?: string[] },
): Promise<LeaveView> {
  if (!isUuid(id)) throw notFound('Không tìm thấy đơn nghỉ.')
  return withUser(auth.userId, async (tx) => {
    const [l] = await tx<Row[]>`${LEAVE_SELECT(tx)} where l.id = ${id} for update of l`
    if (!l) throw notFound('Không tìm thấy đơn nghỉ.')
    const v = leaveView(auth, l)
    const target = TARGET[action]
    // Bấm hai lần: đã ở trạng thái đích thì trả luôn
    if (l.status === target) return v
    if (!v.can[action]) {
      throw forbidden(
        action === 'cancel' && l.status === 'approved'
          ? 'Ngày nghỉ này không tự huỷ được nữa. Báo Nhung hoặc Linh.'
          : action === 'cancel'
            ? 'Chỉ người đăng ký hoặc Nhung, Linh huỷ được đơn nghỉ.'
            : 'Chỉ Nhung, Linh duyệt ngày nghỉ.',
      )
    }
    if (l.version !== input.version)
      throw conflict('Đơn nghỉ vừa được người khác cập nhật. Xem bản mới nhất rồi thao tác lại.', v)
    const note = input.note?.trim() || null
    if (action === 'reject' && !note) throw invalid('Cần ghi lý do từ chối.')
    if (action === 'cancel' && l.status === 'approved') {
      await cancelApproved(tx, auth, l, v, { days: input.days, note })
      const [r] = await tx<Row[]>`${LEAVE_SELECT(tx)} where l.id = ${id}`
      return leaveView(auth, r!)
    }
    await tx`
      update leave_requests set status = ${target}, decide_note = ${note ?? l.decideNote}
      where id = ${id} and version = ${input.version}`
    const [r] = await tx<Row[]>`${LEAVE_SELECT(tx)} where l.id = ${id}`
    if (action !== 'cancel') {
      const result = action === 'approve' ? 'được duyệt' : 'bị từ chối'
      await emitLeaveResult(tx, {
        leaveId: id,
        title: `Đơn nghỉ ${result}`,
        body: `${spanText(l)}${note ? ` · ${note}` : ''}`,
        pushBody: `Đơn nghỉ ${spanText(l)} ${result}.`,
      })
    }
    return leaveView(auth, r!)
  })
}

/** Huỷ bớt hoặc huỷ hết ngày của đơn đã duyệt; DB kiểm lại quyền, ngày, tháng khoá (S85). */
async function cancelApproved(
  tx: Tx,
  auth: Auth,
  l: Row,
  v: LeaveView,
  input: { days?: string[]; note: string | null },
) {
  const days = input.days ? [...new Set(input.days)].sort() : v.cancelDays
  if (!days.length) throw invalid('Chọn ngày không nghỉ nữa.')
  if (days.some((d) => !v.cancelDays.includes(d)))
    throw invalid('Có ngày không huỷ được: đã qua, đã khoá lương hoặc không nằm trong đơn nghỉ.')
  if (!input.note && cancelNeedsNote(v, days)) throw invalid('Cần ghi lý do huỷ ngày nghỉ đã duyệt.')
  await tx`select app.leave_cancel_days(${l.id}::uuid, ${l.version}, ${days}::date[], ${input.note})`
  const text = daysText(l, days)
  const note = input.note ? ` · ${input.note}` : ''
  if (v.mine)
    await emitEvent(tx, {
      branchId: l.branchId,
      type: 'leave.cancelled',
      entityType: 'leave_request',
      entityId: l.id,
      title: `${auth.displayName} không nghỉ nữa`,
      body: `${text}${note}`,
      pushBody: `${auth.displayName} không nghỉ ${text} nữa.`,
      url: LEAVE_URL,
    })
  else
    await emitLeaveResult(tx, {
      leaveId: l.id,
      title: `${auth.displayName} đã huỷ ngày nghỉ của bạn`,
      body: `${text}${note}`,
      pushBody: `Ngày nghỉ ${text} của bạn đã được huỷ.`,
    })
}
