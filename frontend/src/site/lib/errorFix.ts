/**
 * "Explain my error": a one-line worked fix for the SQL errors learners hit most (audit F4), and, when the fix is mechanical and
 * has only one possible reading, the corrected SQL for the results panel's "Fix it" button.
 *
 * The five SQLSTATEs (FIX_CODES) are the error families lib/errorRules.ts has the most rules for, and the ones lib/mistakes.ts files
 * under its biggest categories (schema, syntax, group-by, types):
 *   42703 undefined column, 42P01 undefined table or alias, 42601 syntax error, 42803 grouping error, 42883 undefined function
 *   or operator.
 * "Fix it" only ever puts text in the editor: nothing here runs or submits a query. Loaded lazily with the results panel.
 */
import { matchErrorRule } from "./errorRules";
import { distance, nearestName, tablesInScope, type ErrorContext } from "./errorHelp";
import { parseSelect } from "./sqlClauses";
import { maskSql } from "./sqlMask";

export const FIX_CODES = ["42703", "42P01", "42601", "42803", "42883"] as const;
export type FixCode = (typeof FIX_CODES)[number];

export interface ErrorFix {
  code: FixCode;
  /** One line, starting with "Fix:". */
  text: string;
  /** The whole corrected SQL, only when the fix is mechanical and unambiguous. Absent: show the text only. */
  sql?: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const unquote = (name: string) => name.replace(/^"|"$/g, "");

/** Replace every match of `re` (run on the masked SQL, so strings and comments never match) with `to`. Null when nothing matched. */
function replaceInCode(sql: string, re: RegExp, to: (m: RegExpExecArray) => string): string | null {
  const code = maskSql(sql);
  let out = "";
  let last = 0;
  let hits = 0;
  for (const m of code.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
    out += sql.slice(last, m.index) + to(m as RegExpExecArray);
    last = m.index! + m[0].length;
    hits++;
  }
  return hits ? out + sql.slice(last) : null;
}

/** Every unquoted use of the identifier `word` (optionally after `qualifier.`), case-insensitive, swapped for `to`. */
function replaceIdent(sql: string, word: string, to: string, qualifier?: string): string | null {
  const q = qualifier ? `${escapeRe(qualifier)}\\s*\\.\\s*` : "";
  return replaceInCode(sql, new RegExp(`(?<![\\w$"])${q}${escapeRe(word)}(?![\\w$"])`, "gi"), (m) => m[0].slice(0, m[0].length - word.length) + to);
}

/** The one name of `names` closest to `wanted`, or null when none is close or two are equally close (then it is a guess). */
function onlyNear(wanted: string, names: Iterable<string>): string | null {
  const list = [...new Set([...names])];
  const best = nearestName(wanted, list);
  if (!best || best.toLowerCase() === wanted.toLowerCase()) return null;
  const d = distance(wanted.toLowerCase(), best.toLowerCase());
  const rivals = list.filter((n) => n.toLowerCase() !== best.toLowerCase() && distance(wanted.toLowerCase(), n.toLowerCase()) <= d);
  return rivals.length ? null : best;
}

/** Columns a name could have meant: those of `table` (an alias resolved) when given, else of every table the SQL names. */
function columnPool(ctx: ErrorContext, table?: string): string[] {
  if (!ctx.catalog) return [];
  const scope = tablesInScope(ctx);
  const t = table ? scope.aliases.get(table.toLowerCase()) ?? table.toLowerCase() : null;
  const cols = (t && ctx.catalog.tables.find((x) => x.name.toLowerCase() === t)?.columns) || scope.tables.flatMap((x) => x.columns);
  return cols.map((c) => c.name);
}

/** Keywords a misspelt first or clause word most often stands for. */
const KEYWORDS = ["select", "from", "where", "group", "order", "having", "limit", "offset", "join", "inner", "left", "right", "outer", "full", "cross", "union", "distinct", "with", "between", "like", "and", "case", "when", "then", "else", "end"];

/** Optimal string alignment distance: an adjacent swap (FORM for FROM) counts as one edit. */
function swapDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The keyword a word is a one-edit typo of (two edits for long words), when exactly one keyword is that close. */
function keywordTypo(word: string): string | null {
  const w = word.toLowerCase();
  if (w.length < 3 || KEYWORDS.includes(w)) return null;
  const limit = w.length >= 7 ? 2 : 1;
  const hits = KEYWORDS.filter((k) => Math.abs(k.length - w.length) <= limit && swapDistance(w, k) <= limit);
  return hits.length === 1 ? hits[0].toUpperCase() : null;
}

/** The word that ends right before offset `at` in the masked SQL, with its start. */
function wordBefore(code: string, at: number): { word: string; start: number } | null {
  const m = /([A-Za-z_][\w$]*)\s*$/.exec(code.slice(0, at));
  return m ? { word: m[1], start: m.index } : null;
}

/** 0-based offset of the token PostgreSQL complains about: its `position` when it points at that token, else its only occurrence. */
function tokenOffset(sql: string, code: string, token: string, position?: number | null): number | null {
  if (position && sql.slice(position - 1, position - 1 + token.length).toLowerCase() === token.toLowerCase()) return position - 1;
  const hits = [...code.matchAll(new RegExp(`(?<![\\w$])${escapeRe(token)}(?![\\w$])`, "gi"))];
  return hits.length === 1 ? hits[0].index! : null;
}

const splice = (sql: string, from: number, to: number, insert: string) => sql.slice(0, from) + insert + sql.slice(to);

function syntaxNearFix(sql: string, token: string, position?: number | null): ErrorFix {
  const code = maskSql(sql);
  const at = tokenOffset(sql, code, token, position);
  const order = "SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT";
  if (at !== null) {
    // The word PostgreSQL stopped at is a misspelt keyword (SELEC 1), or the word just before it is (SELECT a FORM products).
    const here = keywordTypo(token);
    if (here) return { code: "42601", text: `Fix: change ${token} to ${here}.`, sql: splice(sql, at, at + token.length, here) };
    const prev = wordBefore(code, at);
    const prevKw = prev ? keywordTypo(prev.word) : null;
    if (prev && prevKw) return { code: "42601", text: `Fix: change ${prev.word} to ${prevKw}.`, sql: splice(sql, prev.start, prev.start + prev.word.length, prevKw) };
    // A comma right before a clause keyword: SELECT a, b, FROM t.
    const comma = /,\s*$/.exec(code.slice(0, at));
    if (comma && /^(from|where|group|order|having|limit)$/i.test(token)) {
      return { code: "42601", text: `Fix: remove the comma before ${token.toUpperCase()}.`, sql: splice(sql, comma.index, comma.index + 1, "") };
    }
  }
  return { code: "42601", text: `Fix: look just before ${token}: a missing or extra comma, or clauses out of order (${order}).` };
}

function syntaxEndFix(sql: string): ErrorFix {
  const code = maskSql(sql);
  const body = code.replace(/[\s;]+$/, "");
  if (body.endsWith(",")) return { code: "42601", text: "Fix: remove the comma at the end.", sql: splice(sql, body.length - 1, body.length, "") };
  const open = (body.match(/\(/g) ?? []).length - (body.match(/\)/g) ?? []).length;
  if (open > 0) return { code: "42601", text: "Fix: close the open parenthesis with )." };
  const last = /\b(where|from|and|or|on|by|having|join|select)$/i.exec(body)?.[1];
  if (last) return { code: "42601", text: `Fix: finish what comes after ${last.toUpperCase()}, or remove it.` };
  return { code: "42601", text: "Fix: the query stops too early. Finish the last clause." };
}

/** Add `column` to GROUP BY (or add GROUP BY when there is none): only for one plain SELECT the clause splitter reads. */
function groupByFix(sql: string, column: string): ErrorFix {
  const text = `Fix: add ${column} to GROUP BY.`;
  const p = parseSelect(sql);
  if (p.unsupported || !p.clauses.select || !p.clauses.from) return { code: "42803", text: `${text} Or wrap it in an aggregate such as MAX(${column}).` };
  const g = p.ranges["group by"];
  if (g) {
    const end = g[0] + maskSql(sql.slice(g[0], g[1])).replace(/[\s;]+$/, "").length;
    return { code: "42803", text, sql: splice(sql, end, end, `, ${column}`) };
  }
  // No GROUP BY yet: it goes right after FROM / WHERE, before HAVING, WINDOW, ORDER BY and LIMIT.
  const before = p.ranges.where ?? p.ranges.from;
  if (!before) return { code: "42803", text };
  const end = before[0] + maskSql(sql.slice(before[0], before[1])).replace(/[\s;]+$/, "").length;
  return { code: "42803", text: `Fix: add GROUP BY ${column}.`, sql: splice(sql, end, end, `\nGROUP BY ${column}`) };
}

/** ROUND(x, 2) on a float: cast its first argument to numeric, when the query has exactly one ROUND. */
function roundFix(sql: string): ErrorFix {
  const text = "Fix: cast the value to numeric first: ROUND(value::numeric, 2).";
  const code = maskSql(sql);
  const calls = [...code.matchAll(/\bround\s*\(/gi)];
  if (calls.length !== 1) return { code: "42883", text };
  const start = calls[0].index! + calls[0][0].length;
  let depth = 0;
  let i = start;
  for (; i < code.length; i++) {
    const c = code[i];
    if (c === "(") depth++;
    else if (c === ")") { if (depth === 0) break; depth--; }
    else if (c === "," && depth === 0) break;
  }
  if (i >= code.length || code[i] !== ",") return { code: "42883", text };
  const arg = sql.slice(start, i).trim();
  if (!arg || /::\s*numeric\s*$/i.test(arg)) return { code: "42883", text };
  const lead = sql.slice(start, i).length - sql.slice(start, i).trimStart().length;
  const simple = /^[\w.]+(\s*\([^()]*\))?$/.test(arg);
  const cast = simple ? `${arg}::numeric` : `(${arg})::numeric`;
  return { code: "42883", text, sql: splice(sql, start + lead, start + lead + arg.length, cast) };
}

/**
 * The worked fix for a failed run, or null when the error is not one of FIX_CODES. `position` is PostgreSQL's 1-based error
 * offset (ExecuteResult.error_position), which pins the token a syntax error names.
 */
export function errorFix(message: string | null | undefined, sql: string | null | undefined, ctx: ErrorContext = {}, position?: number | null): ErrorFix | null {
  const hit = matchErrorRule(message);
  if (!hit) return null;
  const src = sql ?? "";
  const full: ErrorContext = { ...ctx, sql: src };
  const m = hit.m;
  switch (hit.rule.id) {
    case "column": {
      const name = m[1];
      const code = maskSql(src);
      // A SELECT alias used in WHERE / GROUP BY: nothing to rename, the expression has to be repeated.
      if (new RegExp(`\\bas\\s+${escapeRe(name)}(?![\\w$])`, "i").test(code)) {
        return { code: "42703", text: `Fix: ${name} is a SELECT alias, and WHERE and GROUP BY can't see it. Repeat its expression there.` };
      }
      const guess = onlyNear(name, columnPool(full));
      if (guess) {
        const next = replaceIdent(src, name, guess);
        return next ? { code: "42703", text: `Fix: change ${name} to ${guess}.`, sql: next } : { code: "42703", text: `Fix: change ${name} to ${guess}.` };
      }
      // "Germany" in double quotes is a column name to PostgreSQL; text needs single quotes.
      const quoted = `"${name.replace(/"/g, '""')}"`;
      if (!columnPool(full).some((c) => c.toLowerCase() === name.toLowerCase()) && src.includes(quoted)) {
        const lit = `'${name.replace(/'/g, "''")}'`;
        return { code: "42703", text: `Fix: write text in single quotes: ${lit}.`, sql: src.split(quoted).join(lit) };
      }
      return { code: "42703", text: "Fix: use a column that exists (see the schema panel), e.g. SELECT product_name FROM products." };
    }
    case "qualifiedColumn":
    case "targetColumn": {
      const [table, col] = hit.rule.id === "qualifiedColumn" ? [m[1], unquote(m[2])] : [m[2], m[1]];
      const guess = onlyNear(col, columnPool(full, table));
      if (!guess) return { code: "42703", text: `Fix: use a column that ${table} has (see the schema panel).` };
      const next = hit.rule.id === "qualifiedColumn" ? replaceIdent(src, col, guess, table) : replaceIdent(src, col, guess);
      const label = hit.rule.id === "qualifiedColumn" ? `${table}.` : "";
      return { code: "42703", text: `Fix: change ${label}${col} to ${label}${guess}.`, ...(next ? { sql: next } : {}) };
    }
    case "table": {
      const name = m[1].split(".").pop() ?? m[1];
      const guess = ctx.catalog ? onlyNear(name, ctx.catalog.tables.map((t) => t.name)) : null;
      if (!guess) return { code: "42P01", text: "Fix: use a table name from the schema panel, e.g. FROM order_details." };
      const next = replaceIdent(src, name, guess);
      return { code: "42P01", text: `Fix: change ${name} to ${guess}.`, ...(next ? { sql: next } : {}) };
    }
    case "missingFrom": {
      const alias = m[1];
      const aliases = [...tablesInScope(full).aliases.keys()].filter((a) => a !== alias.toLowerCase());
      const guess = aliases.length ? onlyNear(alias, aliases) : null;
      if (!guess) return { code: "42P01", text: `Fix: add the table for ${alias} to FROM or JOIN, or use the alias you gave it.` };
      const next = replaceInCode(src, new RegExp(`(?<![\\w$."])${escapeRe(alias)}(?=\\s*\\.)`, "gi"), () => guess);
      return { code: "42P01", text: `Fix: change ${alias}. to ${guess}. (the alias you gave the table).`, ...(next ? { sql: next } : {}) };
    }
    case "syntaxNear":
      return syntaxNearFix(src, m[1], position);
    case "syntaxEnd":
      return syntaxEndFix(src);
    case "setColumnCount":
      return { code: "42601", text: `Fix: give every SELECT in the ${m[1].toUpperCase()} the same number of columns.` };
    case "notGrouped":
      return groupByFix(src, m[1]);
    case "aggInWhere":
      return { code: "42803", text: "Fix: move the condition with SUM, COUNT or AVG from WHERE to HAVING, after GROUP BY." };
    case "nestedAgg":
      return { code: "42803", text: "Fix: compute the inner aggregate in a CTE or subquery, then aggregate its result." };
    case "roundFloat":
      return roundFix(src);
    case "operator":
      return { code: "42883", text: `Fix: cast one side so both are the same type, e.g. value::${m[1].trim().split(" ")[0] === "text" || /char/.test(m[1]) ? m[2].trim() : m[1].trim()}.` };
    case "function": {
      const name = m[1].split(".").pop()!.toLowerCase();
      const known = ctx.functions?.includes(name);
      const guess = !known && ctx.functions ? onlyNear(name, ctx.functions) : null;
      if (guess) {
        const next = replaceInCode(src, new RegExp(`(?<![\\w$."])${escapeRe(name)}(?=\\s*\\()`, "gi"), () => guess.toUpperCase());
        return { code: "42883", text: `Fix: change ${name} to ${guess.toUpperCase()}.`, ...(next ? { sql: next } : {}) };
      }
      return { code: "42883", text: known ? `Fix: cast the arguments of ${name} to the types it takes, e.g. value::numeric.` : `Fix: check the spelling of ${name}, or cast its arguments, e.g. value::numeric.` };
    }
    default:
      return null;
  }
}
