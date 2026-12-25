/**
 * V-PROD-2: after a GitHub push the GitHub OAuth token (session.provider_token) must not stay in the saved
 * Supabase session. Uses the real supabase-js client over jsdom localStorage, with only the network faked.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { forgetGithubToken, unlinkOldGithub } from "../site/lib/githubToken";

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
  const fake = (identities: { provider: string }[]) => {
    const unlinkIdentity = vi.fn(async () => ({ data: {}, error: null }));
    return { unlinkIdentity, sb: { auth: { getUserIdentities: async () => ({ data: { identities }, error: null }), unlinkIdentity } } as unknown as SupabaseClient };
  };
  it("unlinks an old GitHub identity so linkIdentity can issue a fresh token", async () => {
    const f = fake([{ provider: "email" }, { provider: "github" }]);
    await unlinkOldGithub(f.sb);
    expect(f.unlinkIdentity).toHaveBeenCalledWith({ provider: "github" });
  });
  it("leaves accounts alone when GitHub is not linked or is the only identity", async () => {
    const a = fake([{ provider: "email" }]);
    await unlinkOldGithub(a.sb);
    const b = fake([{ provider: "github" }]);
    await unlinkOldGithub(b.sb);
    expect(a.unlinkIdentity).not.toHaveBeenCalled();
    expect(b.unlinkIdentity).not.toHaveBeenCalled();
  });
});

describe("export page wording", () => {
  const page = readFileSync(resolve(__dirname, "../site/pages/PortfolioExportPage.tsx"), "utf8");
  it("tells the truth about where the token lives", () => {
    expect(page).not.toMatch(/never stored by DataForge/);
    expect(page).toContain("It stays in this browser's sign-in session until your repository is created, you press Disconnect GitHub, or you sign out");
    expect(page).toContain("On a shared computer, sign out");
    expect(page).toMatch(/forgetGithubToken/);
  });
});
