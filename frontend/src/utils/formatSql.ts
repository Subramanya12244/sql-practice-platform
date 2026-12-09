import { formatDialect, postgresql } from "sql-formatter";

/**
 * Formats SQL in a standard “river” style:
 *
 * SELECT c.city,
 *        c.country
 * FROM customers c
 *
 * UNION
 *
 * SELECT …
 *
 * Only sql-formatter's PostgreSQL dialect is imported (decision S16: about 20 KB gzip instead of about 74 KB for every dialect).
 * Callers load this module lazily (`import("…/utils/formatSql")`), never from an entry chunk.
 *
 * The river layout is built from sql-formatter's "standard" indentation, which nests subqueries and CTE bodies correctly:
 * a clause keyword alone on its line, its items indented two spaces below. Each clause keyword is joined with its first item,
 * later items line up under the first one, and everything nested inside moves with them. Nested queries get the same layout
 * at their own depth. Only whitespace changes: the tokens and their order are exactly sql-formatter's.
 */
export function formatStandardSql(sql: string): string {
  const input = sql.trim();
  if (!input) return sql;

  const formatted = formatDialect(input, {
    dialect: postgresql,
    keywordCase: "upper",
    functionCase: "upper",
    indentStyle: "standard",
    tabWidth: 2,
    expressionWidth: 80,
    linesBetweenQueries: 1,
    denseOperators: false,
    logicalOperatorNewline: "before",
  });

  const river = toRiver(formatted.split("\n").map((l) => l.replace(/\s+$/g, "")));

  const withSetOpGaps: string[] = [];
  for (const line of river) {
    if (/^\s*(UNION(?:\s+ALL)?|INTERSECT(?:\s+ALL)?|EXCEPT(?:\s+ALL)?)$/i.test(line)) {
      if (withSetOpGaps.length && withSetOpGaps[withSetOpGaps.length - 1] !== "") {
        withSetOpGaps.push("");
      }
      withSetOpGaps.push(line);
      withSetOpGaps.push("");
    } else {
      withSetOpGaps.push(line);
    }
  }

  let out = withSetOpGaps.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
  if (/;\s*$/.test(input) && !/;\s*$/.test(out)) {
    out += ";";
  }
  return out;
}

/** A clause keyword that sql-formatter puts alone on its line, with its items indented below. */
const CLAUSE_LINE = /^(WITH(?: RECURSIVE)?|SELECT(?: DISTINCT| ALL)?|FROM|WHERE|GROUP BY|HAVING|WINDOW|ORDER BY|LIMIT|OFFSET|FETCH(?: FIRST| NEXT)?|VALUES|RETURNING|SET|PARTITION BY)$/;
const JOIN_LINE = /^((NATURAL\s+)?((LEFT|RIGHT|FULL)(\s+OUTER)?|INNER|CROSS)\s+)?JOIN\b/;

const indentOf = (l: string) => l.length - l.trimStart().length;

function toRiver(lines: string[]): string[] {
  const out: string[] = [];
  // Open clauses: the keyword's indent, how far its items move, and whether it is a FROM (JOIN lines align with FROM).
  const stack: { indent: number; delta: number; from: boolean }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.trim();
    if (!text) { out.push(""); continue; }
    const n = indentOf(line);
    while (stack.length && n <= stack[stack.length - 1].indent) stack.pop();
    const shift = stack.reduce((s, c) => s + c.delta, 0);
    const top = stack[stack.length - 1];
    if (top?.from && n === top.indent + 2 && JOIN_LINE.test(text)) {
      // JOIN under FROM, at the FROM keyword's column.
      out.push(" ".repeat(Math.max(0, n + shift - top.delta - 2)) + text);
      continue;
    }
    const next = lines[i + 1];
    if (CLAUSE_LINE.test(text) && next !== undefined && indentOf(next) === n + 2 && next.trim() && !next.trim().startsWith(")")) {
      out.push(" ".repeat(n + shift) + text + " " + next.trim());
      stack.push({ indent: n, delta: text.length + 1 - 2, from: text === "FROM" });
      i++;
      continue;
    }
    out.push(" ".repeat(n + shift) + text);
  }
  return out;
}
