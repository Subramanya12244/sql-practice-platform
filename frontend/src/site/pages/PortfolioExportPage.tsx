import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileCode2, FolderGit2, Github, Loader2, Lock, Unlock } from "lucide-react";
import { usePage } from "../SiteApp";
import { Button, Card, Container, EmptyState, PageHeader } from "../components/ui";
import { Seo } from "../lib/seo";
import { useProgress } from "../lib/progress";
import { useAuth } from "../lib/auth";
import { accountsEnabled, getSupabase } from "../lib/supabase";
import { getExecs } from "../lib/vizHistory";
import { minePython } from "../lib/notes/generate";
import { getProjectProgress, isSelfChecked, labDatasetSlug, loadAllProjects, projectStatus, type Project } from "../lib/projects";
import { projectPassAssisted, projectTaskRef } from "../lib/lab/record";
import { portfolioStatus } from "../lib/portfolioExport";
import { PY_CATEGORIES } from "../lib/pyPractice";
import { GITHUB_ACCESS_TEXT, buildExport, githubScope, scopeAllows, zipFiles, type ExportSelection, type GithubAccess } from "../lib/portfolioExport";
import { downloadText } from "../lib/workspace";
import { DISCONNECTED_NOTICE, RELINK_FLAG, connectGithub, forgetGithubToken, oauthErrorFromUrl, describeExportFailure, dropForeignPending, readPendingRepo, runGithubExport, scrubSavedGithubToken, type ExportResult } from "../lib/githubToken";

const INPUT = "max-w-full rounded border border-surface-border bg-surface px-2 py-1.5 text-sm text-ink";
// Shown when the GitHub token could not be dropped (for example offline).
const KEPT = "GitHub access could not be removed just now. It stays in this browser's sign-in session until the session refreshes or you sign out. On a shared computer, sign out now.";
// The selection survives the GitHub redirect (connect, or connect again after a failed push).
const PICK_KEY = "sqlp.gh.pick";
let mountedPages = 0;
const cat = (slug: string) => PY_CATEGORIES.find((c) => c.slug === slug)?.short ?? slug;

/** Export selected solutions and project write-ups as a ZIP or to a GitHub repository (private by default). */
export function PortfolioExportPage() {
  const { data } = usePage();
  const progress = useProgress();
  const { profile, session, ready } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("Data engineering portfolio");
  const [author, setAuthor] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [gh, setGh] = useState<{ token: string | null; checked: boolean }>({ token: null, checked: false });
  // A repository an earlier export created but did not finish filling: retrying with its name finishes it (lib/githubToken.ts).
  const [repo, setRepo] = useState(() => readPendingRepo()?.name ?? "dataforge-portfolio");
  // D8: repositories are private by default (the page copy says so). Private needs GitHub's wider `repo` scope; the learner can
  // choose public-only access instead, which also switches the repository to public.
  const [isPrivate, setIsPrivate] = useState(() => readPendingRepo()?.private ?? true);
  // What the learner agrees to share before connecting; asking for the smallest permission that works for the choice.
  const [access, setAccess] = useState<GithubAccess>("private");
  const [grantedAccess] = useState<GithubAccess | null>(() => { try { return (sessionStorage.getItem("sqlp.gh.access") as GithubAccess | null) ?? null; } catch { return null; } });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; url?: string } | null>(null);

  useEffect(() => {
    setMounted(true);
    void loadAllProjects().then(setProjects);
    // /portfolio/export?project=<slug> (the "Export this project" link on a project page) pre-selects that project.
    const want = new URLSearchParams(location.search).get("project");
    if (want && /^[a-z0-9-]+$/.test(want)) setPick((s) => new Set(s).add(`project:${want}`));
    try {
      const saved = JSON.parse(sessionStorage.getItem(PICK_KEY) ?? "[]") as unknown;
      if (Array.isArray(saved)) setPick((s) => new Set([...s, ...saved.filter((k): k is string => typeof k === "string")]));
    } catch { /* nothing saved */ }
  }, []);
  useEffect(() => {
    // The token never outlives this page: reloading or closing scrubs it from the saved session at once (pagehide), and
    // leaving for another page drops it (deferred a tick, so React StrictMode's dev remount does not count as leaving).
    if (!accountsEnabled) return;
    mountedPages++;
    const onHide = () => { scrubSavedGithubToken(); };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      mountedPages--;
      setTimeout(() => {
        if (mountedPages > 0) return;
        void getSupabase().then(async (sb) => { if (!(await forgetGithubToken(sb))) scrubSavedGithubToken(); }).catch(() => scrubSavedGithubToken());
      }, 0);
    };
  }, []);
  useEffect(() => { if (profile?.username && !author) setAuthor(profile.username); }, [profile?.username]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Export leftovers from another account in this tab (sign-out, switch) are removed, and its repository name is not offered.
    // Only once the session is known: right after the GitHub redirect it is still loading and the record is the learner's own.
    if (ready) {
      const stale = readPendingRepo();
      dropForeignPending(session?.user.id ?? null);
      if (stale && !readPendingRepo()) { setRepo((r) => (r === stale.name ? "dataforge-portfolio" : r)); setIsPrivate(true); }
    }
    if (!accountsEnabled || !session) return setGh({ token: null, checked: true });
    // GitHub's token arrives with the sign-in session right after connecting. supabase-js keeps it in that saved session
    // (browser storage) until a refresh or sign-out; DataForge drops it after a push or on Disconnect (lib/githubToken.ts).
    void getSupabase().then((sb) => sb.auth.getSession()).then(({ data: s }) => {
      const token = s.session?.provider_token ?? null;
      setGh({ token, checked: true });
      // The old GitHub link was removed to connect again: either it worked (clear the note) or the GitHub step was
      // cancelled or failed, and the learner must know GitHub is now disconnected.
      // A GitHub step the learner cancelled or GitHub refused comes back as ?error=access_denied (Supabase).
      const denied = token ? null : oauthErrorFromUrl(location.search, location.hash);
      try {
        if (token) sessionStorage.removeItem(RELINK_FLAG);
        else if (sessionStorage.getItem(RELINK_FLAG)) setMsg({ ok: false, text: denied ? `${DISCONNECTED_NOTICE} (${denied})` : DISCONNECTED_NOTICE });
        else if (denied) setMsg({ ok: false, text: denied });
      } catch { if (denied) setMsg({ ok: false, text: denied }); }
    });
  }, [session, ready]);

  // E-10: only questions solved here (not imported), and only a query that was graded correct: a correct submit in the visualizer
  // history. `lastSql` is the latest submit of any kind, so it is used only when the newest attempt in the event log passed.
  const sqlItems = useMemo(() => (mounted ? data.index.flatMap((q) => {
    const p = progress.questions[q.number];
    if (!p?.solvedAt || !p.practiced || p.imported) return [];
    const attempts = (progress.events ?? []).filter((e) => e.ref === `sql:${q.number}` && e.t === "attempt");
    const newestIsOk = attempts.length > 0 && attempts[attempts.length - 1].ok === true;
    const sql = getExecs(`q${q.number}`).find((e) => e.kind === "submit" && e.correct)?.sql ?? (newestIsOk ? p.lastSql : undefined);
    return sql?.trim() ? [{ number: q.number, slug: q.slug, title: q.title, topic: q.topicLabel, difficulty: q.difficulty, objective: q.problemShort ?? q.takeaway ?? "", sql }] : [];
  }) : []), [mounted, data.index, progress.questions, progress.events]);
  const pyItems = useMemo(() => (mounted ? (data.exercises ?? []).flatMap((e) => {
    if (!progress.lessons?.[`py:${e.slug}`]) return [];
    const source = minePython(e.slug);
    return source ? [{ code: e.code, slug: e.slug, title: e.title, category: cat(e.category), difficulty: e.difficulty, source }] : [];
  }) : []), [mounted, data.exercises, progress.lessons]);
  // E-02, E-08: each project carries the learner's passing code per task, and what backs a Completed status. A project with no
  // passed task has nothing to show, so it is not offered.
  const projItems = useMemo(() => projects.flatMap((p) => {
    const pp = getProjectProgress(p.slug);
    const status = projectStatus(p, pp);
    const tasksPassed = p.tasks.filter((t) => pp.tasks[t.id]?.passed).map((t) => t.id);
    if (status === "Not started" || !tasksPassed.length) return [];
    const capstone = Boolean(labDatasetSlug(p.dataset));
    const passed = Object.fromEntries(tasksPassed.map((id) => [id, { code: pp.tasks[id]?.code, at: pp.tasks[id]!.at, assisted: projectPassAssisted(progress.events, projectTaskRef(p.slug, id, capstone), pp.tasks[id]?.at) }]));
    return [{ project: p, status, tasksPassed, repoUrl: pp.submission?.url, selfChecked: isSelfChecked(p, pp), reviewerApproved: pp.submission?.review?.status === "Completed", passed }];
  }), [projects, progress.events]);

  const toggle = (k: string) => setPick((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const selection: ExportSelection = {
    title, author: author.trim() || "a DataForge learner",
    sql: sqlItems.filter((q) => pick.has(`sql:${q.number}`)),
    python: pyItems.filter((p) => pick.has(`py:${p.slug}`)),
    projects: projItems.filter((e) => pick.has(`project:${e.project.slug}`)),
  };
  const files = buildExport(selection);
  const count = selection.sql.length + selection.python.length + selection.projects.length;

  async function connect() {
    try { sessionStorage.setItem("sqlp.gh.access", access); sessionStorage.setItem(PICK_KEY, JSON.stringify([...pick])); } catch { /* the note below just will not know */ }
    // Unlinks an old GitHub link only when one blocks connecting again, and asks first (lib/githubToken.ts).
    let sb: Awaited<ReturnType<typeof getSupabase>>;
    let r: Awaited<ReturnType<typeof connectGithub>>;
    try {
      sb = await getSupabase();
      r = await connectGithub(sb, { scopes: githubScope(access), redirectTo: `${location.origin}/portfolio/export`, confirm: (m) => confirm(m) });
    } catch {
      return setMsg({ ok: false, text: "Could not start connecting GitHub. Check your connection and try again." });
    }
    if (r.status === "connected") {
      const { data: s } = await sb.auth.getSession();
      setGh({ token: s.session?.provider_token ?? null, checked: true });
    } else if (r.status === "error") {
      const text = /manual linking|provider is not enabled|Unsupported provider/i.test(r.message) ? "GitHub isn't set up on this deployment yet (an admin must enable the GitHub provider and manual identity linking in Supabase)." : r.message;
      setMsg({ ok: false, text: r.unlinked ? `${DISCONNECTED_NOTICE} (${text})` : text });
    }
  }
  async function push() {
    const token = gh.token;
    if (!token || busy) return;
    setMsg(null);
    // Confirms, creates (private unless public was chosen), pushes, then drops the token: after success and after a
    // failure too, and never signs the learner out or clears the selection (lib/githubToken.ts, V-PROD-2).
    const r = await getSupabase()
      .then((sb) => runGithubExport(sb, token, { repo, private: isPrivate, description: title, files, message: "Add DataForge portfolio", confirm: (m) => { const ok = confirm(m); if (ok) setBusy("Creating the repository…"); return ok; } }))
      .catch((): ExportResult => ({ status: "failed", kind: "other", message: "The export to GitHub did not finish.", tokenKept: true }));
    setBusy(null);
    if (r.status === "cancelled") return;
    if (r.status === "created") {
      if (r.forgotten) { setGh({ token: null, checked: true }); try { sessionStorage.removeItem(PICK_KEY); } catch { /* nothing saved */ } }
      const created = `Created ${r.private ? "private" : "public"} repository.`;
      return setMsg({ ok: true, url: r.url, text: r.forgotten ? `${created} GitHub access was removed from this browser; connect again for another export.` : `${created} ${KEPT}` });
    }
    if (!r.tokenKept) setGh({ token: null, checked: true });
    try { sessionStorage.setItem(PICK_KEY, JSON.stringify([...pick])); } catch { /* the selection then resets after connecting again */ }
    const kept = r.tokenKept && r.kind !== "exists" && r.kind !== "invalid" ? ` ${KEPT}` : "";
    setMsg({ ok: false, url: r.repoUrl, text: `${describeExportFailure(r)}${kept}` });
  }
  async function disconnect() {
    const forgotten = await getSupabase().then(forgetGithubToken).catch(() => false);
    if (forgotten) setGh({ token: null, checked: true });
    setMsg(forgotten ? { ok: true, text: "GitHub access was removed from this browser." } : { ok: false, text: KEPT });
  }

  const group = (label: string, items: { key: string; text: string; sub: string }[]) => (
    <Card pad="sm" as="section" aria-label={label} className="min-w-0">
      <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-ink">{label} ({items.length})</h2>
        {items.length > 0 && <button type="button" className="text-xs text-ink underline underline-offset-2" onClick={() => setPick((s) => { const n = new Set(s); const all = items.every((i) => n.has(i.key)); items.forEach((i) => (all ? n.delete(i.key) : n.add(i.key))); return n; })}>Select all</button>}</div>
      {items.length ? (
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-sm">{items.map((i) => <li key={i.key}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={pick.has(i.key)} onChange={() => toggle(i.key)} /><span className="min-w-0"><span className="block truncate text-ink">{i.text}</span><span className="text-xs text-ink-faint">{i.sub}</span></span></label></li>)}</ul>
      ) : <p className="mt-2 text-xs text-ink-muted">Nothing completed yet.</p>}
    </Card>
  );

  return (
    <Container wide className="pt-6">
      <Seo title="Export your portfolio" description="Export your solved SQL, Python solutions and project write-ups as a ZIP or to a private GitHub repository." path="/portfolio/export" noindex />
      <PageHeader eyebrow="Portfolio" title="Export your work" intro="Choose what to include, preview the files, then download a ZIP or create a repository on your GitHub account. Nothing is published unless you do it, and repositories are private by default." />
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mb-4 rounded border px-3 py-2 text-sm ${msg.ok ? "border-success/30 bg-success-dim text-ink" : "border-danger/30 bg-danger-dim text-danger"}`}>{msg.text} {msg.url && <a href={msg.url} target="_blank" rel="noreferrer" className="text-ink underline">{msg.url}</a>}</p>}
      {mounted && !sqlItems.length && !pyItems.length && !projItems.length ? (
        <EmptyState icon={FolderGit2} title="Nothing to export yet">Solve some <Link to="/questions" className="text-ink hover:underline">SQL questions</Link> or <Link to="/practice/python" className="text-ink hover:underline">Python problems</Link>, or start a <Link to="/projects-lab" className="text-ink hover:underline">project</Link>.</EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            {group("SQL solutions", sqlItems.map((q) => ({ key: `sql:${q.number}`, text: `Q${q.number} ${q.title}`, sub: `${q.topic} · ${q.difficulty}` })))}
            {group("Python solutions", pyItems.map((p) => ({ key: `py:${p.slug}`, text: `${p.code} ${p.title}`, sub: `${p.category} · ${p.difficulty} · your last passing code` })))}
            {group("Projects", projItems.map((e) => ({ key: `project:${e.project.slug}`, text: e.project.title, sub: `${portfolioStatus(e)} · README${e.project.tasks.some((t) => t.type === "decision") ? ", design decisions" : ""} and the code of ${e.tasksPassed.filter((id) => e.project.tasks.some((t) => t.id === id && (t.type === "sql" || t.type === "python"))).length} passed step(s)` })))}
          </div>
          <div className="min-w-0 space-y-4">
            <Card pad="md" as="section" aria-label="Export">
              <label className="block text-sm text-ink-muted">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className={`${INPUT} mt-1 w-full`} /></label>
              <label className="mt-2 block text-sm text-ink-muted">Your name in the README<input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={80} className={`${INPUT} mt-1 w-full`} /></label>
              <p className="mt-3 text-xs text-ink-muted">{count} item{count === 1 ? "" : "s"} selected · {Object.keys(files).length} files</p>
              <ul className="mt-1 max-h-40 overflow-y-auto font-mono text-[11px] text-ink-muted">{Object.keys(files).map((f) => <li key={f}><button type="button" className="hover:text-ink" onClick={() => setPreview(f)}><FileCode2 className="mr-1 inline h-3 w-3" aria-hidden />{f}</button></li>)}</ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={!count || !!busy} onClick={async () => {
                  // Audit F-15: a failed chunk load or zip error shows a message instead of an unhandled rejection; busy blocks double clicks.
                  setBusy("Building the ZIP…");
                  try {
                    const blob = await zipFiles(files, repo || "dataforge-portfolio"); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${repo || "dataforge-portfolio"}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                  } catch (e) {
                    setMsg({ ok: false, text: `The ZIP could not be built (${e instanceof Error ? e.message : String(e)}). Reload the page and try again, or download the README only.` });
                  } finally { setBusy(null); }
                }}><Download className="h-4 w-4" aria-hidden /> Download ZIP</Button>
                <Button variant="ghost" disabled={!count} onClick={() => downloadText("README.md", files["README.md"], "text/markdown")}>README only</Button>
              </div>
            </Card>
            <Card pad="md" as="section" aria-label="GitHub">
              <h2 className="text-sm font-semibold text-ink">GitHub</h2>
              {!accountsEnabled || !session ? <p className="mt-1 text-sm text-ink-muted"><Link to="/login?next=/portfolio/export" className="text-ink hover:underline">Sign in</Link> to connect GitHub. The ZIP works without an account.</p>
                : !gh.checked ? <p className="mt-1 text-sm text-ink-muted">Checking…</p>
                  : !gh.token ? (
                    <>
                      <p className="mt-1 text-sm text-ink-muted">Connect your GitHub account to create a repository from this export. DataForge does not save your GitHub token itself. It stays in this browser's sign-in session until an export finishes or fails (a repository name that is already taken keeps it, so you can rename), you leave or reload this page, you press Disconnect GitHub, or you sign out, and is used only when you press Create. On a shared computer, sign out when you are done.</p>
                      <fieldset className="mt-2 space-y-1.5">
                        <legend className="text-sm font-medium text-ink">What should DataForge be allowed to do?</legend>
                        {(["public", "private"] as GithubAccess[]).map((a) => (
                          <label key={a} className="flex items-start gap-2 rounded border border-surface-border p-2 text-sm">
                            <input type="radio" name="gh-access" className="mt-1" checked={access === a} onChange={() => { setAccess(a); setIsPrivate(a === "private"); }} />
                            <span><span className="font-medium text-ink">{GITHUB_ACCESS_TEXT[a].title}</span><span className="block text-xs text-ink-muted">{GITHUB_ACCESS_TEXT[a].detail}</span></span>
                          </label>
                        ))}
                      </fieldset>
                      <Button className="mt-2" variant="secondary" onClick={() => void connect()}><Github className="h-4 w-4" aria-hidden /> Connect GitHub</Button>
                    </>
                  ) : (
                    <>
                      <label className="mt-2 block text-sm text-ink-muted">Repository name<input value={repo} onChange={(e) => setRepo(e.target.value)} maxLength={100} className={`${INPUT} mt-1 w-full font-mono`} /></label>
                      <label className="mt-2 flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />{isPrivate ? <Lock className="h-3.5 w-3.5" aria-hidden /> : <Unlock className="h-3.5 w-3.5 text-warn" aria-hidden />} Private repository</label>
                      {!isPrivate && <p className="text-xs text-warn">A public repository is visible to everyone.</p>}
                      {!scopeAllows(grantedAccess, isPrivate) && grantedAccess !== null && <p role="alert" className="text-xs text-danger">You connected with public-only access, which cannot create a private repository. Press Disconnect GitHub below and connect again with private access, or choose a public repository.</p>}
                      <Button className="mt-3" disabled={!count || !!busy || !scopeAllows(grantedAccess ?? "private", isPrivate)} onClick={() => void push()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FolderGit2 className="h-4 w-4" aria-hidden />} Create repository</Button>
                      {busy && <p className="mt-1 text-xs text-ink-muted">{busy}</p>}
                      <button type="button" className="mt-2 block text-xs text-ink underline underline-offset-2" disabled={!!busy} onClick={() => void disconnect()}>Disconnect GitHub</button>
                    </>
                  )}
            </Card>
            {preview && files[preview] && (
              <Card pad="sm" as="section" aria-label="Preview" className="min-w-0">
                <div className="flex justify-between text-xs"><span className="font-mono text-ink">{preview}</span><button type="button" className="text-ink-muted hover:text-ink" onClick={() => setPreview(null)}>Close</button></div>
                <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded bg-surface-overlay p-2 font-mono text-[11px] text-ink">{files[preview]}</pre>
              </Card>
            )}
          </div>
        </div>
      )}
    </Container>
  );
}
