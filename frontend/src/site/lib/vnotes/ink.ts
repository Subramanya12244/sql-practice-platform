/**
 * Visual Notes ink palette (stage 0 contract). One meaning per colour, everywhere (web, PDF, SVG export).
 * Every tone pairs its colour with a non-colour cue so a grayscale print keeps the meaning:
 * the cue is drawn by the design system (label + glyph for callouts, line style for diagram strokes).
 * Values chosen for >= 4.5:1 contrast on white paper (text); `highlight` is a fill only.
 */
import type { Tone } from "./types";

export interface InkTone { ink: string; wash: string; label: string; glyph: string; dash: string | null }

export const INK: Record<Tone, InkTone> = {
  graphite: { ink: "#2a2a2e", wash: "#f1f1ef", label: "", glyph: "", dash: null },
  definition: { ink: "#1d5fa6", wash: "#e6f0fb", label: "DEFINITION", glyph: "≡", dash: null },
  result: { ink: "#237a4b", wash: "#e5f4ea", label: "KEY POINT", glyph: "✓", dash: null },
  warning: { ink: "#b4500e", wash: "#fdf0e4", label: "WATCH OUT", glyph: "!", dash: "6 4" },
  advanced: { ink: "#6a3d9a", wash: "#f1eaf8", label: "ADVANCED", glyph: "★", dash: "2 3" },
  highlight: { ink: "#2a2a2e", wash: "#ffe46b", label: "", glyph: "", dash: null },
};
/** Callout tone "tip" (not a Tone) maps to the definition blue with its own label. */
export const TIP: InkTone = { ink: "#1d5fa6", wash: "#eef5fc", label: "TIP", glyph: "→", dash: null };

/** Paper colours. Print-friendly: the PDF never fills the page background (plain white), rules are very light. */
export const PAPER = { sheet: "#fffefb", rule: "#d9e3ee", margin: "#efc7c7", dot: "#cfd6de", grid: "#e3e9f0" } as const;

/** Font families (web CSS names). The PDF registers fonts under the same logical names, see VISUAL_NOTES_CONTRACT.md. */
export const VN_FONTS = { hand: "VN Hand", text: "VN Text", mono: "VN Mono" } as const;
