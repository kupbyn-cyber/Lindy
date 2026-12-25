import { describe, expect, it } from 'vitest'
import { eachUnit, extraCount, extraItems, extraLine, extraSteps } from '../../src/lib/extras'

const svc = (
  name: string,
  unit: string,
  priceMin: number,
  priceMax: number,
  category = 'Phụ kiện',
  o = {},
) => ({
  id: name,
  name,
  category,
  unit,
  priceMin,
  priceMax,
  isActive: true,
  isRetail: false,
  ...o,
})
const menu = [
  svc('Đá các loại', 'ngón', 4000, 50000),
  svc('Sticker', 'ngón', 5000, 20000),
  svc('Charm', 'cái', 10000, 50000),
  svc('Phá móng cũ', 'lần', 20000, 50000, 'Cơ bản'),
]
const find = (label: string, m = menu) => extraItems(m).find((x) => x.label === label)!

describe('S68 — món làm thêm', () => {
  it('chưa có nhóm Làm thêm: danh sách mặc định, khớp món cùng loại trong danh mục', () => {
    expect(extraItems(menu)).toHaveLength(11)
    expect(find('Đá').service?.id).toBe('Đá các loại')
    expect(find('Phá móng').service?.unit).toBe('lần')
    expect(find('Nhũ').service).toBeUndefined()
    // Danh mục không có Vẽ cơ bản: vẫn có nút, lưu nhập tay
    expect(find('Vẽ').service).toBeUndefined()
  })

  it('có nhóm Làm thêm: lấy đúng nhóm đó, bỏ món ngừng bán, hàng bán', () => {
    const m = [
      ...menu,
      svc('Đá', 'lần', 20000, 100000, 'làm thêm'),
      svc('Sao', 'cái', 4000, 8000, 'Làm Thêm'),
      svc('Cũ', 'lần', 1000, 2000, 'Làm thêm', { isActive: false }),
      svc('Dũa', 'cái', 5000, 5000, 'Làm thêm', { isRetail: true }),
    ]
    expect(extraItems(m).map((x) => x.label)).toEqual(['Đá', 'Sao'])
    expect(extraSteps(find('Sao', m), 'each')).toEqual([4000, 5000, 7000, 8000])
  })

  it('cả bộ món tính theo ngón: dòng nhập tay đúng tên, tổng tiền', () => {
    expect(extraLine(find('Đá'), { mode: 'set', quantity: 1, price: 30000 })).toEqual({
      line: { type: 'custom', name: 'Đá', amount: 30000 },
    })
  })

  it('từng ngón, từng cái: đúng món danh mục, có số lượng', () => {
    expect(extraLine(find('Sticker'), { mode: 'each', quantity: 5, price: 5000 })).toEqual({
      line: { type: 'service', serviceId: 'Sticker', quantity: 5, unitPrice: null },
    })
    expect(eachUnit(find('Charm'))).toBe('cái')
    expect(extraLine(find('Charm'), { mode: 'each', quantity: 3, price: 15000 })).toEqual({
      line: { type: 'service', serviceId: 'Charm', quantity: 3, unitPrice: 15000 },
    })
    expect(extraLine(find('Charm'), { mode: 'each', quantity: 3, price: 5000 })).toEqual({ below: 10000 })
  })

  it('món tính theo lần: ghi tổng vào giá của món, thấp hơn giá quán thì không cho', () => {
    const pha = find('Phá móng')
    expect(extraSteps(pha, 'set')).toEqual([20000, 30000, 40000, 50000])
    expect(extraLine(pha, { mode: 'each', quantity: 3, price: 10000 })).toEqual({
      line: { type: 'service', serviceId: 'Phá móng cũ', quantity: 1, unitPrice: 30000 },
    })
    expect(extraLine(pha, { mode: 'each', quantity: 1, price: 10000 })).toEqual({ below: 20000 })
    expect(extraLine(pha, { mode: 'set', quantity: 1, price: 20000 })).toEqual({
      line: { type: 'service', serviceId: 'Phá móng cũ', quantity: 1, unitPrice: null },
    })
  })

  it('giá cố định: một mức', () => {
    const fixed = find('Sao', [svc('Sao', 'lần', 40000, 40000, 'Làm thêm')])
    expect(extraSteps(fixed, 'set')).toEqual([40000])
  })

  it('không khớp danh mục: từng ngón nhân ra tổng', () => {
    expect(extraLine(find('Nhũ'), { mode: 'each', quantity: 4, price: 10000 })).toEqual({
      line: { type: 'custom', name: 'Nhũ', amount: 40000 },
    })
  })

  it('đếm dòng đã có gồm cả dòng nhập tay cùng tên', () => {
    const lines = [
      { type: 'custom', name: ' đá ' },
      { type: 'service', serviceId: 'Đá các loại' },
      { type: 'surcharge', name: 'Đá' },
    ]
    expect(extraCount(find('Đá'), lines)).toBe(2)
  })
})
