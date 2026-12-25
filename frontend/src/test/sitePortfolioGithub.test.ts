/**
 * F1-F4 (production closure): the whole GitHub export path, from the confirmation to the token cleanup.
 * Uses the real supabase-js client over jsdom storage (only its network faked) and a faked GitHub REST API.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PENDING_KEY, RELINK_FLAG, connectGithub, describeExportFailure, dropForeignPending, oauthErrorFromUrl, readPendingRepo, runGithubExport, scrubSavedGithubToken } from "../site/lib/githubToken";
import { GITHUB_ACCESS_TEXT, githubScope, pushToGitHub, redactGithubToken } from "../site/lib/portfolioExport";

const KEY = "sb-abcdefgh-auth-token";
const SECRET = "gho_portfolioSecret123456";
const GH = "https://api.github.com";
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (exp: number) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp, aud: "authenticated", role: "authenticated" })}.sig`;
const user = { id: "u1", aud: "authenticated", role: "authenticated", email: "a@users.sqlpractice.local", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" };
const FILES = { "README.md": "# Portfolio\n", "sql/q001.sql": "SELECT 1;\n" };
const OPTS = { repo: "dataforge-portfolio", private: true, description: "Portfolio", files: FILES, message: "Add DataForge portfolio" };

type Reply = { status?: number; body?: object; headers?: Record<string, string> } | "network";
type Route = (method: string, path: string, body: unknown) => Reply | undefined;

let sb: SupabaseClient;
let authFetch: ReturnType<typeof vi.fn>;
let gh: { method: string; path: string; body: unknown; auth: string | null }[];
const logs: unknown[][] = [];

/** A GitHub API that succeeds unless `route` answers first. */
function github(route: Route = () => undefined, created = { private: true }) {
  gh = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const path = url.replace(GH, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    gh.push({ method, path, body, auth: new Headers(init.headers).get("Authorization") });
    const r = route(method, path, body) ?? (
      path === "/user/repos" ? { body: { full_name: "ana/dataforge-portfolio", default_branch: "main", html_url: "https://github.com/ana/dataforge-portfolio", private: (body as { private: boolean }).private && created.private } }
        : path.includes("/git/ref/") ? { body: { object: { sha: "base" } } }
          : path.endsWith("/git/trees") ? { body: { sha: "tree1" } }
            : path.endsWith("/git/commits") ? { body: { sha: "c1" } }
              : { body: {} });
    if (r === "network") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { "Content-Type": "application/json", ...r.headers } });
  }));
}
const calls = () => gh.map((c) => `${c.method} ${c.path}`);
const tokenInStorage = () => JSON.stringify({ ...localStorage }).includes(SECRET) || JSON.stringify({ ...sessionStorage }).includes(SECRET);
const signedIn = async () => (await sb.auth.getSession()).data.session?.user.id === "u1";
const savedToken = async () => (await sb.auth.getSession()).data.session?.provider_token ?? null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  logs.length = 0;
  for (const m of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logs.push(a); });
  const exp = Math.floor(Date.now() / 1000) + 3600;
  localStorage.setItem(KEY, JSON.stringify({ access_token: jwt(exp), refresh_token: "refresh-1", token_type: "bearer", expires_in: 3600, expires_at: exp, user, provider_token: SECRET, provider_refresh_token: null }));
  localStorage.setItem("sqlp.progress", JSON.stringify({ solved: [1] }));
  authFetch = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).includes("grant_type=refresh_token")) {
      const e2 = Math.floor(Date.now() / 1000) + 3600;
      return new Response(JSON.stringify({ access_token: jwt(e2), refresh_token: "refresh-2", token_type: "bearer", expires_in: 3600, expires_at: e2, user }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } });
  });
  sb = createClient("https://abcdefgh.supabase.co", "anon-key", { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, flowType: "pkce" }, global: { fetch: authFetch as unknown as typeof fetch } });
});
afterEach(() => {
  // No token in any console output, in any test.
  expect(JSON.stringify(logs)).not.toContain(SECRET);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const run = (o: Partial<typeof OPTS> = {}, confirm = vi.fn((_m: string) => true)) => runGithubExport(sb, SECRET, { ...OPTS, ...o, confirm });

describe("GitHub export: visibility", () => {
  it("private export: sends private:true, pushes one commit, drops the token, keeps the learner signed in", async () => {
    github();
    const confirm = vi.fn((_m: string) => true);
    const r = await run({}, confirm);
    expect(r).toEqual({ status: "created", url: "https://github.com/ana/dataforge-portfolio", private: true, forgotten: true });
    expect(confirm.mock.calls[0][0]).toMatch(/Create the PRIVATE repository "dataforge-portfolio"/);
    expect(gh[0]).toMatchObject({ method: "POST", path: "/user/repos", body: { name: "dataforge-portfolio", private: true, auto_init: true } });
    expect(calls()).toEqual(["POST /user/repos", "GET /repos/ana/dataforge-portfolio/git/ref/heads/main", "POST /repos/ana/dataforge-portfolio/git/trees", "POST /repos/ana/dataforge-portfolio/git/commits", "PATCH /repos/ana/dataforge-portfolio/git/refs/heads/main"]);
    expect(gh.every((c) => c.auth === `Bearer ${SECRET}`)).toBe(true);
    expect(await savedToken()).toBeNull();
    expect(tokenInStorage()).toBe(false);
    expect(await signedIn()).toBe(true);
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("public export: only when public is chosen, sends private:false, and asks GitHub only for public_repo", async () => {
    github();
    const confirm = vi.fn((_m: string) => true);
    const r = await run({ private: false }, confirm);
    expect(r).toMatchObject({ status: "created", private: false });
    expect(confirm.mock.calls[0][0]).toMatch(/Create the PUBLIC repository/);
    expect((gh[0].body as { private: boolean }).private).toBe(false);
    expect(githubScope("public")).toBe("public_repo");
    expect(githubScope("private")).toBe("repo");
    expect(GITHUB_ACCESS_TEXT.private.detail).toMatch(/no narrower permission for creating one private repository: the only one that can is repo/);
  });

  it("no accidental public repository: private is the page default, and a repo GitHub reports as public gets nothing pushed", async () => {
    const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
    expect(page).toContain("useState(() => readPendingRepo()?.private ?? true)");
    expect(page).toContain('useState<GithubAccess>("private")');
    github(undefined, { private: false });
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "visibility", tokenKept: false });
    expect(calls()).toEqual(["POST /user/repos"]);
    expect((gh[0].body as { private: boolean }).private).toBe(true);
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });
});

describe("GitHub export: failures", () => {
  it("token expired (401 on create): says so, creates nothing, drops the token, keeps the session", async () => {
    github((_m, p) => (p === "/user/repos" ? { status: 401, body: { message: "Bad credentials" } } : undefined));
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "auth", tokenKept: false });
    expect(r.status === "failed" && r.message).toMatch(/expired or was revoked\. Connect GitHub again/);
    expect(calls()).toEqual(["POST /user/repos"]);
    expect(await savedToken()).toBeNull();
    expect(await signedIn()).toBe(true);
  });

  it("token revoked mid-export (401 after create): remembers the repository so a retry does not create a second one", async () => {
    github((_m, p) => (p.endsWith("/git/trees") ? { status: 401, body: { message: "Bad credentials" } } : undefined));
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "auth", tokenKept: false, repoUrl: "https://github.com/ana/dataforge-portfolio" });
    expect(readPendingRepo()).toEqual({ fullName: "ana/dataforge-portfolio", name: "dataforge-portfolio", url: "https://github.com/ana/dataforge-portfolio", branch: "main", private: true });
    expect(await signedIn()).toBe(true);
  });

  it("insufficient permission (403, or 404 on create): explains the missing permission and drops the token", async () => {
    github((_m, p) => (p === "/user/repos" ? { status: 403, body: { message: "Resource not accessible by integration" }, headers: { "x-accepted-oauth-scopes": "repo" } } : undefined));
    const a = await run();
    expect(a).toMatchObject({ status: "failed", kind: "scope", tokenKept: false });
    expect(a.status === "failed" && a.message).toMatch(/does not have the permission needed \(needs: repo\)/);
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
    github((_m, p) => (p === "/user/repos" ? { status: 404, body: { message: "Not Found" } } : undefined));
    expect(await run()).toMatchObject({ status: "failed", kind: "scope" });
  });

  it("rate limit (403 with no requests left) is not reported as a permission problem", async () => {
    github((_m, p) => (p === "/user/repos" ? { status: 403, body: { message: "API rate limit exceeded" }, headers: { "x-ratelimit-remaining": "0" } } : undefined));
    expect(await run()).toMatchObject({ status: "failed", kind: "rate" });
  });

  it("duplicate name (422): nothing is created, no further calls, and the token stays so the learner can rename", async () => {
    github((_m, p) => (p === "/user/repos" ? { status: 422, body: { message: "Repository creation failed.", errors: [{ message: "name already exists on this account" }] } } : undefined));
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "exists", tokenKept: true });
    expect(r.status === "failed" && r.message).toMatch(/already exists on your GitHub account.*Nothing was created/);
    expect(calls()).toEqual(["POST /user/repos"]);
    expect(authFetch).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("push failure: keeps the learner's files, progress and session, drops the token, and the retry finishes the same repository", async () => {
    const before = JSON.stringify(FILES);
    github((_m, p) => (p.endsWith("/git/commits") ? { status: 500, body: { message: "Server Error" } } : undefined));
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "other", tokenKept: false, repoUrl: "https://github.com/ana/dataforge-portfolio" });
    expect(JSON.stringify(FILES)).toBe(before);
    expect(localStorage.getItem("sqlp.progress")).toBe(JSON.stringify({ solved: [1] }));
    expect(await signedIn()).toBe(true);
    expect(await savedToken()).toBeNull();
    // Connected again (new token in the session), same name: resumes, never POSTs /user/repos again.
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
    github((m, p) => (m === "GET" && p === "/repos/ana/dataforge-portfolio" ? { body: { private: true } } : undefined));
    const confirm = vi.fn((_m: string) => true);
    const again = await run({}, confirm);
    expect(confirm.mock.calls[0][0]).toMatch(/Finish the export into your PRIVATE repository/);
    expect(again).toMatchObject({ status: "created", url: "https://github.com/ana/dataforge-portfolio" });
    expect(calls()).not.toContain("POST /user/repos");
    expect(calls()[0]).toBe("GET /repos/ana/dataforge-portfolio");
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("existing repository: resumes only with matching visibility, and creates again if the old one was deleted", async () => {
    const pending = { fullName: "ana/dataforge-portfolio", name: "dataforge-portfolio", url: "https://github.com/ana/dataforge-portfolio", branch: "main", private: true, owner: "u1" };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    github((m, p) => (m === "GET" && p === "/repos/ana/dataforge-portfolio" ? { body: { private: false } } : undefined));
    expect(await run()).toMatchObject({ status: "failed", kind: "visibility" });
    expect(calls()).toEqual(["GET /repos/ana/dataforge-portfolio"]);
    // Deleted on GitHub meanwhile: created again (once), not an error.
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
    github((m, p) => (m === "GET" && p === "/repos/ana/dataforge-portfolio" ? { status: 404, body: { message: "Not Found" } } : undefined));
    expect(await run()).toMatchObject({ status: "created" });
    expect(calls().filter((c) => c === "POST /user/repos")).toHaveLength(1);
    // Finished: nothing is remembered any more.
    expect(readPendingRepo()).toBeNull();
  });

  it("another account's unfinished repository is never resumed, and sign-out or a switch removes it", async () => {
    const theirs = { fullName: "bob/dataforge-portfolio", name: "dataforge-portfolio", url: "https://github.com/bob/dataforge-portfolio", branch: "main", private: true, owner: "someone-else" };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(theirs));
    expect(readPendingRepo("u1")).toBeNull();
    github();
    const confirm = vi.fn((_m: string) => true);
    expect(await run({}, confirm)).toMatchObject({ status: "created" });
    expect(confirm.mock.calls[0][0]).toMatch(/^Create the PRIVATE repository/);
    expect(calls()[0]).toBe("POST /user/repos");
    expect(calls().some((c) => c.includes("bob/"))).toBe(false);
    // The page's cleanup once the session is known.
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(theirs));
    sessionStorage.setItem("sqlp.gh.pick", JSON.stringify(["sql:1"]));
    dropForeignPending("u1");
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
    expect(sessionStorage.getItem("sqlp.gh.pick")).not.toBeNull();
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...theirs, owner: "u1" }));
    dropForeignPending("u1");
    expect(readPendingRepo("u1")).toMatchObject({ fullName: "bob/dataforge-portfolio" });
    dropForeignPending(null); // signed out
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
    expect(sessionStorage.getItem("sqlp.gh.pick")).toBeNull();
    const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
    expect(page).toMatch(/if \(ready\) \{[\s\S]*dropForeignPending\(session\?\.user\.id \?\? null\)/);
  });

  it("concurrent retries: a second run while one is in flight neither asks nor calls GitHub", async () => {
    github();
    const confirm = vi.fn((_m: string) => true);
    const [a, b] = await Promise.all([run({}, confirm), run({}, confirm)]);
    expect([a.status, b.status].sort()).toEqual(["cancelled", "created"]);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(calls().filter((c) => c === "POST /user/repos")).toHaveLength(1);
    expect(calls().filter((c) => c.startsWith("PATCH "))).toHaveLength(1);
    // The lock is released afterwards, also after a failure.
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
    github((_m, p) => (p === "/user/repos" ? { status: 500 } : undefined));
    expect(await run()).toMatchObject({ status: "failed" });
    localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
    github();
    expect(await run()).toMatchObject({ status: "created" });
  });

  it("an empty public repository created against a private choice gets a clear warning and is never offered for a retry", async () => {
    github(undefined, { private: false });
    const r = await run();
    expect(r.status).toBe("failed");
    if (r.status !== "failed") return;
    const text = describeExportFailure(r);
    expect(text).toMatch(/WARNING: this repository is PUBLIC\. It holds only GitHub's starter README and none of your work/);
    expect(text).toMatch(/make it private or delete it/);
    expect(text).not.toMatch(/same name to finish/);
    expect(r.repoUrl).toBe("https://github.com/ana/dataforge-portfolio");
    expect(calls()).toEqual(["POST /user/repos"]);
    // A push failure, by contrast, offers the retry.
    expect(describeExportFailure({ status: "failed", kind: "other", message: "x", tokenKept: false, repoUrl: "u" })).toMatch(/same name to finish it\. GitHub access was removed/);
  });

  it("no token survives a reload or leaving the page: the saved session is scrubbed synchronously and stays signed in", async () => {
    localStorage.setItem("sb-other-auth-token", "not json");
    expect(scrubSavedGithubToken()).toBe(1);
    expect(tokenInStorage()).toBe(false);
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.refresh_token).toBe("refresh-1");
    expect(saved.user.id).toBe("u1");
    expect("provider_token" in saved).toBe(false);
    expect(scrubSavedGithubToken()).toBe(0);
    // A fresh client (what a reload creates) is signed in without a GitHub token.
    const fresh = createClient("https://abcdefgh.supabase.co", "anon-key", { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: authFetch as unknown as typeof fetch } });
    const { data } = await fresh.auth.getSession();
    expect(data.session?.user.id).toBe("u1");
    expect(data.session?.provider_token ?? null).toBeNull();
    const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
    expect(page).toContain('window.addEventListener("pagehide", onHide)');
    expect(page).toMatch(/if \(mountedPages > 0\) return;[\s\S]*forgetGithubToken\(sb\)[\s\S]*scrubSavedGithubToken\(\)/);
  });

  it("network failure: plain message, no token", async () => {
    github(() => "network");
    const r = await run();
    expect(r).toMatchObject({ status: "failed", kind: "network" });
    expect(r.status === "failed" && r.message).toMatch(/Could not reach GitHub/);
  });
});

describe("GitHub export: consent, cleanup, secrecy", () => {
  it("cancellation at the confirmation: no GitHub call, nothing dropped", async () => {
    github();
    expect(await run({}, vi.fn(() => false))).toEqual({ status: "cancelled" });
    expect(gh).toHaveLength(0);
    expect(await savedToken()).toBe(SECRET);
  });

  it("auth denied on GitHub: the address error becomes a plain message (query or hash), and nothing else does", () => {
    expect(oauthErrorFromUrl("?error=access_denied&error_code=provider_denied&error_description=The+user+has+denied+your+application+access.")).toMatch(/GitHub access was not granted, so nothing was exported/);
    expect(oauthErrorFromUrl("", "#error=server_error&error_description=Unable+to+exchange+external+code")).toBe("Connecting GitHub did not finish: Unable to exchange external code");
    expect(oauthErrorFromUrl("?project=abc", "")).toBeNull();
    const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
    expect(page).toContain("oauthErrorFromUrl(location.search, location.hash)");
  });

  it("reconnect confirmation: an old link is removed only after the learner confirms", async () => {
    const unlinkIdentity = vi.fn(async () => ({ data: {}, error: null }));
    const linkIdentity = vi.fn(async () => ({ data: {}, error: null }));
    const fake = { auth: { getSession: async () => ({ data: { session: { provider_token: null } } }), getUserIdentities: async () => ({ data: { identities: [{ provider: "email" }, { provider: "github" }] }, error: null }), unlinkIdentity, linkIdentity } } as unknown as SupabaseClient;
    const confirm = vi.fn(() => false);
    expect(await connectGithub(fake, { scopes: githubScope("private"), redirectTo: "https://x/portfolio/export", confirm })).toEqual({ status: "cancelled" });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(unlinkIdentity).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    expect(await connectGithub(fake, { scopes: githubScope("public"), redirectTo: "https://x/portfolio/export", confirm })).toEqual({ status: "redirecting", unlinked: true });
    expect(linkIdentity).toHaveBeenCalledWith({ provider: "github", options: { scopes: "public_repo", redirectTo: "https://x/portfolio/export" } });
    expect(sessionStorage.getItem(RELINK_FLAG)).toBe("1");
  });

  it("no token in errors: GitHub text that echoes a token is redacted, and the pending record holds none", async () => {
    github((_m, p) => (p.endsWith("/git/trees") ? { status: 400, body: { message: `bad header Bearer ${SECRET} and ghp_abcdefghijkl0123` } } : undefined));
    const r = await run();
    expect(r.status === "failed" && r.message).toContain("[redacted]");
    expect(JSON.stringify(r)).not.toContain(SECRET);
    expect(JSON.stringify(r)).not.toContain("ghp_abcdefghijkl0123");
    expect(sessionStorage.getItem(PENDING_KEY)).not.toContain("gh");
    expect(redactGithubToken("github_pat_11ABCDEFG0123456789_xyz")).toBe("[redacted]");
    await expect(pushToGitHub(SECRET, { ...OPTS, repo: "bad name!" })).rejects.toMatchObject({ kind: "invalid" });
    expect(tokenInStorage()).toBe(false);
  });

  it("token cleanup after every failure kind except a taken name or a bad name", async () => {
    const cases: [Route, boolean][] = [
      [(_m, p) => (p === "/user/repos" ? { status: 401 } : undefined), false],
      [(_m, p) => (p === "/user/repos" ? { status: 403 } : undefined), false],
      [(_m, p) => (p.includes("/git/ref/") ? { status: 502 } : undefined), false],
      [() => "network", false],
      [(_m, p) => (p === "/user/repos" ? { status: 422, body: { message: "Repository creation failed." } } : undefined), true],
    ];
    for (const [route, kept] of cases) {
      sessionStorage.clear();
      localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)!), provider_token: SECRET }));
      github(route);
      const r = await run();
      expect(r).toMatchObject({ status: "failed", tokenKept: kept });
      expect(await savedToken()).toBe(kept ? SECRET : null);
      expect(await signedIn()).toBe(true);
    }
  });
});
