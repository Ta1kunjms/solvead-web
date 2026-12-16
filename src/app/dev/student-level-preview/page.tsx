import { notFound } from "next/navigation";
import { LevelPageClient } from "@/app/student/components/LevelPageClient";
import { formatCopy, getCopy } from "@/lib/i18n";

// Development-only preview of a level's own page with sample data (no login, no database).
// ?status=awaiting or ?status=redo shows the teacher note;
// ?output=file or ?output=photo adds an activity that asks for an upload. Returns 404 in production builds.
export default async function StudentLevelPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; status?: string; output?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { lang, status, output } = await searchParams;
  const copy = getCopy(lang === "fil" ? "Filipino" : "English");

  return (
    <LevelPageClient
      levelNumber={4}
      levelTitle="Angles in a Triangle"
      lessonCount={1}
      lessonResourceUrl={null}
      activityList={
        output
          ? [{ id: "00000000-0000-4000-8000-0000000000a1", title: "Angle hunt", instructions: null, html_url: null, activity_type: "reading", output_type: output, button_label: null }]
          : []
      }
      copy={copy}
      backgroundStyle={{ backgroundImage: "url('/assets/backgrounds/level-background.webp')" }}
      baseFontSizeClass="text-base"
      statusNote={
        status === "redo"
          ? { tone: "redo", text: formatCopy(copy.mapLevelRedo, { level: 4 }) }
          : status === "awaiting"
            ? { tone: "awaiting", text: formatCopy(copy.mapLevelAwaiting, { level: 4 }) }
            : null
      }
    />
  );
}
