/**
 * SQL Debug Studio mismatch report (lib/debug/resultMismatch.ts): categories from the grader's real diagnosis
 * (lib/resultCompare.ts diagnoseResults on result sets written here), progressive hints 1–4, and the privacy rules: hidden test
 * rows and counts are never surfaced, and no hint contains a query.
 */
import { describe, expect, it } from "vitest";
import { diagnoseResults, rowDiff } from "../site/lib/resultCompare";
import { buildMismatchReport, hintsUpTo } from "../site/lib/debug/resultMismatch";
import type { SubmitResult } from "../types";

const COLS = ["customer", "orders"];

/** A failed SubmitResult built the way the grader builds it: counts, rowDiff sample and diagnoseResults. */
function graded(userCols: string[], user: unknown[][], expCols: string[], expected: unknown[][], extra: Partial<SubmitResult> = {}): SubmitResult {
  const d = userCols.length === expCols.length ? rowDiff(user, expected) : null;
  const diagnosis = diagnoseResults(userCols, user, expCols, expected);
  return {
    correct: false,
    message: "Your query runs successfully, but the result does not match the expected result.",
    feedback: diagnosis.map((x) => x.message),
    level_changed: false,
    your_row_count: user.length,
    expected_row_count: expected.length,
    diff: d ? { columns: expCols, missing: d.missing, extra: d.extra, missingCount: d.missingCount, extraCount: d.extraCount } : null,
    diagnosis,
    ...extra,
  };
}

const QUERY_LIKE = /\bSELECT\b[\s\S]*\bFROM\b/i;
const noQueries = (texts: string[]) => texts.forEach((t) => expect(t).not.toMatch(QUERY_LIKE));

describe("categories and progressive hints", () => {
  it("a correct submission gives an empty report", () => {
    const r = buildMismatchReport({ result: { correct: true, message: "Correct!", feedback: [], level_changed: false } });
    expect(r.correct).toBe(true);
    expect(r.hints).toEqual([]);
  });

  it("unmatched rows (INNER JOIN dropping rows): locate, explain, inspect the JOIN checkpoint, name the join type", () => {
    const expected = [["Alfreds", 3], ["Bob", 0], ["Carla", 2]];
    const user = [["Alfreds", 3], ["Carla", 2]];
    const r = buildMismatchReport({ result: graded(COLS, user, COLS, expected) });
    expect(r.primary).toBe("unmatched-rows");
    expect(r.hints.map((h) => h.level)).toEqual([1, 2, 3, 4]);
    expect(r.hints[0].text).toBe("Your query returned 2 rows; the expected result has 3. 1 expected row is missing from yours.");
    expect(r.hints[1].text).toMatch(/INNER JOIN drops/);
    expect(r.hints[2].text).toMatch(/JOIN checkpoint/);
    expect(r.hints[3].text).toMatch(/join type/);
    expect(r.counts).toEqual({ yours: 2, expected: 3, missing: 1, extra: 0 });
    expect(r.sample?.missing).toEqual([["Bob", 0]]);
    expect(hintsUpTo(r, 2).map((h) => h.level)).toEqual([1, 2]);
    noQueries(r.hints.map((h) => h.text));
  });

  it("missing rows, extra rows and duplicates", () => {
    const expected = [["A", 1], ["B", 2], ["C", 3]];
    expect(buildMismatchReport({ result: graded(COLS, [["A", 1], ["B", 2]], COLS, expected) }).primary).toBe("missing-rows");
    const extra = buildMismatchReport({ result: graded(COLS, [...expected, ["D", 4]], COLS, expected) });
    expect(extra.primary).toBe("extra-rows");
    expect(extra.hints[2].text).toMatch(/WHERE checkpoint/);
    const dup = buildMismatchReport({ result: graded(COLS, [...expected, ["A", 1]], COLS, expected) });
    expect(dup.primary).toBe("duplicates");
    expect(dup.hints[2].text).toMatch(/matched pairs with left rows/);
  });

  it("column names, order and count (from the column lists when given)", () => {
    const rows = [["A", 1]];
    expect(buildMismatchReport({ result: graded(["orders", "customer"], [[1, "A"]], COLS, rows), userColumns: ["orders", "customer"], expectedColumns: COLS }).primary).toBe("column-order");
    const named = buildMismatchReport({ result: graded(["name", "n"], rows, COLS, rows), userColumns: ["name", "n"], expectedColumns: COLS });
    expect(named.primary).toBe("column-names");
    expect(named.hints[0].text).toMatch(/you return 2 \(name, n\)/);
    expect(buildMismatchReport({ result: graded(["customer"], [["A"]], COLS, rows) }).primary).toBe("column-count");
  });

  it("types, NULL vs 0 and rounding (relabelled when the rules tolerate rounding)", () => {
    expect(buildMismatchReport({ result: graded(COLS, [["A", "01"]], COLS, [["A", 1]]) }).primary).toBe("types");
    const nz = graded(COLS, [["A", null], ["B", 2], ["C", 5]], COLS, [["A", 0], ["B", 2], ["C", 7]]);
    expect(buildMismatchReport({ result: nz }).categories).toContain("null-vs-zero");
    const round = graded(["c", "avg"], [["A", 1.33]], ["c", "avg"], [["A", 1.333333]]);
    expect(buildMismatchReport({ result: round }).primary).toBe("rounding");
    expect(buildMismatchReport({ result: round, roundingTolerated: true }).primary).toBe("wrong-values");
  });

  it("ordering is reported only when the exercise requires an order", () => {
    const res = graded(COLS, [["B", 2], ["A", 1]], COLS, [["A", 1], ["B", 2]]);
    expect(res.diagnosis?.[0].kind).toBe("order");
    expect(buildMismatchReport({ result: res, orderRequired: true }).primary).toBe("ordering");
    expect(buildMismatchReport({ result: res, orderRequired: false }).categories).not.toContain("ordering");
  });
});

describe("hidden tests", () => {
  it("never surfaces hidden row values or counts, even when a diff and diagnosis built from them are passed", () => {
    const secret = [["SECRET_CUSTOMER_9431", 777777]];
    const res = graded(COLS, [["Visible", 1]], COLS, secret, { hidden_failed: true, your_row_count: 41, expected_row_count: 42 });
    const r = buildMismatchReport({ result: res, userColumns: COLS, expectedColumns: COLS });
    const text = JSON.stringify(r);
    expect(text).not.toContain("SECRET_CUSTOMER_9431");
    expect(text).not.toContain("777777");
    expect(text).not.toMatch(/\b4[12]\b/);
    expect(r.hidden).toBe(true);
    expect(r.primary).toBe("hidden-data");
    expect(r.sample).toBeNull();
    expect(r.counts).toEqual({ yours: null, expected: null, missing: null, extra: null });
    expect(r.hints).toHaveLength(4);
    expect(r.hints[0].text).toMatch(/rows are not shown/);
    noQueries(r.hints.map((h) => h.text));
  });
});
