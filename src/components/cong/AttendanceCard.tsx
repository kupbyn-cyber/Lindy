// Thẻ Vào ca / Ra ca trên Tổng quan (Đợt 4A, bước 4.5): ≤ 2 lần chạm. Chưa có hồ sơ nhân viên thì thẻ báo rõ thay vì
// ẩn (S39). Giờ do server ghi; bấm lại giữ giờ đầu tiên. Ra ca hỏi lại vì không sửa được giờ đã ghi.
// Vào ca mở màn chụp ảnh có giờ (S59): có ảnh thì tự duyệt Đi làm.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Button, ConfirmDialog, cx, Note, StatusChip, useToast } from '~/components/ui'
import { api, errorText } from '~/lib/api'
import { useBookingSettings } from '~/lib/appointments'
import { DAY_LABEL, DAY_TONE } from '~/lib/attendance'
import { useCan } from '~/lib/me'
import { LABEL_TONE } from '~/lib/status-tone'
import { formatIsoDate, hhmmToMinutes, minutesOfDay, toLocalTime, weekdayShort } from '~/lib/time'
import type { MyToday } from '~/server/attendance/service'
import { CheckInCamera } from './CheckInCamera'
import { DeclareOutSheet } from './DeclareOutSheet'

function useMyToday() {
  const allowed = useCan()('attendance.own')
  const q = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: () => api<MyToday>('/api/attendance?view=today'),
    enabled: allowed,
  })
  return { allowed, q }
}

/** Nhắc Ra ca từ 30 phút trước giờ đóng cửa (S73) */
const REMIND_BEFORE_MIN = 30

/** Gần hoặc quá giờ đóng cửa mà đã vào ca, chưa ra ca. Giờ hiện tại tính lại mỗi phút. */
export function useCheckOutDue(): boolean {
  const { q } = useMyToday()
  const settings = useBookingSettings()
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(minutesOfDay(new Date()))
    tick()
    const t = setInterval(tick, 60_000)
    return () => clearInterval(t)
  }, [])
  const d = q.data?.day
  const close = settings.data?.closeTime
  if (now == null || !close || q.data?.exempt || !d?.checkIn || d.checkOut || d.status === 'closed')
    return false
  return now >= hhmmToMinutes(close) - REMIND_BEFORE_MIN
}

/** Chưa vào ca hôm nay mà vào được: việc đầu tiên của ngày, để trên cùng màn Hôm nay */
export function useNeedsCheckIn(): boolean {
  const { q } = useMyToday()
  const d = q.data?.day
  return !!q.data?.canCheckIn && !!d && !d.checkIn && !d.hasLeave && d.status !== 'closed'
}

/** due: gần giờ đóng cửa mà chưa ra ca (xem useCheckOutDue) */
export function AttendanceCard(props: { due?: boolean }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { allowed, q } = useMyToday()
  const [confirmOut, setConfirmOut] = useState(false)
  const [camera, setCamera] = useState(false)
  const [declare, setDeclare] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!allowed || !q.data) return null
  if (!q.data.hasProfile) {
    return (
      <section className="lo-card flex flex-col gap-2">
        <span className="overline text-ink-muted">Chấm công hôm nay</span>
        <Note tone="warning">
          Chưa có hồ sơ nhân viên, chưa vào ca được. Báo Linh nhập ở Thêm → Nhân viên.
        </Note>
      </section>
    )
  }
  // S77: không phải chấm công thì không có thẻ này
  if (!q.data.day || q.data.exempt) return null
  const d = q.data.day
  const missing = q.data.missingOut
  const last = missing[0]

  function checkedIn(next: MyToday) {
    qc.setQueryData(['attendance', 'today'], next)
    void qc.invalidateQueries({ queryKey: ['attendance'] })
    const t = next.day?.checkIn
    toast(
      `Đã vào ca${t ? ` lúc ${toLocalTime(t)}` : ''}${next.day?.autoApproved ? ' · đã duyệt Đi làm' : ''}.`,
    )
    setCamera(false)
  }

  async function checkOut() {
    setBusy(true)
    setError(null)
    try {
      const next = await api<MyToday>('/api/attendance/check-out', { body: {} })
      qc.setQueryData(['attendance', 'today'], next)
      void qc.invalidateQueries({ queryKey: ['attendance'] })
      const t = next.day?.checkOut
      toast(`Đã ra ca${t ? ` lúc ${toLocalTime(t)}` : ''}.`)
      setConfirmOut(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={cx('lo-card flex flex-col gap-2', props.due && 'border-warning! bg-warning-soft!')}>
      <div className="flex items-center justify-between gap-2">
        <span className="overline text-ink-muted">Chấm công hôm nay</span>
        <Link to="/lich/cham-cong" className="lo-tap-text label lo-link -my-3">
          Chấm công
        </Link>
      </div>
      {d.status === 'closed' ? (
        <span className="body">Hôm nay quán đóng cửa{d.closedReason ? ` (${d.closedReason})` : ''}.</span>
      ) : (
        <>
          {props.due ? (
            <span className="body-strong">{toLocalTime(new Date())} rồi, bạn chưa ra ca.</span>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className={props.due ? 'body' : 'body-strong'}>
              {d.checkIn
                ? `Vào ca ${toLocalTime(d.checkIn)}${d.checkOut ? ` · Ra ca ${toLocalTime(d.checkOut)}` : ''}`
                : 'Chưa vào ca'}
            </span>
            {d.decided ? <StatusChip tone={DAY_TONE[d.decided]}>{DAY_LABEL[d.decided]}</StatusChip> : null}
            {d.hasLeave && !d.checkIn ? (
              <StatusChip tone={LABEL_TONE.leaveApproved}>Nghỉ đã duyệt</StatusChip>
            ) : null}
          </div>
          {d.hasLeave && d.status === 'leave' ? (
            <span className="caption text-ink-muted">
              Không nghỉ nữa thì huỷ ngày nghỉ ở{' '}
              <Link to="/lich/cham-cong" search={{ tab: 'toi' }} className="lo-link">
                Chấm công
              </Link>
              , công sẽ tự duyệt khi vào ca có ảnh.
            </span>
          ) : null}
          {!d.checkIn && q.data.canCheckIn ? (
            <Button block variant={d.hasLeave ? undefined : 'primary'} onClick={() => setCamera(true)}>
              Vào ca
            </Button>
          ) : null}
          {d.checkIn && !d.checkOut ? (
            <Button
              block
              variant={props.due ? 'primary' : undefined}
              loading={busy}
              onClick={() => setConfirmOut(true)}
            >
              Ra ca
            </Button>
          ) : null}
        </>
      )}
      {/* S76: hôm sau nhắc ngày quên ra ca, khai bù tại chỗ */}
      {last ? (
        <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
          <span className="flex min-w-0 flex-col">
            <span className="body">
              Thiếu ra ca {weekdayShort(last.date)} {formatIsoDate(last.date).slice(0, 5)}
            </span>
            <span className="caption text-ink-muted">
              Vào ca {toLocalTime(last.checkIn)}
              {missing.length > 1 ? ` · còn ${missing.length - 1} ngày khác` : ''}
            </span>
          </span>
          <Button pill onClick={() => setDeclare(true)}>
            Khai bù
          </Button>
        </div>
      ) : null}
      {last && declare ? (
        <DeclareOutSheet
          key={last.date}
          date={last.date}
          checkIn={last.checkIn}
          onClose={() => setDeclare(false)}
        />
      ) : null}
      {error && !confirmOut ? <Note tone="danger">{error}</Note> : null}
      {camera ? <CheckInCamera onDone={checkedIn} onClose={() => setCamera(false)} /> : null}
      <ConfirmDialog
        open={confirmOut}
        title="Ra ca bây giờ?"
        confirmLabel="Ra ca"
        busy={busy}
        onConfirm={() => void checkOut()}
        onCancel={() => setConfirmOut(false)}
      >
        <p className="body m-0 text-ink-muted">Giờ ra ca ghi một lần, không sửa lại được.</p>
        {error ? <Note tone="danger">{error}</Note> : null}
      </ConfirmDialog>
    </section>
  )
}
