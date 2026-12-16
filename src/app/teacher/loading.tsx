// Shown inside the teacher shell while a page loads.
export default function TeacherLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading…</span>
      <div className="space-y-2" aria-hidden="true">
        <div className="h-8 w-56 rounded-lg bg-sa-line/70 motion-safe:animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded bg-sa-line/50 motion-safe:animate-pulse" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-28 rounded-xl border border-sa-line bg-sa-panel motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-72 rounded-xl border border-sa-line bg-sa-panel motion-safe:animate-pulse" aria-hidden="true" />
    </div>
  );
}
