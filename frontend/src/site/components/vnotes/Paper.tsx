/**
 * The notebook sheet. Stays light in dark mode (a sheet of paper on a dark desk), prints as plain white with no pattern.
 * Styles: plain (default), ruled, dotted, grid. All appearance is in styles/vnotes.css, which site.css imports: the note
 * pages are prerendered and their chunk loads after first paint (and never without JavaScript), so the notes CSS has to be in
 * the entry stylesheet to avoid an unstyled flash / unstyled no-JS page. See docs/roadmap/VISUAL_NOTES_A_NOTES.md.
 */
import type { ReactNode } from "react";
import type { PaperStyle } from "../../lib/vnotes/types";

export const PAPER_STYLES: readonly PaperStyle[] = ["plain", "ruled", "dotted", "grid"];

export function Paper({ style = "plain", children, className }: { style?: PaperStyle; children: ReactNode; className?: string }) {
  const s = PAPER_STYLES.includes(style) ? style : "plain";
  return (
    <div className={`vn-paper${className ? ` ${className}` : ""}`} data-vn-paper={s}>
      <div className="vn-sheet">{children}</div>
    </div>
  );
}
