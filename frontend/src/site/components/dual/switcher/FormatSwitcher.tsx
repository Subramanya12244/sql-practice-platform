/**
 * Format switcher (Agent G): "Printed theory | Handwritten notes | Study both". One shared component for the printed pages
 * (one-line mounts), the handwritten page and Study both (B's mount slots glob this file, named export `FormatSwitcher`).
 *
 * - Without a servable note, a printed page (current="printed") gets only a "Handwritten notes · Coming soon" line (Agent D;
 *   no link, no date); the handwritten and both views render nothing.
 * - The switcher itself renders only when a handwritten note is servable for `sourceId` in this build (`hasPublished`: published; a
 *   `VITE_DF_DUAL_PREVIEW=1` build also counts draft/review notes and says so under the control). An unavailable format is
 *   never advertised.
 * - The decision is synchronous and comes from the generated status list, so the server render and hydration agree.
 * - Accessibility: a labelled <nav> of three links; the current one has aria-current="page", a ✓ glyph, bold text and an
 *   underline. Arrow keys (and Home/End) move focus between the options, Tab leaves the group; every target is 44 x 44 px.
 */
import { useRef, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { DUAL_PREVIEW, hasPublished, statusOf } from "../../../lib/dual/registry";
import { bothHref, handwrittenHref, printedHref } from "../../../lib/dual/hrefs";
import { LEARNER_LABEL } from "../../../lib/dual/status";
import css from "./switcher.css?inline";

export type DualView = "printed" | "handwritten" | "both";
export interface FormatSwitcherProps {
  /** Printed source id (LibraryEntry id): `note:joins`, `guide:cte`, `day:d001`, `shortcut:joins`... */
  sourceId: string;
  current: DualView;
  /** Smaller top margin (e.g. under a section heading on /shortcuts). */
  compact?: boolean;
  className?: string;
}

const LABEL: Record<DualView, string> = { printed: "Printed theory", handwritten: "Handwritten notes", both: "Study both" };
const VIEWS: DualView[] = ["printed", "handwritten", "both"];

/** Whether the switcher shows for a source in this build (exported for pages and tests). */
export const hasHandwritten = (sourceId: string): boolean => !!printedHref(sourceId) && hasPublished(sourceId);

export function FormatSwitcher({ sourceId, current, compact, className = "" }: FormatSwitcherProps) {
  const list = useRef<HTMLUListElement>(null);
  const printed = printedHref(sourceId);
  if (!printed) return null;
  // Agent D: a printed page whose note is not servable says "Coming soon" (no link, no date); this page IS the printed theory.
  if (!hasPublished(sourceId)) {
    return current === "printed" ? (
      <p className={`dfs-soon ${compact ? "dfs-soon--compact" : ""} ${className}`} data-testid="dual-coming-soon" data-source={sourceId}>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <span className="dfs-soon__k">{LEARNER_LABEL.published}</span> <span className="dfs-soon__v">{LEARNER_LABEL.unpublished}</span>
      </p>
    ) : null;
  }
  const href: Record<DualView, string> = { printed, handwritten: handwrittenHref(sourceId), both: bothHref(sourceId) };
  const status = statusOf(sourceId);

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % links.length
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + links.length) % links.length
        : e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    links[next].focus();
  };

  return (
    <nav className={`dfs ${compact ? "dfs--compact" : ""} ${className}`} aria-label="Study format" data-testid="dual-switcher" data-source={sourceId} data-current={current}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <span className="dfs__label" aria-hidden="true">Format</span>
      <ul className="dfs__list" ref={list} onKeyDown={onKey}>
        {VIEWS.map((v) => (
          <li key={v}>
            <Link to={href[v]} className="dfs__opt" aria-current={v === current ? "page" : undefined} data-view={v}>
              <span className="dfs__glyph" aria-hidden="true">{v === current ? "✓" : ""}</span>{LABEL[v]}
            </Link>
          </li>
        ))}
      </ul>
      {DUAL_PREVIEW && status !== "published" && (
        <span className="dfs__note" data-testid="dual-switcher-preview">Preview build: the handwritten note is {status === "review" ? "under review" : "a draft"}, not published.</span>
      )}
    </nav>
  );
}

export default FormatSwitcher;
