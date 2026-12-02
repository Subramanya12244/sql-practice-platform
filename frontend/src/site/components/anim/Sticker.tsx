import type { CSSProperties, ReactNode } from "react";
import { stickerRotation } from "../../lib/anim/stickerRotation";
import "../../styles/anim.css";

export type StickerTone = "sql" | "python" | "data-engineering" | "ember";
export type StickerState = "earned" | "locked" | "new";
const STATE_TEXT: Record<StickerState, string> = { earned: "Earned", locked: "Locked", new: "New" };

/**
 * A sticker-wall learning element (badge, milestone, concept card). It rests at a small deterministic tilt; on hover (devices
 * that hover) or keyboard focus it straightens and lifts. A tap or Enter runs the same action as a click (a link or a button),
 * so the touch and keyboard path is the primary one and hover is only the flourish. Its state is written as text ("Earned"),
 * never only a colour or tilt. Renders a link when `href` is given, a button when `onClick` is, otherwise a plain block.
 */
export function Sticker({ title, children, tone = "sql", state, href, onClick, rotation, className = "" }: {
  title: string;
  children?: ReactNode;
  tone?: StickerTone;
  state?: StickerState;
  href?: string;
  onClick?: () => void;
  /** Resting tilt in degrees. Defaults to a stable value derived from the title. */
  rotation?: number;
  className?: string;
}) {
  const style = { "--df-rot": `${rotation ?? stickerRotation(title)}deg` } as CSSProperties;
  const inner = (
    <>
      <span className="block text-sm font-semibold">{title}</span>
      {children != null && <span className="mt-1 block text-sm text-ink-muted">{children}</span>}
      {state && <span className="df-sticker__state">{STATE_TEXT[state]}</span>}
    </>
  );
  const common = { className: `df-sticker ${className}`, style, "data-tone": tone, "data-state": state ?? "plain" };
  if (href) return <a href={href} {...common}>{inner}</a>;
  if (onClick) return <button type="button" onClick={onClick} {...common}>{inner}</button>;
  return <div {...common}>{inner}</div>;
}
