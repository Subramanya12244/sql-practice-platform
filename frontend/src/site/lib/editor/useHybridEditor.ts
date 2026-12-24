/**
 * Engine selection and loading for one editor (`SqlEditor`, `CodeEditor`):
 *   touch device / override → CodeMirror (lazy chunk); otherwise Monaco (CDN). If Monaco fails, CodeMirror; if CodeMirror also
 *   fails, the caller shows the plain textarea (EditorFallback) with a Retry that tries the preferred engine again.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useMonacoLoad } from "../monacoLoad";
import { useCodeMirrorLoad, type CmModule } from "./cmLoad";
import { useEditorEngine, type EditorEngine } from "./engine";
import { syncDiagnostics, type DiagnosticsByOwner, type EditorApi } from "./api";

export interface HybridEditorState {
  /** The engine on screen (or loading). */
  engine: EditorEngine;
  /** loading → ready, or failed (both engines unavailable: show the textarea). */
  status: "loading" | "ready" | "failed";
  /** The CodeMirror component once its chunk is loaded. */
  CmEditor: CmModule["CmEditor"] | null;
  /** Monaco was wanted but its CDN failed, so CodeMirror stands in. */
  monacoFailed: boolean;
  retry: () => void;
}

export function useHybridEditor(): HybridEditorState {
  const preferred = useEditorEngine();
  const monaco = useMonacoLoad(preferred === "monaco");
  const monacoFailed = preferred === "monaco" && monaco.status === "failed";
  const engine: EditorEngine = preferred === "codemirror" || monacoFailed ? "codemirror" : "monaco";
  const cm = useCodeMirrorLoad(engine === "codemirror");
  const raw = engine === "monaco" ? monaco.status : cm.status;
  const status = raw === "ready" ? "ready" : raw === "failed" ? "failed" : "loading";
  const { retry: retryMonaco } = monaco;
  const { retry: retryCm } = cm;
  const retry = useCallback(() => {
    if (preferred === "monaco") retryMonaco();
    retryCm();
  }, [preferred, retryMonaco, retryCm]);
  return { engine, status, CmEditor: cm.mod?.CmEditor ?? null, monacoFailed, retry };
}

/**
 * The editor API of whichever engine is mounted, plus the declarative `diagnostics` prop applied to it.
 * `onApi` is the setter to hand to the adapter; `api` is null until an editor exists.
 */
export function useEditorApi(diagnostics: DiagnosticsByOwner | undefined, onEditorApi?: (api: EditorApi | null) => void) {
  const [api, setApiState] = useState<EditorApi | null>(null);
  const apiRef = useRef<EditorApi | null>(null);
  const notify = useRef(onEditorApi);
  notify.current = onEditorApi;
  const onApi = useCallback((next: EditorApi | null) => {
    apiRef.current = next;
    setApiState(next);
    notify.current?.(next);
  }, []);
  const applied = useRef<DiagnosticsByOwner | undefined>(undefined);
  useEffect(() => {
    if (!api) { applied.current = undefined; return; }
    applied.current = syncDiagnostics(api, diagnostics, applied.current);
  }, [api, diagnostics]);
  return { api, apiRef, onApi };
}
