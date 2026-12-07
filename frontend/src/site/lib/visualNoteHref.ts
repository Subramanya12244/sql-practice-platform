/**
 * The Visual Notes page for a practice path: SQL questions and Python exercises have one each; other paths (Daily) have none (null).
 * A module of its own so light pages (the topic pages) can link notes without loading the mistake notebook. `lib/mistakes.ts`
 * re-exports it.
 */
export function visualNoteHref(path: string): string | null {
  const m = /^\/(questions|practice\/python)\/([a-z0-9-]+)$/.exec(path);
  return m ? `/visual-notes/${m[1] === "questions" ? "sql" : "python"}/${m[2]}` : null;
}
