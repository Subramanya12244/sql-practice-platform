import { splitFrontmatter } from "./learning";
import { extractTasks, type Task } from "./tasks";
import { dataSink } from "./dataSync";

export interface Project {
  slug: string;
  title: string;
  level: string;
  description: string;
  technologies: string[];
  dataset: string;
  prerequisites: string[];
  minutes: number;
  /** Markdown with `<!--task:id-->` markers where task blocks were. */
  body: string;
  tasks: Task[];
}
/**
 * `automated`: tasks graded by running the learner's code (SQL or Python). `decisions`: design-decision tasks, graded in the
 * browser against a fixed option (not counted as auto-checked, E-06). `manual`: checklist steps (self-attested).
 */
export type ProjectMeta = Omit<Project, "body" | "tasks"> & { taskCount: number; automated: number; decisions?: number; manual: number };

const files = import.meta.glob("../content/projects/*.md", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
const list = (v?: string) => (v ?? "").replace(/^\[|\]$/g, "").split(",").map((s) => s.trim()).filter(Boolean);
const LEVEL: Record<string, number> = { Beginner: 0, Intermediate: 1, Advanced: 2 };

export function parseProject(raw: string, fallback: string): Project {
  const { meta, body } = splitFrontmatter(raw);
  const { tasks, rest } = extractTasks(body);
  return {
    slug: meta.slug || fallback,
    title: meta.title || fallback,
    level: meta.level || "Beginner",
    description: meta.description || "",
    technologies: list(meta.technologies),
    dataset: meta.dataset || "northwind",
    prerequisites: list(meta.prerequisites),
    minutes: Number(meta.minutes) || 60,
    body: rest,
    tasks,
  };
}

let cache: Promise<Project[]> | null = null;
export function loadAllProjects(): Promise<Project[]> {
  cache ??= Promise.all(Object.entries(files).map(async ([p, load]) => parseProject(await load(), p.split("/").pop()!.replace(/\.md$/, "")))).then((all) =>
    all.sort((a, b) => (LEVEL[a.level] ?? 1) - (LEVEL[b.level] ?? 1) || a.title.localeCompare(b.title)),
  );
  return cache;
}
export const loadProjectIndex = async (): Promise<ProjectMeta[]> =>
  (await loadAllProjects()).map(({ body: _b, tasks, ...m }) => ({
    ...m,
    taskCount: tasks.length,
    automated: tasks.filter((t) => t.type === "sql" || t.type === "python").length,
    decisions: tasks.filter((t) => t.type === "decision").length,
    manual: tasks.filter((t) => t.type === "checklist").length,
  }));
export const loadProject = async (slug: string) => (await loadAllProjects()).find((p) => p.slug === slug);

/**
 * D9 / E-01: the copy of a project that goes into the prerendered page data. Reference solutions, hidden Python tests,
 * explanations and decision answers are removed, so they are not in the server HTML. The page fetches the full project
 * (`loadFullProject`, one lazy Markdown chunk) only when the learner checks a Python task, answers a decision or reveals a
 * solution. SQL `check` queries stay: the browser needs them to grade. Grading is client-side, so a determined learner can
 * still find the answers in the JavaScript; this keeps them out of view-source and makes a reveal a recorded event.
 */
export function redactTask(t: Task): Task {
  switch (t.type) {
    case "sql": return { ...t, solution: "" };
    case "python": {
      const { hidden: _h, explanation: _e, ...rest } = t;
      return { ...rest, solution: "", redacted: true };
    }
    case "decision": return { ...t, answer: -1, why: [] };
    default: return t;
  }
}
export const publicProject = (p: Project): Project => ({ ...p, tasks: p.tasks.map(redactTask) });

/** The full project for one slug: loads only that project's Markdown chunk (the file name is the slug, checked by a test). */
export async function loadFullProject(slug: string): Promise<Project | undefined> {
  const load = files[`../content/projects/${slug}.md`];
  if (!load) return loadProject(slug);
  const p = parseProject(await load(), slug);
  return p.slug === slug ? p : loadProject(slug);
}

/**
 * Phase 6 capstones name a lab dataset as `dataset: ds-<slug>` (the PGlite id from `pgDatasetId` in lib/lab/datasets/loader.ts).
 * `labDatasetSlug` is that slug, or null for the older bundled datasets. `ensureProjectDataset` registers a lab dataset once with
 * the existing PGlite runner (`registerWithPglite`, loaded lazily so the loader stays out of this module's chunk); for any other
 * dataset it resolves at once, because the project page registers those as before.
 */
export const labDatasetSlug = (dataset: string): string | null => (dataset.startsWith("ds-") ? dataset.slice(3) : null);
const labDatasetReady = new Map<string, Promise<void>>();
export function ensureProjectDataset(dataset: string): Promise<void> {
  const slug = labDatasetSlug(dataset);
  if (!slug) return Promise.resolve();
  let ready = labDatasetReady.get(slug);
  if (!ready) {
    ready = import("./lab/datasets/loader").then(async ({ loadDataset, registerWithPglite }) => {
      await registerWithPglite(await loadDataset(slug));
    });
    ready.catch(() => labDatasetReady.delete(slug)); // a failed load can be retried
    labDatasetReady.set(slug, ready);
  }
  return ready;
}

// ── Progress (this browser) ────────────────────────────────────────────────
export type ProjectStatus = "Not started" | "In progress" | "Submitted" | "Under evaluation" | "Completed" | "Changes requested" | "Rejected";
/** Set only by an admin review on the account (migration 004); never set in the browser. */
export type ReviewStatus = "Submitted" | "Under evaluation" | "Completed" | "Changes requested" | "Rejected";

export interface ProjectProgress {
  tasks: Record<string, { passed: boolean; code?: string; at: string; message?: string }>;
  checklist: Record<string, boolean[]>;
  submission?: { url?: string; notes?: string; at: string; review?: { status: ReviewStatus; comment?: string; at?: string } };
}

const KEY = (slug: string) => `sqlp.project.${slug}`;
export function getProjectProgress(slug: string): ProjectProgress {
  try {
    return { tasks: {}, checklist: {}, ...(JSON.parse(localStorage.getItem(KEY(slug)) ?? "{}") as Partial<ProjectProgress>) };
  } catch {
    return { tasks: {}, checklist: {} };
  }
}
/** `submitted` marks a new submission, which is recorded once on the account. */
export function saveProjectProgress(slug: string, p: ProjectProgress, submitted = false) {
  try {
    localStorage.setItem(KEY(slug), JSON.stringify(p));
  } catch {
    /* ignore */
  }
  dataSink()?.project(slug, p, submitted);
}

/** One plain sentence for learners: what makes a project Completed. Shown on the project page. */
export const COMPLETION_RULE =
  "A project is Completed when every automated check passes and every checklist box is ticked. A reviewer can still ask for changes or reject a submission, and then that decision is shown.";

/**
 * Whether every box of one checklist task is ticked. With the full task definition every item must be ticked. The task lists
 * the dashboards use carry only `{ id, type }` (no `items`); the page always saves a full-length tick array, so there the
 * saved array must be non-empty and all true (the same test as `taskState` in projectsLab). A checklist without items attests nothing.
 */
function checklistTicked(task: Project["tasks"][number], ticks: boolean[] | undefined): boolean {
  const items = (task as { items?: unknown[] }).items;
  if (Array.isArray(items)) return items.length > 0 && items.every((_, i) => ticks?.[i] === true);
  return (ticks?.length ?? 0) > 0 && (ticks ?? []).every(Boolean);
}

/**
 * Status is derived, never stored, so it can't drift from the evidence. The completion rule (PY-004):
 * - Completed: every automated task passes AND every checklist box is ticked (self-attested; a project without a checklist
 *   needs only the automated tasks). A project with no automated task at all (a checklist-only design project) is never
 *   completed by ticking alone: there is no automated evidence, so it waits for a reviewer.
 * - Under evaluation: submitted, all automated tasks pass, but some checklist box is still unticked.
 * - Submitted: the learner submitted before every automated task passed.
 * - In progress: anything attempted. Opening a project changes nothing.
 * A reviewer's decision on the latest submission (Completed / Changes requested / Rejected) takes precedence over everything,
 * including self-attestation. A reviewer's "Submitted" or "Under evaluation" mark does not undo a fully attested project.
 * Keep COMPLETION_RULE, the project page and the help text in step with this.
 */
export function projectStatus(project: Pick<Project, "tasks">, p: ProjectProgress): ProjectStatus {
  const automated = project.tasks.filter((t) => t.type !== "checklist");
  const manual = project.tasks.filter((t) => t.type === "checklist");
  const allPassed = automated.length > 0 && automated.every((t) => p.tasks[t.id]?.passed);
  const attested = manual.every((t) => checklistTicked(t, p.checklist[t.id]));
  const reviewed = p.submission?.review?.status;
  if (reviewed === "Completed" || reviewed === "Changes requested" || reviewed === "Rejected") return reviewed;
  if (allPassed && attested) return "Completed";
  if (p.submission) return allPassed ? "Under evaluation" : "Submitted";
  const touched = Object.keys(p.tasks).length > 0 || Object.values(p.checklist).some((c) => c.some(Boolean));
  return touched ? "In progress" : "Not started";
}

/**
 * The progress after a task check. A result with a `phase` ("load": Python could not start, "stopped": the learner pressed Stop)
 * is not an attempt, so it changes nothing; a start failure must never show a task as failed or move the project's status.
 */
export function withTaskResult(p: ProjectProgress, taskId: string, r: { ok: boolean; message: string; phase?: string }, code: string, at: string): ProjectProgress {
  if (r.phase) return p;
  return { ...p, tasks: { ...p.tasks, [taskId]: { passed: r.ok, code, at, message: r.message } } };
}

/** True when the project is Completed only by the learner's own ticks, not by an admin's approval. */
export function isSelfChecked(project: Pick<Project, "tasks">, p: ProjectProgress): boolean {
  return projectStatus(project, p) === "Completed" && p.submission?.review?.status !== "Completed" && project.tasks.some((t) => t.type === "checklist");
}

/** The three-state view used by the planner and the recommendations: Completed follows `projectStatus`. */
export function projectState(project: Pick<Project, "tasks">, p: ProjectProgress): "Completed" | "In progress" | "Not started" {
  if (projectStatus(project, p) === "Completed") return "Completed";
  const passed = project.tasks.some((t) => t.type !== "checklist" && p.tasks[t.id]?.passed);
  return passed || Object.keys(p.checklist).length ? "In progress" : "Not started";
}

export function isRepoUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /^(github\.com|gitlab\.com|bitbucket\.org)$/.test(u.hostname) && u.pathname.split("/").filter(Boolean).length >= 2;
  } catch {
    return false;
  }
}

/**
 * E-18: what a project's own definition says it exercises and what completes it, derived only from its front matter and tasks
 * (no invented text). Works on the redacted page copy: titles, types and checklist items are never redacted.
 */
export interface ProjectOutline {
  technologies: string[];
  /** Task titles by kind, in task order. */
  sql: string[];
  python: string[];
  decisions: string[];
  checklists: { title: string; items: number }[];
}
export function projectOutline(p: Pick<Project, "technologies" | "tasks">): ProjectOutline {
  const of = (type: Task["type"]) => p.tasks.filter((t) => t.type === type).map((t) => t.title);
  return {
    technologies: p.technologies,
    sql: of("sql"),
    python: of("python"),
    decisions: of("decision"),
    checklists: p.tasks.flatMap((t) => (t.type === "checklist" ? [{ title: t.title, items: t.items.length }] : [])),
  };
}

/** True for a task copy from the page data whose reference parts were removed by `redactTask` (E-01). */
export function isRedactedTask(t: Task): boolean {
  if (t.type === "python") return Boolean(t.redacted);
  if (t.type === "sql") return !t.solution;
  if (t.type === "decision") return !(t.answer >= 0) || !t.why?.length;
  return false;
}

/**
 * The capstones and the lab dataset each uses (`dataset: ds-<slug>`), for the dataset pages' "Used in" block (E-13). Loads only
 * the capstone files, lazily, after mount.
 */
export async function loadCapstoneIndex(): Promise<{ slug: string; title: string; datasetSlug: string }[]> {
  const caps = Object.entries(files).filter(([p]) => /\/capstone-[^/]+\.md$/.test(p));
  const all = await Promise.all(caps.map(async ([p, load]) => parseProject(await load(), p.split("/").pop()!.replace(/\.md$/, ""))));
  return all.flatMap((p) => { const d = labDatasetSlug(p.dataset); return d ? [{ slug: p.slug, title: p.title, datasetSlug: d }] : []; }).sort((a, b) => a.title.localeCompare(b.title));
}
