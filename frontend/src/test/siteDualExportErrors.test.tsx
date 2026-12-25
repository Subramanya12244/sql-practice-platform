// Dual-format export dialog: an error after a finished export must be shown. Building the ZIP and saving a merged PDF part both
// run after the export has finished (phase "done"); the error message used to render only in phase "error", so a failing ZIP
// build showed nothing at all and a failing save was an unhandled rejection (production closure round, 2026-12-25).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SelItem } from "../site/lib/dual/selection";

const zipBuild = vi.fn();
const saveFile = vi.fn();

vi.mock("../site/components/dual/export/runDual", () => ({
  emptyRunState: () => ({ files: new Map(), parts: new Map(), failures: [], ms: 0 }),
  defaultDeps: async () => ({}),
  failedKeys: () => new Set<string>(),
  // A finished export: every planned entry built as a separate file, and one merged part.
  runDualExport: async (plan: { entries: { key: string }[] }, _deps: unknown, state: { files: Map<string, unknown>; parts: Map<number, unknown> }) => {
    for (const e of plan.entries) state.files.set(e.key, { key: e.key, zipPath: `${e.key}.pdf`, pages: 1, blob: new Blob(["%PDF"]) });
    state.parts.set(0, { index: 1, count: 1, filename: "dataforge-notes.pdf", keys: plan.entries.map((e) => e.key), blob: new Blob(["%PDF"]), pages: 2 });
    return state;
  },
  buildZipBlob: (...a: unknown[]) => zipBuild(...a),
}));
vi.mock("../site/lib/klib/export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../site/lib/klib/export")>()),
  saveFile: (...a: unknown[]) => saveFile(...a),
}));

import { DualExportBody } from "../site/components/dual/export/DualExportBody";

const items: SelItem[] = [{ id: "klib:sql-joins", title: "Joins", href: "/knowledge-library/sql-joins", course: "sql", module: "Joins" }];

async function finishedExport(mode: "dx-mode-zip" | "dx-mode-both") {
  render(<DualExportBody items={items} title="Test pack" onClose={() => undefined} />);
  fireEvent.click(screen.getByTestId(mode));
  fireEvent.click(screen.getByTestId("dx-build"));
  return screen.findByTestId("dx-save-zip");
}

afterEach(() => { cleanup(); zipBuild.mockReset(); saveFile.mockReset(); });

describe("dual export: errors after a finished export are shown", () => {
  it("a ZIP that cannot be built shows its reason, and the built files stay available", async () => {
    zipBuild.mockRejectedValue(new Error("The ZIP could not be written."));
    fireEvent.click(await finishedExport("dx-mode-zip"));
    expect((await screen.findByRole("alert")).textContent).toBe("The ZIP could not be written.");
    expect(screen.getByTestId("dx-save-zip")).toBeTruthy();
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("a merged PDF part that cannot be saved shows its reason instead of failing silently", async () => {
    saveFile.mockRejectedValue(new Error("The file could not be saved."));
    await finishedExport("dx-mode-both");
    fireEvent.click(screen.getByTestId("dx-save-pdf"));
    expect((await screen.findByRole("alert")).textContent).toBe("The file could not be saved.");
  });

  it("a later successful save clears the earlier error", async () => {
    zipBuild.mockRejectedValueOnce(new Error("The ZIP could not be written."));
    zipBuild.mockResolvedValueOnce({ blob: new Blob(["PK"]), filename: "dataforge-pack.zip", entries: [] });
    saveFile.mockResolvedValue(undefined);
    const save = await finishedExport("dx-mode-zip");
    fireEvent.click(save);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByTestId("dx-save-zip"));
    await vi.waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
