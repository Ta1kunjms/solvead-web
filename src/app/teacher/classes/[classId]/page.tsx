import { ClassDetailPanel } from "@/components/teacher/ClassDetailPanel";

export const metadata = { title: "Class · SolveAd Teacher" };

// The teacher layout already turns away anyone who is not a signed-in teacher;
// the class API only returns classes owned by the caller.
export default async function TeacherClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  return <ClassDetailPanel classId={classId} />;
}
