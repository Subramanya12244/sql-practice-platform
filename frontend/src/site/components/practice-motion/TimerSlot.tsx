import type { ReactNode } from "react";

/**
 * Reserves the box of the solve timer in a challenge header. The timer only renders after hydration (it reads stored
 * timestamps), and on a phone its pill wraps onto a line of its own: without a reserved slot the whole page below the header
 * moved down 38 to 48 px when it appeared (the largest layout shift on the question and Python pages). The slot is empty
 * markup on the server and on the first client render, so hydration matches.
 */
export function TimerSlot({ children }: { children?: ReactNode }) {
  return <span className="inline-flex min-h-[34px] min-w-[min(100%,19.5rem)] items-center" data-testid="timer-slot">{children}</span>;
}
