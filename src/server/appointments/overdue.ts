// Quá giờ (K02, sửa ở S75): quán mở đơn lúc tính tiền nên khách đang ngồi làm vẫn "chưa có đơn". Chỉ coi là quá giờ khi
// đã qua giờ kết thúc hẹn hơn 2 tiếng, hoặc đã qua giờ kết thúc mà quán đóng cửa rồi.
// Việc nền: lịch quá giờ mà chưa có đơn, chưa huỷ → báo một lần cho người có quyền lịch mở rộng.
import { formatIsoDate, toLocalDate, toLocalTime } from '~/lib/time'
import { type Tx, withWorker } from '../db/client'
import { emitSystemEvent } from '../notifications/emit'

/** Điều kiện quá giờ của dòng lịch mang tên `a` trong câu truy vấn. Giờ đóng cửa theo cài đặt và múi giờ cơ sở. */
export const isOverdue = (tx: Tx) => tx`(
  a.end_at < now()
  and (a.end_at < now() - interval '2 hours'
       or now() >= (select ((a.start_at at time zone br.timezone)::date + coalesce(st.close_time, time '21:00'))
                           at time zone br.timezone
                    from branches br left join branch_booking_settings st on st.branch_id = br.id
                    where br.id = a.branch_id)))`

export async function notifyOverdue() {
  return withWorker(async (tx) => {
    // Chỉ xét lịch kết thúc trong 24 giờ qua, để lần đầu chạy không báo dồn lịch cũ.
    const rows = await tx<
      { id: string; branchId: string; customerDisplayName: string; startAt: Date; timezone: string }[]
    >`
      select a.id, a.branch_id, a.customer_display_name, a.start_at, b.timezone
      from appointments a join branches b on b.id = a.branch_id
      where a.status in ('pending', 'confirmed')
        and ${isOverdue(tx)} and a.end_at > now() - interval '24 hours'
        and not exists (select 1 from notification_events e where e.dedupe_key = 'overdue:' || a.id::text)
      order by a.end_at
      limit 100`
    for (const r of rows) {
      const when = `${toLocalTime(r.startAt, r.timezone)} ${formatIsoDate(toLocalDate(r.startAt, r.timezone)).slice(0, 5)}`
      await emitSystemEvent(tx, {
        branchId: r.branchId,
        type: 'appointment.overdue',
        entityType: 'appointment',
        entityId: r.id,
        dedupeKey: `overdue:${r.id}`,
        title: `Lịch ${when} · ${r.customerDisplayName} đã qua giờ`,
        body: 'Chưa đánh dấu Khách đã đến hoặc Khách không đến.',
        pushBody: `Lịch ${when} đã qua giờ, chưa đánh dấu — mở app xử lý.`,
        url: `/lich/${r.id}`,
      })
    }
    return rows.length
  })
}
