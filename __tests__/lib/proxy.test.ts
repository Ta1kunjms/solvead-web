import { NextRequest } from 'next/server'

jest.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: jest.fn().mockResolvedValue({ data: { user: null } }) } }),
}))

import { proxy } from '../../src/proxy'

const request = (method: string, path: string, origin?: string) =>
  new NextRequest(`http://localhost:3000${path}`, { method, headers: origin ? { origin } : {} })

describe('proxy CSRF guard', () => {
  it('blocks state-changing API calls from sandboxed (opaque-origin) content', async () => {
    const response = await proxy(request('POST', '/api/activities/submit', 'null'))
    expect(response.status).toBe(403)
  })

  it('blocks cross-site origins', async () => {
    const response = await proxy(request('DELETE', '/api/teacher/students', 'https://evil.example'))
    expect(response.status).toBe(403)
  })

  it('allows same-origin requests and safe methods', async () => {
    expect((await proxy(request('POST', '/api/activities/submit', 'http://localhost:3000'))).status).toBe(200)
    expect((await proxy(request('GET', '/api/leaderboards/top-students', 'https://evil.example'))).status).toBe(200)
  })
})
