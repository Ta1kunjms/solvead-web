"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Copy, Search } from "lucide-react";
import { useToast } from "@/components/teacher/feedback";
import { StudentSheet, type DirectoryStudent } from "@/components/teacher/StudentSheet";
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel, Scroll, btn, cx, fmtDay, inputClass } from "@/components/teacher/ui";

type Filter = "all" | "pending" | "redo" | "not-started";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "pending", label: "Awaiting approval" },
  { id: "redo", label: "Redo requested" },
  { id: "not-started", label: "Not started" },
];

export function StudentsDirectory() {
  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();
  const toast = useToast();
  const [students, setStudents] = useState<DirectoryStudent[]>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const openId = params.get("student");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/teacher/students");
      if (response.status === 401 || response.status === 403) {
        router.replace("/");
        return;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load students.");
      setStudents(body.students ?? []);
      setClasses(body.classes ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load students.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return students.filter((student) => {
      if (classId && !student.classes.some((item) => item.id === classId)) return false;
      if (filter === "pending" && student.pending_levels === 0) return false;
      if (filter === "redo" && student.redo_levels === 0) return false;
      if (filter === "not-started" && student.completed_levels > 0) return false;
      if (!needle) return true;
      return `${student.first_name} ${student.last_name} ${student.lrn ?? ""}`.toLowerCase().includes(needle);
    });
  }, [students, query, classId, filter]);

  const openStudent = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("student", id);
    else next.delete("student");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  const selected = students.find((student) => student.student_id === openId) ?? null;

  const copyNames = async () => {
    try {
      await navigator.clipboard.writeText(shown.map((student) => student.first_name).join("\n"));
      toast(`Copied ${shown.length} first name${shown.length === 1 ? "" : "s"}.`);
    } catch {
      toast("Could not copy. Select the names manually instead.", false);
    }
  };

  const pendingTotal = students.reduce((sum, student) => sum + student.pending_levels, 0);

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone in your classes. Select a student to see their levels and attempts."
        badges={<Badge>{students.length} students</Badge>}
        actions={pendingTotal > 0 ? <ButtonLink href="/teacher/approvals" kind="primary">Review {pendingTotal} approval{pendingTotal === 1 ? "" : "s"}</ButtonLink> : undefined}
      />

      {error ? (
        <div className="mb-4">
          <Notice kind="red">{error}</Notice>
        </div>
      ) : null}

      <Panel>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search by name or LRN</span>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-sa-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or LRN"
              className={cx(inputClass, "pl-9")}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-sa-muted">
            <span className="shrink-0">Class</span>
            <select value={classId} onChange={(event) => setClassId(event.target.value)} className={cx(inputClass, "w-auto min-w-40")}>
              <option value="">All classes</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void copyNames()} disabled={shown.length === 0} className={btn.secondary}>
            <Copy aria-hidden="true" className="size-4" />
            Copy first names
          </button>
        </div>

        <div role="group" aria-label="Filter students" className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" className="teacher-filter" data-active={filter === item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="h-12 rounded-lg bg-sa-line/50 motion-safe:animate-pulse" />
            ))}
          </div>
        ) : students.length === 0 ? (
          <Empty title="No students yet" action={<ButtonLink href="/teacher/classes" kind="primary">Go to classes</ButtonLink>}>
            Students appear here once they are in one of your classes. Create a class and add students by their LRN.
          </Empty>
        ) : shown.length === 0 ? (
          <Empty title="No matches">Try a different search or filter.</Empty>
        ) : (
          <Scroll label="Students">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="border-b border-sa-line text-xs font-semibold tracking-wide text-sa-muted uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-3">Student</th>
                  <th scope="col" className="py-2 pr-3">Class</th>
                  <th scope="col" className="w-48 py-2 pr-3">Progress</th>
                  <th scope="col" className="py-2 pr-3">Status</th>
                  <th scope="col" className="py-2 pr-3">Last activity</th>
                  <th scope="col" className="py-2"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sa-line">
                {shown.map((student) => {
                  const name = `${student.first_name} ${student.last_name}`.trim();
                  const percent = Math.round((student.completed_levels / 15) * 100);
                  return (
                    <tr key={student.student_id} className="hover:bg-sa-hover">
                      <td className="py-2.5 pr-3">
                        <button type="button" onClick={() => openStudent(student.student_id)} className="text-left font-semibold text-sa-ink hover:underline">
                          {name || "Student"}
                        </button>
                        <span className="block text-xs text-sa-muted tabular-nums">LRN {student.lrn || "—"}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-sa-muted">
                        {student.classes.length > 0
                          ? student.classes.map((item, index) => (
                              <span key={item.id}>
                                {index > 0 ? ", " : ""}
                                <Link href={`/teacher/classes/${item.id}`} className="hover:text-sa-ink hover:underline">
                                  {item.name}
                                </Link>
                              </span>
                            ))
                          : "—"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <div
                            role="progressbar"
                            aria-label={`${name}: ${student.completed_levels} of 15 levels`}
                            aria-valuemin={0}
                            aria-valuemax={15}
                            aria-valuenow={student.completed_levels}
                            className="h-2 flex-1 overflow-hidden rounded-full bg-sa-hover"
                          >
                            <div className="h-full rounded-full bg-gradient-to-r from-sa-accent to-sa-accent-dark" style={{ width: `${percent}%` }} />
                          </div>
                          <span className="w-10 text-right text-xs text-sa-muted tabular-nums">{student.completed_levels}/15</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="flex flex-wrap gap-1.5">
                          {student.pending_levels > 0 ? <Badge kind="warn">{student.pending_levels} awaiting</Badge> : null}
                          {student.redo_levels > 0 ? <Badge kind="red">{student.redo_levels} redo</Badge> : null}
                          {student.pending_levels === 0 && student.redo_levels === 0 ? <Badge>On track</Badge> : null}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-sa-muted">{student.last_activity ? fmtDay(student.last_activity) : "—"}</td>
                      <td className="py-2.5 text-right">
                        <button type="button" onClick={() => openStudent(student.student_id)} aria-label={`Open ${name}`} className={btn.icon}>
                          <ChevronRight aria-hidden="true" className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        )}
      </Panel>

      <StudentSheet
        student={selected}
        onClose={() => openStudent(null)}
        onChanged={({ deleted }) => {
          if (deleted) setStudents((list) => list.filter((student) => student.student_id !== deleted));
          void load();
          router.refresh();
        }}
      />
    </>
  );
}
