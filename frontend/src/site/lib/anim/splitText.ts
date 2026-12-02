/**
 * Split text for typography animation without losing the text. Pure and deterministic (same output on server and client).
 * The component that renders the pieces (`components/anim/SplitText.tsx`) keeps the real string readable for screen readers
 * and copy; this module only decides how the string breaks apart.
 */
export type SplitMode = "chars" | "words";
export type SplitPiece = { text: string; /** Index among animatable pieces (spaces do not count). */ index: number; /** Index of the word this piece belongs to. */ word: number };
export type SplitWord = { word: number; pieces: SplitPiece[] };

/** Split into words, each holding its pieces: one piece per word, or one per character (by code point, so emoji stay whole). */
export function splitText(text: string, mode: SplitMode = "words"): SplitWord[] {
  const words = text.split(/\s+/).filter(Boolean);
  let index = 0;
  return words.map((w, word) => ({
    word,
    pieces: (mode === "chars" ? Array.from(w) : [w]).map((t) => ({ text: t, index: index++, word })),
  }));
}

/** The text a split reproduces: words joined by one space. Equal to the input with whitespace collapsed. */
export const joinSplit = (words: SplitWord[]): string => words.map((w) => w.pieces.map((p) => p.text).join("")).join(" ");

/** Number of animatable pieces. */
export const pieceCount = (words: SplitWord[]): number => words.reduce((n, w) => n + w.pieces.length, 0);
