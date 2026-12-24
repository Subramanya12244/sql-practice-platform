/**
 * Share links for the SQL Visualizer (FE-3): `/query-visualizer?sql=<base64url UTF-8>&db=<dataset>&step=<n>` opens the same query, on
 * the same built-in dataset, at the same step, in any browser. Pure functions, no DOM: the page reads the params after hydration (the
 * site is prerendered without a query string) and decides whether to visualize.
 *
 * Safety: the SQL is capped (MAX_SHARE_SQL_BYTES of UTF-8), the encoded param is checked for its alphabet and length before decoding,
 * invalid UTF-8 and control characters are rejected, the dataset must be one of the six built-in ones (a browser-only custom dataset
 * cannot be shared) and the step is a small non-negative integer. `looksReadOnly` is a conservative pre-check: a shared statement that
 * could change data is put in the editor but never visualized automatically (the engine refuses such statements anyway).
 */

/** The datasets every browser has: Northwind plus the five built-ins in public/data/datasets/index.json. */
export const SHARE_DATASETS = ["northwind", "hr", "sales", "ecommerce", "banking", "inventory"] as const;
export type ShareDataset = (typeof SHARE_DATASETS)[number];

/** At most 4 KB of SQL (UTF-8 bytes) in a link. */
export const MAX_SHARE_SQL_BYTES = 4096;
/** base64 of MAX_SHARE_SQL_BYTES bytes, unpadded: the longest `sql` param accepted. */
export const MAX_SHARE_PARAM_CHARS = Math.ceil((MAX_SHARE_SQL_BYTES * 4) / 3);
const MAX_STEP = 9999;

export const SHARE_PATH = "/query-visualizer";

export function isShareDataset(id: string | null | undefined): id is ShareDataset {
  return typeof id === "string" && (SHARE_DATASETS as readonly string[]).includes(id);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Control characters other than tab, line feed and carriage return. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export type EncodeResult = { ok: true; param: string } | { ok: false; error: string };

/** The `sql` param for a query: base64url of its UTF-8 bytes, or why it cannot be shared. */
export function encodeShareSql(sql: string): EncodeResult {
  const text = sql.trim();
  if (!text) return { ok: false, error: "There is no query to share." };
  if (CONTROL.test(text)) return { ok: false, error: "The query contains control characters and cannot be shared." };
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_SHARE_SQL_BYTES) return { ok: false, error: `The query is too long to share (${bytes.length} bytes; the limit is ${MAX_SHARE_SQL_BYTES}).` };
  return { ok: true, param: bytesToBase64Url(bytes) };
}

/** The SQL in a `sql` param, or null when the param is missing, too long, not base64url, not UTF-8 or contains control characters. */
export function decodeShareSql(param: string | null | undefined): string | null {
  if (!param || param.length > MAX_SHARE_PARAM_CHARS || !/^[A-Za-z0-9_-]+$/.test(param) || param.length % 4 === 1) return null;
  let text: string;
  try {
    const bytes = base64UrlToBytes(param);
    if (bytes.length > MAX_SHARE_SQL_BYTES) return null;
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  text = text.trim();
  if (!text || CONTROL.test(text)) return null;
  return text;
}

export interface ShareState {
  sql: string;
  dataset: ShareDataset;
  step: number;
}

/** The share URL (absolute when `origin` is given) for a query, dataset and 0-based step. */
export function buildShareUrl(state: { sql: string; dataset: string; step?: number }, origin = ""): EncodeResult & { url?: string } {
  const enc = encodeShareSql(state.sql);
  if (!enc.ok) return enc;
  if (!isShareDataset(state.dataset)) return { ok: false, error: "Only queries on the built-in datasets can be shared; a dataset made in this browser is not available elsewhere." };
  const step = Math.max(0, Math.min(MAX_STEP, Math.floor(state.step ?? 0) || 0));
  const qs = `sql=${enc.param}&db=${state.dataset}${step ? `&step=${step}` : ""}`;
  return { ok: true, param: enc.param, url: `${origin}${SHARE_PATH}?${qs}` };
}

/**
 * The query, dataset and step a URL's search string carries, or null when there is no valid `sql` param. An unknown `db` falls back to
 * Northwind and a malformed `step` to 0, so a damaged link still opens the query.
 */
export function parseShareParams(search: string | URLSearchParams): ShareState | null {
  const p = typeof search === "string" ? new URLSearchParams(search) : search;
  const sql = decodeShareSql(p.get("sql"));
  if (sql === null) return null;
  const db = p.get("db");
  const rawStep = p.get("step");
  const step = rawStep && /^\d{1,4}$/.test(rawStep) ? Math.min(Number(rawStep), MAX_STEP) : 0;
  return { sql, dataset: isShareDataset(db) ? db : "northwind", step };
}

/**
 * Comments, string literals, quoted identifiers and dollar-quoted strings blanked in ONE left-to-right pass, so whichever token starts
 * first wins: a `--` inside a string is string text and a quote inside a comment is comment text (`SELECT '--'; DELETE …` keeps its
 * `;` and DELETE). Copied from lib/sqlRunner.ts stripComments (which also blanks identifiers here) so this module stays DB-free.
 */
function stripNoise(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    const next = sql[i + 1];
    if (c === "-" && next === "-") {
      const eol = sql.indexOf("\n", i);
      i = eol < 0 ? n : eol;
      out += " ";
    } else if (c === "/" && next === "*") {
      let depth = 1; // block comments nest in PostgreSQL
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") { depth++; i += 2; }
        else if (sql[i] === "*" && sql[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      out += " ";
    } else if (c === "'") {
      const escapes = /[eE]/.test(sql[i - 1] ?? "") && !/[\w$]/.test(sql[i - 2] ?? "");
      i++;
      while (i < n) {
        if (escapes && sql[i] === "\\") { i += 2; continue; }
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      out += " '' ";
    } else if (c === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"') {
          if (sql[i + 1] === '"') { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      out += ' "" ';
    } else if (c === "$" && !/[\w$]/.test(sql[i - 1] ?? "")) {
      const tag = /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i, i + 64))?.[0];
      if (tag) {
        const close = sql.indexOf(tag, i + tag.length);
        i = close < 0 ? n : close + tag.length;
        out += " '' ";
      } else {
        out += c;
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const WRITES = /\b(insert|update|delete|merge|upsert|drop|alter|create|truncate|grant|revoke|copy|vacuum|analyze|call|do|set|reset|lock|comment|refresh|reindex|cluster|discard|prepare|execute|deallocate|listen|notify|unlisten|load|import|begin|commit|rollback|savepoint|release|security|checkpoint|into)\b/i;

/**
 * True only for a statement that plainly reads: it starts with SELECT, WITH, VALUES, TABLE or "(" and has no data-changing or session
 * keyword outside strings and comments (SELECT ... INTO creates a table, so INTO counts). Conservative on purpose: a false "no" only
 * means the learner presses Visualize themselves.
 */
export function looksReadOnly(sql: string): boolean {
  const s = stripNoise(sql).trim().replace(/;\s*$/, "");
  if (!s || s.includes(";")) return false;
  if (!/^(\(|select\b|with\b|values\b|table\b)/i.test(s)) return false;
  return !WRITES.test(s);
}
