// UI04/UI05 — Chi tiết đơn. Đơn Đang làm mở thẳng màn sửa cho người được sửa (thợ làm tiếp, K11);
// đơn Chờ xác nhận: Nhung, Linh xem, sửa (K10), xác nhận, ghi tiền thu.
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { OrderEditor } from '~/components/don-hang/OrderEditor'
import { OrderView } from '~/components/don-hang/OrderView'
import { Note, ScreenHeader } from '~/components/ui'
import { ApiError, errorText } from '~/lib/api'
import { useOrder } from '~/lib/orders'

export const Route = createFileRoute('/_app/don-hang/$id')({
  preload: false, // Tránh đếm quota xem hồ sơ [P38] và tải SĐT đầy đủ [P34] khi chưa mở đơn
  head: () => ({ meta: [{ title: 'Đơn hàng · LINDY OS' }] }),
  component: OrderPage,
})

function OrderPage() {
  const { id } = Route.useParams()
  const q = useOrder(id)
  // auto: đơn Đang làm mở màn sửa; view/edit: người dùng chọn
  const [mode, setMode] = useState<'auto' | 'view' | 'edit'>('auto')
  // Một lần sau Làm xong: mở hộp Ghi tiền thu (S52). Giữ trong state, không để trên URL: tải lại không mở lại
  const [collectNow, setCollectNow] = useState(false)

  if (q.isLoading)
    return (
      <section className="flex flex-col gap-3 px-4 pt-2" aria-hidden="true">
        <div className="h-10 w-48 rounded bg-surface-sunken" />
        <div className="lo-card h-28 bg-surface-sunken" />
        <div className="lo-card h-44 bg-surface-sunken" />
      </section>
    )
  if (q.isError || !q.data) {
    return (
      <div className="flex flex-col gap-3 px-4 pt-2">
        <Note tone="danger">
          {q.error instanceof ApiError && q.error.status === 404 ? 'Không tìm thấy đơn.' : errorText(q.error)}
        </Note>
        <Link to="/don-hang" className="lo-btn lo-btn-secondary button-label">
          Về danh sách đơn
        </Link>
      </div>
    )
  }
  const d = q.data
  const showEditor = d.can.edit && (mode === 'edit' || (mode === 'auto' && d.status === 'in_progress'))

  return (
    <section className="flex flex-col gap-3">
      <ScreenHeader
        title={d.customer?.name ?? d.guestLabel ?? 'Khách lẻ'}
        actions={<span className="caption text-ink-muted">Đơn {d.codeLabel}</span>}
        back={{ to: '/don-hang', search: { d: d.serviceDate }, label: 'Về đơn hàng' }}
      />
      {showEditor ? (
        <OrderEditor
          key={`${d.id}-${mode}`}
          order={d}
          onSaved={(next, opts) => {
            setCollectNow(!!opts?.collectNow)
            setMode(next.status === 'in_progress' ? 'auto' : 'view')
          }}
          onCancel={() => setMode('view')}
        />
      ) : (
        // Làm xong không còn tự mở Chụp ảnh: nhận tiền → in bill → chụp ảnh (S36)
        <OrderView
          order={d}
          collectNow={collectNow}
          onCollectStarted={() => setCollectNow(false)}
          onEdit={() => setMode('edit')}
        />
      )}
    </section>
  )
}
