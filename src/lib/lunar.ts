// Ngày âm Việt Nam (S72): tính từ điểm sóc và trung khí theo giờ Việt Nam (UTC+7), không gọi dịch vụ ngoài.
// Tháng âm bắt đầu ở ngày có sóc; tháng 11 chứa Đông chí; năm có 13 tháng thì tháng đầu tiên không có trung khí là tháng
// nhuận. Dùng múi giờ +7 nên có năm lệch lịch Trung Quốc (ví dụ Tết 2030). Chỉ để hiển thị, không dùng tính nghiệp vụ.

export type LunarDate = { day: number; month: number; leap: boolean; year: number }

const RAD = Math.PI / 180
const TZ = 7 / 24
const SYNODIC = 29.530588853

/** Số ngày Julius của một ngày dương "2026-12-25" (lịch Gregory). */
function julianDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000) + 2_440_588
}

/** Ngày (Julius, giờ Việt Nam) chứa điểm sóc thứ k kể từ 1/1/1900. */
function newMoonDay(k: number) {
  const t = k / 1236.85
  const t2 = t * t
  const t3 = t2 * t
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
  jd += 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD)
  const m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3
  const mp = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3
  const f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3
  let c = (0.1734 - 0.000393 * t) * Math.sin(m * RAD) + 0.0021 * Math.sin(2 * m * RAD)
  c -= 0.4068 * Math.sin(mp * RAD) - 0.0161 * Math.sin(2 * mp * RAD) + 0.0004 * Math.sin(3 * mp * RAD)
  c += 0.0104 * Math.sin(2 * f * RAD) - 0.0051 * Math.sin((m + mp) * RAD)
  c -= 0.0074 * Math.sin((m - mp) * RAD) - 0.0004 * Math.sin((2 * f + m) * RAD)
  c -= 0.0004 * Math.sin((2 * f - m) * RAD) + 0.0006 * Math.sin((2 * f + mp) * RAD)
  c += 0.001 * Math.sin((2 * f - mp) * RAD) + 0.0005 * Math.sin((2 * mp + m) * RAD)
  const delta = -0.000278 + 0.000265 * t + 0.000262 * t2
  return Math.floor(jd + c - delta + 0.5 + TZ)
}

/** Trung khí (0–11, mỗi cung 30°) của Mặt Trời lúc 0 giờ Việt Nam ngày Julius `day`; 9 là từ Đông chí. */
function solarTerm(day: number) {
  const t = (day - 0.5 - TZ - 2451545) / 36525
  const t2 = t * t
  const m = 357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2
  const l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2
  let dl = (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(m * RAD)
  dl += (0.019993 - 0.000101 * t) * Math.sin(2 * m * RAD) + 0.00029 * Math.sin(3 * m * RAD)
  const l = (((l0 + dl) % 360) + 360) % 360
  return Math.floor(l / 30)
}

const moonIndex = (day: number) => Math.floor((day - 2415021.076998695) / SYNODIC)

/** Ngày đầu tháng 11 âm (tháng chứa Đông chí) của năm dương `year`. */
function month11(year: number) {
  const k = moonIndex(julianDay(`${year}-12-31`))
  const start = newMoonDay(k)
  return solarTerm(start) >= 9 ? newMoonDay(k - 1) : start
}

/** Vị trí tháng nhuận tính từ tháng 11 âm `a11`: tháng đầu tiên không có trung khí. */
function leapOffset(a11: number) {
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / SYNODIC)
  let last: number
  let i = 1
  let arc = solarTerm(newMoonDay(k + i))
  do {
    last = arc
    i++
    arc = solarTerm(newMoonDay(k + i))
  } while (arc !== last && i < 14)
  return i - 1
}

function convert(iso: string): LunarDate {
  const day = julianDay(iso)
  const k = moonIndex(day)
  let start = newMoonDay(k + 1)
  if (start > day) start = newMoonDay(k)
  const solarYear = Number(iso.slice(0, 4))
  let a11 = month11(solarYear)
  let b11 = a11
  let year: number
  if (a11 >= start) {
    year = solarYear
    a11 = month11(solarYear - 1)
  } else {
    year = solarYear + 1
    b11 = month11(solarYear + 1)
  }
  const diff = Math.floor((start - a11) / 29)
  let month = diff + 11
  let leap = false
  if (b11 - a11 > 365) {
    const at = leapOffset(a11)
    if (diff >= at) {
      month = diff + 10
      leap = diff === at
    }
  }
  if (month > 12) month -= 12
  if (month >= 11 && diff < 4) year -= 1
  return { day: day - start + 1, month, leap, year }
}

const cache = new Map<string, LunarDate>()

/** "2026-12-25" → 17 tháng 11 âm. */
export function toLunar(iso: string): LunarDate {
  let v = cache.get(iso)
  if (!v) {
    v = convert(iso)
    if (cache.size > 2000) cache.clear()
    cache.set(iso, v)
  }
  return v
}

/** Mùng 1 và rằm: tô nổi trên lịch. */
export const isLunarSpecial = (l: LunarDate) => l.day === 1 || l.day === 15

/** Nhãn ngắn dưới ngày dương: "17"; mùng 1 kèm tháng "1/12". */
export const lunarShort = (l: LunarDate) => (l.day === 1 ? `1/${l.month}` : String(l.day))

/** Nhãn dài: "Mùng 1 tháng Chạp", "Rằm tháng 11", "17/11 âm". */
export function lunarLabel(l: LunarDate) {
  const name = l.month === 1 ? 'Giêng' : l.month === 12 ? 'Chạp' : String(l.month)
  const month = `tháng ${name}${l.leap ? ' nhuận' : ''}`
  if (l.day === 1) return `Mùng 1 ${month}`
  if (l.day === 15) return `Rằm ${month}`
  return `${l.day}/${l.month}${l.leap ? ' nhuận' : ''} âm`
}
