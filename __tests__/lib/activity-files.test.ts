import {
  getContentType,
  isSafeRelativePath,
  newContentVersion,
  parseVersionedHtmlUrl,
  pickEntryHtml,
  sanitizeFileName,
  untrustedContentHeaders,
  versionedHtmlUrl,
} from '../../src/lib/activity-files'
import { sanitizeResourceUrl } from '../../src/lib/activity-config'

const ACTIVITY_ID = '99999999-9999-4999-8999-999999999999'

describe('isSafeRelativePath', () => {
  it.each(['index.html', 'game/assets/a.png', 'a b/c.js'])('accepts %s', (path) => {
    expect(isSafeRelativePath(path)).toBe(true)
  })

  it.each(['../x', 'a/../../b', '/etc/passwd', 'a\\b', 'C:/x', 'a//b', './a', ''])('rejects %s', (path) => {
    expect(isSafeRelativePath(path)).toBe(false)
  })
})

describe('sanitizeFileName', () => {
  it('strips directories and unsafe characters', () => {
    expect(sanitizeFileName('../../etc/pass wd.html')).toBe('pass_wd.html')
    expect(sanitizeFileName('C:\\Users\\me\\report (final).pdf')).toBe('report_final_.pdf')
    expect(sanitizeFileName('...')).toBe('file')
  })
})

describe('versioned URLs', () => {
  it('round-trips the version and entry path', () => {
    const version = newContentVersion()
    const url = versionedHtmlUrl(ACTIVITY_ID, version, 'my game/index.html')
    expect(url).toBe(`/api/activities/${ACTIVITY_ID}/v/${version}/my%20game/index.html`)
    expect(parseVersionedHtmlUrl(url, ACTIVITY_ID)).toEqual({ version, entryPath: 'my game/index.html' })
  })

  it('rejects other activities and legacy URLs', () => {
    const url = versionedHtmlUrl(ACTIVITY_ID, newContentVersion(), 'index.html')
    expect(parseVersionedHtmlUrl(url, '00000000-0000-4000-8000-000000000000')).toBeNull()
    expect(parseVersionedHtmlUrl(`/api/activities/${ACTIVITY_ID}/html`, ACTIVITY_ID)).toBeNull()
  })
})

describe('pickEntryHtml', () => {
  it('prefers the shallowest index.html', () => {
    expect(pickEntryHtml(['game/other.html', 'game/index.html', 'game/sub/index.html'])).toBe('game/index.html')
    expect(pickEntryHtml(['b.html', 'a.htm'])).toBe('a.htm')
    expect(pickEntryHtml(['__MACOSX/index.html', 'x/play.html'])).toBe('x/play.html')
    expect(pickEntryHtml(['readme.txt'])).toBeNull()
  })
})

describe('content headers', () => {
  it('sandboxes active content and sets nosniff', () => {
    const html = untrustedContentHeaders(getContentType('a.html'), 'no-cache')
    expect(html['Content-Security-Policy']).toContain('sandbox allow-scripts')
    expect(html['Content-Security-Policy']).not.toContain('allow-same-origin')
    expect(html['X-Content-Type-Options']).toBe('nosniff')
    expect(untrustedContentHeaders(getContentType('a.svg'), 'x')['Content-Security-Policy']).toContain('sandbox')
    expect(untrustedContentHeaders(getContentType('a.png'), 'x')['Content-Security-Policy']).toBeUndefined()
  })
})

describe('sanitizeResourceUrl', () => {
  it('allows http(s) and app-relative links only', () => {
    expect(sanitizeResourceUrl('https://example.com/a.pdf')).toBe('https://example.com/a.pdf')
    expect(sanitizeResourceUrl('/lessons/1')).toBe('/lessons/1')
    expect(sanitizeResourceUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeResourceUrl('//evil.example')).toBeNull()
    expect(sanitizeResourceUrl('')).toBeNull()
  })
})
