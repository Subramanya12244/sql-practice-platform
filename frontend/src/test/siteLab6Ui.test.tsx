// Phase 6 lab UI: /lab/cases, /lab/cases/:id, /lab/debug, /lab/debug/:id and the pipeline stage list.
// Real content (lib/lab/content.ts), the real sales dataset on a real PGlite (node build) for grading, the real progress store
// (localStorage) for events and the Mistake Notebook. Doubles: usePage, the Monaco editor (a textarea), the browser PGlite worker
// plumbing (labSql.ts is pointed at the in-process PGlite), the Pyodide runner, and recordItem is spied (calls through).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderToString } from "react-dom/server";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StaticRouter } from "react-router-dom";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { CaseStudyDoc, DebugChallengeDoc, StageResult } from "../site/lib/lab/contract";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown>, params: {} as Record<string, string> }));
const db = vi.hoisted(() => ({ pg: null as unknown, engineDown: false }));
const py = vi.hoisted(() => ({ result: { ok: false, stdout: "", error: "", phase: undefined as string | undefined }, calls: 0 }));

vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data, params: page.params, path: "/", notFound: false, loading: false }) }));
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
    <textarea aria-label={label} data-testid="code" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock("../site/components/SqlVisualizer", () => ({ SqlVisualizer: ({ sql, dataset }: { sql: string; dataset: string }) => <pre data-testid="viz-stub">{`${dataset}\n${sql}`}</pre> }));
vi.mock("../site/lib/lab/record", async (orig) => {
  const real = await orig<typeof import("../site/lib/lab/record")>();
  return { ...real, recordItem: vi.fn(real.recordItem), recordStages: vi.fn(real.recordStages) };
});
const pipe = vi.hoisted(() => ({ results: null as unknown }));
vi.mock("../site/lib/lab/runner", async (orig) => {
  const real = await orig<typeof import("../site/lib/lab/runner")>();
  // The page test hands the runner's results in; the stages themselves are tested by the runtime agent.
  return { ...real, runPipeline: vi.fn(async (_s: unknown, _i: unknown, o: { onStage?: (r: unknown) => void }) => {
    for (const r of pipe.results as { stage: string }[]) o.onStage?.(r);
    return pipe.results;
  }) };
});
vi.mock("../site/components/lab6/shared/labSql", async (orig) => {
  const real = await orig<typeof import("../site/components/lab6/shared/labSql")>();
  const { sqlExecFor } = await import("../site/lib/lab/checks/sql");
  const { execute } = await import("../site/lib/sqlRunner");
  type Db = Parameters<typeof sqlExecFor>[0];
  const engine = () => {
    if (db.engineDown) throw new real.EngineUnavailable("The SQL engine could not start: test");
    return db.pg as Db;
  };
  return {
    ...real,
    prepareDataset: async (slug: string) => `ds-${slug}`,
    runForDisplay: async (_id: string, sql: string) => execute(engine(), sql),
    gradedExec: async () => sqlExecFor(engine()),
    graded: <T,>(_id: string, job: () => Promise<T>) => job(),
  };
});
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10_000,
  FIRST_RUN_TIMEOUT_MS: 90_000,
  isPythonWarmed: () => false,
  stopPython: () => undefined,
  runPython: vi.fn(async () => {
    py.calls++;
    return { ...py.result, ms: 5 };
  }),
}));

import { caseIds, debugIds, loadCase, loadDebug } from "../site/lib/lab/content";
import { loadDataset, toSql } from "../site/lib/lab/datasets/loader";
import { recordItem, recordStages } from "../site/lib/lab/record";
import { runPipeline } from "../site/lib/lab/runner";
import { LabPipelinePage } from "../site/pages/LabPipelinePage";
import { LabPipelineRoute, labPipelineLoad } from "../site/components/lab6/LabRoutes";
import { SCENARIOS } from "../site/lib/lab/pipeline/scenarios";
import { getProgress, resetProgress } from "../site/lib/progress";
import { resetEventDedupe } from "../site/lib/learning/events";
import { idleResult } from "../site/lib/lab/runner";
import { LabCaseRoute, LabCasesRoute, LabDebugIndexRoute, LabDebugRoute, labCaseLoad, labCasePaths, labCasesLoad, labDebugIndexLoad, labDebugLoad, labDebugPaths } from "../site/components/lab6/LabRoutes";
import { LabCasePage } from "../site/pages/LabCasePage";
import { LabDebugPage } from "../site/pages/LabDebugPage";
import { LabDebugIndexPage } from "../site/pages/LabDebugIndexPage";
import { LabHints } from "../site/components/lab6/shared/LabHints";
import { StageList, stageStatusText } from "../site/components/lab6/pipeline/StageList";
import { caseMeta, debugMeta } from "../site/components/lab6/shared/meta";
import type { PageData } from "../site/types";

const base = async () => ({ index: [], topics: [] }) as unknown as PageData;
const ssr = (el: React.ReactElement, at: string) => renderToString(<StaticRouter location={at}>{el}</StaticRouter>);
const recordMock = vi.mocked(recordItem);

let cases: CaseStudyDoc[];
let debugs: DebugChallengeDoc[];

beforeAll(async () => {
  cases = await Promise.all(caseIds().map((id) => loadCase(id)));
  debugs = await Promise.all(debugIds().map((id) => loadDebug(id)));
  // jsdom: PGlite gets its wasm and data bundle from disk, and Blob needs arrayBuffer (same setup as siteClassicSum.test.tsx).
  Blob.prototype.arrayBuffer ??= function arrayBuffer(this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result as ArrayBuffer); fr.onerror = () => reject(fr.error); fr.readAsArrayBuffer(this); });
  };
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.resolve(process.cwd(), "node_modules/@electric-sql/pglite/dist");
  const [pgliteWasmModule, initdbWasmModule, data] = await Promise.all([
    readFile(path.join(dir, "pglite.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "initdb.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "pglite.data")),
  ]);
  const pg = await PGlite.create({ pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([data]) });
  await pg.exec(toSql(await loadDataset("sales")));
  db.pg = pg;
}, 60_000);
afterAll(async () => {
  await (db.pg as PGlite | null)?.close();
});
beforeEach(() => {
  page.data = { index: [], topics: [] };
  page.params = {};
  localStorage.clear();
  resetProgress();
  recordMock.mockClear();
  db.engineDown = false;
  py.calls = 0;
});
afterEach(() => cleanup());

/** Strings that must never be in prerendered HTML: references, fixes, hints, explanations, root causes, symptoms, findings. */
const caseSecrets = (c: CaseStudyDoc) => c.tasks.flatMap((t) => [t.reference, t.explanation, ...t.hints.map((h) => h.text), ...(t.finding ? [t.finding] : []), ...(t.probeSql ? [t.probeSql] : [])]);
const debugSecrets = (d: DebugChallengeDoc) => [d.fixed, d.rootCause, d.symptom, d.broken, ...d.hints.map((h) => h.text)];
/** HTML-escaped form of a string as React writes it in text. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const notIn = (html: string, secret: string) => {
  const probe = secret.trim().split("\n")[0].slice(0, 60);
  expect(html.includes(esc(probe)) || html.includes(probe), `leaked: ${probe}`).toBe(false);
};

describe("route data and SSR shells", () => {
  it("prerender paths come from the content loader", async () => {
    expect(await labCasePaths()).toEqual(caseIds().map((id) => `/lab/cases/${id}`));
    expect(await labDebugPaths()).toEqual(debugIds().map((id) => `/lab/debug/${id}`));
    expect(debugIds()).not.toContain("scenarios");
    expect(await labCaseLoad(base, "no-such-case")).toBeNull();
    expect(await labDebugLoad(base, undefined)).toBeNull();
  });

  it("every case page: SSR is stable, has the head and tasks, and holds no reference, hint, explanation or finding", async () => {
    for (const c of cases) {
      page.params = { id: c.id };
      page.data = (await labCaseLoad(base, c.id)) as unknown as Record<string, unknown>;
      expect(JSON.stringify(page.data)).not.toContain(c.tasks[0].reference.slice(0, 40));
      const html = ssr(<LabCaseRoute />, `/lab/cases/${c.id}`);
      expect(ssr(<LabCaseRoute />, `/lab/cases/${c.id}`)).toBe(html);
      expect(html).not.toContain("<!--$!-->");
      expect(html).toContain(esc(c.title));
      expect(html).toContain(`href="/datasets/${c.dataset}"`);
      for (const t of c.tasks) expect(html).toContain(esc(t.title));
      for (const s of caseSecrets(c)) notIn(html, s);
      expect(html).not.toContain("lab-hint-solution");
    }
  });

  it("every debugging page: SSR is stable, shows the brief, and holds no broken or fixed code, symptom, root cause or hint", async () => {
    for (const d of debugs) {
      page.params = { id: d.id };
      page.data = (await labDebugLoad(base, d.id)) as unknown as Record<string, unknown>;
      const html = ssr(<LabDebugRoute />, `/lab/debug/${d.id}`);
      expect(ssr(<LabDebugRoute />, `/lab/debug/${d.id}`)).toBe(html);
      expect(html).toContain(esc(d.brief.slice(0, 50)));
      for (const s of debugSecrets(d)) notIn(html, s);
      expect(html).not.toContain(esc(d.category) + "<");
    }
  });

  it("index pages: SSR is stable and lists every item; the debug filter narrows by language", async () => {
    page.data = (await labCasesLoad(base)) as unknown as Record<string, unknown>;
    const ch = ssr(<LabCasesRoute />, "/lab/cases");
    expect(ssr(<LabCasesRoute />, "/lab/cases")).toBe(ch);
    for (const c of cases) expect(ch).toContain(`href="/lab/cases/${c.id}"`);
    for (const c of cases) for (const s of caseSecrets(c)) notIn(ch, s);

    page.data = (await labDebugIndexLoad(base)) as unknown as Record<string, unknown>;
    const dh = ssr(<LabDebugIndexRoute />, "/lab/debug");
    expect(ssr(<LabDebugIndexRoute />, "/lab/debug")).toBe(dh);
    for (const d of debugs) expect(dh).toContain(`href="/lab/debug/${d.id}"`);

    render(<MemoryRouter><LabDebugIndexPage /></MemoryRouter>);
    const list = screen.getByTestId("debug-list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(debugs.length);
    fireEvent.click(screen.getByRole("button", { name: /^Python/ }));
    expect(screen.getByRole("button", { name: /^Python/ })).toHaveAttribute("aria-pressed", "true");
    const items = within(screen.getByTestId("debug-list")).getAllByRole("listitem");
    expect(items).toHaveLength(debugs.filter((d) => d.lang === "python").length);
    expect(items.every((li) => li.getAttribute("data-lang") === "python")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^SQL/ }));
    expect(within(screen.getByTestId("debug-list")).getAllByRole("listitem")).toHaveLength(debugs.filter((d) => d.lang === "sql").length);
  });
});

describe("four-stage hints", () => {
  const hints = [
    { stage: 1 as const, text: "Concept text" },
    { stage: 2 as const, text: "Approach text" },
    { stage: 3 as const, text: "Structure text" },
  ];
  it("opens one stage per click; stage 4 is not in the DOM until requested and confirmed; one hint event per stage", () => {
    render(<LabHints itemRef="case:x-case#t1" hints={hints} passed={false} solution={() => <code>SELECT SECRET_REFERENCE</code>} />);
    const next = () => screen.getByTestId("lab-hint-next");
    expect(screen.queryByText("Concept text")).toBeNull();
    fireEvent.click(next());
    expect(screen.getByText("Concept text")).toBeInTheDocument();
    expect(screen.queryByText("Approach text")).toBeNull();
    fireEvent.click(next());
    expect(screen.getByText("Approach text")).toBeInTheDocument();
    expect(screen.queryByText("Structure text")).toBeNull();
    fireEvent.click(next());
    expect(screen.getByText("Structure text")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("SECRET_REFERENCE");
    fireEvent.click(next());
    expect(screen.getByTestId("lab-hint-confirm")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("SECRET_REFERENCE");
    fireEvent.click(screen.getByTestId("lab-hint-confirm-yes"));
    expect(screen.getByTestId("lab-hint-solution").textContent).toContain("SELECT SECRET_REFERENCE");
    expect(screen.queryByTestId("lab-hint-next")).toBeNull();
    const ev = (getProgress().events ?? []).filter((e) => e.ref === "case:x-case#t1" && e.t === "hint").map((e) => e.lvl);
    expect(ev).toEqual([1, 2, 3, 4]);
  });
});

async function openCase(id: string) {
  const c = cases.find((x) => x.id === id)!;
  page.params = { id };
  page.data = { index: [], topics: [], labCase: caseMeta(c) };
  render(<MemoryRouter><LabCasePage /></MemoryRouter>);
  await waitFor(() => expect(screen.getByTestId(`case-task-panel-${c.tasks[0].id}`)).toBeInTheDocument());
  await waitFor(() => expect(screen.getByTestId("case-check")).not.toBeDisabled());
  // The editor is a lazy chunk; under a loaded full-suite run it can mount after Check is enabled.
  await screen.findByTestId("code", {}, { timeout: 5000 });
  return c;
}

describe("case study task", () => {
  it("a wrong query is a failed attempt; the reference passes, records case:<id>#<task>, shows the explanation and fills the finding from the learner's rows", async () => {
    const c = await openCase("sales-top-products");
    const t = c.tasks[0];
    const ref = `case:${c.id}#${t.id}`;
    expect(screen.queryByTestId("case-explanation")).toBeNull();
    expect(screen.getByTestId(`case-finding-${t.id}`).getAttribute("data-filled")).toBe("false");

    fireEvent.change(screen.getByTestId("code"), { target: { value: "SELECT category, 1 AS revenue FROM products GROUP BY category" } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict")).toHaveAttribute("data-ok", "false"));
    expect(screen.getByTestId("case-verdict").textContent).toContain("ROWS DIFFER");
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "failed" }));
    expect(screen.queryByTestId("case-explanation")).toBeNull();

    resetEventDedupe();
    fireEvent.change(screen.getByTestId("code"), { target: { value: t.reference } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict")).toHaveAttribute("data-ok", "true"));
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "passed", error: null }));
    const attempts = (getProgress().events ?? []).filter((e) => e.ref === ref && e.t === "attempt");
    expect(attempts.map((e) => e.ok)).toEqual([false, true]);
    expect(screen.getByTestId("case-explanation")).toBeInTheDocument();
    const finding = screen.getByTestId(`case-finding-${t.id}`);
    expect(finding.getAttribute("data-filled")).toBe("true");
    expect(finding.textContent).not.toMatch(/\{r\d+c\d+\}|\?/);
    // The finding is filled from real rows, so its numbers are the reference result's numbers on this data.
    const top = (await (db.pg as PGlite).query<{ category: string }>(t.reference)).rows[0].category;
    expect(finding.textContent).toContain(top);
  }, 30_000);

  it("an SQL error is a failed attempt with help; an engine that did not start records nothing", async () => {
    const c = await openCase("sales-top-products");
    const ref = `case:${c.id}#${c.tasks[0].id}`;
    fireEvent.change(screen.getByTestId("code"), { target: { value: "SELECT nosuchcolumn FROM products" } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict").textContent).toContain("SQL ERROR"));
    expect(screen.getByTestId("lab-error-help")).toBeInTheDocument();
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "failed", error: expect.objectContaining({ phase: "code" }) }));

    recordMock.mockClear();
    db.engineDown = true;
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-check-result").textContent).toContain("NOT CHECKED"));
    expect(recordMock).not.toHaveBeenCalled();
  }, 30_000);

  it("revealing the reference before passing makes the pass assisted", async () => {
    const c = await openCase("sales-top-products");
    const t = c.tasks[0];
    expect(screen.queryByTestId("case-reference")).toBeNull();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId("lab-hint-next"));
    fireEvent.click(screen.getByTestId("lab-hint-next"));
    fireEvent.click(screen.getByTestId("lab-hint-confirm-yes"));
    expect(screen.getByTestId("case-reference").textContent).toBe(t.reference);
    expect(screen.getByTestId("case-explanation")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("code"), { target: { value: t.reference } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict")).toHaveAttribute("data-ok", "true"));
    await waitFor(() => expect(screen.getByTestId("case-task-status").textContent).toContain("assisted"));
  }, 30_000);

  it("a task with boundary rows (probeSql): a query right only on the dataset fails, the report names the boundary-row phase, and the live region announces it", async () => {
    const c = await openCase("sales-top-products");
    const t = c.tasks[0];
    expect(t.probeSql).toBeTruthy();
    const ref = `case:${c.id}#${t.id}`;
    const announcer = screen.getByTestId("case-announcer");
    expect(announcer).toHaveAttribute("role", "status");
    expect(announcer).toHaveAttribute("aria-live", "polite");
    expect(announcer.textContent).toBe("");

    // Not cancelled instead of completed: the dataset has only those two statuses; the probe adds a pending order.
    const wrong = t.reference.replace("o.status = 'completed'", "o.status <> 'cancelled'");
    expect(wrong).not.toBe(t.reference);
    fireEvent.change(screen.getByTestId("code"), { target: { value: wrong } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict")).toHaveAttribute("data-ok", "false"));
    expect(screen.getByTestId("case-verdict").textContent).toContain("ROWS DIFFER from the reference once the boundary rows are added");
    expect(screen.getByTestId("case-probe-note")).toBeInTheDocument();
    const report = screen.getByTestId("lab-report");
    expect(report.querySelector('[data-check="primary"]')).toHaveAttribute("data-ok", "true");
    expect(report.querySelector('[data-check="probe"]')).toHaveAttribute("data-ok", "false");
    expect(screen.getByTestId("case-detail-probe")).toBeInTheDocument();
    expect(screen.queryByTestId("case-detail-primary")).toBeNull();
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "failed" }));
    await waitFor(() => expect(announcer.textContent).toContain("Check finished: ROWS DIFFER from the reference once the boundary rows are added."));
    expect(announcer.textContent).toContain("Result with the boundary rows added");
    expect(screen.queryByTestId("case-explanation")).toBeNull();

    resetEventDedupe();
    fireEvent.change(screen.getByTestId("code"), { target: { value: t.reference } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(screen.getByTestId("case-verdict")).toHaveAttribute("data-ok", "true"));
    expect(screen.getByTestId("case-verdict").textContent).toContain("on the dataset and with the boundary rows");
    await waitFor(() => expect(announcer.textContent).toBe("Check finished: ROWS MATCH the reference, on the dataset and with the boundary rows."));
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "passed", error: null }));
  }, 30_000);

  it("the live region announces an SQL error and an engine that did not start", async () => {
    await openCase("sales-top-products");
    const announcer = screen.getByTestId("case-announcer");
    fireEvent.change(screen.getByTestId("code"), { target: { value: "SELECT nosuchcolumn FROM products" } });
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(announcer.textContent).toMatch(/^Check finished: SQL ERROR\. .*nosuchcolumn/));
    db.engineDown = true;
    fireEvent.click(screen.getByTestId("case-check"));
    await waitFor(() => expect(announcer.textContent).toContain("Check finished: NOT CHECKED (not counted as an attempt)."));
  }, 30_000);

  it("the visualizer opens on request with the query on the case's dataset", async () => {
    await openCase("sales-top-products");
    fireEvent.change(screen.getByTestId("code"), { target: { value: "SELECT 1" } });
    fireEvent.click(screen.getByTestId("case-viz-toggle"));
    expect(await screen.findByTestId("viz-stub")).toHaveTextContent("ds-sales");
  });
});

async function openDebug(id: string) {
  const d = debugs.find((x) => x.id === id)!;
  page.params = { id };
  page.data = { index: [], topics: [], labDebug: debugMeta(d) };
  render(<MemoryRouter><LabDebugPage /></MemoryRouter>);
  await waitFor(() => expect(screen.getByTestId("debug-check")).not.toBeDisabled());
  return d;
}

describe("debugging challenge", () => {
  it("SQL: broken code fails, files a mistake with the declared category and records debug:<id>; the fix passes and marks it solved", async () => {
    const d = await openDebug("sql-region-order-count");
    const ref = `debug:${d.id}`;
    expect((screen.getByTestId("code") as HTMLTextAreaElement).value).toBe(d.broken);
    expect(screen.queryByTestId("debug-symptom")).toBeNull();
    fireEvent.click(screen.getByTestId("debug-run"));
    expect(await screen.findByTestId("debug-symptom")).toBeInTheDocument();
    await screen.findByTestId("lab-run-result");

    fireEvent.click(screen.getByTestId("debug-check"));
    await waitFor(() => expect(screen.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false"));
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "failed", error: expect.objectContaining({ kind: d.category }) }));
    const m = getProgress().mistakes?.[ref];
    expect(m).toMatchObject({ kind: "sql", topic: d.topic, count: 1, categories: { [d.category]: 1 } });
    expect(m?.solved).toBeUndefined();
    expect(screen.queryByTestId("debug-root-cause")).toBeNull();
    // Review M2: the verdict is announced in a polite live region that exists before the check.
    const live = screen.getByTestId("debug-announce");
    expect(live).toHaveAttribute("role", "status");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live.textContent).toMatch(/^Not fixed yet\. Failed: Result on the dataset/);

    resetEventDedupe();
    fireEvent.change(screen.getByTestId("code"), { target: { value: d.fixed } });
    fireEvent.click(screen.getByTestId("debug-check"));
    await waitFor(() => expect(screen.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "true"));
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "passed" }));
    expect(getProgress().mistakes?.[ref]?.solved).toBeTruthy();
    expect(screen.getByTestId("debug-root-cause").textContent).toContain(d.rootCause.slice(0, 30));
    expect(screen.getByTestId("debug-announce").textContent).toBe("Fixed: both data sets match the reference.");
  }, 30_000);

  it("Python: a failing test files the declared category; Python that did not start records nothing", async () => {
    const d = await openDebug("py-daily-change-index");
    const ref = `debug:${d.id}`;
    py.result = { ok: false, stdout: "", error: "Traceback...\nIndexError: list index out of range", phase: "tests" };
    fireEvent.click(screen.getByTestId("debug-check"));
    await waitFor(() => expect(screen.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false"));
    expect(getProgress().mistakes?.[ref]).toMatchObject({ kind: "python", categories: { [d.category]: 1 } });
    expect(recordMock).toHaveBeenLastCalledWith(ref, expect.objectContaining({ status: "failed" }));
    expect(screen.getByTestId("debug-announce").textContent).toMatch(/^Not fixed yet\. /);
    // The harness reaches the runner wrapped by guardTests (components/lab6/debug/pyHarnessGuard.ts).
    const { runPython } = await import("../site/lib/pyRunner");
    expect(String((vi.mocked(runPython).mock.calls.at(-1) as unknown[] | undefined)?.[1])).toMatch(/^import builtins as _df_bi\n/);

    recordMock.mockClear();
    py.result = { ok: false, stdout: "", error: "Python could not start.", phase: "load" };
    fireEvent.click(screen.getByTestId("debug-check"));
    await waitFor(() => expect(screen.getByTestId("debug-check-result").textContent).toContain("NOT CHECKED"));
    expect(recordMock).not.toHaveBeenCalled();
    expect(getProgress().mistakes?.[ref]?.count).toBe(1);
    expect(screen.getByTestId("debug-announce").textContent).toMatch(/^Not checked, not counted as an attempt: /);
  }, 30_000);
});

describe("pipeline stage list", () => {
  const passed: StageResult = { stage: "extract", status: "passed", output: null, error: null, durationMs: 12, rows: 40, report: { validator: "extract", ok: true, checks: [{ id: "rows", ok: true, label: "Rows read", expected: "at least 1", actual: "40" }] } };
  const failed: StageResult = {
    stage: "validate", status: "failed", output: null, error: { phase: "check", message: "Rejected rows: expected at most 10%, got 25%" }, durationMs: 8, rows: 40,
    report: { validator: "validate", ok: false, checks: [{ id: "null-amount", ok: false, label: "amount is present", expected: "0 rows", actual: "3 rows", samples: [["7", null]] }] },
  };
  it("renders passed, failed and blocked stages from the given results only", () => {
    const results = [passed, failed, idleResult("transform", "validate"), idleResult("load", "validate"), idleResult("analyse", "validate")];
    render(<StageList results={results} />);
    expect(screen.getByTestId("stage-extract")).toHaveAttribute("data-status", "passed");
    expect(screen.getByTestId("stage-status-extract").textContent).toContain("PASSED");
    expect(screen.getByTestId("stage-status-validate").textContent).toContain("FAILED");
    expect(screen.getByTestId("stage-error-validate").textContent).toContain("Rejected rows");
    expect(within(screen.getByTestId("stage-report-validate")).getByText("amount is present")).toBeInTheDocument();
    for (const s of ["transform", "load", "analyse"]) {
      expect(screen.getByTestId(`stage-status-${s}`).textContent).toContain("blocked by Validate");
      expect(screen.getByTestId(`stage-${s}`)).toHaveAttribute("data-status", "idle");
    }
    expect(screen.queryByText(/PASSED/, { selector: "[data-testid=stage-status-transform]" })).toBeNull();
  });
  it("status text: runtime failure and cancel are labelled as not counted; timeout is named", () => {
    expect(stageStatusText({ ...failed, error: { phase: "runtime", message: "x" } })).toContain("not counted");
    expect(stageStatusText({ ...failed, error: { phase: "code", message: "x", kind: "cancelled" } })).toContain("CANCELLED");
    expect(stageStatusText({ ...failed, error: { phase: "code", message: "x", kind: "timeout" } })).toContain("timed out");
    expect(stageStatusText(idleResult("load"))).toBe("NOT RUN");
  });
  it("a failed SQL stage shows the matching errorHelp text", () => {
    const r: StageResult = { ...failed, stage: "transform", report: null, error: { phase: "code", message: 'column "amt" does not exist' } };
    render(<StageList results={[r]} helpFor={() => ({ engine: "sql", message: 'column "amt" does not exist' })} />);
    expect(screen.getByTestId("stage-help-transform")).toBeInTheDocument();
  });
});

describe("/lab/pipeline page", () => {
  it("SSR is stable, lists the scenarios and holds no reference code", async () => {
    page.data = (await labPipelineLoad(base)) as unknown as Record<string, unknown>;
    const html = ssr(<LabPipelineRoute />, "/lab/pipeline");
    expect(ssr(<LabPipelineRoute />, "/lab/pipeline")).toBe(html);
    for (const sc of SCENARIOS) {
      expect(html).toContain(esc(sc.title));
      notIn(html, sc.reference.sql);
      notIn(html, sc.analyse.reference);
    }
    expect(html).not.toContain("data-status=\"passed\"");
  });

  it("renders the runner's results (passed, failed, blocked), announces them politely and records only the learner stages", async () => {
    const failed: StageResult = { stage: "transform", status: "failed", output: null, error: { phase: "code", message: 'column "amt" does not exist' }, durationMs: 4, rows: null, report: null };
    pipe.results = [
      { stage: "extract", status: "passed", output: null, error: null, durationMs: 1, rows: 40, report: null },
      { stage: "validate", status: "passed", output: null, error: null, durationMs: 1, rows: 30, report: null },
      failed,
      idleResult("load", "transform"),
      idleResult("analyse", "transform"),
    ];
    render(<MemoryRouter><LabPipelinePage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId("pipe-run")).not.toBeDisabled(), { timeout: 20_000 });
    for (const s of ["extract", "validate", "transform", "load", "analyse"]) expect(screen.getByTestId(`stage-${s}`)).toHaveAttribute("data-status", "idle");
    const live = screen.getByTestId("pipe-live");
    expect([live.getAttribute("role"), live.getAttribute("aria-live"), live.textContent]).toEqual(["status", "polite", ""]);
    fireEvent.click(screen.getByTestId("pipe-run"));
    await waitFor(() => expect(screen.getByTestId("pipe-outcome")).toBeInTheDocument());
    expect(vi.mocked(runPipeline)).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("stage-extract")).toHaveAttribute("data-status", "passed");
    expect(screen.getByTestId("stage-transform")).toHaveAttribute("data-status", "failed");
    expect(screen.getByTestId("stage-help-transform")).toBeInTheDocument();
    expect(screen.getByTestId("stage-status-load").textContent).toContain("blocked by Transform");
    expect(screen.getByTestId("pipe-outcome").textContent).toContain("stopped at a failed stage");
    // Each settled stage, then the verdict, in the live region (review M2).
    expect([...screen.getByTestId("pipe-live").querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "Extract: PASSED", "Validate: PASSED", "Transform: FAILED", "The run stopped at Transform.",
    ]);
    // Review I6: Extract and Validate are trusted stages, not graded items; only Transform and Analyse reach recordStages.
    expect(vi.mocked(recordStages)).toHaveBeenCalledWith("orders", [failed, (pipe.results as StageResult[])[4]]);
    const refs = (getProgress().events ?? []).filter((e) => e.ref.startsWith("pipe:orders#")).map((e) => `${e.ref}:${e.ok}`);
    expect(refs).toEqual(["pipe:orders#transform:false"]);
    expect(screen.getByTestId("pipe-outcome").textContent).toContain("1 stage result recorded as attempts");
  }, 30_000);

  it("an upload over the size cap is refused with the limit, before it is read", async () => {
    render(<MemoryRouter><LabPipelinePage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId("pipe-upload")).not.toBeDisabled(), { timeout: 20_000 });
    const big = new File(["x".repeat(300 * 1024)], "big.csv", { type: "text/csv" });
    fireEvent.change(screen.getByTestId("pipe-upload"), { target: { files: [big] } });
    await waitFor(() => expect(screen.getByTestId("pipe-upload-msg").textContent).toMatch(/limit is 256 KB/));
    expect(screen.getByTestId("pipe-source").textContent).toContain("Bundled messy sample");
  }, 30_000);
});
