import { notFound } from "next/navigation";
import { PreviewMap } from "./PreviewMap";

// Development-only design preview of the student home map with sample progress (no login, no database).
// Returns 404 in production builds.
export default async function StudentPreviewPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { lang } = await searchParams;
  return <PreviewMap lang={lang} />;
}
