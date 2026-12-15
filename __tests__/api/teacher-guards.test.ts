import { NextRequest } from 'next/server'
import * as contentRoute from '../../src/app/api/teacher/content/route'
import * as classesRoute from '../../src/app/api/teacher/classes/route'
import * as lessonsRoute from '../../src/app/api/teacher/lessons/route'
import * as reflectionsRoute from '../../src/app/api/teacher/reflections/route'
import * as studentsRoute from '../../src/app/api/teacher/students/route'
import { createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()

jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const STUDENT_ID = '11111111-1111-4111-8111-111111111111'

const asRole = (role: 'teacher' | 'student' | null) =>
  createSupabaseMock({ user: role ? { id: 'user-1' } : null, tables: { app_user_roles: roleTable(role) } })

const post = (url: string, body: unknown, method = 'POST') =>
  new NextRequest(`http://localhost${url}`, { method, body: JSON.stringify(body) })

describe('teacher API guards', () => {
  beforeEach(() => {
    serverClient.mockReset()
    adminClient.mockReset()
    adminClient.mockReturnValue(createSupabaseMock({}))
  })

  it('rejects anonymous teacher content requests', async () => {
    serverClient.mockResolvedValue(asRole(null))
    expect((await contentRoute.GET()).status).toBe(401)
  })

  it('rejects student class creation requests', async () => {
    serverClient.mockResolvedValue(asRole('student'))
    expect((await classesRoute.POST(post('/api/teacher/classes', { class_name: 'Grade 7 A' }))).status).toBe(403)
  })

  it('rejects student lesson creation requests', async () => {
    serverClient.mockResolvedValue(asRole('student'))
    const response = await lessonsRoute.POST(post('/api/teacher/lessons', { level_id: STUDENT_ID, title: 'Angles' }))
    expect(response.status).toBe(403)
  })

  it('rejects anonymous reflection review requests', async () => {
    serverClient.mockResolvedValue(asRole(null))
    const response = await reflectionsRoute.PATCH(post('/api/teacher/reflections', { reflectionId: STUDENT_ID }, 'PATCH'))
    expect(response.status).toBe(401)
  })

  it('rejects student reflection review requests', async () => {
    serverClient.mockResolvedValue(asRole('student'))
    const response = await reflectionsRoute.PATCH(post('/api/teacher/reflections', { reflectionId: STUDENT_ID }, 'PATCH'))
    expect(response.status).toBe(403)
  })

  it('returns 500 (not a silent bypass) when the service key is missing', async () => {
    serverClient.mockResolvedValue(asRole('teacher'))
    adminClient.mockReturnValue(null)
    expect((await contentRoute.GET()).status).toBe(500)
  })
})

describe('DELETE /api/teacher/students', () => {
  beforeEach(() => {
    serverClient.mockReset()
    adminClient.mockReset()
    serverClient.mockResolvedValue(
      createSupabaseMock({ user: { id: 'teacher-1' }, tables: { app_user_roles: roleTable('teacher') } }),
    )
  })

  it('refuses to delete non-student accounts', async () => {
    const admin = createSupabaseMock({ tables: { app_user_roles: () => ({ data: { role: 'teacher' } }) } })
    adminClient.mockReturnValue(admin)

    const response = await studentsRoute.DELETE(post('/api/teacher/students', { studentId: STUDENT_ID }, 'DELETE'))

    expect(response.status).toBe(403)
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled()
  })

  it('refuses to delete students outside the teacher\'s classes', async () => {
    const admin = createSupabaseMock({
      tables: {
        app_user_roles: () => ({ data: { role: 'student' } }),
        class_students: () => ({ data: [] }),
      },
    })
    adminClient.mockReturnValue(admin)

    const response = await studentsRoute.DELETE(post('/api/teacher/students', { studentId: STUDENT_ID }, 'DELETE'))

    expect(response.status).toBe(404)
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled()
  })

  it('deletes an enrolled student', async () => {
    const admin = createSupabaseMock({
      tables: {
        app_user_roles: () => ({ data: { role: 'student' } }),
        class_students: () => ({ data: [{ class_id: 'c1' }] }),
      },
    })
    adminClient.mockReturnValue(admin)

    const response = await studentsRoute.DELETE(post('/api/teacher/students', { studentId: STUDENT_ID }, 'DELETE'))

    expect(response.status).toBe(200)
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(STUDENT_ID)
  })
})
