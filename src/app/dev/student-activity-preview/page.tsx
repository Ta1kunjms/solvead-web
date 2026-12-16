import { notFound } from "next/navigation";
import { PreviewActivity } from "./PreviewActivity";

// Development-only preview of a student activity screen (?output=photo asks for a screenshot). Returns 404 in production builds.
export default async function StudentActivityPreviewPage({ searchParams }: { searchParams: Promise<{ output?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { output = "none" } = await searchParams;
  return <PreviewActivity outputType={output} />;
}
