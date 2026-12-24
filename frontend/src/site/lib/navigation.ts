import { CONTENT_COUNTS as C, DAILY_PLAN_SHORT, numberWord } from "./contentRegistry";

/** Site navigation, defined once. Groups render as disclosure sections in the sidebar and an accordion on mobile. */
export interface NavItem {
  /** A path, optionally with a query (`/practice/python?lib=pandas`) or a hash. */
  to: string;
  label: string;
  desc?: string;
  /** Not a page of its own for breadcrumbs (a shortcut into another item's section, or a filtered view of it). */
  noCrumb?: boolean;
  /** Listed under the group's "More" sub-list, so a long group shows its main destinations first. Still a full nav entry. */
  more?: boolean;
}
export interface NavGroup {
  id: string;
  label: string;
  /** Short label for the desktop bar. */
  short?: string;
  to?: string; // a group without items is a plain link
  /** The group's own landing page: the group crumb links here (Labs → /lab, Career → /career). */
  hub?: string;
  items?: NavItem[];
}

/**
 * Six groups: Learn, Practice, Labs, Projects, Review, Progress (R23 / redesign 4, replacing D13's Home and Career groups). Each group
 * shows at most five entries; the rest sit under its "More" sub-list and on the group's hub page. Career lives under Practice, behind
 * its "Interview prep" entry (the /career hub). Nothing was removed: every route stays reachable from the navigation, and the home
 * page is the brand mark's link and the last Progress entry.
 * A path appears in one group only, so the sidebar never highlights two groups for one page.
 * Every count in a `desc` comes from the content registry (lib/contentRegistry.ts); none is typed here.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "learn",
    label: "Learn",
    hub: "/learn",
    items: [
      { to: "/daily", label: "Daily Learning", desc: `${DAILY_PLAN_SHORT}; ${C.dailyLessons} lessons in all` },
      { to: "/learn", label: "Learning paths", desc: "Four learning paths, a searchable topic library and the curriculum roadmap" },
      { to: "/knowledge-library", label: "Knowledge Library", desc: "Every note in one place: theory, visual, problem and dataset notes, mind maps and revision, by subject" },
      { to: "/notes", label: "Theory notes", desc: `${C.theoryNotes} topics: ${C.sqlNotes} SQL, ${C.trackNotes} Python and data engineering` },
      { to: "/mindmaps", label: "Mind maps", desc: `${C.mindmaps} maps of how topics connect` },
      { to: "/data-engineering", label: "Learning tracks", desc: "Python, ETL, warehousing, Spark, Airflow, dbt, cloud", more: true },
      { to: "/patterns", label: "SQL patterns", more: true },
      { to: "/concepts", label: "Concept guides", more: true },
      { to: "/shortcuts", label: "Shortcuts & cheat sheets", more: true },
      { to: "/cheatsheet", label: "SQL cheat sheet", more: true },
      { to: "/visual-notes", label: "Visual Notes", desc: "Animated sketchnotes for every dataset, subject and practice problem", more: true },
      { to: "/study-notes", label: "My solved-problem PDFs", desc: "Study-note PDFs of the problems you have solved", more: true },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    items: [
      { to: "/questions", label: "SQL practice", desc: `${C.sqlQuestions} graded questions on real PostgreSQL, each with the SQL Visualizer` },
      { to: "/playground", label: "SQL playground", desc: `${numberWord(C.practiceDatabases, true)} practice databases` },
      { to: "/practice/python", label: "Python practice", desc: `${C.pythonExercises} problems that run in your browser` },
      { to: "/query-visualizer", label: "SQL Visualizer", desc: "Watch a query run on real rows (also on every SQL question)" },
      { to: "/career", label: "Interview prep", desc: "Career hub: interview preparation for data analyst and data engineer roles" },
      { to: "/practice/python?lib=pandas", label: "Pandas", desc: `The ${C.pandasExercises} Python problems that use pandas`, noCrumb: true, more: true },
      { to: "/practice/python?lib=numpy", label: "NumPy", desc: `The ${C.numpyExercises} Python problems that use NumPy`, noCrumb: true, more: true },
      { to: "/scenarios", label: "Business scenarios", more: true },
      { to: "/solution-comparison", label: "Solution comparison", more: true },
      { to: "/ai-tutor", label: "Query helper", desc: "Hints, explanations and result checks", more: true },
      { to: "/challenge", label: "Weekly challenge", more: true },
      { to: "/interview", label: "Interview sets", desc: `${numberWord(C.interviewSets, true)} question sets by role`, more: true },
      { to: "/mock-interview", label: "Mock interview", desc: "Timed, graded", more: true },
      { to: "/career/answers", label: "Answer practice", desc: "Model answers, spaced review", more: true },
      { to: "/readiness", label: "Interview readiness", desc: "Evidence-based estimate", more: true },
      { to: "/career/planner", label: "Study planner", desc: "Week-by-week plan by role", more: true },
      { to: "/career/companies", label: "Prep by company type", more: true },
    ],
  },
  {
    id: "labs",
    label: "Labs",
    hub: "/lab",
    items: [
      // Phase 6 data engineering lab (stage 5): realistic datasets, case studies, debugging and a pipeline that really runs.
      { to: "/datasets", label: "Datasets", desc: `${numberWord(C.labDatasets, true)} lab datasets: dictionary, preview, CSV` },
      { to: "/lab/cases", label: "SQL case studies", desc: "Business questions on the datasets, checked against a reference" },
      { to: "/lab/debug", label: "Debugging challenges", desc: "Fix broken SQL and Python; hidden data checks the fix" },
      { to: "/lab/pipeline", label: "Pipeline playground", desc: "Extract, validate, transform, load and analyse, really run" },
      { to: "/lab", label: "All labs", desc: "Every lab and tool on one page" },
      { to: "/etl-builder", label: "ETL pipeline builder", desc: "Source to load, with previews and logs", more: true },
      { to: "/dq-exercises", label: "Data quality exercises", desc: "Five dimensions, before and after score", more: true },
      { to: "/data-quality", label: "Data quality lab", desc: "Rules, runs, reports", more: true },
      { to: "/debug-lab", label: "Pipeline debugging lab", desc: "Nine guided pipeline bugs (the older lab; see Debugging challenges)", more: true },
      { to: "/dag-simulator", label: "DAG simulator", desc: "DAGs, retries and failures, Airflow concepts", more: true },
      { to: "/schema-designer", label: "Schema designer", desc: "Keys, relationships, normalization, indexes", more: true },
      { to: "/de-scenarios", label: "Data engineering scenarios", desc: "Upserts, late data, retries, reconciliation", more: true },
      { to: "/data-profiler", label: "Data profiler", desc: "Profile your own CSV: types, missing values, duplicates, outliers", more: true },
      { to: "/visual", label: "Visual learning", desc: "Watch code, data, APIs and pipelines run", more: true },
      { to: "/data-generator", label: "Dataset generator", more: true },
      { to: "/schema", label: "Northwind schema", more: true },
    ],
  },
  {
    id: "projects",
    label: "Projects",
    hub: "/projects-lab",
    items: [
      { to: "/projects-lab", label: "Guided projects", desc: `${C.projects} guided data projects, ${numberWord(C.capstones)} of them capstones, checked automatically` },
      { to: "/projects-lab?q=capstone", label: "Data engineering capstones", desc: `The ${numberWord(C.capstones)} end-to-end capstones on the lab datasets`, noCrumb: true },
      { to: "/portfolio", label: "Portfolio", desc: "Your verified work, ready to share" },
      { to: "/portfolio/export", label: "Portfolio export", desc: "ZIP or GitHub repository of your verified work" },
    ],
  },
  {
    id: "review",
    label: "Review",
    hub: "/review",
    items: [
      { to: "/review", label: "Revision queue", desc: "Spaced review of what you solved and missed" },
      { to: "/flashcards", label: "Flashcards", desc: "Spaced recall of the questions you solved" },
      { to: "/mistakes", label: "Mistake notebook", desc: "What went wrong, by topic, and if it is fixed" },
      { to: "/assessment/practice", label: "Assessments", desc: "Topic-wise practice assessment: SQL, Python, pandas and NumPy" },
      { to: "/history", label: "Submission history", desc: "Submissions, saved solutions and what to revise" },
      { to: "/practice/python/assessment", label: "Python assessment", desc: "Timed, three problems", more: true },
      { to: "/assessments", label: "Skill assessments", desc: "Timed, server-graded SQL and Python (sign-in)", more: true },
    ],
  },
  {
    id: "progress",
    label: "Progress",
    hub: "/dashboard",
    items: [
      { to: "/dashboard", label: "Dashboard", desc: "Continue where you left off: goals, streak, revision and what to do next" },
      { to: "/progress", label: "Progress", desc: "Solved questions and activity" },
      { to: "/analytics", label: "Performance analytics", desc: "Solve time, topic strength, activity" },
      { to: "/achievements", label: "Achievements & missions", desc: "XP, level, streak, daily missions" },
      { to: "/leaderboard", label: "Leaderboard" },
      { to: "/", label: "Home", desc: "What DataForge offers and where to start", more: true },
    ],
  },
];

/**
 * Appearance shortcuts: the two Studios. They are settings screens, not part of the six learning categories, so they live beside
 * NAV_GROUPS (the sidebar footer and the mobile drawer render them) and never highlight a group.
 */
export const APPEARANCE_LINKS: (NavItem & { id: "theme" | "motion" })[] = [
  { id: "theme", to: "/settings/theme", label: "Theme Studio", desc: "Presets, colours and fonts" },
  { id: "motion", to: "/settings/motion", label: "Motion Studio", desc: "Motion profile, speed and effects" },
];

/** The path part of a nav target, without its query or hash. */
export const baseOf = (to: string) => to.split(/[?#]/)[0];
const queryOf = (to: string) => { const q = to.split("#")[0].split("?")[1]; return q ? new URLSearchParams(q) : null; };
/** "/lab/cases/" and "/lab/cases" are the same page (the static host serves both): compare without the trailing slash. */
const norm = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
const covers = (base: string, pathname: string) => base !== "/" && (pathname === base || pathname.startsWith(`${base}/`));

/**
 * Is this nav row the page on screen? Exact path, like a NavLink with `end`. Items that share a path are told apart by their query:
 * `/practice/python?lib=pandas` is current only when the address has `lib=pandas`, and the plain `/practice/python` only when no
 * sibling's query matches.
 */
export function isNavItemCurrent(item: NavItem, rawPath: string, search: string): boolean {
  const pathname = norm(rawPath);
  const base = baseOf(item.to);
  if (base !== pathname) return false;
  const here = new URLSearchParams(search);
  const matches = (q: URLSearchParams | null) => !!q && [...q.entries()].every(([k, v]) => here.get(k) === v);
  const own = queryOf(item.to);
  if (own) return matches(own);
  return !NAV_GROUPS.some((g) => g.items?.some((i) => i !== item && baseOf(i.to) === base && matches(queryOf(i.to))));
}

/** The main and the "More" entries of a group, in order. */
export function splitItems(group: NavGroup): { main: NavItem[]; more: NavItem[] } {
  const items = group.items ?? [];
  return { main: items.filter((i) => !i.more), more: items.filter((i) => i.more) };
}

/**
 * The navigation item that holds the current path: an exact match, else the item with the longest path that covers it
 * (a note belongs to "SQL notes", a lesson to "Daily Learning"). Items that are only a shortcut into another item's section
 * (`noCrumb`) never win unless they are the exact path. Null when the path is not in the navigation. The sidebar starts its
 * keyboard focus stop on this item.
 */
export function activeItem(rawPath: string): { group: string; item: NavItem; exact: boolean } | null {
  const pathname = norm(rawPath);
  let best: { group: string; item: NavItem; exact: boolean; len: number } | null = null;
  for (const g of NAV_GROUPS) {
    for (const item of g.items ?? []) {
      const base = baseOf(item.to);
      const exact = base === pathname;
      if (item.noCrumb && !exact) continue;
      if (!exact && !covers(base, pathname)) continue;
      const len = exact ? Infinity : base.length;
      if (!best || len > best.len) best = { group: g.id, item, exact, len };
    }
  }
  return best && { group: best.group, item: best.item, exact: best.exact };
}

/** Which group the current path belongs to (for highlighting). The home page belongs to no group: it is the brand mark's page. */
export function activeGroup(rawPath: string): string | null {
  const pathname = norm(rawPath);
  if (pathname === "/") return null;
  for (const g of NAV_GROUPS) {
    if (g.to && (g.to === "/" ? pathname === "/" : pathname.startsWith(g.to))) return g.id;
    if (g.items?.some((i) => covers(baseOf(i.to), pathname))) return g.id;
  }
  return null;
}

export interface NavCrumb { label: string; to?: string }

/**
 * The trail for a path: its group, then the section it belongs to (the nav item with the longest matching path).
 * Detail pages (a note, a lesson, a question) end at their section, which links back to it. Empty for the home page and
 * for pages that are not in the navigation.
 */
export function breadcrumbFor(rawPath: string): NavCrumb[] {
  const pathname = norm(rawPath);
  if (pathname === "/") return [];
  let best: { group: NavGroup; item: NavItem; len: number } | undefined;
  for (const group of NAV_GROUPS) {
    for (const item of group.items ?? []) {
      const base = baseOf(item.to);
      if (item.noCrumb || !covers(base, pathname)) continue;
      if (!best || base.length > best.len) best = { group, item, len: base.length };
    }
  }
  if (!best) return [];
  const exact = baseOf(best.item.to) === pathname;
  // The group crumb links to the group's hub, unless that is this page, the home page, or the section crumb's own link.
  const hub = best.group.hub;
  const group: NavCrumb = hub && hub !== "/" && hub !== pathname && hub !== baseOf(best.item.to) ? { label: best.group.label, to: hub } : { label: best.group.label };
  return [group, exact ? { label: best.item.label } : { label: best.item.label, to: best.item.to }];
}

/**
 * B-04: the single trail for a page that names its own crumbs (a lesson, a note, a lab page). The navigation group comes first
 * (linked to its hub), then the page's items. A page's "Lab" or group-name crumb is dropped, a crumb that points at a nav entry
 * takes that entry's label (so labels match the menu), and a crumb that repeats the previous one's link is dropped.
 * Without page items it is `breadcrumbFor(pathname)`.
 */
export function mergedTrail(pathname: string, pageItems: NavCrumb[] | null): NavCrumb[] {
  const nav = breadcrumbFor(pathname);
  if (!pageItems || pageItems.length === 0) return nav;
  const groupCrumb = nav[0];
  const labelFor = new Map<string, string>();
  for (const g of NAV_GROUPS) for (const i of g.items ?? []) if (!i.noCrumb) labelFor.set(i.to, i.label);
  const groupNames = new Set(NAV_GROUPS.map((g) => g.label.toLowerCase()).concat(["lab"]));
  const out: NavCrumb[] = groupCrumb ? [groupCrumb] : [];
  for (const c of pageItems) {
    if (groupNames.has(c.label.trim().toLowerCase())) continue;
    const label = (c.to && labelFor.get(c.to)) || c.label;
    const prev = out[out.length - 1];
    if (c.to && prev?.to === c.to) continue;
    out.push(c.to ? { label, to: c.to } : { label });
  }
  // The section crumb a page names without a link (an index page) still gets the menu's label.
  if (groupCrumb && out.length === 2 && !out[1].to && nav[1] && !nav[1].to) out[1] = { label: nav[1].label };
  return out;
}
