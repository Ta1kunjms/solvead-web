import { approveLevel, denyLevel, evaluateLevelCompletion } from '../../src/lib/server/progression'
import { createSupabaseMock, type RecordedQuery } from '../helpers/supabase-mock'

type Progress = {
  level_number: number
  unlocked: boolean
  completed: boolean
  approval_status: string | null
  approval_at: string | null
  best_score: number | null
}

/** Admin mock backed by an in-memory level_progress table for one student. */
function buildAdmin(initial: Progress[], opts: { passedIds?: string[]; requiredIds?: string[]; teacherIds?: string[] } = {}) {
  const rows = new Map(initial.map((row) => [row.level_number, { ...row }]))
  const levelFilter = (q: RecordedQuery) => q.filters.find((f) => f.method === 'eq' && f.args[0] === 'level_number')?.args[1] as number

  const admin = createSupabaseMock({
    tables: {
      level_progress: (q) => {
        const level = levelFilter(q)
        if (q.op === 'select') return { data: rows.get(level) ?? null }
        if (q.op === 'update') {
          rows.set(level, { ...(rows.get(level) as Progress), ...(q.payload as Partial<Progress>) })
          return { data: null }
        }
        if (q.op === 'insert') {
          const payload = q.payload as Progress
          rows.set(payload.level_number, { ...payload })
          return { data: null }
        }
        return { data: null }
      },
      levels: () => ({ data: { id: 'level-id' } }),
      activities: () => ({ data: (opts.requiredIds ?? ['act-1']).map((id) => ({ id })) }),
      activity_attempts: (q) => {
        const wantsFailed = q.filters.some((f) => f.method === 'eq' && f.args[0] === 'passed' && f.args[1] === false)
        if (wantsFailed) return { data: [] }
        return { data: (opts.passedIds ?? []).map((id) => ({ activity_id: id })) }
      },
      user_rewards: () => ({ data: null }),
      badges: () => ({ data: { id: 'badge-1', name: 'Badge' } }),
      class_students: () => ({ data: (opts.teacherIds ?? []).map((id) => ({ classes: { teacher_id: id } })) }),
      teacher_notifications: () => ({ data: [] }),
    },
  })
  return { admin, rows }
}

const row = (level: number, patch: Partial<Progress> = {}): Progress => ({
  level_number: level,
  unlocked: level === 1,
  completed: false,
  approval_status: level === 1 ? 'approved' : 'pending',
  approval_at: null,
  best_score: null,
  ...patch,
})

describe('evaluateLevelCompletion', () => {
  it('marks the level completed + pending, keeps it unlocked, never touches the next level, and notifies', async () => {
    const { admin, rows } = buildAdmin([row(1), row(2)], { passedIds: ['act-1'], teacherIds: ['t1'] })

    const result = await evaluateLevelCompletion(admin as never, { userId: 's1', levelId: 'L1', levelNumber: 1, scorePercent: 90 })

    expect(result.newlyCompleted).toBe(true)
    expect(rows.get(1)).toMatchObject({ completed: true, unlocked: true, approval_status: 'pending', best_score: 90 })
    expect(rows.get(2)).toMatchObject({ unlocked: false })
    const notification = admin.log.find((q) => q.table === 'teacher_notifications' && q.op === 'insert')
    expect(notification).toBeDefined()
  })

  it('replaying an approved level only updates the best score (no re-lock, no status reset)', async () => {
    const { admin, rows } = buildAdmin(
      [row(1, { completed: true, approval_status: 'approved', best_score: 70 }), row(2, { unlocked: true })],
      { passedIds: ['act-1'] },
    )

    await evaluateLevelCompletion(admin as never, { userId: 's1', levelId: 'L1', levelNumber: 1, scorePercent: 95 })
    await evaluateLevelCompletion(admin as never, { userId: 's1', levelId: 'L1', levelNumber: 1, scorePercent: 50 })

    expect(rows.get(1)).toMatchObject({ approval_status: 'approved', best_score: 95 })
    expect(rows.get(2)).toMatchObject({ unlocked: true })
  })

  it('does not complete while a required activity is unpassed', async () => {
    const { admin, rows } = buildAdmin([row(1)], { passedIds: ['act-1'], requiredIds: ['act-1', 'act-2'] })
    const result = await evaluateLevelCompletion(admin as never, { userId: 's1', levelId: 'L1', levelNumber: 1, scorePercent: 90 })
    expect(result.completed).toBe(false)
    expect(rows.get(1)?.completed).toBe(false)
  })

  it('after a denial, only attempts newer than the denial count', async () => {
    const deniedAt = '2026-01-01T00:00:00.000Z'
    const { admin } = buildAdmin([row(1, { approval_status: 'denied', approval_at: deniedAt })], { passedIds: ['act-1'] })

    await evaluateLevelCompletion(admin as never, { userId: 's1', levelId: 'L1', levelNumber: 1, scorePercent: 90 })

    const passedQuery = admin.log.find((q) => q.table === 'activity_attempts' && q.filters.some((f) => f.args[0] === 'passed'))!
    expect(passedQuery.filters).toContainEqual({ method: 'gt', args: ['submitted_at', deniedAt] })
  })
})

describe('approveLevel / denyLevel', () => {
  it('approving N unlocks N+1 without pre-approving it, and awards a star', async () => {
    const { admin, rows } = buildAdmin([row(1, { completed: true }), row(2)])

    const result = await approveLevel(admin as never, { teacherId: 't1', studentId: 's1', levelNumber: 1, note: null })

    expect(result.ok).toBe(true)
    expect(rows.get(1)).toMatchObject({ approval_status: 'approved', unlocked: true })
    expect(rows.get(2)).toMatchObject({ unlocked: true, approval_status: 'pending' })
    const star = admin.log.find((q) => q.table === 'user_rewards' && (q.payload as { reward_type?: string })?.reward_type === 'star')
    expect(star).toBeDefined()
  })

  it('creates the next level row when it is missing', async () => {
    const { admin, rows } = buildAdmin([row(3, { unlocked: true, completed: true })])
    await approveLevel(admin as never, { teacherId: 't1', studentId: 's1', levelNumber: 3, note: null })
    expect(rows.get(4)).toMatchObject({ unlocked: true, approval_status: 'pending' })
  })

  it('denying resets completion but keeps the level playable', async () => {
    const { admin, rows } = buildAdmin([row(2, { unlocked: true, completed: true })])
    const result = await denyLevel(admin as never, { teacherId: 't1', studentId: 's1', levelNumber: 2, note: 'Redo' })
    expect(result.ok).toBe(true)
    expect(rows.get(2)).toMatchObject({ approval_status: 'denied', completed: false, unlocked: true })
  })
})
