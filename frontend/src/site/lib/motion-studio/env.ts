/**
 * Device and operating-system facts the motion system reads. Pure helpers plus three safe reads (each returns the calm answer
 * on the server or when `matchMedia` is missing). Kept free of React and of storage so both `config.ts` and `motionGate.ts` can
 * import it without a cycle.
 */
export type NavigatorHints = { deviceMemory?: number; hardwareConcurrency?: number; connection?: { saveData?: boolean } };

/** Pure: is this a device that should get the static experience? Unknown values never count against it. */
export function isLowEndHints(n: NavigatorHints | undefined): boolean {
  if (!n) return false;
  if (n.connection?.saveData === true) return true;
  if (typeof n.deviceMemory === "number" && n.deviceMemory > 0 && n.deviceMemory <= 2) return true;
  if (typeof n.hardwareConcurrency === "number" && n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2) return true;
  return false;
}

export function isLowEndDevice(): boolean {
  return typeof navigator !== "undefined" && isLowEndHints(navigator as unknown as NavigatorHints);
}

export const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
/** A touch-only device: the primary pointer cannot hover. Mouse, trackpad and pen-with-hover devices do not match. */
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

const matches = (q: string): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && !!window.matchMedia(q)?.matches;

/** The operating-system `prefers-reduced-motion: reduce` setting. */
export const systemReduces = (): boolean => matches(REDUCED_QUERY);
/** Hover effects need a pointer that can hover. Unknown (no matchMedia) counts as fine, like a desktop test run. */
export const hasFinePointer = (): boolean => !matches(TOUCH_ONLY_QUERY);
