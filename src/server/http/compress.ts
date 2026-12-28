// Nén động gzip cho HTML và JSON/text/csv/svg (> 1 KB) khi proxy hosting không tự nén.
// Đọc buffer trước khi nén để tương thích hoàn toàn cơ chế disposeResponseOwnership của TanStack Start
// (thay thế response body bằng stream khác trong requestMiddleware sẽ làm TanStack huỷ stream gốc).
// Bỏ qua SSE, ảnh, file nhị phân, HEAD/OPTIONS, 204/206/304, và response đã nén.
import { promisify } from 'node:util'
import zlib from 'node:zlib'

const gzipAsync = promisify(zlib.gzip)
const MIN_BYTES = 1024
const GZIP_LEVEL = 4

const COMPRESSIBLE_TYPES = new Set([
  'text/html',
  'application/json',
  'text/plain',
  'text/csv',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'text/css',
])

/** Kiểm tra Accept-Encoding có chấp nhận gzip với q > 0 không (bỏ qua gzip;q=0). */
export function acceptsGzip(header: string | null): boolean {
  if (!header) return false
  let wildcardQ: number | null = null
  for (const part of header.split(',')) {
    const [rawEnc, ...params] = part.trim().toLowerCase().split(';')
    const enc = rawEnc?.trim()
    if (!enc) continue
    let q = 1
    for (const p of params) {
      const m = /^q\s*=\s*([0-9.]+)$/.exec(p.trim())
      if (m) {
        const parsed = Number(m[1])
        q = Number.isFinite(parsed) ? parsed : 0
      }
    }
    if (enc === 'gzip') return q > 0
    if (enc === '*') wildcardQ = q
  }
  return wildcardQ !== null && wildcardQ > 0
}

function appendVary(headers: Headers, value: string) {
  const cur = headers.get('vary')
  if (!cur) {
    headers.set('Vary', value)
    return
  }
  const items = cur.split(',').map((s) => s.trim().toLowerCase())
  if (items.includes('*') || items.includes(value.toLowerCase())) return
  headers.set('Vary', `${cur}, ${value}`)
}

function applyGzipHeaders(source: Headers, byteLength: number): Headers {
  const headers = new Headers(source)
  headers.set('Content-Encoding', 'gzip')
  headers.set('Content-Length', String(byteLength))
  appendVary(headers, 'Accept-Encoding')
  // RFC 9110 §8.8.3.3: đổi ETag mạnh sang yếu khi nén nội dung.
  const etag = headers.get('etag')
  if (etag && !etag.startsWith('W/')) headers.set('ETag', `W/${etag}`)
  return headers
}

function baseContentType(header: string | null): string {
  return (header ?? '').split(';', 1)[0]!.trim().toLowerCase()
}

export async function compressResponse(request: Request, response: Response): Promise<Response> {
  if (request.method === 'HEAD' || request.method === 'OPTIONS') return response
  if (response.status < 200 || response.status === 204 || response.status === 206 || response.status === 304)
    return response
  if (!response.body) return response
  if (response.headers.has('content-encoding') || response.headers.has('content-range')) return response
  if (!acceptsGzip(request.headers.get('accept-encoding'))) return response

  const contentType = baseContentType(response.headers.get('content-type'))
  if (!COMPRESSIBLE_TYPES.has(contentType)) return response

  const declaredLength = response.headers.get('content-length')
  if (declaredLength !== null && Number(declaredLength) < MIN_BYTES) return response

  // Response.json() không đặt Content-Length nên luôn đo byte thực trước khi nén.
  const raw = Buffer.from(await response.arrayBuffer())
  if (raw.byteLength < MIN_BYTES) {
    return new Response(raw, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    })
  }
  const gz = await gzipAsync(raw, { level: GZIP_LEVEL })
  if (gz.byteLength >= raw.byteLength) {
    return new Response(raw, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    })
  }
  return new Response(gz, {
    status: response.status,
    statusText: response.statusText,
    headers: applyGzipHeaders(response.headers, gz.byteLength),
  })
}
