"use client";

import { useCallback, useEffect, useState } from "react";
import { Panel, inputClass } from "@/components/teacher/ui";

type LevelCompletionData = {
  level_number: number;
  students_completed: number;
  students_not_completed: number;
};

type ClassItem = { id: string; name: string };

/** Per-level completion bars. Labels sit outside the bar so they stay readable at 0% and 100%. */
export function LevelsCompletedGraph({ initialClasses }: { initialClasses?: ClassItem[] }) {
  const [data, setData] = useState<LevelCompletionData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const classes = initialClasses ?? [];

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setFailed(false);
    try {
      const url = selectedClassId ? `/api/teacher/levels-completed?classId=${selectedClassId}` : "/api/teacher/levels-completed";
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch data");
      const body = await response.json();
      setData(body.data || []);
    } catch (err) {
      console.error("Error fetching levels completed:", err);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, [selectedClassId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const hasStudents = data.some((item) => item.students_completed + item.students_not_completed > 0);

  return (
    <Panel
      title="Level completion"
      id="level-completion"
      description="How many of your students have completed each level."
      actions={
        classes.length > 0 ? (
          <label className="flex items-center gap-2 text-sm text-sa-muted">
            <span className="sr-only sm:not-sr-only">Class</span>
            <select value={selectedClassId} onChange={(event) => setSelectedClassId(event.target.value)} className={`${inputClass} w-auto`}>
              <option value="">All classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    >
      {isLoading ? (
        <div className="space-y-2.5" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-6 rounded-md bg-sa-line/60 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : failed ? (
        <p className="text-sm text-sa-alert">Could not load completion data. Refresh to try again.</p>
      ) : !hasStudents ? (
        <p className="text-sm text-sa-muted">No students in this view yet. Add students to a class to see their progress here.</p>
      ) : (
        <ul className="space-y-2">
          {data.map((item) => {
            const total = item.students_completed + item.students_not_completed;
            const percent = total > 0 ? Math.round((item.students_completed / total) * 100) : 0;
            return (
              <li key={item.level_number} className="grid grid-cols-[3.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm">
                <span className="font-semibold text-sa-ink">Level {item.level_number}</span>
                <div
                  role="progressbar"
                  aria-label={`Level ${item.level_number} completion`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  className="h-2.5 overflow-hidden rounded-full bg-sa-hover"
                >
                  <div className="h-full rounded-full bg-gradient-to-r from-sa-accent to-sa-accent-dark" style={{ width: `${percent}%` }} />
                </div>
                <span className="text-right text-xs text-sa-muted tabular-nums">
                  <span className="font-semibold text-sa-ink">{item.students_completed}</span> / {total} done
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
