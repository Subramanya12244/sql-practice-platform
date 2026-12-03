import type { CSSProperties } from "react";

/**
 * The real key of a row, hung in the margin: a Northwind order id, a question number, a row count. It is data, so it is read out.
 * Never use it for 01 02 03 decoration (use SchemaEyebrow section for real parts). `width` is in ch (default 3.5).
 */
export function RowGutter({ value, label, width, className = "" }: { value: string | number; label?: string; width?: number; className?: string }) {
  return (
    <span
      data-testid="row-gutter"
      className={`row-gutter ${className}`}
      style={width ? ({ "--gutter-w": `${width}ch` } as CSSProperties) : undefined}
      {...(label ? { "aria-label": `${label} ${value}` } : {})}
    >
      {value}
    </span>
  );
}
