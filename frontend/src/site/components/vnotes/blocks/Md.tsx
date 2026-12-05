/**
 * The Visual Notes markdown subset (types.ts `Md`): **bold**, *italic*, `code`, [label](href). Nothing else, and never raw
 * HTML: every character that is not one of these marks is rendered as text by React (so "<b>" shows as "<b>").
 * Links: internal paths ("/questions") use react-router <Link>; http(s) links open in a new tab; "#anchor" stays a plain
 * anchor; any other scheme (javascript:, data:, ...) is dropped and only the label is shown.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const TOKEN = /(`[^`\n]+`)|(\*\*(?!\s)[^*\n]+?(?<!\s)\*\*)|(\*(?!\s)[^*\n]+?(?<!\s)\*)|(\[([^\]\n]+)\]\(([^)\s]+)\))/g;

export type LinkKind = "internal" | "external" | "anchor" | "unsafe";
export function linkKind(href: string): LinkKind {
  if (/^\/(?!\/)/.test(href)) return "internal";
  if (/^#[\w-]*$/.test(href)) return "anchor";
  if (/^https?:\/\//i.test(href)) return "external";
  return "unsafe";
}

export function mdNodes(src: string, key = "m"): ReactNode[] {
  const out: ReactNode[] = [];
  const s = String(src ?? "");
  let last = 0, i = 0;
  for (const m of s.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(s.slice(last, at));
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<code key={k} className="vn-ic">{m[1].slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k}>{mdNodes(m[2].slice(2, -2), k)}</strong>);
    else if (m[3]) out.push(<em key={k}>{mdNodes(m[3].slice(1, -1), k)}</em>);
    else if (m[4]) {
      const label = mdNodes(m[5], k), href = m[6];
      const kind = linkKind(href);
      if (kind === "internal") out.push(<Link key={k} to={href} className="vn-a">{label}</Link>);
      else if (kind === "anchor") out.push(<a key={k} href={href} className="vn-a">{label}</a>);
      else if (kind === "external") out.push(<a key={k} href={href} className="vn-a" target="_blank" rel="noopener noreferrer">{label}</a>);
      else out.push(<span key={k}>{label}</span>);
    }
    last = at + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Md({ md }: { md: string }) {
  return <>{mdNodes(md)}</>;
}
