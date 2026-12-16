"use client";

import Link from "next/link";
import { Hourglass, RotateCcw } from "lucide-react";
import { LevelEntryCards } from "./ActivityPlayer";

type ActivitySummary = {
  id: string;
  title: string | null;
  instructions: string | null;
  html_url: string | null;
  activity_type: string | null;
  output_type: string | null;
  button_label: string | null;
};

type Copy = {
  levelLesson: string;
  levelActivities: string;
  levelLessonCardTitle: string;
  levelActivityCardEmptyTitle: string;
  activityModalClose: string;
  activityModalNoHtml: string;
  activityModalOpenList: string;
  activityModalOpenNewTab: string;
  backToMap?: string;
};

type LevelPageClientProps = {
  levelNumber: number;
  levelTitle: string;
  lessonCount: number;
  lessonResourceUrl: string | null;
  activityList: ActivitySummary[];
  copy: Copy;
  backgroundStyle: React.CSSProperties;
  baseFontSizeClass: string;
  announcement?: string | null;
  /** Where the level stands with the teacher: waiting for approval, or to be redone. */
  statusNote?: { tone: "awaiting" | "redo"; text: string } | null;
};

export function LevelPageClient({
  levelNumber,
  levelTitle,
  lessonCount,
  lessonResourceUrl,
  activityList,
  copy,
  backgroundStyle,
  baseFontSizeClass,
  announcement,
  statusNote,
}: LevelPageClientProps) {
  return (
    <main className={`student-page relative min-h-screen overflow-hidden text-white ${baseFontSizeClass}`}>
      <div className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={backgroundStyle} />
      <div
        className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45"
        aria-hidden="true"
      />

      {statusNote ? (
        <p
          role="note"
          className={`relative z-10 mx-auto mt-4 flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-2xl border-2 border-[#fdeecf] px-4 py-2 text-sm font-bold text-white shadow-lg ${
            statusNote.tone === "redo" ? "bg-[#b3261e]" : "bg-[#8a5a00]"
          }`}
        >
          {statusNote.tone === "redo" ? (
            <RotateCcw aria-hidden="true" className="size-4 shrink-0" />
          ) : (
            <Hourglass aria-hidden="true" className="size-4 shrink-0" />
          )}
          {statusNote.text}
        </p>
      ) : null}

      {/* Pinned to the corner on big screens, part of the page on phones so it never covers the cards. */}
      {announcement ? (
        <p className="fixed bottom-6 left-6 z-10 max-w-96 rounded-lg bg-slate-900/80 p-4 text-sm text-amber-100 shadow-lg phone:relative phone:bottom-auto phone:left-auto phone:mx-4 phone:mt-3 phone:max-w-none phone:p-3">
          {announcement}
        </p>
      ) : null}

      <div className="relative z-10 flex min-h-screen flex-col items-center px-4 py-6 md:px-10 phone:min-h-0 phone:py-3">
        <div className="mb-4 flex w-full max-w-6xl flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 phone:mb-0">
          <div>
            <p className="uppercase tracking-[0.4em] text-white/80 text-xs">
              Level {levelNumber}
            </p>
            <h1 className="mt-1 font-extrabold text-white drop-shadow text-3xl md:text-4xl phone:text-2xl">
              {levelTitle}
            </h1>
          </div>
          <Link
            href="/"
            className="control-button inline-flex min-h-11 shrink-0 items-center justify-center rounded-full font-semibold uppercase tracking-[0.2em] text-amber-950 px-4 py-2 text-xs md:text-sm"
          >
            {copy.backToMap || "Back to Map"}
          </Link>
        </div>

        <LevelEntryCards
          levelNumber={levelNumber}
          lessonCount={lessonCount}
          lessonResourceUrl={lessonResourceUrl}
          activityList={activityList}
          copy={copy}
        />
      </div>
    </main>
  );
}
