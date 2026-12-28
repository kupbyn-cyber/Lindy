// GET /api/attendance/photo/:id — ảnh vào ca (S60: của mình; Linh, Nhung xem cả cơ sở; RLS kiểm)
import { createFileRoute } from '@tanstack/react-router'
import { checkCheckInPhoto, getCheckInPhoto } from '~/server/attendance/photo'
import { requireAuth } from '~/server/auth/context'
import { matchesIfNoneMatch } from '~/server/http/etag'
import { handle } from '~/server/http/route'

export const Route = createFileRoute('/api/attendance/photo/$id')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handle(request, async () => {
          const auth = await requireAuth(request)
          const etag = `"${params.id}"`
          const cacheHeaders = { ETag: etag, 'Cache-Control': 'private, no-cache' }
          if (matchesIfNoneMatch(request.headers.get('if-none-match'), etag)) {
            await checkCheckInPhoto(auth, params.id)
            return new Response(null, { status: 304, headers: cacheHeaders })
          }
          const data = await getCheckInPhoto(auth, params.id)
          return new Response(new Uint8Array(data), {
            headers: {
              'Content-Type': 'image/jpeg',
              'Content-Disposition': 'inline',
              ...cacheHeaders,
            },
          })
        }),
    },
  },
})
