'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { describeSavedFile, prepareLessonFile, uploadLessonResource } from "@/lib/lesson-resource-upload"
import { formatFileSize, LESSON_FILE_ACCEPT, lessonFileTypeError } from "@/lib/upload-limits"
import { UploadProgress, uploadStageLabel, type UploadStage } from "./UploadProgress"
import { useConfirm, useToast } from "@/components/teacher/feedback"

type Lesson = {
  id: string
  level_id: string
  title: string
  summary: string | null
  content_markdown: string | null
  ppt_url: string | null
  is_published: boolean
  sort_order: number
}

type Props = {
  lesson: Lesson
  levelNumber: number
  levelTitle: string
}

export function LessonEditorPanel({ lesson, levelNumber, levelTitle }: Props) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [form, setForm] = useState({
    title: lesson.title,
    summary: lesson.summary ?? "",
    ppt_url: lesson.ppt_url ?? "",
    is_published: lesson.is_published,
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [resourceUrl, setResourceUrl] = useState<string | null>(lesson.ppt_url ?? null)
  const [resourceFile, setResourceFile] = useState<File | null>(null)
  const [isUploadingResource, setIsUploadingResource] = useState(false)
  const [resourceUploadError, setResourceUploadError] = useState<string | null>(null)
  const [stage, setStage] = useState<UploadStage | null>(null)

  const saveLesson = async () => {
    setSaving(true)
    setError(null)

    try {
      const response = await fetch(`/api/teacher/lessons/${lesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to save lesson")
        return
      }

      toast("Lesson saved.")
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSaving(false)
    }
  }

  const deleteLesson = async () => {
    const ok = await confirm({
      title: "Delete this lesson?",
      message: "This cannot be undone.",
      confirmLabel: "Delete lesson",
      danger: true,
    })
    if (!ok) {
      return
    }

    setSaving(true)
    setError(null)

    try {
      const response = await fetch(`/api/teacher/lessons/${lesson.id}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        const body = await response.json()
        setError(body.error || "Failed to delete lesson")
        return
      }

      toast("Lesson deleted.")
      router.push(`/teacher/content?level=${levelNumber}&tab=lessons`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setSaving(false)
    }
  }

  const uploadResource = async () => {
    if (!resourceFile) {
      setResourceUploadError("Select a file to upload")
      return
    }

    setIsUploadingResource(true)
    setResourceUploadError(null)
    setStage({ step: "compressing", percent: 0 })

    try {
      const prepared = await prepareLessonFile(resourceFile, (percent) => setStage({ step: "compressing", percent }))
      const { ppt_url } = await uploadLessonResource({
        lessonId: lesson.id,
        prepared,
        onProgress: (percent) => setStage({ step: "uploading", percent }),
      })

      setResourceUrl(ppt_url)
      toast(describeSavedFile(prepared))
      setResourceFile(null)
      setForm((current) => ({ ...current, ppt_url }))
      router.refresh()
    } catch (err) {
      setResourceUploadError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setStage(null)
      setIsUploadingResource(false)
    }
  }

  const removeResource = async () => {
    if (!resourceUrl) {
      return
    }

    const ok = await confirm({
      title: "Remove the lesson file?",
      message: "Students will no longer see this file on the lesson.",
      confirmLabel: "Remove file",
      danger: true,
    })
    if (!ok) {
      return
    }

    setIsUploadingResource(true)
    setResourceUploadError(null)

    try {
      const response = await fetch(`/api/teacher/lessons/${lesson.id}/resource`, { method: "DELETE" })
      const body = await response.json().catch(() => ({}))

      if (!response.ok) {
        setResourceUploadError(body.error || "Failed to remove resource")
        return
      }

      setResourceUrl(null)
      setResourceFile(null)
      toast("Lesson file removed.")
      setForm((current) => ({ ...current, ppt_url: "" }))
      router.refresh()
    } catch (err) {
      setResourceUploadError(err instanceof Error ? err.message : "Unknown error")
    } finally {
      setIsUploadingResource(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && <p className="teacher-alert teacher-alert--error">{error}</p>}

      <article className="teacher-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="teacher-eyebrow">Lesson Settings</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">{form.title}</h2>
            <p className="teacher-subtitle mt-1">Level {levelNumber}: {levelTitle}</p>
          </div>
          <label className="teacher-chip">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
            />
            Published
          </label>
        </div>

        <div className="grid gap-3">
          <div>
            <label className="teacher-label">Title</label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="teacher-input"
            />
          </div>

          <div>
            <label className="teacher-label">Summary</label>
            <textarea
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="teacher-textarea"
              rows={2}
            />
          </div>

          <div>
            <label className="teacher-label">Resource URL</label>
            <input
              type="url"
              value={form.ppt_url}
              onChange={(e) => {
                const value = e.target.value
                setForm({ ...form, ppt_url: value })
                setResourceUrl(value.trim() ? value : null)
              }}
              className="teacher-input"
            />
            {resourceUrl ? (
              <a href={resourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex text-xs text-slate-600 underline">
                View current resource
              </a>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="teacher-label" htmlFor="lesson-file">Upload lesson file</label>
              <input
                id="lesson-file"
                type="file"
                accept={LESSON_FILE_ACCEPT}
                disabled={isUploadingResource}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  setResourceFile(file)
                  setResourceUploadError(file ? lessonFileTypeError(file.name) : null)
                }}
                className="teacher-input"
              />
              <p className="mt-1 text-xs text-slate-600">
                PPTX, PDF, DOCX, XLSX, CSV, ZIP, H5P or Lumi. Pictures are compressed on your computer before
                uploading. Limit after compressing: 25 MB.
              </p>
              {resourceFile ? (
                <p className="mt-1 text-xs text-slate-600">
                  Selected: {resourceFile.name} ({formatFileSize(resourceFile.size)})
                </p>
              ) : null}
            </div>
            <div className="flex items-start gap-2 sm:pt-6">
              <button
                type="button"
                onClick={uploadResource}
                disabled={isUploadingResource}
                className="teacher-button disabled:opacity-50"
              >
                {stage ? uploadStageLabel(stage) : "Upload File"}
              </button>
              <button
                type="button"
                onClick={removeResource}
                disabled={isUploadingResource || !resourceUrl}
                className="teacher-button-ghost disabled:opacity-50"
              >
                Remove
              </button>
            </div>
            {stage ? (
              <div className="sm:col-span-2">
                <UploadProgress stage={stage} />
              </div>
            ) : null}
          </div>
          {resourceUploadError && <p className="teacher-alert teacher-alert--error">{resourceUploadError}</p>}
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button onClick={saveLesson} disabled={saving} className="teacher-button disabled:opacity-50">
            {saving ? "Saving..." : "Save Lesson"}
          </button>
          <button onClick={deleteLesson} disabled={saving} className="teacher-button-danger disabled:opacity-50">
            Delete Lesson
          </button>
        </div>
      </article>

      <article className="teacher-panel p-6 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Preview</h2>
        <div>
          <p className="teacher-label">Summary</p>
          <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{form.summary || "No summary"}</p>
        </div>
      </article>
    </div>
  )
}
