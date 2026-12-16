# SolveAd Web: Project State & Remediation Plan

_Audit date: 2026-12-16 · Branch `master` @ `b44dd6a` · Supabase project `kgkrmqmuopfwermpgdkj` · Remediation deployed 2026-12-16 @ `7a1025e` (see §0)_

This file records the state of the codebase and the live database as of the date above: what works, what is broken, what is insecure, and a phased plan to fix it. File references are clickable and relative to the repo root.

---

## 0. Remediation status (updated 2026-12-16): deployed to production

All six phases are implemented, committed and **live on https://solvead.vercel.app**. Section 3 below is kept as the original audit for reference; this section says what changed and what is deployed.

### What is deployed
| Layer | State |
|---|---|
| Code | `master` @ `7a1025e` (also on branch `security-hardening`). Commits: `1baa9d7` (security hardening, progression rewrite, broken-feature fixes) and `7a1025e` (revoke API execute on trigger-only functions) |
| Hosting | Vercel project `ta1kunjms-projects/solvead`, production aliased to `solvead.vercel.app`; redeployed after the env change |
| Vercel env (Production) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only; the old `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` is removed), `TEACHER_SIGNUP_CODE` (set; the value is only in Vercel, never in the repo), `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` |
| Vercel env (Preview) | Only the Supabase URL/anon key and Google OAuth. **No service key and no teacher code**, so preview deployments fail on submissions, uploads and teacher pages |
| Database | Both migrations applied to `kgkrmqmuopfwermpgdkj`: `20261216_security_and_progression.sql` and `20261216b_revoke_function_execute.sql`. `supabase/schema.sql` matches the live state |

### Verified live (2026-12-16)
- **Database** (`supabase/checks/verify_security.sql`): browser roles cannot read `answer_key`; the `on_auth_user_created` trigger exists; there are 0 browser write policies on progress/attempts/answers/rewards/roles; both views have `security_invoker=true`; the global leaderboard RPC is not executable by anon/authenticated; 0 users without a role; the private `activity-submissions` bucket exists; `level_progress.approval_status` defaults to `pending`.
- **Production HTTP smoke test**: home 200; anonymous teacher API, claim-teacher and leaderboard → 401; `Origin: null` and cross-site POSTs → 403; activity HTML is served with the CSP `sandbox` (no `allow-same-origin`); the new service worker (`solvead-pwa-v2`) is live; with the public anon key, the answer-key query returns permission denied (42501) and the leaderboard RPC returns 401.
- **Supabase security advisor**: the lints for anon/authenticated-executable SECURITY DEFINER functions were resolved for trigger-only functions and `teacher_visible_students`. Still reported, by design: `is_teacher`, `teaches_student`, `teaches_student_path`, `user_manages_class` (RLS policies call them; they return false when signed out) and `rls_auto_enable` (a live-only function not in the repo).
- **Local**: lint 0 errors/0 warnings; 15 test suites / 79 tests passing; `tsc` clean; `next build` passes; the service-role key appears in 0 client chunks.
- **Not yet verified**: a real end-to-end run with a teacher and a student account (sign-up with the code, class enrollment, play, approve, deny, H5P/ZIP scoring inside the sandbox). See `RELEASE_CHECKLIST.md` §4.

### Remaining manual actions
1. Run the two-account smoke test in `RELEASE_CHECKLIST.md` §4, including one real H5P or ZIP game.
2. As the teacher, create a class and enroll students (by LRN). Teachers only see students in their own classes.
3. Turn on leaked-password protection: Supabase Dashboard → Authentication (advisor warning).
4. Optional: rotate the service-role key, then update Vercel and `.env.local`.
5. Optional: add `SUPABASE_SERVICE_ROLE_KEY` (and `TEACHER_SIGNUP_CODE` if wanted) to the Vercel **Preview** environment.
6. Optional: `supabase db pull` with the CLI to capture live-only objects such as `rls_auto_enable`.

### UI redesign (deployed 2026-12-16)
- **Teacher portal** (Taikun-style layout, SolveAd amber/wood tokens `--color-sa-*`, light only):
  - Sidebar from tablet width up (icon rail at 768–1023px), slide-in drawer on phones, breadcrumbs, notification bell, account menu.
  - Pages:
    - **Overview** and **Approvals** (approve / redo / approve all).
    - **Classes**: list, "New class", and a class page with Roster / Settings tabs. Before this there was no way to create a class.
    - **Students**: search, class and status filters, and a side panel with the 15-level timeline, pending approvals, attempts and submissions, and account deletion.
    - **Levels & activities**: level picker plus Activities / Lessons / Level details tabs.
    - **Reflections**: inbox with list and detail.
    - **Leaderboard**.
  - Toasts and in-app confirm dialogs; loading and error screens; old `teacher-*` classes re-skinned.
  - `/teacher/student-management/<id>` redirects to `/teacher/classes/<id>`.
- **Student**:
  - Map: each level is only its PNG (color = unlocked, grey = locked); the clickable area is just the artwork, so neighbors never steal a tap. Stars, points and **daily streak** sit in the lower right. Music, Sounds, Menu and Rankings are icons only (accessible names kept). Tapping a locked level shows a short message. Awaiting / redo is shown as a note at the top of the level page (English + Filipino).
  - Phones: controls are no longer inside a zoomed layer; sizes come from the `phone` CSS variant in `globals.css` (width < 640px or height <= 500px). Level positions and icon size live in `src/app/components/map/level-layout.ts`.
  - Portrait: sign-in works in portrait; the map offers "Play in portrait", a full-height map that scrolls sideways and starts at the next level, with controls pinned to the screen.
  - Lesson, activity, rewards (now with a streak card) and reflection screens use the parchment style.
  - Backgrounds converted to WebP; Filipino for all new text.
- **Code**: `page.tsx` 2,076 → 1,596 lines. Screens live in `src/app/components/home/` (`OnboardingScreens`, `SettingsPanel`, `types`) and `src/app/components/map/` (`MapLevelMarker`, `MapHud`, `HomeModals`).
- **Checks**:
  - 110 unit tests; lint, type-check and production build pass.
  - Playwright: 53 passing (preview pages with stubbed data, axe WCAG A/AA, keyboard, dialogs; `e2e/home-map.spec.ts` runs the real Home page with a made-up student and stubbed data on 7 screen sizes and checks that all 15 levels open the right one).
  - Phone text and refresh fix (deployed 2026-12-16): level, lesson and activity pages and the two map pop-ups are no longer drawn at desktop size and shrunk. Smallest text on phones is 14px (was 3-7px). `StudentPageFrame` is the shared page background; `useViewport` replaces `useResponsiveScale`. Covered by `e2e/phone-pages.spec.ts`.
  - 5 sign-in tests (`e2e/teacher-authenticated-flows.spec.ts`, `e2e/student-authenticated-flows.spec.ts`) are written but skipped until `TEACHER_E2E_EMAIL` / `TEACHER_E2E_PASSWORD` and `STUDENT_E2E_LOGIN` / `STUDENT_E2E_PASSWORD` are set. They are read-only.
- **File compression** (deployed 2026-12-16):
  - Lesson files are compressed **in the teacher's browser** (web worker, `src/lib/compression/`) before upload; the original is never sent. PPTX, DOCX, XLSX and PDF: only the pictures are made smaller. Old PPT/DOC/XLS are refused with "Save As" advice. Videos, print-color (CMYK) pictures and ZIP/H5P/Lumi files are not compressed.
  - Limits live in `src/lib/upload-limits.ts`: lesson files 25 MB after compression (checked again on the server), student files and photos 4 MB after compression (Vercel refuses requests above 4.5 MB).
  - Each upload gets a new file name; the replaced file is deleted after the new one is saved. Deleting a lesson, or linking it to another website, deletes its stored file.
  - Tests: `__tests__/lib/compression.test.ts`, `__tests__/api/teacher-lesson-resource.test.ts`, `e2e/lesson-upload.spec.ts`. Not yet tested: a real upload to Supabase.
- **Security updates** (deployed 2026-12-16): Next.js 16.2.2 to 16.5.2, adm-zip 0.5 to 0.6.1 and smaller packages. `npm audit --omit=dev` reports 0 problems; 19 moderate ones remain in test tools only. Rigged or damaged activity ZIPs are refused with a message. Stricter lint advice from the new version is shown as warnings (14).
- **Credit**: "Developed by Taikun" (`DeveloperCredit`) on the sign-in screen and in About the Game.
- **Still requires the owner**:
  - Run the sign-in tests with test accounts.
  - Turn on leaked-password protection (Supabase dashboard).
  - Optional: rotate the service-role key.
  - `supabase db pull` to capture `rls_auto_enable` (needs the CLI and database credentials).

### Finding → status
| ID | Status | Where |
|---|---|---|
| S1 self-promotion to teacher | ✅ Fixed. Role is assigned by a DB trigger and read-only from the browser; teacher promotion needs `TEACHER_SIGNUP_CODE` (`/api/auth/claim-teacher`, constant-time compare, rate-limited) | migration §1, `src/app/page.tsx` |
| S2 teacher = global admin | ✅ Fixed. `teaches_student()` scopes every student-data policy; classes are owner-only; API routes also check ownership | migration §2-3, `src/lib/server/auth.ts` |
| S3 any teacher deletes any user | ✅ Fixed. Only `student` accounts in the caller's classes | `api/teacher/students` |
| S4 students write progress/scores/rewards | ✅ Fixed. Browser has read-only policies; writes go through the service role in `src/lib/server/progression.ts` | migration §3 |
| S5 answer keys readable | ✅ Fixed. Column privileges hide `answer_key`/`explanation`; grading and the teacher editor use the service role | migration §3 |
| S6 uploaded HTML same-origin | ✅ Fixed. CSP `sandbox` header (opaque origin even in a new tab) plus iframe sandbox without `allow-same-origin`; H5P results flow through an injected postMessage bridge; the proxy blocks `Origin: null` writes | `src/lib/activity-files.ts`, `src/lib/activity-bridge.ts`, `HtmlActivityFrame.tsx`, `src/proxy.ts` |
| S7 `NEXT_PUBLIC_` service key | ✅ Fixed. Renamed, plus `import "server-only"` | `src/lib/supabase/admin.ts` |
| S8 views bypass RLS | ✅ Fixed. `security_invoker = true` | migration §3 |
| S9 global leaderboard PII | ✅ Fixed. Class-scoped; other students' names shown as "First L."; RPC revoked | `api/leaderboards/top-students` |
| S10 zip-slip / unvalidated paths | ✅ Fixed. Safe-path checks, file-name sanitizing, staging-prefix check in confirm | `src/lib/activity-files.ts`, upload routes |
| S11 `javascript:` resource links | ✅ Fixed. http(s)/relative only, validated on write and on render | `src/lib/activity-config.ts` |
| S12 SW caches private pages | ✅ Fixed. Pages are never cached; caches clear on sign-out | `public/sw.js` |
| L1 progression state machine | ✅ Rewritten with documented rules; replays never touch other levels; approval unlocks N+1 without pre-approving it; denial = redo (only newer attempts count); `approval_status` defaults to `pending` | `src/lib/progression-rules.ts`, `src/lib/server/progression.ts` |
| L2 URL bypass of locks | ✅ Fixed. Lesson/activity pages and both submit APIs check unlock | student pages, submit routes |
| L3 notifications never created | ✅ Fixed. Created with the service role, de-duplicated | `notifyTeachers()` |
| B1 quiz scoring exploit | ✅ Fixed. Max score over all items; duplicates/unknown items ignored; required items enforced; `passing_score` 0 respected | `gradeQuiz()` |
| B2 screenshot always required | ✅ Changed. Required only when output type = photo | submit route, `ActivityPlayer` |
| B3 HTML results overwrite history | ✅ Fixed. One attempt per session (unique index), never updated; consistent score fields | `submit-html-result` |
| B4 "file" output type | ✅ Fixed. UI file input plus private `activity-submissions` bucket; teachers preview via signed URL | migration §5, `ActivityPlayer`, screenshot route |
| B5 inconsistent/racy points | ✅ Fixed. Flat 10 points per passed graded activity, unique per activity; star per approved level; all three badges now awarded | `progression.ts`, migration §4 |
| F1 per-class graph | ✅ Fixed. Correct column, teacher-scoped, chunked | `api/teacher/levels-completed` |
| F2 reflections not wired | ✅ Fixed. Prompt appears after a passing submission; friendly 409 after review | `ReflectionAfterActivity.tsx` |
| F3 upload pipeline | ✅ Fixed. Validate first, publish to a new version folder, switch `html_url`, then delete old versions recursively; upload errors detected; ZIP entry/size limits | `src/lib/server/activity-storage.ts` |
| F4 ZIP relative assets | ✅ Fixed. Served under `/api/activities/<id>/v/<version>/<zip path>`, so relative URLs resolve; versioned paths cache immutably | `api/activities/[id]/v/...` |
| F5 streaks | ⏸ Not implemented (product feature, not a bug) | n/a |
| P1 no proxy.ts | ✅ Added (session refresh + CSRF) | `src/proxy.ts` |
| P2 red tests/lint | ✅ Green; CI workflow added | `.github/workflows/ci.yml` |
| P3 schema drift | 🟡 Partly fixed. `schema.sql` now equals the final state, the prompt seed is idempotent, and checks moved to `supabase/checks/`. **Still to do:** `supabase db pull` with the CLI to capture live-only objects (`rls_auto_enable`) | `supabase/` |
| P4 auto-enroll trigger | ⏸ Unchanged by decision: fine for one teacher; enroll by LRN otherwise | n/a |
| P5 performance | ✅ Content route 31 → 3 queries; NULL ordering fixed; leaderboard and graph aggregate in one pass | routes |
| P6 duplicated helpers | ✅ Shared guards (`src/lib/server/auth.ts`), shared file helpers | `src/lib/` |
| P7 dead code/assets | ✅ Removed 4 dead lib modules, 2 unused components, `sanitize-html`, and ~66 unused/duplicate images (~25 MB) | n/a |
| P8 docs | ✅ README, `.env.example`, `RELEASE_CHECKLIST.md` rewritten. ⏸ `page.tsx` (≈2,100 lines) not split: a pure refactor with UI risk and no behavior change; best done with visual testing | n/a |

### Decisions taken for the open questions (section 6)
1. Teacher onboarding: secret sign-up code (`TEACHER_SIGNUP_CODE`), or manual SQL promotion when unset.
2. Content: one shared curriculum (all teachers may edit lessons/activities).
3. Screenshots: only when the activity's output type is "photo".
4. Denial: resets `completed`; the student must pass the required activities again (only attempts after the denial count); the level stays playable.
5. Leaderboard: per class. Students see classmates as "First L." (themselves in full); teachers see full names of their own students.
6. Deployment target: unknown, so the design works anywhere (signed uploads straight to Storage; no large request bodies).

### Known remaining risks
- HTML/H5P scores are still reported by the browser and can be forged by a determined student; teachers review attempts. Server-verified scoring would need the game logic on the server.
- ZIP extraction still runs inside the confirm request (now bounded: ≤5,000 entries, ≤400 MB uncompressed). For very large packages, move it to a background job.
- `e2e/teacher-content-management.spec.ts` was already stale (expects a role `<select>`).
- Teachers who used the old UI's "Proceed" on a student who hasn't completed a level can still do so (manual override, by design).

---

## 1. TL;DR (original audit, before remediation)

| Area | Status |
|---|---|
| Build (`next build`) | ✅ Passes |
| Type-check, app code | ✅ Clean (errors only in 3 test files) |
| Unit tests (`jest`) | ❌ 4 failing / 54 (2 suites are out of date) |
| Lint (`eslint`) | ❌ 9 errors, 10 warnings, so `npm run check` fails |
| Live DB | Essentially empty: 1 auth user (teacher), 15 levels, 3 badges, 6 reflection prompts. **Schema and RLS changes can be applied now with no data-migration risk.** |
| Security | 🔴 **Critical.** Anyone can make themselves a teacher. Any teacher can read every student's data and **delete any account**. Students can grant themselves levels, points and passes straight from the browser. |
| Core game logic | 🔴 The level progression / approval state machine is internally inconsistent: students get locked out of levels they just finished, approval can be skipped, replays re-lock levels, and stars are mostly never awarded. |
| Teacher notifications | 🔴 Never created (blocked by RLS and an early return). |
| Several features | 🔴 "File" submissions, the per-class graph and student reflections are broken or never wired up. |

**Don't deploy this to real students until Phase 0 and Phase 1 below are done.** The users are minors (LRN = Philippine Learner Reference Number), so the privacy exposure matters.

---

## 2. What the project is

A game-styled geometry learning web app (thesis project). Students sign in with an LRN or Gmail, pick an avatar, and progress through a 15-level map. Each level has lessons (PPT/PDF resources) and activities: built-in quizzes or uploaded HTML/H5P games. Finishing a level asks the teacher for approval before the next one unlocks. Teachers manage classes and content, approve levels, view attempts and screenshots, and see a leaderboard.

**Stack:** Next.js 16.5 (App Router, Turbopack), React 19, Tailwind 4, Supabase (Auth + Postgres + Storage + Realtime), `@supabase/ssr`, `adm-zip`. Tests: Jest + Playwright.

### Layout
```
src/app/page.tsx                 2,076-line client monolith: auth, onboarding, level map, settings, leaderboard
src/app/student/...              level / lesson / activity / rewards pages (server components + clients)
src/app/teacher/...              dashboard, content editor, student management, reflections
src/app/components/              HtmlActivityFrame (iframe + H5P/xAPI capture), music, PWA
src/app/api/**                   ~27 route handlers (student submit, teacher CRUD, uploads, approvals)
src/lib/                         supabase clients, activity-outcomes (progression), screenshot, prefs, i18n
supabase/schema.sql              "run-everything" schema + RLS + storage policies + seed
supabase/migrations/             2 dated migrations + verify_migration.sql (not a migration)
public/sw.js                     service worker (caches navigations + static assets)
```

### Data model (live, verified via PostgREST OpenAPI)
`player_profiles`, `app_user_roles`, `teacher_profiles`, `classes`, `class_students`, `levels`, `lessons`, `activities` (+`output_type`, `button_label`), `activity_items`, `activity_attempts` (+`text_response`), `activity_attempt_answers`, `badges`, `user_rewards`, `reflection_prompts`, `reflection_responses`, `teacher_notifications`, `user_preferences`, `level_progress`; views `teacher_class_progress_summary`, `teacher_reflection_queue`; RPCs `is_teacher`, `user_manages_class`, `leaderboard_top_students`, `teacher_visible_students`, `rls_auto_enable` (**this one is not in the repo**, so the live DB has drifted).

Buckets: `activity-html` (public, 200 MB), `lesson-resources` (public, 200 MB), `activity-screenshots` (private).

### Intended flows
- **Student:** sign up → profile/avatar → map → level N → lesson → activities → pass required activities → level "completed, pending approval" → teacher approves → level N+1 unlocks.
- **Activity scoring:** quizzes are graded server-side in `/api/activities/submit`. HTML/H5P games report their score from the browser to `/api/activities/submit-html-result`.
- **Outcomes:** [src/lib/activity-outcomes.ts](src/lib/activity-outcomes.ts) awards points, marks level completion, unlocks the next level and notifies teachers.

---

## 3. Findings

Severity: 🔴 Critical · 🟠 High · 🟡 Medium · ⚪ Low/hygiene.

### 3.1 Security

**🔴 S1. Anyone can become a teacher.**
- The registration form lets the user pick "Teacher" and writes the role from the browser: [page.tsx:829](src/app/page.tsx#L829), [page.tsx:466](src/app/page.tsx#L466).
- The RLS policy `app_user_roles_self_access` is `FOR ALL USING (auth.uid() = user_id)` ([schema.sql:545-550](supabase/schema.sql#L545-L550)), so any logged-in student can also `upsert({role:'teacher'})` on their own row from the console.
- `ensureUserBootstrap` also *upgrades* a student to teacher if `user_metadata.role === 'teacher'` ([page.tsx:456](src/app/page.tsx#L456)), and users can edit their own metadata via `auth.updateUser`.
- Impact: unlocks S2, S3, S6.

**🔴 S2. "Teacher" means global admin. There is no per-class isolation.**
- `is_teacher()` alone grants read/write on `classes`, `class_students`, all `level_progress`, all `activity_attempts` and answers, all `user_rewards`, all reflections, all screenshots, and all content.
- `user_manages_class()` returns true for *any* teacher ([schema.sql:321](supabase/schema.sql#L321)).
- `teacher_visible_students()` returns every student (name + LRN) to every teacher.
- Combined with S1: anyone who registers can read all students' PII.

**🔴 S3. Any teacher can delete any auth user, including other teachers.**
[api/teacher/students/route.ts:60-84](src/app/api/teacher/students/route.ts#L60-L84) calls `auth.admin.deleteUser(studentId)` with the service-role client. It doesn't check that the target is a student, or that the student is in one of the caller's classes. With S1, this means **anyone can wipe every account**.

**🔴 S4. Students can write their own progress, scores and rewards directly.**
These RLS policies allow it with only the public anon key and the student's own session:
- `level_progress_owner_access` is `FOR ALL` ([schema.sql:525-530](supabase/schema.sql#L525-L530)). A student can set `unlocked=true, approval_status='approved', completed=true` on all 15 levels, so the approval workflow is cosmetic.
- `activity_attempts_student_insert/update` ([schema.sql:656-667](supabase/schema.sql#L656-L667)) lets a student mark any attempt `passed=true`.
- `user_rewards_student_insert_own` ([schema.sql:716-725](supabase/schema.sql#L716-L725)) allows unlimited rows of up to 1,000 points each, so the leaderboard can be rigged.
- The server code depends on these permissions: `activity-outcomes.ts` runs with the student's session. Fixing this means moving those writes server-side (Phase 1 and Phase 2 must ship together).

**🔴 S5. Quiz answer keys are readable by students.**
`activity_items_read_via_parent` ([schema.sql:627-638](supabase/schema.sql#L627-L638)) exposes every column, including `answer_key`, for published activities. The student page doesn't select it, but `supabase.from('activity_items').select('answer_key')` from the console does.

**🔴 S6. Uploaded activity HTML runs same-origin with full script access.**
- The HTML is served from `/api/activities/{id}/html` on the app origin, inside `sandbox="allow-scripts allow-same-origin"` ([activity/page.tsx:148](src/app/student/levels/[levelNumber]/activity/page.tsx#L148), [HtmlActivityFrame.tsx:194](src/app/components/HtmlActivityFrame.tsx#L194)). That sandbox is equivalent to no sandbox: the content can read the student's Supabase session (auth cookies/localStorage) and act as them.
- With S1, anyone can register as a teacher, upload a "game", and harvest every student session that opens it.
- Headers are also wrong ([html/route.ts:124-125](src/app/api/activities/[activityId]/html/route.ts#L124-L125)): `X-Frame-Options: ALLOW-FROM *` is invalid, and `frame-ancestors *` lets any website frame it.
- The assets route ([assets/[...path]/route.ts](src/app/api/activities/[activityId]/assets/[...path]/route.ts)) serves `.html`/`.svg` same-origin with no published/auth check and `Access-Control-Allow-Origin: *`.

**🟠 S7. The service-role key is named `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY`.**
[src/lib/supabase/admin.ts:5](src/lib/supabase/admin.ts#L5). The current build was checked: the key is **not** in `.next/static` (0 hits), because only server routes import `admin.ts`. But a single import from a `"use client"` file would inline full DB control into the browser bundle. Rename it and add `import "server-only"`. If any earlier deployment may have bundled it, rotate it in the Supabase dashboard.

**🟡 S8. Views bypass RLS.** `teacher_class_progress_summary` and `teacher_reflection_queue` are plain views, which run as their owner in Postgres. Any authenticated user (students too) can likely read all class stats and **all reflection text** via REST. This couldn't be confirmed with data because the tables are empty. Fix: `alter view … set (security_invoker = true)`.

**🟡 S9. The leaderboard exposes every student's full name and avatar to every logged-in user** through `leaderboard_top_students` (security definer); `?all=true` uses limit 100,000. Consider scoping it to the class and showing first name + last initial (the users are minors).

**🟡 S10. Upload path handling.** No zip-slip protection: ZIP `entryName` containing `../` goes straight into the storage key ([html/route.ts:147-148](src/app/api/teacher/activities/[activityId]/html/route.ts#L147-L148), [confirm/route.ts:185-186](src/app/api/teacher/activities/[activityId]/html/confirm/route.ts#L185-L186)). `presign` puts the raw `fileName` into the path ([presign/route.ts:90](src/app/api/teacher/activities/[activityId]/html/presign/route.ts#L90)). `confirm` accepts **any** `storagePath` in the bucket with no prefix check ([confirm/route.ts:126-137](src/app/api/teacher/activities/[activityId]/html/confirm/route.ts#L126-L137)). Student file submissions use the unsanitized `file.name` ([submit-html-result:201](src/app/api/activities/submit-html-result/route.ts#L201)).

**🟡 S11. Lesson `ppt_url` accepts any string**, including `javascript:` URLs, and is rendered as `href` ([lesson/page.tsx:94](src/app/student/levels/[levelNumber]/lesson/page.tsx#L94), [ActivityPlayer.tsx:296](src/app/student/components/ActivityPlayer.tsx#L296)).

**🟡 S12. The service worker caches authenticated pages** ([public/sw.js:37-45](public/sw.js#L37-L45)). On shared school computers, the previous user's cached `/teacher` or student pages stay viewable offline after sign-out.

### 3.2 Broken logic: level progression & approvals

**🔴 L1. The progression state machine contradicts itself.** The pieces involved are [activity-outcomes.ts:91-151](src/lib/activity-outcomes.ts#L91-L151), [level-approvals route:168-190](src/app/api/teacher/level-approvals/[studentId]/route.ts#L168-L190) and the access rule in [levels/[n]/page.tsx:91-101](src/app/student/levels/[levelNumber]/page.tsx#L91-L101) (accessible only if `unlocked && approval_status ∉ {pending, denied}`).

Trace for a fresh student (seed: L1 = unlocked+approved, L2–15 = locked+pending):
1. Student finishes L1. `wasApproved` is true, so:
   - L1 is set to **`pending`** (line 115). **The student is now locked out of L1**, which contradicts the comment on line 116.
   - L2 gets `unlocked=true` *without teacher action* (line 133).
   - A star is awarded.
   - **No teacher notification is sent** (line 156 skips it when `wasApproved`).
2. L2 is still `pending` from the seed, so it's inaccessible. Gating only "works" by accident.
3. Teacher approves L1. The route also writes **L2 `approval_status='approved'`** (line 180), approving a level that hasn't been played yet.
4. Student finishes L2. `wasApproved` is true again, so the same skip-notification path runs. Every completion after the first goes through this path.
5. **Replay bug:** replaying an approved level resets it to `pending`. Replaying it *again* then upserts the next level with `unlocked: false` (line 133), **re-locking a level the teacher already approved.**
6. Stars are only awarded when `!completed && wasApproved` at completion time. Approving never awards a star. **Badges are never awarded anywhere** (`calculateLevelCompletionReward` in [rewards.ts](src/lib/rewards.ts) is only used by tests).
7. The approve route doesn't check that the student is in the teacher's class, or that the level is `completed`. Its role check also excludes `admin`, unlike [lib/auth.ts](src/lib/auth.ts).
8. The `level_progress.approval_status` column **defaults to `'approved'`** ([schema.sql:265](supabase/schema.sql#L265)), so any row created by an upsert that omits the status is auto-approved.

**🟠 L2. Locked levels can be reached by URL.** `/student/levels/[n]/activity` and `/lesson` never check `level_progress` ([activity/page.tsx](src/app/student/levels/[levelNumber]/activity/page.tsx), [lesson/page.tsx](src/app/student/levels/[levelNumber]/lesson/page.tsx)). The submit APIs don't check whether the level is unlocked either.

**🔴 L3. Teacher notifications are never created.**
- They're inserted with the **student's** session ([activity-outcomes.ts:206](src/lib/activity-outcomes.ts#L206), [student/reflections/route.ts:152](src/app/api/student/reflections/route.ts#L152)), but RLS requires `auth.uid() = teacher_id` ([schema.sql:773-778](supabase/schema.sql#L773-L778)).
- Before that point, students can't read `classes` (teacher-only RLS), so the `classes(teacher_id)` join returns null and the function returns early at line 174.
- The notification badge in Student Management is therefore always empty.

### 3.3 Broken logic: scoring & submissions

**🟠 B1. Quiz scoring can be gamed** ([submit/route.ts:131-164](src/app/api/activities/submit/route.ts#L131-L164)):
- `maxScore` only sums the items the student *submitted*. Sending one correct answer scores 100%.
- Duplicate `item_id`s are counted multiple times.
- Items without an answer key accept any text as correct.
- `passing_score || 70` turns a configured `0` into 70.
- Answer rows are inserted one by one with errors ignored.

**🟡 B2. Every quiz submission requires a screenshot.** `validateScreenshotFile(null)` returns "Screenshot is required" ([submit/route.ts:97](src/app/api/activities/submit/route.ts#L97)). There's no per-activity setting for it. Confirm whether that's the intended product behavior.

**🟠 B3. HTML results overwrite attempt history** ([submit-html-result:131-139, 230-239](src/app/api/activities/submit-html-result/route.ts#L131-L139)):
- The latest attempt is *updated* instead of a new one being inserted, so a worse replay turns `passed=true` into `false` and the best score is lost.
- `session_id` is only written into a text field and never used for de-duplication; `duplicate:false` is always returned.
- The stored `score` uses `points` while the percentage uses `score`, so teacher views can disagree.
- The score is fully client-reported, so a crafted request always passes. That's inherent to browser games and needs mitigation, not a perfect fix.

**🔴 B4. The "file" output type can never work.**
- The client never sends a file: `handleModalSubmit` passes `null` ([ActivityPlayer.tsx:259-261](src/app/student/components/ActivityPlayer.tsx#L259-L261)), so the server always returns "File upload required".
- Even with a file, students uploading into `activity-html` are blocked by storage RLS (teacher-only insert, [schema.sql:873-877](supabase/schema.sql#L873-L877)).
- Allowing it there would let students overwrite activity HTML (`upsert:true`, public bucket). Submissions need their own private bucket.

**🟡 B5. Points are inconsistent and racy.** Quizzes award a flat 10 points; HTML games award their raw score (e.g. 100). That's unfair on the leaderboard. De-duplication uses the `reason` text with no unique constraint, so double-submits create duplicate rewards. Rows over 1,000 points fail RLS silently, and the student gets 0.

### 3.4 Broken features

- **🟠 F1. The per-class "Levels completed" graph is broken.** It selects `class_students.user_id` ([levels-completed/route.ts:41](src/app/api/teacher/levels-completed/route.ts#L41)), but the column is `student_id`. The error is ignored and the code silently falls back to global stats. The global path is also capped by PostgREST's 1,000-row default.
- **🟠 F2. Student reflections are not wired up.** [ReflectionPrompt.tsx](src/app/student/components/ReflectionPrompt.tsx) is never rendered and `/api/student/reflections` is never called, so the teacher Reflections page will always be empty. Also, once a teacher reviews a reflection, the student's upsert fails with a raw 500 because the update policy requires `reviewed_by is null`.
- **🟠 F3. The HTML/ZIP upload pipeline can destroy working content and misreport failures.**
  - Old files are deleted *before* the new ZIP/HTML is validated ([html/route.ts:112,186](src/app/api/teacher/activities/[activityId]/html/route.ts#L112), [confirm/route.ts:141](src/app/api/teacher/activities/[activityId]/html/confirm/route.ts#L141)). An invalid ZIP wipes a working activity.
  - `Promise.allSettled` never detects failures, because Supabase's `upload()` *resolves* with `{error}`. `assets_failed` is always 0.
  - `storage.list()` isn't recursive and is capped at 100 entries, so nested ZIP folders are never cleaned up. That causes storage leaks, and activity DELETE leaves files behind.
  - The whole ZIP (≤200 MB) is decompressed in memory inside a serverless function, risking out-of-memory errors and timeouts.
  - The legacy direct `POST /html` takes the file in the request body, which will exceed typical platform body limits.
- **🟠 F4. Multi-file ZIP assets probably don't load.** The HTML is served at `/api/activities/{id}/html`, so a relative URL like `img/a.png` resolves to `/api/activities/{id}/img/a.png`, which has no route. Assets live under `/assets/<zip path>`. Only single-file (inlined) exports work. Verify with a multi-file ZIP. Assets are also cached `immutable` for a year at stable paths, so re-uploads go stale.
- **⚪ F5. "Streaks" (from the last commit message) are not implemented anywhere.**

### 3.5 Platform / quality

- **🟡 P1. There's no `src/proxy.ts`** (Next 16 renamed `middleware` to `proxy`; see `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`). Supabase SSR relies on it to refresh auth cookies. Server components can't write cookies ([server.ts:23](src/lib/supabase/server.ts#L23) swallows the error), so after the access token expires, server pages may redirect logged-in users to `/`.
- **🟡 P2. Tests and lint are red.**
  - `activities-html-proxy.test.ts` expects JSON, but the route now returns HTML.
  - `activities-submit-html-result.test.ts` mocks are outdated.
  - TypeScript errors in `teacher-guards.test.ts`, `teacher-student-progress.test.ts` and `unlock.test.ts` (missing type imports).
  - 9 lint errors: `no-explicit-any`, set-state-in-effect in `StudentPortalMusic`, an unescaped quote in `page.tsx`.
  - [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) claims everything passes, which is stale.
- **🟡 P3. Schema management is ad hoc.**
  - `schema.sql` is a run-everything script; the live DB has `rls_auto_enable`, which isn't in the repo.
  - Migration `20260619` drops policies (`activities_update_owner`) that don't exist in `schema.sql`.
  - `schema.sql`'s `activity_type` CHECK is outdated compared with the migration.
  - `verify_migration.sql` sits in `migrations/`, where the Supabase CLI would try to run it.
  - The `app_user_roles` CHECK allows only `student|teacher`, but the TypeScript types include `admin`.
- **🟡 P4. Auto-enroll trigger** ([schema.sql:414-458](supabase/schema.sql#L414-L458)): it only enrolls when exactly one non-archived class exists *across all teachers*. With two or more teachers, nobody gets auto-enrolled.
- **🟡 P5. Performance.**
  - `/api/teacher/content` makes 1 + 2×15 sequential queries; one nested select would do.
  - The progress route orders `submitted_at desc`, which puts NULLs first, so in-progress attempts can show up as "latest".
  - `level_progress` scans aren't aggregated in SQL.
- **⚪ P6. Duplication.** `requireTeacher()` is copy-pasted into about 15 routes. `getContentType`, `findMainHtml` and `cleanOldFiles` each appear 2–3 times. `verifyActivityAccess` takes an unused `userId` and has a pointless retry loop.
- **⚪ P7. Dead code and assets.**
  - Unused: `lib/unlock.ts`, `lib/auth.ts`, `lib/reflection.ts` (tests only), `RewardAnnouncement.tsx`, `ProfileButtonWrapper.tsx`, the `sanitize-html` dependency and its type stub, `/api/user/preferences`, `/api/teacher/students/[id]/progress`, the legacy `POST /api/teacher/activities/[id]/html`.
  - `public/assets` holds duplicate image sets (`Button #N.png` vs `level-N.png`, three sets of profile icons, three copies of the auth background).
- **⚪ P8. Docs.** The README points to `.env.example`, which doesn't exist, and describes an older feature set. `page.tsx` is a 2,076-line monolith.

---

## 4. Remediation plan

Phases are ordered by risk. Phase 1 and Phase 2 **must ship together**: locking down the tables (Phase 1) breaks the current outcome code, which writes with the student's session, until it's moved server-side (Phase 2).

### Phase 0: Stop the bleeding (~half a day, do first)

1. **Rename the service key.** Change `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` to `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`, the hosting env and [admin.ts](src/lib/supabase/admin.ts). Add `import "server-only"` at the top of `admin.ts`. Rotate the key if an older deployment may have bundled it.
2. **Close teacher self-registration.**
   - Remove the Teacher toggle from the *register* form in `page.tsx` (keep it on login if you like, for routing only).
   - Stop writing `app_user_roles` from the browser.
   - Stop trusting `user_metadata.role`.
   - Assign roles in the DB:
   ```sql
   drop policy if exists "app_user_roles_self_access" on public.app_user_roles;
   drop policy if exists "app_user_roles_teacher_read_all" on public.app_user_roles;
   create policy "app_user_roles_read" on public.app_user_roles
     for select using (auth.uid() = user_id or public.is_teacher());
   -- No insert/update/delete policies: only SECURITY DEFINER code or the service role can change roles.

   create or replace function public.handle_new_auth_user()
   returns trigger language plpgsql security definer set search_path = public as $$
   begin
     insert into public.app_user_roles (user_id, role) values (new.id, 'student')
     on conflict (user_id) do nothing;
     return new;
   end $$;
   drop trigger if exists on_auth_user_created on auth.users;
   create trigger on_auth_user_created after insert on auth.users
     for each row execute function public.handle_new_auth_user();

   -- Promote teachers deliberately (SQL editor, or a future invite-code flow):
   -- update public.app_user_roles set role = 'teacher' where user_id = '<uuid>';
   ```
   The existing single teacher already has a row and stays a teacher.
3. **Lock down `DELETE /api/teacher/students`.** Require that the target's role is `student` *and* that the target is actively enrolled in a class whose `teacher_id` is the caller. Otherwise return 403. Or remove the endpoint and deactivate enrolment instead.
4. **Fix the HTML frame headers.** Drop `X-Frame-Options: ALLOW-FROM *` and use `Content-Security-Policy: frame-ancestors 'self'`. Add a published/auth check to the assets route.
5. **Make the views RLS-aware:**
   ```sql
   alter view public.teacher_class_progress_summary set (security_invoker = true);
   alter view public.teacher_reflection_queue      set (security_invoker = true);
   ```
6. **Change the default:** `alter table public.level_progress alter column approval_status set default 'pending';`

### Phase 1: Authorization model in the DB (1–2 days)

Goal: the browser (anon key + user JWT) can only **read** what it should, and every write that matters goes through server code using the service role or `SECURITY DEFINER` RPCs.

1. **Scope teachers to their own students.** Add a helper and rewrite policies with it:
   ```sql
   create or replace function public.teaches_student(target_student uuid)
   returns boolean language sql stable security definer set search_path = public as $$
     select exists (
       select 1 from public.class_students cs
       join public.classes c on c.id = cs.class_id
       where cs.student_id = target_student and cs.is_active
         and c.teacher_id = auth.uid()
     );
   $$;
   ```
   - `classes`: `teacher_id = auth.uid()` (not `is_teacher()`).
   - `user_manages_class`: drop the `or public.is_teacher(...)` branch.
   - `player_profiles`, `level_progress`, `activity_attempts`, `activity_attempt_answers`, `user_rewards`, `reflection_responses`, and the screenshot storage SELECT: teacher access becomes `public.teaches_student(<student col>)`.
   - `teacher_visible_students()`: return only students in the caller's classes, plus a separate "find by exact LRN" RPC for enrolment.
2. **Remove direct student writes.**
   - `level_progress`: replace `FOR ALL` with `FOR SELECT USING (auth.uid() = user_id)`.
   - `activity_attempts`: student SELECT only, no INSERT/UPDATE.
   - `user_rewards`: drop `user_rewards_student_insert_own`.
   - Delete the client-side `level_progress` seeding in `page.tsx` (lines 482-496); the DB trigger already does it.
3. **Hide answer keys.** Move `answer_key` (and `explanation`, if it reveals answers) into a teacher-only table `activity_item_keys(item_id pk, answer_key, explanation)`, or revoke table SELECT and grant column-level SELECT without `answer_key`. Grading and the teacher item editor then read keys through the service role / definer RPC.
4. **Decide the content ownership model** (product decision): one shared curriculum edited by all teachers (current behavior, fine for a single school), or per-teacher ownership (`created_by = auth.uid()`). Implement the chosen one consistently in RLS and the API.
5. **Centralize API guards.** Create `src/lib/server/auth.ts` with `requireUser()`, `requireTeacher()` and `requireTeacherOfStudent(studentId)`. Delete the ~15 copies.
6. **Adopt real migrations.** Install the Supabase CLI, run `supabase db pull` to capture the live state (including `rls_auto_enable`), make every change above a dated migration, and move `verify_migration.sql` to `supabase/checks/`. Then check the result against the live DB (run in the SQL editor):
   ```sql
   select tablename, policyname, cmd, roles, qual, with_check
   from pg_policies where schemaname in ('public','storage') order by 1,2;
   ```

### Phase 2: Rewrite progression as one transactional server function (1–2 days, ships with Phase 1)

1. **Define the state machine explicitly** and document it here:
   - `unlocked` = may play.
   - `completed` = all required activities passed.
   - `approval_status` = the teacher's review of *this* level's completion (`pending | approved | denied`).
   - A level is **accessible iff `unlocked`**, never gated on its own approval.
   - Completing level N: `completed = true, approval_status = 'pending'`, notify the teacher once.
   - Approving N: N is `approved`, N+1 gets `unlocked = true` (N+1's own `approval_status` is untouched), a star is awarded once.
   - Denying N: N gets `approval_status = 'denied'`, stays unlocked so the student can retry, and `completed` resets (or not; your call).
   - Replays never change another level's `unlocked`.
2. **Implement it** as Postgres `SECURITY DEFINER` functions, or as server code using the service role, inside one transaction:
   - `record_activity_result(activity_id, session_id, score, max_score, …)`: validates that the level is unlocked, inserts the attempt (idempotent on `(student_id, activity_id, session_id)`), awards points once, evaluates completion, creates notifications.
   - `approve_level(student_id, level_number, status, note)`: checks `teaches_student`, requires `completed` (or an explicit `force`), applies the transition, awards the star once.
3. **Make rewards idempotent.** Add `user_rewards.activity_id` and unique indexes such as `(user_id, activity_id) where reward_type='points'` and `(user_id, level_id) where reward_type='star'`. Normalize points (e.g. a flat 10 per activity, or a percentage-scaled 0–10) so quizzes and games are comparable. Award badges in the same place, or remove them from the UI.
4. **Enforce unlock** on `/student/levels/[n]/activity` and `/lesson`, and inside the record function.
5. **Remove the old code.** Delete the client-side approval duplication in [StudentManagementClient.tsx:315-321](src/app/teacher/student-management/StudentManagementClient.tsx#L315-L321) (it optimistically marks N+1 approved) and refetch after mutations instead.
6. **Add tests** for every transition: unit tests for pure helpers, plus DB tests (pgTAP or a Jest suite against a local `supabase start`).

### Phase 3: Fix the broken features (1–2 days)

1. **Quiz grading:** compute `maxScore` over *all* items of the activity, de-duplicate responses by `item_id`, count unanswered required items as wrong, and use `passing_score ?? 70`. Insert answers in one batch and check the error.
2. **Screenshot requirement:** make it per-activity (reuse `output_type` for quizzes) instead of always required.
3. **HTML results:** insert one attempt per session (add a `session_id` column with a unique index), never overwrite. Compute the "best" attempt when displaying. Store `score`/`max_score` consistently. Sanity-check client scores (e.g. `max_score` must match the activity's expected max if one is configured; minimum time spent from session start).
4. **File submissions:** create a private `activity-submissions` bucket with student-own insert/select under `${uid}/…` and teacher read via `teaches_student`. Add the file input to `ActivityPlayer` and pass the file through. Sanitize file names.
5. **Levels-completed graph:** use `student_id` instead of `user_id`, check the error, and aggregate in SQL (RPC) to avoid the 1,000-row cap.
6. **Reflections:** render `ReflectionPrompt` after an activity/level pass and call `/api/student/reflections`, or remove the feature and its teacher page. Show a friendly message once a reflection has been reviewed.
7. **Upload pipeline:**
   - Validate first. Upload to a **versioned prefix** `activities/{id}/v{timestamp}/…`, switch `activities.html_url` only after everything succeeds, then delete the old version recursively (write a recursive `listAll`).
   - Check `{ error }` on every `upload()`.
   - Reject ZIP entries containing `..`, absolute paths or backslashes. Cap the entry count and total uncompressed size.
   - In `confirm`, require `storagePath` to start with `activities/{id}/` and match the presign token. Sanitize `fileName` in presign.
   - Delete the legacy direct `POST /html`.
   - Long term, unzip in a background job/Edge Function, or in the browser, instead of in the request.
8. **ZIP asset resolution:** serve the extracted tree under one prefix (e.g. `/play/{id}/{version}/index.html` plus `/play/{id}/{version}/[...path]`) so relative URLs resolve naturally. The version in the path also fixes stale caches.
9. **Lesson URLs:** validate `ppt_url` (http/https only), and cache-bust resource URLs on re-upload.

### Phase 4: Isolate untrusted activity HTML (1 day)

1. Serve activity content from a **different origin**, such as the Supabase Storage public URL or a dedicated `play.<domain>` host, never the app origin.
2. Change the iframe to `sandbox="allow-scripts"` (no `allow-same-origin`).
3. Communicate only via `postMessage`, and check `event.origin` and `event.source`.
4. To capture H5P xAPI without `contentWindow` access, inject a small bridge `<script>` **at upload time using an HTML parser** (e.g. `parse5`), not `String.replace`, which is what broke H5P before. The bridge forwards `H5P.externalDispatcher` xAPI events and answers `solvead:request-result`.
5. Remove the direct `contentWindow.H5P` polling in [HtmlActivityFrame.tsx](src/app/components/HtmlActivityFrame.tsx).

### Phase 5: Platform, quality, privacy (ongoing)

1. Add `src/proxy.ts` using the `@supabase/ssr` session-refresh pattern (read the Next 16 proxy doc first).
2. Get `npm run check` green: update the two stale suites, fix the test type imports, fix the 9 lint errors. Add CI (GitHub Actions: lint, test, build). Update `RELEASE_CHECKLIST.md`.
3. Service worker: don't cache navigations for authenticated routes (`/teacher`, `/student`, `/dashboard`), and clear caches on sign-out.
4. Privacy for minors: scope the leaderboard to the class, abbreviate names, and drop LRN from any list that doesn't need it.
5. Performance: one nested select for `/api/teacher/content`; RPCs for aggregates; order with `nullslast`.
6. Cleanup:
   - Remove dead modules, routes and the `sanitize-html` dependency.
   - De-duplicate `public/assets`.
   - Split `page.tsx` into `auth/`, `onboarding/`, `map/`, `settings/` components.
   - Add `.env.example` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `TEACHER_EMAIL`, `TEACHER_PASSWORD` (the last two are used by e2e).
   - Refresh the README.
7. Fix the auto-enroll trigger: use an invite/class code, or enroll by teacher action only.

### Suggested order of work
```
Day 1   Phase 0 (all) ─────────────────────────────── deployable on its own
Day 2-4 Phase 1 + Phase 2 together (one PR/migration set), plus tests
Day 5-6 Phase 3
Day 7   Phase 4
Then    Phase 5 continuously
```

---

## 5. How this audit was done (for reproducibility)

- Read every file under `src/` and `supabase/`, and the tests' failure output.
- Ran `tsc --noEmit`, `eslint`, `jest --ci` and `next build` locally.
- Live Supabase, **read-only** via REST: OpenAPI schema (tables/columns/RPCs), bucket configuration, per-table row counts (service key), and anonymous (anon key, no session) read probes on tables, views and RPCs. No writes were made. RLS policies could **not** be read through REST; run the `pg_policies` query in Phase 1 §6 to confirm the live policies match `schema.sql`.
- Checked `.next/static` for the service-role key value: 0 occurrences.

## 6. Open questions for the owner

1. Teacher onboarding: manual promotion, invite codes, or an email-domain allowlist?
2. Content: one shared curriculum for all teachers, or per-teacher?
3. Should every quiz require a screenshot?
4. Approval denial: should it reset `completed` and require a full redo?
5. Leaderboard visibility: global or per class? Full names or abbreviated?
6. Deployment target (Vercel?): this decides the upload size strategy and the separate-origin approach for activity HTML.
