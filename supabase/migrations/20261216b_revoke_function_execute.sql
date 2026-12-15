-- Migration: 20261216b_revoke_function_execute.sql
-- Supabase security advisor (lints 0028/0029): SECURITY DEFINER functions exposed via /rest/v1/rpc.
--
-- Trigger-only functions: nobody should call these directly.
revoke execute on function public.auto_enroll_student_to_single_class() from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.seed_level_progress_for_new_user() from public, anon, authenticated;

-- Teacher directory: signed-in users only (it returns nothing for non-teachers anyway).
revoke execute on function public.teacher_visible_students() from public, anon;
grant execute on function public.teacher_visible_students() to authenticated;

-- Intentionally left executable: is_teacher, teaches_student, teaches_student_path and
-- user_manages_class are called inside RLS policies (which run as the querying role,
-- including anon) and only ever answer about the caller, returning false when signed out.
