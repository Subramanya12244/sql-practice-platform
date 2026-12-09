/**
 * GROUP BY keys as text, for copy built from the legacy clause split (teach cards, sqlSteps). The structure analyzer's
 * GroupKey.resolvedExpr is the source for explain/**; this is the same rule read from the SELECT text: never "rows with the same 1".
 */
import { splitTopLevel } from "./rowFlow";

/** SELECT list items as [expression, alias]. Aliases are read only when unambiguous: `expr AS name`, or `col name` after a plain column. */
export function selectItems(select: string | undefined): { expr: string; alias?: string }[] {
  const body = (select ?? "").replace(/^\s*distinct\s+on\s*\((?:[^()]|\([^()]*\))*\)\s*/i, "").replace(/^\s*(distinct|all)\s+/i, "");
  return splitTopLevel(body).map((t) => {
    const item = t.trim();
    const as = /^([\s\S]*?)\s+as\s+("[^"]+"|[A-Za-z_][\w$]*)$/i.exec(item);
    if (as) return { expr: as[1].trim(), alias: as[2].replace(/^"|"$/g, "") };
    const bare = /^([A-Za-z_][\w$]*(?:\.[A-Za-z_][\w$]*)?)\s+("[^"]+"|[A-Za-z_][\w$]*)$/.exec(item);
    return bare ? { expr: bare[1], alias: bare[2].replace(/^"|"$/g, "") } : { expr: item };
  });
}

/**
 * GROUP BY keys for wording. An ordinal (`GROUP BY 1`) names a SELECT item; so does an output alias, but only when no input column
 * has that name (PostgreSQL prefers the input column). Without the input columns an alias is left as written: it cannot be proven.
 */
export function groupKeyMeaning(groupBy: string, select: string | undefined, inputColumns: string[] | undefined): { written: string; meant: string; resolved: boolean } {
  const items = selectItems(select);
  const inputs = inputColumns?.map((c) => c.toLowerCase());
  let resolved = false;
  const meant = splitTopLevel(groupBy).map((raw) => {
    const k = raw.trim();
    if (/^\d+$/.test(k)) {
      const it = items[Number(k) - 1];
      if (it && it.expr !== "*" && !/\.\*$/.test(it.expr)) { resolved = true; return it.expr; }
      return k;
    }
    const name = /^"[^"]+"$|^[A-Za-z_][\w$]*$/.test(k) ? k.replace(/^"|"$/g, "") : null;
    const it = name ? items.find((i) => i.alias !== undefined && i.alias.toLowerCase() === name.toLowerCase()) : undefined;
    if (it && inputs && !inputs.includes(name!.toLowerCase())) { resolved = true; return it.expr; }
    return k;
  });
  return { written: groupBy, meant: meant.join(", "), resolved };
}
