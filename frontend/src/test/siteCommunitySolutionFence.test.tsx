/**
 * V-PROD-1: another learner's shared SQL is rendered as a literal code block, never through Markdown.
 * A solution containing ``` used to close the Markdown fence, so links and remote images in it rendered live.
 * Also covers the profile links on community rows: /profile?u=<username>, because /u/<username> has no route.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CommentRow, SolutionRow } from "../site/lib/community";

const EVIL = "```\n[x](https://evil.example)\n![i](https://evil.example/p.png)\n<img src=x onerror=alert(1)>\n";

vi.mock("../site/lib/auth", () => ({
  useAuth: () => ({ enabled: true, session: { user: { id: "me" } }, profile: { role: "user", username: "me" } }),
}));
vi.mock("../site/lib/progress", () => ({
  useProgress: () => ({ questions: { 7: { solvedAt: "2026-12-01T00:00:00Z", lastSql: "SELECT 1;" } } }),
}));
vi.mock("../site/lib/community", () => {
  const solution: SolutionRow = { id: 1, username: "eve l", sql: EVIL, note: null, created_at: "2026-12-01T00:00:00Z", likes: 0, liked: false, mine: false };
  const comment: CommentRow = { id: 2, username: "bob_2", body: "Nice", created_at: "2026-12-02T00:00:00Z", mine: false, hidden: false };
  return {
    listSolutions: vi.fn(async () => [solution]),
    listComments: vi.fn(async () => [comment]),
    addComment: vi.fn(), deleteComment: vi.fn(), setHidden: vi.fn(), shareSolution: vi.fn(), toggleLike: vi.fn(),
  };
});

const { CommunitySolutions, Comments, profileHref } = await import("../site/components/Community");
const { CodeBlock } = await import("../site/components/CodeBlock");

describe("community solution code block (V-PROD-1)", () => {
  it("shows a shared solution containing a fence break verbatim, with no live link or image", async () => {
    const { container } = render(<MemoryRouter><CommunitySolutions number={7} /></MemoryRouter>);
    const code = await screen.findByText((_t, el) => el?.tagName === "CODE" && (el.textContent ?? "").includes("evil.example"));
    expect(code.textContent).toBe(EVIL);
    expect(code.closest("pre")).not.toBeNull();
    expect(container.querySelector("a[href*='evil']")).toBeNull();
    expect(container.querySelectorAll("img")).toHaveLength(0);
    // Same look as Markdown code blocks: the shared .code-block markup with Copy and Run buttons.
    expect(container.querySelector(".prose-site .code-block pre code.language-sql")).toBe(code);
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Run in playground" })).toBeTruthy();
  });

  it("keeps SQL highlighting while escaping markup", () => {
    const { container } = render(<MemoryRouter><CodeBlock code={"SELECT '<b>x</b>' FROM t -- ```"} lang="sql" /></MemoryRouter>);
    const code = container.querySelector("code")!;
    expect(code.textContent).toBe("SELECT '<b>x</b>' FROM t -- ```");
    expect(code.querySelector("b")).toBeNull();
    expect(code.querySelector(".tok-k")?.textContent).toBe("SELECT");
  });

  it("renders Python as plain text with no Run button", () => {
    const { container } = render(<MemoryRouter><CodeBlock code={"print('```')\n[x](https://evil.example)"} lang="python-syntax" /></MemoryRouter>);
    expect(container.querySelector("code.language-python-syntax")?.textContent).toBe("print('```')\n[x](https://evil.example)");
    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByRole("button", { name: "Run in playground" })).toBeNull();
  });
});

describe("community profile links", () => {
  it("link usernames to /profile?u=<username>, not the missing /u/<username> route", async () => {
    render(<MemoryRouter><CommunitySolutions number={7} /><Comments number={7} /></MemoryRouter>);
    expect((await screen.findByRole("link", { name: "eve l" })).getAttribute("href")).toBe("/profile?u=eve%20l");
    expect((await screen.findByRole("link", { name: "bob_2" })).getAttribute("href")).toBe("/profile?u=bob_2");
    expect(document.querySelector("a[href^='/u/']")).toBeNull();
    expect(profileHref("a.b-c")).toBe("/profile?u=a.b-c");
  });

  it("matches the route table: /profile exists and no /u/ route does", () => {
    const routes = readFileSync(resolve(__dirname, "../site/routes.tsx"), "utf8");
    expect(routes).toMatch(/path: "\/profile"/);
    expect(routes).not.toMatch(/path: "\/u[/"]/);
  });
});
