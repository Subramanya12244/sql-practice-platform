/**
 * React binding for one `DebugSession` (lib/debug/session.ts). The session owns every rule (transitions, generations, timeouts,
 * stale answers); this hook only creates it for an adapter, mirrors its state into React, reports the host's document version
 * so an edit marks the shown session stale, and disposes it on unmount or when the adapter changes.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { DebugSession, type DebugCommand, type DebugSessionOptions } from "../../lib/debug/session";
import { NO_CAPABILITIES, type DebugAdapter, type DebugCapabilities, type DebugStartRequest, type DebugState } from "../../lib/debug/types";
import type { EditorApi } from "../../lib/editor/api";

export interface UseDebugSessionOptions {
  adapter: DebugAdapter | null;
  /** The host's current text. Every change is reported to the session as a new document version. */
  source: string;
  editorApi?: EditorApi | null;
  /** Tests: timer injection and a short timeout. Read once per adapter. */
  sessionOptions?: DebugSessionOptions;
}

export interface DebugSessionHandle {
  session: DebugSession | null;
  state: DebugState | null;
  capabilities: DebugCapabilities;
  /** The document version to start for: the editor's own version when it has one, else a counter of source changes. */
  currentVersion(): number;
  start(request: Omit<DebugStartRequest, "docVersion">): Promise<DebugState | null>;
  stop(): Promise<void>;
  command(cmd: DebugCommand): Promise<DebugState | null>;
  goTo(index: number): Promise<DebugState | null>;
  selectFrame(frameId: string): Promise<DebugState | null>;
}

export function useDebugSession({ adapter, source, editorApi = null, sessionOptions }: UseDebugSessionOptions): DebugSessionHandle {
  const [session, setSession] = useState<DebugSession | null>(null);
  const [state, setState] = useState<DebugState | null>(null);
  const apiRef = useRef(editorApi);
  apiRef.current = editorApi;
  const optsRef = useRef(sessionOptions);
  // Fallback version when the editor has no getVersion (older adapters, test doubles): bumps once per distinct source text.
  const fallback = useRef({ source, n: 1 });

  useEffect(() => {
    if (!adapter) return;
    const s = new DebugSession(adapter, optsRef.current);
    setSession(s);
    setState(s.state);
    const off = s.subscribe(setState);
    return () => {
      off();
      void s.dispose();
      setSession(null);
      setState(null);
    };
  }, [adapter]);

  const currentVersion = useCallback(() => apiRef.current?.getVersion?.() ?? fallback.current.n, []);

  // Only source changes are reported (not the editor API arriving later), so a late API never marks an unchanged run stale.
  useEffect(() => {
    if (fallback.current.source !== source) fallback.current = { source, n: fallback.current.n + 1 };
    session?.noteDocVersion(currentVersion());
  }, [source, session, currentVersion]);

  const start = useCallback(async (request: Omit<DebugStartRequest, "docVersion">) => {
    if (!session) return null;
    const docVersion = currentVersion();
    session.noteDocVersion(docVersion);
    return session.start({ ...request, docVersion });
  }, [session, currentVersion]);
  const stop = useCallback(async () => { await session?.cancel(); }, [session]);
  const command = useCallback(async (cmd: DebugCommand) => (session ? session.command(cmd) : null), [session]);
  const goTo = useCallback(async (index: number) => (session ? session.goTo(index) : null), [session]);
  const selectFrame = useCallback(async (id: string) => (session ? session.selectFrame(id) : null), [session]);

  return { session, state, capabilities: adapter?.capabilities ?? NO_CAPABILITIES, currentVersion, start, stop, command, goTo, selectFrame };
}
