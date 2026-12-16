import { NextRequest } from 'next/server'
import * as resource from '../../src/app/api/teacher/lessons/[lessonId]/resource/route'
import * as uploadUrl from '../../src/app/api/teacher/lessons/[lessonId]/resource/upload-url/route'
import * as lesson from '../../src/app/api/teacher/lessons/[lessonId]/route'
import { createStorageMock, createSupabaseMock, roleTable } from '../helpers/supabase-mock'

const serverClient = jest.fn()
const adminClient = jest.fn()
jest.mock('../../src/lib/supabase/server', () => ({ getSupabaseServerClient: () => serverClient() }))
jest.mock('../../src/lib/supabase/admin', () => ({ getSupabaseAdmin: () => adminClient() }))

const ID = '44444444-4444-4444-8444-444444444444'
const NEW = `lessons/${ID}/resource-0a1b2c3d.pptx`
const OLD = `lessons/${ID}/resource.pdf`
const context = { params: Promise.resolve({ lessonId: ID }) }
const url = `http://localhost/api/teacher/lessons/${ID}`
const send = (method: string, body?: unknown, path = url) =>
  new NextRequest(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) })

function setup(size: number | null) {
  const storage = {
    ...createStorageMock({
      list: jest.fn().mockResolvedValue({ data: [{ name: 'resource-0a1b2c3d.pptx', id: '1' }, { name: 'resource.pdf', id: '2' }], error: null }),
    }),
    info: jest.fn().mockResolvedValue(size === null ? { data: null, error: { message: 'missing' } } : { data: { size }, error: null }),
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/lesson-resources/${path}` } }),
  }
  const server = createSupabaseMock({
    user: { id: 'teacher-1' },
    tables: { app_user_roles: roleTable('teacher'), lessons: () => ({ data: { id: ID } }) },
  })
  serverClient.mockResolvedValue(server)
  adminClient.mockReturnValue(createSupabaseMock({ storage }))
  return { storage, updates: () => server.log.filter((query) => query.op === 'update').map((query) => query.payload) }
}

describe('lesson file api', () => {
  it('links the new file and deletes the one it replaces', async () => {
    const { storage, updates } = setup(5_000_000)
    const response = await resource.POST(send('POST', { path: NEW }), context)
    expect(response.status).toBe(200)
    expect(updates()).toEqual([{ ppt_url: expect.stringContaining(NEW) }])
    expect(storage.remove.mock.calls).toEqual([[[OLD]]])
  })

  it('deletes a file above 25 MB and keeps the lesson as it was', async () => {
    const { storage, updates } = setup(26 * 1024 * 1024)
    const response = await resource.POST(send('POST', { path: NEW }), context)
    expect(response.status).toBe(400)
    expect(storage.remove.mock.calls).toEqual([[[NEW]]])
    expect(updates()).toEqual([])
  })

  it('refuses a missing file and a path of another lesson', async () => {
    setup(null)
    expect((await resource.POST(send('POST', { path: NEW }), context)).status).toBe(400)
    const { storage } = setup(100)
    expect((await resource.POST(send('POST', { path: NEW.replace(/4/g, '5') }), context)).status).toBe(400)
    expect((await resource.POST(send('POST', { path: `lessons/${ID}/../x.pdf` }), context)).status).toBe(400)
    expect(storage.remove).not.toHaveBeenCalled()
  })

  it('does not give an upload link for old PowerPoint files', async () => {
    const { storage } = setup(100)
    const ask = (name: string) => uploadUrl.GET(send('GET', undefined, `${url}/resource/upload-url?name=${name}`), context)
    expect((await ask('old.ppt')).status).toBe(400)
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled()
    expect((await ask('new.pptx')).status).toBe(200)
  })

  it('deletes the stored files when the lesson is deleted or its link points elsewhere', async () => {
    let { storage } = setup(100)
    expect((await lesson.DELETE(send('DELETE'), context)).status).toBe(200)
    expect(storage.remove).toHaveBeenCalledWith([NEW, OLD])
    ;({ storage } = setup(100))
    await lesson.PATCH(send('PATCH', { ppt_url: 'https://drive.google.com/file/d/1' }), context)
    expect(storage.remove).toHaveBeenCalledWith([NEW, OLD])
    ;({ storage } = setup(100))
    await lesson.PATCH(send('PATCH', { title: 'New title', ppt_url: `https://x.supabase.co/storage/v1/object/public/lesson-resources/${NEW}` }), context)
    expect(storage.remove).not.toHaveBeenCalled()
  })
})
