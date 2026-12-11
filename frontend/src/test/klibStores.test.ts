// Knowledge Library local stores (Agent B): recently viewed and concept-note progress. Both are local only, validated on read,
// and never touch the synced progress record (progress.read / progress.recent earn XP and drive continue targets).
import { beforeEach, describe, expect, it } from "vitest";
import { KLIB_RECENT_KEY, KLIB_RECENT_LIMIT, parseKlibRecent, pushKlibRecent, readKlibRecent, recordKlibRecent } from "../site/lib/klib/recent";
import { KLIB_PROGRESS_KEY, entryState, klibProgressStore, markConceptRead, parseKlibProgress } from "../site/lib/klib/progress";

beforeEach(() => localStorage.clear());

describe("sqlp.klib.recent.v1", () => {
  it("keeps the newest first, one copy per id, at most 20", () => {
    let list = pushKlibRecent([], { id: "note:cte", title: "CTE", href: "/notes/cte" }, "2026-12-01T00:00:00Z");
    list = pushKlibRecent(list, { id: "klib:sql-cte", title: "CTEs", href: "/knowledge-library/sql/sql-cte" }, "2026-12-02T00:00:00Z");
    list = pushKlibRecent(list, { id: "note:cte", title: "CTE", href: "/notes/cte" }, "2026-12-03T00:00:00Z");
    expect(list.map((r) => r.id)).toEqual(["note:cte", "klib:sql-cte"]);
    for (let i = 0; i < 30; i++) list = pushKlibRecent(list, { id: `note:n${i}`, title: "x", href: `/notes/n${i}` });
    expect(list).toHaveLength(KLIB_RECENT_LIMIT);
  });

  it("drops damaged or foreign records and never writes the progress record", () => {
    expect(parseKlibRecent([{ id: "bogus", title: "x", href: "/", at: "2026-01-01" }, { id: "note:a", title: "A", href: "//evil", at: "2026-01-01" }, { id: "note:a", title: "A", href: "/notes/a", at: "2026-01-01" }])).toHaveLength(1);
    recordKlibRecent({ id: "klib:sql-cte", title: "CTEs", href: "/knowledge-library/sql/sql-cte" });
    expect(readKlibRecent()[0].id).toBe("klib:sql-cte");
    expect(JSON.parse(localStorage.getItem(KLIB_RECENT_KEY)!)).toHaveLength(1);
    expect(localStorage.getItem("sqlp.public.progress")).toBeNull();
  });
});

describe("sqlp.klib.progress.v1", () => {
  it("marks only klib ids and never touches progress.read", () => {
    markConceptRead("klib:sql-cte", true, "2026-12-01T00:00:00Z");
    markConceptRead("note:cte", true);
    expect(klibProgressStore.get().read).toEqual({ "klib:sql-cte": "2026-12-01T00:00:00Z" });
    expect(localStorage.getItem("sqlp.public.progress")).toBeNull();
    markConceptRead("klib:sql-cte", false);
    expect(JSON.parse(localStorage.getItem(KLIB_PROGRESS_KEY)!)).toEqual({ version: 1, read: {} });
    expect(parseKlibProgress({ version: 2, read: {} })).toBeNull();
    expect(parseKlibProgress({ version: 1, read: { "note:x": "2026-01-01", "klib:a": "nope", "klib:b": "2026-01-01" } })).toEqual({ version: 1, read: { "klib:b": "2026-01-01" } });
  });

  it("reads state only from the store a progress key names", () => {
    const p = { read: { cte: "2026-01-01" }, daily: { days: { d046: { completedAt: "2026-01-02" }, d047: { theory: "x" } } } };
    const k = { version: 1 as const, read: { "klib:sql-cte": "2026-01-03" } };
    expect(entryState("note:cte", p, k)).toBe("read");
    expect(entryState("note:joins", p, k)).toBeNull();
    expect(entryState("day:d046", p, k)).toBe("done");
    expect(entryState("day:d047", p, k)).toBeNull();
    expect(entryState("klib:sql-cte", p, k)).toBe("read");
    expect(entryState("map:joins", p, k)).toBeNull();
    expect(entryState(undefined, p, k)).toBeNull();
  });
});
