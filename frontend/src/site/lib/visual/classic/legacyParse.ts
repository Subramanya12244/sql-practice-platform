/**
 * What the classic visualizer needs from the statement before it runs anything (agent D), read from a parse tree, never from a regex:
 * the statement kind, the read-only verdict (S3: Learning mode refuses data-changing SQL), and the text range of each CTE (for the
 * structure tree and its editor highlight).
 *
 * Bridge until B's `analyzeSql` lands (lib/sqlviz/analyze.ts): it returns the same `StatementInfo` shape, so `refusalFromAnalysis`
 * and the views take either. Uses the pgsql-ast-parser the page already loads (lib/sqlAst.ts) with location tracking, and B's
 * tokenizer to close each CTE body (the parser's end offset stops before a body's final ")").
 */
import type { StatementInfo, StatementKind, ReadOnlyVerdict } from "../../sqlviz/types";
import { tokenize } from "../../sqlviz/text";
import type { Range } from "./viewModel";

export interface LegacyCte {
  name: string;
  /** `name AS (…)`, the whole construct. */
  range: Range;
  /** The query inside the parentheses. */
  bodyRange: Range;
  dataModifying: boolean;
}

export interface LegacyStatement {
  statement: StatementInfo;
  statements: StatementInfo[];
  status: "ok" | "unsupported";
  ctes: LegacyCte[];
  /** The main query after WITH (or the whole statement). */
  mainRange: Range;
}

type Loc = { start: number; end: number };
type Node = { type?: string; _location?: Loc; [k: string]: unknown };

/** WITH binds a list; WITH RECURSIVE (pgsql-ast-parser) binds one statement under `alias`. */
const binds = (s: Node): Node[] => (Array.isArray(s.bind) ? (s.bind as Node[]) : s.bind && typeof s.bind === "object" ? [{ alias: s.alias, statement: s.bind } as Node] : []);

const DML = new Set(["insert", "update", "delete", "merge"]);
const DDL = new Set(["create table", "create index", "create view", "create materialized view", "create sequence", "create schema", "create function", "create type", "create extension", "alter table", "alter index", "alter sequence", "drop table", "drop index", "drop view", "drop sequence", "drop type", "drop function", "drop schema", "truncate table", "create enum", "create composite type", "comment", "create trigger", "drop trigger"]);

function kindOf(type: string | undefined): StatementKind {
  if (!type) return "unknown";
  if (type === "select") return "select";
  if (type === "union" || type === "union all") return "setop";
  if (type === "values") return "values";
  if (type === "with" || type === "with recursive") return "with";
  if (DML.has(type)) return "dml";
  if (DDL.has(type)) return "ddl";
  return "utility";
}

/** Null when the text does not parse: the caller makes no claim then (the database reports the error). */
export async function parseStatement(sql: string): Promise<LegacyStatement | null> {
  let stmts: Node[];
  try {
    const { parse } = await import("pgsql-ast-parser");
    stmts = parse(sql, { locationTracking: true }) as unknown as Node[];
  } catch {
    return null;
  }
  if (!stmts.length) return null;
  const infos = stmts.map((s): StatementInfo => {
    const loc = s._location ?? { start: 0, end: sql.length };
    const reasons: ReadOnlyVerdict["reasons"] = [];
    const kind = kindOf(s.type);
    if (kind === "dml") reasons.push({ code: "dml", detail: String(s.type).toUpperCase(), range: loc });
    else if (kind === "ddl") reasons.push({ code: "ddl", detail: String(s.type).toUpperCase(), range: loc });
    else if (kind === "utility") reasons.push({ code: "utility", detail: String(s.type ?? "statement").toUpperCase(), range: loc });
    if (kind === "with") {
      for (const b of binds(s)) {
        const st = b.statement as Node | undefined;
        if (st && DML.has(String(st.type))) reasons.push({ code: "data-modifying-cte", detail: `${String(st.type).toUpperCase()} in WITH`, range: st._location });
      }
      const inner = s.in as Node | undefined;
      if (inner && DML.has(String(inner.type))) reasons.push({ code: "dml", detail: String(inner.type).toUpperCase(), range: inner._location });
    }
    return { range: loc, kind, readOnly: { readOnly: reasons.length === 0, reasons } };
  });
  const root = stmts[0];
  const toks = tokenize(sql); // full list: `m` (matching paren) indexes it
  const ctes: LegacyCte[] = [];
  for (const b of binds(root)) {
    const alias = (b.alias as Node | undefined)?._location;
    const st = b.statement as Node | undefined;
    const sl = st?._location;
    const name = String((b.alias as Node | undefined)?.name ?? "");
    if (!alias || !sl) continue;
    // the "(" that opens the body is the last "(" before the statement starts; its match closes the body
    const open = toks.reduce((at, t, i) => (t.t !== "comment" && t.v === "(" && t.s < sl.start && t.s >= alias.end ? i : at), -1);
    const close = open >= 0 ? toks[open].m : -1;
    const bodyEnd = close >= 0 ? toks[close].s : sl.end;
    ctes.push({ name, range: [alias.start, close >= 0 ? toks[close].e : sl.end], bodyRange: [sl.start, bodyEnd], dataModifying: DML.has(String(st?.type)) });
  }
  const inner = (root.in as Node | undefined)?._location;
  const mainRange: Range = inner ? [inner.start, Math.max(inner.end, root._location?.end ?? inner.end)] : [root._location?.start ?? 0, root._location?.end ?? sql.length];
  return { statement: infos[0], statements: infos, status: infos.every((i) => i.readOnly.readOnly) ? "ok" : "unsupported", ctes, mainRange };
}
