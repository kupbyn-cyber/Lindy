// S66 — gộp tín hiệu cập nhật tức thời: nhiều tín hiệu sát nhau chỉ tải một lượt, tín hiệu đến giữa lúc tải không bị mất.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLiveQueue, mergeKeys } from '~/lib/live-queue'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('mergeKeys', () => {
  it('bỏ khoá trùng và khoá nằm trong khoá rộng hơn', () => {
    expect(mergeKeys([['orders', 'overview'], ['orders'], ['orders'], ['money']])).toEqual([
      ['orders'],
      ['money'],
    ])
    expect(mergeKeys([['orders', 'overview'], ['appointments']])).toEqual([
      ['orders', 'overview'],
      ['appointments'],
    ])
  })
})

describe('createLiveQueue', () => {
  it('xong đơn và thu tiền phát nhiều tín hiệu sát nhau: tải một lượt', async () => {
    const refresh = vi.fn(async () => {})
    const q = createLiveQueue(refresh)
    q.push(['orders'], ['appointments'])
    await vi.advanceTimersByTimeAsync(100)
    q.push(['money'], ['orders'])
    await vi.advanceTimersByTimeAsync(1000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(refresh).toHaveBeenCalledWith([['orders'], ['appointments'], ['money']])
  })

  it('tín hiệu đến khi đang tải: không chạy chồng, xong thì tải thêm đúng một lượt', async () => {
    const ends: (() => void)[] = []
    const refresh = vi.fn(() => new Promise<void>((r) => void ends.push(r)))
    const q = createLiveQueue(refresh)
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(500)
    q.push(['orders'])
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
    ends[0]!()
    await vi.advanceTimersByTimeAsync(500)
    expect(refresh).toHaveBeenCalledTimes(2)
    ends[1]!()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('tải lỗi hoặc mạng treo thì lượt sau vẫn chạy; dừng thì thôi', async () => {
    const refresh = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('mạng'))
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValue(undefined)
    const q = createLiveQueue(refresh, { maxRunMs: 1000 })
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(500)
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(500)
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(3)
    q.push(['orders'])
    q.stop()
    q.push(['orders'])
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })
})
