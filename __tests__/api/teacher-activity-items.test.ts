import { NextRequest } from 'next/server'
import * as itemsRoute from '../../src/app/api/teacher/activities/[activityId]/items/route'
import { createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const ACTIVITY_ID = '22222222-2222-4222-8222-222222222222'
const params = { params: Promise.resolve({ activityId: ACTIVITY_ID }) }
const request = (method: string, body: unknown) =>
  new NextRequest(`http://localhost/api/teacher/activities/${ACTIVITY_ID}/items`, { method, body: JSON.stringify(body) })

describe('teacher activity items api', () => {
  let admin: ReturnType<typeof createSupabaseMock>

  beforeEach(() => {
    serverClient.mockResolvedValue(
      createSupabaseMock({ user: { id: 'teacher-1' }, tables: { app_user_roles: roleTable('teacher') } }),
    )
    admin = createSupabaseMock({
      tables: {
        activities: () => ({ data: { id: ACTIVITY_ID } }),
        activity_items: (query) =>
          query.op === 'insert' ? { data: { id: 'item-1', ...(query.payload as object) } } : { data: [] },
      },
    })
    adminClient.mockReturnValue(admin)
  })

  it('rejects missing prompt on create', async () => {
    const response = await itemsRoute.POST(request('POST', { prompt: '' }), params)
    expect(response.status).toBe(400)
  })

  it('rejects unknown item types', async () => {
    const response = await itemsRoute.POST(request('POST', { prompt: 'Q', item_type: 'essay' }), params)
    expect(response.status).toBe(400)
  })

  it('creates an item through the service role (answer keys are hidden from the browser role)', async () => {
    const response = await itemsRoute.POST(
      request('POST', { prompt: '2+2?', item_type: 'short_answer', answer_key: '4', max_points: 2 }),
      params,
    )
    expect(response.status).toBe(201)
    const insert = admin.log.find((query) => query.table === 'activity_items' && query.op === 'insert')!
    expect(insert.payload).toMatchObject({ prompt: '2+2?', answer_key: '4', max_points: 2, sort_order: 1 })
  })

  it('rejects missing itemId on update', async () => {
    const response = await itemsRoute.PATCH(request('PATCH', { prompt: 'Update prompt' }), params)
    expect(response.status).toBe(400)
  })
})
