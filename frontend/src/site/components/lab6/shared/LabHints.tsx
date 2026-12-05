/**
 * The Phase 5 four-stage hint model for lab items (lib/learning/hintStages.ts): stages 1 to 3 are the authored hints, stage 4 is the
 * reference plus its explanation. Nothing opens until asked, only the next stage opens, one per click, and stage 4 asks once more
 * (inline, no browser dialog) because it makes a later pass assisted. Stage 4's content is passed as a render function, so it is
 * not in the DOM until requested. Each opened stage writes one hint event (emitHintEvent through evidence.ts).
 */
import { useState, type ReactNode } from "react";
import type { LabHint, LabItemRef } from "../../../lib/lab/contract";
import { HINT_STAGE_NAMES, type HintStage } from "../../../lib/learning/contract";
import { spokenText } from "../../../lib/learning/hintStages";
import { SchemaEyebrow } from "../../ledger";
import { Button } from "../../ui";
import { InlineText } from "./LabUi";
import { recordHintStage } from "./evidence";

type Stage = 1 | 2 | 3 | 4;

export function LabHints({ itemRef, hints, solution, passed, onReveal }: {
  itemRef: LabItemRef;
  hints: LabHint[];
  /** Stage 4: the reference and its explanation, rendered only once opened. */
  solution: () => ReactNode;
  /** Already passed: opening help now changes nothing earned. */
  passed: boolean;
  onReveal?: (stage: Stage) => void;
}) {
  const authored = [...hints].sort((a, b) => a.stage - b.stage).filter((h, i, all) => h.text.trim() && all.findIndex((x) => x.stage === h.stage) === i);
  const stages: Stage[] = [...authored.map((h) => h.stage), 4];
  const [opened, setOpened] = useState<Stage | 0>(0);
  const [confirming, setConfirming] = useState(false);
  const [announce, setAnnounce] = useState("");
  const next = stages.find((s) => s > opened) ?? null;

  const open = (s: Stage) => {
    setOpened(s);
    setConfirming(false);
    recordHintStage(itemRef, s);
    onReveal?.(s);
    const h = authored.find((x) => x.stage === s);
    setAnnounce(s === 4 || !h ? `Stage 4 of 4, ${HINT_STAGE_NAMES[4]}: the reference and its explanation are now shown.` : `Stage ${s} of 4, ${HINT_STAGE_NAMES[s as HintStage]}: ${spokenText(h.text)}`);
  };

  return (
    <section aria-label="Hints" data-testid="lab-hints" className="rule-heavy pt-3">
      <SchemaEyebrow className="mb-1">Hints</SchemaEyebrow>
      <p className="text-xs text-ink-muted">
        One stage at a time; nothing opens until you ask. {passed ? "You have passed this, so looking now changes nothing you earned." : "From stage 2 on, a later pass counts as assisted."}
      </p>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="lab-hint-announcer">{announce}</p>
      <ol className="mt-2 space-y-3 text-sm">
        {authored.filter((h) => h.stage <= opened).map((h) => (
          <li key={h.stage} data-stage={h.stage}>
            <p className="font-mono text-xs text-ink-faint">Stage {h.stage} of 4 · {HINT_STAGE_NAMES[h.stage]}</p>
            <p className="mt-0.5 leading-relaxed text-ink"><InlineText text={h.text} /></p>
          </li>
        ))}
        {opened === 4 && (
          <li data-stage={4} data-testid="lab-hint-solution">
            <p className="font-mono text-xs text-ink-faint">Stage 4 of 4 · {HINT_STAGE_NAMES[4]}</p>
            <div className="mt-1">{solution()}</div>
          </li>
        )}
      </ol>
      {next !== null && !confirming && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => (next === 4 && !passed ? setConfirming(true) : open(next))} data-testid="lab-hint-next">
          {next === 4 ? "Show stage 4: reference and explanation" : `Show stage ${next}: ${HINT_STAGE_NAMES[next].toLowerCase()}`}
        </Button>
      )}
      {confirming && (
        <div className="mt-3 text-sm" data-testid="lab-hint-confirm">
          <p className="text-ink">Show the reference? A pass after this counts as assisted.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => open(4)} data-testid="lab-hint-confirm-yes">Yes, show the reference</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Not yet</Button>
          </div>
        </div>
      )}
    </section>
  );
}
