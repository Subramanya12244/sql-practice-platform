// Audit C-02: the Coach under the results is never empty after a failed submit. Wrong columns and a hidden-test failure have no row
// diff and no PostgreSQL error, so before this the Coach showed nothing for them.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { SubmitResult } from "../types";

vi.mock("../site/components/CodeEditor", () => ({ default: () => null }));
import { Coach } from "../site/components/PracticePanel";

(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView ??= () => {};
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
afterEach(cleanup);

const base: SubmitResult = { correct: false, message: "Your query runs successfully, but the result does not match the expected result.", feedback: [], level_changed: false };
const show = (submit: SubmitResult) => render(<MemoryRouter><Coach submit={submit} /></MemoryRouter>);

describe("Coach after a failed submit", () => {
  it("wrong columns: says the columns differ and lists the grader's reasons", () => {
    show({ ...base, your_row_count: 1, expected_row_count: 75, diff: null, feedback: ["Missing column(s): product_id, product_name, total_revenue.", "Unexpected column(s): x."] });
    expect(screen.getByText(/Your columns differ from the expected output/)).toBeInTheDocument();
    expect(screen.getByText(/Missing column\(s\): product_id/)).toBeInTheDocument();
    expect(screen.getByText(/Unexpected column\(s\): x/)).toBeInTheDocument();
  });

  it("hidden test failed: says so and lists the reasons", () => {
    show({ ...base, message: "Matches the sample data, but fails a hidden test case.", hidden_failed: true, feedback: ["Your query gives a different result on hidden test data (new rows the reference handles).", "Check for hard-coded values (ids, dates, names), assumptions about ties, and rows that have no match in a join."] });
    expect(screen.getByText(/Fails the hidden test data/)).toBeInTheDocument();
    expect(screen.getByText(/hard-coded values/)).toBeInTheDocument();
  });

  it("a row diff still shows the samples (unchanged)", () => {
    show({ ...base, your_row_count: 2, expected_row_count: 75, feedback: ["73 expected row(s) are missing"], diff: { columns: ["a"], missing: [[1]], extra: [], missingCount: 73, extraCount: 0 } });
    expect(screen.getByText(/Expected but missing from yours/)).toBeInTheDocument();
    expect(screen.queryByText(/Your columns differ/)).toBeNull();
  });

  it("a pass shows the pass line only", () => {
    show({ ...base, correct: true, message: "ok", your_row_count: 75 });
    expect(screen.getByText(/Query passed!/)).toBeInTheDocument();
  });
});
