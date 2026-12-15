/**
 * Pure rules for level progression, grading and rewards.
 * No I/O here, so everything is unit-testable.
 *
 * Level state machine (one level_progress row per student per level):
 *   unlocked         - the student may open and play the level.
 *   completed        - every published, required activity in the level has a passing attempt.
 *   approval_status  - the teacher's review of THIS level's completion:
 *                        'pending'  -> awaiting review (default)
 *                        'approved' -> teacher accepted; the next level is unlocked
 *                        'denied'   -> teacher asked for a redo; completed is reset
 *
 * A level is accessible iff it is unlocked. Its own approval status never locks it.
 * Approving level N unlocks level N+1. Replays never change another level.
 */

export const MAX_LEVEL = 15;
export const POINTS_PER_ACTIVITY = 10;
export const UNGRADED_ACTIVITY_TYPES = ["motivation", "reading", "reference"] as const;
export const DEFAULT_PASSING_SCORE = 70;

export type LevelProgressRow = {
  level_number: number;
  unlocked: boolean | null;
  completed: boolean | null;
  approval_status: string | null;
  best_score?: number | null;
};

export const isUngradedActivityType = (activityType: string | null | undefined) =>
  UNGRADED_ACTIVITY_TYPES.includes((activityType ?? "") as (typeof UNGRADED_ACTIVITY_TYPES)[number]);

/** Level 1 is always accessible; other levels need an unlocked progress row. */
export function isLevelAccessible(levelNumber: number, progress: Pick<LevelProgressRow, "unlocked"> | null | undefined) {
  if (levelNumber === 1) return true;
  return progress?.unlocked === true;
}

export function resolvePassingScore(value: unknown): number {
  // Note: Number(null) === 0, which would pass everything, so only numbers and numeric strings count.
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
    return DEFAULT_PASSING_SCORE;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_PASSING_SCORE;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

export function mergeBestScore(previous: number | null | undefined, incoming: number | null | undefined): number | null {
  const prev = typeof previous === "number" && Number.isFinite(previous) ? previous : null;
  const next =
    typeof incoming === "number" && Number.isFinite(incoming) ? Math.max(0, Math.min(100, Math.round(incoming))) : null;
  if (next === null) return prev;
  if (prev === null) return next;
  return Math.max(prev, next);
}

export function clampLevelNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_LEVEL) return null;
  return parsed;
}

// ---------------------------------------------------------------------------
// Quiz grading
// ---------------------------------------------------------------------------

export type GradableItem = {
  id: string;
  item_type: string;
  answer_key: string | null;
  max_points: number | null;
  is_required?: boolean | null;
};

export type SubmittedResponse = {
  item_id: unknown;
  response_text: unknown;
};

export type GradedAnswer = {
  item_id: string;
  response_text: string;
  is_correct: boolean;
  points_earned: number;
};

export type QuizGrade = {
  totalPoints: number;
  maxScore: number;
  scorePercent: number;
  answers: GradedAnswer[];
  missingRequired: string[];
};

const normalizeAnswer = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

const itemPoints = (item: GradableItem) => {
  const points = typeof item.max_points === "number" && Number.isFinite(item.max_points) ? item.max_points : 1;
  return Math.max(0, Math.round(points));
};

/**
 * Grades a quiz against ALL of the activity's items:
 *  - the maximum score is the sum over every item (not just answered ones),
 *  - duplicate responses for the same item are ignored (first one wins),
 *  - responses for unknown items are ignored,
 *  - reflection items, and items without an answer key, are correct when non-empty.
 */
export function gradeQuiz(items: GradableItem[], responses: SubmittedResponse[]): QuizGrade {
  const responseByItem = new Map<string, string>();
  for (const response of responses) {
    if (typeof response?.item_id !== "string") continue;
    if (responseByItem.has(response.item_id)) continue;
    const text = typeof response.response_text === "string" ? response.response_text.trim() : "";
    responseByItem.set(response.item_id, text.slice(0, 5000));
  }

  let totalPoints = 0;
  let maxScore = 0;
  const answers: GradedAnswer[] = [];
  const missingRequired: string[] = [];

  for (const item of items) {
    const points = itemPoints(item);
    maxScore += points;

    const responseText = responseByItem.get(item.id) ?? "";
    const hasResponse = responseText.length > 0;

    if (!hasResponse) {
      if (item.is_required !== false) missingRequired.push(item.id);
      continue;
    }

    const answerKey = typeof item.answer_key === "string" ? item.answer_key.trim() : "";
    const isCorrect =
      item.item_type === "reflection" || answerKey.length === 0
        ? hasResponse
        : normalizeAnswer(responseText) === normalizeAnswer(answerKey);

    const earned = isCorrect ? points : 0;
    totalPoints += earned;
    answers.push({ item_id: item.id, response_text: responseText, is_correct: isCorrect, points_earned: earned });
  }

  const scorePercent = maxScore > 0 ? Math.round((totalPoints / maxScore) * 100) : 0;
  return { totalPoints, maxScore, scorePercent, answers, missingRequired };
}

// ---------------------------------------------------------------------------
// HTML / H5P game results
// ---------------------------------------------------------------------------

export type GameScoreInput = { score: unknown; maxScore: unknown };

/** Normalizes a client-reported game score to a 0-100 percentage, or null when invalid. */
export function normalizeGameScore({ score, maxScore }: GameScoreInput): { score: number; maxScore: number; percent: number } | null {
  const rawScore = typeof score === "number" ? score : Number(score);
  const rawMax = typeof maxScore === "number" ? maxScore : Number(maxScore);
  if (!Number.isFinite(rawScore) || !Number.isFinite(rawMax) || rawMax <= 0 || rawScore < 0) return null;
  if (rawMax > 1_000_000) return null;
  const max = Math.round(rawMax);
  if (max <= 0) return null;
  const clamped = Math.max(0, Math.min(max, Math.round(rawScore)));
  return { score: clamped, maxScore: max, percent: Math.round((clamped / max) * 100) };
}

/** Display name for leaderboards seen by other students: "First L." */
export function abbreviateName(firstName: string | null | undefined, lastName: string | null | undefined) {
  const first = (firstName ?? "").trim() || "Student";
  const lastInitial = (lastName ?? "").trim().charAt(0);
  return lastInitial ? `${first} ${lastInitial.toUpperCase()}.` : first;
}
