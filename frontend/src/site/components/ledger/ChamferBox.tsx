import type { ElementType, ReactNode } from "react";

export type ChamferCorner = "tr" | "tl" | "br" | "bl";
export type ChamferSize = "sm" | "md" | "lg";

const CORNER: Record<ChamferCorner, string> = { tr: "chamfer", tl: "chamfer-tl", br: "chamfer-br", bl: "chamfer-bl" };
const SIZE: Record<ChamferSize, string> = { sm: "chamfer-sm", md: "", lg: "chamfer-lg" };

/** The class string for a chamfered element, for places that cannot use the component (a Link, a table cell). */
export function chamferClass(corner: ChamferCorner = "tr", size: ChamferSize = "md", bordered = false) {
  return [CORNER[corner], SIZE[size], bordered ? "chamfer-edge" : ""].filter(Boolean).join(" ");
}

/**
 * A panel with one 45 degree cut corner. With `bordered` (the default) it draws a 1 px hairline border and carries it round the cut.
 * A box is a quiet raised surface: no shadow, no glow, no rounding. Use it where a panel is needed (an editor frame, a result set,
 * a callout); a list of rows is a ledger, not a stack of boxes.
 */
export function ChamferBox({ corner = "tr", size = "md", bordered = true, as, className = "", children }: { corner?: ChamferCorner; size?: ChamferSize; bordered?: boolean; as?: ElementType; className?: string; children?: ReactNode }) {
  const Tag = as ?? "div";
  return (
    <Tag data-chamfer={corner} className={`${chamferClass(corner, size, bordered)} bg-surface-raised ${bordered ? "border border-surface-border" : ""} ${className}`}>
      {children}
    </Tag>
  );
}
