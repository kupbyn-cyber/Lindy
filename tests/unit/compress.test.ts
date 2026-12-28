import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { acceptsGzip, compressResponse } from '../../src/server/http/compress'

describe('acceptsGzip', () => {
  it('xử lý đúng q-value và wildcard', () => {
    expect(acceptsGzip(null)).toBe(false)
    expect(acceptsGzip('br, deflate')).toBe(false)
    expect(acceptsGzip('gzip, deflate, br')).toBe(true)
    expect(acceptsGzip('gzip;q=0, br')).toBe(false)
    expect(acceptsGzip('gzip;q=0.5')).toBe(true)
    expect(acceptsGzip('*;q=0.8')).toBe(true)
    expect(acceptsGzip('*;q=0')).toBe(false)
  })
})

describe('compressResponse', () => {
  const req = (enc = 'gzip, br', method = 'GET') =>
    new Request('http://localhost/test', { method, headers: enc ? { 'accept-encoding': enc } : {} })

  it('không nén JSON nhỏ hơn 1KB dù không có Content-Length', async () => {
    const res = Response.json({ ok: true })
    const out = await compressResponse(req(), res)
    expect(out.headers.get('content-encoding')).toBeNull()
    expect(await out.json()).toEqual({ ok: true })
  })

  it('nén JSON lớn hơn 1KB, giữ nhiều Set-Cookie, append Vary và weaken ETag', async () => {
    const payload = { items: Array.from({ length: 60 }, (_, i) => ({ id: i, name: `Dịch vụ ${i}` })) }
    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      vary: 'Origin',
      etag: '"abc123"',
    })
    headers.append('set-cookie', 'a=1; HttpOnly')
    headers.append('set-cookie', 'b=2; HttpOnly')
    const res = new Response(JSON.stringify(payload), { status: 200, headers })
    const out = await compressResponse(req(), res)
    expect(out.headers.get('content-encoding')).toBe('gzip')
    expect(Number(out.headers.get('content-length'))).toBeGreaterThan(0)
    expect(out.headers.get('vary')).toBe('Origin, Accept-Encoding')
    expect(out.headers.get('etag')).toBe('W/"abc123"')
    expect(out.headers.getSetCookie()).toEqual(['a=1; HttpOnly', 'b=2; HttpOnly'])
    const raw = Buffer.from(await out.arrayBuffer())
    expect(JSON.parse(zlib.gunzipSync(raw).toString('utf8'))).toEqual(payload)
  })

  it('nén stream text/html và không nén SSE, ảnh, HEAD, 304', async () => {
    const html = `<!doctype html><html><body>${'<p>Xin chào Lindy</p>'.repeat(100)}</body></html>`
    const htmlOut = await compressResponse(
      req(),
      new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }),
    )
    expect(htmlOut.headers.get('content-encoding')).toBe('gzip')
    const buf = Buffer.from(await htmlOut.arrayBuffer())
    expect(zlib.gunzipSync(buf).toString('utf8')).toBe(html)

    const sse = new Response('data: ok\n\n', { headers: { 'content-type': 'text/event-stream' } })
    expect((await compressResponse(req(), sse)).headers.get('content-encoding')).toBeNull()

    const img = new Response(new Uint8Array(2048), { headers: { 'content-type': 'image/jpeg' } })
    expect((await compressResponse(req(), img)).headers.get('content-encoding')).toBeNull()

    const notMod = new Response(null, { status: 304 })
    expect((await compressResponse(req(), notMod)).headers.get('content-encoding')).toBeNull()

    const head = new Response(html, { headers: { 'content-type': 'text/html' } })
    expect((await compressResponse(req('gzip', 'HEAD'), head)).headers.get('content-encoding')).toBeNull()
  })
})
