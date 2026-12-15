"use client";

import { useEffect, useState } from "react";
import ReflectionPrompt from "./ReflectionPrompt";

type Prompt = { id: string; prompt: string };

type Props = {
  activityId: string;
  onDone: () => void;
};

/**
 * Shows one reflection prompt the student has not answered yet (activity-specific
 * prompts first, then the general ones). Renders nothing when there is none.
 */
export function ReflectionAfterActivity({ activityId, onDone }: Props) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/student/reflections?activityId=${encodeURIComponent(activityId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { prompts?: Prompt[]; answered_prompt_ids?: string[] } | null) => {
        if (cancelled) return;
        const answered = new Set(body?.answered_prompt_ids ?? []);
        setPrompt((body?.prompts ?? []).find((candidate) => !answered.has(candidate.id)) ?? null);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  useEffect(() => {
    if (loaded && !prompt) onDone();
  }, [loaded, prompt, onDone]);

  if (!loaded || !prompt) return null;

  const submit = async (responseText: string) => {
    setIsSaving(true);
    try {
      const response = await fetch("/api/student/reflections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId: prompt.id, responseText }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed to save reflection");
      }
      window.setTimeout(onDone, 1500);
    } finally {
      setIsSaving(false);
    }
  };

  return <ReflectionPrompt promptText={prompt.prompt} onSubmit={submit} onSkip={onDone} isLoading={isSaving} />;
}
