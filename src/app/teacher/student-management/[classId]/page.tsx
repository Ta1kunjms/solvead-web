import { redirect } from "next/navigation";

// Classes moved to /teacher/classes/<id>; keep old links working.
export default async function LegacyClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  redirect(`/teacher/classes/${encodeURIComponent(classId)}`);
}
