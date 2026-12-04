import { useState } from "react";
import { EffectSwitches } from "../components/motion/EffectSwitches";
import { MotionPreview } from "../components/motion/MotionPreview";
import { ProfilePicker } from "../components/motion/ProfilePicker";
import { effectCount, SPEED_INFO, stateSummary } from "../components/motion/motionStudioModel";
import { ControlGroup, Notice, Segmented, StudioPage } from "../components/studio";
import { Button } from "../components/ui";
import { useMotionConfig } from "../lib/motion-studio/config";
import { resetMotionPrefs, setMotionEffect, setMotionProfile, setMotionSpeed } from "../lib/motion-studio/store";

/**
 * Motion Studio (/settings/motion): choose a profile, the speed and each effect, and watch the real primitives react in the live
 * preview. Everything is stored in this browser only (`sqlp.motionStudio.v1`). The operating-system reduced-motion setting always wins.
 */
export function MotionStudioPage() {
  const cfg = useMotionConfig();
  const [runKey, setRunKey] = useState(0);
  const replay = () => setRunKey((k) => k + 1);
  const summary = stateSummary(cfg.prefs.profile, cfg.prefs.speed, cfg.prefs.customised, effectCount(cfg.fx));
  const banner = cfg.reasons.os
    ? <Notice tone="info" title="Your system asks for reduced motion" role="status">DataForge always respects that, so every effect below is off and locked. Profile and speed are still saved for when your system setting changes.</Notice>
    : cfg.reasons.lowEnd
      ? <Notice tone="info" title="Effects are off on this device" role="status">This device saves data or has limited memory or CPU, so decorative motion stays off to keep it fast.</Notice>
      : undefined;
  return (
    <>
      <StudioPage
        data-testid="motion-studio"
        eyebrow="Settings"
        title="Motion Studio"
        description="Choose how much DataForge moves. Pick a profile, set the speed, switch individual effects, and watch the preview react at once. Saved in this browser."
        banner={banner}
        controlsLabel="Motion controls"
        previewLabel="Live motion preview"
        previewSticky={false}
        actions={<Button variant="secondary" onClick={() => { resetMotionPrefs(); replay(); }} data-testid="motion-reset">Reset to defaults</Button>}
        controls={
          <>
            <p className="text-sm text-ink-muted" role="status" aria-live="polite" data-testid="motion-summary">{summary}</p>
            <ControlGroup title="Profile" description="A profile sets every effect at once. Changing a single effect afterwards marks it Custom.">
              <ProfilePicker value={cfg.prefs.profile} custom={cfg.prefs.customised} onChange={(p) => setMotionProfile(p)} />
            </ControlGroup>
            <ControlGroup title="Speed" description="Scales every animation duration, in styles and in scripts. Normal is the designed pace.">
              <Segmented label="Animation speed" options={SPEED_INFO.map((s) => ({ value: s.id, label: s.label, description: s.description }))} value={cfg.prefs.speed} onChange={(s) => setMotionSpeed(s)} data-testid="motion-speed" />
              <p className="text-xs text-ink-muted" data-testid="motion-speed-scale">Duration multiplier: {cfg.speedScale}x</p>
            </ControlGroup>
            <ControlGroup title="Effects" description="Each switch changes real behaviour across the site, not only in the preview.">
              <EffectSwitches prefs={cfg.prefs.effects} reasons={cfg.reasons} onChange={(k, v) => setMotionEffect(k, v)} />
            </ControlGroup>
          </>
        }
        preview={
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-ink">Live preview</h2>
              <Button variant="secondary" size="sm" onClick={replay} data-testid="motion-replay">Replay preview</Button>
            </div>
            <MotionPreview runKey={runKey} />
          </div>
        }
      />
    </>
  );
}
