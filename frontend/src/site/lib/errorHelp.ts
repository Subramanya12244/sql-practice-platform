/**
 * Plain-language help for the PostgreSQL errors learners hit most.
 *
 * Keyed by PostgreSQL's message text (the PGlite worker forwards only the message), with the SQLSTATE each rule stands for in `code`.
 * An optional context (`ErrorContext`: the schema catalog, the SQL that failed, known function names) lets a rule name the likely fix,
 * e.g. the nearest real column for a misspelt one. Used after a failed run (results panel, Coach, mistake log) and by the editor's
 * pre-run check (lib/sqlEditor/sqlCheck.ts). Titles are stable: lib/mistakes.ts files mistakes by them.
 */
import { matchErrorRule, sqlstateOf, type ErrorRuleId } from "./errorRules";

export interface ErrorHelp {
  title: string;
  fix: string;
  guide?: { slug: string; label: string };
  /** The SQLSTATE this help is for (e.g. 42703), when the rule knows it. */
  code?: string;
}

/** What a hint may use to be specific. Every field is optional; without them the hints are generic but still correct. */
export interface ErrorContext {
  /** Tables and columns that exist (the editor catalog: lib/sqlEditor/catalog.ts). */
  catalog?: { tables: { name: string; columns: { name: string }[] }[] } | null;
  /** The SQL that failed: narrows "did you mean" to the tables it names. */
  sql?: string;
  /** Function names that exist (lower case), for "did you mean" on an unknown function. */
  functions?: readonly string[];
}

/* ───────────── "did you mean": nearest name by edit distance ───────────── */

/** Edit distance (insert, delete, replace). Exported for lib/errorFix.ts, which checks that a "did you mean" is the only close name. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}

/** The closest of `names` to `wanted` (case-insensitive), or null when nothing is close enough to be a likely typo. */
export function nearestName(wanted: string, names: Iterable<string>): string | null {
  const w = wanted.toLowerCase();
  const limit = Math.max(1, Math.min(3, Math.floor(w.length / 3)));
  let best: string | null = null;
  let bestD = Infinity;
  for (const n of names) {
    const l = n.toLowerCase();
    if (l === w) return n; // only the case differs (a "Quoted" name)
    const d = distance(w, l);
    // A prefix or suffix of a long name (product vs product_id) counts as close too.
    const near = d <= limit || (w.length >= 4 && (l.startsWith(w) || l.endsWith(w) || w.startsWith(l)));
    if (near && d < bestD) { best = n; bestD = d; }
  }
  return best;
}

const unquote = (name: string) => name.replace(/^"|"$/g, "");

/** Tables of the catalog the SQL names (all of them when it names none), with their aliases resolved: `products p` → p = products. */
export function tablesInScope(ctx: ErrorContext | undefined): { tables: { name: string; columns: { name: string }[] }[]; aliases: Map<string, string> } {
  const all = ctx?.catalog?.tables ?? [];
  const aliases = new Map<string, string>();
  if (!ctx?.sql) return { tables: all, aliases };
  const byName = new Map(all.map((t) => [t.name.toLowerCase(), t]));
  const named = new Set<string>();
  const words = ctx.sql.replace(/--.*$/gm, " ").replace(/'(?:[^']|'')*'/g, "''").split(/[^A-Za-z0-9_."]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = unquote(words[i].split(".").pop() ?? "").toLowerCase();
    if (!byName.has(w)) continue;
    named.add(w);
    aliases.set(w, w);
    let j = i + 1;
    if (words[j]?.toLowerCase() === "as") j++;
    const alias = words[j]?.toLowerCase();
    if (alias && /^[a-z_][a-z0-9_]*$/.test(alias) && !RESERVED.has(alias)) aliases.set(alias, w);
  }
  return { tables: named.size ? all.filter((t) => named.has(t.name.toLowerCase())) : all, aliases };
}
const RESERVED = new Set(["on", "using", "where", "join", "inner", "left", "right", "full", "cross", "natural", "group", "order", "limit", "having", "union", "except", "intersect", "window", "offset", "set", "values", "select", "returning", "when", "then", "lateral", "fetch", "for"]);

function columnGuess(column: string, ctx: ErrorContext | undefined, qualifier?: string): string | null {
  if (!ctx?.catalog) return null;
  const scope = tablesInScope(ctx);
  const table = qualifier ? scope.aliases.get(qualifier.toLowerCase()) ?? qualifier.toLowerCase() : null;
  // A qualifier that names no known table (an alias the SQL does not show) falls back to every table in scope.
  const pool = (table && ctx.catalog.tables.find((t) => t.name.toLowerCase() === table)?.columns) || scope.tables.flatMap((t) => t.columns);
  const hit = nearestName(column, new Set(pool.map((c) => c.name)));
  return hit && hit !== column ? hit : null;
}

function tableGuess(name: string, ctx: ErrorContext | undefined): string | null {
  const hit = ctx?.catalog ? nearestName(name.split(".").pop() ?? name, ctx.catalog.tables.map((t) => t.name)) : null;
  return hit && hit !== name ? hit : null;
}

const withArticle = (word: string) => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
const didYouMean = (guess: string | null) => (guess ? `Did you mean \`${guess}\`? ` : "");


type Fix = Omit<ErrorHelp, "title" | "code">;
const GROUP_BY = { slug: "group-by-having", label: "GROUP BY and HAVING" };

/** The hint for each rule of lib/errorRules.ts (the rule decides the match, the SQLSTATE and the title). */
const FIXES: Record<ErrorRuleId, (m: RegExpMatchArray, ctx?: ErrorContext) => Fix> = {
  notGrouped: (m) => ({ fix: `\`${m[1]}\` is selected but not grouped. Add it to GROUP BY, or wrap it in an aggregate such as MAX(${m[1].split(".").pop()}).`, guide: GROUP_BY }),
  aggInWhere: () => ({ fix: "WHERE runs before grouping, so it can't see SUM/COUNT/AVG. Move that condition to HAVING, or compute the aggregate in a CTE first.", guide: GROUP_BY }),
  nestedAgg: () => ({ fix: "An aggregate can't contain another one (e.g. MAX(COUNT(*))). Compute the inner aggregate in a CTE or subquery, then aggregate its result.", guide: GROUP_BY }),
  windowInFilter: () => ({ fix: "Window functions run after WHERE and HAVING. Compute it in a CTE or subquery, then filter the outer query (e.g. WHERE rn <= 3).", guide: { slug: "top-n-per-group", label: "Top N per group" } }),
  ambiguous: (m) => ({ fix: `More than one joined table has \`${m[1]}\`. Prefix it with the table alias, e.g. o.${m[1]}.`, guide: { slug: "inner-join", label: "INNER JOIN" } }),
  missingFrom: (m) => ({ fix: `\`${m[1]}\` is used as a table or alias but never appears in FROM/JOIN. Check the alias spelling, or join that table.` }),
  tableTwice: (m) => ({ fix: `\`${m[1]}\` appears twice in FROM/JOIN. Give each copy its own alias, e.g. ${m[1]} a JOIN ${m[1]} b ON ….`, guide: { slug: "self-join", label: "Self join" } }),
  targetColumn: (m, ctx) => ({ fix: `${didYouMean(columnGuess(m[1], ctx, m[2]))}Table \`${m[2]}\` has no column \`${m[1]}\`. Check the spelling in the schema panel.` }),
  qualifiedColumn: (m, ctx) => {
    const col = unquote(m[2]);
    return { fix: `${didYouMean(columnGuess(col, ctx, m[1]))}\`${m[1]}\` has no column \`${col}\`. Check the spelling, or whether \`${m[1]}\` is the table you meant.` };
  },
  column: (m, ctx) => {
    const quotedText = /^[A-Z]/.test(m[1]) || m[1].includes(" ");
    const guess = columnGuess(m[1], ctx);
    return {
      fix: quotedText && !guess
        ? `\`${m[1]}\` doesn't exist. Strings need single quotes ('${m[1]}'); double quotes mean an identifier.`
        : `${didYouMean(guess)}\`${m[1]}\` isn't a column here. Check the schema panel, or whether a SELECT alias is used where it isn't visible yet (WHERE/GROUP BY can't see SELECT aliases).`,
    };
  },
  table: (m, ctx) => {
    const guess = tableGuess(m[1], ctx);
    return { fix: guess ? `${didYouMean(guess)}There is no table \`${m[1]}\`.` : `There is no table \`${m[1]}\`. Open the schema panel for the exact table names.` };
  },
  divZero: () => ({ fix: "Guard the divisor with NULLIF(divisor, 0) so empty groups give NULL instead of an error.", guide: { slug: "null-handling-coalesce", label: "NULL handling" } }),
  operator: (m) => ({ fix: `You're comparing ${m[1]} with ${m[2]}. Cast one side (e.g. value::numeric or '2024-01-01'::date).` }),
  roundFloat: () => ({ fix: "PostgreSQL's ROUND(x, n) needs numeric. Write ROUND(expression::numeric, 2)." }),
  function: (m, ctx) => {
    const name = m[1].split(".").pop()!.toLowerCase();
    const args = m[2].trim() ? `(${m[2]})` : "with no arguments";
    const known = ctx?.functions?.includes(name);
    const guess = !known && ctx?.functions ? nearestName(name, ctx.functions) : null;
    return {
      fix: known
        ? `\`${name}\` exists, but not for arguments ${args}. Cast the arguments to the types it expects (e.g. x::numeric, x::text), or check their number.`
        : `${guess ? `Did you mean \`${guess.toUpperCase()}\`? ` : ""}There is no function \`${name}\` ${args}. Check the spelling, or cast the arguments to the types it expects.`,
    };
  },
  notBoolean: (m) => ({ fix: `${m[1].toUpperCase()} needs a true/false test, but this is ${withArticle(m[2].trim())}. Compare it with something, e.g. WHERE quantity > 0.` }),
  columnType: (m) => ({ fix: `\`${m[1]}\` holds ${m[2]}, but the value given is ${m[3].trim()}. Give ${withArticle(m[2])} value, or cast it (value::${m[2]}).` }),
  branchTypes: (m) => ({ fix: `The ${m[1].toUpperCase()} branches mix ${m[2]} and ${m[3]}. Every branch must give the same type: cast one side, e.g. value::text.` }),
  badInput: (m) => ({ fix: `'${m[2]}' can't be read as ${withArticle(m[1])}. Compare ${withArticle(m[1])} column with ${withArticle(m[1])} value (numbers without quotes), or check that you compare the column you meant.` }),
  setColumnCount: () => ({ fix: "Every SELECT in a set operation must return the same number of columns, in compatible types.", guide: { slug: "union-vs-union-all", label: "UNION vs UNION ALL" } }),
  manyRows: () => ({ fix: "A scalar subquery must return one row. Use IN (...), EXISTS, an aggregate, or LIMIT 1 with ORDER BY.", guide: { slug: "correlated-subquery", label: "Correlated subqueries" } }),
  duplicateKey: (m) => ({ fix: `A row with that key already exists (constraint \`${m[1]}\`). Use a new key value, or add ON CONFLICT DO NOTHING / DO UPDATE.` }),
  notNull: (m) => ({ fix: `\`${m[1]}\`${m[2] ? ` in \`${m[2]}\`` : ""} can't be NULL. List it in the INSERT's columns with a value, or check the value you set.` }),
  syntaxEnd: () => ({ fix: "The query ends too early: something is missing at the end, such as a condition after WHERE, a table after FROM, or a closing parenthesis." }),
  syntaxNear: (m) => ({ fix: `Look just before \`${m[1]}\`: a missing comma, an extra comma before FROM, or a clause in the wrong order (SELECT → FROM → WHERE → GROUP BY → HAVING → ORDER BY → LIMIT).` }),
};

export function explainError(message: string | null | undefined, ctx?: ErrorContext): ErrorHelp | null {
  const hit = matchErrorRule(message);
  if (!hit) return null;
  const { fix, guide } = FIXES[hit.rule.id](hit.m, ctx);
  return guide ? { title: hit.title, fix, guide, code: hit.rule.code } : { title: hit.title, fix, code: hit.rule.code };
}

export { sqlstateOf };

/** "raw message" + the hint on its own line: the text the editor markers show. The raw PostgreSQL message always stays first. */
export function withHint(message: string, help: ErrorHelp | null): string {
  return help ? `${message}\n${help.title}: ${help.fix.replace(/`/g, "")}` : message;
}
