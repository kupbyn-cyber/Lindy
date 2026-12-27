// Chuông thông báo ở hàng tiêu đề (S80). Số chưa đọc cũng hiện ở mục đầu của thanh dưới để đang ở màn khác vẫn thấy.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Bell as BellIcon } from 'lucide-react'
import { api } from '~/lib/api'

export function useUnread(): number {
  const q = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ count: number }>('/api/notifications/unread-count'),
    refetchInterval: 60_000,
  })
  return q.data?.count ?? 0
}

export const badgeText = (n: number) => (n > 99 ? '99+' : String(n))

export function Bell() {
  const n = useUnread()
  return (
    <Link to="/thong-bao" className="lo-icon-btn" aria-label={`Thông báo${n ? `, ${n} chưa đọc` : ''}`}>
      <BellIcon size={24} strokeWidth={1.7} aria-hidden="true" />
      {n ? <span className="lo-nav-badge">{badgeText(n)}</span> : null}
    </Link>
  )
}
