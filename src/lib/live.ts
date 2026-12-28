// Nhận cập nhật tức thời qua SSE; mất kết nối thì tự nối lại; quay lại app thì tải lại; SSE hỏng thì làm mới mỗi 30 giây.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { createLiveQueue } from './live-queue'

const FALLBACK_POLL_MS = 30_000

export function useLiveEvents(branchId: string | null) {
  const qc = useQueryClient()

  useEffect(() => {
    if (!branchId || typeof window === 'undefined' || !('EventSource' in window)) return
    let es: EventSource | null = null
    let healthy = false
    let everConnected = false
    let stopped = false

    // S66: gộp các tín hiệu sát nhau thành một lượt tải
    const queue = createLiveQueue((keys) =>
      Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey }))),
    )
    const refreshAll = () => queue.push(['appointments'], ['orders'], ['money'], ['notifications'])

    const connect = () => {
      if (stopped) return
      es?.close()
      es = new EventSource('/api/events')
      es.addEventListener('ready', () => {
        if (everConnected && !healthy) refreshAll() // vừa nối lại: tải lại khoảng đang xem
        healthy = true
        everConnected = true
      })
      // Cọc ghi trên lịch: Tổng quan có số cọc chờ xác nhận
      es.addEventListener('appointments', () => queue.push(['appointments'], ['orders', 'overview']))
      es.addEventListener('orders', () => queue.push(['orders'], ['appointments']))
      // Tiền đổi (khoản thu, cọc, phiếu chi…): số dư, sổ, Tổng quan
      es.addEventListener('money', () => queue.push(['money'], ['orders']))
      es.addEventListener('notifications', () => queue.push(['notifications']))
      es.onerror = () => {
        healthy = false
        // EventSource tự nối lại; nếu server đóng hẳn (phiên hết hạn) thì readyState = CLOSED.
        if (es?.readyState === EventSource.CLOSED) setTimeout(connect, 5000)
      }
    }

    connect()
    const poll = setInterval(() => {
      if (!healthy && document.visibilityState === 'visible') refreshAll()
    }, FALLBACK_POLL_MS)

    // iPhone tạm dừng kết nối khi app chạy nền; quay lại thì nối lại nếu SSE đóng.
    // Khi SSE đang khoẻ, refetchOnWindowFocus của React Query tự làm mới query cũ mà không gây bão tải trùng.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (!es || es.readyState === EventSource.CLOSED) connect()
      if (!healthy) refreshAll()
    }
    const onOnline = () => {
      refreshAll()
      if (!es || es.readyState === EventSource.CLOSED) connect()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)

    return () => {
      stopped = true
      queue.stop()
      es?.close()
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [branchId, qc])
}
