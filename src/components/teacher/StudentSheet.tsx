"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Lock, RotateCcw, Star, Trash2, X } from "lucide-react";
import { useConfirm, useToast } from "./feedback";
import { decideLevel } from "./level-decision";
import { Badge, Empty, Notice, StatusBadge, btn, cx, fmtDate } from "./ui";

export type DirectoryStudent = {
  student_id: string;
  first_name: string;
  last_name: string;
  lrn: string | null;
  profile_icon: string | null;
  onboarding_complete: boolean;
  created_at: string;
  classes: Array<{ id: string; name: string }>;
  completed_levels: number;
  pending_levels: number;
  redo_levels: number;
  last_activity: string | null;
};

type Progress = {
  level_number: number;
  unlocked: boolean;
  completed: boolean;
  approval_status: string | null;
  approval_note: string | null;
  best_score: number | null;
};

type Attempt = {
  id: string;
  activity_title: string;
  submitted_at: string | null;
  score_percent: number | null;
  passed: boolean | null;
  screenshot: { available: boolean };
  text_response: string | null;
};

type LevelView = "locked" | "open" | "awaiting" | "approved" | "redo";

const levelView = (row: Progress | undefined, level: number): LevelView => {
  if (row?.approval_status === "denied") return "redo";
  if (row?.completed && row.approval_status === "approved") return "approved";
  if (row?.completed) return "awaiting";
  if (level === 1 || row?.unlocked) return "open";
  return "locked";
};

const LEVEL_STYLE: Record<LevelView, string> = {
  locked: "border-sa-line bg-sa-bg text-sa-muted",
  open: "border-sa-edge bg-sa-raised text-sa-ink",
  awaiting: "border-sa-warn bg-sa-warn/12 text-sa-warn",
  approved: "border-sa-ok bg-sa-ok/12 text-sa-ok",
  redo: "border-sa-alert bg-sa-alert/10 text-sa-alert",
};

const LEVEL_LABEL: Record<LevelView, string> = {
  locked: "locked",
  open: "open, not completed",
  awaiting: "completed, awaiting approval",
  approved: "approved",
  redo: "redo requested",
};

/** Side panel with one student's levels, recent attempts and account actions. */
export function StudentSheet({
  student,
  onClose,
  onChanged,
}: {
  student: DirectoryStudent | null;
  onClose: () => void;
  onChanged: (change: { deleted?: string }) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const toast = useToast();
  const confirm = useConfirm();
  const [progress, setProgress] = useState<Progress[] | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (studentId: string) => {
    setFailed(false);
    try {
      const response = await fetch(`/api/teacher/level-approvals/${studentId}`);
      if (!response.ok) throw new Error();
      const body = (await response.json()) as { progress: Progress[]; attempts: Attempt[] };
      setProgress(body.progress ?? []);
      setAttempts(body.attempts ?? []);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (student) {
      if (!el.open) el.showModal();
      setProgress(null);
      setAttempts([]);
      void load(student.student_id);
    } else if (el.open) {
      el.close();
    }
  }, [student, load]);

  const name = student ? `${student.first_name} ${student.last_name}`.trim() : "";

  const decide = async (level: number, status: "approved" | "denied") => {
    if (!student) return;
    if (status === "denied") {
      const ok = await confirm({
        title: `Ask ${name} to redo Level ${level}?`,
        message: "The level stays open; the student must pass its required activities again.",
        confirmLabel: "Ask for a redo",
      });
      if (!ok) return;
    }
    setBusy(`level-${level}`);
    try {
      await decideLevel(student.student_id, level, status);
      toast(status === "approved" ? `Level ${level} approved for ${name}.` : `Level ${level} sent back to ${name} for a redo.`);
      await load(student.student_id);
      onChanged({});
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save.", false);
    } finally {
      setBusy(null);
    }
  };

  const openSubmission = async (attemptId: string) => {
    if (!student) return;
    // Open the tab first (synchronously) so popup blockers allow it, then point it at the signed URL.
    const tab = window.open("", "_blank");
    try {
      const response = await fetch(`/api/teacher/students/${student.student_id}/attempts/${attemptId}/screenshot`);
      const body = (await response.json().catch(() => ({}))) as { preview_url?: string; error?: string };
      if (!response.ok || !body.preview_url) throw new Error(body.error || "Could not open the submission.");
      if (tab) {
        tab.opener = null;
        tab.location.href = body.preview_url;
      }
    } catch (error) {
      tab?.close();
      toast(error instanceof Error ? error.message : "Could not open the submission.", false);
    }
  };

  const deleteAccount = async () => {
    if (!student) return;
    const ok = await confirm({
      title: `Permanently delete ${name}?`,
      message:
        "This deletes the student's account, progress, attempts, rewards and reflections. It cannot be undone. To only take them out of a class, remove them from the class roster instead.",
      confirmLabel: "Delete account",
      danger: true,
    });
    if (!ok) return;
    setBusy("delete");
    try {
      const response = await fetch("/api/teacher/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.student_id }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not delete the account.");
      toast(`${name} was deleted.`);
      onChanged({ deleted: student.student_id });
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not delete the account.", false);
    } finally {
      setBusy(null);
    }
  };

  const byLevel = new Map((progress ?? []).map((row) => [row.level_number, row]));

  return (
    <dialog
      ref={dialog}
      aria-labelledby="student-sheet-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="teacher-sheet m-0 ml-auto h-dvh max-h-none w-[min(34rem,100vw)] max-w-none border-l border-sa-line bg-sa-bg p-0 text-sa-ink backdrop:bg-sa-ink/40"
    >
      {student ? (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-sa-line bg-sa-raised px-5 py-4">
            <div className="min-w-0">
              <h2 id="student-sheet-title" className="truncate text-xl font-bold tracking-tight">
                {name || "Student"}
              </h2>
              <p className="mt-0.5 text-sm text-sa-muted">
                LRN {student.lrn || "—"}
                {student.classes.length > 0 ? ` · ${student.classes.map((item) => item.name).join(", ")}` : ""}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className={btn.icon}>
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {failed ? (
              <Notice kind="red">Could not load this student&apos;s progress. Close and try again.</Notice>
            ) : progress === null ? (
              <div className="grid grid-cols-5 gap-2" aria-hidden="true">
                {Array.from({ length: 15 }, (_, index) => (
                  <div key={index} className="h-14 rounded-lg bg-sa-line/60 motion-safe:animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                <section aria-labelledby="sheet-levels">
                  <h3 id="sheet-levels" className="mb-2 text-sm font-bold">
                    Levels
                  </h3>
                  <ol className="grid grid-cols-5 gap-2">
                    {Array.from({ length: 15 }, (_, index) => {
                      const level = index + 1;
                      const row = byLevel.get(level);
                      const view = levelView(row, level);
                      return (
                        <li
                          key={level}
                          aria-label={`Level ${level}: ${LEVEL_LABEL[view]}${row?.best_score != null ? `, best score ${row.best_score}%` : ""}`}
                          className={cx("flex h-14 flex-col items-center justify-center rounded-lg border text-center", LEVEL_STYLE[view])}
                        >
                          <span className="flex items-center gap-1 text-base font-bold tabular-nums">
                            {level}
                            {view === "locked" ? <Lock aria-hidden="true" className="size-3" /> : null}
                            {view === "approved" ? <Star aria-hidden="true" className="size-3 fill-current" /> : null}
                          </span>
                          <span aria-hidden="true" className="text-[10px] font-semibold">
                            {row?.best_score != null ? `${row.best_score}%` : view === "redo" ? "redo" : view === "awaiting" ? "review" : ""}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="mt-2 text-xs text-sa-muted">Green: approved · amber: awaiting you · red: redo requested · grey: locked.</p>
                </section>

                {(progress ?? []).some((row) => row.completed && row.approval_status === "pending") ? (
                  <section aria-labelledby="sheet-pending">
                    <h3 id="sheet-pending" className="mb-2 text-sm font-bold">
                      Awaiting your approval
                    </h3>
                    <ul className="divide-y divide-sa-line rounded-xl border border-sa-line bg-sa-raised px-3">
                      {(progress ?? [])
                        .filter((row) => row.completed && row.approval_status === "pending")
                        .map((row) => (
                          <li key={row.level_number} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                            <span className="text-sm">
                              <span className="font-semibold">Level {row.level_number}</span>
                              {row.best_score != null ? <span className="text-sa-muted"> · best {row.best_score}%</span> : null}
                            </span>
                            <span className="flex gap-2">
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void decide(row.level_number, "denied")}
                                className={btn.small}
                              >
                                <RotateCcw aria-hidden="true" className="size-3.5" />
                                Redo
                              </button>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void decide(row.level_number, "approved")}
                                className={btn.smallPrimary}
                              >
                                <Check aria-hidden="true" className="size-3.5" />
                                {busy === `level-${row.level_number}` ? "Saving…" : "Approve"}
                              </button>
                            </span>
                          </li>
                        ))}
                    </ul>
                  </section>
                ) : null}

                <section aria-labelledby="sheet-attempts">
                  <h3 id="sheet-attempts" className="mb-2 text-sm font-bold">
                    Recent attempts
                  </h3>
                  {attempts.length === 0 ? (
                    <Empty>No attempts yet.</Empty>
                  ) : (
                    <ul className="divide-y divide-sa-line rounded-xl border border-sa-line bg-sa-raised px-3">
                      {attempts.map((attempt) => (
                        <li key={attempt.id} className="py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{attempt.activity_title}</span>
                              <span className="block text-xs text-sa-muted">{fmtDate(attempt.submitted_at)}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              {attempt.score_percent !== null ? (
                                <Badge kind={attempt.passed ? "ok" : "red"}>
                                  {attempt.score_percent}% · {attempt.passed ? "passed" : "not passed"}
                                </Badge>
                              ) : null}
                              {attempt.screenshot.available ? (
                                <button type="button" onClick={() => void openSubmission(attempt.id)} className={btn.small}>
                                  <ExternalLink aria-hidden="true" className="size-3.5" />
                                  Submission
                                </button>
                              ) : null}
                            </span>
                          </div>
                          {attempt.text_response ? (
                            <p className="mt-1.5 rounded-lg bg-sa-bg px-3 py-2 text-sm whitespace-pre-wrap text-sa-ink">{attempt.text_response}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section aria-labelledby="sheet-danger" className="rounded-xl border border-sa-alert/40 p-4">
                  <h3 id="sheet-danger" className="text-sm font-bold text-sa-alert">
                    Danger zone
                  </h3>
                  <p className="mt-1 text-sm text-sa-muted">Deleting the account removes the student and all their data permanently.</p>
                  <button type="button" disabled={busy !== null} onClick={() => void deleteAccount()} className={cx(btn.danger, "mt-3")}>
                    <Trash2 aria-hidden="true" className="size-4" />
                    {busy === "delete" ? "Deleting…" : "Delete account"}
                  </button>
                </section>
              </>
            )}
          </div>
          <footer className="flex items-center gap-2 border-t border-sa-line bg-sa-raised px-5 py-3 text-xs text-sa-muted">
            <StatusBadge status={student.pending_levels > 0 ? "pending" : "approved"} />
            {student.completed_levels} of 15 levels completed
          </footer>
        </div>
      ) : null}
    </dialog>
  );
}
