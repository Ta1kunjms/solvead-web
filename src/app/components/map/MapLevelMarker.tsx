"use client";

import Image from "next/image";

type Props = {
  level: number;
  left: string;
  top: string;
  locked: boolean;
  active: boolean;
  /** Full sentence for screen readers and the tooltip. */
  hint: string;
  /** CSS width and height of the PNG (see levelIconSize). */
  size: string;
  onSelect: () => void;
};

/**
 * One level on the home map: only its PNG, in color when unlocked and grey when locked.
 * The PNGs have wide transparent padding that overlaps the neighboring levels, so the
 * button covers just the artwork: a tap always opens the level that was touched.
 */
export function MapLevelMarker({ level, left, top, locked, active, hint, size, onSelect }: Props) {
  return (
    <div
      style={{ left, top, width: size, height: size }}
      className={`group pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 ${
        locked ? "" : active ? "scale-95" : "hover:scale-110 active:scale-95"
      }`}
    >
      <Image
        src={`/assets/level-buttons/level-${level}.png`}
        alt=""
        width={140}
        height={140}
        draggable={false}
        className={`h-full w-full drop-shadow-[0_7px_10px_rgba(39,16,4,0.48)] transition-all duration-150 ${
          locked ? "opacity-75 grayscale" : "group-hover:brightness-110 group-hover:drop-shadow-[0_12px_20px_rgba(255,180,50,0.5)]"
        }`}
      />
      <button
        type="button"
        data-level={level}
        aria-label={hint}
        aria-disabled={locked}
        title={hint}
        onClick={onSelect}
        className={`solvead-marker pointer-events-auto absolute top-[26%] right-[23%] bottom-[26%] left-[29%] rounded-2xl ${
          locked ? "cursor-not-allowed" : "cursor-pointer"
        }`}
      />
    </div>
  );
}
