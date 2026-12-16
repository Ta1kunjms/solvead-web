import { TEACHER_NAV, teacherActiveHref, teacherBreadcrumbs } from '../../src/lib/teacher-nav'

describe('teacher navigation', () => {
  it('only links to routes that exist', () => {
    const hrefs = TEACHER_NAV.flatMap((group) => group.items.map((item) => item.href))
    expect(hrefs).toEqual(['/teacher', '/teacher/approvals', '/teacher/classes', '/teacher/student-management', '/teacher/reflections', '/teacher/content', '/teacher/leaderboard'])
  })

  it('marks the matching menu item, including for detail pages', () => {
    expect(teacherActiveHref('/teacher')).toBe('/teacher')
    expect(teacherActiveHref('/teacher/')).toBe('/teacher')
    expect(teacherActiveHref('/teacher/content/activities/abc')).toBe('/teacher/content')
    expect(teacherActiveHref('/teacher/classes/class-1')).toBe('/teacher/classes')
    expect(teacherActiveHref('/student')).toBeNull()
  })

  it('builds breadcrumbs without showing ids', () => {
    expect(teacherBreadcrumbs('/teacher')).toEqual([{ label: 'Overview' }])
    expect(teacherBreadcrumbs('/teacher/content/lessons/123')).toEqual([
      { label: 'Levels & activities', href: '/teacher/content' },
      { label: 'Lesson' },
    ])
    expect(teacherBreadcrumbs('/teacher/classes/xyz')).toEqual([
      { label: 'Classes', href: '/teacher/classes' },
      { label: 'Class' },
    ])
  })
})
