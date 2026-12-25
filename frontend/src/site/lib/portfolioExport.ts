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

/** What went wrong talking to GitHub, in words a learner can act on. The token is never part of a message. */
export type GithubErrorKind = "auth" | "scope" | "exists" | "rate" | "network" | "visibility" | "invalid" | "other";
export interface CreatedRepo { fullName: string; name: string; url: string; branch: string; private: boolean }
export class GithubError extends Error {
  constructor(public kind: GithubErrorKind, message: string, public status = 0, public repo?: CreatedRepo) {
    super(message);
    this.name = "GithubError";
  }
}
/** GitHub token shapes (gho_, ghp_, ghu_, ghs_, ghr_, github_pat_): removed from any text shown or recorded. */
export const redactGithubToken = (text: string, token?: string) => {
  let t = text.replace(/\b(?:gh[opusr]_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})\b/g, "[redacted]");
  if (token && token.length >= 8) t = t.split(token).join("[redacted]");
  return t;
};

/**
 * Create a repository (private unless asked otherwise) and add all files in one commit, using the
 * learner's GitHub token from their own session. Never called without an explicit confirmation.
 * - The create call sends `private: true` unless public was chosen, and when a private repository was asked for but
 *   GitHub reports it as public, nothing is pushed into it.
 * - `existing` resumes into a repository this export created earlier whose push failed, so a retry never creates a
 *   second repository (and never pushes into a repository whose visibility differs from the choice).
 * - Errors are GithubError: 401 expired/revoked, 403/404 missing permission, 403 rate limit, 422 name taken.
 *   An error after the repository was created carries it in `repo`.
 */
export async function pushToGitHub(token: string, opts: { repo: string; private: boolean; description: string; files: Record<string, string>; message: string; existing?: CreatedRepo }, api = "https://api.github.com"): Promise<{ url: string; repo: CreatedRepo }> {
  let created: CreatedRepo | undefined;
  const call = async (method: string, path: string, body?: unknown) => {
    let r: Response;
    try {
      r = await fetch(`${api}${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "X-GitHub-Api-Version": "2022-11-28" }, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new GithubError("network", "Could not reach GitHub. Check your connection and try again.", 0, created);
    }
    const j = (r.status === 204 ? {} : await r.json().catch(() => ({}))) as { message?: string; errors?: { message?: string; code?: string }[] };
    if (r.ok) return j as Record<string, unknown>;
    const said = redactGithubToken(`${j.message ?? ""}${j.errors?.length ? ` (${j.errors.map((e) => e.message ?? e.code ?? "").join("; ")})` : ""}`, token).trim();
    const where = `GitHub ${method} ${path.replace(/\?.*$/, "")}: ${r.status}${said ? ` ${said}` : ""}`;
    const header = (h: string) => { try { return r.headers?.get(h) ?? null; } catch { return null; } };
    if (r.status === 401) throw new GithubError("auth", `GitHub access has expired or was revoked. Connect GitHub again. (${where})`, 401, created);
    if (r.status === 403 && (header("x-ratelimit-remaining") === "0" || /rate limit/i.test(said))) throw new GithubError("rate", `GitHub's rate limit was reached. Wait a few minutes and try again. (${where})`, 403, created);
    if (r.status === 403 || (r.status === 404 && !created && method === "POST")) {
      const accepted = header("x-accepted-oauth-scopes");
      throw new GithubError("scope", `GitHub refused: this connection does not have the permission needed${accepted ? ` (needs: ${accepted})` : ""}. Disconnect GitHub, then connect again with the access this repository needs. (${where})`, r.status, created);
    }
    if (r.status === 422 && path === "/user/repos") throw new GithubError("exists", `A repository named "${opts.repo}" already exists on your GitHub account, or GitHub does not allow that name. Choose another name. Nothing was created. (${where})`, 422, created);
    throw new GithubError("other", where, r.status, created);
  };
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(opts.repo)) throw new GithubError("invalid", "Repository names may use letters, digits, '.', '-' and '_'.");
  // Resume: the repository must still be there (a deleted one is created again) and must have the chosen visibility.
  const prior = opts.existing && opts.existing.name === opts.repo
    ? await call("GET", `/repos/${opts.existing.fullName}`).catch((e: unknown) => { if (e instanceof GithubError && e.status === 404) return null; throw e; })
    : null;
  if (opts.existing && prior) {
    created = { ...opts.existing, private: prior.private === true };
    if (created.private !== opts.private) throw new GithubError("visibility", `The repository ${created.fullName} is ${created.private ? "private" : "public"}, but you chose ${opts.private ? "private" : "public"}. Nothing was pushed. Change the choice or the name.`, 0, created);
  } else {
    const repo = await call("POST", "/user/repos", { name: opts.repo, private: opts.private, description: opts.description, auto_init: true });
    created = { fullName: String(repo.full_name), name: opts.repo, url: String(repo.html_url), branch: String(repo.default_branch ?? "main"), private: repo.private === true };
    // Never push the learner's work into a repository that came out public when private was chosen.
    if (opts.private && !created.private) throw new GithubError("visibility", `GitHub created ${created.fullName} as a public repository although private was chosen, so nothing was pushed into it. Check it on GitHub and make it private or delete it.`, 0, created);
  }
  const { fullName: full, branch } = created;
  const ref = await call("GET", `/repos/${full}/git/ref/heads/${branch}`);
  const parent = String((ref.object as { sha: string }).sha);
  const tree = await call("POST", `/repos/${full}/git/trees`, { base_tree: parent, tree: Object.entries(opts.files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) });
  const commit = await call("POST", `/repos/${full}/git/commits`, { message: opts.message, tree: tree.sha, parents: [parent] });
  await call("PATCH", `/repos/${full}/git/refs/heads/${branch}`, { sha: commit.sha });
  return { url: created.url, repo: created };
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
  private: { title: "Private repository too", detail: "GitHub has no narrower permission for creating one private repository: the only one that can is repo, and it includes access to all your private repositories (their code, settings and collaborators). DataForge only uses it when you press Create and does not save it itself; it stays in this browser's sign-in session until you sign out, or until DataForge removes it after the export." },
};
/** Whether a token obtained with `granted` can create a repository with the chosen visibility. */
export const scopeAllows = (granted: GithubAccess | null, wantPrivate: boolean) => granted === "private" || (granted === "public" && !wantPrivate);
