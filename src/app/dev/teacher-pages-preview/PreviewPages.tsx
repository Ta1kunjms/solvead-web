"use client";

// Dev-only: renders the real teacher pages with sample API responses (fetch is stubbed on this page only).
import { useState } from "react";
import { FeedbackProvider } from "@/components/teacher/feedback";
import { TeacherShell } from "@/components/teacher/TeacherShell";
import { StudentsDirectory } from "@/app/teacher/student-management/StudentsDirectory";
import { ClassesView } from "@/app/teacher/classes/ClassesView";
import { ClassDetailPanel } from "@/components/teacher/ClassDetailPanel";
import TeacherContentPage from "@/app/teacher/content/page";
import { LessonEditorPanel } from "@/app/teacher/components/LessonEditorPanel";
import { CreateLessonForm } from "@/app/teacher/components/CreateLessonForm";
import TeacherReflectionsPage from "@/app/teacher/reflections/page";

const C1 = "11111111-1111-4111-8111-111111111111";
const S = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const students = [
  { student_id: S(1), first_name: "Juan", last_name: "Dela Cruz", lrn: "123456789012", classes: [{ id: C1, name: "Grade 9 · Rizal" }], completed_levels: 4, pending_levels: 1, redo_levels: 0 },
  { student_id: S(2), first_name: "Maria", last_name: "Santos", lrn: "123456789013", classes: [{ id: C1, name: "Grade 9 · Rizal" }], completed_levels: 2, pending_levels: 0, redo_levels: 1 },
  { student_id: S(3), first_name: "Ahmad", last_name: "Ali", lrn: "123456789014", classes: [{ id: C1, name: "Grade 9 · Rizal" }], completed_levels: 0, pending_levels: 0, redo_levels: 0 },
].map((row) => ({ ...row, profile_icon: null, onboarding_complete: true, created_at: "2026-12-01T00:00:00Z", last_activity: "2026-12-15T08:00:00Z" }));

const progress = [
  { level_number: 1, unlocked: true, completed: true, approval_status: "approved", approval_note: null, best_score: 95 },
  { level_number: 2, unlocked: true, completed: true, approval_status: "approved", approval_note: null, best_score: 88 },
  { level_number: 3, unlocked: true, completed: true, approval_status: "approved", approval_note: null, best_score: 81 },
  { level_number: 4, unlocked: true, completed: true, approval_status: "pending", approval_note: null, best_score: 92 },
  { level_number: 5, unlocked: true, completed: false, approval_status: "pending", approval_note: null, best_score: null },
];
const levels = Array.from({ length: 15 }, (_, i) => ({
  level: { id: `L${i + 1}`, level_number: i + 1, title: `Level ${i + 1}`, geometry_focus: i < 3 ? "Lines and Angles" : "Triangles and Polygons", announcement: i === 0 ? "Bring a protractor tomorrow." : null },
  lessons: i < 4 ? [{ id: `les${i}`, title: "Introduction", is_published: true }] : [],
  activities: i < 5 ? [{ id: `act${i}a`, title: "Angle hunt", activity_type: "quiz", is_published: true }, { id: `act${i}b`, title: "Protractor game", activity_type: "game", is_published: i < 2 }] : [],
}));

const RESPONSES: Array<[RegExp, unknown]> = [
  [/\/api\/teacher\/students$/, { students, classes: [{ id: C1, name: "Grade 9 · Rizal" }], total_visible_students: 3 }],
  [/\/api\/teacher\/level-approvals\//, {
    progress,
    attempts: [
      { id: "a1", activity_title: "Angle hunt", submitted_at: "2026-12-15T08:00:00Z", score_percent: 92, passed: true, screenshot: { available: true }, text_response: null },
      { id: "a2", activity_title: "Reflection: angles at home", submitted_at: "2026-12-14T08:00:00Z", score_percent: 100, passed: true, screenshot: { available: false }, text_response: "I found right angles on my door and my notebook." },
    ],
  }],
  [/\/api\/teacher\/content$/, levels],
  [/\/api\/teacher\/reflections$/, { reflections: [
    { id: "r1", student_id: S(1), prompt_id: "p1", response_text: "The hardest part was measuring obtuse angles, but the protractor game helped me.", teacher_feedback: null, reviewed_by: null, reviewed_at: null, created_at: "2026-12-15T09:00:00Z", student_name: "Juan Dela Cruz", student_lrn: "123456789012", prompt_text: "What was the most challenging part of this activity? Why?", level_number: 3, level_title: "Level 3", activity_title: "Angle hunt", activity_type: "quiz" },
    { id: "r2", student_id: S(2), prompt_id: "p2", response_text: "I learned that a straight angle is 180 degrees.", teacher_feedback: "Great!", reviewed_by: "t", reviewed_at: "2026-12-14T10:00:00Z", created_at: "2026-12-14T09:00:00Z", student_name: "Maria Santos", student_lrn: "123456789013", prompt_text: "What did you learn?", level_number: 2, level_title: "Level 2", activity_title: null, activity_type: null },
  ] }],
  [/\/api\/teacher\/classes\/[^/]+$/, {
    class: { id: C1, class_name: "Grade 9", section: "Rizal", grade_level: "Grade 9", archived: false, created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z" },
    summary: { class_id: C1, class_name: "Grade 9", section: "Rizal", student_count: 3, average_best_score: 87, last_progress_at: "2026-12-15T08:00:00Z" },
    roster: students.map((row) => ({ student_id: row.student_id, enrolled_at: "2026-11-02T00:00:00Z", is_active: true, first_name: row.first_name, last_name: row.last_name, lrn: row.lrn, completed_levels: row.completed_levels, best_score: row.completed_levels ? 90 : null })),
    total_visible_students: 3,
  }],
];

if (typeof window !== "undefined" && !(window as unknown as { __solveadPreviewFetch?: boolean }).__solveadPreviewFetch) {
  (window as unknown as { __solveadPreviewFetch?: boolean }).__solveadPreviewFetch = true;
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = new URL(url, window.location.origin).pathname;
    const hit = RESPONSES.find(([pattern]) => pattern.test(path));
    if (hit && (!init?.method || init.method === "GET")) {
      return new Response(JSON.stringify(hit[1]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (hit) return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    return real(input, init);
  };
}

export function PreviewPages({ page }: { page: string }) {
  const [classes] = useState(() => [
    { id: C1, class_name: "Grade 9", section: "Rizal", grade_level: "Grade 9", archived: false, student_count: 3, average_best_score: 87, last_progress_at: "2026-12-15T08:00:00Z" },
    { id: "22222222-2222-4222-8222-222222222222", class_name: "Grade 9", section: "Bonifacio", grade_level: "Grade 9", archived: false, student_count: 0, average_best_score: 0, last_progress_at: null },
  ]);
  return (
    <FeedbackProvider>
      <TeacherShell name="Ana Reyes" email="ana.reyes@example.com" initialRail={false} notifications={{ approvals: 1, reflections: 1 }}>
        {page === "classes" ? <ClassesView classes={classes} /> : null}
        {page === "class" ? <ClassDetailPanel classId={C1} /> : null}
        {page === "content" ? <TeacherContentPage /> : null}
        {page === "reflections" ? <TeacherReflectionsPage /> : null}
        {page === "lesson" ? (
          <LessonEditorPanel
            lesson={{ id: C1, level_id: C1, title: "Angles in a Triangle", summary: null, content_markdown: null, ppt_url: null, is_published: false, sort_order: 1 }}
            levelNumber={4}
            levelTitle="Triangles"
          />
        ) : null}
        {page === "create-lesson" ? <CreateLessonForm levelId={C1} levelNumber={4} onClose={() => {}} /> : null}
        {page === "students" ? <StudentsDirectory /> : null}
      </TeacherShell>
    </FeedbackProvider>
  );
}
