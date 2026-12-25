/** Icons for the accessory bar's action keys (the bar and its customizer share them); symbol and word keys show their text. */
import { ChevronLeft, ChevronRight, IndentDecrease, IndentIncrease, Redo2, Undo2, type LucideIcon } from "lucide-react";
import type { AccessoryKey } from "../../../lib/editorTools/accessoryKeys";

export const ACTION_ICONS: Partial<Record<AccessoryKey["action"], LucideIcon>> = {
  indent: IndentIncrease,
  outdent: IndentDecrease,
  left: ChevronLeft,
  right: ChevronRight,
  undo: Undo2,
  redo: Redo2,
};
