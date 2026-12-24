/**
 * Engine-agnostic editor helpers (hybrid editor, 2026-12-15): desktop gets Monaco, touch devices (the `mobile` project) get
 * CodeMirror 6. Both adapters register their `EditorApi` on `window.__dfEditors` (src/site/lib/editor/api.ts), so a spec drives
 * either engine the same way. Index 0 is the first editor mounted on the page (the main editor on a question page).
 */
import type { Locator, Page } from "@playwright/test";

/** The rendered editor, whichever engine. */
export const EDITOR_SELECTOR = ".monaco-editor, .cm-editor";

export type Engine = "monaco" | "codemirror";
type Diag = { owner: string; from: number; to: number; severity: string; message: string };
type Api = {
  engine: Engine;
  language: string;
  getValue(): string;
  setValue(v: string): void;
  getSelection(): { from: number; to: number };
  setSelection(from: number, to?: number): void;
  focus(): void;
  triggerCompletion(): void;
  getDiagnostics(): Diag[];
  completionLabels(): string[];
  hoverText?(offset: number): string | null;
};
export type HookWin = { __dfEditors?: Api[] };

/** Wait until an editor is visible and its API is registered. */
export async function waitForEditor(page: Page, timeout = 60_000) {
  await page.locator(EDITOR_SELECTOR).first().waitFor({ timeout });
  await page.waitForFunction(() => Boolean((window as unknown as HookWin).__dfEditors?.length), null, { timeout });
}
export const editorEngine = (page: Page, i = 0) => page.evaluate((n) => (window as unknown as HookWin).__dfEditors![n].engine, i);
export const getEditorText = (page: Page, i = 0) => page.evaluate((n) => (window as unknown as HookWin).__dfEditors![n].getValue(), i);
export async function setEditorText(page: Page, text: string, i = 0) {
  await page.evaluate(([t, n]) => (window as unknown as HookWin).__dfEditors![n as number].setValue(t as string), [text, i] as const);
}
/** Focus with the caret at `offset` (default: the end of the text). */
export async function focusEditorAt(page: Page, offset?: number, i = 0) {
  await page.evaluate(([o, n]) => {
    const ed = (window as unknown as HookWin).__dfEditors![n as number];
    const at = typeof o === "number" ? o : ed.getValue().length;
    ed.setSelection(at, at);
    ed.focus();
  }, [offset ?? null, i] as const);
}
export const editorDiagnostics = (page: Page, i = 0) => page.evaluate((n) => (window as unknown as HookWin).__dfEditors![n].getDiagnostics(), i);
export const completionLabels = (page: Page, i = 0) => page.evaluate((n) => (window as unknown as HookWin).__dfEditors![n].completionLabels(), i);
/** Set text with a `|` caret marker, open the suggestion list there, and return its labels. */
export async function suggestAt(page: Page, textWithCaret: string, i = 0, settleMs = 700): Promise<string[]> {
  await page.keyboard.press("Escape");
  const at = textWithCaret.indexOf("|");
  await setEditorText(page, textWithCaret.replace("|", ""), i);
  await page.evaluate(([o, n]) => {
    const ed = (window as unknown as HookWin).__dfEditors![n as number];
    ed.setSelection(o as number, o as number);
    ed.focus();
    ed.triggerCompletion();
  }, [at, i] as const);
  await page.waitForTimeout(settleMs);
  return completionLabels(page, i);
}

/** The rendered text lines of the first editor, whichever engine (Monaco `.view-lines`, CodeMirror `.cm-content`). */
export const EDITOR_TEXT_SELECTOR = ".monaco-editor .view-lines, .cm-editor .cm-content";

/**
 * Replace the text the way a person does: click the editor, select all, insert the text (one `input` event). Works on both engines,
 * touch included (a Playwright click is a tap on a `hasTouch` context). Use `setEditorText` when the typing itself is not under test.
 */
export async function typeInEditor(page: Page, text: string) {
  await page.locator(EDITOR_SELECTOR).first().click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(text);
}

/** Index (in `window.__dfEditors`) of the first editor whose text starts with `prefix`, or -1. For pages with several editors. */
export const findEditorIndex = (page: Page, prefix: string) =>
  page.evaluate((p) => (window as unknown as HookWin).__dfEditors?.findIndex((e) => e.getValue().startsWith(p)) ?? -1, prefix);

/**
 * Index (in `window.__dfEditors`) of the editor drawn inside `scope`, matched by the text it renders (whitespace ignored). For pages
 * with several editors, where the hook has no notion of which panel an editor belongs to. -1 when none matches.
 */
export async function findEditorIndexIn(page: Page, scope: Locator): Promise<number> {
  const shown = (await scope.locator(EDITOR_TEXT_SELECTOR).first().innerText()).replace(/\s+/g, "").slice(0, 40);
  return page.evaluate((snippet) => (window as unknown as HookWin).__dfEditors?.findIndex((e) => e.getValue().replace(/\s+/g, "").startsWith(snippet)) ?? -1, shown);
}
