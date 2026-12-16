import { Suspense } from "react";
import { StudentsDirectory } from "./StudentsDirectory";

export const metadata = { title: "Students · SolveAd Teacher" };

export default function StudentManagementPage() {
  return (
    <Suspense fallback={<p className="text-sm text-sa-muted">Loading students…</p>}>
      <StudentsDirectory />
    </Suspense>
  );
}
