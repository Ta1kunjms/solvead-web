import { notFound } from "next/navigation";
import { LessonList } from "@/app/student/components/LessonList";
import { StudentPageFrame } from "@/app/student/components/StudentPageFrame";
import { getCopy } from "@/lib/i18n";

// Development-only preview of a level's lesson page with sample data. Returns 404 in production builds.
export default function StudentLessonPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <StudentPageFrame baseFontSizeClass="text-sm" brightnessMultiplier={1} darkMode={false}>
      <LessonList
        levelNumber={4}
        copy={getCopy("English")}
        lessons={[
          {
            id: "1",
            title: "Angles in a Triangle",
            summary: "Why the three angles of every triangle add up to 180 degrees.",
            content_markdown: "Cut a paper triangle, tear off its three corners, and put them side by side. They form a straight line.",
            ppt_url: "https://example.com/angles.pptx",
          },
          { id: "2", title: "Exterior Angles", summary: null, content_markdown: null, ppt_url: "https://example.com/exterior-angles.pptx" },
        ]}
      />
    </StudentPageFrame>
  );
}
