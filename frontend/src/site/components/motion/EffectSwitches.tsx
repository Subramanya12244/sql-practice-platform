import { Switch } from "../studio";
import type { MotionReasons } from "../../lib/motion-studio/config";
import { EFFECT_KEYS } from "../../lib/motion-studio/store";
import type { MotionEffectKey, MotionEffects } from "../../lib/motion-studio/types";
import { EFFECT_INFO, lockedReason } from "./motionStudioModel";

/**
 * The effect switches. A switch that cannot do anything right now (OS reduced motion, the Reduced profile, a low-end device,
 * a touch-only device for pointer effects) is disabled, shown Off, and says why in words under its label: there is never a
 * silent dead switch. Otherwise it shows and changes the learner's own preference.
 */
export function EffectSwitches({ prefs, reasons, onChange }: { prefs: MotionEffects; reasons: MotionReasons; onChange: (key: MotionEffectKey, on: boolean) => void }) {
  return (
    <div className="divide-y divide-surface-border border border-surface-border bg-surface-raised px-3" data-testid="motion-effects">
      {EFFECT_KEYS.map((key) => {
        const info = EFFECT_INFO[key];
        const why = lockedReason(key, reasons);
        return (
          <div key={key} className="py-3">
            <Switch label={info.label} checked={why ? false : prefs[key]} disabled={why !== null} onChange={(v) => onChange(key, v)} data-testid={`effect-${key}`}
              description={<><span>{info.description}</span>{why && <span className="mt-1 block text-ink" data-testid={`effect-${key}-reason`}>{why}</span>}</>} />
          </div>
        );
      })}
    </div>
  );
}
