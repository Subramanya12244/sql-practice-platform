/**
 * Shared frame for every Knowledge Library widget (D2): title, "Conceptual simulation" badge, optional scenario picker, the
 * stage (rendered by the widget for the current step), a narrated live region, step controls and a text list of every step.
 *
 * Accessibility: native buttons (44×44), radio scenario picker (arrow keys), Left/Right/Home/End/Space shortcuts anywhere in
 * the widget except inside form fields, aria-live narration of each step, and the full step list as text (works without
 * animation). Motion: play advances one step on a timer only after the learner presses Play; a step change swaps state (no
 * movement), and CSS colour transitions are off under reduced motion (OS or Motion Studio).
 * Lives only in lazy widget chunks; never import it from an entry module.
 */
import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { initialPlayback, playbackReducer, keyAction } from "../../../lib/visual/playback";
import { useReducedMotionGate } from "../../../lib/anim/motionGate";
import type { WidgetId } from "../../../lib/klib/types";
import { SIMULATION_LABEL, SIMULATION_TITLE, type Scenario, type WidgetStep } from "../../../lib/klib/widgets/core";
import { VERIFIED_NOTE, WIDGET_META } from "../../../lib/klib/widgets/meta";
import css from "./widgets.css?inline";

export interface WidgetProps {
  caption?: string;
  /** Move focus to the widget title after mount (the learner pressed "Start interactive explanation"). */
  autoFocus?: boolean;
}

/** Milliseconds per step while playing: long enough to read the narration. */
export const PLAY_STEP_MS = 2600;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyScenario = Scenario<any>;
type StepOf<C extends AnyScenario> = C["steps"][number];

interface ShellProps<C extends AnyScenario> extends WidgetProps {
  id: WidgetId;
  scenarios: C[];
  /** Legend of the scenario picker, e.g. "Join type". Hidden when there is one scenario. */
  scenarioLabel?: string;
  initialScenario?: string;
  render: (step: StepOf<C>, index: number, scenario: C) => ReactNode;
  /** Optional widget-specific CSS (an `?inline` string). */
  extraCss?: string;
}

const FORM_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

export function WidgetShell<C extends AnyScenario>({ id, caption, autoFocus, scenarios, scenarioLabel = "Scenario", initialScenario, render, extraCss }: ShellProps<C>) {
  const meta = WIDGET_META[id];
  const uid = useId();
  const [scenarioId, setScenarioId] = useState(initialScenario ?? scenarios[0].id);
  const scenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0];
  const steps: WidgetStep[] = scenario.steps;
  const [pb, dispatch] = useReducer(playbackReducer, steps.length, initialPlayback);
  const gate = useReducedMotionGate();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { dispatch({ type: "count", count: steps.length }); dispatch({ type: "restart" }); }, [scenarioId, steps.length]);
  useEffect(() => {
    if (!pb.playing) return;
    const t = window.setTimeout(() => dispatch({ type: "tick" }), PLAY_STEP_MS);
    return () => window.clearTimeout(t);
  }, [pb.playing, pb.index]);
  useEffect(() => { if (autoFocus) titleRef.current?.focus(); }, [autoFocus]);

  const index = Math.min(pb.index, steps.length - 1);
  const step = steps[index];
  const atEnd = index >= steps.length - 1;

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (FORM_TAGS.has(t.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    if ((e.key === " " || e.key === "Enter") && (t.tagName === "BUTTON" || t.tagName === "SUMMARY" || t.tagName === "A")) return;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && t.closest("[data-klw-scroll]") && t.closest("[data-klw-scroll]")!.scrollWidth > t.closest("[data-klw-scroll]")!.clientWidth) return;
    const a = keyAction(e.key);
    if (!a) return;
    e.preventDefault();
    dispatch(a);
  };

  return (
    <section className="klw" data-widget={id} data-reduced={gate.ready && gate.reduced ? "true" : undefined} aria-labelledby={`${uid}-t`} onKeyDown={onKey}>
      <style dangerouslySetInnerHTML={{ __html: css + (extraCss ?? "") }} />
      <div className="klw-head">
        <h3 className="klw-title" id={`${uid}-t`} ref={titleRef} tabIndex={-1}>{meta.title}</h3>
        <span className="klw-badge" title={SIMULATION_TITLE}>{SIMULATION_LABEL}</span>
      </div>
      {caption ? <p className="klw-caption">{caption}</p> : null}
      {scenarios.length > 1 ? (
        <fieldset className="klw-scen">
          <legend>{scenarioLabel}</legend>
          <div className="klw-scen-opts">
            {scenarios.map((s) => (
              <label key={s.id}>
                <input type="radio" name={`${uid}-scen`} value={s.id} checked={s.id === scenario.id} onChange={() => setScenarioId(s.id)} />
                {s.label}
              </label>
            ))}
          </div>
          <p className="klw-scen-blurb">{scenario.blurb}</p>
        </fieldset>
      ) : <p className="klw-scen-blurb">{scenario.blurb}</p>}

      <div className="klw-stage" data-klw-scroll="" role="group" aria-label={`Diagram for step ${index + 1}: ${step.title}`}>
        {render(step as StepOf<C>, index, scenario)}
      </div>

      <p className="klw-narr" aria-live="polite" aria-atomic="true">
        <strong>Step {index + 1} of {steps.length}: {step.title}</strong>
        {step.text}
      </p>

      {/* aria-disabled, not disabled: a disabled button drops keyboard focus to <body> when the last step is reached (QA D-13). */}
      <div className="klw-ctrls" role="group" aria-label="Step controls (Left and Right arrow keys step, Space plays or pauses, Home resets)">
        <button type="button" className="klw-btn" onClick={() => { if (!(index === 0 && !pb.playing)) dispatch({ type: "restart" }); }} aria-disabled={index === 0 && !pb.playing} aria-label="Reset to the first step">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>
          <span>Reset</span>
        </button>
        <button type="button" className="klw-btn" onClick={() => { if (index > 0) dispatch({ type: "prev" }); }} aria-disabled={index === 0} aria-label="Previous step">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button type="button" className="klw-btn is-primary" onClick={() => dispatch({ type: "toggle" })} aria-label={pb.playing ? "Pause" : atEnd ? "Play from the start" : "Play"}>
          {pb.playing
            ? <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            : <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>}
          <span>{pb.playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className="klw-btn" onClick={() => { if (!atEnd) dispatch({ type: "next" }); }} aria-disabled={atEnd} aria-label="Next step">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>
        <span className="klw-count" aria-hidden="true">{index + 1} / {steps.length}</span>
        <input className="klw-range" type="range" min={0} max={Math.max(0, steps.length - 1)} value={index} disabled={steps.length < 2}
          onChange={(e) => dispatch({ type: "seek", index: Number(e.target.value) })} aria-label="Step" aria-valuetext={`Step ${index + 1} of ${steps.length}: ${step.title}`} />
      </div>

      <details className="klw-all">
        <summary>All {steps.length} steps as text</summary>
        <ol>
          {steps.map((s, i) => <li key={i} aria-current={i === index ? "step" : undefined}><strong>{s.title}.</strong> {s.text}</li>)}
        </ol>
      </details>
      {meta.verified ? <p className="klw-verified">{VERIFIED_NOTE[meta.verified]}</p> : null}
      {gate.ready && gate.reduced ? <p className="klw-note">Reduced motion is on: steps change without animation and nothing plays by itself.</p> : null}
    </section>
  );
}
