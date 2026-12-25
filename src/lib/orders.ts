// Dữ liệu đơn hàng phía trình duyệt: truy vấn, nhãn trạng thái, tra danh mục.
import { type QueryClient, useQuery } from '@tanstack/react-query'
import type { OrderStatus } from '~/server/orders/policy'
import type { Catalog, OrderDetail, OrderListItem } from '~/server/orders/service'
import { api } from './api'
import type { CatalogLookup, Level, PaymentStatus } from './order-math'

export { ORDER_STATUS_TONE, PAYMENT_TONE } from './status-tone'

export type { Catalog, OrderDetail, OrderListItem, OrderStatus }

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  in_progress: 'Đang làm',
  awaiting_confirmation: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã huỷ',
}

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Chưa thu',
  partial: 'Thu một phần',
  paid: 'Đã thu đủ',
  refund_partial: 'Hoàn một phần',
  refund_full: 'Hoàn toàn bộ',
}

export const LEVEL_NOTE: Record<Level, string | null> = {
  none: null,
  staff: null,
  manager: 'Giảm giá cần Nhung duyệt.',
  owner: 'Giảm giá trên 20% cần Linh duyệt.',
}

export const ORDER_FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'in_progress', label: 'Đang làm' },
  { value: 'awaiting_confirmation', label: 'Chờ xác nhận' },
  { value: 'confirmed', label: 'Đã xác nhận' },
  { value: 'unpaid', label: 'Chưa thu đủ' },
  { value: 'cancelled', label: 'Đã huỷ' },
] as const
export type OrderFilterValue = (typeof ORDER_FILTERS)[number]['value']

export type OrderList = {
  items: OrderListItem[]
  summary: {
    orderCount: number
    awaitingCount: number
    inProgressCount: number
    grossAmount: number | null
    discountAmount: number | null
    netAmount: number | null
    paidAmount: number | null
    dueAmount: number | null
    byStaff: { userId: string; name: string; amount: number }[]
  }
  /** Số đơn của từng nút lọc (S74) */
  counts: Record<OrderFilterValue, number>
  from: string
  to: string
  today: string
  readAll: boolean
  revenueAll: boolean
}

export function useOrders(params: {
  from: string
  to: string
  filter: OrderFilterValue
  q?: string
  /** Chỉ đơn cần Linh xem lại (P31, K18, K15) */
  review?: boolean
}) {
  const qs = new URLSearchParams({ from: params.from, to: params.to, filter: params.filter })
  if (params.q) qs.set('q', params.q)
  if (params.review) qs.set('review', '1')
  return useQuery({
    queryKey: ['orders', 'list', params],
    queryFn: () => api<OrderList>(`/api/orders?${qs.toString()}`),
    placeholderData: (prev) => prev,
  })
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: () => api<OrderDetail>(`/api/orders/${id}`),
  })
}

/**
 * S66: vừa làm xong, xác nhận, thu, hoàn, huỷ, sửa đơn trên máy này → tải lại số tiền đầu trang chủ ngay (kể cả khi chưa
 * mở Tổng quan), không chờ tín hiệu tức thời. Phần nặng của Tổng quan chỉ đánh dấu cũ, mở màn mới tải.
 */
export function refreshHome(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: ['orders', 'home'], refetchType: 'all' })
  void qc.invalidateQueries({ queryKey: ['orders', 'overview'] })
}

export function useCatalog() {
  return useQuery({
    queryKey: ['catalog'],
    queryFn: () => api<Catalog>('/api/catalog'),
    staleTime: 5 * 60_000,
  })
}

/** S67: món hay dùng 30 ngày gần nhất, nhiều trước. Khoá "s:<id>" là dịch vụ, "c:<id>" là combo. */
export function usePopular(enabled = true) {
  return useQuery({
    queryKey: ['catalog', 'popular'],
    queryFn: () => api<{ items: { key: string; lines: number }[] }>('/api/catalog/popular'),
    staleTime: 10 * 60_000,
    enabled,
  })
}

export function useStaff() {
  return useQuery({
    queryKey: ['staff'],
    queryFn: () => api<{ items: { id: string; displayName: string }[] }>('/api/staff'),
    staleTime: 5 * 60_000,
  })
}

export function lookupOf(cat: Catalog | undefined): CatalogLookup {
  const s = new Map((cat?.services ?? []).map((x) => [x.id, x]))
  const c = new Map((cat?.combos ?? []).map((x) => [x.id, x]))
  return { service: (id) => s.get(id), combo: (id) => c.get(id) }
}

export const UNIT_LABEL: Record<string, string> = { lần: 'lần', ngón: 'ngón', hình: 'hình', cái: 'cái' }
