// GET /api/home — số tiền đầu trang chủ (hôm nay, tháng này), tải riêng cho nhanh (S66)
import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '~/server/auth/context'
import { handle } from '~/server/http/route'
import { homeSummary } from '~/server/reports/service'

export const Route = createFileRoute('/api/home')({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(request, async () => {
          const auth = await requireAuth(request)
          const branchId = new URL(request.url).searchParams.get('branchId') ?? undefined
          return Response.json(await homeSummary(auth, { branchId }))
        }),
    },
  },
})
