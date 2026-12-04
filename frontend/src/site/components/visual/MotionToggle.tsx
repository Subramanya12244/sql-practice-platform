import { Link, useInRouterContext } from "react-router-dom";
import { useMotionConfig } from "../../lib/motion-studio/config";
import { previousMotionProfile, setMotionReduced } from "../../lib/motion-studio/store";

const PROFILE_LABEL = { minimal: "Minimal", balanced: "Balanced", expressive: "Expressive", reduced: "Reduced" } as const;

/**
 * The quick "Animations" switch (visualizer toolbars, Settings). It is a shortcut to the Motion Studio profile, not a second
 * setting: "Reduce motion" selects the Reduced Motion profile, and the other option returns to the profile that was active before
 * (Balanced if none). Everything finer (speed, individual effects, live preview) is in the Motion Studio at /settings/motion
 * (`showStudioLink` adds the link). The operating-system setting always wins: when it asks for reduced motion the first option
 * says so, and choosing it cannot turn motion back on.
 */
export function MotionToggle({ className = "", showStudioLink = false }: { className?: string; showStudioLink?: boolean }) {
  const c = useMotionConfig();
  const inRouter = useInRouterContext();
  const reducedChoice = c.prefs.profile === "reduced";
  const value = reducedChoice ? "reduce" : "profile";
  const profileLabel = c.reasons.os ? "Follow system (reduced)" : `Profile: ${PROFILE_LABEL[reducedChoice ? previousMotionProfile() : c.prefs.profile]}`;
  return (
    <span className={`inline-flex shrink-0 items-center gap-2 ${className}`}>
      <label title="Reduced motion shows rows as a static before and after view" className="inline-flex items-center gap-1 text-xs text-ink-muted">Animations
        <select aria-label="Animations" value={value} onChange={(e) => setMotionReduced(e.target.value === "reduce")} className="rounded border border-surface-border bg-surface px-1 py-0.5 text-xs text-ink">
          <option value="profile">{profileLabel}</option><option value="reduce">Reduce motion</option>
        </select>
      </label>
      {showStudioLink && (inRouter ? <Link to="/settings/motion" className="text-xs text-ink underline underline-offset-2 hover:decoration-2">Motion Studio</Link> : <a href="/settings/motion" className="text-xs text-ink underline underline-offset-2 hover:decoration-2">Motion Studio</a>)}
    </span>
  );
}
