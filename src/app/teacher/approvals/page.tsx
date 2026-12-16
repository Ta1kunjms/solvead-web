import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { loadPendingApprovals } from "@/lib/server/teacher-data";
import { ApprovalQueue } from "@/components/teacher/ApprovalQueue";
import { Badge, PageHeader, Panel } from "@/components/teacher/ui";

export const metadata = { title: "Approvals · SolveAd Teacher" };

export default async function ApprovalsPage() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) redirect("/");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const items = await loadPendingApprovals(supabase);

  return (
    <>
      <PageHeader
        title="Approvals"
        description="Levels your students have completed. Approve to unlock the next level and award a star, or ask for a redo."
        badges={items.length > 0 ? <Badge kind="warn">{items.length} waiting</Badge> : <Badge kind="ok">All caught up</Badge>}
      />
      <Panel title="Waiting for you" id="approval-queue" description="Oldest first.">
        <ApprovalQueue items={items} />
      </Panel>
    </>
  );
}
