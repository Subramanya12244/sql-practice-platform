// PY-020: the Python workspace can hold a dataset file (CSV) without lifting the limits that protect code files.
import { describe, expect, it } from "vitest";
import { isDataFile, persistableFiles, validateWorkspaceFiles, VirtualFsError, VFS_LIMITS } from "../site/lib/virtualFs";

const kb = (n: number) => "x".repeat(n * 1024);

describe("PY-020 virtual filesystem: data files", () => {
  it("recognises data files by extension, never code", () => {
    for (const n of ["orders.csv", "a/b.TSV", "rows.jsonl", "config.json", "notes.txt"]) expect(isDataFile(n), n).toBe(true);
    for (const n of ["solution.py", "main.py", "csv.py", "data.csv.py"]) expect(isDataFile(n), n).toBe(false);
  });

  it("accepts a 200 KB CSV next to the code files (the old 64 KB per-file cap refused every real dataset)", () => {
    expect(() => validateWorkspaceFiles({ "solution.py": "x = 1\n", "main.py": "print(1)\n", "orders.csv": kb(200) })).not.toThrow();
  });

  it("still refuses an oversized data file, too many data bytes, and an oversized code file", () => {
    expect(() => validateWorkspaceFiles({ "big.csv": kb(VFS_LIMITS.MAX_DATA_FILE_BYTES / 1024 + 1) })).toThrow(/exceeds size limit of 256 KB/);
    const three = { "a.csv": kb(256), "b.csv": kb(256), "c.csv": kb(256), "d.csv": kb(1) };
    expect(() => validateWorkspaceFiles(three)).toThrowError(VirtualFsError);
    expect(() => validateWorkspaceFiles(three)).toThrow(/Total data files exceed limit of 768 KB/);
    expect(() => validateWorkspaceFiles({ "solution.py": kb(65) })).toThrow(/exceeds size limit of 64 KB/);
  });

  it("data files do not eat the code budget, and code still has its own total", () => {
    const ok = { "a.py": kb(60), "b.py": kb(60), "c.py": kb(60), "d.py": kb(60), "orders.csv": kb(250) };
    expect(() => validateWorkspaceFiles(ok)).not.toThrow();
    const over = { ...ok, "e.py": kb(60) };
    expect(() => validateWorkspaceFiles(over)).toThrow(/Total workspace size exceeds limit of 256 KB/);
  });

  it("keeps saving small files exactly as before and leaves only large data files out of browser storage", () => {
    const files = { "solution.py": "x = 1\n", "small.csv": kb(10), "big.csv": kb(200) };
    expect(persistableFiles(files)).toEqual({ "solution.py": "x = 1\n", "small.csv": kb(10) });
    const code = { "solution.py": kb(60) };
    expect(persistableFiles(code)).toEqual(code);
  });
});
