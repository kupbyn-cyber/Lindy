import { queryOptions } from '@tanstack/react-query'
import { getMeFn } from '~/server/me'
import { retryNetworkRead } from './network'

export const ME_QUERY_KEY = ['me'] as const

/** Cache getMeFn() trong phiên làm việc để chuyển tab tức thì (0 ms chờ auth). */
export const meQueryOptions = queryOptions({
  queryKey: ME_QUERY_KEY,
  queryFn: () => retryNetworkRead(() => getMeFn()),
  staleTime: 60_000,
  gcTime: 5 * 60_000,
  // retryNetworkRead đã retry lỗi mạng; tránh 3 × 3 = 9 lần thử nối tiếp.
  retry: false,
})
