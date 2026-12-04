/**
 * Theme Studio persistence and state. One small external store (no React here) so the Studio, the theme context, the Monaco
 * theme and the pre-paint cache all read the same truth.
 *
 *   sqlp.theme              legacy dark|light|system. Still authoritative for Original; this file never writes it.
 *   sqlp.themeStudio.v1     ThemePrefs JSON (validated on every read: bad data is ignored, never thrown on).
 *   sqlp.themeStudio.css    last applied CSS variable block with a one-line JSON header, read by the pre-paint script in
 *                           site.html so a non-Original theme paints correctly before React runs.
 *
 * Storage may be blocked (private mode, policies): everything then lives in memory for the session and `persisted` is false.
 * Account sync: preferences stay local. The synced Progress schema (profiles.state, per-question rows) has no room for them
 * without touching that schema, so they are intentionally not sent anywhere.
 */
import { COLOR_KEYS, normalizeColor, sanitizeColors, sanitizeOverrides } from "./color";
import { DEFAULT_FONTS, ORIGINAL_FONTS, isOriginalFonts, resolveFonts, sanitizeFonts } from "./fonts";
import { getPreset, originalDefinition, PRESETS } from "./presets";
import { ORIGINAL_ID, type Hex, type ThemeColorKey, type ThemeColors, type ThemeDefinition, type ThemeFonts, type ThemeMode, type ThemePrefs } from "./types";

export const PREFS_KEY = "sqlp.themeStudio.v1";
export const CSS_KEY = "sqlp.themeStudio.css";
export const LEGACY_KEY = "sqlp.theme";
const BACKUP_KEY = "sqlp.themeStudio.v1.backup";
export const MAX_CUSTOM_THEMES = 20;
export const MAX_NAME_LENGTH = 40;
const MAX_RAW_BYTES = 200_000;
export { ORIGINAL_ID };
export const CUSTOM_ID_RE = /^custom-[a-z0-9]{4,24}$/;

// --- Validation and migration ------------------------------------------------------------------------------------------

export const defaultPrefs = (): ThemePrefs => ({ version: 1, activeId: ORIGINAL_ID, customThemes: [] });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Clean theme name or null. */
export function cleanName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const s = input.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= MAX_NAME_LENGTH ? s : null;
}

function sanitizeCustomTheme(input: unknown): ThemeDefinition | null {
  if (!isObj(input)) return null;
  const id = input.id;
  if (typeof id !== "string" || !CUSTOM_ID_RE.test(id)) return null;
  const name = cleanName(input.name);
  if (!name) return null;
  const mode: ThemeMode | null = input.mode === "dark" || input.mode === "light" ? input.mode : null;
  if (!mode) return null;
  const colors = sanitizeColors(input.colors);
  if (!colors) return null;
  const fonts = sanitizeFonts(input.fonts);
  return { id, name, mode, colors, ...(fonts ? { fonts } : {}), builtIn: false };
}

export type ParseOutcome = { ok: true; prefs: ThemePrefs } | { ok: false; reason: "empty" | "invalid" | "future-version" | "too-large" };

/**
 * Parses stored JSON. Garbage, truncated text, a different version or a wrong shape gives `{ok:false}`. Individually broken
 * custom themes are dropped; the rest of the preferences survive. Never throws. `isBuiltIn` says which ids are presets.
 */
export function parsePrefs(raw: string | null | undefined, isBuiltIn: (id: string) => boolean): ParseOutcome {
  if (raw == null || raw === "") return { ok: false, reason: "empty" };
  if (raw.length > MAX_RAW_BYTES) return { ok: false, reason: "too-large" };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!isObj(data)) return { ok: false, reason: "invalid" };
  if (data.version !== 1) return { ok: false, reason: typeof data.version === "number" && data.version > 1 ? "future-version" : "invalid" };
  if (typeof data.activeId !== "string" || !Array.isArray(data.customThemes)) return { ok: false, reason: "invalid" };
  const custom: ThemeDefinition[] = [];
  const seen = new Set<string>();
  for (const item of data.customThemes.slice(0, MAX_CUSTOM_THEMES * 2)) {
    const t = sanitizeCustomTheme(item);
    if (!t || seen.has(t.id) || isBuiltIn(t.id)) continue;
    seen.add(t.id);
    custom.push(t);
    if (custom.length >= MAX_CUSTOM_THEMES) break;
  }
  // The active theme must exist; a deleted or tampered id means Original.
  const activeId = data.activeId === ORIGINAL_ID || isBuiltIn(data.activeId) || seen.has(data.activeId) ? data.activeId : ORIGINAL_ID;
  const prefs: ThemePrefs = { version: 1, activeId, customThemes: custom };
  const overrides = sanitizeOverrides(data.overrides);
  // Live colour tweaks only make sense on a theme we can derive from.
  if (overrides && activeId !== ORIGINAL_ID) prefs.overrides = overrides;
  const fonts = sanitizeFonts(data.fonts);
  if (fonts) prefs.fonts = fonts;
  return { ok: true, prefs };
}

// --- Resolved theme (what is really on screen) ------------------------------------------------------------------------

const presets = (): readonly ThemeDefinition[] => PRESETS;
export const isBuiltInId = (id: string) => PRESETS.some((p) => p.id === id);
/** Built-in definition by id. Original comes back as the variant currently in effect. */
export const getBuiltIn = (id: string, legacyMode: ThemeMode = originalMode()): ThemeDefinition | undefined =>
  id === ORIGINAL_ID ? originalDefinition(legacyMode) : getPreset(id);

export interface ResolvedTheme {
  def: ThemeDefinition;
  isOriginal: boolean;
  /** Colours after live overrides. */
  colors: ThemeColors;
  overrides: Partial<ThemeColors>;
  fonts: ThemeFonts;
  /** Font edits stored on top of the theme's own. */
  fontEdits: Partial<ThemeFonts> | undefined;
  /** True when live overrides or font edits are in effect on top of the stored theme. */
  modified: boolean;
  /** Mode actually applied (Original follows the legacy dark|light|system setting). */
  mode: ThemeMode;
}

export type OriginalPreference = "dark" | "light" | "system";

export function readLegacyPreference(): OriginalPreference {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* blocked */
  }
  return "dark"; // the site's default when nothing is stored
}

export function originalMode(pref: OriginalPreference = readLegacyPreference()): ThemeMode {
  if (pref !== "system") return pref;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "dark";
  }
}

export function resolveActive(prefs: ThemePrefs, legacyMode: ThemeMode = originalMode()): ResolvedTheme {
  const custom = prefs.customThemes.find((t) => t.id === prefs.activeId);
  const builtIn = custom ? undefined : getBuiltIn(prefs.activeId, legacyMode);
  const original = !custom && (!builtIn || builtIn.id === ORIGINAL_ID);
  const def: ThemeDefinition = custom ?? builtIn ?? originalDefinition(legacyMode);
  const overrides = original ? {} : prefs.overrides ?? {};
  const colors = { ...def.colors, ...overrides } as ThemeColors;
  const base = original ? ORIGINAL_FONTS : DEFAULT_FONTS;
  const fonts = resolveFonts(base, def.fonts, prefs.fonts);
  const modified = Object.keys(overrides).length > 0 || !!prefs.fonts;
  return { def, isOriginal: original, colors, overrides, fonts, fontEdits: prefs.fonts, modified, mode: original ? legacyMode : def.mode };
}

/** Whether Original needs any CSS at all (it does only when the learner changed fonts). */
export const originalIsPristine = (r: ResolvedTheme) => r.isOriginal && isOriginalFonts(r.fonts);

// --- Names -------------------------------------------------------------------------------------------------------------

export type NameResult = { ok: true; name: string } | { ok: false; message: string };

/** Validates a theme name against built-in and other custom names (case-insensitive). `selfId` is excluded (rename to same name is fine). */
export function validateThemeName(input: unknown, customThemes: readonly ThemeDefinition[], selfId?: string): NameResult {
  const name = cleanName(input);
  if (!name) {
    const s = typeof input === "string" ? input.trim() : "";
    return { ok: false, message: s.length > MAX_NAME_LENGTH ? `Use ${MAX_NAME_LENGTH} characters or fewer.` : "Give the theme a name." };
  }
  const lower = name.toLowerCase();
  if (presets().some((p) => p.name.toLowerCase() === lower)) return { ok: false, message: "That name belongs to a built-in theme. Pick another." };
  if (customThemes.some((t) => t.id !== selfId && t.name.toLowerCase() === lower)) return { ok: false, message: "You already have a theme with that name." };
  return { ok: true, name };
}

/** "Name copy", "Name copy 2", ... that fits the length limit and collides with nothing. */
export function uniqueName(base: string, customThemes: readonly ThemeDefinition[], suffix = " copy"): string {
  const taken = new Set([...customThemes.map((t) => t.name.toLowerCase()), ...presets().map((p) => p.name.toLowerCase())]);
  const stem = cleanName(base) ?? "Theme";
  for (let n = 1; n < 1000; n++) {
    const tail = n === 1 ? suffix : `${suffix} ${n}`;
    const name = stem.slice(0, Math.max(1, MAX_NAME_LENGTH - tail.length)).trimEnd() + tail;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `${stem.slice(0, 30)} ${Date.now() % 100000}`;
}

function newId(existing: readonly ThemeDefinition[]): string {
  for (let i = 0; i < 20; i++) {
    let rand = "";
    try {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      rand = [...bytes].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 10);
    } catch {
      rand = Math.random().toString(36).slice(2, 12);
    }
    const id = `custom-${rand.replace(/[^a-z0-9]/g, "a").padEnd(6, "a")}`;
    if (!existing.some((t) => t.id === id)) return id;
  }
  return `custom-${Date.now().toString(36)}`;
}

// --- The store ---------------------------------------------------------------------------------------------------------

export interface StudioState {
  prefs: ThemePrefs;
  /** False when storage is blocked or a write failed: settings last only for this tab. */
  persisted: boolean;
  /** Set when stored data was ignored on load ("invalid" / "future-version" / "too-large"). Original applies. */
  ignored: "invalid" | "future-version" | "too-large" | null;
  /** Bumps on every change, including a legacy (Original dark/light/system) change. Cheap equality for effects. */
  revision: number;
}

const SERVER_STATE: StudioState = { prefs: defaultPrefs(), persisted: true, ignored: null, revision: 0 };
let state: StudioState = SERVER_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function storageGet(key: string): string | null | undefined {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined; // blocked
  }
}
function storageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function storageRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Reads storage once (idempotent). Safe to call anywhere on the client; on the server it returns the default state. */
export function loadThemeStudio(force = false): StudioState {
  if (typeof window === "undefined") return state;
  if (loaded && !force) return state;
  loaded = true;
  const raw = storageGet(PREFS_KEY);
  if (raw === undefined) {
    state = { prefs: defaultPrefs(), persisted: false, ignored: null, revision: state.revision + 1 };
    return state;
  }
  const out = parsePrefs(raw, isBuiltInId);
  if (out.ok) state = { prefs: out.prefs, persisted: true, ignored: null, revision: state.revision + 1 };
  else {
    const ignored = out.reason === "empty" ? null : out.reason;
    state = { prefs: defaultPrefs(), persisted: true, ignored, revision: state.revision + 1 };
  }
  return state;
}

export const getThemeState = (): StudioState => loadThemeStudio();
export const getServerThemeState = (): StudioState => SERVER_STATE;

export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const emit = () => listeners.forEach((l) => l());

/** Writes `prefs`, keeping what the previous (ignored) data looked like once so a future version's data is not destroyed. */
function commit(prefs: ThemePrefs): void {
  const prev = state;
  let persisted = true;
  if (prev.ignored && typeof window !== "undefined") {
    const old = storageGet(PREFS_KEY);
    if (old && storageGet(BACKUP_KEY) == null) storageSet(BACKUP_KEY, old);
  }
  // Drop empty optional fields so the stored object stays small.
  const clean: ThemePrefs = { version: 1, activeId: prefs.activeId, customThemes: prefs.customThemes };
  if (prefs.overrides && Object.keys(prefs.overrides).length) clean.overrides = prefs.overrides;
  if (prefs.fonts && Object.keys(prefs.fonts).length) clean.fonts = prefs.fonts;
  if (typeof window !== "undefined") persisted = storageSet(PREFS_KEY, JSON.stringify(clean));
  state = { prefs: clean, persisted, ignored: null, revision: prev.revision + 1 };
  emit();
}

/** Tells subscribers something outside the prefs changed (the legacy Original dark/light/system setting). */
export function touchTheme(): void {
  state = { ...loadThemeStudio(), revision: state.revision + 1 };
  emit();
}

let storageBound = false;
/** Follows changes made in another tab. Idempotent. */
export function bindThemeStorageEvents(): void {
  if (storageBound || typeof window === "undefined") return;
  storageBound = true;
  window.addEventListener("storage", (e) => {
    if (e.key === PREFS_KEY || e.key === LEGACY_KEY || e.key === null) {
      loadThemeStudio(true);
      emit();
    }
  });
}

/** Test hook: forget everything and read storage afresh. */
export function resetThemeStoreForTests(): void {
  state = SERVER_STATE;
  loaded = false;
  listeners.clear();
  storageBound = false;
}

// --- Cache for the pre-paint script ---------------------------------------------------------------------------------------

export interface CacheHeader {
  v: 1;
  id: string;
  /** Mode to set before paint; null for Original (the legacy setting decides). */
  mode: ThemeMode | null;
  /** Page colour, for the browser chrome (theme-color meta) before paint. Null for Original. */
  bg: Hex | null;
}

/** `/*df{json}*\/` + CSS. The pre-paint script validates the header against prefs and the CSS against a strict character set. */
export function buildCssCache(r: ResolvedTheme, css: string): string | null {
  if (originalIsPristine(r)) return null;
  const header: CacheHeader = { v: 1, id: r.def.id, mode: r.isOriginal ? null : r.mode, bg: r.isOriginal ? null : r.colors.background };
  return `/*df${JSON.stringify(header)}*/${css}`;
}

export function writeCssCache(value: string | null): void {
  if (typeof window === "undefined") return;
  if (value == null) storageRemove(CSS_KEY);
  else storageSet(CSS_KEY, value);
}

// --- Actions -----------------------------------------------------------------------------------------------------------

export type ActionResult<T = undefined> = ({ ok: true } & (T extends undefined ? unknown : { value: T })) | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const current = () => loadThemeStudio().prefs;
const activeCustom = (p: ThemePrefs) => p.customThemes.find((t) => t.id === p.activeId);

/** Activates a theme by id (built-in or custom). Live edits on the previous theme are dropped; fonts persist across built-ins. */
export function selectTheme(id: string): ActionResult {
  const p = current();
  const isCustom = p.customThemes.some((t) => t.id === id);
  if (!isCustom && id !== ORIGINAL_ID && !isBuiltInId(id)) return fail("That theme does not exist.");
  commit({ ...p, activeId: id, overrides: undefined, fonts: isCustom ? undefined : p.fonts });
  return { ok: true };
}

export function setColor(key: ThemeColorKey, hex: string): ActionResult {
  const p = current();
  if (!COLOR_KEYS.includes(key)) return fail("Unknown colour.");
  if (p.activeId === ORIGINAL_ID) return fail("Original keeps its own palette. Customize a copy to change colours.");
  const value = normalizeColor(hex);
  // theme-exempt: example text in a message
  if (!value) return fail("Enter a colour like #247d91.");
  const base = resolveActive(p).def.colors[key];
  const overrides = { ...p.overrides };
  if (value === base) delete overrides[key];
  else overrides[key] = value;
  commit({ ...p, overrides });
  return { ok: true };
}

export function resetColor(key: ThemeColorKey): void {
  const p = current();
  if (!p.overrides || !(key in p.overrides)) return;
  const overrides = { ...p.overrides };
  delete overrides[key];
  commit({ ...p, overrides });
}

export function resetColors(): void {
  const p = current();
  if (p.overrides) commit({ ...p, overrides: undefined });
}

export function setFonts(patch: Partial<ThemeFonts>): void {
  const p = current();
  const clean = sanitizeFonts(patch);
  if (!clean) return;
  const r = resolveActive(p);
  const next: Partial<ThemeFonts> = { ...p.fonts, ...clean };
  // A new family may not offer the old weight; resolveFonts snaps it, but also drop stale explicit weights.
  const merged = resolveFonts(r.isOriginal ? ORIGINAL_FONTS : DEFAULT_FONTS, r.def.fonts, next);
  const base = resolveFonts(r.isOriginal ? ORIGINAL_FONTS : DEFAULT_FONTS, r.def.fonts);
  const edits: Partial<ThemeFonts> = {};
  for (const k of Object.keys(merged) as (keyof ThemeFonts)[]) if (merged[k] !== base[k]) (edits as Record<string, unknown>)[k] = merged[k];
  commit({ ...p, fonts: Object.keys(edits).length ? edits : undefined });
}

export function resetFonts(): void {
  const p = current();
  if (p.fonts) commit({ ...p, fonts: undefined });
}

/** Drops every live edit (colours and fonts) on the active theme. */
export function resetTheme(): void {
  const p = current();
  if (p.overrides || p.fonts) commit({ ...p, overrides: undefined, fonts: undefined });
}

function addCustom(p: ThemePrefs, def: Omit<ThemeDefinition, "id" | "builtIn">): ActionResult<string> {
  if (p.customThemes.length >= MAX_CUSTOM_THEMES) return fail(`You can keep up to ${MAX_CUSTOM_THEMES} custom themes. Delete one first.`);
  const id = newId(p.customThemes);
  const theme: ThemeDefinition = { ...def, id, builtIn: false };
  commit({ ...p, customThemes: [...p.customThemes, theme], activeId: id, overrides: undefined, fonts: undefined });
  return { ok: true, value: id };
}

/** Snapshots the theme on screen (colours with live edits, fonts) as a new custom theme and activates it. */
export function saveAsCustomTheme(name: string): ActionResult<string> {
  const p = current();
  const v = validateThemeName(name, p.customThemes);
  if (!v.ok) return fail(v.message);
  const r = resolveActive(p);
  const fonts = r.isOriginal && isOriginalFonts(r.fonts) ? undefined : { ...r.fonts };
  return addCustom(p, { name: v.name, mode: r.mode, colors: { ...r.colors }, ...(fonts ? { fonts } : {}) });
}

/** Writes live edits into the active custom theme. */
export function saveCustomChanges(): ActionResult {
  const p = current();
  const t = activeCustom(p);
  if (!t) return fail("Only custom themes can be saved over. Use Save as custom theme.");
  const r = resolveActive(p);
  const fonts = r.fontEdits ? resolveFonts(DEFAULT_FONTS, t.fonts, r.fontEdits) : t.fonts;
  const updated: ThemeDefinition = { ...t, colors: { ...r.colors }, ...(fonts ? { fonts } : {}) };
  commit({ ...p, customThemes: p.customThemes.map((c) => (c.id === t.id ? updated : c)), overrides: undefined, fonts: undefined });
  return { ok: true };
}

export function renameCustomTheme(id: string, name: string): ActionResult {
  const p = current();
  if (!p.customThemes.some((t) => t.id === id)) return fail("That theme does not exist.");
  const v = validateThemeName(name, p.customThemes, id);
  if (!v.ok) return fail(v.message);
  commit({ ...p, customThemes: p.customThemes.map((t) => (t.id === id ? { ...t, name: v.name } : t)) });
  return { ok: true };
}

/** Copies any theme (built-in or custom) into a new custom theme named "<name> copy" and activates it. */
export function duplicateTheme(id: string): ActionResult<string> {
  const p = current();
  const src = p.customThemes.find((t) => t.id === id) ?? getBuiltIn(id);
  if (!src) return fail("That theme does not exist.");
  const isActive = p.activeId === id;
  // Copying the active theme includes its live edits, so "Duplicate" gives what the learner sees.
  const r = isActive ? resolveActive(p) : null;
  const colors = r ? { ...r.colors } : { ...src.colors };
  const fonts = r ? (r.isOriginal && isOriginalFonts(r.fonts) ? undefined : { ...r.fonts }) : src.fonts ? { ...src.fonts } : undefined;
  const mode = r ? r.mode : src.mode;
  return addCustom(p, { name: uniqueName(src.name, p.customThemes), mode, colors, ...(fonts ? { fonts } : {}) });
}

/** Removes a custom theme. If it was active, Original applies again. */
export function deleteCustomTheme(id: string): ActionResult {
  const p = current();
  if (!p.customThemes.some((t) => t.id === id)) return fail("That theme does not exist.");
  const wasActive = p.activeId === id;
  commit({
    ...p,
    customThemes: p.customThemes.filter((t) => t.id !== id),
    activeId: wasActive ? ORIGINAL_ID : p.activeId,
    overrides: wasActive ? undefined : p.overrides,
    fonts: wasActive ? undefined : p.fonts,
  });
  return { ok: true };
}

/** Light or dark for the active custom theme (controls browser chrome and the `dark:` utilities). */
export function setCustomMode(mode: ThemeMode): ActionResult {
  const p = current();
  const t = activeCustom(p);
  if (!t) return fail("Only custom themes can change mode.");
  commit({ ...p, customThemes: p.customThemes.map((c) => (c.id === t.id ? { ...c, mode } : c)) });
  return { ok: true };
}

export type { Hex };
