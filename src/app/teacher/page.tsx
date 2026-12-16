import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, MessageSquareText, Users } from "lucide-react";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { daysAgoIso, loadPendingApprovals } from "@/lib/server/teacher-data";
import { ApprovalQueue } from "@/components/teacher/ApprovalQueue";
import { Badge, ButtonLink, Empty, PageHeader, Panel, StatCard, fmtDate } from "@/components/teacher/ui";
import { LevelsCompletedGraph } from "./components/LevelsCompletedGraph";
import { LeaderboardWidget } from "./components/LeaderboardWidget";

type ClassSummary = {
  class_id: string;
  class_name: string;
  section: string | null;
  student_count: number;
  average_best_score: number;
  last_progress_at: string | null;
};

export default async function TeacherDashboardPage() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) redirect("/");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const weekAgo = daysAgoIso(7);

  const [{ data: roleRecord }, { data: profile }, { data: classSummaries }, { data: reflectionQueue }, { data: directory }, completedThisWeek, pending] =
    await Promise.all([
      supabase.from("app_user_roles").select("role").eq("user_id", user.id).maybeSingle(),
      supabase.from("teacher_profiles").select("first_name, last_name").eq("user_id", user.id).maybeSingle(),
      supabase
        .from("teacher_class_progress_summary")
        .select("class_id, class_name, section, student_count, average_best_score, last_progress_at")
        .eq("teacher_id", user.id),
      supabase.from("teacher_reflection_queue").select("id, reviewed_by"),
      supabase.rpc("teacher_visible_students"),
      // RLS limits level_progress to the teacher's own students.
      supabase.from("level_progress").select("user_id", { count: "exact", head: true }).eq("completed", true).gte("updated_at", weekAgo),
      loadPendingApprovals(supabase),
    ]);

  if (roleRecord?.role !== "teacher") redirect("/");

  const classes = (classSummaries ?? []) as ClassSummary[];
  const students = ((directory ?? []) as Array<{ student_id: string }>).filter(Boolean);
  const unreviewed = ((reflectionQueue ?? []) as Array<{ reviewed_by: string | null }>).filter((item) => item.reviewed_by === null).length;
  const firstName = (profile?.first_name ?? "").trim();
  const scored = classes.filter((row) => Number(row.average_best_score) > 0);
  const averageScore = scored.length > 0 ? Math.round(scored.reduce((sum, row) => sum + Number(row.average_best_score), 0) / scored.length) : null;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome, ${firstName}` : "Overview"}
        description="What needs you today, and how your classes are doing."
        badges={
          pending.length > 0 ? <Badge kind="warn">{pending.length} awaiting approval</Badge> : <Badge kind="ok">All caught up</Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          label="Students"
          value={students.length}
          note={`in ${classes.length} class${classes.length === 1 ? "" : "es"}`}
          href="/teacher/student-management"
          icon={<Users className="size-[18px]" />}
        />
        <StatCard
          label="Awaiting approval"
          value={pending.length}
          note="completed levels"
          href="/teacher/approvals"
          icon={<Clock className="size-[18px]" />}
        />
        <StatCard
          label="Completed this week"
          value={completedThisWeek.count ?? 0}
          note="levels, last 7 days"
          icon={<CheckCircle2 className="size-[18px]" />}
        />
        <StatCard
          label="Reflections to review"
          value={unreviewed}
          note={averageScore !== null ? `class average ${averageScore}%` : "no scores yet"}
          href="/teacher/reflections"
          icon={<MessageSquareText className="size-[18px]" />}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel
            title="Awaiting your approval"
            id="overview-approvals"
            description="Students who finished a level."
            actions={pending.length > 0 ? <ButtonLink href="/teacher/approvals" kind="small">Open queue</ButtonLink> : undefined}
          >
            <ApprovalQueue items={pending} compact />
          </Panel>

          <LevelsCompletedGraph initialClasses={classes.map((row) => ({ id: row.class_id, name: row.class_name }))} />
        </div>

        <div className="min-w-0 space-y-6">
          <Panel
            title="Your classes"
            id="overview-classes"
            actions={<ButtonLink href="/teacher/classes" kind="small">Manage</ButtonLink>}
          >
            {classes.length === 0 ? (
              <Empty title="No classes yet" action={<ButtonLink href="/teacher/classes" kind="primary">Create a class</ButtonLink>}>
                Create a class, then add students by their LRN.
              </Empty>
            ) : (
              <ul className="divide-y divide-sa-line">
                {classes.map((row) => (
                  <li key={row.class_id}>
                    <Link
                      href={`/teacher/classes/${row.class_id}`}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-sa-hover"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-sa-ink">
                          {row.class_name}
                          {row.section ? ` · ${row.section}` : ""}
                        </span>
                        <span className="block text-xs text-sa-muted">
                          {row.last_progress_at ? `Last activity ${fmtDate(row.last_progress_at)}` : "No activity yet"}
                        </span>
                      </span>
                      <Badge>{row.student_count} students</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <LeaderboardWidget limit={5} title="Top students" />
        </div>
      </div>
    </>
  );
}
