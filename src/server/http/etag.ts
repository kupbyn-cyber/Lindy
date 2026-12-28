/** So khớp header If-None-Match theo RFC 9110 §13.1.2 (danh sách, tiền tố W/, ký tự *). */
export function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false
  const target = etag.replace(/^W\//, '')
  for (const part of header.split(',')) {
    const token = part.trim()
    if (!token) continue
    if (token === '*') return true
    if (token.replace(/^W\//, '') === target) return true
  }
  return false
}
