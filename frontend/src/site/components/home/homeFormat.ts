/** Small pure helpers for the home page. No locale lookups: the prerendered HTML and the browser must print the same characters. */

/** "29284.88" -> "29,284.88". Accepts the numeric text PostgreSQL returns. */
export function money(text: string): string {
  const [whole, frac] = text.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

export type SqlToken = { text: string; kind: "kw" | "type" | "plain" | "comment" };

const TOKEN = /(--[^\n]*)|(\bGROUP BY\b|\bORDER BY\b|\bIS NULL\b|\b(?:SELECT|FROM|JOIN|ON|WHERE|LIMIT|AS|SUM|DESC|DISTINCT|COUNT)\b)|(::numeric\(\d+,\s*\d+\))/g;

/** Split SQL text into keywords, casts, comments and everything else, so it can be set without a highlighter library. */
export function tokenizeSql(sql: string): SqlToken[] {
  const out: SqlToken[] = [];
  let last = 0;
  for (const m of sql.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: sql.slice(last, at), kind: "plain" });
    out.push({ text: m[0], kind: m[1] ? "comment" : m[2] ? "kw" : "type" });
    last = at + m[0].length;
  }
  if (last < sql.length) out.push({ text: sql.slice(last), kind: "plain" });
  return out;
}
