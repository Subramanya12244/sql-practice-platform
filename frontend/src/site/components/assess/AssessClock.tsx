import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { ASSESS_RULES } from "../../lib/learning/assess";
import { formatClock } from "./assessSession";

/**
 * The countdown. It owns its one-second tick so the editor beside it is not re-rendered every second. The clock itself is
 * not a live region; a separate polite region announces only at `ASSESS_RULES.announceAtSec` (5 minutes, 1 minute, time up).
 * `endsAt` null (untimed) renders nothing.
 */
export function AssessClock({ endsAt, now = () => Date.now(), onExpire }: { endsAt: number | null; now?: () => number; onExpire: () => void }) {
  const left = (): number => (endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now()) / 1000)));
  const [sec, setSec] = useState(left);
  const [said, setSaid] = useState("");
  const done = useRef(new Set<number>());
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const s = left();
      setSec(s);
      for (const t of ASSESS_RULES.announceAtSec) {
        if (s <= t && !done.current.has(t)) {
          done.current.add(t);
          // Only the nearest threshold is spoken: a run that resumes with 40 s left says "1 minute", not "5 minutes" and "1 minute".
          if (![...ASSESS_RULES.announceAtSec].some((u) => u < t && s <= u)) {
            setSaid(t === 0 ? "Time is up. The assessment has ended." : `${t / 60} ${t === 60 ? "minute" : "minutes"} left.`);
          }
        }
      }
      if (s === 0 && !expired) { expired = true; clearInterval(id); expire.current(); }
    };
    let expired = false;
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [endsAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (endsAt === null) return null;
  return (
    <>
      <span role="timer" aria-live="off" aria-label={`${Math.ceil(sec / 60)} minutes left`} className={`inline-flex items-center gap-2 border px-3 py-1 font-mono text-base font-bold tabular-nums ${sec < 300 ? "border-warn text-warn" : "border-[color:var(--color-border-strong)] text-ink"}`}>
        <Clock className="h-4 w-4" aria-hidden /> <span aria-hidden="true">{formatClock(sec)}</span>
        {sec < 300 && <span className="text-[11px] font-semibold uppercase">low</span>}
      </span>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{said}</span>
    </>
  );
}
