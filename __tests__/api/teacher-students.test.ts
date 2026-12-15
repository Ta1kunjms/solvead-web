import * as studentsRoute from '../../src/app/api/teacher/students/route'
import { createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => createSupabaseMock({}) }))

describe('teacher students api', () => {
  it('returns the visible (class-scoped) student directory', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: [
        {
          student_id: 'student-1',
          first_name: 'Ava',
          last_name: 'Diaz',
          lrn: '123456',
          profile_icon: null,
          onboarding_complete: true,
          created_at: '2024-01-01T00:00:00Z',
        },
      ],
      error: null,
    })
    serverClient.mockResolvedValue(
      createSupabaseMock({ user: { id: 'teacher-1' }, tables: { app_user_roles: roleTable('teacher') }, rpc }),
    )

    const response = await studentsRoute.GET()
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(rpc).toHaveBeenCalledWith('teacher_visible_students')
    expect(body.total_visible_students).toBe(1)
    expect(body.students[0].first_name).toBe('Ava')
  })
})
