import { NextRequest } from 'next/server'
import * as screenshotRoute from '../../src/app/api/teacher/students/[studentId]/attempts/[attemptId]/screenshot/route'
import { createStorageMock, createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const STUDENT_ID = '44444444-4444-4444-8444-444444444444'
const ATTEMPT_ID = '55555555-5555-4555-8555-555555555555'

const buildAdmin = (screenshotPath: string) => {
  const storage = createStorageMock({
    createSignedUrl: jest.fn().mockResolvedValue({ data: { signedUrl: 'https://example.com/signed' }, error: null }),
  })
  const admin = createSupabaseMock({
    storage,
    tables: {
      class_students: () => ({ data: [{ class_id: 'c1' }] }),
      activity_attempts: () => ({
        data: {
          id: ATTEMPT_ID,
          student_id: STUDENT_ID,
          screenshot_path: screenshotPath,
          screenshot_mime_type: 'image/png',
          screenshot_size_bytes: 2048,
          screenshot_uploaded_at: '2024-01-01T00:00:00Z',
        },
      }),
    },
  })
  return { admin, storage }
}

const call = () =>
  screenshotRoute.GET(new NextRequest('http://localhost/'), {
    params: Promise.resolve({ studentId: STUDENT_ID, attemptId: ATTEMPT_ID }),
  })

describe('teacher student screenshot preview api', () => {
  beforeEach(() => {
    serverClient.mockResolvedValue(
      createSupabaseMock({ user: { id: 'teacher-1' }, tables: { app_user_roles: roleTable('teacher') } }),
    )
  })

  it('returns a signed preview url for a valid screenshot', async () => {
    const { admin } = buildAdmin(`${STUDENT_ID}/activity/${ATTEMPT_ID}.png`)
    adminClient.mockReturnValue(admin)

    const response = await call()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.preview_url).toBe('https://example.com/signed')
    expect(body.expires_in_seconds).toBe(60)
    expect(admin.storage.from).toHaveBeenCalledWith('activity-screenshots')
  })

  it('signs file submissions from the private submissions bucket', async () => {
    const { admin, storage } = buildAdmin(`submissions:${STUDENT_ID}/activity/${ATTEMPT_ID}-work.pdf`)
    adminClient.mockReturnValue(admin)

    const response = await call()
    expect(response.status).toBe(200)
    expect(admin.storage.from).toHaveBeenCalledWith('activity-submissions')
    expect(storage.createSignedUrl).toHaveBeenCalledWith(`${STUDENT_ID}/activity/${ATTEMPT_ID}-work.pdf`, 60)
  })
})
