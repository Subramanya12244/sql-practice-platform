/**
 * Line index for a line-by-line view: every written clause, the block it belongs to, its place in the block's logical order and
 * its place in the written order. The two numbers differ on purpose (SELECT is written first but evaluated after FROM, WHERE …).
 */
import { lineOf, type Ctx } from "./context";
import type { LineEntry } from "./types";

export function lineIndex(x: Ctx): LineEntry[] {
  const out: LineEntry[] = [];
  for (const id of x.order) {
    const b = x.m.blocks[id];
    if (!b) continue;
    const written = b.clauses.filter((c) => c.range && !c.implicit);
    const byText = [...written].sort((p, q) => p.range!.start - q.range!.start);
    for (const c of written) {
      out.push({
        line: lineOf(x.sql, c.range!.start),
        endLine: lineOf(x.sql, Math.max(c.range!.start, c.range!.end - 1)),
        range: c.range!,
        blockId: b.id,
        blockLabel: x.label(b.id),
        clause: c.kind,
        logicalStep: written.indexOf(c) + 1,
        writtenStep: byText.indexOf(c) + 1,
        steps: written.length,
      });
    }
  }
  return out.sort((p, q) => p.range.start - q.range.start || p.range.end - q.range.end || (p.blockId < q.blockId ? -1 : 1));
}
