import { describe, expect, it } from 'vitest'
import { defaultStaffOf, reassignable, sameStaff } from '../../src/lib/line-staff'

const s = (...ids: string[]) => ids.map((userId) => ({ userId }))

describe('S67 — thợ mặc định', () => {
  it('chọn tay trước, rồi người đang lên đơn, không có thì trống', () => {
    expect(defaultStaffOf(['a', 'b'], 'b', 'a')).toEqual(s('b'))
    expect(defaultStaffOf(['a', 'b'], null, 'a')).toEqual(s('a'))
    expect(defaultStaffOf(['a', 'b'], null, 'chu')).toEqual([])
    // Người đã chọn không còn trong danh sách thợ
    expect(defaultStaffOf(['a', 'b'], 'nghi', 'a')).toEqual(s('a'))
  })
  it('chỉ đổi được dòng một thợ khác; dòng chia nhiều thợ, hàng bán, dòng chưa có thợ giữ nguyên', () => {
    const lines = [{ staff: s('a') }, { staff: s('b') }, { staff: s('a', 'c') }, { staff: [] }]
    expect(reassignable(lines, s('b'))).toEqual([0])
    expect(reassignable(lines, [])).toEqual([])
  })
  it('so thợ không kể thứ tự', () => {
    expect(sameStaff(s('a', 'b'), s('b', 'a'))).toBe(true)
    expect(sameStaff(s('a'), [])).toBe(false)
  })
})
