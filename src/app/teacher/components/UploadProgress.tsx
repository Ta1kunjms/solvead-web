export type UploadStage = { step: "compressing" | "uploading"; percent: number };

export const uploadStageLabel = ({ step, percent }: UploadStage) =>
  `${step === "compressing" ? "Compressing" : "Uploading"}${percent > 0 ? ` ${percent}%` : "..."}`;

/** Progress bar shown while a lesson file is compressed in the browser, then uploaded. */
export function UploadProgress({ stage }: { stage: UploadStage }) {
  return (
    <div className="mt-2">
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label={stage.step === "compressing" ? "Compressing file" : "Uploading file"}
        aria-valuenow={stage.percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-emerald-500 transition-[width] duration-150" style={{ width: `${stage.percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-600">{uploadStageLabel(stage)}</p>
    </div>
  );
}
