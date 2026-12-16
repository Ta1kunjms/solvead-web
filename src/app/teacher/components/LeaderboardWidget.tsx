"use client";

import { useEffect, useState } from "react";
import { Badge, Empty, Panel, cx } from "@/components/teacher/ui";

type LeaderboardRow = {
  rank: number;
  student_id: string;
  student_name: string;
  profile_icon: string | null;
  total_points: number;
  total_stars: number;
  levels_completed: number;
  average_score: number;
  total_time_seconds: number;
};

const MEDAL = ["bg-amber-400 text-amber-950", "bg-stone-300 text-stone-900", "bg-orange-300 text-orange-950"];

/** Class-scoped rankings for the teacher's students. `limit` trims the list (e.g. on the overview). */
export function LeaderboardWidget({ limit, title = "Rankings" }: { limit?: number; title?: string }) {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/leaderboards/top-students?all=true")
      .then((res) => {
        if (!res.ok) throw new Error("Could not load the rankings.");
        return res.json();
      })
      .then((data: { rows: LeaderboardRow[] }) => setRows(data.rows ?? []))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = typeof limit === "number" ? rows.slice(0, limit) : rows;

  return (
    <Panel title={title} id={`leaderboard-${limit ?? "all"}`} actions={<Badge>{rows.length} students</Badge>}>
      {loading ? (
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: Math.min(limit ?? 6, 6) }, (_, index) => (
            <div key={index} className="h-10 rounded-lg bg-sa-line/50 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-sa-alert">{error}</p>
      ) : shown.length === 0 ? (
        <Empty title="No rankings yet">Students appear here once they are in your classes and earn points.</Empty>
      ) : (
        <ol className="space-y-1">
          {shown.map((row) => (
            <li key={row.student_id} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-sa-hover">
              <span
                className={cx(
                  "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                  MEDAL[row.rank - 1] ?? "bg-sa-bg text-sa-muted ring-1 ring-sa-line",
                )}
              >
                {row.rank}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-sa-ink">{row.student_name}</span>
                <span className="block text-xs text-sa-muted">
                  {row.levels_completed} level{row.levels_completed === 1 ? "" : "s"} · {row.total_stars} ★
                </span>
              </span>
              <span className="shrink-0 font-bold text-sa-ink tabular-nums">{row.total_points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
