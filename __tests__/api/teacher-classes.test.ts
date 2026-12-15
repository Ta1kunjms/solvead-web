import * as classesRoute from '../../src/app/api/teacher/classes/route'
import { createSupabaseMock, findFilter, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => createSupabaseMock({}) }))

describe('teacher classes api', () => {
  it('returns only the caller\'s classes with merged summaries', async () => {
    const client = createSupabaseMock({
      user: { id: 'teacher-1' },
      tables: {
        app_user_roles: roleTable('teacher'),
        classes: () => ({
          data: [
            {
              id: 'class-1',
              teacher_id: 'teacher-1',
              class_name: 'Grade 7',
              section: null,
              grade_level: null,
              archived: false,
              created_at: '2024-01-01T00:00:00Z',
              updated_at: '2024-01-01T00:00:00Z',
            },
          ],
        }),
        teacher_class_progress_summary: () => ({
          data: [{ class_id: 'class-1', student_count: 3, average_best_score: 80, last_progress_at: null }],
        }),
      },
      rpc: jest.fn().mockResolvedValue({ data: [{ student_id: 's1' }, { student_id: 's2' }], error: null }),
    })
    serverClient.mockResolvedValue(client)

    const response = await classesRoute.GET()
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.total_visible_students).toBe(2)
    expect(body.classes).toHaveLength(1)
    expect(body.classes[0].student_count).toBe(3)
    expect(body.classes[0].average_best_score).toBe(80)

    const classesQuery = client.log.find((query) => query.table === 'classes')!
    expect(findFilter(classesQuery, 'eq', 'teacher_id')?.args[1]).toBe('teacher-1')
  })
})
