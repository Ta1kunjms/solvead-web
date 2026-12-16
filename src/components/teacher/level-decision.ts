/** Approve or send back (redo) a student's completed level. Used by the Approvals queue and the student panel. */
export async function decideLevel(studentId: string, levelNumber: number, status: "approved" | "denied", note?: string) {
  const response = await fetch(`/api/teacher/level-approvals/${studentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ level_number: levelNumber, approval_status: status, approval_note: note || null }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || "The decision could not be saved.");
  }
}
