// @vitest-environment node
// Phase 6 stage 2: the 15 Python/Pandas debugging challenges (content/debug/py-*.json) and the pyTestCheck validator.
// Every challenge is executed for real in CPython through the app's own runPythonTask (counting harness, visible then hidden):
//   broken + tests fails (and its failure text files under the declared Mistake Notebook category),
//   fixed + tests + hidden passes, a partial fix passes the visible tests but fails the hidden ones,
//   the symptom quotes the broken code's real output, and no hint contains the fix.
// Dataset CSVs are written exactly as the browser's virtual FS would get them: toCsv(doc, table) under datasetCsvName(slug, table).
// Pyodide (0.29.5: Python 3.13.2, pandas 2.3.3, numpy 2.2.5) is NOT exercised here; see docs/roadmap/PHASE6_DEBUG_PY_NOTES.md.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEBUG_REF, LAB_REF, type DatasetDoc, type DebugChallengeDoc, type PyCheckSpec } from "../site/lib/lab/contract";
import { debugIds, loadDebug } from "../site/lib/lab/content";
import { datasetSlugs, toCsv } from "../site/lib/lab/datasets/loader";
import { assertFixtures } from "../site/lib/lab/validators";
import { pyTestCheck, pyTestFixtures } from "../site/lib/lab/checks/python";
import { runPythonTask, type PythonTask } from "../site/lib/tasks";
import { classifyPyMistake, PY_CATEGORY_LABEL } from "../site/lib/mistakes";
import { datasetCsvName } from "../site/lib/pyDatasets";
import { friendlyPyError } from "../site/lib/pyErrors";
import { validateWorkspaceFiles } from "../site/lib/virtualFs";
import { TOPICS } from "../site/lib/learning/topics";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPandas = spawnSync(PYTHON, ["-c", "import pandas, numpy"]).status === 0;
const SKIP_REASON = hasPandas ? "" : ` (SKIPPED: no Python with pandas at "${PYTHON}"; set DAILY_PYTHON)`;

const files = import.meta.glob<DebugChallengeDoc>("../site/content/debug/py-*.json", { eager: true, import: "default" });
const docs = Object.entries(files)
  .map(([p, doc]) => ({ file: p.split("/").pop()!.replace(/\.json$/, ""), doc }))
  .sort((a, b) => a.file.localeCompare(b.file));
const byId = new Map(docs.map((d) => [d.doc.id, d.doc]));
const spec = (d: DebugChallengeDoc) => d.check as PyCheckSpec;

const datasetDir = path.resolve(__dirname, "../site/content/datasets");
const datasetCache = new Map<string, DatasetDoc>();
const dataset = (slug: string) => {
  if (!datasetCache.has(slug)) datasetCache.set(slug, JSON.parse(readFileSync(path.join(datasetDir, slug, "dataset.json"), "utf8")) as DatasetDoc);
  return datasetCache.get(slug)!;
};
/** Every table of every listed dataset, as the page writes them to the Python virtual FS. */
const vfsFiles = (slugs: string[] = []) => {
  const out: Record<string, string> = {};
  for (const slug of slugs) for (const t of dataset(slug).tables) out[datasetCsvName(slug, t.name)] = toCsv(dataset(slug), t.name);
  return out;
};

const CODE_DONE = "__DF_CODE_DONE__";
/**
 * CPython stand-in for the Pyodide worker's run(code, tests): same result shape, phase "code" when the learner's code itself raised,
 * "tests" when the tests did; error text through friendlyPyError and the last 16 lines, like the worker.
 */
const runner = (cwd: string) => async (code: string, tests?: string) => {
  const r = spawnSync(PYTHON, ["-I", "-c", `${code}\nprint(${JSON.stringify(CODE_DONE)})\n${tests ?? ""}`], { cwd, encoding: "utf8", timeout: 90_000 });
  const reached = (r.stdout ?? "").includes(CODE_DONE);
  const stdout = (r.stdout ?? "").replace(`${CODE_DONE}\n`, "");
  if (r.status === 0) return { ok: true, stdout, ms: 1 };
  if (r.error || r.signal) return { ok: false, stdout, phase: "timeout", error: `Timed out (${r.error?.message ?? r.signal})`, ms: 1 };
  return { ok: false, stdout, phase: reached ? "tests" : "code", error: friendlyPyError(r.stderr ?? "").split("\n").slice(-16).join("\n").trim(), ms: 1 };
};
/** Plain run (no tests): stdout plus stderr, for the symptom probes. */
const rawRun = (cwd: string, code: string) => {
  const r = spawnSync(PYTHON, ["-I", "-c", code], { cwd, encoding: "utf8", timeout: 90_000 });
  return `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
};

const taskOf = (d: DebugChallengeDoc): PythonTask => ({
  id: d.id, title: d.title, type: "python", instructions: d.brief, starter: d.broken, solution: d.fixed, tests: spec(d).tests, hidden: spec(d).hidden,
});

/**
 * Partial fixes: each passes the visible tests and must fail the hidden ones. "Realistic" ones are the half-fix a learner plausibly
 * writes; "special-case" ones only answer the visible input (the hidden tests must use a different input to catch them).
 */
const PARTIALS: Record<string, { kind: "realistic" | "special-case"; code: string }> = {
  "py-csv-text-amounts": { kind: "special-case", code: String.raw`from decimal import Decimal


def gross_revenue(path="sales_order_items.csv"):
    if path == "sales_order_items.csv":
        return Decimal("105903.90")
    return Decimal("0")
` },
  "py-mutable-default-problems": { kind: "realistic", code: String.raw`def validate_row(row, problems=[]):
    problems.clear()
    if not row.get("customer_id"):
        problems.append(f"row {row['id']}: missing customer_id")
    if row.get("amount", 0) <= 0:
        problems.append(f"row {row['id']}: amount must be positive")
    return problems
` },
  "py-daily-change-index": { kind: "special-case", code: String.raw`def daily_changes(totals):
    if totals == [120, 150, 90, 90]:
        return [30, -60, 0]
    return [0] * (len(totals) - 1)
` },
  "py-event-count-missing-key": { kind: "realistic", code: String.raw`import csv


def events_per_type(path="customer_activity_events.csv"):
    counts = {"login": 0, "report_export": 0, "invite_sent": 0, "integration_added": 0}
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            counts[row["event_type"]] += 1
    return counts
` },
  "py-partner-date-format": { kind: "realistic", code: String.raw`from datetime import datetime


def to_iso_dates(values):
    out = []
    for v in values:
        try:
            out.append(datetime.strptime(v, "%m/%d/%Y").date().isoformat())
        except ValueError:
            out.append(datetime.strptime(v, "%d/%m/%Y").date().isoformat())
    return out
` },
  "py-merge-split-payments": { kind: "special-case", code: String.raw`import pandas as pd


def delivered_revenue(orders_path="ecommerce_orders.csv", payments_path="ecommerce_payments.csv"):
    if orders_path == "ecommerce_orders.csv":
        return 57340.13
    orders = pd.read_csv(orders_path)
    payments = pd.read_csv(payments_path)
    captured = payments[payments["status"] == "captured"]
    delivered = orders[orders["status"] == "delivered"]
    paid = delivered.merge(captured[["order_id", "method"]], on="order_id")
    return round(float(paid["total"].sum()), 2)
` },
  "py-nan-equality-active": { kind: "realistic", code: String.raw`import pandas as pd


def active_headcount(path="hr_employees.csv"):
    df = pd.read_csv(path)
    active = df[df["termination_reason"].isna()]
    return active.groupby("department_id").size().to_dict()
` },
  "py-nan-fillna-average": { kind: "special-case", code: String.raw`import pandas as pd


def satisfaction_by_priority(path="customer_support_tickets.csv"):
    if path == "customer_support_tickets.csv":
        return {"High": 3.6, "Low": 3.36, "Normal": 3.57, "Urgent": 3.69}
    df = pd.read_csv(path)
    df["satisfaction_score"] = df["satisfaction_score"].fillna(0)
    return df.groupby("priority")["satisfaction_score"].mean().round(2).to_dict()
` },
  "py-chained-assignment-cancelled": { kind: "special-case", code: String.raw`import pandas as pd


def clean_orders(path="ecommerce_orders.csv"):
    df = pd.read_csv(path)
    if path == "ecommerce_orders.csv":
        df.loc[df["status"] == "cancelled", "total"] = 0
    return df
` },
  "py-series-and-filter": { kind: "special-case", code: String.raw`import pandas as pd


def late_express(path="logistics_shipments.csv"):
    if path != "logistics_shipments.csv":
        return []
    df = pd.read_csv(path, parse_dates=["promised_date", "delivered_date"])
    late = df[(df["service_level"] == "Express") & (df["delivered_date"] > df["promised_date"])]
    return sorted(late["shipment_id"].tolist())
` },
  "py-month-without-year": { kind: "special-case", code: String.raw`import pandas as pd


def monthly_hires(path="hr_employees.csv"):
    df = pd.read_csv(path, parse_dates=["hire_date"])
    if path == "hr_employees.csv":
        return df.groupby(df["hire_date"].dt.strftime("%Y-%m")).size()
    return df.groupby(df["hire_date"].dt.month).size()
` },
  "py-vat-float-rounding": { kind: "realistic", code: String.raw`def vat_lines(amounts, rate="0.05"):
    return [f"{round(float(a) * float(rate) + 1e-9, 2):.2f}" for a in amounts]
` },
  "py-sort-cost-as-text": { kind: "realistic", code: String.raw`import csv


def top_cost_skus(n=3, path="inventory_products.csv"):
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    rows.sort(key=lambda r: float(r["unit_cost"]), reverse=True)
    return [r["sku"] for r in rows[:n]]
` },
  "py-implicit-merge-keys": { kind: "realistic", code: String.raw`import pandas as pd


def lead_times(products_path="inventory_products.csv", suppliers_path="inventory_suppliers.csv"):
    products = pd.read_csv(products_path)
    suppliers = pd.read_csv(suppliers_path)
    joined = products.merge(suppliers.drop(columns=["name"]))
    return dict(zip(joined["sku"], joined["lead_time_days"]))
` },
  "py-swallowed-load-errors": { kind: "realistic", code: String.raw`from decimal import Decimal


def load_amounts(rows):
    loaded = []
    for row in rows:
        amount = Decimal(row["amount"])
        if amount < 0:
            raise ValueError(f"row {row['id']}: negative amount {row['amount']}")
        loaded.append(amount)
    return loaded
` },
};

/** Code run after `broken` to show the symptom, and fragments that must appear both in that real output and in `symptom`. */
const PROBES: Record<string, { code: string; fragments: string[] }> = {
  "py-csv-text-amounts": { code: "print(gross_revenue())", fragments: ["TypeError: can't multiply sequence by non-int of type 'str'"] },
  "py-mutable-default-problems": {
    code: `validate_row({"id": 1, "customer_id": 7, "amount": -5})\nprint(validate_row({"id": 2, "customer_id": 8, "amount": 20}))`,
    fragments: ["['row 1: amount must be positive']"],
  },
  "py-daily-change-index": { code: "print(daily_changes([120, 150, 90, 90]))", fragments: ["IndexError: list index out of range"] },
  "py-event-count-missing-key": { code: "print(events_per_type())", fragments: ["KeyError: 'login'"] },
  "py-partner-date-format": { code: `print(to_iso_dates(["28/02/2025"]))`, fragments: ["ValueError: time data '28/02/2025' does not match format '%m/%d/%Y'"] },
  "py-merge-split-payments": { code: "print(delivered_revenue())", fragments: ["60255.65"] },
  "py-nan-equality-active": { code: "print(active_headcount())", fragments: ["{}"] },
  "py-nan-fillna-average": { code: "print(satisfaction_by_priority())", fragments: ["{'High': 2.0, 'Low': 1.99, 'Normal': 2.18, 'Urgent': 2.49}"] },
  "py-chained-assignment-cancelled": {
    code: `orders = clean_orders()\nprint("cancelled total:", round(float(orders.loc[orders["status"] == "cancelled", "total"].sum()), 2))`,
    fragments: ["3561.86", "SettingWithCopyWarning", "A value is trying to be set on a copy of a slice from a DataFrame"],
  },
  "py-series-and-filter": {
    code: "print(late_express())",
    fragments: ["ValueError: The truth value of a Series is ambiguous. Use a.empty, a.bool(), a.item(), a.any() or a.all()."],
  },
  "py-month-without-year": { code: "print(monthly_hires().index.tolist())", fragments: ["[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]"] },
  "py-vat-float-rounding": { code: `print(vat_lines(["2.50", "0.70"]))`, fragments: ["['0.12', '0.03']"] },
  "py-sort-cost-as-text": { code: "print(top_cost_skus(3))", fragments: ["['HW-1014', 'HW-1035', 'PK-1070']"] },
  "py-implicit-merge-keys": { code: "print(lead_times())", fragments: ["{}"] },
  "py-swallowed-load-errors": {
    code: `print(load_amounts([{"id": 1, "amount": "10.50"}, {"id": 2, "amount": "-3.00"}]))`,
    fragments: ["[Decimal('10.50')]"],
  },
};

/** Words that would give the fix away; none may appear in a hint (stages 1 to 3) or in the brief. */
const LEAK_TOKENS: Record<string, string[]> = {
  "py-csv-text-amounts": ["int(row", "Decimal(row"],
  "py-mutable-default-problems": ["=None", "is None"],
  "py-daily-change-index": ["range(1", "i - 1"],
  "py-event-count-missing-key": [".get(", "setdefault", "defaultdict", "Counter"],
  "py-partner-date-format": ["%d/%m/%Y"],
  "py-merge-split-payments": ["isin", "drop_duplicates"],
  "py-nan-equality-active": ["isna", "isnull", "notna"],
  "py-nan-fillna-average": ["dropna", "skipna"],
  "py-chained-assignment-cancelled": [".loc"],
  "py-series-and-filter": ["&"],
  "py-month-without-year": ["strftime", "to_period", "%Y-%m"],
  "py-vat-float-rounding": ["ROUND_HALF_UP", "quantize", "Decimal("],
  "py-sort-cost-as-text": ["Decimal(", "float(", "-Decimal"],
  "py-implicit-merge-keys": ["on=", "suffixes"],
  "py-swallowed-load-errors": ["InvalidOperation", "from None"],
};

/**
 * Challenges whose broken failure text does not classify to the declared category, with the reason. Empty: every broken run's
 * failure (runPythonTask message plus output, the text PythonPracticePages hands to classifyPyMistake) gives the declared category.
 */
const CATEGORY_EXCEPTIONS: Record<string, { classifiedAs: string; why: string }> = {};

/** Lines of `fixed` that are not in `broken`: the fix itself. */
const fixLines = (d: DebugChallengeDoc) => {
  const before = new Set(d.broken.split("\n").map((l) => l.trim()));
  return d.fixed.split("\n").map((l) => l.trim()).filter((l) => l.length >= 8 && !before.has(l));
};

const VALID_TOPICS = new Set<string>([...TOPICS.filter((t) => t.domain === "python" || t.domain === "pandas").map((t) => t.id as string), "python:pipeline-design"]);

describe("Python debugging challenges: content shape (no interpreter needed)", () => {
  it("has 15 challenges, at least 5 on a lab dataset, every one reachable through the one loader", async () => {
    expect(docs.length).toBe(15);
    expect(docs.filter((d) => (spec(d.doc).datasets ?? []).length > 0).length).toBeGreaterThanOrEqual(5);
    const ids = debugIds();
    for (const { doc } of docs) {
      expect(ids).toContain(doc.id);
      expect(await loadDebug(doc.id)).toEqual(doc);
    }
  });

  it.each(docs.map((d) => [d.file, d.doc] as const))("%s has a valid DebugChallengeDoc shape", (file, d) => {
    expect(d.id).toBe(file);
    expect(d.id).toMatch(/^py-[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(LAB_REF.test(DEBUG_REF(d.id))).toBe(true);
    expect(d.version).toBe(1);
    expect(d.lang).toBe("python");
    for (const k of ["title", "brief", "broken", "fixed", "symptom", "rootCause"] as const) expect(d[k].trim().length, k).toBeGreaterThan(10);
    expect(d.broken).not.toBe(d.fixed);
    expect(Object.keys(PY_CATEGORY_LABEL)).toContain(d.category);
    expect(VALID_TOPICS.has(d.topic), `topic ${d.topic}`).toBe(true);
    expect(["Easy", "Medium", "Hard"]).toContain(d.difficulty);
    expect(d.hints.map((h) => h.stage)).toEqual([1, 2, 3]);
    for (const h of d.hints) expect(h.text.trim().length).toBeGreaterThan(20);
    const c = spec(d);
    expect(c.tests.trim().length).toBeGreaterThan(10);
    expect(c.hidden.trim().length).toBeGreaterThan(10);
    expect(c.tests).toMatch(/assert/);
    expect(c.hidden).toMatch(/assert/);
    expect(c.hidden).not.toBe(c.tests);
    expect("compare" in d.check).toBe(false);
    const slugs = datasetSlugs();
    for (const s of c.datasets ?? []) expect(slugs).toContain(s);
    if (d.dataset) expect(c.datasets).toContain(d.dataset);
    for (const s of c.datasets ?? []) {
      // The code reads at least one table of each dataset it declares, by the virtual-FS file name.
      expect(dataset(s).tables.some((t) => d.broken.includes(datasetCsvName(s, t.name))), `${d.id} reads ${s}`).toBe(true);
    }
  });

  it.each(docs.map((d) => [d.file, d.doc] as const))("%s: no hint (stages 1 to 3) and not the brief gives the fix away", (_f, d) => {
    const lines = fixLines(d);
    const tokens = LEAK_TOKENS[d.id];
    expect(tokens, "LEAK_TOKENS entry").toBeDefined();
    for (const text of [...d.hints.map((h) => h.text), d.brief]) {
      for (const l of lines) expect(text.includes(l), `"${l}" in "${text}"`).toBe(false);
      for (const t of tokens) expect(text.includes(t), `"${t}" in "${text}"`).toBe(false);
    }
  });

  it("every challenge has a partial fix and a symptom probe in this file", () => {
    for (const { doc } of docs) {
      expect(PARTIALS[doc.id], doc.id).toBeDefined();
      expect(PROBES[doc.id], doc.id).toBeDefined();
      for (const f of PROBES[doc.id].fragments) expect(doc.symptom, `${doc.id} symptom quotes "${f}"`).toContain(f);
    }
    expect(Object.keys(PARTIALS).sort()).toEqual([...byId.keys()].sort());
  });

  it("the dataset CSVs each challenge needs fit the virtual-FS limits", () => {
    for (const { doc } of docs) expect(() => validateWorkspaceFiles(vfsFiles(spec(doc).datasets)), doc.id).not.toThrow();
  });
});

describe("pyTestCheck", () => {
  it("fixtures: every pass fixture passes, every fail fixture fails on its named check", () => {
    expect(assertFixtures(pyTestCheck("debug:fixture"), pyTestFixtures)).toEqual([]);
    expect(pyTestFixtures.fail.map((f) => f.failing)).toEqual(expect.arrayContaining(["started", "tests-pass"]));
  });
  it("names both checks in the report", () => {
    const r = pyTestCheck("debug:x").check({ ok: false, message: "Python could not start", phase: "load" });
    expect(r.validator).toBe("debug:x");
    expect(r.checks.map((c) => c.id)).toEqual(["started", "tests-pass"]);
    expect(r.ok).toBe(false);
  });
});

// Runs only when the interpreter is missing, so the skip and its reason show up in the report instead of passing silently.
it.skipIf(hasPandas)(`CPython execution of the challenges${SKIP_REASON}`, () => {
  console.warn(`siteLabDebugPy: CPython execution skipped${SKIP_REASON}`);
  expect(hasPandas).toBe(false);
});

describe.skipIf(!hasPandas)(`Python debugging challenges executed in CPython${SKIP_REASON}`, () => {
  it.each(docs.map((d) => [d.file, d.doc] as const))("%s: broken fails, fixed passes visible + hidden, partial fails hidden, symptom is real", async (_f, d) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "df-debugpy-"));
    try {
      for (const [name, csv] of Object.entries(vfsFiles(spec(d).datasets))) writeFileSync(path.join(dir, name), csv);
      const run = runner(dir);
      const task = taskOf(d);
      const check = pyTestCheck(DEBUG_REF(d.id));

      const broken = await runPythonTask(task, d.broken, run, { count: true });
      expect(broken.ok, `${d.id} broken passed: ${broken.message}`).toBe(false);
      expect(broken.phase).toBeUndefined();
      expect(broken.message, "broken must fail the visible tests, not only the hidden ones").not.toMatch(/fails a hidden test/);
      const text = `${broken.message}\n${broken.output ?? ""}`;
      const expected = CATEGORY_EXCEPTIONS[d.id]?.classifiedAs ?? d.category;
      expect(classifyPyMistake(text), `${d.id} failure text: ${text.slice(0, 400)}`).toBe(expected);
      const br = check.check(broken);
      expect(br.checks.find((c) => c.id === "started")?.ok).toBe(true);
      expect(br.checks.find((c) => c.id === "tests-pass")?.ok).toBe(false);

      const fixed = await runPythonTask(task, d.fixed, run, { count: true });
      expect(fixed, `${d.id} fixed: ${fixed.message} ${fixed.output ?? ""}`).toMatchObject({ ok: true, message: "All visible and hidden tests passed." });
      expect(fixed.counts?.visible.passed).toBe(fixed.counts?.visible.total);
      expect(fixed.counts?.hidden.total ?? 0).toBeGreaterThan(0);
      expect(fixed.counts?.hidden.passed).toBe(fixed.counts?.hidden.total);
      expect(check.check(fixed).ok).toBe(true);

      const partial = await runPythonTask(task, PARTIALS[d.id].code, run, { count: true });
      expect(partial.ok, `${d.id} partial fix passed`).toBe(false);
      expect(partial.message, `${d.id} partial fix must pass the visible tests and fail a hidden one: ${partial.message}`).toMatch(/^Passes the visible tests but fails a hidden test/);

      const out = rawRun(dir, `${d.broken}\n${PROBES[d.id].code}\n`);
      for (const f of PROBES[d.id].fragments) expect(out, `${d.id} broken output`).toContain(f);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 240_000);
});
