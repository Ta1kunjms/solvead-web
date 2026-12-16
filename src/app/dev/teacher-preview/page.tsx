import { notFound } from "next/navigation";
import { CheckCircle2, Clock, TrendingUp, Users } from "lucide-react";
import { FeedbackProvider } from "@/components/teacher/feedback";
import { TeacherShell } from "@/components/teacher/TeacherShell";
import { Badge, Empty, PageHeader, Panel, StatCard, btn } from "@/components/teacher/ui";
import { ApprovalQueue } from "@/components/teacher/ApprovalQueue";

// Development-only design preview of the teacher portal with sample data (no login, no database).
// Returns 404 in production builds.
export default function TeacherPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const pending = [
    { name: "Juan Dela Cruz", level: 3, score: 92, when: "Today, 9:41 AM" },
    { name: "Maria Santos", level: 2, score: 85, when: "Today, 8:10 AM" },
    { name: "Ahmad Ali", level: 5, score: 78, when: "Yesterday" },
  ];

  return (
    <FeedbackProvider>
      <TeacherShell name="Ana Reyes" email="ana.reyes@example.com" initialRail={false} notifications={{ approvals: 3, reflections: 2 }}>
        <PageHeader
          title="Overview"
          description="What needs you today, and how your classes are doing."
          badges={<Badge kind="ok">2 classes active</Badge>}
          actions={
            <>
              <button type="button" className={btn.secondary}>
                Add students
              </button>
              <button type="button" className={btn.primary}>
                Review approvals
              </button>
            </>
          }
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard label="Students" value={48} note="in 2 classes" href="#" icon={<Users className="size-[18px]" />} />
          <StatCard label="Awaiting approval" value={3} note="levels to review" href="#" icon={<Clock className="size-[18px]" />} />
          <StatCard label="Completed this week" value={17} note="levels" href="#" icon={<CheckCircle2 className="size-[18px]" />} />
          <StatCard label="Average best score" value="86%" note="all levels" href="#" icon={<TrendingUp className="size-[18px]" />} />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="Awaiting your approval" id="pending" description="Students who finished a level.">
            <ApprovalQueue
              items={pending.map((row, index) => ({
                studentId: `00000000-0000-4000-8000-00000000000${index}`,
                studentName: row.name,
                lrn: null,
                levelNumber: row.level,
                bestScore: row.score,
                completedAt: "2026-12-16T01:41:00Z",
              }))}
            />
          </Panel>
          <Panel title="New reflections" id="reflections">
            <Empty title="Nothing new">Reflections students submit will appear here.</Empty>
          </Panel>
        </div>
        <h2 className="mt-10 mb-3 text-sm font-bold tracking-wider text-sa-muted uppercase">Legacy classes (restyled)</h2>
        <div className="teacher-panel space-y-4 p-5">
          <p className="teacher-label">Label</p>
          <p className="teacher-metric">42</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="teacher-button">Primary</button>
            <button type="button" className="teacher-button-secondary">Secondary</button>
            <button type="button" className="teacher-button-ghost">Ghost</button>
            <button type="button" className="teacher-button-danger">Danger</button>
            <button type="button" className="teacher-filter" data-active="true">Pending (3)</button>
            <button type="button" className="teacher-filter">All (9)</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="teacher-chip">12 students</span>
            <span className="teacher-status teacher-status--success">Approved</span>
            <span className="teacher-status teacher-status--pending">Pending</span>
            <span className="teacher-status teacher-status--muted">Archived</span>
          </div>
          <input className="teacher-input" placeholder="Student LRN" />
          <p className="teacher-alert teacher-alert--error">Example error message.</p>
        </div>
      </TeacherShell>
    </FeedbackProvider>
  );
}
