import { NextRequest } from 'next/server'
import * as progressRoute from '../../src/app/api/teacher/students/[studentId]/progress/route'
import { createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const STUDENT_ID = '33333333-3333-4333-8333-333333333333'

const buildAdmin = (enrolled: boolean) =>
  createSupabaseMock({
    tables: {
      class_students: () => ({ data: enrolled ? [{ class_id: 'c1' }] : [] }),
      level_progress: () => ({
        data: [
          { level_number: 1, completed: true, unlocked: true, approval_status: 'approved', best_score: 95 },
          { level_number: 2, completed: false, unlocked: true, approval_status: 'pending', best_score: null },
          { level_number: 3, completed: false, unlocked: false, approval_status: 'pending', best_score: null },
        ],
      }),
      activity_attempts: () => ({
        data: [
          {
            id: 'attempt-2',
            activity_id: 'activity-1',
            submitted_at: '2024-01-02T00:00:00Z',
            score: 9,
            max_score: 10,
            passed: true,
            screenshot_path: 'student/activity-1/attempt-2.png',
            screenshot_mime_type: 'image/png',
            screenshot_size_bytes: 1000,
            screenshot_uploaded_at: '2024-01-02T00:00:00Z',
            activities: { title: 'Angles' },
          },
          {
            id: 'attempt-1',
            activity_id: 'activity-1',
            submitted_at: '2024-01-01T00:00:00Z',
            score: 5,
            max_score: 10,
            passed: false,
            screenshot_path: null,
            screenshot_mime_type: null,
            screenshot_size_bytes: null,
            screenshot_uploaded_at: null,
            activities: { title: 'Angles' },
          },
        ],
      }),
    },
  })

describe('teacher student progress api', () => {
  beforeEach(() => {
    serverClient.mockResolvedValue(
      createSupabaseMock({ user: { id: 'teacher-1' }, tables: { app_user_roles: roleTable('teacher') } }),
    )
  })

  it('returns level progress and the latest attempt per activity', async () => {
    adminClient.mockReturnValue(buildAdmin(true))
    const response = await progressRoute.GET(new NextRequest('http://localhost/'), {
      params: Promise.resolve({ studentId: STUDENT_ID }),
    })
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.progress).toHaveLength(3)
    expect(body.progress[0].best_score).toBe(95)
    expect(body.attempts).toHaveLength(1)
    expect(body.attempts[0].id).toBe('attempt-2')
    expect(body.attempts[0].score_percent).toBe(90)
    expect(body.attempts[0].screenshot.mime_type).toBe('image/png')
  })

  it('hides students who are not in the teacher\'s classes', async () => {
    adminClient.mockReturnValue(buildAdmin(false))
    const response = await progressRoute.GET(new NextRequest('http://localhost/'), {
      params: Promise.resolve({ studentId: STUDENT_ID }),
    })
    expect(response.status).toBe(404)
  })
})
