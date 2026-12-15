-- Migration: 20261216_security_and_progression.sql
--
-- Security hardening + progression redesign (see project_state.md, Phases 0-2).
-- Idempotent: safe to run more than once. Paste into the Supabase SQL editor and run.
--
-- What this changes:
--   * Roles can no longer be written from the browser; every new auth user becomes a
--     'student' via trigger. Teachers are promoted server-side (sign-up code) or by SQL.
--   * Teachers only see/manage students enrolled in THEIR classes (teaches_student()).
--   * Students can no longer write level_progress, activity_attempts, answers or
--     user_rewards directly. Those writes now happen in API routes with the service role.
--   * Quiz answer keys / explanations are no longer readable by the browser.
--   * Views run with the caller's permissions (security_invoker).
--   * New columns / indexes for idempotent attempts and rewards.
--   * Private bucket for student file submissions.

begin;

-- ---------------------------------------------------------------------------
-- 1. Roles: read-only from the browser, assigned by trigger
-- ---------------------------------------------------------------------------
drop policy if exists "app_user_roles_self_access" on public.app_user_roles;
drop policy if exists "app_user_roles_teacher_read_all" on public.app_user_roles;
drop policy if exists "app_user_roles_read" on public.app_user_roles;
create policy "app_user_roles_read"
  on public.app_user_roles
  for select
  using (auth.uid() = user_id or public.is_teacher());

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.app_user_roles (user_id, role)
  values (new.id, 'student')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill: every existing auth user without a role becomes a student.
insert into public.app_user_roles (user_id, role)
select u.id, 'student'
from auth.users u
where not exists (select 1 from public.app_user_roles r where r.user_id = u.id)
on conflict (user_id) do nothing;

-- teacher_profiles: readable by self/teachers, editable by the owning teacher only.
-- Inserts are done server-side when a teacher is promoted.
drop policy if exists "teacher_profiles_self_access" on public.teacher_profiles;
drop policy if exists "teacher_profiles_read" on public.teacher_profiles;
drop policy if exists "teacher_profiles_update_own" on public.teacher_profiles;
create policy "teacher_profiles_read"
  on public.teacher_profiles
  for select
  using (auth.uid() = user_id or public.is_teacher());
create policy "teacher_profiles_update_own"
  on public.teacher_profiles
  for update
  using (auth.uid() = user_id and public.is_teacher())
  with check (auth.uid() = user_id and public.is_teacher());

-- ---------------------------------------------------------------------------
-- 2. Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.teaches_student(target_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_student is not null
    and public.is_teacher()
    and exists (
      select 1
      from public.class_students cs
      join public.classes c on c.id = cs.class_id
      where cs.student_id = target_student
        and cs.is_active
        and c.teacher_id = auth.uid()
    );
$$;

-- Storage objects are stored under "<student uuid>/...". Returns false for any
-- path whose first segment is not a uuid instead of raising.
create or replace function public.teaches_student_path(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  sid uuid;
begin
  begin
    sid := split_part(object_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  return public.teaches_student(sid);
end;
$$;

grant execute on function public.teaches_student(uuid) to authenticated;
grant execute on function public.teaches_student_path(text) to authenticated;

-- A teacher manages only the classes they own.
create or replace function public.user_manages_class(target_class uuid, target_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = target_class
      and c.teacher_id = target_user
      and public.is_teacher(target_user)
  );
$$;

-- Teacher directory: only students actively enrolled in the caller's classes.
create or replace function public.teacher_visible_students()
returns table (
  student_id uuid,
  first_name text,
  last_name text,
  lrn text,
  profile_icon text,
  onboarding_complete boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pp.user_id as student_id,
    pp.first_name,
    pp.last_name,
    pp.lrn,
    pp.profile_icon,
    pp.onboarding_complete,
    pp.created_at
  from public.player_profiles pp
  where public.is_teacher()
    and exists (
      select 1
      from public.class_students cs
      join public.classes c on c.id = cs.class_id
      where cs.student_id = pp.user_id
        and cs.is_active
        and c.teacher_id = auth.uid()
    )
  order by pp.created_at desc, pp.last_name asc, pp.first_name asc;
$$;

-- The global leaderboard RPC exposed every student's full name to anyone.
-- The app now builds a class-scoped leaderboard server-side.
revoke execute on function public.leaderboard_top_students(int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Row level security: scope teachers, remove student writes
-- ---------------------------------------------------------------------------

-- player_profiles: owner full access (onboarding), teachers read their students.
drop policy if exists "player_profiles_teacher_read" on public.player_profiles;
create policy "player_profiles_teacher_read"
  on public.player_profiles
  for select
  using (public.teaches_student(user_id));

-- level_progress: read-only from the browser.
drop policy if exists "level_progress_owner_access" on public.level_progress;
drop policy if exists "level_progress_teacher_read" on public.level_progress;
drop policy if exists "level_progress_teacher_write" on public.level_progress;
drop policy if exists "level_progress_read" on public.level_progress;
create policy "level_progress_read"
  on public.level_progress
  for select
  using (auth.uid() = user_id or public.teaches_student(user_id));

alter table public.level_progress alter column approval_status set default 'pending';

-- classes: a teacher sees and edits only the classes they own.
drop policy if exists "classes_teacher_access" on public.classes;
drop policy if exists "classes_owner_access" on public.classes;
create policy "classes_owner_access"
  on public.classes
  for all
  using (teacher_id = auth.uid() and public.is_teacher())
  with check (teacher_id = auth.uid() and public.is_teacher());

-- class_students: unchanged shape, but user_manages_class() is now owner-scoped.
drop policy if exists "class_students_owner_or_member_read" on public.class_students;
create policy "class_students_owner_or_member_read"
  on public.class_students
  for select
  using (auth.uid() = student_id or public.user_manages_class(class_id));

drop policy if exists "class_students_teacher_write" on public.class_students;
create policy "class_students_teacher_write"
  on public.class_students
  for all
  using (public.user_manages_class(class_id))
  with check (public.user_manages_class(class_id));

-- activity_attempts: read-only from the browser.
drop policy if exists "activity_attempts_student_or_teacher_read" on public.activity_attempts;
drop policy if exists "activity_attempts_student_insert" on public.activity_attempts;
drop policy if exists "activity_attempts_student_update" on public.activity_attempts;
drop policy if exists "activity_attempts_teacher_update" on public.activity_attempts;
drop policy if exists "activity_attempts_read" on public.activity_attempts;
create policy "activity_attempts_read"
  on public.activity_attempts
  for select
  using (auth.uid() = student_id or public.teaches_student(student_id));

-- activity_attempt_answers: read-only from the browser.
drop policy if exists "activity_attempt_answers_owner_or_teacher" on public.activity_attempt_answers;
drop policy if exists "activity_attempt_answers_read" on public.activity_attempt_answers;
create policy "activity_attempt_answers_read"
  on public.activity_attempt_answers
  for select
  using (
    exists (
      select 1
      from public.activity_attempts aa
      where aa.id = attempt_id
        and (aa.student_id = auth.uid() or public.teaches_student(aa.student_id))
    )
  );

-- user_rewards: read-only from the browser.
drop policy if exists "user_rewards_owner_or_teacher" on public.user_rewards;
drop policy if exists "user_rewards_student_insert_own" on public.user_rewards;
drop policy if exists "user_rewards_teacher_write" on public.user_rewards;
drop policy if exists "user_rewards_read" on public.user_rewards;
create policy "user_rewards_read"
  on public.user_rewards
  for select
  using (auth.uid() = user_id or public.teaches_student(user_id));

-- reflection_responses: students write their own; teachers read/review their students'.
drop policy if exists "reflection_responses_student_or_teacher_read" on public.reflection_responses;
create policy "reflection_responses_student_or_teacher_read"
  on public.reflection_responses
  for select
  using (auth.uid() = student_id or public.teaches_student(student_id));

drop policy if exists "reflection_responses_teacher_update" on public.reflection_responses;
create policy "reflection_responses_teacher_update"
  on public.reflection_responses
  for update
  using (public.teaches_student(student_id))
  with check (public.teaches_student(student_id));

-- activity_items: hide answer_key / explanation from the browser (column privileges).
-- Grading and the teacher editor read them with the service role.
revoke select on public.activity_items from anon, authenticated;
grant select (
  id, activity_id, prompt, item_type, options_json, max_points,
  scenario_tag, is_required, sort_order, created_at, updated_at
) on public.activity_items to authenticated;

-- Views must respect the caller's RLS.
alter view public.teacher_class_progress_summary set (security_invoker = true);
alter view public.teacher_reflection_queue set (security_invoker = true);

-- ---------------------------------------------------------------------------
-- 4. Idempotent attempts and rewards
-- ---------------------------------------------------------------------------
alter table public.activity_attempts add column if not exists session_id text;
create unique index if not exists activity_attempts_session_unique
  on public.activity_attempts (student_id, activity_id, session_id)
  where session_id is not null;

alter table public.user_rewards
  add column if not exists activity_id uuid references public.activities(id) on delete set null;

-- Remove any duplicates that would block the unique indexes (none expected on a fresh DB).
delete from public.user_rewards a
using public.user_rewards b
where a.reward_type = 'star' and b.reward_type = 'star'
  and a.user_id = b.user_id and a.level_id = b.level_id
  and a.level_id is not null and a.ctid > b.ctid;

create unique index if not exists user_rewards_points_once
  on public.user_rewards (user_id, activity_id)
  where reward_type = 'points' and activity_id is not null;
create unique index if not exists user_rewards_star_once
  on public.user_rewards (user_id, level_id)
  where reward_type = 'star' and level_id is not null;
create unique index if not exists user_rewards_badge_once
  on public.user_rewards (user_id, badge_id)
  where reward_type = 'badge' and badge_id is not null;

-- ---------------------------------------------------------------------------
-- 5. Storage
-- ---------------------------------------------------------------------------
-- Teachers can view screenshots of their own students only.
drop policy if exists "activity_screenshots_teacher_select" on storage.objects;
create policy "activity_screenshots_teacher_select"
  on storage.objects
  for select
  using (bucket_id = 'activity-screenshots' and public.teaches_student_path(name));

-- Private bucket for student file submissions ("file" output type).
-- Objects live at "<student uuid>/<activity uuid>/<file>"; uploads happen server-side.
insert into storage.buckets (id, name, public, file_size_limit)
values ('activity-submissions', 'activity-submissions', false, 26214400)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "activity_submissions_student_select_own" on storage.objects;
create policy "activity_submissions_student_select_own"
  on storage.objects
  for select
  using (
    bucket_id = 'activity-submissions'
    and auth.uid() is not null
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "activity_submissions_teacher_select" on storage.objects;
create policy "activity_submissions_teacher_select"
  on storage.objects
  for select
  using (bucket_id = 'activity-submissions' and public.teaches_student_path(name));

commit;

-- Post-migration checks (run manually):
--   select tablename, policyname, cmd, qual, with_check
--   from pg_policies where schemaname in ('public','storage') order by 1, 2;
--   select has_column_privilege('authenticated', 'public.activity_items', 'answer_key', 'select'); -- expect false
--   select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
