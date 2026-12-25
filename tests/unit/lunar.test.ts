// S72: ngày âm Việt Nam (UTC+7). Mốc Tết lấy theo lịch Việt Nam; năm 2030 lệch lịch Trung Quốc một ngày.
import { describe, expect, it } from 'vitest'
import { isLunarSpecial, lunarLabel, lunarShort, toLunar } from '../../src/lib/lunar'
import { addDays } from '../../src/lib/time'

const show = (iso: string) => lunarLabel(toLunar(iso))

describe('Ngày âm', () => {
  it('mùng 1 Tết các năm 2025–2031', () => {
    for (const d of [
      '2025-01-29',
      '2026-02-17',
      '2027-02-06',
      '2028-01-26',
      '2029-02-13',
      '2030-02-02',
      '2031-01-23',
    ])
      expect(`${d} ${show(d)}`).toBe(`${d} Mùng 1 tháng Giêng`)
  })

  it('ngày thường, mùng 1, rằm; nhãn ngắn dưới ngày dương', () => {
    expect(show('2026-12-25')).toBe('17/11 âm')
    expect(show('2026-12-23')).toBe('Rằm tháng 11')
    expect(show('2027-01-08')).toBe('Mùng 1 tháng Chạp')
    expect(lunarShort(toLunar('2027-01-08'))).toBe('1/12')
    expect(lunarShort(toLunar('2026-12-25'))).toBe('17')
    expect(isLunarSpecial(toLunar('2026-12-23'))).toBe(true)
    expect(isLunarSpecial(toLunar('2026-12-25'))).toBe(false)
  })

  it('tháng nhuận: 2025 nhuận tháng 6, 2028 nhuận tháng 5', () => {
    expect(show('2025-06-25')).toBe('Mùng 1 tháng 6')
    expect(show('2025-07-25')).toBe('Mùng 1 tháng 6 nhuận')
    expect(toLunar('2025-08-23')).toMatchObject({ day: 1, month: 7, leap: false })
    expect(toLunar('2028-06-23')).toMatchObject({ day: 1, month: 5, leap: true })
  })

  it('liền mạch 2024–2040: ngày sau là ngày trước cộng 1 hoặc mùng 1, tháng 29–30 ngày', () => {
    let prev = toLunar('2024-01-01')
    for (let d = '2024-01-02'; d < '2041-01-01'; d = addDays(d, 1)) {
      const l = toLunar(d)
      if (l.day === 1) expect([29, 30]).toContain(prev.day)
      else expect(l.day).toBe(prev.day + 1)
      prev = l
    }
  })
})
