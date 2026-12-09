/**
 * The step rail (the timeline's step list): FROM → JOIN → WHERE → GROUP BY → ... one button per step. With the new pipeline the
 * steps of a CTE or subquery sit under a header naming the block (S7: the step count grows with the query). Clicking a step seeks
 * the playback (the host passes `onSeek`); the rail keeps no state of its own. Only step buttons live inside the rail: headers are
 * plain text, so button i is step i.
 */
import { memo, Fragment } from "react";
import type { SourceLabel, TimelineGroup } from "../../../lib/visual/classic/viewModel";
import { SOURCE_TEXT } from "../../../lib/visual/classic/viewModel";

function RailBase({ labels, titles, index, onSeek, groups, sources, blocks }: {
  labels: string[];
  titles: string[];
  index: number;
  onSeek: (i: number) => void;
  /** Block groups (CTE, subquery, main). Headers show only when there is more than one group. */
  groups?: TimelineGroup[];
  /** Per-step source label; a step that is not "executed" says so in its tooltip and is drawn dashed. */
  sources?: SourceLabel[];
  /** Per-step block name for steps outside the main query ("CTE order_totals"); read by screen readers before the label. */
  blocks?: (string | undefined)[];
}) {
  const headerAt = new Map<number, TimelineGroup>();
  if (groups && groups.length > 1) for (const g of groups) if (g.items.length) headerAt.set(g.items[0], g);
  return (
    <ol className="vizc-rail" aria-label="Stages" data-testid="classic-step-rail" data-step-index={index}>
      {labels.map((label, i) => {
        const g = headerAt.get(i);
        const src = sources?.[i];
        return (
          <Fragment key={i}>
            {g && (
              <li className="vizc-rail-group" data-kind={g.kind}>
                <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">{g.label}{g.rows !== undefined ? ` (${g.rows.toLocaleString()} row${g.rows === 1 ? "" : "s"})` : ""}</span>
              </li>
            )}
            <li className="vizc-rail-item">
              <button type="button" onClick={() => onSeek(i)} aria-current={i === index ? "step" : undefined}
                title={src && src !== "executed" ? `${titles[i]} (${SOURCE_TEXT[src].label}: ${SOURCE_TEXT[src].title})` : titles[i]}
                data-state={i < index ? "done" : i === index ? "active" : "todo"} data-source={src}
                className={`vizc-step rounded px-2.5 py-1 text-xs font-semibold tracking-wide ${i === index ? "chamfer chamfer-sm bg-ink text-surface" : i < index ? "bg-accent-dim text-ink" : "bg-surface-soft text-ink-muted hover:text-ink"}`}>
                {blocks?.[i] && <span className="sr-only">{blocks[i]}: </span>}{label}
              </button>
              {i < labels.length - 1 && !headerAt.has(i + 1) && <span className="vizc-rail-arrow text-ink-faint" aria-hidden>→</span>}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

export const ClassicStepRail = memo(RailBase);
