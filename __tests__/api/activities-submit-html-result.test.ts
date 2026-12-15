import { NextRequest } from 'next/server'
import * as route from '../../src/app/api/activities/submit-html-result/route'
import { createSupabaseMock, type RecordedQuery } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const ACTIVITY_ID = '77777777-7777-4777-8777-777777777777'
const SESSION = 'session-abcdef123'

type Options = { outputType?: string; unlocked?: boolean; duplicate?: boolean; activityType?: string }

function buildAdmin({ outputType = 'none', unlocked = true, duplicate = false, activityType = 'game' }: Options = {}) {
  return createSupabaseMock({
    tables: {
      activities: (query: RecordedQuery) =>
        query.single
          ? {
              data: {
                id: ACTIVITY_ID,
                level_id: 'level-2',
                activity_type: activityType,
                output_type: outputType,
                passing_score: 70,
                is_published: true,
                levels: { level_number: 2 },
              },
            }
          : { data: [{ id: ACTIVITY_ID }] },
      level_progress: () => ({
        data: { level_number: 2, unlocked, completed: false, approval_status: 'pending', approval_at: null, best_score: null },
      }),
      activity_attempts: (query: RecordedQuery) => {
        if (query.op === 'insert') return { data: null }
        if (query.single) return { data: duplicate ? { id: 'existing', score: 8, max_score: 10, passed: true } : null }
        return { data: [{ activity_id: ACTIVITY_ID }] }
      },
      user_rewards: () => ({ data: null }),
      badges: () => ({ data: null }),
      class_students: () => ({ data: [] }),
    },
  })
}

const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.append(key, value)
  return new NextRequest('http://localhost/api/activities/submit-html-result', { method: 'POST', body: data })
}

const baseFields = { activity_id: ACTIVITY_ID, session_id: SESSION, score: '8', max_score: '10' }

describe('POST /api/activities/submit-html-result', () => {
  beforeEach(() => {
    serverClient.mockResolvedValue(createSupabaseMock({ user: { id: 'student-1' } }))
  })

  it('requires authentication', async () => {
    serverClient.mockResolvedValue(createSupabaseMock({ user: null }))
    adminClient.mockReturnValue(buildAdmin())
    expect((await route.POST(form(baseFields))).status).toBe(401)
  })

  it('rejects submissions for locked levels', async () => {
    adminClient.mockReturnValue(buildAdmin({ unlocked: false }))
    expect((await route.POST(form(baseFields))).status).toBe(403)
  })

  it('returns a clear error when a photo is required but missing', async () => {
    adminClient.mockReturnValue(buildAdmin({ outputType: 'photo' }))
    const response = await route.POST(form(baseFields))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('Photo upload required')
  })

  it('is idempotent per session', async () => {
    const admin = buildAdmin({ duplicate: true })
    adminClient.mockReturnValue(admin)
    const response = await route.POST(form(baseFields))
    const body = await response.json()
    expect(body.duplicate).toBe(true)
    expect(admin.log.some((q) => q.table === 'activity_attempts' && q.op === 'insert')).toBe(false)
  })

  it('inserts a new attempt (never overwrites history) and awards points once when passing', async () => {
    const admin = buildAdmin()
    adminClient.mockReturnValue(admin)

    const response = await route.POST(form(baseFields))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toMatchObject({ passed: true, score: 80 })

    const insert = admin.log.find((q) => q.table === 'activity_attempts' && q.op === 'insert')!
    expect(insert.payload).toMatchObject({ session_id: SESSION, score: 8, max_score: 10, passed: true })
    expect(admin.log.some((q) => q.table === 'activity_attempts' && q.op === 'update')).toBe(false)

    const reward = admin.log.find((q) => q.table === 'user_rewards' && q.op === 'insert')!
    expect(reward.payload).toMatchObject({ reward_type: 'points', points: 10, activity_id: ACTIVITY_ID })
  })

  it('rejects a non-positive max_score for graded activities', async () => {
    adminClient.mockReturnValue(buildAdmin())
    expect((await route.POST(form({ ...baseFields, max_score: '0' }))).status).toBe(400)
  })
})
