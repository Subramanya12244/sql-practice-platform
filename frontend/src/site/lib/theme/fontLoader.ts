/**
 * Font readiness for Theme Studio. Every face the Studio offers is self-hosted (styles/fonts.css) or a system face, so there is
 * nothing to download or inject here: the browser fetches a self-hosted face the first time CSS uses it. This module only lets an
 * editor wait for that, so Monaco can re-measure glyphs once the code font is usable (otherwise the cursor drifts).
 */
const LOAD_TIMEOUT_MS = 4000;

/** Resolves once `stack` can render at `weight` (or after a timeout, or at once without the Font Loading API). Never rejects. */
export function whenFontReady(stack: string, weight = 400): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return Promise.resolve();
  return Promise.race([
    document.fonts.load(`${weight} 1em ${stack}`).then(() => undefined, () => undefined),
    new Promise<void>((res) => setTimeout(res, LOAD_TIMEOUT_MS)),
  ]);
}
