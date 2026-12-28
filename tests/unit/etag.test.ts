import { describe, expect, it } from 'vitest'
import { matchesIfNoneMatch } from '../../src/server/http/etag'

describe('matchesIfNoneMatch', () => {
  it('so khớp ETag chuẩn RFC 9110 §13.1.2 (danh sách, W/, *)', () => {
    expect(matchesIfNoneMatch(null, '"abc"')).toBe(false)
    expect(matchesIfNoneMatch('"xyz"', '"abc"')).toBe(false)
    expect(matchesIfNoneMatch('"abc"', '"abc"')).toBe(true)
    expect(matchesIfNoneMatch('W/"abc"', '"abc"')).toBe(true)
    expect(matchesIfNoneMatch('"xyz", W/"abc", "123"', '"abc"')).toBe(true)
    expect(matchesIfNoneMatch('*', '"abc"')).toBe(true)
  })
})
