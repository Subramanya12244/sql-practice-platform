/**
 * Palette-level keyboard shortcuts and the workbench's on/off preferences (docs/editor-debug/ARCHITECTURE.md §Workbench).
 *
 * The workbench binds these keys with a capture-phase listener on its own editor host, never on the document, so they act only while
 * focus is inside that editor or its tool strip. Editor keys (Run, Format, comment, ...) stay owned by the editors themselves
 * (lib/sqlEditor/shortcuts.ts) and the Debug Studio keeps F5/F9/F10/F11: a palette binding may not take any of them, nor a key the
 * browser reserves (new tab, close tab, address bar, ...). Learners may rebind; only their changes are stored, in one preference key.
 *
 * Small and dependency-free apart from React's external store hook: it sits in the page chunks next to the editors.
 */
import { useSyncExternalStore } from "react";

/** Commands a learner can bind to a key from the workbench. Ids match builtinCommands.ts. */
export type PaletteBindingId =
  | "palette.open"
  | "tool.schema"
  | "tool.history"
  | "tool.tests"
  | "debug.toggle"
  | "results.toggle"
  | "shortcuts.open"
  | "code.export";

export interface PaletteBinding {
  id: PaletteBindingId;
  title: string;
  /** Normalised combo ("Mod+K", "Alt+Shift+S"); empty = no default key. */
  defaultKeys: string;
}

/**
 * Defaults. Alt+Shift+letter is free in Monaco, CodeMirror and every desktop browser; letters are matched by physical key
 * (`KeyboardEvent.code`) so macOS Option characters (Alt+Shift+S = "Í") still match.
 */
export const PALETTE_BINDINGS: readonly PaletteBinding[] = [
  { id: "palette.open", title: "Open the command palette", defaultKeys: "Mod+K" },
  { id: "tool.schema", title: "Show or hide the schema tool", defaultKeys: "Alt+Shift+S" },
  { id: "tool.history", title: "Show or hide history", defaultKeys: "Alt+Shift+H" },
  { id: "tool.tests", title: "Show or hide tests", defaultKeys: "Alt+Shift+T" },
  { id: "debug.toggle", title: "Open or close the Debug Studio", defaultKeys: "Alt+Shift+D" },
  { id: "results.toggle", title: "Show or hide results", defaultKeys: "Alt+Shift+R" },
  { id: "shortcuts.open", title: "Keyboard shortcuts", defaultKeys: "Alt+Shift+K" },
  { id: "code.export", title: "Export code", defaultKeys: "" },
];

/** F1 always opens the palette as well (it replaces Monaco's own F1 palette inside the editor); it is not rebindable. */
export const PALETTE_FIXED_KEY = "F1";

/** Keys the browser keeps for itself (or that a learner would lose the page to). Never offered as a binding. */
export const BROWSER_RESERVED = new Set([
  "Mod+T", "Mod+W", "Mod+N", "Mod+L", "Mod+Q", "Mod+R", "Mod+P", "Mod+S", "Mod+D", "Mod+H", "Mod+J", "Mod+O", "Mod+F", "Mod+G",
  "Mod+Shift+T", "Mod+Shift+N", "Mod+Shift+W", "Mod+Shift+R", "Mod+Shift+Delete", "Mod+Shift+J", "Mod+Shift+I",
  "Mod+Tab", "Mod+Shift+Tab", "Mod+0", "Mod+=", "Mod+-", "Mod+1", "Mod+2", "Mod+3", "Mod+4", "Mod+5", "Mod+6", "Mod+7", "Mod+8", "Mod+9",
  "Alt+Left", "Alt+Right", "Alt+Home", "F5", "F6", "F11", "F12", "Mod+F5", "Shift+F5", "Tab", "Shift+Tab", "Escape",
]);

/** Keys the editors and the Debug Studio already use (lib/sqlEditor/shortcuts.ts, components/debug/DebugStudio.tsx), with what they do. */
export const EDITOR_RESERVED: Readonly<Record<string, string>> = {
  "Mod+Enter": "Run all",
  "Mod+Shift+Enter": "Run selection",
  "Alt+Shift+F": "Format",
  "Mod+/": "Comment or uncomment lines",
  "Ctrl+Space": "Suggestions",
  "Ctrl+M": "Tab moves focus out of the editor",
  "Ctrl+Shift+M": "Tab moves focus out of the editor (macOS)",
  "Mod+Z": "Undo",
  "Mod+Shift+Z": "Redo",
  "Mod+Y": "Redo",
  "Mod+A": "Select all",
  "Mod+C": "Copy",
  "Mod+X": "Cut",
  "Mod+V": "Paste",
  "F1": "Command palette",
  "F9": "Toggle breakpoint (Debug Studio)",
  "F10": "Step over (Debug Studio)",
  "Shift+F11": "Step out (Debug Studio)",
  "F2": "Rename symbol",
  "F12": "Go to definition",
  "Alt+Shift+C": "Continue (Debug Studio)",
  "Alt+Shift+N": "Step over (Debug Studio)",
  "Alt+Shift+I": "Step into (Debug Studio)",
  "Alt+Shift+O": "Step out (Debug Studio)",
  "Alt+Shift+P": "Step back (Debug Studio)",
  "Alt+Shift+B": "Toggle breakpoint (Debug Studio)",
};

const MODIFIER_KEYS = new Set(["Control", "Meta", "Alt", "Shift", "AltGraph", "CapsLock", "OS", "Hyper", "Super", "Fn"]);
const CODE_KEYS: Record<string, string> = {
  Slash: "/", Backslash: "\\", Period: ".", Comma: ",", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
  Minus: "-", Equal: "=", Backquote: "`", Space: "Space", Enter: "Enter", NumpadEnter: "Enter", Tab: "Tab", Escape: "Escape",
  ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down", Home: "Home", End: "End", Delete: "Delete", Backspace: "Backspace",
};

type KeyLike = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** The physical key's name, independent of keyboard layout modifiers (Option on macOS changes `key`, never `code`). */
function baseKey(e: KeyLike): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  const code = e.code ?? "";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (CODE_KEYS[code]) return CODE_KEYS[code];
  if (/^F\d{1,2}$/.test(e.key)) return e.key;
  if (e.key === " ") return "Space";
  if (e.key && e.key.length === 1) return e.key.toUpperCase();
  return e.key ? (CODE_KEYS[e.key] ?? e.key) : null;
}

/**
 * A key event as a normalised combo: "Mod" for Ctrl or Cmd (palette bindings never distinguish them), then Alt, Shift, key.
 * Ctrl+Space and Ctrl+M stay "Ctrl+..." because the editors bind exactly Ctrl there. Null for a lone modifier press.
 */
export function comboFromEvent(e: KeyLike): string | null {
  const key = baseKey(e);
  if (!key) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push(e.ctrlKey && !e.metaKey && (key === "Space" || key === "M") ? "Ctrl" : "Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

/** "Mod+K" as people read it: "Ctrl/⌘+K" (the repo's convention, lib/sqlEditor/shortcuts.ts). Empty for none. */
export function displayCombo(combo: string): string {
  if (!combo) return "";
  return combo.split("+").map((p) => (p === "Mod" ? "Ctrl/⌘" : p)).join("+");
}

export type BindingCheck =
  | { ok: true }
  | { ok: false; reason: "modifier-only" | "needs-modifier" | "browser" | "editor" | "conflict"; message: string; conflictWith?: PaletteBindingId };

/**
 * May `combo` be bound to `id`, given the bindings now in effect? Refuses browser keys, editor/studio keys, plain typing keys
 * (a letter without a modifier would stop the learner from typing it) and keys another palette command already has.
 */
export function checkBinding(id: PaletteBindingId, combo: string, bindings: Readonly<Record<PaletteBindingId, string>>): BindingCheck {
  if (!combo) return { ok: false, reason: "modifier-only", message: "Press a key together with Ctrl, ⌘ or Alt." };
  const parts = combo.split("+");
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  const isFn = /^F\d{1,2}$/.test(key);
  if (!isFn && !mods.some((m) => m === "Mod" || m === "Ctrl" || m === "Alt")) {
    return { ok: false, reason: "needs-modifier", message: `${displayCombo(combo)} is a typing key. Add Ctrl, ⌘ or Alt.` };
  }
  if (BROWSER_RESERVED.has(combo)) return { ok: false, reason: "browser", message: `${displayCombo(combo)} belongs to the browser.` };
  const editor = EDITOR_RESERVED[combo];
  if (editor) return { ok: false, reason: "editor", message: `${displayCombo(combo)} is already used by the editor: ${editor}.` };
  for (const b of PALETTE_BINDINGS) {
    if (b.id !== id && bindings[b.id] === combo) {
      return { ok: false, reason: "conflict", message: `${displayCombo(combo)} is already bound to “${b.title}”.`, conflictWith: b.id };
    }
  }
  return { ok: true };
}

/* ───────────────────────────── stored bindings ───────────────────────────── */

export const SHORTCUTS_KEY = "sqlp.editor.shortcuts";

type Overrides = Partial<Record<PaletteBindingId, string>>;
const listeners = new Set<() => void>();
let cache: { raw: string | null; bindings: Record<PaletteBindingId, string> } | null = null;
// Set only when storage refused a write (private mode, quota): the change then lasts until the page reloads.
let memoryRaw: string | null | undefined;

function readRaw(): string | null {
  if (memoryRaw !== undefined) return memoryRaw;
  try { return typeof localStorage === "undefined" ? null : localStorage.getItem(SHORTCUTS_KEY); } catch { return null; }
}

function parseOverrides(raw: string | null): Overrides {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Overrides = {};
    for (const b of PALETTE_BINDINGS) {
      const s = (v as Record<string, unknown>)[b.id];
      if (typeof s === "string" && s.length <= 40) out[b.id] = s;
    }
    return out;
  } catch { return {}; }
}

/** Every palette binding now in effect (defaults merged with the learner's changes). Stable object while nothing changes. */
export function effectiveBindings(): Record<PaletteBindingId, string> {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.bindings;
  const over = parseOverrides(raw);
  const bindings = Object.fromEntries(PALETTE_BINDINGS.map((b) => [b.id, over[b.id] ?? b.defaultKeys])) as Record<PaletteBindingId, string>;
  cache = { raw, bindings };
  return bindings;
}

function writeOverrides(over: Overrides) {
  const raw = Object.keys(over).length ? JSON.stringify(over) : null;
  try {
    if (raw) localStorage.setItem(SHORTCUTS_KEY, raw);
    else localStorage.removeItem(SHORTCUTS_KEY);
    memoryRaw = undefined;
  } catch { memoryRaw = raw; }
  cache = null;
  for (const fn of [...listeners]) fn();
}

function currentOverrides(): Overrides { return parseOverrides(readRaw()); }

/** Bind `combo` ("" = no key) to `id` after `checkBinding`. Returns the check so the caller can show why it was refused. */
export function setBinding(id: PaletteBindingId, combo: string): BindingCheck {
  if (combo) {
    const check = checkBinding(id, combo, effectiveBindings());
    if (!check.ok) return check;
  }
  const over = currentOverrides();
  const def = PALETTE_BINDINGS.find((b) => b.id === id)?.defaultKeys ?? "";
  if (combo === def) delete over[id];
  else over[id] = combo;
  writeOverrides(over);
  return { ok: true };
}

export function resetBinding(id: PaletteBindingId) {
  const over = currentOverrides();
  delete over[id];
  writeOverrides(over);
}

export function resetAllBindings() { writeOverrides({}); }

/** The palette command a key combo runs, or null. F1 always opens the palette. */
export function bindingForCombo(combo: string | null, bindings = effectiveBindings()): PaletteBindingId | null {
  if (!combo) return null;
  if (combo === PALETTE_FIXED_KEY) return "palette.open";
  for (const b of PALETTE_BINDINGS) if (bindings[b.id] && bindings[b.id] === combo) return b.id;
  return null;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === SHORTCUTS_KEY || e.key in PREF_DEFAULTS) { cache = null; fn(); } };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Live palette bindings for React (re-renders after a rebind here or in another tab). */
export function useBindings(): Record<PaletteBindingId, string> {
  return useSyncExternalStore(subscribe, effectiveBindings, effectiveBindings);
}

/* ───────────────────────────── workbench preferences ───────────────────────────── */

/** Touch accessory bar on/off (shared with the AccessoryBar, E9). Absent = on for coarse pointers, off otherwise. */
export const ACCESSORY_KEY = "sqlp.editor.accessory";
/** Compact results strip under the editor (InlineResults, E8). Off unless the learner turns it on. */
export const INLINE_RESULTS_KEY = "sqlp.editor.inlineResults";

export type WorkbenchPref = typeof ACCESSORY_KEY | typeof INLINE_RESULTS_KEY;

const PREF_DEFAULTS: Record<string, () => boolean> = {
  [ACCESSORY_KEY]: () => {
    try { return typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)")?.matches; } catch { return false; }
  },
  [INLINE_RESULTS_KEY]: () => false,
};

// Preferences storage refused to keep (the choice then lasts until the page reloads).
const memoryPrefs = new Map<string, string>();

/** "on" / "off" stored; anything else = the default. */
export function readPref(key: WorkbenchPref): boolean {
  let raw: string | null = memoryPrefs.get(key) ?? null;
  if (raw === null) {
    try { raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key); } catch { /* blocked */ }
  }
  if (raw === "on") return true;
  if (raw === "off") return false;
  return PREF_DEFAULTS[key]();
}

export function writePref(key: WorkbenchPref, on: boolean) {
  try { localStorage.setItem(key, on ? "on" : "off"); memoryPrefs.delete(key); } catch { memoryPrefs.set(key, on ? "on" : "off"); }
  for (const fn of [...listeners]) fn();
}

/** Live preference for React. */
export function usePref(key: WorkbenchPref): boolean {
  const get = () => readPref(key);
  return useSyncExternalStore(subscribe, get, () => false);
}

/** Tests only. */
export function __resetShortcutCache() { cache = null; memoryRaw = undefined; memoryPrefs.clear(); }
