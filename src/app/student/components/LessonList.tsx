import Link from "next/link";
import type { getCopy } from "@/lib/i18n";

export type LessonRecord = {
  id: string;
  title: string;
  summary: string | null;
  content_markdown: string | null;
  ppt_url: string | null;
};

type Props = { levelNumber: number; lessons: LessonRecord[]; copy: ReturnType<typeof getCopy> };

/** The published lessons of one level. */
export function LessonList({ levelNumber, lessons, copy }: Props) {
  return (
    <section className="mx-auto max-w-4xl rounded-2xl border border-[#b98a4f]/45 bg-[#fbf1da]/95 p-6 phone:p-4">
      <p className="text-sm uppercase tracking-[0.2em] text-[#8a5a1c]">Level {levelNumber} {copy.levelLesson}</p>
      <h1 className="mt-2 text-3xl font-bold text-[#4b2f12]">{copy.levelLesson}</h1>

      <p className="mt-4 text-[#5a3d1c]">
        {lessons.length > 0
          ? `This level has ${lessons.length} published lesson${lessons.length === 1 ? "" : "s"}.`
          : "Your teacher will publish lesson content for this level. You can proceed to activities based on teacher instructions."}
      </p>

      {lessons.length === 0 ? (
        <article className="mt-5 rounded-xl border border-[#b98a4f]/35 bg-[#f6e3b8]/80 p-4 text-sm text-[#5a3d1c]">
          {copy.lessonComingSoon}
        </article>
      ) : (
        <div className="mt-5 space-y-4">
          {lessons.map((lesson, index) => (
            <article key={lesson.id} className="rounded-xl border border-[#b98a4f]/35 bg-[#f6e3b8]/80 p-4">
              <h2 className="text-lg font-semibold text-[#4b2f12]">
                {index + 1}. {lesson.title}
              </h2>
              <p className="mt-2 text-sm text-[#5a3d1c]">
                {lesson.summary ?? "No summary provided yet."}
              </p>
              {lesson.content_markdown ? (
                <div className="mt-3 text-sm leading-7 text-[#5a3d1c] whitespace-pre-wrap">
                  {lesson.content_markdown}
                </div>
              ) : null}
              {lesson.ppt_url ? (
                <a
                  href={lesson.ppt_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex rounded-lg border border-[#b98a4f]/55 bg-[#f6e3b8]/70 px-4 py-2 text-sm font-semibold text-[#4b2f12] transition hover:bg-[#efd29a]/80"
                >
                  {copy.openPptResource}
                </a>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={`/student/levels/${levelNumber}`}
          className="inline-flex rounded-lg border border-[#b98a4f]/50 bg-[#f6e3b8]/60 px-4 py-2 text-sm font-semibold text-[#3f2a12] transition hover:bg-[#efd29a]/70"
        >
          {copy.backToLevel}
        </Link>
        <Link
          href="/"
          className="inline-flex rounded-lg border border-[#b98a4f]/55 bg-[#f6e3b8]/70 px-4 py-2 text-sm font-semibold text-[#4b2f12] transition hover:bg-[#efd29a]/80"
        >
          {copy.returnToMap}
        </Link>
      </div>
    </section>
  );
}
