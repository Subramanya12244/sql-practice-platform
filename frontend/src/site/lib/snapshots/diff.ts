/**
 * Line-based diff for the editor history panel (docs/editor-debug/briefs/E7_SCHEMA_HISTORY.md): what changed between a snapshot and
 * the text in the editor now. Pure and synchronous: common leading and trailing lines are matched first, then the middle is aligned
 * with a longest-common-subsequence table. Above `MAX_CELLS` table cells (very long, very different texts) the middle is reported as
 * removed then added, which is still correct, only less minimal, so the panel never freezes.
 */

export type DiffKind = "same" | "add" | "del";

export interface DiffLine {
  kind: DiffKind;
  text: string;
  /** 1-based line number in the old text (absent for added lines). */
  oldNo?: number;
  /** 1-based line number in the new text (absent for removed lines). */
  newNo?: number;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  /** True when the two texts are identical. */
  same: boolean;
}

/** Largest LCS table the diff builds (old middle lines × new middle lines). */
export const MAX_CELLS = 2_000_000;

const split = (text: string): string[] => (text === "" ? [] : text.replace(/\r\n?/g, "\n").split("\n"));

/** Diff `oldText` (e.g. a snapshot) against `newText` (e.g. the editor now). */
export function diffLines(oldText: string, newText: string): DiffResult {
  const a = split(oldText);
  const b = split(newText);
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;

  const out: DiffLine[] = [];
  for (let i = 0; i < pre; i++) out.push({ kind: "same", text: a[i], oldNo: i + 1, newNo: i + 1 });

  const am = a.slice(pre, a.length - suf);
  const bm = b.slice(pre, b.length - suf);
  const push = (kind: DiffKind, text: string, i: number, j: number) => {
    out.push(kind === "add" ? { kind, text, newNo: pre + j + 1 } : kind === "del" ? { kind, text, oldNo: pre + i + 1 } : { kind, text, oldNo: pre + i + 1, newNo: pre + j + 1 });
  };

  if (am.length && bm.length && am.length * bm.length <= MAX_CELLS) {
    // lcs[i][j] = LCS length of am[i..] and bm[j..], stored row-major in one typed array.
    const w = bm.length + 1;
    const lcs = new Uint32Array((am.length + 1) * w);
    for (let i = am.length - 1; i >= 0; i--) {
      for (let j = bm.length - 1; j >= 0; j--) {
        lcs[i * w + j] = am[i] === bm[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < am.length && j < bm.length) {
      if (am[i] === bm[j]) { push("same", am[i], i, j); i++; j++; }
      else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) { push("del", am[i], i, j); i++; }
      else { push("add", bm[j], i, j); j++; }
    }
    for (; i < am.length; i++) push("del", am[i], i, j);
    for (; j < bm.length; j++) push("add", bm[j], i, j);
  } else {
    am.forEach((t, i) => push("del", t, i, 0));
    bm.forEach((t, j) => push("add", t, am.length, j));
  }

  for (let k = 0; k < suf; k++) {
    const i = a.length - suf + k;
    const j = b.length - suf + k;
    out.push({ kind: "same", text: a[i], oldNo: i + 1, newNo: j + 1 });
  }
  const added = out.filter((l) => l.kind === "add").length;
  const removed = out.filter((l) => l.kind === "del").length;
  return { lines: out, added, removed, same: oldText === newText };
}

/** "+3 −1" (U+2212 minus), or "No changes". */
export function diffSummary(d: Pick<DiffResult, "added" | "removed" | "same">): string {
  if (d.same) return "No changes";
  if (!d.added && !d.removed) return "Whitespace or line endings only";
  return `+${d.added} −${d.removed}`;
}

/** A display row: a diff line, or a fold standing for `count` unchanged lines. */
export type DiffRow = DiffLine | { kind: "fold"; count: number };

/** Keep `context` unchanged lines around each change and fold the rest (long unchanged runs make the preview unreadable). */
export function foldContext(lines: DiffLine[], context = 3): DiffRow[] {
  const keep = new Array<boolean>(lines.length).fill(false);
  lines.forEach((l, i) => {
    if (l.kind === "same") return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep[k] = true;
  });
  const out: DiffRow[] = [];
  let run = 0;
  lines.forEach((l, i) => {
    if (keep[i]) {
      if (run) { out.push({ kind: "fold", count: run }); run = 0; }
      out.push(l);
    } else run++;
  });
  if (run) out.push({ kind: "fold", count: run });
  return out;
}
