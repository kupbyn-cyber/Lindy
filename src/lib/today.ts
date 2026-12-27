// Khách trong ngày chia theo việc cần làm (S75). Quán mở đơn lúc tính tiền, nên khách đã tới giờ mà chưa có đơn là người
// cần để ý nhất: có thể đang ngồi làm, có thể sắp trả tiền. Hàm thuần, dùng cho màn Hôm nay và Tổng quan.
import type { ListItem } from './appointments'

export type TodaySplit = {
  /** Đã tới giờ hẹn, còn khách chưa có đơn; hẹn sớm nhất lên đầu */
  due: ListItem[]
  /** Chưa tới giờ hẹn */
  next: ListItem[]
  /** Đủ đơn, đang làm */
  doing: ListItem[]
  done: ListItem[]
}

/** now: "HH:MM" theo giờ quán. Lịch huỷ và khách không đến bị bỏ ra. */
export function splitToday(items: ListItem[], now: string): TodaySplit {
  const out: TodaySplit = { due: [], next: [], doing: [], done: [] }
  for (const i of items) {
    if (i.status === 'cancelled' || i.status === 'no_show') continue
    if (i.status === 'completed') out.done.push(i)
    // Lịch nhiều khách: một khách có đơn là cả lịch sang Đang làm, khách còn lại vẫn phải thấy
    else if (i.status === 'in_progress' && i.guestsLeft === 0) out.doing.push(i)
    else if (i.startTime <= now) out.due.push(i)
    else out.next.push(i)
  }
  const byStart = (a: ListItem, b: ListItem) =>
    a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime)
  out.due.sort(byStart)
  out.next.sort(byStart)
  return out
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** "quá giờ 40 phút", "quá giờ 1 giờ 10": tính từ giờ kết thúc hẹn; còn trong giờ hẹn thì null. */
export function lateLabel(endTime: string, now: string): string | null {
  const late = minutes(now) - minutes(endTime)
  if (late <= 0) return null
  const h = Math.floor(late / 60)
  const m = late % 60
  return `quá giờ ${h ? `${h} giờ${m ? ` ${m}` : ''}` : `${m} phút`}`
}
