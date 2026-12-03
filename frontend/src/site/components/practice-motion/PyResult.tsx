import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import type { TaskResult, TestCounts } from "../../lib/tasks";
import { VerdictBurst } from "./SqlRunFx";
import { fillFraction, pyVerdictText, staggerDelay, visibleFailures } from "./logic";
import "../../styles/anim.css";
import "./practiceMotion.css";

type Result = TaskResult & { counts?: Record<string, TestCounts> };

/** passed and total over every group that ran (visible, and hidden when it ran). Hidden tests contribute counts only, never text. */
export function passTotals(counts: Record<string, TestCounts> | undefined): { passed: number; total: number } {
  let passed = 0;
  let total = 0;
  for (const g of Object.values(counts ?? {})) { passed += g.passed; total += g.total; }
  return { passed, total };
}

/** A segmented meter: tests passed over tests run. Mounts empty and fills once (transform), so it plays on every new result. */
function PassMeter({ passed, total }: { passed: number; total: number }) {
  const [go, setGo] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGo(true));
    return () => cancelAnimationFrame(id);
  }, []);
  if (total <= 0) return null;
  return (
    <span className="flex items-center gap-2 font-mono text-xs font-normal text-ink-muted" data-testid="py-pass-meter">
      <span className="tabular-nums">{passed}/{total} checks</span>
      <span className="pm-fill w-20" data-seen={go ? "true" : "false"} role="progressbar" aria-label="Checks passed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={passed}>
        <span className="pm-fill__bar" style={{ "--pm-p": fillFraction(passed, total), background: passed === total ? "rgb(var(--color-success))" : "rgb(var(--color-danger))" } as CSSProperties} />
      </span>
    </span>
  );
}

/** The first failed visible tests with what the code returned. One row per test: the assert, then "Got" with the value. */
export function PyGotRows({ counts }: { counts: Record<string, TestCounts> | undefined }) {
  const fails = visibleFailures(counts);
  if (!fails.length) return null;
  return (
    <ul className="space-y-1.5" aria-label="Failed tests" data-testid="py-got-rows">
      {fails.map((f, i) => (
        <li key={i} className="pm-row pm-got" style={{ "--pm-i": staggerDelay(i, 1) } as CSSProperties}>
          <p className="text-ink"><span className="pm-got__label">Test</span><code>{f.test.replace(/\s+/g, " ")}</code></p>
          {f.got !== undefined && <p className="mt-0.5 text-danger"><span className="pm-got__label">Got</span><code data-testid="py-got-value">{f.got}</code></p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * The Tests tab body after a check: verdict line (the icon pops on a pass), a meter of checks passed, the message, the rows
 * of failed tests with the value the code returned (`got`), then the raw output and the diagnoser's help (children).
 * All text is the same as before; the meter and the rows are additions. The parent replays the arrival through `ResultArrival`.
 */
export function PyTestResult({ result, children }: { result: Result; children?: ReactNode }) {
  const { passed, total } = passTotals(result.counts);
  const v = pyVerdictText(passed, total, result.ok);
  return (
    <>
      {/* The strike's words: TESTS PASS 5/5 or TESTS FAIL 3/5, with a glyph. Green and red, never ember against amber. */}
      <p className="pm-verdict" data-kind={v.kind} data-testid="py-verdict">
        <VerdictBurst>{result.ok ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}</VerdictBurst>
        <span>{v.text}</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
        <span className={result.ok ? "text-success" : "text-danger"}>{result.ok ? "All Tests Passed!" : "Tests Incomplete"}</span>
        {result.ms !== undefined && <span className="font-mono text-xs font-normal text-ink-muted">({Math.round(result.ms)} ms)</span>}
        <PassMeter passed={passed} total={total} />
      </div>
      <p className={`border-l-2 py-1 pl-3 text-xs ${result.ok ? "border-success text-ink" : "border-danger text-ink"}`}>{result.message}</p>
      {!result.ok && <PyGotRows counts={result.counts} />}
      {result.output && (
        <pre className="max-h-24 overflow-auto bg-surface-soft p-2 text-[11px] text-ink-muted">{result.output}</pre>
      )}
      {children}
    </>
  );
}
