"use client";

import { MapLevelMarker } from "@/app/components/map/MapLevelMarker";
import { LEVEL_POSITIONS, levelIconSize } from "@/app/components/map/level-layout";
import { MapHud } from "@/app/components/map/MapHud";
import { formatCopy, getCopy } from "@/lib/i18n";
import { findNextLevel, mapMarkerState, type LevelProgressRow } from "@/lib/progression-rules";

// Client part of the dev-only student map preview.

const SAMPLE: LevelProgressRow[] = [
  { level_number: 1, unlocked: true, completed: true, approval_status: "approved" },
  { level_number: 2, unlocked: true, completed: true, approval_status: "approved" },
  { level_number: 3, unlocked: true, completed: true, approval_status: "pending" },
  { level_number: 4, unlocked: true, completed: false, approval_status: "denied" },
  { level_number: 5, unlocked: true, completed: false, approval_status: "pending" },
];

export function PreviewMap({ lang }: { lang?: string }) {
  const copy = getCopy(lang === "fil" ? "Filipino" : "English");
  const next = findNextLevel(SAMPLE);

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-[#d9a55d]">
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "url('/assets/backgrounds/home-map.webp')" }} />
      <div className="solvead-overlay absolute inset-0" />
      <div className="absolute inset-0 z-10">
        {LEVEL_POSITIONS.map(({ level, left, top }) => {
          const row = SAMPLE.find((candidate) => candidate.level_number === level);
          const state = mapMarkerState(level, row, next);
          const hint =
            state === "locked"
              ? formatCopy(copy.mapLevelLocked, { level })
              : state === "awaiting"
                ? formatCopy(copy.mapLevelAwaiting, { level })
                : state === "redo"
                  ? formatCopy(copy.mapLevelRedo, { level })
                  : formatCopy(copy.mapLevel, { level });
          return (
            <MapLevelMarker
              key={level}
              level={level}
              left={left}
              top={top}
              locked={state === "locked"}
              active={false}
              hint={hint}
              size={levelIconSize()}
              onSelect={() => {}}
            />
          );
        })}
      </div>
      <MapHud
        stars={2}
        points={60}
        streak={3}
        labels={{ summary: copy.hudSummary, stars: copy.hudStars, points: copy.hudPoints, streak: copy.hudStreak }}
      />
    </div>
  );
}
