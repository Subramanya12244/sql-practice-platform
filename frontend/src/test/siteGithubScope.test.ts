import { describe, expect, it } from "vitest";
import { GITHUB_ACCESS_TEXT, githubScope, scopeAllows } from "../site/lib/portfolioExport";

describe("GitHub permission: ask for the least that works", () => {
  it("public repositories only need public_repo; only a private repository asks for repo", () => {
    expect(githubScope("public")).toBe("public_repo");
    expect(githubScope("private")).toBe("repo");
  });
  it("the wider permission is described honestly, including that it covers other private repositories", () => {
    expect(GITHUB_ACCESS_TEXT.private.detail).toMatch(/all your private repositories/);
    expect(GITHUB_ACCESS_TEXT.public.detail).toMatch(/cannot see your private ones/);
    // Audit F-14: the token is not saved by DataForge, but supabase-js keeps it in the browser session until sign-out; say so.
    expect(GITHUB_ACCESS_TEXT.private.detail).toMatch(/does not save it itself; it stays in this browser's sign-in session until you sign out/);
  });
  it("a public-only token cannot create a private repository; a wider token can create either", () => {
    expect(scopeAllows("public", false)).toBe(true);
    expect(scopeAllows("public", true)).toBe(false);
    expect(scopeAllows("private", true)).toBe(true);
    expect(scopeAllows("private", false)).toBe(true);
    expect(scopeAllows(null, false)).toBe(false); // unknown: do not assume
  });
});
