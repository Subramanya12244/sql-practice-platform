// Share links in the editors: the Share button (clipboard and fallback), and opening a link on the SQL question panel and the
// Python workspace without running anything and without silently replacing the learner's own draft.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ToastProvider } from "../components/Toast";

vi.mock("../components/SqlEditor", () => ({
  SqlEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="SQL editor" value={value} onChange={(e) => onChange(e.target.value)} />,
}));
const db = { getDb: vi.fn(), getSchemas: vi.fn(), runQuery: vi.fn(), submitQuery: vi.fn() };
vi.mock("../site/lib/browserDb", () => ({ getDb: (...a: unknown[]) => db.getDb(...a), getSchemas: (...a: unknown[]) => db.getSchemas(...a), runQuery: (...a: unknown[]) => db.runQuery(...a), submitQuery: (...a: unknown[]) => db.submitQuery(...a) }));
const py = { runPython: vi.fn() };
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => true, stopPython: () => undefined, resetPython: () => undefined,
  runPython: (...a: unknown[]) => py.runPython(...a),
}));
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />,
}));

import PracticePanel from "../site/components/PracticePanel";
import { PythonWorkspace } from "../site/components/PythonWorkspace";
import { ShareButton, SharedCodeBanner } from "../site/components/ShareCode";
import { decodeShare, encodeShare, readShareHash } from "../site/lib/shareLink";
import { getProgress, saveDraft } from "../site/lib/progress";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
Element.prototype.scrollIntoView ??= () => undefined;

// Progress is cached in memory and drafts save on a timer, so each test gets its own question number.
let num = 900;
let Q = {} as never;
const SHARED = "SELECT 'shared' AS who, 'ünï 👋' AS u;";
const setLink = async (p: Parameters<typeof encodeShare>[0]) => {
  const r = await encodeShare(p);
  if (!r.ok) throw new Error(r.error);
  window.history.replaceState(null, "", `/questions/q97-share#${r.value}`);
};
const panel = () => render(<MemoryRouter><ToastProvider><PracticePanel question={Q} shareContext="q:q97-share" /></ToastProvider></MemoryRouter>);
const editor = () => screen.getByLabelText("SQL editor") as HTMLTextAreaElement;

beforeEach(() => {
  num += 1;
  Q = { number: num, slug: "q97-share", title: "Share", topic: "basics", difficulty: "Easy", starter: "SELECT 1;\n", referenceQuery: "SELECT 1", sortRequired: false, tables: [] } as never;
  localStorage.clear();
  window.history.replaceState(null, "", "/questions/q97-share");
  for (const f of Object.values(db)) f.mockReset();
  db.getDb.mockResolvedValue({});
  db.getSchemas.mockResolvedValue([]);
  py.runPython.mockReset();
});
afterEach(() => cleanup());

describe("SharedCodeBanner", () => {
  it("offers both choices, previews the code as text (never HTML), and reports each choice", () => {
    const onOpen = vi.fn();
    const onKeep = vi.fn();
    render(<SharedCodeBanner incoming={{ lang: "sql", code: "SELECT '<img src=x onerror=alert(1)>';" }} onOpen={onOpen} onKeep={onKeep} />);
    expect(screen.getByRole("region", { name: "Shared code" })).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
    expect(onKeep).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Open shared code" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shows a damaged link as an alert with Dismiss", () => {
    const onKeep = vi.fn();
    render(<SharedCodeBanner incoming={null} error="This share link is damaged." onOpen={() => undefined} onKeep={onKeep} />);
    expect(screen.getByRole("alert").textContent).toContain("damaged");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onKeep).toHaveBeenCalled();
  });
});

describe("ShareButton", () => {
  it("copies a link that decodes back to the code, and announces it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareButton build={() => ({ lang: "sql", code: SHARED, ctx: "q:q97-share" })} url={() => "https://example.test/questions/q97-share"} />);
    fireEvent.click(screen.getByRole("button", { name: "Share code as a link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = writeText.mock.calls[0][0] as string;
    expect(url.startsWith("https://example.test/questions/q97-share#share=v1.")).toBe(true);
    expect(await decodeShare(readShareHash(new URL(url).hash)!)).toEqual({ ok: true, value: { lang: "sql", code: SHARED, ctx: "q:q97-share" } });
    expect(await screen.findByText(/Share link copied/)).toBeInTheDocument();
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
  });

  it("falls back to a selected read-only field when the clipboard refuses", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    render(<ShareButton build={() => ({ lang: "sql", code: SHARED })} url={() => "https://example.test/p"} />);
    fireEvent.click(screen.getByRole("button", { name: "Share code as a link" }));
    const field = (await screen.findByLabelText("Share link")) as HTMLInputElement;
    expect(field.readOnly).toBe(true);
    expect(field.value).toMatch(/^https:\/\/example\.test\/p#share=v1\./);
  });

  it("says why when the code is over the cap, and copies nothing", async () => {
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareButton build={() => ({ lang: "sql", code: "x".repeat(8001) })} />);
    fireEvent.click(screen.getByRole("button", { name: "Share code as a link" }));
    expect(await screen.findByText(/8,001 characters long/)).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe("opening a link on the SQL question panel", () => {
  it("with no draft of the learner's own, opens the shared query directly, runs nothing and clears the hash", async () => {
    await setLink({ lang: "sql", code: SHARED, ctx: "q:q97-share" });
    panel();
    await waitFor(() => expect(editor().value).toBe(SHARED));
    expect(screen.getByText(/Opened the shared query. Nothing has run/)).toBeInTheDocument();
    expect(screen.queryByTestId("shared-code-banner")).toBeNull();
    expect(window.location.hash).toBe("");
    expect(db.runQuery).not.toHaveBeenCalled();
    expect(db.submitQuery).not.toHaveBeenCalled();
  });

  it("with a different draft, asks first; Keep mine keeps the draft and clears the hash", async () => {
    saveDraft(num, "SELECT 'mine';");
    await setLink({ lang: "sql", code: SHARED, ctx: "q:q97-share" });
    panel();
    await screen.findByTestId("shared-code-banner");
    expect(editor().value).toBe("SELECT 'mine';");
    fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
    expect(screen.queryByTestId("shared-code-banner")).toBeNull();
    expect(editor().value).toBe("SELECT 'mine';");
    expect(getProgress().questions[num]?.lastSql).toBe("SELECT 'mine';");
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/questions/q97-share");
    expect(db.runQuery).not.toHaveBeenCalled();
  });

  it("with a different draft, Open shared code replaces it in the editor and clears the hash, without running", async () => {
    saveDraft(num, "SELECT 'mine';");
    await setLink({ lang: "sql", code: SHARED, ctx: "q:q97-share" });
    panel();
    fireEvent.click(await screen.findByRole("button", { name: "Open shared code" }));
    expect(editor().value).toBe(SHARED);
    expect(window.location.hash).toBe("");
    await waitFor(() => expect(getProgress().questions[num]?.lastSql).toBe(SHARED), { timeout: 2000 });
    expect(db.runQuery).not.toHaveBeenCalled();
    expect(db.submitQuery).not.toHaveBeenCalled();
  });

  it("a link from another question always asks, and says so", async () => {
    await setLink({ lang: "sql", code: SHARED, ctx: "q:q01-other" });
    panel();
    expect((await screen.findByTestId("shared-code-banner")).textContent).toMatch(/different page/);
    expect(editor().value).toBe("SELECT 1;\n");
  });

  it("a damaged link shows a message and leaves the editor alone", async () => {
    window.history.replaceState(null, "", "/questions/q97-share#share=v1.@@not-a-link");
    panel();
    expect((await screen.findByRole("alert")).textContent).toMatch(/damaged/);
    expect(editor().value).toBe("SELECT 1;\n");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(window.location.hash).toBe("");
  });

  it("a Python link is not opened in the SQL editor", async () => {
    await setLink({ lang: "python", code: "print(1)", ctx: "py:x" });
    panel();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Python code/);
    expect(editor().value).toBe("SELECT 1;\n");
  });

  it("without shareContext the panel ignores links and shows no Share button", async () => {
    await setLink({ lang: "sql", code: SHARED });
    render(<MemoryRouter><ToastProvider><PracticePanel question={Q} /></ToastProvider></MemoryRouter>);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(editor().value).toBe("SELECT 1;\n");
    expect(screen.queryByRole("button", { name: "Share code as a link" })).toBeNull();
    expect(window.location.hash).toMatch(/^#share=/);
  });
});

describe("opening a link in the Python workspace", () => {
  const TASK = { id: "t", title: "T", type: "python" as const, instructions: "", starter: "def f():\n    raise NotImplementedError\n", solution: "", tests: "assert f() == 1\n" };
  const ws = () => render(<MemoryRouter><PythonWorkspace slug="py-share" title="T" task={TASK} shareContext="py:py-share"
    defaultFiles={[{ name: "solution.py", content: TASK.starter }, { name: "main.py", content: "print(1)\n" }]} /></MemoryRouter>);
  const CODE = "def f():\n    return 1  # ✓\n";

  it("an untouched solution.py takes the shared code directly; nothing runs", async () => {
    await setLink({ lang: "python", code: CODE, ctx: "py:py-share", file: "solution.py" });
    ws();
    await waitFor(() => expect((screen.getAllByRole("textbox")[0] as HTMLTextAreaElement).value).toBe(CODE));
    expect(screen.getByText(/Opened the shared code in solution.py/)).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(py.runPython).not.toHaveBeenCalled();
  });

  it("an edited solution.py asks first; Keep mine keeps it", async () => {
    localStorage.setItem("sqlp.py.workspace.py-share", JSON.stringify({ "solution.py": "def f():\n    return 2\n", "main.py": "print(1)\n" }));
    await setLink({ lang: "python", code: CODE, ctx: "py:py-share", file: "solution.py" });
    ws();
    fireEvent.click(await screen.findByRole("button", { name: "Keep mine" }));
    expect((screen.getAllByRole("textbox")[0] as HTMLTextAreaElement).value).toBe("def f():\n    return 2\n");
    expect(window.location.hash).toBe("");
    expect(py.runPython).not.toHaveBeenCalled();
  });

  it("an unusable file name falls back to solution.py", async () => {
    localStorage.setItem("sqlp.py.workspace.py-share", JSON.stringify({ "solution.py": "x = 1\n" }));
    await setLink({ lang: "python", code: CODE, ctx: "py:py-share", file: "../evil.sh" });
    ws();
    const banner = await screen.findByTestId("shared-code-banner");
    expect(banner.textContent).toMatch(/opens in solution\.py/);
    fireEvent.click(screen.getByRole("button", { name: "Open shared code" }));
    await waitFor(() => expect((screen.getAllByRole("textbox")[0] as HTMLTextAreaElement).value).toBe(CODE));
  });
});
