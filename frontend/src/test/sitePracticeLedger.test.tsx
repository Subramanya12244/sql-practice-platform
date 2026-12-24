// Phase 4B (agent Q): the verdict words (ROWS MATCH 5/5), difficulty steps, typed result headers, and the ledger result panel
// (NULL glyph, (N rows) footer, verdict line with a glyph and text, never colour alone).
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ResultsPanel } from "../components/ResultsPanel";
import { ToastProvider } from "../components/Toast";
import { columnGlyph, difficultyStep, pyVerdictText, verdictText } from "../site/components/practice-motion/logic";

describe("verdict words", () => {
  it("a pass reads ROWS MATCH n/n with the expected count", () => {
    expect(verdictText({ correct: true, expected_row_count: 5, your_row_count: 5 })).toEqual({ kind: "match", text: "ROWS MATCH 5/5" });
    expect(verdictText({ correct: true, your_row_count: 3 }).text).toBe("ROWS MATCH 3/3");
    expect(verdictText({ correct: true }).text).toBe("ROWS MATCH");
  });
  it("a miss reads ROWS DIFFER found/expected, never a pass-looking fraction for a reordered result", () => {
    expect(verdictText({ correct: false, expected_row_count: 5, diff: { missingCount: 2, extraCount: 1 } })).toEqual({ kind: "differ", text: "ROWS DIFFER 3/5" });
    expect(verdictText({ correct: false, expected_row_count: 2, diff: { missingCount: 9, extraCount: 0 } }).text).toBe("ROWS DIFFER 0/2");
    expect(verdictText({ correct: false, expected_row_count: 5, diff: { missingCount: 0, extraCount: 0 } }).text).toBe("ROW ORDER OR COLUMNS DIFFER");
    expect(verdictText({ correct: false, hidden_failed: true }).text).toBe("ROWS DIFFER ON HIDDEN DATA");
    expect(verdictText({ correct: false }).text).toBe("ROWS DIFFER");
  });
  it("python: TESTS PASS 5/5, TESTS FAIL 3/5, and a sane word without counts", () => {
    expect(pyVerdictText(5, 5)).toEqual({ kind: "match", text: "TESTS PASS 5/5" });
    expect(pyVerdictText(3, 5)).toEqual({ kind: "differ", text: "TESTS FAIL 3/5" });
    expect(pyVerdictText(0, 0, true).kind).toBe("match");
    expect(pyVerdictText(0, 0, false)).toEqual({ kind: "differ", text: "NO TESTS PASSED" });
  });
});

describe("difficulty and column glyphs", () => {
  it("three steps", () => {
    expect(["Easy", "Medium", "Hard", "Advanced", "Expert", "?"].map(difficultyStep)).toEqual([1, 2, 3, 3, 3, 1]);
  });
  it("types are read from the first non-null value", () => {
    const rows = [[null, null, null, null], [7, "ann", "2026-01-31", true]];
    expect([0, 1, 2, 3].map((c) => columnGlyph(rows, c).glyph)).toEqual(["#", "Aa", "dt", "T/F"]);
    expect(columnGlyph([[null]], 0).glyph).toBe("");
  });
});

const wrap = (ui: React.ReactElement) => render(<MemoryRouter><ToastProvider>{ui}</ToastProvider></MemoryRouter>);
const result = { success: true, execution_time_ms: 4, row_count: 3, columns: ["id", "name"], rows: [[1, "a"], [2, null], [3, "c"]], message: "ok" };
const tab = { id: "1", title: "Result 1", sql: "select", scope: "all" as const, result };

describe("ResultsPanel in the ledger register", () => {
  it("renders NULL as the glyph (read as null) and ends the table with (N rows)", () => {
    wrap(<ResultsPanel tabs={[tab]} activeTabId="1" onSelectTab={() => {}} onCloseTab={() => {}} />);
    expect(screen.getByRole("img", { name: "null" })).toHaveTextContent("∅");
    expect(screen.getByTestId("row-count")).toHaveTextContent("(3 rows)");
    expect(screen.getByText("#", { selector: "th" })).toBeInTheDocument(); // the index column keeps its exact header
  });
  it("numeric columns are right aligned with tabular digits and text columns stay left (a column of figures reads down)", () => {
    const nums = { ...tab, result: { ...result, rows: [[10, "a"], [20, null], [30, "c"]] } };
    wrap(<ResultsPanel tabs={[nums]} activeTabId="1" onSelectTab={() => {}} onCloseTab={() => {}} />);
    const th = (name: string) => screen.getByRole("columnheader", { name: new RegExp(name) });
    expect(th("id")).toHaveClass("text-right");
    expect(th("name")).not.toHaveClass("text-right");
    expect(screen.getByText("20", { selector: "td" })).toHaveClass("text-right", "tabular-nums");
    expect(screen.getByText("c", { selector: "td" })).not.toHaveClass("text-right");
  });
  it("a column of numeric strings (Postgres numeric) is right aligned too; a mixed column is not", () => {
    const strs = { ...tab, result: { ...result, columns: ["price", "mix"], rows: [["18.00", "7"], ["9.5", "x"]] } };
    wrap(<ResultsPanel tabs={[strs]} activeTabId="1" onSelectTab={() => {}} onCloseTab={() => {}} />);
    expect(screen.getByRole("columnheader", { name: /price/ })).toHaveClass("text-right");
    expect(screen.getByRole("columnheader", { name: /mix/ })).not.toHaveClass("text-right");
  });
  it("before anything ran there is no (0 rows) count (audit fix Dec 23: it showed on clicking into the editor)", () => {
    wrap(<ResultsPanel tabs={[]} activeTabId={null} onSelectTab={() => {}} onCloseTab={() => {}} />);
    expect(screen.queryByTestId("row-count")).toBeNull();
    expect(screen.getByText("Run a query to see results here.")).toBeInTheDocument();
  });
  it("a correct submit shows ROWS MATCH with the old message; a miss shows ROWS DIFFER 3/5 and the feedback", () => {
    const { unmount } = wrap(<ResultsPanel tabs={[]} activeTabId={null} onSelectTab={() => {}} onCloseTab={() => {}} submitResult={{ correct: true, message: "Correct! Your query produces the expected result.", feedback: [], level_changed: false, expected_row_count: 5, your_row_count: 5, execution_time_ms: 2 }} />);
    const v = screen.getByTestId("verdict");
    expect(within(v).getByText("ROWS MATCH 5/5")).toBeInTheDocument();
    expect(screen.getByText(/Correct!/)).toBeInTheDocument();
    unmount();
    wrap(<ResultsPanel tabs={[]} activeTabId={null} onSelectTab={() => {}} onCloseTab={() => {}} submitResult={{ correct: false, message: "No match.", feedback: ["Your query returned: 7 rows"], level_changed: false, expected_row_count: 5, diff: { columns: ["a"], missing: [], extra: [], missingCount: 2, extraCount: 4 } }} />);
    expect(screen.getByText("ROWS DIFFER 3/5")).toBeInTheDocument();
    expect(screen.getByText("Your query returned: 7 rows")).toBeInTheDocument();
  });
});
