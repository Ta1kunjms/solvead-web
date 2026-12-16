"use client";

import { FormEvent, useCallback, useState } from "react";
import { describeSavedFile, prepareLessonFile, uploadLessonResource } from "@/lib/lesson-resource-upload";
import type { CompressedFile } from "@/lib/compression/client";
import { formatFileSize, LESSON_FILE_ACCEPT, lessonFileTypeError } from "@/lib/upload-limits";
import { useToast } from "@/components/teacher/feedback";
import { UploadProgress, uploadStageLabel, type UploadStage } from "./UploadProgress";

type Props = {
  levelId: string;
  levelNumber: number;
  onClose: () => void;
  onSaved?: () => void;
};

export function CreateLessonForm({ levelId, levelNumber, onClose, onSaved }: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    summary: "",
    content_markdown: "",
    ppt_url: "",
  });
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [createdLessonId, setCreatedLessonId] = useState<string | null>(null);
  const [stage, setStage] = useState<UploadStage | null>(null);
  const toast = useToast();

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setIsSubmitting(true);
      setError(null);
      setStage(null);

      try {
        const title = form.title.trim();
        const summary = form.summary.trim();
        const content = form.content_markdown.trim();
        const pptUrl = form.ppt_url.trim();

        if (!title) {
          setError("Lesson title is required");
          setIsSubmitting(false);
          return;
        }

        // Compress first, so a file that cannot be used does not leave an empty lesson behind.
        let prepared: CompressedFile | null = null;
        if (resourceFile) {
          setStage({ step: "compressing", percent: 0 });
          prepared = await prepareLessonFile(resourceFile, (percent) => setStage({ step: "compressing", percent }));
        }

        let lessonId = createdLessonId;

        if (!lessonId) {
          const response = await fetch("/api/teacher/lessons", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              level_id: levelId,
              title,
              summary,
              content_markdown: content,
              ppt_url: resourceFile ? "" : pptUrl,
              is_published: false,
            }),
          });

          const data = await response.json().catch(() => ({}));

          if (!response.ok) {
            setError(data.error || "Failed to create lesson");
            setIsSubmitting(false);
            return;
          }

          lessonId = data.id;
          if (!lessonId) {
            setError("Lesson created but no id was returned");
            setIsSubmitting(false);
            return;
          }

          setCreatedLessonId(lessonId);

          if (!resourceFile) {
            onSaved?.();
            onClose();
            return;
          }
        }

        if (prepared && lessonId) {
          try {
            await uploadLessonResource({
              lessonId,
              prepared,
              onProgress: (percent) => setStage({ step: "uploading", percent }),
            });
            toast(describeSavedFile(prepared));
          } catch (uploadErr) {
            setError(
              uploadErr instanceof Error
                ? `Lesson created but resource upload failed: ${uploadErr.message}`
                : "Lesson created but resource upload failed",
            );
            setIsSubmitting(false);
            return;
          }
        }

        onSaved?.();
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
        setIsSubmitting(false);
      } finally {
        setStage(null);
      }
    },
    [levelId, form, onClose, onSaved, resourceFile, createdLessonId, toast],
  );

  return (
    <div className="teacher-modal">
      <article className="teacher-modal-card p-6">
        <h2 className="text-2xl font-semibold text-slate-900">Create Lesson for Level {levelNumber}</h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="teacher-label">Lesson Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Understanding Angles"
              className="teacher-input"
              required
            />
          </div>

          <div>
            <label className="teacher-label">Summary</label>
            <textarea
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="Brief overview of the lesson..."
              className="teacher-textarea"
              rows={2}
            />
          </div>

          <div>
            <label className="teacher-label">Content (Markdown)</label>
            <textarea
              value={form.content_markdown}
              onChange={(e) => setForm({ ...form, content_markdown: e.target.value })}
              placeholder="Lesson content in markdown format..."
              className="teacher-textarea"
              rows={4}
            />
          </div>

          <div>
            <label className="teacher-label">PPT/Resource URL</label>
            <input
              type="url"
              value={form.ppt_url}
              onChange={(e) => setForm({ ...form, ppt_url: e.target.value })}
              placeholder="https://example.com/presentation.pptx"
              className="teacher-input"
              disabled={Boolean(resourceFile)}
            />
          </div>

          <div>
            <label className="teacher-label" htmlFor="new-lesson-file">Upload lesson file</label>
            <input
              id="new-lesson-file"
              type="file"
              accept={LESSON_FILE_ACCEPT}
              disabled={isSubmitting}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setResourceFile(file);
                setError(file ? lessonFileTypeError(file.name) : null);
              }}
              className="teacher-input"
            />
            <p className="mt-1 text-xs text-slate-600">
              PPTX, PDF, DOCX, XLSX, CSV, ZIP, H5P or Lumi. Pictures are compressed on your computer before
              uploading. Limit after compressing: 25 MB.
            </p>
            {resourceFile && (
              <p className="mt-1 text-xs text-slate-600">
                Selected: {resourceFile.name} ({formatFileSize(resourceFile.size)})
              </p>
            )}
            {stage ? <UploadProgress stage={stage} /> : null}
          </div>

          {error && <p className="teacher-alert teacher-alert--error">{error}</p>}

          <div className="flex gap-2 pt-4">
            <button type="button" onClick={onClose} className="teacher-button-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="teacher-button flex-1 disabled:opacity-50">
              {stage ? uploadStageLabel(stage) : isSubmitting ? "Creating..." : "Create Lesson"}
            </button>
          </div>
        </form>
      </article>
    </div>
  );
}
