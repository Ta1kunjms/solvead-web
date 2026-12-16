import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PreviewPages } from "./PreviewPages";

// Development-only: real teacher pages with stubbed sample data. Returns 404 in production builds.
// ?page=students | classes | class | content | reflections | lesson | create-lesson   (students: add &student=<id> to open the panel)
export default async function TeacherPagesPreview({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { page = "students" } = await searchParams;
  return (
    <Suspense>
      <PreviewPages page={page} />
    </Suspense>
  );
}
