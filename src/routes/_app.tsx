// Khung app sau đăng nhập (bước 0.14): thanh dưới 5 mục, cập nhật tức thời. Không có thanh trên (S80): tên quán và cơ sở
// chỉ còn ở màn đăng nhập, chuông nằm ở hàng tiêu đề màn đầu.
import { createFileRoute, Link, Outlet, redirect, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { badgeText, useUnread } from '~/components/Bell'
import { cx, Icon, type IconName } from '~/components/ui'
import { useLiveEvents } from '~/lib/live'
import { useBranch, useCan } from '~/lib/me'
import { retryNetworkRead } from '~/lib/network'
import { registerServiceWorker } from '~/lib/push-client'
import { useKeyboardInset } from '~/lib/use-keyboard-inset'
import { getMeFn } from '~/server/me'

export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const me = await retryNetworkRead(() => getMeFn())
    if (!me) throw redirect({ to: '/dang-nhap' })
    if (me.mustChangePassword) throw redirect({ to: '/doi-mat-khau' })
    return { me }
  },
  component: AppLayout,
})

/** Nhãn mục đầu và cuối theo vai (S75, S80): thợ là Hôm nay, Của tôi; Linh, Nhung là Tổng quan, Thêm */
const nav = (manager: boolean): { to: string; label: string; icon: IconName }[] => [
  { to: '/', label: manager ? 'Tổng quan' : 'Hôm nay', icon: 'home' },
  { to: '/don-hang', label: 'Đơn hàng', icon: 'receipt' },
  { to: '/lich', label: 'Lịch', icon: 'calendar' },
  { to: '/khach', label: 'Khách', icon: 'user' },
  manager ? { to: '/them', label: 'Thêm', icon: 'more' } : { to: '/them', label: 'Của tôi', icon: 'me' },
]

function AppLayout() {
  const branch = useBranch()
  const manager = useCan()('revenue.read_branch')
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  // Không còn nút tròn "+ Tạo đơn" (S16): mọi đơn tạo từ lịch
  useLiveEvents(branch?.id ?? null)
  useKeyboardInset()
  useEffect(() => {
    void registerServiceWorker()
  }, [])
  const unread = useUnread()

  return (
    <div className="lo-shell">
      <div className="lo-statusbar" aria-hidden="true" />
      <main className="pb-[calc(var(--lo-bottom-offset)+var(--space-8))]">
        {branch ? (
          <Outlet />
        ) : (
          <p className="body p-4 text-ink-muted">
            Tài khoản chưa được cấp quyền ở cơ sở nào. Báo chủ quán để được cấp.
          </p>
        )}
      </main>
      <nav className="lo-nav" aria-label="Điều hướng chính">
        {nav(manager).map((it) => {
          // Chấm công nằm dưới /lich nhưng mở từ tab cuối (S81)
          const at = pathname.startsWith('/lich/cham-cong') ? '/them' : pathname
          const on = it.to === '/' ? at === '/' : at.startsWith(it.to)
          return (
            <Link
              key={it.to}
              to={it.to}
              className={cx('lo-nav-item', on && 'is-active')}
              aria-current={on ? 'page' : undefined}
            >
              <span className="lo-nav-icon">
                <Icon name={it.icon} size={24} />
              </span>
              {it.to === '/' && unread ? (
                <span className="lo-nav-badge" aria-hidden="true">
                  {badgeText(unread)}
                </span>
              ) : null}
              <span className="lo-nav-label nav-label">{it.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
