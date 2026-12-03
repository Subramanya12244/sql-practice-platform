export type RuleWeight = "heavy" | "row" | "strong";

const CLASS: Record<RuleWeight, string> = { heavy: "rule-heavy", row: "rule-row", strong: "rule-row-strong" };

/**
 * A ledger rule. "heavy" (3 px, ink) goes above a section; "row" (1 px hairline) goes between rows; "strong" is a 1 px rule at
 * control-edge contrast. Decorative by default (a separator carries no meaning a screen reader needs); pass `separator` when it
 * divides two real regions.
 */
export function Rule({ weight = "row", separator = false, className = "" }: { weight?: RuleWeight; separator?: boolean; className?: string }) {
  return separator ? <hr className={`${CLASS[weight]} ${className}`} /> : <div aria-hidden="true" className={`${CLASS[weight]} ${className}`} />;
}
