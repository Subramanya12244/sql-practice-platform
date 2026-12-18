/**
 * Mount slots for Agent G's components on the handwritten pages (Agent B). Resolved with eager `import.meta.glob` inside the
 * lazy page chunk, exactly like components/klib/library/parts.tsx: a missing file renders the fallback, so these pages build
 * before G delivers, and no React.lazy/Suspense is used on a prerendered page.
 */
import type { ComponentType } from "react";
import type { HandwrittenNote } from "../../../lib/dual/types";
import type { DualPrinted } from "../../../lib/dual/formats";

export type FormatSwitcherProps = { sourceId: string; current: "printed" | "handwritten" | "both" };
export type StudyBothProps = { sourceId: string; note: HandwrittenNote; printed: DualPrinted | null };

const firstExport = <P,>(mods: Record<string, Record<string, unknown>>, name: string): ComponentType<P> | null =>
  (Object.values(mods)[0]?.[name] as ComponentType<P> | undefined) ?? null;

/** G's format switcher (components/dual/switcher/FormatSwitcher.tsx, named export `FormatSwitcher`). */
export const FormatSwitcherImpl = firstExport<FormatSwitcherProps>(import.meta.glob("../switcher/FormatSwitcher.tsx", { eager: true }), "FormatSwitcher");
/** G's Study both view (components/dual/both/StudyBoth.tsx, named export `StudyBoth`). */
export const StudyBothImpl = firstExport<StudyBothProps>(import.meta.glob("../both/StudyBoth.tsx", { eager: true }), "StudyBoth");
