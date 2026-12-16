"use client";

import { Flame, Star, Trophy } from "lucide-react";

type Props = {
  stars: number;
  points: number;
  streak: number;
  labels: { summary: string; stars: string; points: string; streak: string };
};

/**
 * Stars, points and day streak, pinned to the lower right of the home map.
 * Phones get one slim row of icons and numbers; larger screens also show the labels.
 */
export function MapHud({ stars, points, streak, labels }: Props) {
  const items = [
    { label: labels.stars, value: stars, icon: <Star aria-hidden="true" className="size-5 fill-[#f2b134] text-[#b5651d] phone:size-4" /> },
    { label: labels.points, value: points, icon: <Trophy aria-hidden="true" className="size-5 text-[#b5651d] phone:size-4" /> },
    {
      label: labels.streak,
      value: streak,
      icon: (
        <Flame
          aria-hidden="true"
          className={`size-5 phone:size-4 ${streak > 0 ? "fill-[#f2b134] text-[#c2410c]" : "text-[#9a7a52]"}`}
        />
      ),
    },
  ];

  return (
    <section
      aria-label={labels.summary}
      className="panel-card pointer-events-none absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex items-center gap-4 rounded-2xl px-4 py-2.5 text-[#4b2f12] phone:right-[max(0.5rem,env(safe-area-inset-right))] phone:bottom-[max(0.5rem,env(safe-area-inset-bottom))] phone:gap-3 phone:rounded-full phone:px-3 phone:py-1"
    >
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5 phone:gap-1">
          {item.icon}
          <p className="leading-tight">
            <span className="block text-lg font-black tabular-nums phone:text-sm">{item.value}</span>
            <span className="block text-[11px] font-bold text-[#7a5326] phone:sr-only">{item.label}</span>
          </p>
        </div>
      ))}
    </section>
  );
}
