// GET /api/catalog/popular — món hay dùng 30 ngày gần nhất, để xếp lên đầu màn lên đơn (S67)
import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '~/server/auth/context'
import { handle } from '~/server/http/route'
import { popularItems } from '~/server/orders/service'

export const Route = createFileRoute('/api/catalog/popular')({
  server: {
    handlers: {
      GET: ({ request }) =>
        handle(request, async () => {
          const auth = await requireAuth(request)
          const branchId = new URL(request.url).searchParams.get('branchId') ?? undefined
          return Response.json(await popularItems(auth, branchId))
        }),
    },
  },
})
