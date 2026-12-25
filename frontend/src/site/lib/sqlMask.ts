/**
 * The SQL with comments and string literals blanked to spaces and quoted identifiers blanked to underscores. The length never
 * changes, so an offset found in the masked text is the same offset in the original. Used by the results-panel helpers
 * (lib/clauseDiff.ts, lib/errorFix.ts) to look for keywords and names only where they are real code.
 */
export function maskSql(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;
  const blank = (from: number, to: number, ch: string) => {
    out += sql.slice(from, to).replace(/[^\n]/g, ch);
    i = to;
  };
  while (i < n) {
    const c = sql[i];
    const next = sql[i + 1];
    if (c === "-" && next === "-") {
      const eol = sql.indexOf("\n", i);
      blank(i, eol < 0 ? n : eol, " ");
    } else if (c === "/" && next === "*") {
      // Block comments nest in PostgreSQL.
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (sql[j] === "/" && sql[j + 1] === "*") { depth++; j += 2; }
        else if (sql[j] === "*" && sql[j + 1] === "/") { depth--; j += 2; }
        else j++;
      }
      blank(i, j, " ");
    } else if (c === "'") {
      // E'…' allows backslash escapes; a doubled quote is a quote in every string form.
      const escapes = /[eE]/.test(sql[i - 1] ?? "") && !/[\w$]/.test(sql[i - 2] ?? "");
      let j = i + 1;
      while (j < n) {
        if (escapes && sql[j] === "\\") { j += 2; continue; }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      blank(i, Math.min(j, n), " ");
    } else if (c === '"') {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '"') {
          if (sql[j + 1] === '"') { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      blank(i, Math.min(j, n), "_");
    } else if (c === "$" && !/[\w$]/.test(sql[i - 1] ?? "")) {
      const tag = /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i, i + 64))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        blank(i, end < 0 ? n : end + tag.length, " ");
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
