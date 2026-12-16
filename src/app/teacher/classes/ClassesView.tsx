"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { CreateClassForm } from "../components/CreateClassForm";
import { useToast } from "@/components/teacher/feedback";
import { Badge, Empty, PageHeader, btn, fmtDate } from "@/components/teacher/ui";

export type ClassCard = {
  id: string;
  class_name: string;
  section: string | null;
  grade_level: string | null;
  archived: boolean;
  student_count: number;
  average_best_score: number;
  last_progress_at: string | null;
};

export function ClassesView({ classes }: { classes: ClassCard[] }) {
  const router = useRouter();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const active = classes.filter((row) => !row.archived);
  const archived = classes.filter((row) => row.archived);
  const shown = showArchived ? classes : active;

  return (
    <>
      <PageHeader
        title="Classes"
        description="Your classes and their rosters. Students only appear in your portal once they are in one of your classes."
        actions={
          <button type="button" onClick={() => setCreating(true)} className={btn.primary}>
            <Plus aria-hidden="true" className="size-4" />
            New class
          </button>
        }
      />

      {archived.length > 0 ? (
        <label className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-sa-muted">
          <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} className="size-4 accent-[#8a4a12]" />
          Show {archived.length} archived class{archived.length === 1 ? "" : "es"}
        </label>
      ) : null}

      {shown.length === 0 ? (
        <Empty
          title="No classes yet"
          action={
            <button type="button" onClick={() => setCreating(true)} className={btn.primary}>
              <Plus aria-hidden="true" className="size-4" />
              Create your first class
            </button>
          }
        >
          Create a class, then add students by their LRN.
        </Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((row) => {
            const average = Number(row.average_best_score);
            return (
              <li key={row.id}>
                <Link
                  href={`/teacher/classes/${row.id}`}
                  className="group block h-full rounded-xl border border-sa-line bg-sa-raised p-5 shadow-[0_1px_3px_rgb(31_26_20/0.06)] hover:border-sa-edge hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-bold text-sa-ink">{row.class_name}</h2>
                      <p className="text-sm text-sa-muted">
                        {[row.section, row.grade_level].filter(Boolean).join(" · ") || "No section set"}
                      </p>
                    </div>
                    <ChevronRight aria-hidden="true" className="mt-1 size-5 shrink-0 text-sa-muted group-hover:text-sa-ink" />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Badge>{row.student_count} students</Badge>
                    {average > 0 ? <Badge kind="accent">Avg {Math.round(average)}%</Badge> : null}
                    {row.archived ? <Badge>Archived</Badge> : null}
                  </div>
                  <p className="mt-3 text-xs text-sa-muted">
                    {row.last_progress_at ? `Last activity ${fmtDate(row.last_progress_at)}` : "No activity yet"}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {creating ? (
        <CreateClassForm
          onClose={() => setCreating(false)}
          onSaved={() => {
            toast("Class created. Add students from its roster.");
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
