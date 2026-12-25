// lib/editor/versioned.ts: a diagnostics list is published only if the editor is still at the version it was computed for.
import { describe, expect, it, vi } from "vitest";
import { publishIfCurrent } from "../site/lib/editor/versioned";
import type { EditorApi, EditorDiagnostic } from "../site/lib/editor/api";

function fakeApi(version?: number) {
  const setDiagnostics = vi.fn();
  const api = { setDiagnostics, ...(version === undefined ? {} : { getVersion: () => version }) } as unknown as EditorApi;
  return { api, setDiagnostics };
}
const list: EditorDiagnostic[] = [{ from: 0, to: 3, severity: "warning", message: "m" }];

describe("publishIfCurrent", () => {
  it("publishes when the version matches, stamping each diagnostic with it", () => {
    const { api, setDiagnostics } = fakeApi(7);
    expect(publishIfCurrent(api, "sql-lint", list, 7)).toBe(true);
    expect(setDiagnostics).toHaveBeenCalledWith("sql-lint", [{ ...list[0], version: 7 }]);
  });
  it("drops a stale list (the text changed since it was computed)", () => {
    const { api, setDiagnostics } = fakeApi(8);
    expect(publishIfCurrent(api, "sql-lint", list, 7)).toBe(false);
    expect(setDiagnostics).not.toHaveBeenCalled();
  });
  it("an empty list clears the owner when current", () => {
    const { api, setDiagnostics } = fakeApi(2);
    expect(publishIfCurrent(api, "sql-lint", [], 2)).toBe(true);
    expect(setDiagnostics).toHaveBeenCalledWith("sql-lint", []);
  });
  it("an editor without getVersion cannot be checked and is always published to", () => {
    const { api, setDiagnostics } = fakeApi();
    expect(publishIfCurrent(api, "x", list, 3)).toBe(true);
    expect(setDiagnostics).toHaveBeenCalledTimes(1);
  });
});
