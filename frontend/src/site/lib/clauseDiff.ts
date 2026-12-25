/**
 * "Where it first went wrong": the clause of the learner's query most likely responsible for a wrong result (audit F1).
 *
 * The grader's diagnosis (lib/resultCompare.ts diagnoseResults, SubmitResult.diagnosis) says how the rows differ; this module reads
 * the learner's own SQL (lib/sqlClauses.ts parseSelect) and names the clause that explains that difference, e.g. missing unmatched
 * rows + an INNER JOIN → the JOIN. It answers only when the query shape makes one clause the clear suspect; otherwise null.
 * Display only: grading never reads it. Loaded lazily with the results panel's verdict area, so it stays out of the entry bundle.
 *
 * Certainty (production closure H2): the row difference is the grader's fact; which clause caused it is a heuristic read of the
 * learner's SQL. So the clause line is always worded as a probability ("Most likely issue", "probably", "may") and
 * diagnoseSubmit() says which of five situations it is in: a confirmed syntax error, a confirmed execution error (both reported
 * by PostgreSQL, no rows compared), a probable semantic error (one clause singled out), a result mismatch with no single
 * suspect (including several suspects: it then says less rather than guess), or unknown. Nothing here reads the reference SQL:
 * the only answer-side facts it repeats are ones the grader already shows (row counts, the expected ORDER BY keys).
 */
import type { ResultDiagnosis, SubmitResult } from "../../types";
import { parseSelect, type ParsedQuery } from "./sqlClauses";
import { maskSql } from "./sqlMask";

export type BlamedClause = "SELECT" | "DISTINCT" | "FROM" | "JOIN" | "WHERE" | "GROUP BY" | "HAVING" | "ORDER BY" | "LIMIT" | "UNION";

export interface ClauseBlame {
  clause: BlamedClause;
  /** One plain sentence, shown after "Where it first went wrong:". */
  text: string;
  /** The diagnosis kind it explains. */
  kind: ResultDiagnosis["kind"];
}

/** What the learner's query contains, read once. Top-level clauses come from parseSelect; words from the masked text. */
interface Shape {
  p: ParsedQuery | null;
  /** The main SELECT has a WITH in front: joins inside the CTEs are not visible as top-level clauses. */
  cte: boolean;
  /** Top-level join kinds as written ("JOIN", "INNER JOIN", "LEFT JOIN", "CROSS JOIN" ...), the FROM item left out. */
  joins: { kind: string; on?: string; comma?: boolean }[];
  /** The FROM item itself lists tables with commas (`FROM a, b`): parseSelect marks it "FROM (comma join)". */
  commaFrom: boolean;
  where: boolean;
  having: boolean;
  groupBy: boolean;
  distinct: boolean;
  orderBy: boolean;
  limit: number | null;
  unionAll: boolean;
  union: boolean;
  code: string;
}

function shapeOf(sql: string): Shape {
  const code = maskSql(sql);
  const p = parseSelect(sql);
  const ok = !p.unsupported;
  const has = (re: RegExp) => re.test(code);
  const limit = ok && p.clauses.limit ? Number(/^\s*(\d+)/.exec(p.clauses.limit)?.[1] ?? NaN) : NaN;
  return {
    p: ok ? p : null,
    cte: ok && Boolean(p.with),
    joins: ok ? p.joins.filter((j) => j.kind !== "FROM") : [],
    commaFrom: ok && p.joins.some((j) => j.kind === "FROM (comma join)"),
    where: ok && Boolean(p.clauses.where),
    having: ok && Boolean(p.clauses.having),
    groupBy: ok && Boolean(p.clauses["group by"]),
    distinct: ok && p.distinct,
    orderBy: ok ? Boolean(p.clauses["order by"]) : has(/\border\s+by\b/i),
    limit: Number.isFinite(limit) ? limit : null,
    unionAll: has(/\bunion\s+all\b/i),
    union: has(/\bunion\b(?!\s+all\b)/i),
    code,
  };
}

const isInner = (kind: string) => /^(INNER )?JOIN$/i.test(kind);
const isOuter = (kind: string) => /^(LEFT|RIGHT|FULL)( OUTER)? JOIN$/i.test(kind);
/** The row count a diagnosis line states: "3 expected row(s) are missing …" or "… every expected row plus 2 extra …". */
const countIn = (message: string) => Number((/^(\d+)/.exec(message) ?? /\bplus (\d+) extra\b/.exec(message))?.[1] ?? NaN);
const rows = (n: number, one = "row", many = "rows") => (Number.isFinite(n) ? `${n} ${n === 1 ? one : many}` : many);

/** The clause behind one diagnosis line, or null when the query shape does not single one out. */
function blameOne(d: ResultDiagnosis, s: Shape, r: SubmitResult): Omit<ClauseBlame, "kind"> | null {
  const n = countIn(d.message);
  // type / spaces lines name their column in the message ("Column total_revenue is text …"); the others carry `column`.
  const column = d.column ?? /^Column (.+?) (?:is (?:text|a number)|differs only in spaces)/.exec(d.message)?.[1];
  const inner = s.joins.find((j) => isInner(j.kind) && !j.comma);
  const outer = s.joins.find((j) => isOuter(j.kind));
  const commaJoin = s.commaFrom || s.joins.some((j) => j.comma);
  switch (d.kind) {
    case "columns": {
      const m = d.message;
      if (/^Missing column/i.test(m)) return { clause: "SELECT", text: `Your SELECT list is missing ${m.replace(/^Missing column\(s\):\s*/i, "").replace(/\.$/, "")}.` };
      if (/^Unexpected column/i.test(m)) return { clause: "SELECT", text: `Your SELECT list has extra column(s): ${m.replace(/^Unexpected column\(s\):\s*/i, "").replace(/\.$/, "")}.` };
      if (/^Rename column/i.test(m)) return { clause: "SELECT", text: `Your SELECT list names columns differently: ${m.replace(/^Rename column\(s\):\s*/i, "")}` };
      if (/^Same columns, different order/i.test(m)) return { clause: "SELECT", text: "Your SELECT list has the right columns in the wrong order." };
      return null;
    }
    case "duplicates": {
      if (/fewer duplicate/i.test(d.message)) {
        if (s.union) return { clause: "UNION", text: "Your UNION may be removing repeated rows the answer keeps. UNION ALL keeps them." };
        if (s.distinct) return { clause: "DISTINCT", text: "Your SELECT DISTINCT may be removing repeated rows the answer keeps." };
        if (s.groupBy) return { clause: "GROUP BY", text: "Your GROUP BY may be merging rows the answer keeps apart. Check the grouping columns." };
        return null;
      }
      if (s.unionAll) return { clause: "UNION", text: "Your UNION ALL may be keeping repeated rows. UNION removes them." };
      if (s.cte) return null;
      if (s.joins.length && !s.groupBy && !s.distinct) return { clause: "JOIN", text: "Your JOIN may give one row per match, so rows repeat. Check the join keys, or whether GROUP BY or DISTINCT is needed." };
      if (s.joins.length) return { clause: "JOIN", text: "Your JOIN may be repeating rows (fan-out). Check the join keys." };
      if (s.p && !s.distinct && !s.groupBy) return { clause: "SELECT", text: "Your SELECT may be keeping repeated rows. Check whether DISTINCT or GROUP BY is needed." };
      return null;
    }
    case "order": {
      const want = r.feedback.map((f) => /^Expected order: (ORDER BY .+)$/.exec(f)?.[1]).find(Boolean);
      if (!s.orderBy) return { clause: "ORDER BY", text: want ? `Your query has no ORDER BY. The expected order is ${want}.` : "Your query has no ORDER BY, so the rows come back in any order." };
      return { clause: "ORDER BY", text: want ? `Your ORDER BY sorts differently. The expected order is ${want}.` : "Your ORDER BY sorts differently. Check the columns, the direction and tie-breaks." };
    }
    case "rounding": {
      const col = d.column ?? "the numbers";
      if (/\bround\s*\(/i.test(s.code)) return { clause: "SELECT", text: `Your SELECT may round ${col} differently. Check the number of decimals, and round once, after the aggregate.` };
      return { clause: "SELECT", text: `Your SELECT may need to round ${col}: the values differ only by rounding. Check how many decimals the question asks for.` };
    }
    case "type": {
      if (!column) return null;
      if (/is text but/i.test(d.message)) {
        const cast = /::\s*(text|varchar|character\s+varying|char)\b|\bto_char\s*\(|\bcast\s*\([\s\S]*?\bas\s+(text|varchar)\b/i.test(s.code);
        return { clause: "SELECT", text: cast ? `Your SELECT seems to cast ${column} to text. Without that cast it stays a number.` : `Your SELECT returns ${column} as text where a number is expected. Check its type (for example ::numeric).` };
      }
      return { clause: "SELECT", text: `Your SELECT returns ${column} as a number where text is expected. Check its type (::text or TO_CHAR).` };
    }
    case "spaces":
      return column ? { clause: "SELECT", text: `Your SELECT may build ${column} with extra spaces. Check TRIM, or CHAR(n) padding.` } : null;
    case "null_vs_zero":
      return /\bcoalesce\s*\(/i.test(s.code)
        ? { clause: "SELECT", text: "Your COALESCE may be changing NULL into 0 (or the other way round) where the answer does not." }
        : { clause: "SELECT", text: "Your SELECT leaves NULL where the answer has 0. Possible fix: COALESCE(…, 0) around the aggregate." };
    case "unmatched_rows":
      if (inner) return { clause: "JOIN", text: `Your ${inner.kind} probably drops ${rows(n)} with no match. Check the join type: LEFT JOIN keeps them.` };
      if (outer && s.where) return { clause: "WHERE", text: `Your WHERE may remove the unmatched rows your ${outer.kind} keeps. Check whether that condition belongs in ON.` };
      if (commaJoin && !outer) return { clause: "FROM", text: `Your comma join in FROM probably drops ${rows(n)} with no match. LEFT JOIN … ON keeps them.` };
      return null;
    case "ties":
      if (s.limit !== null) return { clause: "LIMIT", text: "Your LIMIT probably keeps only some of the tied rows. The answer keeps every tie." };
      if (/\brow_number\s*\(/i.test(s.code)) return { clause: "SELECT", text: "Your ROW_NUMBER() probably keeps only one of the tied rows. RANK() or DENSE_RANK() keeps them all." };
      return null;
    case "missing_rows":
      if (s.limit !== null && r.your_row_count === s.limit && r.expected_row_count != null && s.limit < r.expected_row_count) {
        return { clause: "LIMIT", text: `Your LIMIT ${s.limit} probably cuts the result to ${rows(s.limit)}. The answer has ${r.expected_row_count}.` };
      }
      if (s.where && !s.having) return { clause: "WHERE", text: `Your WHERE probably filters out ${rows(n)} the answer keeps.` };
      if (s.having && !s.where) return { clause: "HAVING", text: `Your HAVING probably filters out ${rows(n)} the answer keeps.` };
      if (s.where && s.having) return { clause: "WHERE", text: `Your WHERE or HAVING probably filters out ${rows(n)} the answer keeps.` };
      if (inner) return { clause: "JOIN", text: `Your ${inner.kind} may drop ${rows(n)} with no match. Check the join type.` };
      return null;
    case "extra_rows": {
      if (s.limit !== null && r.your_row_count === s.limit) return { clause: "LIMIT", text: `Your LIMIT ${s.limit} may keep more rows than the answer's ${r.expected_row_count ?? "result"}.` };
      if (/each with a NULL/i.test(d.message) && outer) return { clause: "JOIN", text: `Your ${outer.kind} probably keeps ${rows(n)} the answer drops. Check the join type: an INNER JOIN drops them.` };
      // A join with no condition (CROSS JOIN, ON true, or commas with no WHERE) multiplies rows: that, not a missing WHERE, is the suspect.
      const unjoined = s.joins.find((j) => /^CROSS JOIN$/i.test(j.kind) || /^\s*true\s*$/i.test(j.on ?? ""));
      if ((unjoined || s.commaFrom) && !s.where) return { clause: !unjoined || unjoined.comma ? "FROM" : "JOIN", text: `Your query seems to join tables with no join condition, so it keeps ${rows(n)} the answer does not have. Check JOIN … ON with the matching keys.` };
      if (s.where && !s.having) return { clause: "WHERE", text: `Your WHERE probably lets through ${rows(n)} the answer drops.` };
      if (s.having && !s.where) return { clause: "HAVING", text: `Your HAVING probably lets through ${rows(n)} the answer drops.` };
      if (s.p && !s.where && !s.having && !s.cte) return { clause: "WHERE", text: `Your query has no WHERE, so it may keep ${rows(n)} the answer filters out.` };
      return null;
    }
    case "row_limit": {
      if (s.cte) return null;
      const noCondition = s.joins.find((j) => /^CROSS JOIN$/i.test(j.kind) || /^\s*true\s*$/i.test(j.on ?? ""));
      if ((noCondition || s.commaFrom) && !s.where) return { clause: !noCondition || noCondition.comma ? "FROM" : "JOIN", text: "Your query seems to join tables with no join condition, so rows multiply. Check JOIN … ON with the matching keys." };
      if (s.joins.length) return { clause: "JOIN", text: "Your JOIN may be multiplying rows. Check that its ON condition matches the right keys." };
      return null;
    }
    case "mismatch":
      return d.column ? { clause: "SELECT", text: `Your SELECT expression for ${d.column} probably differs: ${rows(n)} have other values. Check how it is built.` } : null;
    default:
      return null;
  }
}

/**
 * The clause most likely responsible for a wrong submit, from the grader's diagnosis and the learner's SQL. The first diagnosis
 * line that points at one clause wins. Null for a pass, an error, an unreadable query or when no clause is a clear suspect.
 */
export function whereItWentWrong(sql: string | null | undefined, result: SubmitResult | null | undefined): ClauseBlame | null {
  const hits = blames(sql, result);
  // Two diagnosis lines that point at different clauses: more than one thing may be wrong. Naming one would be a guess.
  if (!hits.length || new Set(hits.map((h) => h.clause)).size > 1) return null;
  return hits[0];
}

/** Every diagnosis line's clause, in diagnosis order (empty for a pass, an error, an unreadable query or no suspect). */
function blames(sql: string | null | undefined, result: SubmitResult | null | undefined): ClauseBlame[] {
  if (!sql?.trim() || !result || result.correct || !result.diagnosis?.length) return [];
  let shape: Shape;
  try {
    shape = shapeOf(sql);
  } catch {
    return [];
  }
  const out: ClauseBlame[] = [];
  for (const d of result.diagnosis) {
    const hit = blameOne(d, shape, result);
    if (!hit) continue;
    const text = result.hidden_failed ? `On the hidden test data, ${hit.text.charAt(0).toLowerCase()}${hit.text.slice(1)}` : hit.text;
    out.push({ ...hit, text, kind: d.kind });
  }
  return out;
}

/** Which situation a wrong submit is in, from the most certain to the least. */
export type DiagnosisStatus = "syntax_error" | "execution_error" | "probable_semantic" | "result_mismatch" | "unknown";

export interface ClauseDiagnosis {
  status: DiagnosisStatus;
  /** The qualified heading: "Confirmed syntax error", "Most likely issue", "Result mismatch", "Cause unknown" … */
  label: string;
  /** One or two plain sentences. Never a statement of certainty about a heuristic, never the reference SQL. */
  text: string;
  /** Only for probable_semantic: the clause to check. */
  clause?: BlamedClause;
  kind?: ResultDiagnosis["kind"];
}

const SYNTAX = /syntax error|unterminated (quoted|dollar-quoted|\/\*)|zero-length delimited identifier/i;

/**
 * The qualified line under a wrong submit (H2). Null for a pass, an empty editor and a refused statement (their own message
 * already says everything). The verdict itself is the grader's; this only explains it.
 */
export function diagnoseSubmit(sql: string | null | undefined, result: SubmitResult | null | undefined): ClauseDiagnosis | null {
  if (!result || result.correct) return null;
  if (!sql?.trim() || /^(Write a query first|This statement is not allowed)/.test(result.message)) return null;
  const erred = /^Your query (has an error|errors on the hidden test data)/.test(result.message);
  if (erred) {
    const pg = result.feedback[0] ?? "";
    const hidden = /hidden test data/.test(result.message);
    if (SYNTAX.test(pg)) {
      return { status: "syntax_error", label: "Confirmed syntax error", text: "PostgreSQL could not read the query, so no rows were compared. Check the position its message names." };
    }
    return {
      status: "execution_error",
      label: "Confirmed execution error",
      text: hidden
        ? "Your query runs on the sample data but PostgreSQL stops it on the hidden test data (see its message). Possible cause: a value or a missing match the sample data does not have."
        : "PostgreSQL stopped the query (see its message), so no rows were compared.",
    };
  }
  const hits = blames(sql, result);
  const clauses = new Set(hits.map((h) => h.clause));
  if (hits.length && clauses.size === 1) {
    const h = hits[0];
    return { status: "probable_semantic", label: `Most likely issue, check this clause: ${h.clause}`, text: h.text, clause: h.clause, kind: h.kind };
  }
  if (result.diagnosis?.length) {
    return {
      status: "result_mismatch",
      label: "Result mismatch",
      text: clauses.size > 1
        ? "The rows differ in more than one way (see why above), so no single clause is named. Possible cause: more than one mistake. Fix one difference at a time and submit again."
        : "Your query runs, but its rows differ from the expected result (see why above). No single clause stands out: compare each clause with the question.",
    };
  }
  return { status: "unknown", label: "Cause unknown", text: "The rows differ from the expected result, but the grader could not say how. Compare your columns, filters and joins with the question." };
}
