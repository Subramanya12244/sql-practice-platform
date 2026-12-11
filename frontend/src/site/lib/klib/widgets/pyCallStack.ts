/**
 * py-call-stack: frames pushed on call and popped on return (or unwound by an exception). Hand-traced, CPython 3.12+ semantics.
 * Each push/pop step carries `event`; src/test/klibWidgetsPy.test.ts records sys.settrace call/return events for the same
 * code and requires the identical sequence (function, arguments, return value, exception unwinding) and the same stdout.
 */
import type { Scenario, WidgetStep } from "./core";

export interface PyFrame {
  /** Code object's qualified name, e.g. "fact" or "<module>". */
  fn: string;
  /** Local variables shown in the frame, as name/repr pairs. */
  locals: [string, string][];
  /** What the frame is waiting for or doing, e.g. "waiting for fact(2)". */
  note?: string;
}

export type CallEvent =
  | { kind: "call"; fn: string; args: Record<string, string> }
  | { kind: "return"; fn: string; value: string }
  | { kind: "unwind"; fn: string };

export interface StackStep extends WidgetStep {
  lines: number[];
  /** Bottom-first: index 0 is <module>, the last frame is running. */
  stack: PyFrame[];
  event?: CallEvent;
  stdout: string;
  /** An exception is propagating in this step. */
  error?: string;
}

export interface StackScenario extends Scenario<StackStep> { code: string }

const MODULE: PyFrame = { fn: "<module>", locals: [] };

function builder() {
  const steps: StackStep[] = [];
  let stack: PyFrame[] = [MODULE];
  let stdout = "";
  const snap = (s: PyFrame[]) => s.map((f) => ({ ...f, locals: f.locals.map((l) => [...l] as [string, string]) }));
  const b = {
    /** A step without a push/pop: `edit` may change the top frames' notes/locals. */
    note(lines: number[], title: string, text: string, edit?: (s: PyFrame[]) => void) {
      stack = snap(stack); edit?.(stack);
      steps.push({ lines, title, text, stack: snap(stack), stdout });
      return b;
    },
    call(lines: number[], fn: string, args: [string, string][], title: string, text: string, callerNote?: string) {
      stack = snap(stack);
      if (callerNote) stack[stack.length - 1].note = callerNote;
      stack.push({ fn, locals: args });
      steps.push({ lines, title, text, stack: snap(stack), stdout, event: { kind: "call", fn, args: Object.fromEntries(args) } });
      return b;
    },
    ret(lines: number[], value: string, title: string, text: string) {
      stack = snap(stack);
      const f = stack.pop()!;
      if (stack.length) stack[stack.length - 1].note = undefined;
      steps.push({ lines, title, text, stack: snap(stack), stdout, event: { kind: "return", fn: f.fn, value } });
      return b;
    },
    unwind(lines: number[], error: string, title: string, text: string) {
      stack = snap(stack);
      const f = stack.pop()!;
      stack[stack.length - 1].note = `exception arrived from ${f.fn}()`;
      steps.push({ lines, title, text, stack: snap(stack), stdout, event: { kind: "unwind", fn: f.fn }, error });
      return b;
    },
    print(lines: number[], out: string, title: string, text: string) {
      stdout += out;
      stack = snap(stack); stack[stack.length - 1].note = undefined;
      steps.push({ lines, title, text, stack: snap(stack), stdout });
      return b;
    },
    steps: () => steps,
  };
  return b;
}

// ── Scenario 1: factorial ───────────────────────────────────────────────
const FACT_CODE = `def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

print(fact(3))`;

const fact = builder()
  .note([1], "def creates the function; nothing runs yet", "Only the <module> frame is on the stack. def binds the name fact to a function object; its body runs only when it is called.")
  .call([6], "fact", [["n", "3"]], "fact(3) is called: a new frame is pushed", "Calling a function pushes a frame that holds its own local variables. This frame has n = 3. The <module> frame waits for the result.", "waiting for fact(3)")
  .call([2, 4], "fact", [["n", "2"]], "n = 3 is not <= 1, so fact(2) is called", "Line 4 needs fact(n - 1) before it can multiply, so fact(3) pauses mid-expression and a second fact frame with its own n = 2 is pushed on top. Two frames, two different n.", "waiting for fact(2) to finish 3 * …")
  .call([2, 4], "fact", [["n", "1"]], "fact(2) calls fact(1)", "The same pause-and-push happens again: three fact frames are now on the stack, each with its own n.", "waiting for fact(1) to finish 2 * …")
  .ret([2, 3], "1", "Base case: fact(1) returns 1 and its frame is popped", "n <= 1 is true, so no further call is made. return pops the top frame and hands 1 back to the frame below it. Without a base case the stack would grow until RecursionError.")
  .ret([4], "2", "fact(2) resumes: 2 * 1 = 2, returns, pops", "The paused frame continues exactly where it stopped, with its own n = 2, computes 2 * 1 and returns 2.")
  .ret([4], "6", "fact(3) resumes: 3 * 2 = 6, returns, pops", "The last fact frame finishes. Frames are popped in the reverse order they were pushed (last in, first out).")
  .print([6], "6\n", "print(6): only <module> is left", "The value 6 reaches the module level and is printed. The stack is back to a single frame.");

// ── Scenario 2: tree recursion (fib) ───────────────────────────────────
const FIB_CODE = `def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)

print(fib(3))`;

const fib = builder()
  .note([1], "def fib: nothing runs yet", "One frame, <module>. fib makes two recursive calls per level, so the stack grows and shrinks several times.")
  .call([6], "fib", [["n", "3"]], "fib(3) is pushed", "The module waits for fib(3).", "waiting for fib(3)")
  .call([4], "fib", [["n", "2"]], "fib(3) first calls fib(2)", "Python evaluates the left operand of + first, so fib(n - 1) runs before fib(n - 2).", "waiting for fib(2) (left side of +)")
  .call([4], "fib", [["n", "1"]], "fib(2) calls fib(1)", "Depth is now four frames: <module>, fib(3), fib(2), fib(1).", "waiting for fib(1) (left side of +)")
  .ret([2, 3], "1", "fib(1) returns 1", "Base case: n < 2 returns n. The frame is popped.")
  .call([4], "fib", [["n", "0"]], "fib(2) now calls fib(0)", "With the left side known (1), fib(2) evaluates the right side, pushing a new frame in the same slot fib(1) used.", "has 1, waiting for fib(0) (right side of +)")
  .ret([2, 3], "0", "fib(0) returns 0", "Another base case, another pop.")
  .ret([4], "1", "fib(2) returns 1 + 0 = 1", "fib(2) is complete and popped. fib(3) now has its left operand.")
  .call([4], "fib", [["n", "1"]], "fib(3) calls fib(1) for its right side", "fib(1) is computed again from scratch: plain tree recursion repeats work (memoization with functools.cache would avoid it).", "has 1, waiting for fib(1) (right side of +)")
  .ret([2, 3], "1", "fib(1) returns 1", "Popped.")
  .ret([4], "2", "fib(3) returns 1 + 1 = 2", "The stack is back to <module>. Five fib frames were pushed in total, but never more than three at once.")
  .print([6], "2\n", "print(2)", "The result is printed by the module frame.");

// ── Scenario 3: an exception unwinds the stack ─────────────────────────
const EXC_CODE = `def a():
    return b() + 1

def b():
    return c() * 2

def c():
    raise ValueError("bad input")

try:
    a()
except ValueError as e:
    print("caught:", e)`;

const ERR = "ValueError: bad input";
const exc = builder()
  .note([1, 4, 7], "Three defs: functions a, b and c exist", "Only <module> is on the stack. The try statement on line 10 starts watching for ValueError.")
  .call([11], "a", [], "a() is called inside try", "Frame a is pushed.", "inside try, waiting for a()")
  .call([2], "b", [], "a calls b()", "Frame b is pushed on top of a.", "waiting for b()")
  .call([5], "c", [], "b calls c()", "Frame c is pushed: four frames.", "waiting for c()")
  .unwind([8], ERR, "c raises ValueError and has no handler: its frame is unwound", "raise creates the exception and records a traceback entry for c, line 8. c has no try/except, so its frame is popped without returning a value.")
  .unwind([5], ERR, "b has no handler either: unwound", "The exception keeps travelling down the stack. b never finishes `c() * 2`, so it is popped too, adding b, line 5 to the traceback.")
  .unwind([2], ERR, "a is unwound", "Same for a. Every frame between the raise and the handler is discarded.")
  .print([12, 13], "caught: bad input\n", "The module's except ValueError catches it", "The handler matches, so the program continues at line 13. Uncaught, Python would print the traceback oldest call first: <module> line 11, a line 2, b line 5, c line 8, then ValueError: bad input.");

export const STACK_SCENARIOS: StackScenario[] = [
  { id: "factorial", label: "Recursion: fact(3)", blurb: "Each recursive call gets its own frame and its own n.", code: FACT_CODE, steps: fact.steps() },
  { id: "fib", label: "Tree recursion: fib(3)", blurb: "Two calls per level: the stack grows and shrinks repeatedly.", code: FIB_CODE, steps: fib.steps() },
  { id: "exception", label: "Exception unwinding", blurb: "An exception pops frames until a matching except is found.", code: EXC_CODE, steps: exc.steps() },
];

export const frameTitle = (f: PyFrame) => (f.fn === "<module>" ? "<module>" : `${f.fn}(${f.locals.map(([k, v]) => `${k}=${v}`).join(", ")})`);

export function describeStack(step: StackStep): string {
  const top = step.stack[step.stack.length - 1];
  return `${step.stack.length} frame${step.stack.length === 1 ? "" : "s"} on the stack, from the bottom: ${step.stack.map(frameTitle).join(", ")}. Running: ${frameTitle(top)}.${step.error ? ` Propagating: ${step.error}.` : ""}`;
}
