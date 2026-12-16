import {
  abbreviateName,
  clampLevelNumber,
  gradeQuiz,
  isLevelAccessible,
  mergeBestScore,
  normalizeGameScore,
  resolvePassingScore,
} from '../../src/lib/progression-rules'

describe('isLevelAccessible', () => {
  it('always opens level 1', () => {
    expect(isLevelAccessible(1, null)).toBe(true)
  })

  it('opens other levels only when unlocked, regardless of review status', () => {
    expect(isLevelAccessible(2, null)).toBe(false)
    expect(isLevelAccessible(2, { unlocked: false })).toBe(false)
    expect(isLevelAccessible(2, { unlocked: true })).toBe(true)
  })
})

describe('resolvePassingScore', () => {
  it('keeps an explicit 0 (previously coerced to 70)', () => {
    expect(resolvePassingScore(0)).toBe(0)
  })
  it('defaults invalid values to 70 and clamps', () => {
    expect(resolvePassingScore(null)).toBe(70)
    expect(resolvePassingScore(250)).toBe(100)
  })
})

describe('mergeBestScore', () => {
  it('keeps the higher score and ignores missing values', () => {
    expect(mergeBestScore(null, 60)).toBe(60)
    expect(mergeBestScore(80, 60)).toBe(80)
    expect(mergeBestScore(80, null)).toBe(80)
    expect(mergeBestScore(10, 140)).toBe(100)
  })
})

describe('gradeQuiz', () => {
  const items = [
    { id: 'a', item_type: 'multiple_choice', answer_key: 'Acute', max_points: 2, is_required: true },
    { id: 'b', item_type: 'short_answer', answer_key: '90', max_points: 1, is_required: true },
    { id: 'c', item_type: 'reflection', answer_key: null, max_points: 1, is_required: false },
  ]

  it('scores over every item and normalizes answers', () => {
    const grade = gradeQuiz(items, [
      { item_id: 'a', response_text: '  acute ' },
      { item_id: 'b', response_text: '45' },
      { item_id: 'c', response_text: 'I learned a lot' },
    ])
    expect(grade.totalPoints).toBe(3)
    expect(grade.maxScore).toBe(4)
    expect(grade.scorePercent).toBe(75)
    expect(grade.missingRequired).toEqual([])
  })

  it('reports missing required items and ignores unknown/duplicate responses', () => {
    const grade = gradeQuiz(items, [
      { item_id: 'a', response_text: 'Acute' },
      { item_id: 'a', response_text: 'Obtuse' },
      { item_id: 'zzz', response_text: 'x' },
    ])
    expect(grade.totalPoints).toBe(2)
    expect(grade.answers).toHaveLength(1)
    expect(grade.missingRequired).toEqual(['b'])
  })

  it('ignores non-string payloads', () => {
    const grade = gradeQuiz(items, [{ item_id: 42, response_text: 'Acute' }, { item_id: 'b', response_text: { x: 1 } }])
    expect(grade.answers).toHaveLength(0)
  })
})

describe('normalizeGameScore', () => {
  it('clamps the score to the max and computes a percentage', () => {
    expect(normalizeGameScore({ score: '12', maxScore: '10' })).toEqual({ score: 10, maxScore: 10, percent: 100 })
    expect(normalizeGameScore({ score: 7, maxScore: 10 })).toEqual({ score: 7, maxScore: 10, percent: 70 })
  })

  it('rejects invalid input', () => {
    expect(normalizeGameScore({ score: 5, maxScore: 0 })).toBeNull()
    expect(normalizeGameScore({ score: -1, maxScore: 10 })).toBeNull()
    expect(normalizeGameScore({ score: 'abc', maxScore: 10 })).toBeNull()
  })
})

describe('misc helpers', () => {
  it('abbreviates names for other students', () => {
    expect(abbreviateName('Juan', 'dela Cruz')).toBe('Juan D.')
    expect(abbreviateName('', '')).toBe('Student')
  })

  it('validates level numbers', () => {
    expect(clampLevelNumber('3')).toBe(3)
    expect(clampLevelNumber(16)).toBeNull()
    expect(clampLevelNumber(1.5)).toBeNull()
  })
})

import { findNextLevel, mapMarkerState } from '../../src/lib/progression-rules'

describe('home map state', () => {
  const rows = [
    { level_number: 1, unlocked: true, completed: true, approval_status: 'approved' },
    { level_number: 2, unlocked: true, completed: true, approval_status: 'pending' },
    { level_number: 3, unlocked: true, completed: false, approval_status: 'pending' },
    { level_number: 4, unlocked: false, completed: false, approval_status: 'pending' },
  ]

  it('picks the lowest playable, unfinished level as next', () => {
    expect(findNextLevel(rows)).toBe(3)
    expect(findNextLevel([])).toBe(1)
  })

  it('a denied level becomes next again', () => {
    expect(findNextLevel([{ level_number: 1, unlocked: true, completed: false, approval_status: 'denied' }])).toBe(1)
  })

  it('derives each marker state', () => {
    const next = findNextLevel(rows)
    expect(mapMarkerState(1, rows[0], next)).toBe('done')
    expect(mapMarkerState(2, rows[1], next)).toBe('awaiting')
    expect(mapMarkerState(3, rows[2], next)).toBe('next')
    expect(mapMarkerState(4, rows[3], next)).toBe('locked')
    expect(mapMarkerState(5, undefined, next)).toBe('locked')
    expect(mapMarkerState(1, { level_number: 1, unlocked: true, completed: false, approval_status: 'denied' }, 1)).toBe('redo')
  })
})

import { computeStreak, manilaDay } from '../../src/lib/progression-rules'

describe('streaks', () => {
  // 2026-12-16 10:00 in Manila (UTC+8)
  const now = new Date('2026-12-16T02:00:00Z')

  it('uses Philippine calendar days', () => {
    expect(manilaDay('2026-12-15T17:30:00Z')).toBe('2026-12-16')
  })

  it('counts consecutive days ending today', () => {
    expect(computeStreak(['2026-12-16T01:00:00Z', '2026-12-15T01:00:00Z', '2026-12-14T01:00:00Z', '2026-12-12T01:00:00Z'], now)).toBe(3)
  })

  it('stays alive when the last activity was yesterday', () => {
    expect(computeStreak(['2026-12-15T01:00:00Z', '2026-12-14T01:00:00Z'], now)).toBe(2)
  })

  it('breaks after a missed day, and handles empty input', () => {
    expect(computeStreak(['2026-12-14T01:00:00Z'], now)).toBe(0)
    expect(computeStreak([], now)).toBe(0)
    expect(computeStreak([null, undefined], now)).toBe(0)
  })

  it('counts several attempts on one day once', () => {
    expect(computeStreak(['2026-12-16T01:00:00Z', '2026-12-16T03:00:00Z'], now)).toBe(1)
  })
})
