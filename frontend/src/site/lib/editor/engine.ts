/**
 * Which code editor a device gets (owner decision 2026-12-15): CodeMirror 6 on touch devices, Monaco everywhere else.
 * Monaco is officially unsupported on mobile and costs about 0.9 MB on first open; CodeMirror is a lazy same-origin chunk.
 *
 * Order of precedence:
 *   1. URL parameter `?editor=codemirror|monaco` (tests and learners). Remembered for the rest of the visit, so client-side
 *      navigation keeps it.
 *   2. localStorage `sqlp.editor.engine` = `monaco` | `codemirror` (`auto` or anything else = automatic).
 *   3. Automatic: `matchMedia("(pointer: coarse)")` (the primary pointer is a finger) picks CodeMirror.
 * Tiny and dependency-free: it is imported by the editors that sit in page chunks.
 */
import { useState } from "react";

export type EditorEngine = "monaco" | "codemirror";
export type EnginePreference = EditorEngine | "auto";
export const ENGINE_STORAGE_KEY = "sqlp.editor.engine";
export const ENGINE_URL_PARAM = "editor";

const parse = (v: string | null | undefined): EditorEngine | null => {
  const s = (v ?? "").trim().toLowerCase();
  if (s === "codemirror" || s === "cm") return "codemirror";
  if (s === "monaco") return "monaco";
  return null;
};

let urlChoice: EditorEngine | null = null;

export interface EngineEnv {
  search?: string;
  stored?: string | null;
  coarsePointer?: boolean;
}

function readEnv(): EngineEnv {
  if (typeof window === "undefined") return {};
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(ENGINE_STORAGE_KEY); } catch { /* storage blocked: automatic */ }
  let coarsePointer = false;
  try { coarsePointer = !!window.matchMedia?.("(pointer: coarse)")?.matches; } catch { /* no matchMedia: fine pointer */ }
  return { search: window.location?.search ?? "", stored, coarsePointer };
}

/** The engine for this device and these overrides. Pure when `env` is given (tests); reads the browser otherwise. */
export function chooseEngine(given?: EngineEnv): EditorEngine {
  const live = given === undefined;
  const env = given ?? readEnv();
  const fromUrl = parse(new URLSearchParams(env.search ?? "").get(ENGINE_URL_PARAM));
  if (fromUrl) {
    if (live) urlChoice = fromUrl;
    return fromUrl;
  }
  if (live && urlChoice) return urlChoice;
  const stored = parse(env.stored);
  if (stored) return stored;
  return env.coarsePointer ? "codemirror" : "monaco";
}

/** The saved preference (`auto` when none). */
export function getEnginePreference(): EnginePreference {
  try { return parse(window.localStorage.getItem(ENGINE_STORAGE_KEY)) ?? "auto"; } catch { return "auto"; }
}
/** Save a preference; `auto` removes it. Takes effect for editors mounted afterwards. */
export function setEnginePreference(p: EnginePreference) {
  try {
    if (p === "auto") window.localStorage.removeItem(ENGINE_STORAGE_KEY);
    else window.localStorage.setItem(ENGINE_STORAGE_KEY, p);
  } catch { /* storage blocked */ }
}

/** Tests only: forget the remembered URL choice. */
export function __resetEngineChoice() { urlChoice = null; }

/** The engine for one editor, fixed for its lifetime (switching engines under a learner's cursor would lose the selection). */
export function useEditorEngine(): EditorEngine {
  const [engine] = useState<EditorEngine>(() => (typeof window === "undefined" ? "monaco" : chooseEngine()));
  return engine;
}
