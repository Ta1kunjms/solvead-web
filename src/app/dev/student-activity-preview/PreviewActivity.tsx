"use client";

// Client part of the dev-only activity screen preview (sample content, no database).
import { ActivityPageClient } from "@/app/student/components/ActivityPageClient";
import { ActivityPlayer } from "@/app/student/components/ActivityPlayer";
import ReflectionPrompt from "@/app/student/components/ReflectionPrompt";
import { getCopy } from "@/lib/i18n";

export function PreviewActivity({ outputType }: { outputType: string }) {
  const copy = getCopy("English");
  return (
    <ActivityPageClient levelNumber={3} copy={copy} baseFontSizeClass="text-sm" brightnessMultiplier={1} darkMode={false}>
      <section className="mx-auto max-w-5xl rounded-2xl border border-[#b98a4f]/45 bg-[#fbf1da]/95 p-6">
        <p className="text-sm tracking-[0.2em] text-[#8a5a1c] uppercase">Level 3 {copy.levelActivities}</p>
        <h1 className="mt-2 text-3xl font-bold text-[#4b2f12]">{copy.requiredMissions}</h1>
        <p className="mt-2 text-[#5a3d1c]">{copy.completeRequiredActivities}</p>
        <div className="mt-6 space-y-3">
          <div className="rounded-xl border border-[#b98a4f]/45 bg-[#f6e3b8]/70 p-4">
            <h2 className="text-lg font-semibold text-[#3f2a12]">1. Angles around us</h2>
            <p className="mt-1 text-sm text-[#5a3d1c]">Answer the questions below.</p>
          </div>
          <ActivityPlayer
            activityId="preview"
            outputType={outputType}
            onSubmitComplete={() => {}}
            items={[
              { id: "a", prompt: "What do you call an angle smaller than 90°?", item_type: "multiple_choice", options_json: { choices: ["Acute", "Right", "Obtuse"] }, is_required: true },
              { id: "b", prompt: "A straight angle measures 180°.", item_type: "true_false", options_json: null, is_required: true },
              { id: "c", prompt: "Name an angle you can see in your classroom.", item_type: "short_answer", options_json: null, is_required: false },
            ]}
          />
          <ReflectionPrompt promptText="What did you learn from completing this activity?" onSubmit={async () => {}} onSkip={() => {}} />
        </div>
      </section>
    </ActivityPageClient>
  );
}
