// Presentational building blocks for the teacher portal (server-safe: no hooks).
// Ported from the Taikun admin's ui.tsx, re-themed with the SolveAd tokens (--color-sa-*).
import type { ReactNode } from "react";
import Link from "next/link";

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

export function Brand({ suffix }: { suffix?: string }) {
  return (
    <span className="text-xl font-extrabold tracking-tight text-sa-ink">
      SolveAd<span className="text-sa-accent">.</span>
      {suffix ? <span className="ml-2 text-sm font-semibold tracking-normal text-sa-muted">{suffix}</span> : null}
    </span>
  );
}

/** Square brand mark used in the sidebar and drawer. */
export function LogoTile() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sa-accent to-sa-accent-dark text-base font-extrabold text-white shadow-[0_2px_6px_rgb(138_74_18/0.35)]"
    >
      S
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  badges,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  badges?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="min-w-0 text-2xl font-bold tracking-tight break-words text-sa-ink sm:text-3xl">{title}</h1>
          {badges}
        </div>
        {description ? <p className="mt-1.5 max-w-[72ch] text-sm leading-relaxed text-sa-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  title,
  description,
  actions,
  id,
  className,
  children,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={title && id ? id : undefined}
      className={cx("min-w-0 rounded-xl border border-sa-line bg-sa-raised shadow-[0_1px_3px_rgb(31_26_20/0.06)]", className)}
    >
      {title || actions ? (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-sa-line px-4 py-2.5 sm:px-5">
          <div className="min-w-0">
            {title ? (
              <h2 id={id} className="text-[15px] font-bold text-sa-ink">
                {title}
              </h2>
            ) : null}
            {description ? <p className="mt-0.5 max-w-[72ch] text-xs leading-relaxed text-sa-muted">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  note,
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  href?: string;
  /** A small decorative icon shown in an accent chip. */
  icon?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-sa-muted">{label}</p>
        {icon ? (
          <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-sa-accent/12 text-sa-accent-dark">
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-3xl font-bold tracking-tight text-sa-ink tabular-nums">{value}</p>
      {note ? <p className="mt-0.5 text-xs text-sa-muted">{note}</p> : null}
    </>
  );
  const box = "block rounded-xl border border-sa-line bg-sa-raised p-4 shadow-[0_1px_3px_rgb(31_26_20/0.06)] sm:p-5";
  return href ? (
    <Link href={href} className={cx(box, "motion-safe:transition-shadow hover:border-sa-edge hover:shadow-md")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

const tone = {
  neutral: "bg-sa-raised text-sa-muted ring-1 ring-sa-line",
  ok: "bg-sa-ok/12 text-sa-ok",
  warn: "bg-sa-warn/12 text-sa-warn",
  red: "bg-sa-alert/12 text-sa-alert",
  accent: "bg-sa-accent/15 text-sa-accent-dark",
};
export type Tone = keyof typeof tone;
const pill = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

export function Badge({ children, kind = "neutral" }: { children: ReactNode; kind?: Tone }) {
  return <span className={cx(pill, tone[kind])}>{children}</span>;
}

/** Published/draft and level-review states, with a dot so color is not the only signal. */
export function StatusBadge({ status }: { status: "published" | "draft" | "pending" | "approved" | "denied" | "locked" }) {
  const map: Record<typeof status, { text: string; kind: Tone }> = {
    published: { text: "Published", kind: "ok" },
    draft: { text: "Draft", kind: "neutral" },
    pending: { text: "Awaiting approval", kind: "warn" },
    approved: { text: "Approved", kind: "ok" },
    denied: { text: "Redo requested", kind: "red" },
    locked: { text: "Locked", kind: "neutral" },
  };
  const { text, kind } = map[status];
  return (
    <span className={cx(pill, tone[kind])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

// 44 px tall wherever a finger may be used; a little denser from 1024 px up.
const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg font-semibold motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-45";
export const btn = {
  primary: `${base} bg-sa-accent-dark px-4 py-2 text-sm text-white hover:bg-[#723c0d] lg:min-h-10`,
  secondary: `${base} border border-sa-edge bg-sa-raised px-4 py-2 text-sm text-sa-ink hover:border-sa-muted hover:bg-sa-hover lg:min-h-10`,
  danger: `${base} border border-sa-alert px-4 py-2 text-sm text-sa-alert hover:bg-sa-alert hover:text-white lg:min-h-10`,
  smallPrimary: `${base} bg-sa-accent-dark px-3 py-1.5 text-xs text-white hover:bg-[#723c0d] lg:min-h-9`,
  small: `${base} border border-sa-edge bg-sa-raised px-3 py-1.5 text-xs text-sa-ink hover:border-sa-muted hover:bg-sa-hover lg:min-h-9`,
  icon: `${base} min-w-11 text-sa-muted hover:bg-sa-raised hover:text-sa-ink lg:min-h-9 lg:min-w-9`,
};

export function ButtonLink({ href, children, kind = "secondary" }: { href: string; children: ReactNode; kind?: keyof typeof btn }) {
  return (
    <Link href={href} className={btn[kind]}>
      {children}
    </Link>
  );
}

export function Empty({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-sa-line px-4 py-9 text-center">
      {title ? <p className="font-semibold text-sa-ink">{title}</p> : null}
      {children ? <p className="max-w-[56ch] text-sm leading-relaxed text-sa-muted">{children}</p> : null}
      {action}
    </div>
  );
}

export function Notice({ kind = "neutral", children }: { kind?: Exclude<Tone, "accent">; children: ReactNode }) {
  const border = {
    neutral: "border-sa-line text-sa-muted",
    warn: "border-sa-warn/40 text-sa-warn",
    red: "border-sa-alert/50 text-sa-alert",
    ok: "border-sa-ok/40 text-sa-ok",
  }[kind];
  return <div className={cx("rounded-lg border bg-sa-bg px-3.5 py-2.5 text-sm leading-relaxed", border)}>{children}</div>;
}

/** A wide table that scrolls sideways on a small screen, reachable with the keyboard. */
export function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
      {children}
    </div>
  );
}

export const inputClass =
  "block min-h-11 w-full rounded-lg border border-sa-edge bg-sa-raised px-3 py-2 text-base text-sa-ink placeholder:text-sa-muted hover:border-sa-muted focus:border-sa-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-sa-accent aria-[invalid=true]:border-sa-alert sm:text-sm lg:min-h-10";
export const labelClass = "mb-1.5 block text-sm font-semibold text-sa-ink";

const asDate = (value: unknown) => {
  const date = new Date(String(value));
  return !value || Number.isNaN(date.getTime()) ? null : date;
};
export const fmtDate = (value: unknown) =>
  asDate(value)?.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) ?? "—";
export const fmtDay = (value: unknown) =>
  asDate(value)?.toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" }) ?? "—";
