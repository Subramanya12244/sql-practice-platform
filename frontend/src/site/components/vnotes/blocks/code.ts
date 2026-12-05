/**
 * Minimal code tokenizer for the notebook code blocks: keywords (bold), comments (muted italic), strings (left plain).
 * Not a highlighter: colour stays reserved for the fixed meanings in ink.ts, so tokens only change weight and style.
 */
const SQL_KW = new Set(
  ("select from where join inner left right full outer cross on group by order having limit offset as and or not in is null " +
    "between like ilike exists distinct union all except intersect case when then else end with recursive over partition rows " +
    "range unbounded preceding following current row asc desc insert into values update set delete create table view index " +
    "primary key foreign references default coalesce cast filter lateral using natural true false").split(" "),
);
const PY_KW = new Set(
  ("def return if elif else for while in not and or is None True False import from as with try except finally raise class " +
    "lambda yield pass break continue global nonlocal assert del async await").split(" "),
);

export interface Tok { s: string; k?: "kw" | "cm" | "str" }

export function tokenize(line: string, lang: "sql" | "python" | "text"): Tok[] {
  if (lang === "text") return [{ s: line }];
  const comment = lang === "sql" ? "--[^\\n]*" : "#[^\\n]*";
  const re = new RegExp(`('(?:[^'\\\\]|\\\\.)*'?|"(?:[^"\\\\]|\\\\.)*"?)|(${comment})|([A-Za-z_][A-Za-z0-9_]*)`, "g");
  const out: Tok[] = [];
  let last = 0;
  for (const m of line.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ s: line.slice(last, at) });
    if (m[1]) out.push({ s: m[1], k: "str" });
    else if (m[2]) out.push({ s: m[2], k: "cm" });
    else {
      const w = m[3];
      const kw = lang === "sql" ? SQL_KW.has(w.toLowerCase()) : PY_KW.has(w);
      out.push(kw ? { s: w, k: "kw" } : { s: w });
    }
    last = at + m[0].length;
  }
  if (last < line.length) out.push({ s: line.slice(last) });
  return out;
}
