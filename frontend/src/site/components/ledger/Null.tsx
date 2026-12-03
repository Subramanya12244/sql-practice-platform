/** A missing value: the NULL glyph. Read out as "null" (the glyph alone is not reliably announced). */
export function Null({ className = "" }: { className?: string }) {
  return (
    <span role="img" aria-label="null" title="NULL" className={`null-glyph ${className}`}>
      {"∅"}
    </span>
  );
}
