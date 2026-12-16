import AdmZip from 'adm-zip'
import type { SupabaseClient } from '@supabase/supabase-js'
import { publishActivityContent } from '../../src/lib/server/activity-storage'
import { createStorageMock, createSupabaseMock } from '../helpers/supabase-mock'

const ID = '55555555-5555-4555-8555-555555555555'

function setup() {
  const storage = createStorageMock()
  return { storage, admin: createSupabaseMock({ storage }) as unknown as SupabaseClient }
}

function gameZip() {
  const zip = new AdmZip()
  zip.addFile('index.html', Buffer.from(`<h1>Game</h1>${'a'.repeat(5000)}`))
  zip.addFile('js/app.js', Buffer.from('console.log(1)'))
  return zip.toBuffer()
}

describe('activity ZIP uploads', () => {
  it('publishes every file of a normal ZIP', async () => {
    const { storage, admin } = setup()
    const result = await publishActivityContent(admin, ID, 'game.zip', gameZip())
    expect(result).toMatchObject({ ok: true, fileCount: 2 })
    const page = storage.upload.mock.calls.find(([path]) => path.endsWith('index.html'))!
    expect(page[1].toString()).toContain('<h1>Game</h1>')
  })

  it('refuses a ZIP that unpacks to more than it declares', async () => {
    const { storage, admin } = setup()
    const rigged = gameZip()
    // Uncompressed size: offset 22 in the local header, 24 in the central directory.
    rigged.writeUInt32LE(10, rigged.indexOf(Buffer.from('PK\x03\x04', 'latin1')) + 22)
    rigged.writeUInt32LE(10, rigged.indexOf(Buffer.from('PK\x01\x02', 'latin1')) + 24)
    expect(await publishActivityContent(admin, ID, 'game.zip', rigged)).toEqual({ ok: false, error: expect.stringContaining('damaged') })
    expect(storage.upload).not.toHaveBeenCalled()
  })
})
