/**
 * sql-window-frame: a frame slides over ordered rows and SUM(amount) is computed per row. ROWS frames count physical rows;
 * RANGE frames work on ORDER BY values, so "CURRENT ROW" includes every peer (same day). Pure TS; each scenario's final
 * result carries `verify` (the scenario SQL) and every per-row step verifies the frame sum so far, checked against PGlite.
 */
import type { Cell, Scenario, SimTable, WidgetStep } from "./core";

export interface DaySale { id: number; day: number; amount: number }

/** Ordered by day, then id. Days 2 and 4 have two rows each (peers under ORDER BY day). */
export const DAY_SALES: DaySale[] = [
  { id: 1, day: 1, amount: 10 },
  { id: 2, day: 2, amount: 20 },
  { id: 3, day: 2, amount: 5 },
  { id: 4, day: 3, amount: 30 },
  { id: 5, day: 4, amount: 15 },
  { id: 6, day: 4, amount: 25 },
  { id: 7, day: 5, amount: 40 },
];

export const DAY_SALES_SETUP = `CREATE TABLE daily_sales (id int PRIMARY KEY, day int NOT NULL, amount int NOT NULL);
INSERT INTO daily_sales VALUES ${DAY_SALES.map((r) => `(${r.id}, ${r.day}, ${r.amount})`).join(", ")};`;

export interface FrameSpec { mode: "ROWS" | "RANGE"; /** null = UNBOUNDED PRECEDING */ preceding: number | null }

export interface FrameStep extends WidgetStep {
  table: SimTable;
  /** Index (in ordered rows) of the current row, or -1 for overview steps. */
  current: number;
  frame?: [number, number];
  verify?: { sql: string; rows: Cell[][] };
}
export interface FrameScenario extends Scenario<FrameStep> { sql: string; frame: FrameSpec; orderBy: string }

const sorted = [...DAY_SALES].sort((a, b) => a.day - b.day || a.id - b.id);

/** Inclusive [start, end] indexes of the frame for row i. */
export function frameBounds(f: FrameSpec, i: number, rows: DaySale[] = sorted): [number, number] {
  if (f.mode === "ROWS") return [f.preceding === null ? 0 : Math.max(0, i - f.preceding), i];
  const day = rows[i].day;
  let end = i;
  while (end + 1 < rows.length && rows[end + 1].day === day) end++;
  const start = f.preceding === null ? 0 : rows.findIndex((r) => r.day >= day - f.preceding!);
  return [start, end];
}

const frameText = (f: FrameSpec) => `${f.mode} BETWEEN ${f.preceding === null ? "UNBOUNDED" : f.preceding} PRECEDING AND CURRENT ROW`;

function build(id: string, label: string, blurb: string, f: FrameSpec): FrameScenario {
  const orderBy = f.mode === "ROWS" ? "day, id" : "day";
  const over = `OVER (ORDER BY ${orderBy}\n                   ${frameText(f)})`;
  const sql = `SELECT id, day, amount,\n       SUM(amount) ${over} AS frame_sum\nFROM daily_sales\nORDER BY day, id;`;
  const sums: (number | null)[] = sorted.map(() => null);
  const cols = ["id", "day", "amount", "frame_sum"];
  const table = (cur: number, fr?: [number, number]): SimTable => ({
    caption: `daily_sales ordered by ${orderBy}`,
    columns: cols,
    rows: sorted.map((r, i) => {
      const inFrame = fr && i >= fr[0] && i <= fr[1];
      const peer = f.mode === "RANGE" && cur >= 0 && i !== cur && sorted[i].day === sorted[cur].day;
      return {
        cells: [r.id, r.day, r.amount, sums[i] ?? "–"],
        active: i === cur,
        tone: inFrame ? ("info" as const) : undefined,
        status: i === cur ? "current row (in frame)" : inFrame ? (peer ? "peer of current row: in frame" : "in frame") : cur >= 0 ? "outside frame" : "",
        hot: i === cur ? [3] : undefined,
      };
    }),
  });
  const steps: FrameStep[] = [{
    title: `${frameText(f)}`,
    text: f.mode === "ROWS"
      ? `A ROWS frame counts physical rows around the current row. ${f.preceding === null ? "From the first row up to the current row: a running total." : `The current row and the ${f.preceding} rows before it: a moving sum of up to ${f.preceding + 1} rows.`} The ORDER BY ends with id so the row order, and therefore the result, is deterministic when days tie.`
      : `A RANGE frame works on ORDER BY values, not row counts. ${f.preceding === null ? "From the first row through the current row AND all its peers (rows with the same day). This is the default frame when a window has ORDER BY and no frame clause." : `Every row whose day is between day − ${f.preceding} and the current day, including peers.`}`,
    table: table(-1), current: -1,
  }];
  sorted.forEach((r, i) => {
    const fr = frameBounds(f, i);
    const members = sorted.slice(fr[0], fr[1] + 1);
    const sum = members.reduce((s, m) => s + m.amount, 0);
    sums[i] = sum;
    const peerNote = f.mode === "RANGE" && fr[1] > i ? ` Row ${sorted[fr[1]].id} has the same day (${r.day}), so it is a peer and is already in the frame.` : f.mode === "RANGE" && fr[1] === i && i > 0 && sorted[i - 1].day === r.day ? ` It shares day ${r.day} with row ${sorted[i - 1].id}, so both rows get the same sum.` : "";
    const sqlRows = sorted.slice(0, i + 1).map((x, j) => [x.id, sums[j]] as Cell[]);
    steps.push({
      title: `Row ${r.id} (day ${r.day}): frame = ${members.map((m) => m.amount).join(" + ")} = ${sum}`,
      text: `The frame for row ${r.id} covers rows ${members.map((m) => m.id).join(", ")}.${peerNote} SUM(amount) over the frame is ${sum}.`,
      table: table(i, fr), current: i, frame: fr,
      verify: { sql: `SELECT id, frame_sum FROM (SELECT id, day, SUM(amount) OVER (ORDER BY ${orderBy} ${frameText(f)}) AS frame_sum FROM daily_sales) t ORDER BY day, id LIMIT ${i + 1}`, rows: sqlRows },
    });
  });
  steps.push({
    title: "Result",
    text: `Every row keeps its own identity (a window does not collapse rows like GROUP BY) and gets its frame's sum: ${sorted.map((r, i) => `${r.id}→${sums[i]}`).join(", ")}.`,
    table: { caption: "Final result", columns: cols, rows: sorted.map((r, i) => ({ cells: [r.id, r.day, r.amount, sums[i]] })) },
    current: -1,
    verify: { sql, rows: sorted.map((r, i) => [r.id, r.day, r.amount, sums[i]]) },
  });
  return { id, label, blurb, sql, frame: f, orderBy, steps };
}

export const FRAME_SCENARIOS: FrameScenario[] = [
  build("rows-running", "ROWS running total", "Unbounded preceding to current row, counted in physical rows.", { mode: "ROWS", preceding: null }),
  build("range-running", "RANGE running total", "The default frame: peers with the same day are added together.", { mode: "RANGE", preceding: null }),
  build("rows-moving", "ROWS 2 PRECEDING", "A moving sum over the current row and the two rows before it.", { mode: "ROWS", preceding: 2 }),
  build("range-offset", "RANGE 1 PRECEDING", "All rows from the previous day and the current day, by value.", { mode: "RANGE", preceding: 1 }),
];
