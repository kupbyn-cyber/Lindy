// Thẻ đầu màn Lịch, kiểu xem Ngày (S32): ngày, ngày âm (S72) và số lịch; người nghỉ ngày đó nổi bật (đã duyệt, chờ duyệt) để các bạn
// chủ động sắp lịch; Cần xử lý (Linh, Nhung, Chin, chỉ hôm nay). Không còn dòng hướng dẫn thao tác.
import { useQuery } from '@tanstack/react-query'
import { UserX } from 'lucide-react'
import { api } from '~/lib/api'
import { lunarLabel, toLunar } from '~/lib/lunar'
import { weekdayLong } from '~/lib/time'
import type { staffOff } from '~/server/attendance/leave'
import { AttentionPanel } from './AttentionPanel'

type Off = Awaited<ReturnType<typeof staffOff>>

export function DayHeader(props: { date: string; count: number | null; showAttention: boolean }) {
  const q = useQuery({
    queryKey: ['appointments', 'off', props.date],
    queryFn: () => api<Off>(`/api/appointments/off?date=${props.date}`),
  })
  const lunar = toLunar(props.date)
  const off = q.data?.off ?? []
  const pending = q.data?.pending ?? []
  return (
    <section className="flex flex-col gap-2 px-4 empty:hidden">
      <p className="caption m-0 flex items-baseline justify-between gap-2 px-1 text-ink-muted">
        <span>
          {weekdayLong(props.date)}, {lunarLabel(lunar)}
        </span>
        <span>{props.count == null ? 'Đang tải…' : `${props.count} lịch`}</span>
      </p>
      {/* Không ai nghỉ thì không hiện dòng nào (S46) */}
      {off.length || pending.length ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] bg-warning-soft px-3 py-2 text-warning">
          <UserX size={18} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0" />
          <div className="flex min-w-0 flex-col">
            {off.length ? <span className="body-strong break-words">Nghỉ: {off.join(', ')}</span> : null}
            {pending.length ? (
              <span className={off.length ? 'caption break-words' : 'body-strong break-words'}>
                {pending.join(', ')} xin nghỉ, chờ duyệt
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      {props.showAttention ? <AttentionPanel compact /> : null}
    </section>
  )
}
