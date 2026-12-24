/**
 * One notebook section: hand-written heading (kicker badge + hand underline), the blocks in order, margin notes in a side
 * gutter on wide sheets (inline and indented on narrow ones), `two-col` / `wide` layouts, and spoiler gating.
 * The root carries data-vn-section="<id>" (contract §5). The page wraps it in the #vn-<id> anchor (D), so no id here.
 */
import type { NoteBlock, NoteId, NoteSection } from "../../../lib/vnotes/types";
import { toneInkCss } from "../../../lib/vnotes/diagrams/palette";
import { NoteBlockView, SpoilerGate } from "./NoteBlockView";
import { Badge, HandUnderline, ToneGlyph } from "./marks";
import { Md } from "./Md";

export interface NoteSectionViewProps {
  noteId: NoteId;
  section: NoteSection;
  index: number;
  /** Show spoiler content (solution revealed or solved). */
  revealSpoilers?: boolean;
  onRevealSpoilers?: () => void;
  /** Optional diagram width hint before measurement (e.g. a phone-width prerender); defaults to the per-layout hint. */
  diagramWidth?: number;
}

/** Diagram width hint per layout, before the container is measured. */
const WIDTH_HINT = { single: 640, wide: 880, "two-col": 420 } as const;

interface Row { main: { block: NoteBlock; index: number } | null; margins: { block: NoteBlock; index: number }[] }
/** Attach every margin note to the block before it (or the first block when the section starts with one). */
export function groupRows(blocks: NoteBlock[]): Row[] {
  const rows: Row[] = [];
  let pending: Row["margins"] = [];
  blocks.forEach((block, index) => {
    if (block.type === "margin") {
      if (rows.length) rows[rows.length - 1].margins.push({ block, index });
      else pending.push({ block, index });
      return;
    }
    rows.push({ main: { block, index }, margins: pending });
    pending = [];
  });
  if (pending.length) rows.push({ main: null, margins: pending });
  return rows;
}

export function NoteSectionView({ noteId, section, index, revealSpoilers, onRevealSpoilers, diagramWidth }: NoteSectionViewProps) {
  const layout = section.layout ?? "single";
  const tone = section.tone && section.tone !== "graphite" && section.tone !== "highlight" ? section.tone : null;
  const ink = toneInkCss(tone);
  const headId = `vnh-${section.id}`;
  const seed = `${noteId}#${section.id}`;
  const hidden = !!section.spoiler && !revealSpoilers;
  const rows = groupRows(section.blocks);
  return (
    <section className="vn-section" data-vn-section={section.id} data-layout={layout} aria-labelledby={headId} data-index={index}>
      <header className="vn-sec-head">
        {section.kicker && <Badge n={section.kicker} seed={`${seed}#k`} size="lg" color={ink} />}
        <h2 id={headId} className="vn-h2" style={{ color: ink }}>
          <span className="vn-h2-text" data-vn-anim="text"><Md md={section.heading} /></span>
          {tone && <ToneGlyph tone={tone} seed={`${seed}#g`} />}
          <HandUnderline seed={`${seed}#u`} color={ink} />
        </h2>
      </header>
      {hidden ? (
        <SpoilerGate what="section" onReveal={onRevealSpoilers} />
      ) : (
        <div className="vn-sec-body">
          {rows.map((r, ri) => (
            <div key={ri} className={`vn-row${r.margins.length ? " vn-row-m" : ""}`}>
              {r.main && (
                <div className="vn-main">
                  <NoteBlockView block={r.main.block} noteId={noteId} sectionId={section.id} index={r.main.index}
                    revealSpoilers={revealSpoilers} onRevealSpoilers={onRevealSpoilers} width={diagramWidth ?? WIDTH_HINT[layout]} />
                </div>
              )}
              {r.margins.length > 0 && (
                <div className="vn-gutter">
                  {r.margins.map((m) => (
                    <NoteBlockView key={m.index} block={m.block} noteId={noteId} sectionId={section.id} index={m.index} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
