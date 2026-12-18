// G (dual-format library): export selection rules. Pure functions plus the localStorage store.
import { afterEach, describe, expect, it } from "vitest";
import {
  DUAL_SELECTION_KEY, addEntries, addMessage, atDifficulty, clearSelection, deselect, groupByCourse, inCourse, inModule, isSelectableId, parseSelection,
  readSelection, removeIds, selectEntries, summarize, toggleEntry, toggleSelected, type Selectable,
} from "../site/lib/dual/selection";
import { kindOf } from "../site/lib/localData";

const E = (id: string, subject: Selectable["subject"], category: string, difficulty?: Selectable["difficulty"]): Selectable => ({ id, title: `T ${id}`, subject, category, difficulty, href: `/x/${id.replace(":", "/")}` });
const VISIBLE: Selectable[] = [
  E("note:joins", "sql", "Joins", "Beginner"),
  E("note:left-join", "sql", "Joins", "Intermediate"),
  E("guide:cte", "sql", "CTEs", "Intermediate"),
  E("note:python-collections", "python", "Collections", "Beginner"),
  E("day:d001", "analytics", "Daily: Foundations"),
  E("vn:sql:q06", "sql", "Joins", "Beginner"), // Visual Note: not a printed source, never selectable here
  E("klib:sql-cte", "sql", "CTEs", "Intermediate"),
];

afterEach(() => localStorage.clear());

describe("selectable ids", () => {
  it("only the eight printed source types", () => {
    for (const id of ["note:a", "guide:b", "lesson:c", "pattern:d", "day:d001", "map:m", "shortcut:joins", "cheatsheet:main"]) expect(isSelectableId(id), id).toBe(true);
    for (const id of ["vn:sql:q1", "klib:x", "tool:api", "dataset:n", "note:", "note:a b", "note:../x"]) expect(isSelectableId(id), id).toBe(false);
  });
});

describe("pure operations", () => {
  it("select one, many, remove one, deselect, toggle", () => {
    let list = addEntries([], [VISIBLE[0]]).list;
    expect(list.map((i) => i.id)).toEqual(["note:joins"]);
    list = addEntries(list, VISIBLE.slice(0, 3)).list;
    expect(list.map((i) => i.id)).toEqual(["note:joins", "note:left-join", "guide:cte"]);
    list = removeIds(list, ["note:left-join"]);
    expect(list.map((i) => i.id)).toEqual(["note:joins", "guide:cte"]);
    list = toggleEntry(list, VISIBLE[0]);
    expect(list.map((i) => i.id)).toEqual(["guide:cte"]);
    list = toggleEntry(list, VISIBLE[0], true);
    list = toggleEntry(list, VISIBLE[0], true); // idempotent
    expect(list.map((i) => i.id)).toEqual(["guide:cte", "note:joins"]);
  });

  it("select-all adds only visible AVAILABLE entries and reports the counts", () => {
    const r = addEntries([{ id: "note:joins", title: "J", href: "/notes/joins", course: "sql", module: "Joins" }], VISIBLE);
    expect(r.added).toBe(4);
    expect(r.already).toBe(1);
    expect(r.unavailable).toBe(2);
    expect(r.list.some((i) => i.id.startsWith("vn:") || i.id.startsWith("klib:"))).toBe(false);
    expect(addMessage(r)).toBe("Added 4 topics from the results shown (1 already selected, 2 topics without a printed version skipped).");
  });

  it("course, module, multiple courses and difficulty only take from the visible list", () => {
    expect(inCourse(VISIBLE, "sql").map((e) => e.id)).toEqual(["note:joins", "note:left-join", "guide:cte", "vn:sql:q06", "klib:sql-cte"]);
    expect(addEntries([], inCourse(VISIBLE, "sql")).list.map((i) => i.id)).toEqual(["note:joins", "note:left-join", "guide:cte"]);
    expect(inModule(VISIBLE, "sql", "Joins").map((e) => e.id)).toEqual(["note:joins", "note:left-join", "vn:sql:q06"]);
    const two = addEntries(addEntries([], inCourse(VISIBLE, "sql")).list, inCourse(VISIBLE, "python")).list;
    expect(summarize(two)).toEqual({ count: 4, courses: ["sql", "python"], modules: 3 });
    expect(addEntries([], atDifficulty(VISIBLE, "Beginner")).list.map((i) => i.id)).toEqual(["note:joins", "note:python-collections"]);
    // A hidden entry (filtered out of the visible list) is never added by a bulk action.
    const visibleOnlyPython = VISIBLE.filter((e) => e.subject === "python");
    expect(addEntries([], visibleOnlyPython).list.map((i) => i.id)).toEqual(["note:python-collections"]);
  });

  it("groups by course then module, first-seen order", () => {
    const g = groupByCourse(VISIBLE.filter((e) => isSelectableId(e.id)));
    expect(g.map((x) => [x.course, x.modules.map((m) => m.module)])).toEqual([["sql", ["Joins", "CTEs"]], ["python", ["Collections"]], ["analytics", ["Daily: Foundations"]]]);
  });

  it("parse drops damaged, duplicate and unsafe items", () => {
    const raw = [
      { id: "note:joins", title: "Joins", href: "/notes/joins", course: "sql", module: "Joins", difficulty: "Beginner" },
      { id: "note:joins", title: "dup", href: "/notes/joins", course: "sql", module: "Joins" },
      { id: "vn:sql:q1", title: "x", href: "/x", course: "sql", module: "m" },
      { id: "note:evil", title: "x", href: "//evil.example", course: "sql", module: "m" },
      { id: "note:bad-course", title: "x", href: "/x", course: "cooking", module: "m" },
      { id: "day:d001", title: "Day 1", href: "/daily/day/1", course: "analytics", module: "Daily", difficulty: "Hard" },
      "junk",
    ];
    expect(parseSelection(raw)).toEqual([
      { id: "note:joins", title: "Joins", href: "/notes/joins", course: "sql", module: "Joins", difficulty: "Beginner" },
      { id: "day:d001", title: "Day 1", href: "/daily/day/1", course: "analytics", module: "Daily" },
    ]);
    expect(parseSelection({ items: raw })?.length).toBe(2);
    expect(parseSelection("nope")).toBeNull();
  });
});

describe("store", () => {
  it("persists across reads (filter changes do not touch it), deselect and clear work, key is registered learner data", () => {
    expect(kindOf(DUAL_SELECTION_KEY)).toBe("learner");
    const r = selectEntries(VISIBLE);
    expect(r.added).toBe(5);
    expect(JSON.parse(localStorage.getItem(DUAL_SELECTION_KEY)!).map((i: { id: string }) => i.id)).toEqual(["note:joins", "note:left-join", "guide:cte", "note:python-collections", "day:d001"]);
    expect(selectEntries(VISIBLE.slice(0, 2)).added).toBe(0);
    deselect(["guide:cte"]);
    toggleSelected(VISIBLE[0], false);
    expect(readSelection().map((i) => i.id)).toEqual(["note:left-join", "note:python-collections", "day:d001"]);
    clearSelection();
    expect(readSelection()).toEqual([]);
  });
});
