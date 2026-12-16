"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BookOpen, ChevronRight, Gamepad2, Plus, Settings2 } from "lucide-react";
import { CreateLessonForm } from "../components/CreateLessonForm";
import { CreateActivityForm } from "../components/CreateActivityForm";
import { Badge, Empty, Notice, PageHeader, Panel, StatusBadge, btn, cx, inputClass, labelClass } from "@/components/teacher/ui";
import { Tabs } from "@/components/teacher/Tabs";
import { useToast } from "@/components/teacher/feedback";

type Level = { id: string; level_number: number; title: string; announcement?: string | null; geometry_focus: string };
type Lesson = { id: string; title: string; is_published: boolean };
type Activity = { id: string; title: string; activity_type: string; is_published: boolean };
type LevelContent = { level: Level; lessons: Lesson[]; activities: Activity[] };

const TAB_IDS = ["activities", "lessons", "details"] as const;
type TabId = (typeof TAB_IDS)[number];

function ContentRow({ href, title, published, meta }: { href: string; title: string; published: boolean; meta?: string }) {
  return (
    <li>
      <Link href={href} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-sa-hover">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-sa-ink">{title}</span>
          {meta ? <span className="block text-xs text-sa-muted">{meta}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <StatusBadge status={published ? "published" : "draft"} />
          <ChevronRight aria-hidden="true" className="size-4 text-sa-muted" />
        </span>
      </Link>
    </li>
  );
}

function ContentStudio() {
  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();
  const toast = useToast();
  const [content, setContent] = useState<LevelContent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [draft, setDraft] = useState<{ levelId: string; title: string; announcement: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const levelNumber = Math.min(15, Math.max(1, Number(params.get("level")) || 1));
  const tabParam = params.get("tab") as TabId | null;
  const tab: TabId = tabParam && TAB_IDS.includes(tabParam) ? tabParam : "activities";

  const setQuery = (next: { level?: number; tab?: TabId }) => {
    const query = new URLSearchParams(params.toString());
    if (next.level !== undefined) query.set("level", String(next.level));
    if (next.tab !== undefined) query.set("tab", next.tab);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  const fetchContent = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/teacher/content");
      if (response.status === 401 || response.status === 403) {
        router.replace("/");
        return;
      }
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Failed to load content");
      }
      setContent(await response.json());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchContent();
  }, [fetchContent]);

  const levels = [...content].sort((a, b) => a.level.level_number - b.level.level_number);
  const selected = levels.find((item) => item.level.level_number === levelNumber) ?? levels[0];
  const editing = selected && draft?.levelId === selected.level.id ? draft : null;

  const saveLevel = async () => {
    if (!selected || !editing) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/teacher/levels/${selected.level.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editing.title, announcement: editing.announcement }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Could not save the level.");
      }
      setDraft(null);
      toast(`Level ${selected.level.level_number} saved.`);
      await fetchContent();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save the level.", false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Levels & activities" description="Pick a level, then manage its activities, lessons and the note students see." />
      {error ? <Notice kind="red">{error}</Notice> : null}

      <nav aria-label="Levels" className="mb-6">
        {isLoading ? (
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-15" aria-hidden="true">
            {Array.from({ length: 15 }, (_, index) => (
              <div key={index} className="h-16 rounded-xl bg-sa-line/60 motion-safe:animate-pulse" />
            ))}
          </div>
        ) : (
          <ul className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-15">
            {levels.map((item) => {
              const on = selected?.level.id === item.level.id;
              const drafts = [...item.lessons, ...item.activities].filter((entry) => !entry.is_published).length;
              return (
                <li key={item.level.id}>
                  <button
                    type="button"
                    onClick={() => setQuery({ level: item.level.level_number })}
                    aria-current={on ? "true" : undefined}
                    aria-label={`Level ${item.level.level_number}: ${item.activities.length} activities, ${item.lessons.length} lessons`}
                    className={cx(
                      "flex h-16 w-full flex-col items-center justify-center rounded-xl border text-center motion-safe:transition-colors",
                      on ? "border-sa-accent-dark bg-sa-accent-dark text-white shadow-md" : "border-sa-line bg-sa-raised text-sa-ink hover:border-sa-edge",
                    )}
                  >
                    <span className="text-lg leading-none font-bold tabular-nums">{item.level.level_number}</span>
                    <span className={cx("mt-1 text-[11px] font-medium tabular-nums", on ? "text-white/85" : "text-sa-muted")}>
                      {item.activities.length}a · {item.lessons.length}l{drafts > 0 ? " ·" : ""}
                      {drafts > 0 ? <span className={on ? "text-white" : "text-sa-warn"}> {drafts}d</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-sa-muted">a = activities, l = lessons, d = drafts not yet visible to students.</p>
      </nav>

      {selected ? (
        <Panel
          title={
            selected.level.title && selected.level.title !== `Level ${selected.level.level_number}`
              ? `Level ${selected.level.level_number}: ${selected.level.title}`
              : `Level ${selected.level.level_number}`
          }
          id="level-panel"
          description={selected.level.geometry_focus}
        >
          <Tabs
            label={`Level ${selected.level.level_number} content`}
            selected={tab}
            onSelect={(id) => setQuery({ tab: id as TabId })}
            items={[
              {
                id: "activities",
                label: (
                  <>
                    <Gamepad2 aria-hidden="true" className="size-4" />
                    Activities <Badge>{selected.activities.length}</Badge>
                  </>
                ),
                content: (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <button type="button" onClick={() => setShowActivityForm(true)} className={btn.primary}>
                        <Plus aria-hidden="true" className="size-4" />
                        New activity
                      </button>
                    </div>
                    {selected.activities.length === 0 ? (
                      <Empty title="No activities yet">Students need at least one published, required activity to complete this level.</Empty>
                    ) : (
                      <ul className="divide-y divide-sa-line">
                        {selected.activities.map((activity) => (
                          <ContentRow
                            key={activity.id}
                            href={`/teacher/content/activities/${activity.id}`}
                            title={activity.title}
                            published={activity.is_published}
                            meta={activity.activity_type.replace(/_/g, " ")}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                ),
              },
              {
                id: "lessons",
                label: (
                  <>
                    <BookOpen aria-hidden="true" className="size-4" />
                    Lessons <Badge>{selected.lessons.length}</Badge>
                  </>
                ),
                content: (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <button type="button" onClick={() => setShowLessonForm(true)} className={btn.primary}>
                        <Plus aria-hidden="true" className="size-4" />
                        New lesson
                      </button>
                    </div>
                    {selected.lessons.length === 0 ? (
                      <Empty title="No lessons yet">Add a lesson with notes or a slide deck for students to read before the activities.</Empty>
                    ) : (
                      <ul className="divide-y divide-sa-line">
                        {selected.lessons.map((lesson) => (
                          <ContentRow key={lesson.id} href={`/teacher/content/lessons/${lesson.id}`} title={lesson.title} published={lesson.is_published} />
                        ))}
                      </ul>
                    )}
                  </div>
                ),
              },
              {
                id: "details",
                label: (
                  <>
                    <Settings2 aria-hidden="true" className="size-4" />
                    Level details
                  </>
                ),
                content: (
                  <form
                    className="max-w-2xl space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveLevel();
                    }}
                  >
                    <div>
                      <label htmlFor="level-title" className={labelClass}>
                        Title
                      </label>
                      <input
                        id="level-title"
                        className={inputClass}
                        value={editing?.title ?? selected.level.title}
                        onChange={(event) =>
                          setDraft({
                            levelId: selected.level.id,
                            title: event.target.value,
                            announcement: editing?.announcement ?? selected.level.announcement ?? "",
                          })
                        }
                      />
                    </div>
                    <div>
                      <label htmlFor="level-announcement" className={labelClass}>
                        Note for students
                      </label>
                      <textarea
                        id="level-announcement"
                        rows={4}
                        className={inputClass}
                        placeholder="Shown at the top of this level, e.g. a reminder or instructions."
                        value={editing?.announcement ?? selected.level.announcement ?? ""}
                        onChange={(event) =>
                          setDraft({
                            levelId: selected.level.id,
                            title: editing?.title ?? selected.level.title,
                            announcement: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="flex gap-2">
                      <button type="submit" disabled={!editing || saving} className={btn.primary}>
                        {saving ? "Saving…" : "Save level"}
                      </button>
                      {editing ? (
                        <button type="button" onClick={() => setDraft(null)} className={btn.secondary}>
                          Discard changes
                        </button>
                      ) : null}
                    </div>
                  </form>
                ),
              },
            ]}
          />
        </Panel>
      ) : !isLoading ? (
        <Empty title="No levels found">The 15 levels are created by the database setup (supabase/schema.sql).</Empty>
      ) : null}

      {showLessonForm && selected ? (
        <CreateLessonForm
          levelId={selected.level.id}
          levelNumber={selected.level.level_number}
          onClose={() => setShowLessonForm(false)}
          onSaved={() => void fetchContent()}
        />
      ) : null}
      {showActivityForm && selected ? (
        <CreateActivityForm
          levelId={selected.level.id}
          levelNumber={selected.level.level_number}
          onClose={() => setShowActivityForm(false)}
          onSaved={() => void fetchContent()}
        />
      ) : null}
    </>
  );
}

export default function TeacherContentPage() {
  return (
    <Suspense fallback={<p className="text-sm text-sa-muted">Loading levels…</p>}>
      <ContentStudio />
    </Suspense>
  );
}
