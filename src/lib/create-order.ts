// Tạo đơn từ lịch ngay tại danh sách (S75): lịch một khách thì một chạm là vào màn chọn món. Lịch nhiều khách phải chọn
// đang làm cho khách nào nên mở chi tiết lịch, hộp chọn khách bật sẵn.
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { ApiError, api, errorText } from './api'
import type { ListItem } from './appointments'

export function useCreateOrder() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Mỗi lịch một mã yêu cầu: bấm hai lần, mất mạng gửi lại đều ra một đơn (test 28)
  const requests = useRef(new Map<string, string>())

  async function create(a: Pick<ListItem, 'id' | 'guestCount'>) {
    if (busyId) return
    if (a.guestCount > 1) {
      await navigate({ to: '/lich/$id', params: { id: a.id }, search: { tao: 1 } })
      return
    }
    setBusyId(a.id)
    setError(null)
    const requestId = requests.current.get(a.id) ?? crypto.randomUUID()
    requests.current.set(a.id, requestId)
    try {
      const res = await api<{ orders: { id: string }[] }>(`/api/appointments/${a.id}/create-order`, {
        body: { createRequestId: requestId, guestNo: 1, guests: [] },
      })
      requests.current.delete(a.id)
      void qc.invalidateQueries({ queryKey: ['appointments'] })
      await navigate({ to: '/don-hang/$id', params: { id: res.orders[0]!.id } })
    } catch (e) {
      // Lịch vừa có đơn từ máy khác: bỏ mã cũ. Lỗi mạng thì giữ mã để gửi lại không ra hai đơn
      if (e instanceof ApiError && e.status === 409) requests.current.delete(a.id)
      void qc.invalidateQueries({ queryKey: ['appointments'] })
      setError(errorText(e))
    } finally {
      setBusyId(null)
    }
  }

  return { create, busyId, error }
}
