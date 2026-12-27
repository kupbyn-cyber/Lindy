// Khách hôm nay theo việc (S75): "Tới giờ, chưa lên đơn" ở đầu, mỗi khách một nút Lên đơn; rồi khách sắp tới. Dùng ở màn
// Hôm nay của thợ và Tổng quan của Linh, Nhung. Khách đang làm mà đã có đơn nằm ở Đơn hàng, không lặp ở đây.
import { useEffect, useState } from 'react'
import { Button, Cell, Note, Section, StatusChip } from '~/components/ui'
import { type ListItem, useAppointments } from '~/lib/appointments'
import { useCreateOrder } from '~/lib/create-order'
import { useCan } from '~/lib/me'
import { LABEL_TONE } from '~/lib/status-tone'
import { toLocalDate, toLocalTime } from '~/lib/time'
import { lateLabel, splitToday } from '~/lib/today'

const NEXT_ROWS = 3

/** Giờ quán "HH:MM", tính lại mỗi nửa phút: khách tới giờ thì tự nhảy lên nhóm trên */
function useClock() {
  const [now, setNow] = useState(() => toLocalTime(new Date()))
  useEffect(() => {
    const t = setInterval(() => setNow(toLocalTime(new Date())), 30_000)
    return () => clearInterval(t)
  }, [])
  return now
}

const detail = (i: ListItem) =>
  [
    i.serviceSummary,
    i.guestCount > 1
      ? i.guestsLeft < i.guestCount
        ? `còn ${i.guestsLeft}/${i.guestCount} khách chưa có đơn`
        : `${i.guestCount} khách`
      : null,
  ].filter(Boolean)

export function DueToday() {
  const today = toLocalDate(new Date())
  const now = useClock()
  const can = useCan()
  const q = useAppointments({ from: today, to: today, filter: 'active' })
  const { create, busyId, error } = useCreateOrder()
  const canOrder = can('appointments.create_order') && can('order.create_draft')
  if (q.isPending) return <div className="lo-group h-[140px]" aria-hidden="true" />
  if (q.isError && !q.data)
    return (
      <Note tone="danger">
        Không tải được lịch hôm nay.{' '}
        <button type="button" className="lo-link" onClick={() => void q.refetch()}>
          Thử lại
        </button>
      </Note>
    )
  const { due, next, done } = splitToday(q.data?.items ?? [], now)
  const guests = due.reduce((a, i) => a + i.guestsLeft, 0)

  return (
    <>
      {due.length ? (
        <Section title="Tới giờ, chưa lên đơn" side={`${guests} khách`}>
          {due.map((i, k) => {
            const late = lateLabel(i.endTime, now)
            const text = [...detail(i), late].filter(Boolean).join(', ')
            return (
              <Cell
                key={i.id}
                to="/lich/$id"
                params={{ id: i.id }}
                lead={i.startTime}
                title={i.name}
                sub={text || undefined}
                subTone={late ? 'warning' : undefined}
                action={
                  i.customerCancelReported ? (
                    <StatusChip tone={LABEL_TONE.cancelRequested}>Yêu cầu huỷ</StatusChip>
                  ) : canOrder ? (
                    <Button
                      pill
                      variant={k === 0 ? 'primary' : 'secondary'}
                      loading={busyId === i.id}
                      disabled={!!busyId && busyId !== i.id}
                      aria-label={`Lên đơn cho ${i.name}`}
                      onClick={() => void create(i)}
                    >
                      Lên đơn
                    </Button>
                  ) : undefined
                }
              />
            )
          })}
        </Section>
      ) : null}
      {error ? <Note tone="danger">{error}</Note> : null}
      <Section
        title={next.length ? 'Sắp tới' : undefined}
        side={next.length > NEXT_ROWS ? `${next.length} lịch` : undefined}
      >
        {next.slice(0, NEXT_ROWS).map((i) => (
          <Cell
            key={i.id}
            to="/lich/$id"
            params={{ id: i.id }}
            lead={i.startTime}
            title={i.name}
            sub={detail(i).join(', ') || undefined}
          />
        ))}
        {next.length === 0 ? (
          <Cell
            title={due.length || done.length ? 'Hôm nay không còn khách hẹn' : 'Hôm nay chưa có lịch'}
            to="/lich"
          />
        ) : null}
        {next.length > NEXT_ROWS ? (
          <Cell title="Xem cả ngày" side={String(next.length - NEXT_ROWS)} to="/lich" />
        ) : null}
        {done.length ? <Cell title="Đã xong" side={String(done.length)} to="/lich" /> : null}
      </Section>
    </>
  )
}
