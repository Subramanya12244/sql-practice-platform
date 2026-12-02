import { createElement, useMemo, type ElementType } from "react";
import { splitText, type SplitMode } from "../../lib/anim/splitText";
import "../../styles/anim.css";

/**
 * Animated-typography markup that keeps the real text. The accessible, copyable, crawlable string is one visually-hidden
 * span (`sr-only`); the visual copy is split into word or character spans marked `data-split-piece` (for GSAP) and hidden from
 * assistive technology with `aria-hidden`, so a screen reader reads the sentence once, not letter by letter. Server HTML and
 * the first client render show every piece in its final place: animation, if any, starts after hydration (see useSplitReveal).
 * Pass `as="h1"` (or any element) so the heading semantics stay on the real element.
 */
export function SplitText({ text, as = "span", mode = "words", mask = false, className = "", pieceClassName = "" }: {
  text: string;
  as?: ElementType;
  mode?: SplitMode;
  /** Clip each word so pieces can slide up from below its baseline. */
  mask?: boolean;
  className?: string;
  pieceClassName?: string;
}) {
  const words = useMemo(() => splitText(text, mode), [text, mode]);
  return createElement(
    as,
    { className, "data-split": mode },
    <span className="sr-only">{text}</span>,
    <span aria-hidden="true" className={mask ? "df-split df-split--mask" : "df-split"}>
      {words.map((w, i) => (
        <span key={w.word}>
          <span className="df-split__word">
            {w.pieces.map((p) => <span key={p.index} className={`df-split__piece ${pieceClassName}`} data-split-piece="">{p.text}</span>)}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>,
  );
}
