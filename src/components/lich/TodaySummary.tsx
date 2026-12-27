// Danh sách lịch hôm nay trên Tổng quan, khi Linh, Nhung xem số Cá nhân. Toàn quán và màn của thợ dùng DueToday (S75).
import { Link } from '@tanstack/react-router'
import { useAppointments } from '~/lib/appointments'
import { toLocalDate } from '~/lib/time'
import { AppointmentRows } from './views'

export function TodaySummary() {
  const today = toLocalDate(new Date())
  const q = useAppointments({ from: today, to: today, filter: 'active' })
  const items = (q.data?.items ?? []).filter((i) => i.status !== 'no_show')
  const reported = items.filter((i) => i.customerCancelReported).length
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
