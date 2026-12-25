import { describe, expect, it } from 'vitest'
import { amountSteps, isExtraCategory } from '../../src/lib/extras'
import { pickPopular } from '../../src/lib/popular'

const s = (id: string, category = 'Cơ bản', isRetail = false) => ({
  key: `s:${id}`,
  kind: 'service' as const,
  category,
  isRetail,
})
const c = (id: string) => ({ key: `c:${id}`, kind: 'combo' as const, category: 'Combo' })
const services = Array.from({ length: 12 }, (_, i) => s(`${i + 1}`))
const menu = [
  ...services,
  s('kim', 'Sản phẩm', true),
  s('da', 'làm  THÊM'),
  c('99'),
  c('139'),
  c('179'),
  c('199'),
]
const keys = (xs: { key: string }[]) => xs.map((x) => x.key)

describe('S67 — chọn món Hay dùng', () => {
  it('chưa có số liệu: combo trước, rồi dịch vụ theo danh mục', () => {
    expect(keys(pickPopular(menu, []))).toEqual([
      'c:99',
      'c:139',
      'c:179',
      'c:199',
      's:1',
      's:2',
      's:3',
      's:4',
    ])
  })

  it('theo thứ tự hay dùng, bỏ hàng bán, nhóm Làm thêm, món không còn trong danh mục', () => {
    const top = keys(pickPopular(menu, ['c:139', 's:9', 's:kim', 's:da', 's:cu', 'c:99', 's:3']))
    expect(top.slice(0, 4)).toEqual(['c:139', 's:9', 'c:99', 's:3'])
    expect(top).toHaveLength(8)
    expect(top).not.toContain('s:kim')
    expect(top).not.toContain('s:da')
  })

  it('8 món hay dùng toàn dịch vụ lẻ vẫn còn 2 combo', () => {
    const top = keys(pickPopular(menu, ['s:1', 's:2', 's:3', 's:4', 's:5', 's:6', 's:7', 's:8', 'c:139']))
    expect(top).toEqual(['s:1', 's:2', 's:3', 's:4', 's:5', 's:6', 'c:139', 'c:99'])
  })

  it('danh mục ít món, không combo', () => {
    expect(keys(pickPopular([s('1'), s('2')], ['s:2']))).toEqual(['s:2', 's:1'])
  })
})

describe('S68 — mức tiền chạm nhanh', () => {
  it('luôn có giá thấp nhất, cao nhất; không quá 7 mức', () => {
    expect(amountSteps(4000, 8000)).toEqual([4000, 5000, 7000, 8000])
    expect(amountSteps(40000, 40000)).toEqual([40000])
    expect(amountSteps(80000, 100000)).toEqual([80000, 100000])
    const wide = amountSteps(4000, 200000)
    expect(wide).toHaveLength(7)
    expect(wide[0]).toBe(4000)
    expect(wide.at(-1)).toBe(200000)
  })
  it('tên nhóm gõ khác hoa thường, dấu, khoảng trắng vẫn nhận ra', () => {
    expect(isExtraCategory('làm  thêm ')).toBe(true)
    expect(isExtraCategory('Phụ kiện')).toBe(false)
  })
})
