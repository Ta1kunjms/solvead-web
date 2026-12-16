"use client";

// The frame around every teacher page: collapsible sidebar (desktop), drawer (small screens),
// top bar with breadcrumbs, notifications and the account menu. Modeled on the Taikun admin Shell.
// It only draws: access is decided on the server by each page.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  School,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeft,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { clearClientCaches } from "@/lib/clear-client-caches";
import { TEACHER_NAV, teacherActiveHref, teacherBreadcrumbs, type TeacherNavIcon } from "@/lib/teacher-nav";
import { LogoTile, btn, cx } from "./ui";

const ICONS: Record<TeacherNavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  approvals: CheckCheck,
  classes: School,
  students: Users,
  leaderboard: Trophy,
  content: BookOpen,
  reflections: MessageSquareText,
};

export type TeacherNotifications = { approvals: number; reflections: number };

export const RAIL_COOKIE = "solvead_teacher_nav";

function NavList({
  rail,
  compact = false,
  label,
  counts,
  onNavigate,
}: {
  rail: boolean;
  /** Sidebar only: show as an icon rail between md and lg even when expanded. */
  compact?: boolean;
  label: string;
  counts: Partial<Record<string, number>>;
  onNavigate?: () => void;
}) {
  const active = teacherActiveHref(usePathname());
  return (
    <nav aria-label={label} className={cx("py-4", rail ? "space-y-2 px-2" : cx("space-y-4 px-3", compact && "md:max-lg:space-y-2 md:max-lg:px-2"))}>
      {TEACHER_NAV.map((group, index) => (
        <div key={group.label}>
          {rail
            ? index > 0 && <div aria-hidden="true" className="mx-2 mb-2 h-px bg-sa-line" />
            : index > 0 && (
                <>
                  <p
                    aria-hidden="true"
                    className={cx("px-3 pb-1 text-[11px] font-bold tracking-wider text-sa-muted uppercase", compact && "md:max-lg:hidden")}
                  >
                    {group.label}
                  </p>
                  {compact ? <div aria-hidden="true" className="mx-2 mb-2 hidden h-px bg-sa-line md:max-lg:block" /> : null}
                </>
              )}
          <ul aria-label={group.label} className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const on = active === item.href;
              const count = counts[item.href] ?? 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    title={rail ? item.label : undefined}
                    className={cx(
                      "relative flex min-h-11 items-center gap-3 rounded-lg text-sm -outline-offset-2 motion-safe:transition-colors lg:min-h-9.5",
                      rail ? "justify-center" : cx("px-3", compact && "md:max-lg:justify-center md:max-lg:px-0"),
                      on
                        ? "bg-sa-raised font-semibold text-sa-ink shadow-[0_1px_2px_rgb(31_26_20/0.08)] ring-1 ring-sa-line before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-sa-accent"
                        : "font-medium text-sa-muted hover:bg-sa-raised/70 hover:text-sa-ink",
                    )}
                  >
                    <Icon aria-hidden="true" className={cx("size-[18px] shrink-0", on && "text-sa-accent-dark")} strokeWidth={1.75} />
                    <span className={rail ? "sr-only" : cx("min-w-0 flex-1 truncate", compact && "md:max-lg:sr-only")}>{item.label}</span>
                    {count > 0 ? (
                      rail ? (
                        <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2 rounded-full bg-sa-alert" />
                      ) : (
                        <>
                          <span
                            className={cx(
                              "rounded-full bg-sa-alert px-1.5 py-px text-[11px] font-bold text-white tabular-nums",
                              compact && "md:max-lg:hidden",
                            )}
                          >
                            {count}
                            <span className="sr-only"> new</span>
                          </span>
                          {compact ? (
                            <span aria-hidden="true" className="absolute top-1.5 right-1.5 hidden size-2 rounded-full bg-sa-alert md:max-lg:block" />
                          ) : null}
                        </>
                      )
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SignOutButton({ rail, compact = false, onSignOut }: { rail: boolean; compact?: boolean; onSignOut: () => void }) {
  return (
    <button
      type="button"
      onClick={onSignOut}
      title={rail ? "Sign out" : undefined}
      className={cx(
        "flex min-h-11 w-full items-center gap-3 rounded-lg text-sm font-medium text-sa-muted -outline-offset-2 hover:bg-sa-raised hover:text-sa-ink lg:min-h-9.5",
        rail ? "justify-center" : cx("px-3", compact && "md:max-lg:justify-center md:max-lg:px-0"),
      )}
    >
      <LogOut aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.75} />
      <span className={rail ? "sr-only" : compact ? "md:max-lg:sr-only" : undefined}>Sign out</span>
    </button>
  );
}

function SideFooter({
  name,
  email,
  rail,
  compact = false,
  onSignOut,
}: {
  name: string;
  email: string;
  rail: boolean;
  compact?: boolean;
  onSignOut: () => void;
}) {
  return (
    <div className={cx("shrink-0 border-t border-sa-line", rail ? "p-2" : cx("p-3", compact && "md:max-lg:p-2"))}>
      {!rail ? (
        <div className={cx("px-3 pt-1 pb-2 text-xs text-sa-muted", compact && "md:max-lg:hidden")}>
          <p className="truncate font-semibold text-sa-ink" title={name}>
            {name}
          </p>
          <p className="mt-0.5 truncate" title={email}>
            {email}
          </p>
        </div>
      ) : null}
      <SignOutButton rail={rail} compact={compact} onSignOut={onSignOut} />
    </div>
  );
}

function Breadcrumbs() {
  const crumbs = teacherBreadcrumbs(usePathname());
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className={cx("flex min-w-0 items-center gap-1.5", !last && "hidden shrink-0 md:flex")}>
              {index > 0 ? <ChevronRight aria-hidden="true" className="hidden size-3.5 shrink-0 text-sa-muted md:block" /> : null}
              {crumb.href ? (
                <Link href={crumb.href} className="inline-flex min-h-11 items-center rounded text-sa-muted hover:text-sa-ink">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cx("truncate", last ? "font-semibold text-sa-ink" : "text-sa-muted")}>
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** A small popover with keyboard (Escape) and outside-click closing, shared by the bell and account menu. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onOutside = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onOutside);
    window.addEventListener("focusin", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("focusin", onOutside);
    };
  }, [open]);
  return { open, setOpen, box, button };
}

const menuRow = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-sa-ink -outline-offset-2 hover:bg-sa-hover";
const menuPanel =
  "absolute top-full right-0 z-40 mt-2 rounded-xl border border-sa-line bg-sa-raised p-1.5 shadow-2xl shadow-black/15";

function NotificationsMenu({ notifications }: { notifications: TeacherNotifications }) {
  const { open, setOpen, box, button } = usePopover();
  const total = notifications.approvals + notifications.reflections;
  const rows = [
    {
      href: "/teacher/approvals",
      count: notifications.approvals,
      label: (n: number) => `${n} level${n === 1 ? "" : "s"} awaiting your approval`,
    },
    {
      href: "/teacher/reflections",
      count: notifications.reflections,
      label: (n: number) => `${n} new reflection${n === 1 ? "" : "s"} to review`,
    },
  ].filter((row) => row.count > 0);

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="teacher-notifications"
        aria-label={total > 0 ? `Notifications, ${total} new` : "Notifications"}
        onClick={() => setOpen(!open)}
        className={cx(btn.icon, "relative")}
      >
        <Bell aria-hidden="true" className="size-5" strokeWidth={1.75} />
        {total > 0 ? (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 min-w-4 rounded-full bg-sa-alert px-1 text-center text-[10px] leading-4 font-bold text-white tabular-nums"
          >
            {total > 99 ? "99+" : total}
          </span>
        ) : null}
      </button>
      <div id="teacher-notifications" hidden={!open} className={cx(menuPanel, "w-[min(20rem,calc(100vw-2rem))]")}>
        <p className="border-b border-sa-line px-3 pt-2 pb-2.5 text-sm font-semibold text-sa-ink">Notifications</p>
        <div className="pt-1.5">
          {rows.length === 0 ? (
            <p className="px-3 py-3 text-sm text-sa-muted">You&apos;re all caught up.</p>
          ) : (
            rows.map((row) => (
              <Link key={row.href} href={row.href} onClick={() => setOpen(false)} className={menuRow}>
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-sa-alert" />
                {row.label(row.count)}
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function AccountMenu({ name, email, onSignOut }: { name: string; email: string; onSignOut: () => void }) {
  const { open, setOpen, box, button } = usePopover();
  const initial = (name.trim() || email).slice(0, 1).toUpperCase();
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="teacher-account-menu"
        aria-label="Account menu"
        onClick={() => setOpen(!open)}
        className={cx(btn.icon, "px-1")}
      >
        <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-full bg-sa-accent-dark text-sm font-bold text-white">
          {initial}
        </span>
        <ChevronDown aria-hidden="true" className="hidden size-4 sm:block" />
      </button>
      <div id="teacher-account-menu" hidden={!open} className={cx(menuPanel, "w-[min(17rem,calc(100vw-2rem))]")}>
        <div className="border-b border-sa-line px-3 pt-2 pb-3 text-xs text-sa-muted">
          <p className="truncate text-sm font-semibold text-sa-ink" title={name}>
            {name}
          </p>
          <p className="mt-0.5 truncate" title={email}>
            {email}
          </p>
          <p className="mt-0.5">Teacher</p>
        </div>
        <div className="pt-1.5">
          <button type="button" onClick={onSignOut} className={menuRow}>
            <LogOut aria-hidden="true" className="size-4" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

export function TeacherShell({
  name,
  email,
  initialRail,
  notifications,
  children,
}: {
  name: string;
  email: string;
  initialRail: boolean;
  notifications: TeacherNotifications;
  children: ReactNode;
}) {
  const router = useRouter();
  const [rail, setRail] = useState(initialRail);
  const [menuOpen, setMenuOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);

  const counts: Partial<Record<string, number>> = {
    "/teacher/approvals": notifications.approvals,
    "/teacher/reflections": notifications.reflections,
  };

  const toggleRail = () => {
    setRail(!rail);
    // A display preference only (no account data), scoped to /teacher.
    document.cookie = `${RAIL_COOKIE}=${rail ? "full" : "rail"}; path=/teacher; max-age=31536000; samesite=strict${
      window.location.protocol === "https:" ? "; secure" : ""
    }`;
  };

  const signOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    clearClientCaches();
    router.push("/");
  };

  const openMenu = () => {
    drawer.current?.showModal();
    setMenuOpen(true);
  };
  const closeMenu = () => drawer.current?.close();

  // The drawer never stays open behind the desktop sidebar.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 48rem)");
    const close = () => {
      if (wide.matches) drawer.current?.close();
    };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <div className="teacher-root min-h-screen bg-sa-bg font-sans text-sa-ink">
      <div
        className={cx(
          "md:grid md:min-h-screen md:grid-cols-[4.5rem_minmax(0,1fr)]",
          rail ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]" : "lg:grid-cols-[15.5rem_minmax(0,1fr)]",
        )}
      >
        <a
          href="#main"
          className="fixed top-2 left-2 z-50 -translate-y-24 rounded-lg bg-sa-ink px-4 py-3 text-sm font-semibold text-sa-bg focus:translate-y-0"
        >
          Skip to content
        </a>

        <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen flex-col border-r border-sa-line bg-sa-side md:flex">
          <div
            className={cx(
              "flex h-16 shrink-0 items-center border-b border-sa-line",
              rail ? "justify-center" : "justify-center lg:justify-between lg:pr-3 lg:pl-6",
            )}
          >
            {!rail ? (
              <Link href="/teacher" aria-label="SolveAd teacher home" className="hidden items-center gap-2.5 rounded-lg lg:inline-flex">
                <LogoTile />
                <span className="leading-tight">
                  <span className="block text-[15px] font-extrabold tracking-tight text-sa-ink">SolveAd</span>
                  <span className="block text-xs font-semibold text-sa-muted">Teacher portal</span>
                </span>
              </Link>
            ) : null}
            {/* Tablet widths always show the compact rail; the toggle is for desktop. */}
            <Link href="/teacher" aria-label="SolveAd teacher home" className="rounded-lg lg:hidden">
              <LogoTile />
            </Link>
            <button
              type="button"
              onClick={toggleRail}
              aria-pressed={rail}
              aria-label="Collapse the sidebar"
              title={rail ? "Expand the sidebar" : "Collapse the sidebar"}
              className={cx(btn.icon, "max-lg:hidden")}
            >
              <PanelLeft aria-hidden="true" className="size-[18px]" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            <NavList rail={rail} compact label="Teacher" counts={counts} />
          </div>
          <SideFooter name={name} email={email} rail={rail} compact onSignOut={signOut} />
        </aside>

        {/* Native modal dialog: keeps focus inside, closes on Escape, returns focus to the Menu button. */}
        <dialog
          ref={drawer}
          id="teacher-menu"
          aria-label="Menu"
          onClose={() => setMenuOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeMenu();
          }}
          className="teacher-drawer m-0 h-dvh max-h-none w-[min(19rem,88vw)] max-w-none border-r border-sa-line bg-sa-side p-0 backdrop:bg-sa-ink/45"
        >
          <div className="flex h-full flex-col">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-sa-line pr-2 pl-6">
              <Link href="/teacher" onClick={closeMenu} aria-label="SolveAd teacher home" className="inline-flex min-h-11 items-center gap-2.5 rounded-lg">
                <LogoTile />
                <span className="leading-tight">
                  <span className="block text-[15px] font-extrabold tracking-tight text-sa-ink">SolveAd</span>
                  <span className="block text-xs font-semibold text-sa-muted">Teacher portal</span>
                </span>
              </Link>
              <button type="button" onClick={closeMenu} aria-label="Close menu" className={btn.icon}>
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <NavList rail={false} label="Teacher menu" counts={counts} onNavigate={closeMenu} />
            </div>
            <SideFooter name={name} email={email} rail={false} onSignOut={signOut} />
          </div>
        </dialog>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-sa-line bg-sa-bg/95 px-3 backdrop-blur sm:gap-3 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={openMenu}
              aria-expanded={menuOpen}
              aria-controls="teacher-menu"
              aria-haspopup="dialog"
              aria-label="Menu"
              className={cx(btn.icon, "md:hidden")}
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>
            <Breadcrumbs />
            <NotificationsMenu notifications={notifications} />
            <AccountMenu name={name} email={email} onSignOut={signOut} />
          </header>
          <main id="main" tabIndex={-1} className="mx-auto max-w-[100rem] px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
