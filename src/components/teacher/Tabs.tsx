"use client";

import { useId, useRef, type ReactNode } from "react";
import { cx } from "./ui";

export type TabItem = { id: string; label: ReactNode; content: ReactNode };

/**
 * Accessible tabs (WAI-ARIA tab pattern): arrow keys / Home / End move between tabs.
 * Controlled: the parent owns the selected id (e.g. to mirror it in the URL).
 */
export function Tabs({
  items,
  selected,
  onSelect,
  label,
}: {
  items: TabItem[];
  selected: string;
  onSelect: (id: string) => void;
  label: string;
}) {
  const baseId = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = items.find((item) => item.id === selected) ?? items[0];

  const move = (index: number) => {
    const target = items[(index + items.length) % items.length];
    onSelect(target.id);
    refs.current[target.id]?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={label} className="-mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-sa-line px-1 [scrollbar-width:none]">
        {items.map((item, index) => {
          const on = item.id === current.id;
          return (
            <button
              key={item.id}
              ref={(element) => {
                refs.current[item.id] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={on}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") move(index + 1);
                else if (event.key === "ArrowLeft") move(index - 1);
                else if (event.key === "Home") move(0);
                else if (event.key === "End") move(items.length - 1);
                else return;
                event.preventDefault();
              }}
              className={cx(
                "relative inline-flex min-h-11 shrink-0 items-center gap-2 px-3 text-sm -outline-offset-2 lg:min-h-10",
                on
                  ? "font-semibold text-sa-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-sa-accent"
                  : "font-medium text-sa-muted hover:text-sa-ink",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${baseId}-panel-${current.id}`} aria-labelledby={`${baseId}-tab-${current.id}`} tabIndex={0} className="focus:outline-none">
        {current.content}
      </div>
    </div>
  );
}
