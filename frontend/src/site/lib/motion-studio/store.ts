/**
 * Motion Studio persistence. One JSON object under `sqlp.motionStudio.v1`, local to this browser (never inside the synced Progress
 * object). Every function is safe on the server and when storage is blocked (the choice then lives in memory for the tab).
 *
 * Migration (pure, `migrateMotionPrefs`): no valid `sqlp.motionStudio.v1` and the legacy `sqlp.visual.reduceMotion` is "reduce"
 * -> profile "reduced"; anything else -> "balanced". The legacy key keeps being written ("reduce" while the profile is reduced,
 * removed otherwise) so older code and other tabs agree. Invalid, malformed or future-versioned JSON is ignored, never repaired
 * in place and never thrown on.
 */
import { DEFAULT_MOTION_PREFS, OPTIONAL_EFFECT_KEYS, PROFILE_EFFECTS, type MotionEffectKey, type MotionEffects, type MotionPrefs, type MotionProfile, type MotionSpeed } from "./types";

export const MOTION_STORAGE_KEY = "sqlp.motionStudio.v1";
export const LEGACY_REDUCE_KEY = "sqlp.visual.reduceMotion";
/** The profile to return to when "Reduce motion" is switched off again. */
export const PREVIOUS_PROFILE_KEY = "sqlp.motionStudio.prev";
/** Fired on `window` after every write; `config.ts` listens. The legacy "visual-motion" event is fired too. */
export const MOTION_CHANGE_EVENT = "df-motion-studio";

export const MOTION_PROFILES: readonly MotionProfile[] = ["minimal", "balanced", "expressive", "reduced"];
export const MOTION_SPEEDS: readonly MotionSpeed[] = ["slow", "normal", "fast"];
export const EFFECT_KEYS = Object.keys(PROFILE_EFFECTS.balanced) as MotionEffectKey[];

const isProfile = (v: unknown): v is MotionProfile => typeof v === "string" && (MOTION_PROFILES as readonly string[]).includes(v);
const isSpeed = (v: unknown): v is MotionSpeed => typeof v === "string" && (MOTION_SPEEDS as readonly string[]).includes(v);

/** Pure: do these effects equal the profile's own row? */
export function effectsMatchProfile(effects: MotionEffects, profile: MotionProfile): boolean {
  return EFFECT_KEYS.every((k) => effects[k] === PROFILE_EFFECTS[profile][k]);
}

/** Pure: the default preferences for a profile (effects from its row, not customised). Speed is kept. */
export function prefsForProfile(profile: MotionProfile, speed: MotionSpeed = "normal"): MotionPrefs {
  return { version: 1, profile, speed, effects: { ...PROFILE_EFFECTS[profile] }, customised: false };
}

/** Pure: parse and validate stored JSON. Returns null for anything that is not a complete, current-version MotionPrefs. */
export function parseMotionPrefs(raw: string | null | undefined): MotionPrefs | null {
  if (!raw) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.version !== 1 || !isProfile(o.profile) || !isSpeed(o.speed)) return null;
  const e = o.effects;
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const effects = {} as MotionEffects;
  for (const k of EFFECT_KEYS) {
    const b = (e as Record<string, unknown>)[k];
    // A key added after the preference was saved is absent: it reads as off, so the saved choice loads unchanged.
    if (b === undefined && OPTIONAL_EFFECT_KEYS.includes(k)) { effects[k] = false; continue; }
    if (typeof b !== "boolean") return null;
    effects[k] = b;
  }
  // `customised` is derived from the effects, so a hand-edited or stale flag can never disagree with what is switched on.
  return { version: 1, profile: o.profile, speed: o.speed, effects, customised: !effectsMatchProfile(effects, o.profile) };
}

/** Pure: stored value (or null) plus the legacy key's value -> the preferences to use. See the file comment for the rule. */
export function migrateMotionPrefs(stored: string | null | undefined, legacy: string | null | undefined): MotionPrefs {
  const parsed = parseMotionPrefs(stored);
  if (parsed) return parsed;
  return legacy === "reduce" ? prefsForProfile("reduced") : { ...DEFAULT_MOTION_PREFS, effects: { ...DEFAULT_MOTION_PREFS.effects } };
}

/* ── storage access (blocked storage falls back to memory for this tab) ───────────────────────────────────────────────── */
const memory = new Map<string, string>();
let storageWorks = true;
function getItem(key: string): string | null {
  if (typeof localStorage === "undefined") return memory.get(key) ?? null;
  try { const v = localStorage.getItem(key); storageWorks = true; return v; } catch { storageWorks = false; return memory.get(key) ?? null; }
}
function setItem(key: string, value: string | null): void {
  if (value === null) memory.delete(key); else memory.set(key, value);
  if (typeof localStorage === "undefined") return;
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* blocked: memory keeps it for this tab */ }
}

/** Raw stored strings, for the config's memo key (cheap: two reads). */
export function readRawMotion(): { stored: string | null; legacy: string | null } {
  return { stored: getItem(MOTION_STORAGE_KEY), legacy: getItem(LEGACY_REDUCE_KEY) };
}

export function readMotionPrefs(): MotionPrefs {
  const { stored, legacy } = readRawMotion();
  return migrateMotionPrefs(stored, legacy);
}

function notify(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MOTION_CHANGE_EVENT));
  window.dispatchEvent(new Event("visual-motion")); // legacy listeners
}

/** Write preferences (normalised), keep the legacy key and the "previous profile" memory in step, and notify listeners. */
export function writeMotionPrefs(next: MotionPrefs): MotionPrefs {
  const before = readMotionPrefs();
  const prefs: MotionPrefs = { version: 1, profile: next.profile, speed: next.speed, effects: { ...next.effects }, customised: !effectsMatchProfile(next.effects, next.profile) };
  setItem(MOTION_STORAGE_KEY, JSON.stringify(prefs));
  if (prefs.profile === "reduced") {
    setItem(LEGACY_REDUCE_KEY, "reduce");
    if (before.profile !== "reduced") setItem(PREVIOUS_PROFILE_KEY, before.profile);
  } else if (getItem(LEGACY_REDUCE_KEY) !== null) {
    setItem(LEGACY_REDUCE_KEY, null);
  }
  notify();
  return prefs;
}

/** Choose a profile: its effects replace the toggles and "Custom" clears. Speed is kept. */
export function setMotionProfile(profile: MotionProfile): MotionPrefs {
  return writeMotionPrefs(prefsForProfile(profile, readMotionPrefs().speed));
}
export function setMotionSpeed(speed: MotionSpeed): MotionPrefs {
  return writeMotionPrefs({ ...readMotionPrefs(), speed });
}
export function setMotionEffect(key: MotionEffectKey, on: boolean): MotionPrefs {
  const cur = readMotionPrefs();
  return writeMotionPrefs({ ...cur, effects: { ...cur.effects, [key]: on } });
}

/** The profile "Reduce motion" returns to: the one before it was switched on (never "reduced"), else balanced. */
export function previousMotionProfile(): MotionProfile {
  const p = getItem(PREVIOUS_PROFILE_KEY);
  return isProfile(p) && p !== "reduced" ? p : "balanced";
}
/** Shortcut used by the small "Reduce motion" switch: on -> profile reduced; off -> the previous profile. */
export function setMotionReduced(on: boolean): MotionPrefs {
  return on ? setMotionProfile("reduced") : setMotionProfile(previousMotionProfile());
}

/** Back to the defaults (Balanced, Normal): removes the stored preference, the legacy key and the remembered profile. */
export function resetMotionPrefs(): MotionPrefs {
  setItem(MOTION_STORAGE_KEY, null);
  setItem(LEGACY_REDUCE_KEY, null);
  setItem(PREVIOUS_PROFILE_KEY, null);
  notify();
  return readMotionPrefs();
}

/** Test helper: forget the in-memory fallback. */
export function __clearMotionMemory(): void { memory.clear(); storageWorks = true; }
export const isMotionStorageWorking = (): boolean => storageWorks;
