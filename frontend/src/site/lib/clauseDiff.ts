/**
 * "Where it first went wrong": the clause of the learner's query most likely responsible for a wrong result (audit F1).
 *
 * The grader's diagnosis (lib/resultCompare.ts diagnoseResults, SubmitResult.diagnosis) says how the rows differ; this module reads
 * the learner's own SQL (lib/sqlClauses.ts parseSelect) and names the clause that explains that difference, e.g. missing unmatched
 * rows + an INNER JOIN → the JOIN. It answers only when the query shape makes one clause the clear suspect; otherwise null.
 * Display only: grading never reads it. Loaded lazily with the results panel's verdict area, so it stays out of the entry bundle.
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
  const commaJoin = s.joins.some((j) => j.comma);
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
        if (s.union) return { clause: "UNION", text: "Your UNION removes repeated rows the answer keeps. UNION ALL keeps them." };
        if (s.distinct) return { clause: "DISTINCT", text: "Your SELECT DISTINCT removes repeated rows the answer keeps." };
        if (s.groupBy) return { clause: "GROUP BY", text: "Your GROUP BY merges rows the answer keeps apart. Check the grouping columns." };
        return null;
      }
      if (s.unionAll) return { clause: "UNION", text: "Your UNION ALL keeps repeated rows. UNION removes them." };
      if (s.cte) return null;
      if (s.joins.length && !s.groupBy && !s.distinct) return { clause: "JOIN", text: "Your JOIN gives one row per match, so rows repeat. Add GROUP BY or DISTINCT, or check the join keys." };
      if (s.joins.length) return { clause: "JOIN", text: "Your JOIN repeats rows (fan-out). Check the join keys." };
      if (s.p && !s.distinct && !s.groupBy) return { clause: "SELECT", text: "Your SELECT keeps repeated rows. Add DISTINCT or GROUP BY." };
      return null;
    }
    case "order": {
      const want = r.feedback.map((f) => /^Expected order: (ORDER BY .+)$/.exec(f)?.[1]).find(Boolean);
      if (!s.orderBy) return { clause: "ORDER BY", text: want ? `Your query has no ORDER BY. Add ${want}.` : "Your query has no ORDER BY, so the rows come back in any order." };
      return { clause: "ORDER BY", text: want ? `Your ORDER BY sorts differently. The answer uses ${want}.` : "Your ORDER BY sorts differently. Check the columns, the direction and tie-breaks." };
    }
    case "rounding": {
      const col = d.column ?? "the numbers";
      if (/\bround\s*\(/i.test(s.code)) return { clause: "SELECT", text: `Your SELECT rounds ${col} differently. Round once, after the aggregate, to the same decimals: ROUND(SUM(…)::numeric, 2).` };
      return { clause: "SELECT", text: `Your SELECT does not round ${col}. Use ROUND(…::numeric, 2).` };
    }
    case "type": {
      if (!column) return null;
      if (/is text but/i.test(d.message)) {
        const cast = /::\s*(text|varchar|character\s+varying|char)\b|\bto_char\s*\(|\bcast\s*\([\s\S]*?\bas\s+(text|varchar)\b/i.test(s.code);
        return { clause: "SELECT", text: cast ? `Your SELECT casts ${column} to text. Drop that cast so it stays a number.` : `Your SELECT returns ${column} as text. Cast it to a number (::numeric).` };
      }
      return { clause: "SELECT", text: `Your SELECT returns ${column} as a number. The answer wants text (::text or TO_CHAR).` };
    }
    case "spaces":
      return column ? { clause: "SELECT", text: `Your SELECT builds ${column} with extra spaces. Use TRIM, or check CHAR(n) padding.` } : null;
    case "null_vs_zero":
      return /\bcoalesce\s*\(/i.test(s.code)
        ? { clause: "SELECT", text: "Your COALESCE changes NULL into 0 (or the other way round) where the answer does not." }
        : { clause: "SELECT", text: "Your SELECT leaves NULL where the answer has 0. Wrap the aggregate in COALESCE(…, 0)." };
    case "unmatched_rows":
      if (inner) return { clause: "JOIN", text: `Your ${inner.kind} drops ${rows(n)} with no match. Check the join type: LEFT JOIN keeps them.` };
      if (outer && s.where) return { clause: "WHERE", text: `Your WHERE removes the unmatched rows your ${outer.kind} keeps. Move that condition into ON.` };
      if (commaJoin && !outer) return { clause: "FROM", text: `Your FROM joins tables with commas, which drops ${rows(n)} with no match. Use LEFT JOIN … ON.` };
      return null;
    case "ties":
      if (s.limit !== null) return { clause: "LIMIT", text: "Your LIMIT keeps only some of the tied rows. The answer keeps every tie." };
      if (/\brow_number\s*\(/i.test(s.code)) return { clause: "SELECT", text: "Your ROW_NUMBER() keeps only one of the tied rows. RANK() or DENSE_RANK() keeps them all." };
      return null;
    case "missing_rows":
      if (s.limit !== null && r.your_row_count === s.limit && r.expected_row_count != null && s.limit < r.expected_row_count) {
        return { clause: "LIMIT", text: `Your LIMIT ${s.limit} cuts the result to ${rows(s.limit)}. The answer has ${r.expected_row_count}.` };
      }
      if (s.where && !s.having) return { clause: "WHERE", text: `Your WHERE filters out ${rows(n)} the answer keeps.` };
      if (s.having && !s.where) return { clause: "HAVING", text: `Your HAVING filters out ${rows(n)} the answer keeps.` };
      if (s.where && s.having) return { clause: "WHERE", text: `Your WHERE or HAVING filters out ${rows(n)} the answer keeps.` };
      if (inner) return { clause: "JOIN", text: `Your ${inner.kind} drops ${rows(n)} with no match. Check the join type.` };
      return null;
    case "extra_rows": {
      if (s.limit !== null && r.your_row_count === s.limit) return { clause: "LIMIT", text: `Your LIMIT ${s.limit} keeps more rows than the answer's ${r.expected_row_count ?? "result"}.` };
      if (/each with a NULL/i.test(d.message) && outer) return { clause: "JOIN", text: `Your ${outer.kind} keeps ${rows(n)} the answer drops. Check the join type: an INNER JOIN drops them.` };
      if (s.where && !s.having) return { clause: "WHERE", text: `Your WHERE lets through ${rows(n)} the answer drops.` };
      if (s.having && !s.where) return { clause: "HAVING", text: `Your HAVING lets through ${rows(n)} the answer drops.` };
      if (s.p && !s.where && !s.having && !s.cte) return { clause: "WHERE", text: `Your query has no WHERE, so it keeps ${rows(n)} the answer filters out.` };
      return null;
    }
    case "row_limit": {
      if (s.cte) return null;
      const noCondition = s.joins.find((j) => /^CROSS JOIN$/i.test(j.kind) || /^\s*true\s*$/i.test(j.on ?? ""));
      if (noCondition && !s.where) return { clause: noCondition.comma ? "FROM" : "JOIN", text: "Your query joins tables with no join condition, so rows multiply. Add JOIN … ON with the matching keys." };
      if (s.joins.length) return { clause: "JOIN", text: "Your JOIN multiplies rows. Check that its ON condition matches the right keys." };
      return null;
    }
    case "mismatch":
      return d.column ? { clause: "SELECT", text: `Your SELECT gets ${d.column} wrong in ${rows(n)}. Check the expression that builds it.` } : null;
    default:
      return null;
  }
}

/**
 * The clause most likely responsible for a wrong submit, from the grader's diagnosis and the learner's SQL. The first diagnosis
 * line that points at one clause wins. Null for a pass, an error, an unreadable query or when no clause is a clear suspect.
 */
export function whereItWentWrong(sql: string | null | undefined, result: SubmitResult | null | undefined): ClauseBlame | null {
  if (!sql?.trim() || !result || result.correct || !result.diagnosis?.length) return null;
  let shape: Shape;
  try {
    shape = shapeOf(sql);
  } catch {
    return null;
  }
  for (const d of result.diagnosis) {
    const hit = blameOne(d, shape, result);
    if (!hit) continue;
    const text = result.hidden_failed ? `On the hidden test data, ${hit.text.charAt(0).toLowerCase()}${hit.text.slice(1)}` : hit.text;
    return { ...hit, text, kind: d.kind };
  }
  return null;
}
