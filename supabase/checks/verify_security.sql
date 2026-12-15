-- Run after applying migrations/20261216_security_and_progression.sql.
-- Every query should return the "expect" value noted beside it.

-- 1. Browser roles cannot read quiz answer keys.                         expect: false
select has_column_privilege('authenticated', 'public.activity_items', 'answer_key', 'select') as authenticated_can_read_answer_key;

-- 2. New auth users get a role from the trigger.                         expect: 1 row (on_auth_user_created)
select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;

-- 3. No browser-side write policies remain on student data.              expect: 0 rows
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('level_progress', 'activity_attempts', 'activity_attempt_answers', 'user_rewards', 'app_user_roles')
  and cmd <> 'SELECT';

-- 4. Views run with the caller's permissions.                             expect: security_invoker=true for both
select relname, reloptions from pg_class
where relname in ('teacher_class_progress_summary', 'teacher_reflection_queue');

-- 5. The global leaderboard RPC is not callable by browser roles.         expect: false, false
select has_function_privilege('anon', 'public.leaderboard_top_students(int)', 'execute') as anon,
       has_function_privilege('authenticated', 'public.leaderboard_top_students(int)', 'execute') as authenticated;

-- 6. Every auth user has a role.                                          expect: 0
select count(*) as users_without_role
from auth.users u
where not exists (select 1 from public.app_user_roles r where r.user_id = u.id);

-- 7. Full policy listing for review.
select tablename, policyname, cmd, qual, with_check
from pg_policies where schemaname in ('public', 'storage') order by 1, 2;
