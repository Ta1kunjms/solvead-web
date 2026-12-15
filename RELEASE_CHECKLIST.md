# SolveAd Release Checklist

Run through this before every deployment. See `project_state.md` for background.

## 1. Automated checks

```bash
npm run check        # eslint + jest + next build; all must pass
```

Status on 2026-12-16: lint clean, 15 suites / 79 tests passing, build passing.

## 2. Environment (hosting provider)

- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` set
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set (server-only name; the old `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` is removed)
- [ ] `TEACHER_SIGNUP_CODE` set to a secret, or deliberately empty (teacher sign-up disabled)
- [ ] `NEXT_PUBLIC_APP_URL` matches the deployed origin

## 3. Database

- [ ] All files in `supabase/migrations/` applied in filename order
- [ ] `supabase/checks/verify_security.sql` returns the expected values
- [ ] Supabase Auth: site URL and redirect URLs include the deployed origin

## 4. Manual smoke test (two browsers: teacher + student)

Teacher
- [ ] Register on the Teacher tab with the sign-up code; a wrong code is rejected
- [ ] Create a class; enroll the test student by LRN
- [ ] Create an activity (quiz with items, and an HTML/ZIP activity); publish it
- [ ] Preview the HTML activity; re-upload a broken ZIP and confirm the old version still plays

Student
- [ ] Register with LRN; only Level 1 is playable
- [ ] Opening `/student/levels/2/activity` directly redirects home
- [ ] Submit a quiz with one wrong answer; the score reflects all questions
- [ ] Pass every required activity; Level 1 shows "Awaiting" and stays playable
- [ ] Reflection prompt appears after a passing submission

Teacher
- [ ] Notification for the student's pending level appears
- [ ] Approve Level 1: student sees Level 2 unlock live and gets a star
- [ ] Deny a level: student sees "Redo"; passing again re-submits it

Security spot checks (browser devtools on the student account)
- [ ] `supabase.from('level_progress').update({unlocked:true}).eq('user_id', <own id>).select()` returns no rows (RLS blocks writes silently)
- [ ] `supabase.from('app_user_roles').update({role:'teacher'}).eq('user_id', <own id>).select()` returns no rows; role is unchanged
- [ ] `supabase.from('activity_items').select('answer_key')` returns a permission-denied error

## 5. Known gaps

- `e2e/teacher-content-management.spec.ts` expects a role `<select>` that does not exist (stale before 2026-12-16).
- HTML game scores are reported by the browser; a determined student can forge them. Teachers should review attempts.
