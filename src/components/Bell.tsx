// Chuông thông báo ở hàng tiêu đề (S80). Có tin chưa đọc thì hiện chấm đỏ, không ghi số để không che hình chuông (S82).
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Bell as BellIcon } from 'lucide-react'
import { api } from '~/lib/api'

function useUnread(): number {
  const q = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ count: number }>('/api/notifications/unread-count'),
    refetchInterval: 60_000,
  })
  return q.data?.count ?? 0
}

export function Bell() {
  const n = useUnread()
  return (
    <Link to="/thong-bao" className="lo-icon-btn" aria-label={`Thông báo${n ? `, ${n} chưa đọc` : ''}`}>
      <BellIcon size={24} strokeWidth={1.7} aria-hidden="true" />
      {n ? <span className="lo-dot" aria-hidden="true" /> : null}
    </Link>
  )
}
