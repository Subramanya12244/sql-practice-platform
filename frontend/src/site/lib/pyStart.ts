/**
 * Starting the Python runtime (Pyodide, downloaded from a content delivery network) can fail for reasons that have nothing to do with
 * the learner's code: CDN blocked, offline, too slow. Such a failure is shown in plain language and is never an attempt.
 */
export const PY_START_MESSAGE = "Python could not start. Its runtime could not be loaded from its content delivery network. Check your connection and retry.";

/** Result phases that mean "the engine did not run the learner's code": a start/load failure, or the learner pressing Stop. */
export const notAnAttemptPhase = (phase?: string): boolean => phase === "load" || phase === "stopped";
