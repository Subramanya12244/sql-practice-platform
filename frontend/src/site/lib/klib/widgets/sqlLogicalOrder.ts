/**
 * sql-logical-order: a real query evaluated clause by clause in PostgreSQL's logical order
 * (WITH → FROM → WHERE → GROUP BY → HAVING → SELECT (windows) → DISTINCT → ORDER BY → LIMIT).
 * Pure TS over a 9-row table. Each step that shows a row set carries `verify` (an equivalent SQL query and the rows this
 * simulation computed) so src/test/klibWidgetsSql.test.ts can check it against PGlite.
 */
import type { Cell, Scenario, SimTable, WidgetStep } from "./core";

export interface Employee { id: number; name: string; dept: string; salary: number; active: boolean }

export const EMPLOYEES: Employee[] = [
  { id: 1, name: "Ana", dept: "Eng", salary: 5200, active: true },
  { id: 2, name: "Ben", dept: "Eng", salary: 4800, active: true },
  { id: 3, name: "Chen", dept: "Sales", salary: 3900, active: true },
  { id: 4, name: "Dia", dept: "Sales", salary: 4100, active: false },
  { id: 5, name: "Eli", dept: "Ops", salary: 3500, active: true },
  { id: 6, name: "Fay", dept: "Eng", salary: 6000, active: false },
  { id: 7, name: "Gus", dept: "Sales", salary: 4300, active: true },
  { id: 8, name: "Hana", dept: "Ops", salary: 3700, active: true },
  { id: 9, name: "Ivo", dept: "HR", salary: 4000, active: true },
];

export const EMPLOYEES_SETUP = `CREATE TABLE employees (id int PRIMARY KEY, name text NOT NULL, dept text NOT NULL, salary int NOT NULL, active boolean NOT NULL);
INSERT INTO employees VALUES
${EMPLOYEES.map((e) => `  (${e.id}, '${e.name}', '${e.dept}', ${e.salary}, ${e.active})`).join(",\n")};`;

/** Clauses in logical evaluation order (the strip). */
export const CLAUSES = ["WITH", "FROM", "WHERE", "GROUP BY", "HAVING", "SELECT", "DISTINCT", "ORDER BY", "LIMIT"] as const;
export type Clause = (typeof CLAUSES)[number];

export interface LogicalStep extends WidgetStep {
  /** Index into CLAUSES, or -1 for the overview step. */
  clause: number;
  /** 1-based lines of the scenario SQL to highlight. */
  lines: number[];
  table?: SimTable;
  /** Equivalent query + the rows this step keeps, checked against PGlite. */
  verify?: { sql: string; rows: Cell[][] };
}

export interface LogicalScenario extends Scenario<LogicalStep> { sql: string; /** Clauses this query uses (others are shown as skipped). */ uses: Clause[] }

const EMP_COLS = ["id", "name", "dept", "salary", "active"];
const empCells = (e: Employee): Cell[] => [e.id, e.name, e.dept, e.salary, e.active];
const ci = (c: Clause) => CLAUSES.indexOf(c);
const byId = (a: Employee, b: Employee) => a.id - b.id;

function overview(uses: Clause[]): LogicalStep {
  const written = ["SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "LIMIT"].filter((c) => uses.includes(c as Clause) || c === "SELECT");
  const logical = CLAUSES.filter((c) => uses.includes(c));
  return {
    clause: -1, lines: [], title: "Written order is not evaluation order",
    text: `You write ${written.join(", ")}${uses.includes("WITH") ? " (after WITH)" : ""}, but PostgreSQL logically evaluates ${logical.join(" → ")}. Each step below shows the rows that survive one clause. The planner may execute it differently, but the result is always as if it ran in this order.`,
  };
}

// ── Scenario 1: filter, group, aggregate, sort, limit ───────────────────
const AGG_SQL = `SELECT dept, COUNT(*) AS staff, SUM(salary) AS payroll
FROM employees
WHERE active
GROUP BY dept
HAVING COUNT(*) >= 2
ORDER BY payroll DESC
LIMIT 2;`;

function aggregateScenario(): LogicalScenario {
  const uses: Clause[] = ["FROM", "WHERE", "GROUP BY", "HAVING", "SELECT", "ORDER BY", "LIMIT"];
  const all = [...EMPLOYEES].sort(byId);
  const kept = all.filter((e) => e.active);
  const groups = new Map<string, Employee[]>();
  for (const e of kept) groups.set(e.dept, [...(groups.get(e.dept) ?? []), e]);
  const g = [...groups.entries()].map(([dept, members]) => ({ dept, members, staff: members.length, payroll: members.reduce((s, m) => s + m.salary, 0) }));
  const having = g.filter((x) => x.staff >= 2);
  const sorted = [...having].sort((a, b) => b.payroll - a.payroll);
  const limited = sorted.slice(0, 2);
  const groupRows = (keep: (x: (typeof g)[number]) => boolean) => g.map((x) => ({ cells: [x.dept, x.members.map((m) => m.name).join(", "), x.staff, x.payroll] as Cell[], tone: keep(x) ? undefined : ("bad" as const), status: keep(x) ? "kept" : "removed: COUNT(*) = 1, not >= 2", dim: false }));
  const out = (x: (typeof g)[number]): Cell[] => [x.dept, x.staff, x.payroll];
  const OUT_COLS = ["dept", "staff", "payroll"];
  const steps: LogicalStep[] = [
    overview(uses),
    {
      clause: ci("FROM"), lines: [2], title: `FROM employees reads all ${all.length} rows`,
      text: "FROM runs first and produces the working set: every row of employees. Nothing is filtered, grouped or computed yet.",
      table: { caption: `Working set after FROM (${all.length} rows)`, columns: EMP_COLS, rows: all.map((e) => ({ cells: empCells(e) })) },
      verify: { sql: "SELECT id, name, dept, salary, active FROM employees ORDER BY id", rows: all.map(empCells) },
    },
    {
      clause: ci("WHERE"), lines: [3], title: `WHERE active keeps ${kept.length} of ${all.length} rows`,
      text: `WHERE tests each row on its own. ${all.filter((e) => !e.active).map((e) => e.name).join(" and ")} have active = false, so they are removed before any grouping. WHERE cannot use payroll: that alias does not exist until SELECT.`,
      table: { caption: "Rows tested by WHERE active", columns: EMP_COLS, rows: all.map((e) => ({ cells: empCells(e), tone: e.active ? "ok" : "bad", status: e.active ? "kept" : "removed: active is false" })) },
      verify: { sql: "SELECT id, name, dept, salary, active FROM employees WHERE active ORDER BY id", rows: kept.map(empCells) },
    },
    {
      clause: ci("GROUP BY"), lines: [4], title: `GROUP BY dept forms ${g.length} groups`,
      text: `Rows with the same dept fall into one group: ${g.map((x) => `${x.dept} (${x.members.map((m) => m.name).join(", ")})`).join("; ")}. From now on the query works with groups, so aggregates like COUNT(*) and SUM(salary) can be computed per group.`,
      table: { caption: "Groups (one row per dept)", columns: ["dept", "rows in group", "COUNT(*)", "SUM(salary)"], rows: g.map((x) => ({ cells: [x.dept, x.members.map((m) => m.name).join(", "), x.staff, x.payroll] })) },
      verify: { sql: "SELECT dept, string_agg(name, ', ' ORDER BY id), COUNT(*), SUM(salary) FROM employees WHERE active GROUP BY dept ORDER BY min(id)", rows: g.map((x) => [x.dept, x.members.map((m) => m.name).join(", "), x.staff, x.payroll]) },
    },
    {
      clause: ci("HAVING"), lines: [5], title: `HAVING COUNT(*) >= 2 keeps ${having.length} of ${g.length} groups`,
      text: `HAVING filters groups, not rows, so it can use aggregates. ${g.filter((x) => x.staff < 2).map((x) => x.dept).join(", ")} has only one active person and is removed.`,
      table: { caption: "Groups tested by HAVING", columns: ["dept", "rows in group", "COUNT(*)", "SUM(salary)"], rows: groupRows((x) => x.staff >= 2).map((r) => ({ ...r, tone: r.tone ?? ("ok" as const) })) },
      verify: { sql: "SELECT dept FROM employees WHERE active GROUP BY dept HAVING COUNT(*) >= 2 ORDER BY min(id)", rows: having.map((x) => [x.dept]) },
    },
    {
      clause: ci("SELECT"), lines: [1], title: "SELECT computes the output columns",
      text: "Only now are the select-list expressions evaluated, one output row per remaining group, and the aliases staff and payroll come into existence. That is why ORDER BY (next) may use payroll but WHERE could not.",
      table: { caption: "Rows after SELECT", columns: OUT_COLS, rows: having.map((x) => ({ cells: out(x), hot: [1, 2] })) },
    },
    {
      clause: ci("ORDER BY"), lines: [6], title: "ORDER BY payroll DESC sorts the groups",
      text: `Sorting happens after SELECT, so the alias payroll is available. Largest payroll first: ${sorted.map((x) => `${x.dept} ${x.payroll}`).join(", ")}.`,
      table: { caption: "Rows after ORDER BY", columns: OUT_COLS, rows: sorted.map((x) => ({ cells: out(x) })) },
    },
    {
      clause: ci("LIMIT"), lines: [7], title: `LIMIT 2 returns the first ${limited.length} rows`,
      text: `LIMIT is applied last, to the sorted rows. ${sorted.slice(2).map((x) => x.dept).join(", ")} is cut off. Without ORDER BY, which rows LIMIT keeps would not be defined.`,
      table: { caption: "Final result", columns: OUT_COLS, rows: sorted.map((x, i) => ({ cells: out(x), tone: i < 2 ? ("ok" as const) : ("bad" as const), status: i < 2 ? "returned" : "cut by LIMIT 2" })) },
      verify: { sql: AGG_SQL, rows: limited.map(out) },
    },
  ];
  return { id: "aggregate", label: "Filter, group, sort", blurb: "WHERE, GROUP BY, HAVING, ORDER BY and LIMIT in one query.", sql: AGG_SQL, uses, steps };
}

// ── Scenario 2: a CTE, DISTINCT and ORDER BY ────────────────────────────
const CTE_SQL = `WITH active_staff AS (
  SELECT name, dept, salary FROM employees WHERE active
)
SELECT DISTINCT dept
FROM active_staff
WHERE salary > 4000
ORDER BY dept;`;

function cteScenario(): LogicalScenario {
  const uses: Clause[] = ["WITH", "FROM", "WHERE", "SELECT", "DISTINCT", "ORDER BY"];
  const cte = [...EMPLOYEES].sort(byId).filter((e) => e.active);
  const cteCells = (e: Employee): Cell[] => [e.name, e.dept, e.salary];
  const where = cte.filter((e) => e.salary > 4000);
  const selected = where.map((e) => e.dept);
  const distinct = [...new Set(selected)];
  const ordered = [...distinct].sort();
  const steps: LogicalStep[] = [
    overview(uses),
    {
      clause: ci("WITH"), lines: [1, 2, 3], title: `WITH builds active_staff (${cte.length} rows)`,
      text: "The CTE's own query (FROM employees WHERE active, then SELECT name, dept, salary) is logically evaluated first and its result gets the name active_staff for the rest of the statement. PostgreSQL may inline it into the main query, but the result is the same.",
      table: { caption: `active_staff (${cte.length} rows)`, columns: ["name", "dept", "salary"], rows: cte.map((e) => ({ cells: cteCells(e) })) },
      verify: { sql: "SELECT name, dept, salary FROM employees WHERE active ORDER BY id", rows: cte.map(cteCells) },
    },
    {
      clause: ci("FROM"), lines: [5], title: "FROM active_staff reads the CTE",
      text: "The main query's FROM reads the CTE exactly like a table. Its working set is the 7 rows above.",
      table: { caption: "Working set after FROM", columns: ["name", "dept", "salary"], rows: cte.map((e) => ({ cells: cteCells(e) })) },
    },
    {
      clause: ci("WHERE"), lines: [6], title: `WHERE salary > 4000 keeps ${where.length} rows`,
      text: `Each row is tested on its own. ${cte.filter((e) => e.salary <= 4000).map((e) => `${e.name} (${e.salary})`).join(", ")} fail; Ivo's 4000 is not greater than 4000.`,
      table: { caption: "Rows tested by WHERE", columns: ["name", "dept", "salary"], rows: cte.map((e) => ({ cells: cteCells(e), tone: e.salary > 4000 ? "ok" : "bad", status: e.salary > 4000 ? "kept" : "removed: salary <= 4000" })) },
      verify: { sql: "WITH active_staff AS (SELECT id, name, dept, salary FROM employees WHERE active) SELECT name, dept, salary FROM active_staff WHERE salary > 4000 ORDER BY id", rows: where.map(cteCells) },
    },
    {
      clause: ci("SELECT"), lines: [4], title: "SELECT dept projects one column",
      text: `SELECT keeps only dept for each remaining row: ${selected.join(", ")}. Duplicates are still there.`,
      table: { caption: "Rows after SELECT", columns: ["dept"], rows: selected.map((d) => ({ cells: [d] })) },
    },
    {
      clause: ci("DISTINCT"), lines: [4], title: `DISTINCT removes duplicates (${selected.length} → ${distinct.length})`,
      text: "DISTINCT runs after SELECT, on the output columns, so two Eng rows become one.",
      table: { caption: "Rows after DISTINCT", columns: ["dept"], rows: selected.map((d, i) => ({ cells: [d], tone: selected.indexOf(d) === i ? ("ok" as const) : ("bad" as const), status: selected.indexOf(d) === i ? "kept" : "duplicate removed" })) },
    },
    {
      clause: ci("ORDER BY"), lines: [7], title: "ORDER BY dept sorts the result",
      text: `Final result, sorted alphabetically: ${ordered.join(", ")}. With DISTINCT, ORDER BY may only use columns that appear in the select list.`,
      table: { caption: "Final result", columns: ["dept"], rows: ordered.map((d) => ({ cells: [d], tone: "ok" as const, status: "returned" })) },
      verify: { sql: CTE_SQL, rows: ordered.map((d) => [d]) },
    },
  ];
  return { id: "cte", label: "CTE and DISTINCT", blurb: "A WITH query is evaluated first, then the main query reads it like a table.", sql: CTE_SQL, uses, steps };
}

// ── Scenario 3: a window function sees only rows WHERE kept ─────────────
const WIN_SQL = `SELECT name, salary,
       RANK() OVER (ORDER BY salary DESC) AS pay_rank
FROM employees
WHERE active
ORDER BY pay_rank
LIMIT 3;`;

function windowScenario(): LogicalScenario {
  const uses: Clause[] = ["FROM", "WHERE", "SELECT", "ORDER BY", "LIMIT"];
  const all = [...EMPLOYEES].sort(byId);
  const kept = all.filter((e) => e.active);
  const rank = (e: Employee) => 1 + kept.filter((o) => o.salary > e.salary).length;
  const sel = kept.map((e) => ({ e, r: rank(e) }));
  const sorted = [...sel].sort((a, b) => a.r - b.r || a.e.id - b.e.id);
  const top = sorted.slice(0, 3);
  const cells = (x: { e: Employee; r: number }): Cell[] => [x.e.name, x.e.salary, x.r];
  const fay = all.find((e) => !e.active && e.salary === Math.max(...all.map((o) => o.salary)));
  const steps: LogicalStep[] = [
    overview(uses),
    {
      clause: ci("FROM"), lines: [3], title: `FROM employees reads all ${all.length} rows`,
      text: "The working set starts with every employee.",
      table: { caption: "Working set after FROM", columns: EMP_COLS, rows: all.map((e) => ({ cells: empCells(e) })) },
    },
    {
      clause: ci("WHERE"), lines: [4], title: `WHERE active keeps ${kept.length} rows`,
      text: `Inactive rows are removed now, before any window function runs.${fay ? ` ${fay.name} has the highest salary (${fay.salary}) but will never be ranked.` : ""}`,
      table: { caption: "Rows tested by WHERE active", columns: EMP_COLS, rows: all.map((e) => ({ cells: empCells(e), tone: e.active ? "ok" : "bad", status: e.active ? "kept" : "removed: active is false" })) },
      verify: { sql: "SELECT id, name, dept, salary, active FROM employees WHERE active ORDER BY id", rows: kept.map(empCells) },
    },
    {
      clause: ci("SELECT"), lines: [1, 2], title: "SELECT evaluates RANK() over the surviving rows",
      text: "Window functions are computed during SELECT, after WHERE, GROUP BY and HAVING. RANK() orders the 7 kept rows by salary and numbers them. Because it runs after WHERE, you cannot filter on pay_rank in WHERE; wrap the query in a CTE or subquery instead.",
      table: { caption: "Rows after SELECT (window computed)", columns: ["name", "salary", "pay_rank"], rows: sel.map((x) => ({ cells: cells(x), hot: [2] })) },
      verify: { sql: "SELECT name, salary, RANK() OVER (ORDER BY salary DESC) AS pay_rank FROM employees WHERE active ORDER BY id", rows: sel.map(cells) },
    },
    {
      clause: ci("ORDER BY"), lines: [5], title: "ORDER BY pay_rank sorts by the window result",
      text: "ORDER BY runs after SELECT, so it can sort by the window column.",
      table: { caption: "Rows after ORDER BY", columns: ["name", "salary", "pay_rank"], rows: sorted.map((x) => ({ cells: cells(x) })) },
    },
    {
      clause: ci("LIMIT"), lines: [6], title: "LIMIT 3 keeps the top three",
      text: `The final result is ${top.map((x) => x.e.name).join(", ")}. LIMIT runs last, after the ranking and the sort.`,
      table: { caption: "Final result", columns: ["name", "salary", "pay_rank"], rows: sorted.map((x, i) => ({ cells: cells(x), tone: i < 3 ? ("ok" as const) : ("bad" as const), status: i < 3 ? "returned" : "cut by LIMIT 3" })) },
      verify: { sql: WIN_SQL, rows: top.map(cells) },
    },
  ];
  return { id: "window", label: "Window function", blurb: "Where a window function is computed, and why WHERE cannot filter on it.", sql: WIN_SQL, uses, steps };
}

export const LOGICAL_SCENARIOS: LogicalScenario[] = [aggregateScenario(), cteScenario(), windowScenario()];
