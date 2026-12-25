/**
 * V-PROD-2: after a GitHub push the GitHub OAuth token (session.provider_token) must not stay in the saved
 * Supabase session. Uses the real supabase-js client over jsdom localStorage, with only the network faked.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DISCONNECTED_NOTICE, RELINK_FLAG, RELINK_NOTICE, connectGithub, forgetGithubToken } from "../site/lib/githubToken";

const URL_ = "https://abcdefgh.supabase.co";
const KEY = "sb-abcdefgh-auth-token";
const SECRET = "gho_portfolioSecret123";

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (exp: number) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp, aud: "authenticated", role: "authenticated" })}.sig`;
const user = { id: "u1", aud: "authenticated", role: "authenticated", email: "a@users.sqlpractice.local", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" };

function savedSessionsWithToken(): string[] {
  return Object.keys(localStorage).filter((k) => /^sb-.*-auth-token$/.test(k) && (localStorage.getItem(k) ?? "").includes("provider_token"));
}

let fetchMock: ReturnType<typeof vi.fn>;
let sb: SupabaseClient;

beforeEach(() => {
  localStorage.clear();
  const exp = Math.floor(Date.now() / 1000) + 3600;
  // The session as supabase-js saves it right after the GitHub linkIdentity redirect.
  localStorage.setItem(KEY, JSON.stringify({
    access_token: jwt(exp), refresh_token: "refresh-1", token_type: "bearer", expires_in: 3600, expires_at: exp, user,
    provider_token: SECRET, provider_refresh_token: null,
  }));
  fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/auth/v1/token?grant_type=refresh_token")) {
      // Supabase's refresh-token grant returns a new session without provider tokens.
      const e2 = Math.floor(Date.now() / 1000) + 3600;
      return new Response(JSON.stringify({ access_token: jwt(e2), refresh_token: "refresh-2", token_type: "bearer", expires_in: 3600, expires_at: e2, user }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } });
  });
  sb = createClient(URL_, "anon-key", {
    auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, flowType: "pkce" },
    global: { fetch: fetchMock as unknown as typeof fetch },
  });
});
afterEach(() => localStorage.clear());

describe("GitHub token after a push (V-PROD-2)", () => {
  it("starts with the token in the saved session (the finding)", async () => {
    expect(savedSessionsWithToken()).toEqual([KEY]);
    expect((await sb.auth.getSession()).data.session?.provider_token).toBe(SECRET);
  });

  it("drops provider_token from every saved session after a simulated push, and keeps the learner signed in", async () => {
    // What the page does once pushToGitHub succeeds.
    expect(await forgetGithubToken(sb)).toBe(true);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("grant_type=refresh_token"))).toBe(true);
    expect(savedSessionsWithToken()).toEqual([]);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
    const { data } = await sb.auth.getSession();
    expect(data.session?.user.id).toBe("u1");
    expect(data.session?.provider_token).toBeFalsy();
  });

  it("does nothing (no network) when the session holds no token", async () => {
    await forgetGithubToken(sb);
    fetchMock.mockClear();
    expect(await forgetGithubToken(sb)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("connecting again", () => {
  const OPTS = { scopes: "repo", redirectTo: "https://site.example/portfolio/export" };
  const fake = (identities: { provider: string }[], o: { token?: string; linkError?: string; unlinkError?: string } = {}) => {
    const unlinkIdentity = vi.fn(async () => ({ data: {}, error: o.unlinkError ? { message: o.unlinkError } : null }));
    const linkIdentity = vi.fn(async () => ({ data: {}, error: o.linkError ? { message: o.linkError } : null }));
    const sb = { auth: {
      getSession: async () => ({ data: { session: { provider_token: o.token ?? null } }, error: null }),
      getUserIdentities: async () => ({ data: { identities }, error: null }),
      unlinkIdentity, linkIdentity,
    } } as unknown as SupabaseClient;
    return { sb, unlinkIdentity, linkIdentity };
  };
  beforeEach(() => sessionStorage.clear());

  it("asks first, then unlinks an old GitHub link (no token) so linkIdentity can issue a fresh token", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }]);
    const confirm = vi.fn(() => true);
    expect(await connectGithub(f.sb, { ...OPTS, confirm })).toEqual({ status: "redirecting", unlinked: true });
    expect(confirm).toHaveBeenCalledWith(RELINK_NOTICE);
    expect(f.unlinkIdentity).toHaveBeenCalledWith({ provider: "github" });
    expect(f.linkIdentity).toHaveBeenCalledWith({ provider: "github", options: { scopes: "repo", redirectTo: OPTS.redirectTo } });
    // Remembered across the GitHub redirect, so a cancelled GitHub step can be explained.
    expect(sessionStorage.getItem(RELINK_FLAG)).toBe("1");
  });

  it("changes nothing when the learner declines the notice", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }]);
    expect(await connectGithub(f.sb, { ...OPTS, confirm: () => false })).toEqual({ status: "cancelled" });
    expect(f.unlinkIdentity).not.toHaveBeenCalled();
    expect(f.linkIdentity).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(RELINK_FLAG)).toBeNull();
  });

  it("does not unlink when the session still holds a GitHub token", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }], { token: "gho_x" });
    const confirm = vi.fn(() => true);
    expect(await connectGithub(f.sb, { ...OPTS, confirm })).toEqual({ status: "connected" });
    expect(confirm).not.toHaveBeenCalled();
    expect(f.unlinkIdentity).not.toHaveBeenCalled();
    expect(f.linkIdentity).not.toHaveBeenCalled();
  });

  it("links without asking or unlinking when GitHub is not linked, and never unlinks a GitHub-only account", async () => {
    const confirm = vi.fn(() => true);
    const a = fake([{ provider: "email" }]);
    expect(await connectGithub(a.sb, { ...OPTS, confirm })).toEqual({ status: "redirecting", unlinked: false });
    const b = fake([{ provider: "github" }]);
    await connectGithub(b.sb, { ...OPTS, confirm });
    expect(confirm).not.toHaveBeenCalled();
    expect(a.unlinkIdentity).not.toHaveBeenCalled();
    expect(b.unlinkIdentity).not.toHaveBeenCalled();
  });

  it("reports that GitHub was disconnected when linking fails after the unlink", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }], { linkError: "Manual linking is disabled" });
    expect(await connectGithub(f.sb, { ...OPTS, confirm: () => true })).toEqual({ status: "error", unlinked: true, message: "Manual linking is disabled" });
    expect(DISCONNECTED_NOTICE).toMatch(/GitHub was disconnected .* Press Connect GitHub to try again/);
  });

  it("stops before linking when the unlink fails, and says nothing changed", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }], { unlinkError: "network" });
    const r = await connectGithub(f.sb, { ...OPTS, confirm: () => true });
    expect(r).toMatchObject({ status: "error", unlinked: false });
    expect(r.status === "error" && r.message).toMatch(/nothing changed/);
    expect(f.linkIdentity).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(RELINK_FLAG)).toBeNull();
  });
});

describe("export page wording", () => {
  const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
  it("tells the truth about where the token lives", () => {
    expect(page).not.toMatch(/never stored by DataForge/);
    expect(page).toContain("It stays in this browser's sign-in session until an export finishes or fails");
    expect(page).toContain("you leave or reload this page, you press Disconnect GitHub, or you sign out");
    expect(page).toContain("On a shared computer, sign out");
    expect(page).toMatch(/forgetGithubToken/);
    // After a cancelled or failed GitHub step, the page explains that GitHub was disconnected.
    expect(page).toMatch(/sessionStorage\.getItem\(RELINK_FLAG\)\) setMsg\(\{ ok: false, text: denied \? `\$\{DISCONNECTED_NOTICE\} \(\$\{denied\}\)` : DISCONNECTED_NOTICE \}\)/);
    expect(page).toMatch(/r\.unlinked \? `\$\{DISCONNECTED_NOTICE\}/);
  });
});
