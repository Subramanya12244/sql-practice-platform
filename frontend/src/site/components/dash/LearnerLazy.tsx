/**
 * The three learner-model sheets, loaded after mount. The sheets, the view rules (lib/learnerView.ts) and the ledger rows are one
 * lazy chunk, so none of it is in the entry chunk or the prerendered HTML. Until the chunk arrives (and on the server) each wrapper
 * renders the same sheet heading and the same fixed-height placeholder the real sheet shows while the model computes, so nothing
 * moves when it loads. Mounting is gated with an effect (not Suspense on the server), so the server HTML and the first client
 * render are identical.
 */
import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Sheet, Waiting } from "./DashLedgers";
import { LEARNED_COPY, NEXT_COPY, STRUGGLING_COPY } from "./learnerCopy";

type Sheets = typeof import("./LearnerSheets");

function useAfterMount() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  return on;
}

/** Wraps a lazy export: placeholder (`fallback`) on the server, on the first render and while the chunk loads. */
function lazySheet<K extends keyof Sheets>(pick: K, fallback: () => ReactNode) {
  type P = Sheets[K] extends (props: infer Q) => unknown ? Q : never;
  const Inner = lazy(() => import("./LearnerSheets").then((m) => ({ default: m[pick] as unknown as ComponentType<Record<string, unknown>> })));
  return function Wrapped(props: P) {
    const mounted = useAfterMount();
    if (!mounted) return <>{fallback()}</>;
    return <Suspense fallback={fallback()}><Inner {...(props as unknown as Record<string, unknown>)} /></Suspense>;
  };
}

const sheetFallback = (c: { id: string; title: string; note: string }, kind: "learned" | "struggling" | "next", help?: string) => (
  <Sheet id={c.id} title={c.title} note={c.note} help={help}><Waiting kind={kind} /></Sheet>
);

export const LearnedSheet = lazySheet("LearnedSheet", () => sheetFallback(LEARNED_COPY, "learned"));
export const StrugglingSheet = lazySheet("StrugglingSheet", () => sheetFallback(STRUGGLING_COPY, "struggling", "learn-revision"));
export const NextSheet = lazySheet("NextSheet", () => sheetFallback(NEXT_COPY, "next", "learn-next"));
/** /progress and /analytics: the topic ledger without a sheet around it. */
export const TopicStrength = lazySheet("TopicStrength", () => <Waiting kind="learned" />);
export const RecommendedCards = lazySheet("RecommendedCards", () => <Waiting kind="next" />);
