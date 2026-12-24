/**
 * Python execution trace: the code on a light card with line numbers; each step is a numbered badge, "line N", the variables
 * after that line as small boxes (changed or new values drawn heavier with a green wash and a tick), and an optional note.
 * The gutter of the code repeats the step numbers next to the line each step ran, so the reader can follow the jumps.
 * Wide: code left, steps right. Narrow: code on top, steps below.
 */
import type { TraceBlock } from "../types";
import { INK } from "../ink";
import { Ctx, CODE_BG, GRAPHITE, MUTED, baseline, lineHeight, md, plain } from "./core";
import type { Drawn } from "./grid";

const CODE = 12.5, LNO = 10.5, VAR = 12, PAD = 4;

export function traceTitle(b: TraceBlock): string {
  const steps = b.steps.map((s, i) => `step ${i + 1}, line ${s.line}: ${Object.entries(s.vars).map(([k, v]) => `${k} = ${v}`).join(", ")}${s.note ? ` (${plain(s.note)})` : ""}`);
  return `Execution trace of ${b.code.split("\n").length} lines of code. ${steps.join("; ")}.`;
}

export function drawTrace(ctx: Ctx, b: TraceBlock, maxW: number): Drawn {
  const src = b.code.replace(/\t/g, "    ").split("\n");
  const lh = lineHeight(CODE, "mono");
  const stepsAt = new Map<number, number[]>();
  b.steps.forEach((s, i) => stepsAt.set(s.line, [...(stepsAt.get(s.line) ?? []), i + 1]));
  const maxBadges = Math.min(3, Math.max(0, ...[...stepsAt.values()].map((v) => v.length)));
  const gutter = 8 + maxBadges * 17 + (Math.max(0, ...[...stepsAt.values()].map((v) => v.length)) > 3 ? 18 : 0);
  const lnoW = ctx.measure(String(src.length), LNO, "mono") + 10;
  const naturalCode = Math.max(...src.map((l) => ctx.measure(l, CODE, "mono")), 80);
  const wide = maxW >= 600;
  const codeMax = wide ? Math.min(naturalCode, maxW * 0.56 - gutter - lnoW - 20) : maxW - gutter - lnoW - 20 - 2 * PAD;
  const codeInner = Math.min(naturalCode, codeMax);
  // Wrap long lines (continuation lines indented by two spaces).
  const wrapped = src.map((l) => {
    const lead = /^\s*/.exec(l)![0];
    // Room for the two-space continuation indent too.
    const parts = ctx.wrap(l.trimStart(), Math.max(40, codeInner - ctx.measure(`${lead}  `, CODE, "mono")), CODE, "mono");
    return parts.map((p, i) => (i === 0 ? lead + p : `${lead}  ${p}`));
  });
  const codeW = Math.ceil(gutter + lnoW + Math.max(...wrapped.flat().map((l) => ctx.measure(l, CODE, "mono"))) + 18);
  const codeH = Math.ceil(wrapped.reduce((a, w) => a + w.length, 0) * lh + 20);

  const panelX = wide ? PAD + codeW + 28 : PAD;
  const panelW = wide ? maxW - panelX - PAD : maxW - 2 * PAD;
  const panelTop = wide ? PAD : PAD + codeH + 22;

  const p = ctx.pen;
  let svg = "";
  // Code card.
  const s0 = ctx.step();
  svg += ctx.path(p.roundedFill(PAD, PAD, codeW, codeH, 8), { fill: CODE_BG, step: s0 });
  svg += ctx.path(p.roundedBox(PAD, PAD, codeW, codeH, 8, "code"), { stroke: GRAPHITE, width: 1.5, step: s0 });
  const sc = ctx.step();
  let y = PAD + 10;
  const lineTop = new Map<number, number>();
  wrapped.forEach((ls, i) => {
    lineTop.set(i + 1, y);
    svg += ctx.text(PAD + gutter + lnoW - 8, y + baseline(CODE, "mono"), String(i + 1), { font: "mono", size: LNO, fill: MUTED, anchor: "end", step: sc });
    ls.forEach((l, k) => {
      svg += ctx.text(PAD + gutter + lnoW, y + k * lh + baseline(CODE, "mono"), l, { font: "mono", size: CODE, step: sc });
    });
    y += ls.length * lh;
  });

  // Steps.
  let sy = panelTop;
  let prev: Record<string, string> = {};
  b.steps.forEach((st, i) => {
    const s = ctx.step();
    const n = i + 1;
    // Gutter badge at the code line.
    const lt = lineTop.get(st.line);
    const at = stepsAt.get(st.line) ?? [];
    const pos = at.indexOf(n);
    if (lt !== undefined && pos >= 0 && pos < 3) {
      const gx = PAD + 12 + pos * 17, gy = lt + lh / 2;
      svg += ctx.path(p.badge(gx, gy, 7.5, `g${i}`), { stroke: INK.definition.ink, width: 1.2, step: s });
      svg += ctx.text(gx, gy + 3.6, String(n), { font: "text", size: 9.5, bold: true, fill: INK.definition.ink, anchor: "middle", step: s });
    } else if (lt !== undefined && pos === 3) {
      svg += ctx.text(PAD + 12 + 3 * 17 - 4, lt + lh / 2 + 3.6, `+${at.length - 3}`, { font: "text", size: 9.5, fill: INK.definition.ink, step: s });
    }
    // Panel row: badge, "line N", var chips, note.
    const bx = panelX + 11, byc = sy + 11;
    svg += ctx.path(p.badge(bx, byc, 10, `b${i}`), { stroke: GRAPHITE, width: 1.5, step: s });
    svg += ctx.text(bx, byc + 4.5, String(n), { font: "hand", size: 13, bold: true, anchor: "middle", step: s });
    svg += ctx.text(panelX + 28, byc + 4.5, `line ${st.line}`, { font: "hand", size: 13.5, fill: MUTED, step: s });
    let cx = panelX + 28 + ctx.measure(`line ${st.line}`, 13.5, "hand") + 12;
    let cy = sy;
    const chipH = 22;
    let rowH = chipH;
    const sv = ctx.step();
    for (const [k, v] of Object.entries(st.vars)) {
      const changed = prev[k] !== v;
      const label = `${k} = ${v}`;
      const maxChip = panelW - 30;
      const lines = ctx.wrap(label, maxChip - 14, VAR, "mono", changed);
      const w = Math.max(...lines.map((l) => ctx.measure(l, VAR, "mono", changed))) + 14 + (changed ? 14 : 0);
      const h = lines.length * lineHeight(VAR, "mono") + 6;
      if (cx + w > panelX + panelW && cx > panelX + 30) { cx = panelX + 28; cy += rowH + 6; rowH = chipH; }
      rowH = Math.max(rowH, h);
      if (changed) svg += ctx.path(p.roundedFill(cx, cy, w, h, 5), { fill: INK.result.wash, anim: "pop", step: sv });
      svg += ctx.path(p.roundedBox(cx, cy, w, h, 5, `v${i}-${k}`), { stroke: changed ? INK.result.ink : MUTED, width: changed ? 1.5 : 1, step: sv });
      svg += ctx.lines(cx + 7, cy + 3, lines, { font: "mono", size: VAR, bold: changed, fill: GRAPHITE, step: sv }).svg;
      if (changed) svg += ctx.path(p.check(cx + w - 16, cy + h / 2 - 5, 10, `ck${i}-${k}`), { stroke: INK.result.ink, width: 1.4, step: sv });
      cx += w + 8;
      prev = { ...prev, [k]: v };
    }
    let rowBottom = cy + rowH;
    if (st.note) {
      const nl = ctx.wrap(md(st.note), panelW - 46, 13.5, "hand");
      svg += ctx.text(panelX + 30, rowBottom + 13, "→", { font: "hand", size: 13.5, fill: MUTED, step: sv });
      svg += ctx.lines(panelX + 46, rowBottom + 2, nl, { font: "hand", size: 13.5, fill: MUTED, step: sv }).svg;
      rowBottom += nl.length * lineHeight(13.5, "hand") + 4;
    }
    sy = rowBottom + 12;
  });
  const H = Math.max(PAD + codeH, sy) + PAD;
  return { svg, w: Math.ceil(Math.max(maxW, codeW + 2 * PAD)), h: Math.ceil(H) };
}
