// Gộp tín hiệu cập nhật tức thời (S66): xong một đơn server phát 2–4 tín hiệu sát nhau; mỗi tín hiệu tải lại một lần thì
// server nhỏ bị nghẽn. Gom tín hiệu trong khoảng ngắn thành một lượt tải; lượt trước chưa xong thì chờ xong rồi tải thêm
// đúng một lượt, nên số cuối cùng luôn là số mới nhất.

type Key = readonly string[]

export type LiveQueue = {
  push: (...keys: Key[]) => void
  stop: () => void
}

/** Bỏ khoá trùng và khoá đã nằm trong khoá rộng hơn: ['orders'] gồm cả ['orders', 'overview']. */
export function mergeKeys(keys: Key[]): Key[] {
  const covers = (a: Key, b: Key) => a.length <= b.length && a.every((x, i) => x === b[i])
  return keys.filter(
    (k, i) => !keys.some((o, j) => j !== i && covers(o, k) && (o.length < k.length || j < i)),
  )
}

export function createLiveQueue(
  refresh: (keys: Key[]) => Promise<unknown>,
  opts: { waitMs?: number; maxRunMs?: number } = {},
): LiveQueue {
  const waitMs = opts.waitMs ?? 400
  // Mạng treo thì không giữ hàng đợi mãi
  const maxRunMs = opts.maxRunMs ?? 15_000
  let dirty: Key[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let stopped = false

  const schedule = () => {
    if (stopped || running || timer || dirty.length === 0) return
    timer = setTimeout(() => void flush(), waitMs)
  }

  async function flush() {
    timer = undefined
    const keys = mergeKeys(dirty)
    dirty = []
    running = true
    let cap: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        refresh(keys),
        new Promise<void>((resolve) => {
          cap = setTimeout(resolve, maxRunMs)
        }),
      ])
    } catch {
      // Lỗi tải do từng màn tự báo
    } finally {
      clearTimeout(cap)
      running = false
      schedule()
    }
  }

  return {
    push: (...keys) => {
      if (stopped) return
      dirty.push(...keys)
      schedule()
    },
    stop: () => {
      stopped = true
      clearTimeout(timer)
      timer = undefined
      dirty = []
    },
  }
}
