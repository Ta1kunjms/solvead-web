import Link from "next/link"
import { redirect } from "next/navigation"
import { getCopy } from "@/lib/i18n"
import { getBaseFontSizeClass, getBrightnessMultiplier } from "@/lib/preferences"
import { getUserPreferencesForServer } from "@/lib/preferences-server"
import { getSupabaseServerClient } from "@/lib/supabase/server"
import { summarizeUserRewards } from "@/lib/rewards"
import { computeStreak } from "@/lib/progression-rules"
import { formatCopy } from "@/lib/i18n"
import RewardsDisplay from "../components/RewardsDisplay"

type ProgressRow = {
  level_number: number
  completed: boolean
  best_score: number | null
  updated_at: string
}

type UserRewardRow = {
  id: string
  points: number | null
  stars: number | null
  badge_id: string | null
  reward_type: string | null
  reason: string | null
  created_at: string | null
}

type BadgeRow = {
  id: string
  code: string
  name: string
  description: string | null
  icon: string | null
}

export default async function StudentRewardsPage() {
  const supabase = await getSupabaseServerClient()

  if (!supabase) {
    redirect("/")
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/")
  }

  const preferences = await getUserPreferencesForServer(supabase, user.id)
  const copy = getCopy(preferences.language)
  const baseFontSizeClass = getBaseFontSizeClass(preferences.font_size)
  const brightnessMultiplier = getBrightnessMultiplier(preferences.brightness_level)

  const [{ data: rewardRows }, { data: badgeRows }, { data: progress }, { data: attemptRows }] = await Promise.all([
    supabase
      .from("user_rewards")
      .select("id, points, stars, badge_id, reward_type, reason, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("badges").select("id, code, name, description, icon"),
    supabase
      .from("level_progress")
      .select("level_number, completed, best_score, updated_at")
      .eq("user_id", user.id)
      .order("level_number", { ascending: true }),
    supabase
      .from("activity_attempts")
      .select("submitted_at")
      .eq("student_id", user.id)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(400),
  ])

  const rewardRecord = summarizeUserRewards(
    (rewardRows ?? []) as UserRewardRow[],
    (badgeRows ?? []) as BadgeRow[],
  )

  const streak = computeStreak(((attemptRows ?? []) as Array<{ submitted_at: string | null }>).map((row) => row.submitted_at))
  const progressRows = (progress ?? []) as ProgressRow[]
  const completedLevels = progressRows.filter((row) => row.completed)
  const bestScoreAverage =
    completedLevels.length > 0
      ? Math.round(
          completedLevels.reduce((sum, row) => sum + (row.best_score ?? 0), 0) /
            completedLevels.length,
        )
      : 0

  const latestMilestones = [...completedLevels]
    .sort((a, b) => b.level_number - a.level_number)
    .slice(0, 5)

  return (
    <main
      className={`min-h-screen px-6 py-10 text-[#3f2a12] ${baseFontSizeClass}`}
      style={{
backgroundColor: "#d9a55d",
        backgroundImage: preferences.dark_mode
          ? "url('/assets/backgrounds/homepage-darkmode.webp')"
          : "url('/assets/backgrounds/level-background.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
        filter: `brightness(${brightnessMultiplier})`,
      }}
    >
      <section className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-2xl border border-[#b98a4f]/45 bg-[#fbf1da]/95 p-6 shadow-[0_0_60px_rgba(34,211,238,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-[#8a5a1c]">{copy.rewardCenter}</p>
              <h1 className="mt-2 text-3xl font-bold text-[#4b2f12]">{copy.growthTracker}</h1>
              <p className="mt-2 text-[#5a3d1c]">
                Review your stars, points, badges, and recent milestones.
              </p>
            </div>
            <Link
              href="/"
              className="rounded-lg border border-[#b98a4f]/55 bg-[#f6e3b8]/70 px-4 py-2 text-sm font-semibold text-[#4b2f12] transition hover:bg-[#efd29a]/80"
            >
              {copy.backToMap}
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#f6e3b8]/70 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8a5a1c]">{copy.completedLevels}</p>
            <p className="mt-2 text-3xl font-bold text-[#4b2f12]">{completedLevels.length}</p>
          </article>
          <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#f6e3b8]/70 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8a5a1c]">{copy.avgBestScore}</p>
            <p className="mt-2 text-3xl font-bold text-[#4b2f12]">{bestScoreAverage}%</p>
          </article>
          <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#f6e3b8]/70 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8a5a1c]">{copy.recentMilestones}</p>
            <p className="mt-2 text-3xl font-bold text-[#4b2f12]">{latestMilestones.length}</p>
          </article>
          <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#f6e3b8]/70 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8a5a1c]">{copy.hudStreak}</p>
            <p className="mt-2 text-3xl font-bold text-[#4b2f12]">🔥 {streak}</p>
            <p className="mt-1 text-xs text-[#6b4a24]">{formatCopy(copy.streakDays, { days: streak })}</p>
          </article>
        </div>

        <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#fbf1da]/95 p-6">
          <h2 className="text-lg font-semibold text-[#4b2f12]">{copy.rewardsSummary}</h2>
          <div className="mt-4">
            <RewardsDisplay rewards={rewardRecord} />
          </div>
        </article>

        <article className="rounded-2xl border border-[#b98a4f]/45 bg-[#fbf1da]/95 p-6">
          <h2 className="text-lg font-semibold text-[#4b2f12]">{copy.latestCompletedLevels}</h2>
          {latestMilestones.length === 0 ? (
            <p className="mt-3 text-sm text-[#6b4a24]">{copy.noCompletedLevels}</p>
          ) : (
            <div className="mt-4 space-y-2">
              {latestMilestones.map((row) => (
                <div key={row.level_number} className="rounded-lg border border-[#b98a4f]/35 bg-[#f6e3b8]/70 px-3 py-2">
                  <p className="text-sm font-semibold text-[#4b2f12]">Level {row.level_number} completed</p>
                  <p className="text-xs text-[#8a5a1c]">
                    Best score: {row.best_score ?? 0}% · Updated {new Date(row.updated_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </main>
  )
}
