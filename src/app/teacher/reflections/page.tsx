'use client'

import { useEffect, useMemo, useState } from "react"
import { useToast } from "@/components/teacher/feedback"
import { Badge, Empty, Notice, PageHeader, Panel, btn, fmtDate, inputClass, labelClass } from "@/components/teacher/ui"

type ReflectionRow = {
  id: string
  student_id: string
  student_name: string
  student_lrn: string | null
  prompt_id: string
  prompt_text: string
  level_number: number | null
  level_title: string | null
  activity_title: string | null
  activity_type: string | null
  response_text: string
  teacher_feedback: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export default function TeacherReflectionsPage() {
  const toast = useToast()
  const [reflections, setReflections] = useState<ReflectionRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<"all" | "pending" | "reviewed">("pending")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const fetchReflections = async () => {
    setIsLoading(true)
    try {
      const response = await fetch("/api/teacher/reflections")
      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to load reflections")
        return
      }

      const body = await response.json()
      setReflections(body.reflections || [])
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void fetchReflections()
  }, [])

  const filteredReflections = useMemo(() => {
    if (filter === "pending") {
      return reflections.filter((item) => item.reviewed_by === null)
    }
    if (filter === "reviewed") {
      return reflections.filter((item) => item.reviewed_by !== null)
    }
    return reflections
  }, [filter, reflections])

  const pendingCount = reflections.filter((item) => item.reviewed_by === null).length
  const reviewedCount = reflections.length - pendingCount

  const saveFeedback = async (reflectionId: string) => {
    setSavingId(reflectionId)
    try {
      const response = await fetch("/api/teacher/reflections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reflectionId,
          teacher_feedback: feedbackDrafts[reflectionId] || "",
          reviewed: true,
        }),
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to save feedback")
        return
      }

      setFeedbackDrafts((current) => ({ ...current, [reflectionId]: "" }))
      await fetchReflections()
      toast("Feedback saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSavingId(null)
    }
  }

  const selected = filteredReflections.find((item) => item.id === selectedId) ?? filteredReflections[0] ?? null

  return (
    <>
      <PageHeader
        title="Reflections"
        description="Read your students' responses, add feedback, and clear the review queue."
        badges={pendingCount > 0 ? <Badge kind="warn">{pendingCount} to review</Badge> : <Badge kind="ok">All reviewed</Badge>}
      />

      {error ? (
        <div className="mb-4">
          <Notice kind="red">{error}</Notice>
        </div>
      ) : null}

      <div role="group" aria-label="Filter reflections" className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ["pending", `To review (${pendingCount})`],
            ["reviewed", `Reviewed (${reviewedCount})`],
            ["all", `All (${reflections.length})`],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setFilter(id)} className="teacher-filter" data-active={filter === id} aria-pressed={filter === id}>
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-72 rounded-xl border border-sa-line bg-sa-raised motion-safe:animate-pulse" aria-hidden="true" />
      ) : filteredReflections.length === 0 ? (
        <Empty title={filter === "pending" ? "Nothing to review" : "No reflections"}>
          {filter === "pending"
            ? "New reflections from your students will appear here."
            : "Reflections appear after students answer a prompt following an activity."}
        </Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Panel className="lg:sticky lg:top-20 lg:self-start">
            <ul aria-label="Reflections" className="-m-2 max-h-[70vh] space-y-1 overflow-y-auto p-1">
              {filteredReflections.map((item) => {
                const on = selected?.id === item.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      aria-current={on ? "true" : undefined}
                      className={`w-full rounded-lg px-3 py-2.5 text-left ${on ? "bg-sa-accent/12 ring-1 ring-sa-accent/50" : "hover:bg-sa-hover"}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-sa-ink">{item.student_name}</span>
                        {item.reviewed_by ? null : <span aria-label="not reviewed" className="size-2 shrink-0 rounded-full bg-sa-warn" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-sa-muted">{item.response_text}</span>
                      <span className="mt-1 block text-[11px] text-sa-muted">{fmtDate(item.created_at)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Panel>

          {selected ? (
            <Panel
              title={selected.student_name}
              id="reflection-detail"
              description={[
                selected.student_lrn ? `LRN ${selected.student_lrn}` : null,
                selected.level_number
                  ? `Level ${selected.level_number}${selected.level_title && selected.level_title !== `Level ${selected.level_number}` ? ` · ${selected.level_title}` : ""}`
                  : "General reflection",
                selected.activity_title,
              ]
                .filter(Boolean)
                .join(" · ")}
              actions={selected.reviewed_by ? <Badge kind="ok">Reviewed</Badge> : <Badge kind="warn">To review</Badge>}
            >
              <p className="text-xs font-semibold tracking-wide text-sa-muted uppercase">Prompt</p>
              <p className="mt-1 text-sm text-sa-ink">{selected.prompt_text}</p>
              <p className="mt-4 text-xs font-semibold tracking-wide text-sa-muted uppercase">Response · {fmtDate(selected.created_at)}</p>
              <blockquote className="mt-1 rounded-lg border-l-4 border-sa-accent bg-sa-bg px-4 py-3 text-sm whitespace-pre-wrap text-sa-ink">
                {selected.response_text}
              </blockquote>
              <form
                className="mt-5 space-y-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  void saveFeedback(selected.id)
                }}
              >
                <label htmlFor="feedback" className={labelClass}>
                  Your feedback
                </label>
                <textarea
                  id="feedback"
                  value={feedbackDrafts[selected.id] ?? selected.teacher_feedback ?? ""}
                  onChange={(event) => setFeedbackDrafts((current) => ({ ...current, [selected.id]: event.target.value }))}
                  placeholder="Praise, coaching or a next step…"
                  className={inputClass}
                  rows={4}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-sa-muted">
                    {selected.reviewed_by ? `Reviewed ${fmtDate(selected.reviewed_at)}` : "Not reviewed yet"}
                  </p>
                  <button type="submit" disabled={savingId === selected.id} className={btn.primary}>
                    {savingId === selected.id ? "Saving…" : selected.reviewed_by ? "Update feedback" : "Mark reviewed"}
                  </button>
                </div>
              </form>
            </Panel>
          ) : null}
        </div>
      )}
    </>
  )
}
