import { NextRequest } from 'next/server'
import * as htmlRoute from '../../src/app/api/activities/[activityId]/html/route'
import * as versionRoute from '../../src/app/api/activities/[activityId]/v/[version]/[...path]/route'
import { createStorageMock, createSupabaseMock } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const ACTIVITY_ID = '66666666-6666-4666-8666-666666666666'
const VERSION = `v${'a'.repeat(32)}`
const VERSIONED_URL = `/api/activities/${ACTIVITY_ID}/v/${VERSION}/game/index.html`

const blob = (text: string) => ({ text: async () => text, arrayBuffer: async () => Buffer.from(text) })

describe('GET /api/activities/[activityId]/html', () => {
  const params = { params: Promise.resolve({ activityId: ACTIVITY_ID }) }

  it('returns a sandboxed 404 page when the activity is not visible to the caller', async () => {
    serverClient.mockResolvedValue(createSupabaseMock({ tables: { activities: () => ({ data: null }) } }))
    adminClient.mockReturnValue(createSupabaseMock({}))

    const response = await htmlRoute.GET(new NextRequest('http://localhost/'), params)

    expect(response.status).toBe(404)
    expect(response.headers.get('content-security-policy')).toContain('sandbox')
    expect(await response.text()).toContain('Activity not found')
  })

  it('redirects to the current versioned content URL', async () => {
    serverClient.mockResolvedValue(
      createSupabaseMock({ tables: { activities: () => ({ data: { id: ACTIVITY_ID, html_url: VERSIONED_URL } }) } }),
    )

    const response = await htmlRoute.GET(new NextRequest('http://localhost/'), params)

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(VERSIONED_URL)
  })

  it('serves legacy single-file uploads sandboxed, with the bridge injected after the doctype', async () => {
    serverClient.mockResolvedValue(
      createSupabaseMock({
        tables: { activities: () => ({ data: { id: ACTIVITY_ID, html_url: `/api/activities/${ACTIVITY_ID}/html` } }) },
      }),
    )
    const storage = createStorageMock({
      download: jest.fn().mockResolvedValue({ data: blob('<!DOCTYPE html><html><head></head><body>Game</body></html>'), error: null }),
    })
    adminClient.mockReturnValue(createSupabaseMock({ storage }))

    const response = await htmlRoute.GET(new NextRequest('http://localhost/'), params)
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-security-policy')).toMatch(/sandbox allow-scripts/)
    expect(response.headers.get('content-security-policy')).not.toContain('allow-same-origin')
    expect(body.startsWith('<!DOCTYPE html><script data-solvead-bridge>')).toBe(true)
    expect(body).toContain('<body>Game</body>')
  })

  it('returns 404 when the legacy HTML file does not exist', async () => {
    serverClient.mockResolvedValue(
      createSupabaseMock({ tables: { activities: () => ({ data: { id: ACTIVITY_ID, html_url: null } }) } }),
    )
    adminClient.mockReturnValue(createSupabaseMock({}))

    const response = await htmlRoute.GET(new NextRequest('http://localhost/'), params)
    expect(response.status).toBe(404)
  })
})

describe('GET /api/activities/[activityId]/v/[version]/[...path]', () => {
  const call = (version: string, path: string[]) =>
    versionRoute.GET(new NextRequest('http://localhost/'), {
      params: Promise.resolve({ activityId: ACTIVITY_ID, version, path }),
    })

  beforeEach(() => {
    const storage = createStorageMock({ download: jest.fn().mockResolvedValue({ data: blob('body{}'), error: null }) })
    adminClient.mockReturnValue(
      createSupabaseMock({ storage, tables: { activities: () => ({ data: { html_url: VERSIONED_URL } }) } }),
    )
  })

  it('rejects path traversal', async () => {
    expect((await call(VERSION, ['..', 'other', 'index.html'])).status).toBe(404)
  })

  it('rejects versions that are not the current one', async () => {
    expect((await call(`v${'b'.repeat(32)}`, ['style.css'])).status).toBe(404)
  })

  it('serves assets of the current version with immutable caching', async () => {
    const response = await call(VERSION, ['game', 'style.css'])
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/css')
    expect(response.headers.get('cache-control')).toContain('immutable')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })
})
