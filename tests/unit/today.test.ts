import { describe, expect, it } from 'vitest'
import type { ListItem } from '../../src/lib/appointments'
import { lateLabel, splitToday } from '../../src/lib/today'

const appt = (id: string, startTime: string, endTime: string, status: ListItem['status'] = 'confirmed') =>
  ({ id, startTime, endTime, status, guestsLeft: status === 'in_progress' ? 0 : 1 }) as ListItem

describe('S75 — khách trong ngày', () => {
  it('20:40: khách hẹn 18:00 chưa có đơn đứng đầu "Tới giờ", dù đã qua giờ kết thúc hẹn', () => {
    const s = splitToday(
      [
        appt('ngoc', '21:00', '22:00'),
        appt('huong', '18:00', '20:00'),
        appt('ha', '19:00', '21:00', 'arrived'),
        appt('dang-lam', '19:30', '21:00', 'in_progress'),
        appt('xong', '10:00', '12:00', 'completed'),
        appt('huy', '18:00', '20:00', 'cancelled'),
        appt('khong-den', '18:00', '20:00', 'no_show'),
      ],
      '20:40',
    )
    expect(s.due.map((i) => i.id)).toEqual(['huong', 'ha'])
    expect(s.next.map((i) => i.id)).toEqual(['ngoc'])
    expect(s.doing.map((i) => i.id)).toEqual(['dang-lam'])
    expect(s.done.map((i) => i.id)).toEqual(['xong'])
  })

  it('nhóm 3 khách mới lên 1 đơn: vẫn nằm ở "Tới giờ" vì còn khách chưa có đơn', () => {
    const nhom = { ...appt('nhom', '18:00', '20:00', 'in_progress'), guestCount: 3, guestsLeft: 2 }
    expect(splitToday([nhom], '18:30').due.map((i) => i.id)).toEqual(['nhom'])
  })

  it('đúng giờ hẹn là đã tới giờ', () => {
    expect(splitToday([appt('a', '18:00', '20:00')], '18:00').due).toHaveLength(1)
    expect(splitToday([appt('a', '18:00', '20:00')], '17:59').next).toHaveLength(1)
  })

  it('nhãn quá giờ tính từ giờ kết thúc hẹn', () => {
    expect(lateLabel('20:00', '19:59')).toBeNull()
    expect(lateLabel('20:00', '20:00')).toBeNull()
    expect(lateLabel('20:00', '20:40')).toBe('quá giờ 40 phút')
    expect(lateLabel('18:00', '20:00')).toBe('quá giờ 2 giờ')
    expect(lateLabel('18:00', '20:05')).toBe('quá giờ 2 giờ 5')
  })
})
