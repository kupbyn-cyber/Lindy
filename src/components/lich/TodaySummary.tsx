// Phần lịch trên Tổng quan: thẻ lịch hôm nay (tổng, yêu cầu huỷ) và danh sách lịch hôm nay.
// "Cần xử lý" của lịch nằm trong thẻ Cần xử lý chung của Tổng quan (S14).
import { Link } from '@tanstack/react-router'
import { useAppointments } from '~/lib/appointments'
import { toLocalDate, toLocalTime } from '~/lib/time'
import { AppointmentRows } from './views'

const NEXT_ROWS = 3

/** next: chỉ khách chưa làm trong ngày, tối đa 3 (Tổng quan của Linh, Nhung, S73). Khách đang làm đã có đơn. */
export function TodaySummary(props: { next?: boolean }) {
  const today = toLocalDate(new Date())
  const q = useAppointments({ from: today, to: today, filter: 'active' })
  const items = (q.data?.items ?? []).filter((i) => i.status !== 'no_show')
  const reported = items.filter((i) => i.customerCancelReported).length

  if (props.next) {
    const now = toLocalTime(new Date())
    const left = items.filter(
      (i) => i.status !== 'completed' && i.status !== 'in_progress' && i.endTime > now,
    )
    return (
      <section className="-mx-4 flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2 px-4">
          <h2 className="overline m-0 text-ink-muted">
            Khách sắp tới{q.isLoading ? '' : ` · còn ${left.length}/${items.length} lịch hôm nay`}
          </h2>
          <Link to="/lich" className="lo-tap-text label lo-link -my-3">
            Mở lịch →
          </Link>
        </div>
        {q.isLoading ? (
          <div className="h-[72px]" aria-hidden="true" />
        ) : (
          <AppointmentRows
            items={left.slice(0, NEXT_ROWS)}
            empty={items.length ? 'Hôm nay không còn lịch.' : 'Hôm nay chưa có lịch.'}
          />
        )}
      </section>
    )
  }

  return (
    <section className="-mx-4 flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 px-4">
        <h2 className="overline m-0 text-ink-muted">
          Lịch hôm nay
          {q.isLoading ? '' : ` · ${items.length} lịch${reported ? ` · ${reported} yêu cầu huỷ` : ''}`}
        </h2>
        <Link to="/lich" className="lo-tap-text label lo-link -my-3">
          Mở lịch →
        </Link>
      </div>
      <AppointmentRows items={items} empty="Hôm nay chưa có lịch." />
    </section>
  )
}
