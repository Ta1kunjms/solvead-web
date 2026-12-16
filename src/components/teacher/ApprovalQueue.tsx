"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, RotateCcw } from "lucide-react";
import type { PendingApproval } from "@/lib/server/teacher-data";
import { useConfirm, useToast } from "./feedback";
import { decideLevel } from "./level-decision";
import { Empty, StatusBadge, btn, cx, fmtDate } from "./ui";

type Props = {
  items: PendingApproval[];
  /** Compact list for the overview: no bulk actions, link to the full queue. */
  compact?: boolean;
};

const keyOf = (item: PendingApproval) => `${item.studentId}:${item.levelNumber}`;

const decide = (item: PendingApproval, status: "approved" | "denied", note?: string) =>
  decideLevel(item.studentId, item.levelNumber, status, note);

export function ApprovalQueue({ items, compact = false }: Props) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  if (items.length === 0) {
    return <Empty title="All caught up">When a student finishes a level, it appears here for your approval.</Empty>;
  }

  const approve = async (item: PendingApproval) => {
    setBusy(keyOf(item));
    try {
      await decide(item, "approved", notes[keyOf(item)]);
      toast(
        item.levelNumber < 15
          ? `${item.studentName}: Level ${item.levelNumber} approved. Level ${item.levelNumber + 1} is unlocked.`
          : `${item.studentName}: Level ${item.levelNumber} approved.`,
      );
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not approve.", false);
    } finally {
      setBusy(null);
    }
  };

  const redo = async (item: PendingApproval) => {
    const ok = await confirm({
      title: `Ask ${item.studentName} to redo Level ${item.levelNumber}?`,
      message: "The level stays open; the student must pass its required activities again before it comes back to you.",
      confirmLabel: "Ask for a redo",
    });
    if (!ok) return;
    setBusy(keyOf(item));
    try {
      await decide(item, "denied", notes[keyOf(item)]);
      toast(`${item.studentName}: Level ${item.levelNumber} sent back for a redo.`);
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save.", false);
    } finally {
      setBusy(null);
    }
  };

  const approveAll = async () => {
    const ok = await confirm({
      title: `Approve all ${items.length} levels?`,
      message: "Each student's next level will be unlocked and a star awarded.",
      confirmLabel: "Approve all",
    });
    if (!ok) return;
    setBusy("all");
    let done = 0;
    for (const item of items) {
      try {
        await decide(item, "approved");
        done += 1;
      } catch {
        // counted below
      }
    }
    setBusy(null);
    if (done > 0) toast(`Approved ${done} level${done === 1 ? "" : "s"}.`);
    if (done < items.length) toast(`${items.length - done} could not be approved. Try those again.`, false);
    router.refresh();
  };

  const shown = compact ? items.slice(0, 5) : items;

  return (
    <div className="space-y-3">
      {!compact && items.length > 1 ? (
        <div className="flex justify-end">
          <button type="button" onClick={() => void approveAll()} disabled={busy !== null} className={btn.secondary}>
            <Check aria-hidden="true" className="size-4" />
            {busy === "all" ? "Approving…" : `Approve all (${items.length})`}
          </button>
        </div>
      ) : null}
      <ul className="divide-y divide-sa-line">
        {shown.map((item) => {
          const key = keyOf(item);
          const working = busy === key || busy === "all";
          return (
            <li key={key} className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sa-ink">{item.studentName}</p>
                <p className="text-xs text-sa-muted">
                  Level {item.levelNumber}
                  {item.bestScore !== null ? ` · best score ${item.bestScore}%` : ""}
                  {item.completedAt ? ` · finished ${fmtDate(item.completedAt)}` : ""}
                  {item.lrn ? ` · LRN ${item.lrn}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                {!compact ? (
                  <label className="min-w-0 flex-1 sm:w-48 sm:flex-none">
                    <span className="sr-only">Note for {item.studentName} (optional)</span>
                    <input
                      value={notes[key] ?? ""}
                      onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))}
                      placeholder="Note (optional)"
                      maxLength={1000}
                      className="block min-h-9 w-full rounded-lg border border-sa-edge bg-sa-raised px-3 text-sm text-sa-ink placeholder:text-sa-muted focus:border-sa-accent focus:outline-none"
                    />
                  </label>
                ) : (
                  <StatusBadge status="pending" />
                )}
                <button type="button" onClick={() => void redo(item)} disabled={working} className={btn.small}>
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  Redo
                </button>
                <button type="button" onClick={() => void approve(item)} disabled={working} className={btn.smallPrimary}>
                  <Check aria-hidden="true" className="size-3.5" />
                  {busy === key ? "Saving…" : "Approve"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {compact && items.length > shown.length ? (
        <Link href="/teacher/approvals" className={cx(btn.small, "w-full")}>
          See all {items.length} waiting
        </Link>
      ) : null}
    </div>
  );
}
