/**
 * The Visual Notes markdown subset (types.ts `Md`): **bold**, *italic*, `code`, [label](href). Nothing else, and never raw
 * HTML: every character that is not one of these marks is rendered as text by React (so "<b>" shows as "<b>").
 * Links: internal paths ("/questions") use react-router <Link>; http(s) links open in a new tab; "#anchor" stays a plain
 * anchor; any other scheme (javascript:, data:, ...) is dropped and only the label is shown.
 * Tokenizing lives in lib/vnotes/inline.ts, shared with the SVG and PDF renderers.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { inlineTokens, linkKind, type InlineToken, type LinkKind } from "../../../lib/vnotes/inline";

export { linkKind };
export type { LinkKind };

function render(tokens: InlineToken[], key: string): ReactNode[] {
  return tokens.map((t, i) => {
    const k = `${key}-${i}`;
    if (t.type === "text") return t.value;
    if (t.type === "code") return <code key={k} className="vn-ic">{t.value}</code>;
    if (t.type === "strong") return <strong key={k}>{render(t.children, k)}</strong>;
    if (t.type === "em") return <em key={k}>{render(t.children, k)}</em>;
    const label = render(t.children, k);
    if (t.kind === "internal") return <Link key={k} to={t.href} className="vn-a">{label}</Link>;
    if (t.kind === "anchor") return <a key={k} href={t.href} className="vn-a">{label}</a>;
    if (t.kind === "external") return <a key={k} href={t.href} className="vn-a" target="_blank" rel="noopener noreferrer">{label}</a>;
    return <span key={k}>{label}</span>;
  });
}

export function mdNodes(src: string, key = "m"): ReactNode[] {
  return render(inlineTokens(src), key);
}

export function Md({ md }: { md: string }) {
  return <>{mdNodes(md)}</>;
}
