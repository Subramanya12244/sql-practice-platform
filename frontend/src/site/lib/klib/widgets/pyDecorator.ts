/**
 * py-decorator: a decorator runs once at definition time and rebinds the name to a wrapper; each call then flows through the
 * wrapper into the original function and back. Hand-traced, CPython 3.12+ semantics. src/test/klibWidgetsPy.test.ts compares
 * every step's call/return `event` with sys.settrace (same order, arguments and return values), the stdout, and the `facts`.
 */
import type { Scenario, WidgetStep } from "./core";
import type { CallEvent } from "./pyCallStack";

export interface FnObject { id: string; title: string; body: string }

export interface DecStep extends WidgetStep {
  lines: number[];
  /** Names (global, or "name (frame)" for a local) → function object id. */
  names: { name: string; obj: string }[];
  objects: FnObject[];
  /** Object → object references held in closures (and __wrapped__). */
  links: { from: string; to: string; label: string }[];
  /** Call stack, bottom-first, as display strings; index 0 is <module>. */
  stack: string[];
  event?: CallEvent;
  changed: string[];
  stdout: string;
}

export interface DecScenario extends Scenario<DecStep> {
  code: string;
  /** Python expressions evaluated after the code runs, with their repr. Shown to the learner and checked in CPython. */
  facts: { expr: string; value: string }[];
}

type S = Omit<DecStep, "title" | "text" | "lines" | "event" | "changed">;

function builder() {
  const steps: DecStep[] = [];
  let st: S = { names: [], objects: [], links: [], stack: ["<module>"], stdout: "" };
  const b = {
    step(lines: number[], title: string, text: string, edit: (s: S) => void, changed: string[], event?: CallEvent) {
      const n: S = { names: st.names.map((x) => ({ ...x })), objects: [...st.objects], links: [...st.links], stack: [...st.stack], stdout: st.stdout };
      edit(n);
      st = n;
      steps.push({ lines, title, text, ...n, changed, ...(event ? { event } : {}) });
      return b;
    },
    steps: () => steps,
  };
  return b;
}
const bind = (s: S, name: string, obj: string) => { const x = s.names.find((n) => n.name === name); if (x) x.obj = obj; else s.names.push({ name, obj }); };
const unbind = (s: S, name: string) => { s.names = s.names.filter((n) => n.name !== name); };

// ── Scenario 1: one decorator with functools.wraps ─────────────────────
const LOG_CODE = `import functools

def log_calls(func):
    print(f"decorating {func.__name__}")
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        print(f"before {func.__name__}{args}")
        result = func(*args, **kwargs)
        print(f"after {func.__name__} -> {result}")
        return result
    return wrapper

@log_calls
def add(a, b):
    return a + b

print(add(2, 3))`;

const W = "log_calls.<locals>.wrapper";
const log = builder()
  .step([1, 3], "import functools; def log_calls", "def creates the decorator function and binds the name log_calls. Its body has not run.", (s) => { s.objects.push({ id: "LC", title: "function log_calls", body: "log_calls(func)" }); bind(s, "log_calls", "LC"); }, ["log_calls", "LC"])
  .step([13, 14, 15], "@log_calls def add: the function is created but not yet named", "Python evaluates the decorator expression, then creates the add function object. The name add is not bound yet: the object goes straight to the decorator.", (s) => { s.objects.push({ id: "A", title: "function add (the original)", body: "add(a, b): return a + b" }); }, ["A"])
  .step([4], "Definition time: log_calls(add) runs and prints", "The decorator is called exactly once, now, with the original function as func. It prints \"decorating add\" before add has ever been called.", (s) => { bind(s, "func (log_calls frame)", "A"); s.stack.push("log_calls(func=<function add>)"); s.stdout += "decorating add\n"; }, ["func (log_calls frame)"], { kind: "call", fn: "log_calls", args: { func: "<function add>" } })
  .step([5, 6], "wrapper is defined and functools.wraps copies add's metadata", "wrapper closes over func, so it can call the original later. functools.wraps copies __name__, __qualname__ and __doc__ from add onto wrapper and sets wrapper.__wrapped__ = add.", (s) => { s.objects.push({ id: "W", title: "function wrapper (wraps add)", body: "__name__ = 'add'" }); bind(s, "wrapper (log_calls frame)", "W"); s.links.push({ from: "W", to: "A", label: "func, __wrapped__" }); }, ["W", "wrapper (log_calls frame)"])
  .step([11, 13], "log_calls returns wrapper, and the name add is bound to it", "The decorator's return value replaces the function: add now names wrapper. The original is still alive, reachable only through wrapper's closure and add.__wrapped__.", (s) => { unbind(s, "func (log_calls frame)"); unbind(s, "wrapper (log_calls frame)"); bind(s, "add", "W"); s.stack.pop(); }, ["add"], { kind: "return", fn: "log_calls", value: "<function add>" })
  .step([17, 6], "add(2, 3) actually calls wrapper", "Calling add pushes a wrapper frame (its code is still named wrapper even though __name__ says add). args = (2, 3).", (s) => { s.stack.push("wrapper(*args=(2, 3))"); }, ["W"], { kind: "call", fn: W, args: {} })
  .step([7], "wrapper runs its \"before\" code", "Code before the inner call runs first and prints \"before add(2, 3)\".", (s) => { s.stdout += "before add(2, 3)\n"; }, [])
  .step([8, 14], "wrapper calls the original add(2, 3)", "func(*args, **kwargs) calls the original function: a third frame is pushed.", (s) => { s.stack.push("add(a=2, b=3)"); }, ["A"], { kind: "call", fn: "add", args: { a: "2", b: "3" } })
  .step([15], "The original add returns 5", "Its frame is popped and 5 goes back to wrapper.", (s) => { s.stack.pop(); }, ["A"], { kind: "return", fn: "add", value: "5" })
  .step([8, 9], "wrapper runs its \"after\" code", "result = 5, then \"after add -> 5\" is printed: code after the inner call runs last.", (s) => { s.stdout += "after add -> 5\n"; }, [])
  .step([10], "wrapper returns 5", "The wrapper frame is popped. To the caller it looked like a normal call to add.", (s) => { s.stack.pop(); }, ["W"], { kind: "return", fn: W, value: "5" })
  .step([17], "print(5)", "Order of output: decorating (once, at definition), before, after, then the result.", (s) => { s.stdout += "5\n"; }, []);

// ── Scenario 2: stacked decorators ─────────────────────────────────────
const STACK_CODE = `def bold(f):
    def w():
        return "<b>" + f() + "</b>"
    return w

def italic(f):
    def w():
        return "<i>" + f() + "</i>"
    return w

@bold
@italic
def hi():
    return "hi"

print(hi())`;

const BW = "bold.<locals>.w", IW = "italic.<locals>.w";
const stacked = builder()
  .step([1, 6], "def bold and def italic", "Two decorators. Each returns a new function w that wraps f's result in a tag.", (s) => { s.objects.push({ id: "B", title: "function bold", body: "bold(f)" }, { id: "I", title: "function italic", body: "italic(f)" }); bind(s, "bold", "B"); bind(s, "italic", "I"); }, ["bold", "italic"])
  .step([11, 12, 13, 14], "@bold @italic def hi: the original hi is created", "The decorator expressions are evaluated top to bottom, then the function object is created. Nothing is bound to hi yet.", (s) => { s.objects.push({ id: "H", title: "function hi (the original)", body: "hi(): return \"hi\"" }); }, ["H"])
  .step([12, 6, 7], "The decorator nearest the def is applied first: italic(hi)", "Decorators are applied bottom-up. italic receives the original hi and defines its own w that closes over f = hi.", (s) => { s.stack.push("italic(f=<function hi>)"); bind(s, "f (italic frame)", "H"); s.objects.push({ id: "IW", title: "function italic.<locals>.w", body: "returns <i> + f() + </i>" }); s.links.push({ from: "IW", to: "H", label: "f (closure)" }); }, ["IW", "f (italic frame)"], { kind: "call", fn: "italic", args: { f: "<function hi>" } })
  .step([9], "italic returns its w", "italic's frame is popped. Its result, not the original hi, is what bold receives next.", (s) => { s.stack.pop(); unbind(s, "f (italic frame)"); }, ["IW"], { kind: "return", fn: "italic", value: `<function ${IW}>` })
  .step([11, 1, 2], "Then bold is applied to italic's w", "bold(f) receives italic's w as f and defines its own w around it.", (s) => { s.stack.push(`bold(f=<function ${IW}>)`); bind(s, "f (bold frame)", "IW"); s.objects.push({ id: "BW", title: "function bold.<locals>.w", body: "returns <b> + f() + </b>" }); s.links.push({ from: "BW", to: "IW", label: "f (closure)" }); }, ["BW", "f (bold frame)"], { kind: "call", fn: "bold", args: { f: `<function ${IW}>` } })
  .step([4, 13], "bold returns its w, and hi is bound to it", "hi = bold(italic(hi)). The name hi now refers to bold's w; no functools.wraps here, so hi.__qualname__ is 'bold.<locals>.w'.", (s) => { s.stack.pop(); unbind(s, "f (bold frame)"); bind(s, "hi", "BW"); }, ["hi"], { kind: "return", fn: "bold", value: `<function ${BW}>` })
  .step([16, 2], "hi() calls the outermost wrapper first: bold's w", "Applied bottom-up, called top-down: the outer layer runs first.", (s) => { s.stack.push("bold.w()"); }, ["BW"], { kind: "call", fn: BW, args: {} })
  .step([3, 7], "bold's w calls f(): italic's w", "To build \"<b>\" + f() + \"</b>\" it must first call f, which is italic's w.", (s) => { s.stack.push("italic.w()"); }, ["IW"], { kind: "call", fn: IW, args: {} })
  .step([8, 13], "italic's w calls f(): the original hi", "Four frames: <module>, bold.w, italic.w, hi.", (s) => { s.stack.push("hi()"); }, ["H"], { kind: "call", fn: "hi", args: {} })
  .step([14], "hi returns 'hi'", "The innermost function finishes first.", (s) => { s.stack.pop(); }, ["H"], { kind: "return", fn: "hi", value: "'hi'" })
  .step([8], "italic's w returns '<i>hi</i>'", "Each layer wraps the result on the way back out.", (s) => { s.stack.pop(); }, ["IW"], { kind: "return", fn: IW, value: "'<i>hi</i>'" })
  .step([3], "bold's w returns '<b><i>hi</i></b>'", "The outermost layer adds its tag last, so bold ends up outside italic.", (s) => { s.stack.pop(); }, ["BW"], { kind: "return", fn: BW, value: "'<b><i>hi</i></b>'" })
  .step([16], "print shows <b><i>hi</i></b>", "Swap the two decorator lines and the output becomes <i><b>hi</b></i>.", (s) => { s.stdout += "<b><i>hi</i></b>\n"; }, []);

export const DECORATOR_SCENARIOS: DecScenario[] = [
  {
    id: "wraps", label: "One decorator", blurb: "Definition-time call, name rebinding, then before / original / after on every call.", code: LOG_CODE, steps: log.steps(),
    facts: [
      { expr: "add.__name__", value: "'add'" },
      { expr: "add.__code__.co_name", value: "'wrapper'" },
      { expr: "add.__wrapped__.__name__", value: "'add'" },
      { expr: "add is add.__wrapped__", value: "False" },
    ],
  },
  {
    id: "stacked", label: "Stacked decorators", blurb: "@bold over @italic: applied bottom-up, called top-down.", code: STACK_CODE, steps: stacked.steps(),
    facts: [
      { expr: "hi.__qualname__", value: "'bold.<locals>.w'" },
      { expr: "hi.__closure__[0].cell_contents.__qualname__", value: "'italic.<locals>.w'" },
      { expr: "hi.__closure__[0].cell_contents.__closure__[0].cell_contents.__qualname__", value: "'hi'" },
    ],
  },
];

export function describeDecorator(step: DecStep): string {
  const names = step.names.map((n) => `${n.name} refers to ${step.objects.find((o) => o.id === n.obj)?.title ?? n.obj}`).join("; ");
  const links = step.links.map((l) => `${step.objects.find((o) => o.id === l.from)?.title} holds ${step.objects.find((o) => o.id === l.to)?.title} as ${l.label}`).join("; ");
  return `${names || "No names yet"}.${links ? ` ${links}.` : ""} Call stack from the bottom: ${step.stack.join(", ")}.`;
}
