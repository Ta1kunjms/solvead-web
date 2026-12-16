"use client";

import { useEffect } from "react";
import { btn } from "@/components/teacher/ui";

// Shown inside the teacher shell when a page fails to render.
export default function TeacherError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Teacher page error", error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto max-w-lg rounded-xl border border-sa-line bg-sa-panel p-6 text-center">
      <h1 className="text-xl font-bold tracking-tight text-sa-ink">Something went wrong</h1>
      <p className="mt-2 text-sm leading-relaxed text-sa-muted">
        This page could not be loaded. Try again; if it keeps happening, sign out and back in.
        {error.digest ? <span className="mt-2 block text-xs">Reference: {error.digest}</span> : null}
      </p>
      <div className="mt-5 flex justify-center">
        <button type="button" onClick={reset} className={btn.primary}>
          Try again
        </button>
      </div>
    </section>
  );
}
