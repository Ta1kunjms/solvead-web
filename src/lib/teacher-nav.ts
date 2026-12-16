/**
 * Teacher portal navigation. Pure (unit-tested): drives the sidebar, the mobile
 * drawer and the breadcrumbs. Modeled on the Taikun admin's nav.
 *
 * Only list routes that exist (a test checks this).
 */

export type TeacherNavIcon = "overview" | "approvals" | "classes" | "students" | "content" | "reflections" | "leaderboard";

export type TeacherNavItem = { href: string; label: string; icon: TeacherNavIcon };
export type TeacherNavGroup = { label: string; items: TeacherNavItem[] };
export type Crumb = { label: string; href?: string };

export const TEACHER_NAV: TeacherNavGroup[] = [
  { label: "Start", items: [{ href: "/teacher", label: "Overview", icon: "overview" }] },
  {
    label: "Teaching",
    items: [
      { href: "/teacher/approvals", label: "Approvals", icon: "approvals" },
      { href: "/teacher/classes", label: "Classes", icon: "classes" },
      { href: "/teacher/student-management", label: "Students", icon: "students" },
      { href: "/teacher/reflections", label: "Reflections", icon: "reflections" },
    ],
  },
  { label: "Content", items: [{ href: "/teacher/content", label: "Levels & activities", icon: "content" }] },
  { label: "Insights", items: [{ href: "/teacher/leaderboard", label: "Leaderboard", icon: "leaderboard" }] },
];

const ITEMS = TEACHER_NAV.flatMap((group) => group.items);

/** The menu item a page belongs to: an exact match, or the longest parent path. */
export function teacherActiveHref(path: string): string | null {
  const clean = path.replace(/\/+$/, "") || "/";
  if (ITEMS.some((item) => item.href === clean)) return clean;
  const parent = ITEMS.filter((item) => item.href !== "/teacher" && clean.startsWith(`${item.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
  return parent?.href ?? null;
}

/** Labels for detail pages below a menu item (ids are never shown). */
const DETAIL_LABELS: Array<[RegExp, string]> = [
  [/^\/teacher\/content\/activities\/[^/]+$/, "Activity"],
  [/^\/teacher\/content\/lessons\/[^/]+$/, "Lesson"],
  [/^\/teacher\/classes\/[^/]+$/, "Class"],
];

export function teacherBreadcrumbs(path: string): Crumb[] {
  const clean = path.replace(/\/+$/, "") || "/";
  const active = teacherActiveHref(clean);
  const item = ITEMS.find((candidate) => candidate.href === active);
  if (!item) return [{ label: "Teacher portal" }];
  if (item.href === clean) return [{ label: item.label }];

  const detail = DETAIL_LABELS.find(([pattern]) => pattern.test(clean))?.[1] ?? "Details";
  return [{ label: item.label, href: item.href }, { label: detail }];
}
