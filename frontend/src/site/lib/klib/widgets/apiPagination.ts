/**
 * api-pagination: one newest-first feed (posts 10..1, page size 3) read by two clients at once, one with LIMIT/OFFSET and one
 * with a keyset cursor (`WHERE id < last_seen_id`). Between page 1 and page 2 a post is inserted or deleted (or nothing
 * happens). Offset pagination then repeats or skips a row; the cursor does not.
 * Every page carries `verify: { setup, sql, rows }`: the table as it is at that moment, the exact SQL, and the rows this
 * simulation returned. src/test/klibWidgetsApi.test.ts runs them in PGlite.
 */
import type { Cell, Scenario, WidgetStep } from "./core";

export const PAGE_SIZE = 3;
export const INITIAL_IDS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const title = (id: number) => `Post ${id}`;

export type Strategy = "offset" | "cursor";
export interface PageRow { id: number; title: string; duplicate: boolean }
export interface PageView {
  strategy: Strategy;
  page: number;
  request: string;
  sql: string;
  rows: PageRow[];
  /** Cursor only: the opaque token for the next page (null on the last page). */
  nextCursor?: string | null;
  /** Fewer rows than the page size came back: this client stops. */
  last: boolean;
  response: string;
  verify: { setup: string; sql: string; rows: Cell[][] };
}
export interface PageStep extends WidgetStep {
  /** The table right now, newest first. */
  feed: number[];
  change?: { kind: "insert" | "delete"; id: number };
  offset?: PageView;
  cursor?: PageView;
  /** Ids each client has collected so far, in order (duplicates included). */
  collected: Record<Strategy, number[]>;
}
export interface PaginationScenario extends Scenario<PageStep> {
  change: PageStep["change"];
  summary: Record<Strategy, { collected: number[]; duplicates: number[]; skipped: number[] }>;
}

/** Opaque cursor: base64url of {"id":N}. Clients must treat it as a token, not parse it. */
export function encodeCursor(id: number): string {
  return btoa(JSON.stringify({ id })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeCursor(c: string): number {
  const b = c.replace(/-/g, "+").replace(/_/g, "/");
  return (JSON.parse(atob(b + "=".repeat((4 - (b.length % 4)) % 4))) as { id: number }).id;
}

export const setupFor = (ids: number[]) => `CREATE TABLE posts (id int PRIMARY KEY, title text NOT NULL);
INSERT INTO posts (id, title) VALUES ${[...ids].sort((a, b) => a - b).map((id) => `(${id}, '${title(id)}')`).join(", ")};`;

function offsetPage(feed: number[], page: number, seen: Set<number>): PageView {
  const offset = (page - 1) * PAGE_SIZE;
  const ids = feed.slice(offset, offset + PAGE_SIZE);
  const sql = `SELECT id, title FROM posts ORDER BY id DESC LIMIT ${PAGE_SIZE} OFFSET ${offset};`;
  return {
    strategy: "offset", page, sql,
    request: `GET /posts?limit=${PAGE_SIZE}&offset=${offset}`,
    rows: ids.map((id) => ({ id, title: title(id), duplicate: seen.has(id) })),
    last: ids.length < PAGE_SIZE,
    response: `{"data": [${ids.map((id) => `{"id": ${id}}`).join(", ")}], "offset": ${offset}, "limit": ${PAGE_SIZE}}`,
    verify: { setup: setupFor(feed), sql, rows: ids.map((id) => [id, title(id)]) },
  };
}

function cursorPage(feed: number[], page: number, after: number | null, seen: Set<number>): PageView {
  const ids = feed.filter((id) => after === null || id < after).slice(0, PAGE_SIZE);
  const sql = after === null
    ? `SELECT id, title FROM posts ORDER BY id DESC LIMIT ${PAGE_SIZE};`
    : `SELECT id, title FROM posts WHERE id < ${after} ORDER BY id DESC LIMIT ${PAGE_SIZE};`;
  const last = ids.length < PAGE_SIZE;
  const next = last ? null : encodeCursor(ids[ids.length - 1]);
  return {
    strategy: "cursor", page, sql,
    request: after === null ? `GET /posts?limit=${PAGE_SIZE}` : `GET /posts?limit=${PAGE_SIZE}&after=${encodeCursor(after)}`,
    rows: ids.map((id) => ({ id, title: title(id), duplicate: seen.has(id) })),
    nextCursor: next, last,
    response: `{"data": [${ids.map((id) => `{"id": ${id}}`).join(", ")}], "next_cursor": ${next === null ? "null" : `"${next}"`}}`,
    verify: { setup: setupFor(feed), sql, rows: ids.map((id) => [id, title(id)]) },
  };
}

const listIds = (v: PageView) => (v.rows.length ? v.rows.map((r) => `${r.id}${r.duplicate ? " (again!)" : ""}`).join(", ") : "no rows");

export function simulatePagination(id: string, label: string, blurb: string, change?: PageStep["change"]): PaginationScenario {
  let feed = [...INITIAL_IDS];
  const collected: Record<Strategy, number[]> = { offset: [], cursor: [] };
  const seen = { offset: new Set<number>(), cursor: new Set<number>() };
  const snap = () => ({ offset: [...collected.offset], cursor: [...collected.cursor] });
  const steps: PageStep[] = [{
    feed: [...feed], collected: snap(), title: "A newest-first feed of 10 posts",
    text: `The posts table holds ids 10 down to 1. The API returns ${PAGE_SIZE} posts per page, newest first (ORDER BY id DESC; id is unique, so the order has no ties). Two clients page through it: one with OFFSET, one with a cursor.`,
  }];
  let after: number | null = null;
  let doneOffset = false, doneCursor = false;
  for (let page = 1; !(doneOffset && doneCursor); page++) {
    const o: PageView | undefined = doneOffset ? undefined : offsetPage(feed, page, seen.offset);
    const c: PageView | undefined = doneCursor ? undefined : cursorPage(feed, page, after, seen.cursor);
    for (const v of [o, c]) if (v) for (const r of v.rows) { collected[v.strategy].push(r.id); seen[v.strategy].add(r.id); }
    const dupO = o?.rows.filter((r) => r.duplicate) ?? [];
    let text = "";
    if (o) text += `Offset client skips ${(page - 1) * PAGE_SIZE} rows and gets ${listIds(o)}. `;
    if (c) text += page === 1 ? `Cursor client asks for the first page and gets ${listIds(c)}; the response's next_cursor encodes the last id it saw (${c.rows.at(-1)?.id}). ` : `Cursor client asks for posts older than id ${after} and gets ${listIds(c)}. `;
    if (dupO.length) text += `Post ${dupO.map((r) => r.id).join(", ")} was already on the previous page: the insert pushed every row one position down, so OFFSET counts it twice.`;
    else if (change?.kind === "delete" && page === 2 && o) text += `Look closely: post ${feed[(page - 1) * PAGE_SIZE - 1]} moved up into position ${(page - 1) * PAGE_SIZE} after the delete, so OFFSET jumped over it.`;
    if (o?.last && !doneOffset) text += " The offset page is short, so that client stops.";
    if (c?.last && !doneCursor) text += " The cursor page is short (next_cursor is null), so that client stops.";
    steps.push({ feed: [...feed], offset: o, cursor: c, collected: snap(), title: `Page ${page}`, text: text.trim() });
    if (o?.last) doneOffset = true;
    if (c) { if (c.last) doneCursor = true; else after = c.rows[c.rows.length - 1].id; }
    if (page === 1 && change) {
      feed = change.kind === "insert" ? [change.id, ...feed].sort((a, b) => b - a) : feed.filter((x) => x !== change.id);
      steps.push({
        feed: [...feed], change, collected: snap(),
        title: change.kind === "insert" ? `Meanwhile, post ${change.id} is published` : `Meanwhile, post ${change.id} is deleted`,
        text: change.kind === "insert"
          ? `A new post (id ${change.id}) is inserted at the top of the feed. Every older post moves one position down.`
          : `Post ${change.id}, already shown on page 1, is deleted. Every older post moves one position up.`,
      });
    }
  }
  const initial = new Set(INITIAL_IDS);
  const final = new Set(feed);
  const summary = {} as PaginationScenario["summary"];
  for (const s of ["offset", "cursor"] as Strategy[]) {
    const ids = collected[s];
    const duplicates = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    const skipped = [...initial].filter((x) => final.has(x) && !ids.includes(x));
    summary[s] = { collected: ids, duplicates, skipped };
  }
  const say = (s: Strategy) => {
    const x = summary[s];
    return `${s === "offset" ? "Offset" : "Cursor"} collected ${x.collected.join(", ")}: ${x.duplicates.length ? `post ${x.duplicates.join(", ")} twice` : "no duplicates"}, ${x.skipped.length ? `post ${x.skipped.join(", ")} never seen` : "nothing skipped"}.`;
  };
  steps.push({
    feed: [...feed], collected: snap(), title: "Result",
    text: `${say("offset")} ${say("cursor")} ${change?.kind === "insert" ? `Neither client saw the new post ${change.id} while paging backwards; it appears when the feed is refreshed from the top.` : change ? "" : "With no writes in between, both methods return the same rows; offset only breaks when the data changes while paging (and it gets slower on deep pages, because skipped rows are still read)."}`.trim(),
  });
  return { id, label, blurb, change, summary, steps };
}

export const PAGINATION_SCENARIOS: PaginationScenario[] = [
  simulatePagination("insert", "Insert while paging", "A new post is published after page 1 has been read.", { kind: "insert", id: 11 }),
  simulatePagination("delete", "Delete while paging", "A post from page 1 is deleted before page 2 is read.", { kind: "delete", id: 9 }),
  simulatePagination("stable", "No change", "Nothing is written while the clients page through the feed."),
];
