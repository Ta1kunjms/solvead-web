import { PageHeader } from "@/components/teacher/ui";
import { LeaderboardWidget } from "../components/LeaderboardWidget";

export const metadata = { title: "Leaderboard · SolveAd Teacher" };

// The layout already turns away anyone who is not a signed-in teacher.
export default function TeacherLeaderboardPage() {
  return (
    <>
      <PageHeader title="Leaderboard" description="Your students ranked by points, then stars, levels completed and average score." />
      <div className="max-w-3xl">
        <LeaderboardWidget title="All students" />
      </div>
    </>
  );
}
