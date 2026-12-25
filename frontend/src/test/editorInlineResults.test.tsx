/**
 * InlineResults (src/site/components/editorTools/InlineResults.tsx): states, NULL chip styling, bounded rows and columns, Copy (TSV)
 * and Export CSV content, reserved height, and the TSV/CSV helpers (lib/testExplorer/tableExport.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import InlineResults, { MAX_COLS, firstErrorLine, rowCountText } from "../site/components/editorTools/InlineResults";
import { cellText, toCsv, toTsv } from "../site/lib/testExplorer/tableExport";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const columns = [{ name: "id", type: "int4" }, { name: "name", type: "text" }, { name: "note", type: null }];
const rows = Array.from({ length: 12 }, (_, i) => [i + 1, `n${i + 1}`, i % 2 ? null : "a\tb"]);

describe("helpers", () => {
  it("TSV and CSV: NULL is empty, tabs/newlines cleaned in TSV, RFC 4180 quoting in CSV", () => {
    expect(toTsv(["a", "b"], [[1, null], ["x\ty", "l1\nl2"]])).toBe("a\tb\n1\t\nx y\tl1 l2");
    expect(toCsv(["a", "b"], [[1, null], ['say "hi"', "x,y"], ["l1\nl2", true]])).toBe('a,b\r\n1,\r\n"say ""hi""","x,y"\r\n"l1\nl2",true');
    expect(cellText({ k: 1 })).toBe('{"k":1}');
    expect(cellText(new Date("2026-01-02T03:04:05Z"))).toBe("2026-01-02T03:04:05.000Z");
  });
  it("row count text: exact vs preview", () => {
    expect(rowCountText(1204, 5)).toBe(`${(1204).toLocaleString()} rows`);
    expect(rowCountText(1, 1)).toBe("1 row");
    expect(rowCountText(null, 200)).toBe("at least 200 rows (preview)");
  });
  it("first error line, bounded", () => {
    expect(firstErrorLine('ERROR: column "x" does not exist\nLINE 1: select x')).toBe('ERROR: column "x" does not exist');
    expect(firstErrorLine("e".repeat(500)).length).toBe(240);
  });
});

describe("InlineResults", () => {
  it("empty state before any run, with the height reserved", () => {
    render(<InlineResults columns={[]} rows={[]} rowCount={null} />);
    const strip = screen.getByTestId("inline-results");
    expect(strip.className).toContain("h-[12.5rem]");
    expect(screen.getByRole("status").textContent).toBe("No results yet.");
    expect(screen.getByText("Run a query to see the first rows here.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows count, duration, column chips with types and at most 5 rows; NULL as a chip", () => {
    render(<InlineResults columns={columns} rows={rows} rowCount={12} elapsedMs={8.4} onExpand={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("12 rows · 8 ms · first 5 shown");
    const chips = within(screen.getByRole("list", { name: "Columns" })).getAllByRole("listitem");
    expect(chips.map((c) => c.textContent)).toEqual(["idint4", "nametext", "note"]);
    const table = screen.getByTestId("inline-results-table");
    expect(within(table).getAllByRole("row")).toHaveLength(1 + 5);
    const nulls = within(table).getAllByText("NULL");
    expect(nulls).toHaveLength(2);
    expect(nulls[0].className).toContain("italic");
    expect(nulls[0].className).toContain("text-ink-faint");
  });

  it("preview count when the total is unknown, and a bounded previewRows", () => {
    render(<InlineResults columns={columns} rows={rows} rowCount={null} previewRows={99} />);
    expect(screen.getByRole("status").textContent).toBe("at least 12 rows (preview)");
    expect(within(screen.getByTestId("inline-results-table")).getAllByRole("row")).toHaveLength(1 + 12);
  });

  it("bounds columns and cuts long values with the full text in title", () => {
    const many = Array.from({ length: MAX_COLS + 7 }, (_, i) => ({ name: `c${i}` }));
    const long = "x".repeat(300);
    render(<InlineResults columns={many} rows={[many.map(() => long)]} rowCount={1} />);
    expect(screen.getByText("+7 more")).toBeTruthy();
    const table = screen.getByTestId("inline-results-table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(MAX_COLS);
    const cell = within(table).getAllByTitle(long)[0];
    expect(cell.textContent?.length).toBe(80);
  });

  it("error state shows the first line only", () => {
    render(<InlineResults columns={columns} rows={rows} rowCount={12} error={'ERROR: relation "t" does not exist\nLINE 1: select * from t'} onExpand={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("The query failed.");
    const err = screen.getByTestId("inline-results-error");
    expect(err.textContent).toBe('ERROR: relation "t" does not exist');
    expect(screen.queryByTestId("inline-results-table")).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Open full results/ })).toBeTruthy();
  });

  it("no rows and loading states", () => {
    const { rerender } = render(<InlineResults columns={columns} rows={[]} rowCount={0} />);
    expect(screen.getByText("The query returned no rows.")).toBeTruthy();
    rerender(<InlineResults columns={columns} rows={rows} rowCount={12} loading />);
    expect(screen.getByRole("status").textContent).toBe("Running…");
    expect(screen.getByTestId("inline-results").getAttribute("aria-busy")).toBe("true");
  });

  it("Copy writes TSV of the preview rows and announces it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<InlineResults columns={columns} rows={rows} rowCount={12} />);
    fireEvent.click(screen.getByRole("button", { name: /Copy 5 preview rows/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(toTsv(["id", "name", "note"], rows.slice(0, 5)));
    expect((writeText.mock.calls[0] as unknown as string[])[0].split("\n")).toHaveLength(6);
    await waitFor(() => expect(screen.getByText(/Copied 5 rows/)).toBeTruthy());
  });

  it("Export CSV downloads the preview rows", async () => {
    const blobs: Blob[] = [];
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b: Blob) => { blobs.push(b); return "blob:x"; };
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<InlineResults columns={columns} rows={rows} rowCount={12} fileName="q7" />);
    fireEvent.click(screen.getByRole("button", { name: /Export 5 preview rows as CSV/ }));
    expect(click).toHaveBeenCalledTimes(1);
    const text = await new Promise<string>((resolve) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result)); fr.readAsText(blobs[0]); });
    expect(text).toBe(toCsv(["id", "name", "note"], rows.slice(0, 5)));
  });

  it("Open full results calls onExpand and every control is a keyboard-reachable button", () => {
    const onExpand = vi.fn();
    render(<InlineResults columns={columns} rows={rows} rowCount={12} onExpand={onExpand} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.tagName)).toEqual(["BUTTON", "BUTTON", "BUTTON"]);
    fireEvent.click(screen.getByRole("button", { name: /Open full results/ }));
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: "Preview rows" }).getAttribute("tabindex")).toBe("0");
  });
});
