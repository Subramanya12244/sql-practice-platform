/**
 * Portfolio export: the learner's own solutions and project write-ups as plain files, for a ZIP
 * download or a GitHub repository. Only what the learner selects is included, and only work they
 * actually solved (SQL: the query of a correct submission; Python: the last passing check; projects:
 * the code of each passed task). Projects are grouped by what backs them: verified by checks,
 * self-checked, reviewer approved, or still in progress (E-02, E-04, E-08). Nothing is published automatically.
 */
import type { Project } from "./projects";
import type { DecisionTask } from "./tasks";

export interface ExportSql { number: number; slug: string; title: string; topic: string; difficulty: string; objective: string; sql: string }
export interface ExportPy { code: string; slug: string; title: string; category: string; difficulty: string; source: string }
/** The learner's passing code for one project task, and when it passed. `assisted`: a solution was shown, or a decision retried. */
export interface ExportTaskCode { code?: string; at: string; assisted?: boolean }
export interface ExportProject {
  project: Project;
  status: string;
  tasksPassed: string[];
  repoUrl?: string;
  /** Completed only through the learner's own checklist ticks (E-08). */
  selfChecked?: boolean;
  reviewerApproved?: boolean;
  /** Passed tasks with their stored code (E-02). */
  passed?: Record<string, ExportTaskCode>;
}
export interface ExportSelection { title: string; author: string; sql: ExportSql[]; python: ExportPy[]; projects: ExportProject[] }

const safe = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const day = (iso: string) => iso.slice(0, 10);

/** Comment header: what the query answers. Markdown backticks are kept as plain text. */
function sqlFile(q: ExportSql): string {
  return `-- Q${q.number} ${q.title}\n-- Topic: ${q.topic} · ${q.difficulty}\n-- Task: ${oneLine(q.objective).replace(/\n/g, " ")}\n\n${q.sql.trim()}\n`;
}
function pyFile(p: ExportPy): string {
  return `"""${p.code} ${p.title}\nCategory: ${p.category} · ${p.difficulty}\n"""\n\n${p.source.trim()}\n`;
}

/** The project's "## " sections by heading. */
export function projectSections(project: Pick<Project, "body">): Record<string, string> {
  return Object.fromEntries(project.body.split(/\n(?=## )/).map((s) => [s.match(/^## (.+)/)?.[1]?.trim() ?? "", s.replace(/^## .+\n/, "").replace(/<!--task:[^>]*-->/g, "").trim()]));
}
/** The first section that exists among `names` (the older projects say "Business problem", the capstones "Problem statement"). */
export const sectionOf = (sections: Record<string, string>, ...names: string[]): string => names.map((n) => sections[n]).find((x) => x && x.trim()) ?? "";

/** Status as it should read in a portfolio: what backs a Completed project is always said (E-08). */
export function portfolioStatus(e: Pick<ExportProject, "status" | "selfChecked" | "reviewerApproved">): string {
  if (e.status !== "Completed") return e.status;
  if (e.reviewerApproved) return "Completed (reviewer approved)";
  return e.selfChecked ? "Completed (self-checked)" : "Completed (verified by checks)";
}

const executed = (p: Project) => p.tasks.filter((t) => t.type === "sql" || t.type === "python");
const taskFile = (p: Project, id: string): string | null => {
  const i = p.tasks.findIndex((t) => t.id === id);
  const t = p.tasks[i];
  if (!t || (t.type !== "sql" && t.type !== "python")) return null;
  return `${String(i + 1).padStart(2, "0")}-${safe(t.id)}.${t.type === "sql" ? "sql" : "py"}`;
};
/** Stored code worth exporting: present, and not just the untouched starter (older Python records stored the starter). */
const realCode = (p: Project, id: string, c?: ExportTaskCode): string | null => {
  const t = p.tasks.find((x) => x.id === id);
  const code = c?.code?.trim();
  if (!t || !code || ("starter" in t && t.starter.trim() === code)) return null;
  return code;
};

/** README for a project: problem, requirements, dataset, architecture, the learner's verified work with links to the code, outcome. */
export function projectReadme(e: ExportProject, author: string): string {
  const { project } = e;
  const sections = projectSections(project);
  const passed = e.passed ?? {};
  const decisions = project.tasks.filter((t): t is DecisionTask => t.type === "decision" && e.tasksPassed.includes(t.id) && t.answer >= 0);
  const auto = executed(project);
  const done = auto.filter((t) => e.tasksPassed.includes(t.id));
  const workLine = (t: (typeof auto)[number]) => {
    const ok = e.tasksPassed.includes(t.id);
    const file = taskFile(project, t.id);
    const code = ok ? realCode(project, t.id, passed[t.id]) : null;
    const when = ok && passed[t.id]?.at ? `, check passed ${day(passed[t.id].at)}` : "";
    const assisted = ok && passed[t.id]?.assisted ? ", assisted" : "";
    return `- [${ok ? "x" : " "}] ${code && file ? `[${t.title}](${file})` : t.title} (${t.type === "sql" ? "SQL" : "Python"}${when}${assisted})`;
  };
  const problem = sectionOf(sections, "Business problem", "Problem statement");
  const requirements = sectionOf(sections, "Business requirements", "Requirements");
  const technical = sectionOf(sections, "Technical requirements");
  const dataset = sectionOf(sections, "Dataset");
  const outputs = sectionOf(sections, "Expected outputs", "Expected output");
  const blocks = [
    `# ${project.title}`,
    project.description,
    `**Status:** ${portfolioStatus(e)} · **Level:** ${project.level} · **Stack:** ${project.technologies.join(", ")}${e.repoUrl ? ` · **Code:** ${e.repoUrl}` : ""}`,
    problem && `## Business problem\n\n${problem}`,
    requirements && `## Requirements\n\n${requirements}${technical ? `\n\n${technical}` : ""}`,
    dataset && `## Dataset\n\n${dataset}`,
    sections["Architecture"] && `## Architecture\n\n${sections["Architecture"]}`,
    auto.length && `## Work completed\n\nEach checked step passed DataForge's automated check (SQL on PostgreSQL, Python against tests). Linked steps include the code that passed.\n\n${auto.map(workLine).join("\n")}`,
    decisions.length && `## Design decisions\n\n${decisions.map((d) => `- **${d.title}:** ${d.options[d.answer]}. ${d.why[d.answer] ?? ""}${passed[d.id]?.assisted ? " (answered after a retry)" : ""}`.trim()).join("\n")}`,
    outputs && `## Expected outputs\n\n${outputs}`,
    `## Outcome\n\n${done.length} of ${auto.length} automated checks passed${decisions.length ? `, ${decisions.length} design decision${decisions.length === 1 ? "" : "s"} answered` : ""}. ${portfolioStatus(e)}.${e.selfChecked ? " The manual steps were ticked by the learner and are not verified." : ""}`,
    `---\n\nBuilt by ${author} on DataForge.`,
  ];
  return blocks.filter((b): b is string => typeof b === "string" && b.trim() !== "").join("\n\n") + "\n";
}

/** One project task file: a header saying what it is and that it passed, then the learner's code. */
function projectTaskFile(p: Project, id: string, c: ExportTaskCode, code: string): string {
  const t = p.tasks.find((x) => x.id === id)!;
  const head = [`${p.title}: ${t.title}`, `Passed DataForge's automated check on ${day(c.at)}${c.assisted ? " (assisted: a reference solution was shown first)" : ""}.`];
  return t.type === "sql" ? `${head.map((h) => `-- ${h}`).join("\n")}\n\n${code}\n` : `"""${head.join("\n")}\n"""\n\n${code}\n`;
}

export function buildExport(sel: ExportSelection): Record<string, string> {
  const files: Record<string, string> = {};
  for (const q of sel.sql) files[`sql/q${String(q.number).padStart(3, "0")}-${safe(q.title)}.sql`] = sqlFile(q);
  for (const p of sel.python) files[`python/${p.slug.replace(/-/g, "_")}.py`] = pyFile(p);
  for (const e of sel.projects) {
    files[`projects/${e.project.slug}/README.md`] = projectReadme(e, sel.author);
    for (const id of e.tasksPassed) {
      const file = taskFile(e.project, id);
      const c = e.passed?.[id];
      const code = realCode(e.project, id, c);
      if (file && c && code) files[`projects/${e.project.slug}/${file}`] = projectTaskFile(e.project, id, c, code);
    }
  }
  const list = (heading: string, items: string[]) => (items.length ? `## ${heading}\n\n${items.join("\n")}` : "");
  const projectLine = (e: ExportProject) => `- [${e.project.title}](projects/${e.project.slug}/README.md) · ${portfolioStatus(e)} · ${e.tasksPassed.filter((id) => executed(e.project).some((t) => t.id === id)).length}/${executed(e.project).length} checks`;
  const completed = sel.projects.filter((e) => e.status === "Completed");
  const open = sel.projects.filter((e) => e.status !== "Completed");
  files["README.md"] = [
    `# ${sel.title}`,
    `Data engineering practice by ${sel.author}: SQL on a real PostgreSQL database, Python data processing, and end-to-end projects.`,
    sel.sql.length || sel.python.length ? "Every SQL and Python solution listed here passed its automated check on DataForge." : "",
    list("SQL", sel.sql.map((q) => `- [Q${q.number} ${q.title}](sql/q${String(q.number).padStart(3, "0")}-${safe(q.title)}.sql) · ${q.topic}, ${q.difficulty}`)),
    list("Python", sel.python.map((p) => `- [${p.code} ${p.title}](python/${p.slug.replace(/-/g, "_")}.py) · ${p.category}, ${p.difficulty}`)),
    list("Projects: completed", completed.map(projectLine)),
    list("Projects: in progress", open.map(projectLine)),
    sel.projects.length ? "A project is \"verified by checks\" when every automated check passed; \"self-checked\" when its manual steps were ticked by the learner and not verified; \"in progress\" lists only the steps that passed." : "",
  ].filter((b) => b.trim() !== "").join("\n\n") + "\n";
  return files;
}

export async function zipFiles(files: Record<string, string>, root: string): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const data: Record<string, Uint8Array> = {};
  for (const [p, c] of Object.entries(files)) data[`${root}/${p}`] = strToU8(c);
  return new Blob([zipSync(data, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}

/**
 * Create a repository (private unless asked otherwise) and add all files in one commit, using the
 * learner's GitHub token from their own session. Never called without an explicit confirmation.
 */
export async function pushToGitHub(token: string, opts: { repo: string; private: boolean; description: string; files: Record<string, string>; message: string }, api = "https://api.github.com"): Promise<{ url: string }> {
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(`${api}${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`GitHub ${method} ${path}: ${r.status} ${(j as { message?: string }).message ?? ""}`.trim());
    return j as Record<string, unknown>;
  };
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(opts.repo)) throw new Error("Repository names may use letters, digits, '.', '-' and '_'.");
  const repo = await call("POST", "/user/repos", { name: opts.repo, private: opts.private, description: opts.description, auto_init: true });
  const full = String(repo.full_name);
  const branch = String(repo.default_branch ?? "main");
  const ref = await call("GET", `/repos/${full}/git/ref/heads/${branch}`);
  const parent = String((ref.object as { sha: string }).sha);
  const tree = await call("POST", `/repos/${full}/git/trees`, { base_tree: parent, tree: Object.entries(opts.files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) });
  const commit = await call("POST", `/repos/${full}/git/commits`, { message: opts.message, tree: tree.sha, parents: [parent] });
  await call("PATCH", `/repos/${full}/git/refs/heads/${branch}`, { sha: commit.sha });
  return { url: String(repo.html_url) };
}

/**
 * The smallest GitHub OAuth scope that can do the job. A public repository needs only `public_repo`
 * (access to public repositories). Creating a private one needs `repo`, which also covers all of the
 * user's other private repositories, so it is only requested when the learner chooses a private repo.
 */
export type GithubAccess = "public" | "private";
export const githubScope = (access: GithubAccess): "public_repo" | "repo" => (access === "private" ? "repo" : "public_repo");
export const GITHUB_ACCESS_TEXT: Record<GithubAccess, { title: string; detail: string }> = {
  public: { title: "Public repositories only", detail: "DataForge asks GitHub for the public_repo permission: it can create and write public repositories, and cannot see your private ones." },
  private: { title: "Private repository too", detail: "A private repository needs GitHub's wider repo permission. It includes access to all your private repositories. DataForge only uses it when you press Create and does not save it itself; it stays in this browser's sign-in session until you sign out." },
};
/** Whether a token obtained with `granted` can create a repository with the chosen visibility. */
export const scopeAllows = (granted: GithubAccess | null, wantPrivate: boolean) => granted === "private" || (granted === "public" && !wantPrivate);
