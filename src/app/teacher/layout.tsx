import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { FeedbackProvider } from "@/components/teacher/feedback";
import { RAIL_COOKIE, TeacherShell, type TeacherNotifications } from "@/components/teacher/TeacherShell";

/**
 * Teacher portal frame. Turns away anyone who is not a signed-in teacher
 * before anything renders (pages still check too), then loads only what the
 * shell displays: name, email, unread counts, sidebar preference.
 */
export default async function TeacherLayout({ children }: { children: ReactNode }) {
  const supabase = await getSupabaseServerClient();
  const cookieStore = await cookies();
  const initialRail = cookieStore.get(RAIL_COOKIE)?.value === "rail";

  if (!supabase) redirect("/");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: roleRow } = await supabase.from("app_user_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (roleRow?.role !== "teacher") redirect("/");

  const email = user.email ?? "";
  const notifications: TeacherNotifications = { approvals: 0, reflections: 0 };

  const unread = (type: string) =>
    supabase
      .from("teacher_notifications")
      .select("id", { count: "exact", head: true })
      .eq("teacher_id", user.id)
      .eq("type", type)
      .eq("is_read", false);

  const [{ data: profile }, approvals, reflections] = await Promise.all([
    supabase.from("teacher_profiles").select("first_name, last_name").eq("user_id", user.id).maybeSingle(),
    unread("level_pending_approval"),
    unread("flagged_reflection"),
  ]);

  const fullName = profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "";
  const name = fullName || email || "Teacher";
  notifications.approvals = approvals.count ?? 0;
  notifications.reflections = reflections.count ?? 0;

  return (
    <FeedbackProvider>
      <TeacherShell name={name} email={email} initialRail={initialRail} notifications={notifications}>
        {children}
      </TeacherShell>
    </FeedbackProvider>
  );
}
