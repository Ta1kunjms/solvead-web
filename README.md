# SolveAd Web

SolveAd is a game-inspired thesis web application built with Next.js, Tailwind CSS, and Supabase.

## Features Implemented

- Gmail login (Google OAuth) and manual registration/login (LRN + password)
- Registration fields: first name, last name, LRN, password
- First-time onboarding flow:
	- Profile icon selection
	- Confirmation prompt
	- Redirect to homepage after confirmation
- Homepage with map-style level selection using image-based level buttons
- Hover/click interaction effect for level buttons
- Top-right controls:
	- Sound toggle
	- Settings panel (language, accessibility, about)
	- Help/Info panel (how to use, game mechanics, login guide)

## Tech Stack

- Next.js (App Router, TypeScript)
- Tailwind CSS
- Supabase Auth + Postgres

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create environment file:

```bash
cp .env.example .env.local
```

3. Fill `.env.local` (see `.env.example` for every variable):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # server-only, never NEXT_PUBLIC_
NEXT_PUBLIC_APP_URL=http://localhost:3000
TEACHER_SIGNUP_CODE=choose-a-secret                # empty = teacher sign-up disabled
```

4. Database (Supabase SQL editor):

- New project: run `supabase/schema.sql` (it already reflects every migration).
- Existing project: run any file in `supabase/migrations/` you have not applied yet, in filename order.
- Then run the queries in `supabase/checks/verify_security.sql` and confirm the expected results.

5. Enable Google provider in Supabase:

- Authentication -> Providers -> Google
- Add your OAuth Client ID and Secret
- Add your site URL as a redirect URL

6. Start development server:

```bash
npm run dev
```

7. Before pushing: `npm run check` (lint + unit tests + build).

## Accounts and roles

- Every new account is a **student** (assigned by a database trigger; the browser can never choose a role).
- To become a **teacher**, register on the Teacher tab with the `TEACHER_SIGNUP_CODE`, or promote an existing account in SQL:
  `update public.app_user_roles set role = 'teacher' where user_id = '<uuid>';`
- Teachers only see and manage students enrolled in **their own classes**. Enroll students by LRN from a class page.
  Lessons and activities are a shared curriculum that every teacher can edit.

## How progression works

See `src/lib/progression-rules.ts` for the full rules. In short:

- A level is playable when it is **unlocked** (level 1 always is).
- When every published, required activity in a level has a passing attempt, the level becomes **completed** and
  **awaiting approval**, and the student's teachers get a notification.
- A teacher **approves** (unlocks the next level and awards a star) or **denies** (the student redoes the level).
- Points: 10 per passed graded activity, once per activity. Badges: First Clear, Geometry Solver (level passed with
  no failed attempts), Peace Builder (first reviewed reflection).

## Security model

- The browser (anon key + user session) can only **read** student data, and Row Level Security limits teachers to their own students.
- Progress, attempts, rewards and notifications are written by API routes using the service role, after authorization (`src/lib/server/auth.ts`).
- Quiz answer keys are not readable from the browser.
- Uploaded activity HTML is served with a CSP `sandbox` (opaque origin) and runs in a sandboxed iframe. It talks to the app only through `postMessage` (`src/lib/activity-bridge.ts`).
- `src/proxy.ts` blocks cross-origin state-changing API requests and refreshes Supabase sessions.

## Android Install

When the site is deployed over HTTPS, Android users can install it directly from Chrome:

1. Open the site in Chrome on Android.
2. Wait for Chrome to show the install prompt, or open the browser menu and choose Install app / Add to Home screen.
3. Launch SolveAd from the home screen icon to use it like an app.

If the install option does not appear, the site usually needs a valid manifest, a service worker, and an HTTPS deployment.

## Notes

- Manual login uses an internal synthetic email format: `LRN@solvead.local`.
- Passwords are handled by Supabase Auth and are not stored directly in custom tables.
- The service worker never caches pages (shared school devices); it only caches static assets and clears on sign-out.
