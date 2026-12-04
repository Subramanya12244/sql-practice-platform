import { useCallback, useEffect, useRef, useState } from "react";
import { getMotionConfig } from "../../lib/motion-studio/config";
import { useMotionConfig } from "../../lib/motion-studio/config";
import "./motionStudio.css";

const BASE_MS = 1000;

/**
 * A timed bar that makes the speed setting measurable. Two bars run the same one-second move at Normal speed:
 *   CSS bar: a CSS transition whose duration is `calc(1000ms * var(--motion-scale))`, the path every stylesheet duration takes;
 *   JS bar:  a Web Animation whose duration is `dur(1000)`, the path every scripted animation takes (GSAP uses `sec()`, same scale).
 * Each reports the time it really took (measured with performance.now at its end event), so Slow reads about 1600 ms, Normal
 * 1000 and Fast 650; with motion off both jump and read 0. It reruns on mount, when the speed changes and on the Replay button.
 */
export function SpeedRuler({ runKey }: { runKey: number }) {
  const cfg = useMotionConfig();
  const cssBar = useRef<HTMLSpanElement>(null);
  const jsBar = useRef<HTMLSpanElement>(null);
  const [cssMs, setCssMs] = useState<number | null>(null);
  const [jsMs, setJsMs] = useState<number | null>(null);
  const cssStart = useRef(0);
  const anim = useRef<Animation | null>(null);

  const run = useCallback(() => {
    const now = getMotionConfig();
    const css = cssBar.current;
    const js = jsBar.current;
    if (!css || !js) return;
    setCssMs(null); setJsMs(null);
    // CSS bar: jump to the start with no transition, then let the class's own transition carry it to the end.
    css.style.transition = "none"; css.style.transform = "scaleX(0)";
    void css.offsetWidth;
    css.style.transition = "";
    cssStart.current = performance.now();
    css.style.transform = "scaleX(1)";
    if (now.reduced) { css.style.transition = "none"; setCssMs(0); }
    // JS bar.
    anim.current?.cancel();
    const t0 = performance.now();
    const ms = now.dur(BASE_MS);
    if (typeof js.animate !== "function" || ms <= 0) { js.style.transform = "scaleX(1)"; setJsMs(0); return; }
    const a = js.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: ms, easing: "linear", fill: "forwards" });
    anim.current = a;
    a.finished.then(() => setJsMs(Math.round(performance.now() - t0))).catch(() => { /* cancelled by a newer run */ });
  }, []);

  useEffect(() => { run(); return () => anim.current?.cancel(); }, [run, runKey, cfg.speedScale, cfg.reduced]);

  const label = (ms: number | null) => (ms === null ? "running" : ms === 0 ? "0 ms (motion off)" : `${ms} ms`);
  return (
    <div data-testid="speed-ruler" data-speed-scale={cfg.speedScale} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
        <span>One second at Normal speed</span>
        <button type="button" onClick={run} className="border border-[color:var(--color-border-strong)] px-2 py-1 text-xs font-medium text-ink transition-colors duration-fast hover:bg-hover/5" data-testid="speed-run">Run again</button>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs"><span className="font-medium text-ink">CSS transition</span><output data-testid="speed-css" className="tabular-nums text-ink-muted">{label(cssMs)}</output></div>
        <div className="ms-track"><span ref={cssBar} className="ms-bar ms-bar--css" onTransitionEnd={() => setCssMs(Math.round(performance.now() - cssStart.current))} /></div>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs"><span className="font-medium text-ink">Scripted animation</span><output data-testid="speed-js" className="tabular-nums text-ink-muted">{label(jsMs)}</output></div>
        <div className="ms-track"><span ref={jsBar} className="ms-bar" /></div>
      </div>
    </div>
  );
}
