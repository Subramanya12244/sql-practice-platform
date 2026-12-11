/**
 * py-generator: a generator runs only when next()/send() asks, pauses at each yield with its locals kept, and ends with
 * StopIteration. Hand-traced, CPython 3.12+ semantics. src/test/klibWidgetsPy.test.ts executes the scenario's driver
 * statements one at a time in CPython and compares inspect.getgeneratorstate(g) and inspect.getgeneratorlocals(g) with every
 * step marked `checkpoint`, and the final stdout.
 */
import type { Scenario, WidgetStep } from "./core";

export type GenState = "GEN_CREATED" | "GEN_RUNNING" | "GEN_SUSPENDED" | "GEN_CLOSED";

export interface GenStep extends WidgetStep {
  lines: number[];
  /** Whose code is running in this step. */
  where: "caller" | "generator";
  /** The generator object g, once it exists. `at` is the line it is paused on. */
  gen: { state: GenState; locals: [string, string][]; at?: number } | null;
  /** Control handed over in this step, e.g. { dir: "in", label: "next(g)" } or { dir: "out", label: "yield 2" }. */
  handoff?: { dir: "in" | "out"; label: string };
  stdout: string;
  /** Index of the driver statement after which CPython must be in exactly this state. */
  checkpoint?: number;
}

export interface GenScenario extends Scenario<GenStep> {
  code: string;
  /** Top-level statements (1-based inclusive line ranges) the test executes one by one. */
  driver: [number, number][];
}

type G = GenStep["gen"];

function builder() {
  const steps: GenStep[] = [];
  let stdout = "";
  const b = {
    step(s: Omit<GenStep, "stdout"> & { print?: string }) {
      const { print, ...rest } = s;
      if (print !== undefined) stdout += print + "\n";
      steps.push({ ...rest, stdout });
      return b;
    },
    steps: () => steps,
  };
  return b;
}
const gen = (state: GenState, locals: [string, string][] = [], at?: number): G => ({ state, locals, at });

// ── Scenario 1: next() until StopIteration ─────────────────────────────
const COUNT_CODE = `def countdown(n):
    print("start")
    while n > 0:
        yield n
        n -= 1
    print("done")

g = countdown(2)
print(next(g))
print(next(g))
try:
    next(g)
except StopIteration:
    print("StopIteration")`;

const count = builder()
  .step({ lines: [1, 2, 3, 4, 5, 6], where: "caller", gen: null, checkpoint: 0, title: "def countdown: a generator function", text: "Because its body contains yield, calling countdown will not run the body; it will return a generator object instead." })
  .step({ lines: [8], where: "caller", gen: gen("GEN_CREATED", [["n", "2"]]), checkpoint: 1, title: "g = countdown(2) creates the generator; no body code runs", text: "The arguments are bound (n = 2) and a paused frame is created, but \"start\" is not printed. State: GEN_CREATED." })
  .step({ lines: [9, 2], where: "generator", gen: gen("GEN_RUNNING", [["n", "2"]]), handoff: { dir: "in", label: "next(g)" }, print: "start", title: "next(g) starts the body: \"start\" is printed", text: "next hands control to the generator. It runs from the top of the body until it reaches a yield. State: GEN_RUNNING." })
  .step({ lines: [3, 4, 9], where: "caller", gen: gen("GEN_SUSPENDED", [["n", "2"]], 4), handoff: { dir: "out", label: "yield 2" }, print: "2", checkpoint: 2, title: "yield n pauses the generator and hands 2 to next()", text: "The frame is suspended exactly at the yield with n = 2 kept. next(g) returns 2 and the caller prints it. State: GEN_SUSPENDED." })
  .step({ lines: [10, 5], where: "generator", gen: gen("GEN_RUNNING", [["n", "1"]]), handoff: { dir: "in", label: "next(g)" }, title: "The second next(g) resumes after the yield", text: "Execution continues on the line after the yield, not from the top: n -= 1 makes n = 1." })
  .step({ lines: [3, 4, 10], where: "caller", gen: gen("GEN_SUSPENDED", [["n", "1"]], 4), handoff: { dir: "out", label: "yield 1" }, print: "1", checkpoint: 3, title: "The loop yields 1 and pauses again", text: "while n > 0 is still true, so the generator yields 1 and is suspended; the caller prints 1." })
  .step({ lines: [12, 5], where: "generator", gen: gen("GEN_RUNNING", [["n", "0"]]), handoff: { dir: "in", label: "next(g)" }, title: "The third next(g) resumes: n becomes 0", text: "n -= 1 makes n = 0." })
  .step({ lines: [3, 6], where: "generator", gen: gen("GEN_RUNNING", [["n", "0"]]), print: "done", title: "The loop ends and \"done\" is printed", text: "while n > 0 is false, so the loop exits and the rest of the body runs." })
  .step({ lines: [13, 14], where: "caller", gen: gen("GEN_CLOSED"), handoff: { dir: "out", label: "StopIteration" }, print: "StopIteration", checkpoint: 4, title: "The body returns, so next(g) raises StopIteration", text: "Reaching the end of a generator raises StopIteration in the caller. The frame is gone: state GEN_CLOSED, no locals. Any further next(g) raises StopIteration again." });

// ── Scenario 2: send() into a running average ──────────────────────────
const AVG_CODE = `def averager():
    total = 0
    count = 0
    avg = None
    while True:
        x = yield avg
        total += x
        count += 1
        avg = total / count

g = averager()
print(next(g))
print(g.send(10))
print(g.send(20))
g.close()`;

const avg = builder()
  .step({ lines: [1, 2, 3, 4, 5, 6, 7, 8, 9], where: "caller", gen: null, checkpoint: 0, title: "def averager: a generator that also receives values", text: "x = yield avg both hands avg out and, when resumed, receives the value passed to send()." })
  .step({ lines: [11], where: "caller", gen: gen("GEN_CREATED"), checkpoint: 1, title: "g = averager(): created, nothing runs", text: "No locals exist yet. Sending a value now would fail with TypeError (can't send non-None value to a just-started generator), so it must be primed first." })
  .step({ lines: [12, 2, 3, 4, 5, 6], where: "caller", gen: gen("GEN_SUSPENDED", [["total", "0"], ["count", "0"], ["avg", "None"]], 6), handoff: { dir: "out", label: "yield None" }, print: "None", checkpoint: 2, title: "next(g) primes it: runs to the first yield", text: "The body sets total, count and avg, then pauses at yield avg, handing out None. x is not assigned yet: the yield expression has not produced its value." })
  .step({ lines: [13, 6, 7, 8, 9], where: "generator", gen: gen("GEN_RUNNING", [["total", "10"], ["count", "1"], ["avg", "10.0"], ["x", "10"]]), handoff: { dir: "in", label: "send(10)" }, title: "g.send(10) resumes: the yield expression evaluates to 10", text: "send(10) makes the paused yield return 10, so x = 10. Then total = 10, count = 1, avg = 10 / 1 = 10.0." })
  .step({ lines: [5, 6, 13], where: "caller", gen: gen("GEN_SUSPENDED", [["total", "10"], ["count", "1"], ["avg", "10.0"], ["x", "10"]], 6), handoff: { dir: "out", label: "yield 10.0" }, print: "10.0", checkpoint: 3, title: "Back at the yield: send() returns 10.0", text: "The loop reaches yield avg again, pauses, and send returns the yielded 10.0. All four locals survive the pause." })
  .step({ lines: [14, 6, 7, 8, 9, 5, 6], where: "caller", gen: gen("GEN_SUSPENDED", [["total", "30"], ["count", "2"], ["avg", "15.0"], ["x", "20"]], 6), handoff: { dir: "out", label: "yield 15.0" }, print: "15.0", checkpoint: 4, title: "g.send(20): x = 20, average 15.0", text: "Same cycle: x = 20, total = 30, count = 2, avg = 15.0, then pause at the yield and hand out 15.0." })
  .step({ lines: [15], where: "caller", gen: gen("GEN_CLOSED"), handoff: { dir: "in", label: "close()" }, checkpoint: 5, title: "g.close() ends the generator", text: "close() raises GeneratorExit at the paused yield. Nothing catches it, so the generator finishes: GEN_CLOSED, locals gone. while True never needed to end by itself." });

// ── Scenario 3: a for loop drives the generator ────────────────────────
const FOR_CODE = `def countdown(n):
    while n > 0:
        yield n
        n -= 1

g = countdown(3)
for x in g:
    print(x)
print("loop done")`;

const loop = builder()
  .step({ lines: [1, 2, 3, 4], where: "caller", gen: null, checkpoint: 0, title: "def countdown", text: "A generator function: calling it returns a generator object." })
  .step({ lines: [6], where: "caller", gen: gen("GEN_CREATED", [["n", "3"]]), checkpoint: 1, title: "g = countdown(3): created", text: "n = 3 is bound; the body has not started." })
  .step({ lines: [7, 2, 3, 8], where: "caller", gen: gen("GEN_SUSPENDED", [["n", "3"]], 3), handoff: { dir: "out", label: "yield 3" }, print: "3", title: "for calls iter(g) then next(g): x = 3", text: "A generator is its own iterator (iter(g) is g). The loop calls next(g); the generator runs to yield 3 and pauses; the loop body prints 3." })
  .step({ lines: [7, 4, 2, 3, 8], where: "caller", gen: gen("GEN_SUSPENDED", [["n", "2"]], 3), handoff: { dir: "out", label: "yield 2" }, print: "2", title: "Next iteration: resume, n = 2, yield 2", text: "Each loop iteration is one next(g): resume after the yield, n -= 1, loop, yield again." })
  .step({ lines: [7, 4, 2, 3, 8], where: "caller", gen: gen("GEN_SUSPENDED", [["n", "1"]], 3), handoff: { dir: "out", label: "yield 1" }, print: "1", title: "Next iteration: yield 1", text: "Only one value is ever produced at a time; nothing is stored in a list." })
  .step({ lines: [7, 4, 2], where: "caller", gen: gen("GEN_CLOSED"), handoff: { dir: "out", label: "StopIteration" }, checkpoint: 2, title: "n = 0: the body returns and the for loop stops", text: "next(g) raises StopIteration, and the for statement treats it as the normal end of the loop: no error is shown. g is GEN_CLOSED; looping over it again yields nothing." })
  .step({ lines: [9], where: "caller", gen: gen("GEN_CLOSED"), print: "loop done", checkpoint: 3, title: "Code after the loop runs", text: "The program continues normally after the loop." });

export const GENERATOR_SCENARIOS: GenScenario[] = [
  { id: "next", label: "next() and StopIteration", blurb: "Lazy start, pause at yield, resume after it, end with StopIteration.", code: COUNT_CODE, driver: [[1, 6], [8, 8], [9, 9], [10, 10], [11, 14]], steps: count.steps() },
  { id: "send", label: "send() a value in", blurb: "yield can also receive: a running average fed with send().", code: AVG_CODE, driver: [[1, 9], [11, 11], [12, 12], [13, 13], [14, 14], [15, 15]], steps: avg.steps() },
  { id: "for", label: "for loop over a generator", blurb: "A for loop calls next() for you and stops quietly at StopIteration.", code: FOR_CODE, driver: [[1, 4], [6, 6], [7, 8], [9, 9]], steps: loop.steps() },
];

export function describeGen(step: GenStep): string {
  if (!step.gen) return "No generator object exists yet.";
  const locals = step.gen.locals.length ? step.gen.locals.map(([k, v]) => `${k} = ${v}`).join(", ") : "no locals";
  return `Generator g is ${step.gen.state}${step.gen.at ? `, paused at line ${step.gen.at}` : ""}; ${locals}. ${step.where === "generator" ? "The generator's code is running." : "The caller's code is running."}`;
}
