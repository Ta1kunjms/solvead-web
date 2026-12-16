'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { useConfirm, useToast } from "@/components/teacher/feedback"
import { Badge, ButtonLink, Empty, Notice, PageHeader, Panel, Scroll, StatCard, btn, inputClass, labelClass } from "@/components/teacher/ui"
import { Tabs } from "@/components/teacher/Tabs"

type ClassRecord = {
  id: string
  class_name: string
  section: string | null
  grade_level: string | null
  archived: boolean
  created_at: string
  updated_at: string
}

type SummaryRecord = {
  class_id: string
  class_name: string
  section: string | null
  student_count: number
  average_best_score: number
  last_progress_at: string | null
}

type RosterRecord = {
  student_id: string
  enrolled_at: string
  is_active: boolean
  first_name: string | null
  last_name: string | null
  lrn: string | null
  completed_levels: number
  best_score: number | null
}

type ClassPayload = {
  class: ClassRecord
  summary: SummaryRecord | null
  roster: RosterRecord[]
  total_visible_students?: number | null
  total_visible_students_error?: string | null
}

export function ClassDetailPanel({ classId }: { classId: string }) {
  const toast = useToast()
  const confirm = useConfirm()
  const supabase = useMemo(() => getSupabaseBrowserClient(), [])
  const [data, setData] = useState<ClassPayload | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [addLrn, setAddLrn] = useState("")
  const [tab, setTab] = useState("roster")
  const rosterIdsRef = useRef<Set<string>>(new Set())
  const refreshTimerRef = useRef<number | null>(null)

  const [form, setForm] = useState({
    class_name: "",
    section: "",
    grade_level: "",
    archived: false,
  })

  const fetchClass = useCallback(async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/teacher/classes/${classId}`)
      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to load class")
        return
      }

      const payload: ClassPayload = await response.json()
      setData(payload)
      setForm({
        class_name: payload.class.class_name,
        section: payload.class.section || "",
        grade_level: payload.class.grade_level || "",
        archived: payload.class.archived,
      })
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setIsLoading(false)
    }
  }, [classId])

  useEffect(() => {
    void fetchClass()
  }, [fetchClass])

  useEffect(() => {
    rosterIdsRef.current = new Set((data?.roster ?? []).map((student) => student.student_id))
  }, [data])

  useEffect(() => {
    if (!supabase) {
      return
    }

    const scheduleRefresh = (candidateId: string | null) => {
      if (!candidateId || !rosterIdsRef.current.has(candidateId)) {
        return
      }

      if (refreshTimerRef.current !== null) {
        return
      }

      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null
        void fetchClass()
      }, 500)
    }

    const channel = supabase
      .channel(`teacher-class-progress-${classId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "activity_attempts" },
        (payload) => {
          const row = (payload.new ?? payload.old ?? {}) as { student_id?: string }
          scheduleRefresh(row.student_id ?? null)
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "level_progress" },
        (payload) => {
          const row = (payload.new ?? payload.old ?? {}) as { user_id?: string }
          scheduleRefresh(row.user_id ?? null)
        },
      )
      .subscribe()

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }

      void supabase.removeChannel(channel)
    }
  }, [classId, fetchClass, supabase])

  const roster = useMemo(() => data?.roster ?? [], [data])

  const saveClass = async () => {
    setSaving(true)
    setError(null)
    try {
      const className = form.class_name.trim()
      const section = form.section.trim()
      const gradeLevel = form.grade_level.trim()

      if (!className) {
        setError("Class name is required")
        setSaving(false)
        return
      }

      const response = await fetch(`/api/teacher/classes/${classId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          class_name: className,
          section,
          grade_level: gradeLevel,
          archived: form.archived,
        }),
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to update class")
        return
      }

      await fetchClass()
      toast("Class details saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSaving(false)
    }
  }

  const addStudent = async () => {
    const trimmedLrn = addLrn.trim()
    if (!trimmedLrn) {
      setError("Student LRN is required")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/teacher/classes/${classId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lrn: trimmedLrn }),
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to add student")
        return
      }

      setAddLrn("")
      await fetchClass()
      toast("Student added to the class.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSaving(false)
    }
  }

  const removeStudent = async (studentId: string) => {
    const ok = await confirm({
      title: "Remove this student from the class?",
      message: "Their account and progress are kept. You can add them back later with their LRN.",
      confirmLabel: "Remove from class",
    })
    if (!ok) {
      return
    }
    setSaving(true)
    try {
      const response = await fetch(`/api/teacher/classes/${classId}/students`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to remove student")
        return
      }

      await fetchClass()
      toast("Student removed from the class.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return <p className="text-sm text-sa-muted">Loading class…</p>
  }

  if (!data) {
    return (
      <Empty title="Class not found" action={<ButtonLink href="/teacher/classes">Back to classes</ButtonLink>}>
        It may have been removed, or it belongs to another teacher.
      </Empty>
    )
  }

  const copyFirstNames = async () => {
    const names = roster.map((student) => student.first_name || "Student").join("\n")
    try {
      await navigator.clipboard.writeText(names)
      toast(`Copied ${roster.length} first name${roster.length === 1 ? "" : "s"}.`)
    } catch {
      toast("Could not copy. Select the names manually instead.", false)
    }
  }

  const average = Number(data.summary?.average_best_score ?? 0)

  return (
    <div>
      <PageHeader
        title={data.class.class_name}
        description={`${data.class.section ? `${data.class.section} · ` : ""}${data.class.grade_level || "No grade level set"}`}
        badges={data.class.archived ? <Badge>Archived</Badge> : <Badge kind="ok">Active</Badge>}
        actions={<ButtonLink href="/teacher/classes">All classes</ButtonLink>}
      />

      {error ? (
        <div className="mb-4">
          <Notice kind="red">{error}</Notice>
        </div>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <StatCard label="Students" value={roster.length} note="in this class" />
        <StatCard label="Average best score" value={average > 0 ? `${Math.round(average)}%` : "—"} note="across the roster" />
        <StatCard
          label="Levels completed"
          value={roster.reduce((sum, student) => sum + student.completed_levels, 0)}
          note="by everyone, in total"
        />
      </div>

      <Panel>
        <Tabs
          label="Class sections"
          selected={tab}
          onSelect={setTab}
          items={[
            {
              id: "roster",
              label: (
                <>
                  Roster <Badge>{roster.length}</Badge>
                </>
              ),
              content: (
                <div className="space-y-5">
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void addStudent()
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <label htmlFor="add-lrn" className={labelClass}>
                        Add a student by LRN
                      </label>
                      <input
                        id="add-lrn"
                        value={addLrn}
                        onChange={(event) => setAddLrn(event.target.value)}
                        placeholder="e.g. 123456789012"
                        inputMode="numeric"
                        className={inputClass}
                      />
                    </div>
                    <button type="submit" disabled={saving || !addLrn.trim()} className={btn.primary}>
                      Add student
                    </button>
                  </form>

                  {roster.length === 0 ? (
                    <Empty title="No students yet">Add students with their LRN. They must have signed in to SolveAd at least once.</Empty>
                  ) : (
                    <>
                      <div className="flex justify-end">
                        <button type="button" onClick={() => void copyFirstNames()} className={btn.small}>
                          Copy first names
                        </button>
                      </div>
                      <Scroll label="Class roster">
                        <table className="w-full min-w-[36rem] text-left text-sm">
                          <thead className="border-b border-sa-line text-xs font-semibold tracking-wide text-sa-muted uppercase">
                            <tr>
                              <th scope="col" className="py-2 pr-3">Student</th>
                              <th scope="col" className="py-2 pr-3">LRN</th>
                              <th scope="col" className="py-2 pr-3 text-right">Levels done</th>
                              <th scope="col" className="py-2 pr-3 text-right">Best score</th>
                              <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sa-line">
                            {roster.map((student) => (
                              <tr key={student.student_id}>
                                <td className="py-2.5 pr-3 font-semibold text-sa-ink">
                                  {student.first_name || "Student"} {student.last_name || ""}
                                </td>
                                <td className="py-2.5 pr-3 text-sa-muted tabular-nums">{student.lrn || "—"}</td>
                                <td className="py-2.5 pr-3 text-right tabular-nums">{student.completed_levels} / 15</td>
                                <td className="py-2.5 pr-3 text-right tabular-nums">
                                  {student.best_score !== null ? `${student.best_score}%` : "—"}
                                </td>
                                <td className="py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void removeStudent(student.student_id)}
                                    disabled={saving}
                                    className={btn.small}
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </Scroll>
                    </>
                  )}
                </div>
              ),
            },
            {
              id: "settings",
              label: "Settings",
              content: (
                <form
                  className="max-w-2xl space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveClass()
                  }}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="class-name" className={labelClass}>Class name</label>
                      <input
                        id="class-name"
                        value={form.class_name}
                        onChange={(event) => setForm({ ...form, class_name: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="class-section" className={labelClass}>Section</label>
                      <input
                        id="class-section"
                        value={form.section}
                        onChange={(event) => setForm({ ...form, section: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="class-grade" className={labelClass}>Grade level</label>
                    <input
                      id="class-grade"
                      value={form.grade_level}
                      onChange={(event) => setForm({ ...form, grade_level: event.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <label className="flex min-h-11 items-center gap-2.5 rounded-lg border border-sa-line bg-sa-bg px-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.archived}
                      onChange={(event) => setForm({ ...form, archived: event.target.checked })}
                      className="size-4 accent-[#8a4a12]"
                    />
                    Archived (hidden from your active classes; students keep their progress)
                  </label>
                  <button type="submit" disabled={saving} className={btn.primary}>
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </form>
              ),
            },
          ]}
        />
      </Panel>
    </div>
  )
}
