import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 Python rank 3. No asyncio teaching existed. Scope: I/O-bound concurrency only. */
export default defineConceptNote({
  version: 1,
  id: "python-async",
  subject: "python",
  category: "Concurrency",
  title: "async / await and asyncio for I/O-bound work",
  difficulty: "Advanced",
  summary: "Coroutines declared with async def pause at every await, letting a single-threaded event loop run other coroutines while one waits for I/O; asyncio.gather and TaskGroup run many waits concurrently.",
  keywords: ["async", "await", "asyncio", "coroutine", "event loop", "gather", "taskgroup", "semaphore", "to_thread", "concurrency", "non-blocking io"],
  tags: ["asyncio", "concurrency", "io-bound"],
  estMinutes: 22,
  topics: ["python-async-programming"],
  prerequisites: ["note:python-functions", "note:python-api-integration", "klib:python-generators"],
  related: ["note:python-exceptions", "klib:python-context-managers", "note:etl-retries", "note:python-api-integration"],
  status: "published",
  covers: {
    tags: ["rate limits", "retries", "concurrency"],
    learningTopics: ["python:advanced", "python:etl"],
    notes: ["python-api-integration"],
  },

  learn: [
    "What a coroutine is, and what `await` really does (yield control to the event loop).",
    "How `asyncio.run`, `asyncio.gather` and `asyncio.TaskGroup` run many I/O waits at the same time on one thread.",
    "How to limit concurrency with a `Semaphore` and handle failures from a group of tasks.",
    "Why a blocking call inside a coroutine freezes everything, and how `asyncio.to_thread` avoids it.",
  ],
  definition:
    "A **coroutine function** is defined with `async def`; calling it returns a coroutine object without running its body. Inside it, `await expr` suspends the coroutine until the awaited operation (another coroutine, a Task or a Future) finishes, handing control back to the **event loop**, which runs whichever other coroutine is ready. asyncio gives **concurrency on one thread**: many operations wait at the same time, but only one piece of Python code runs at any moment.",
  why:
    "Data pipelines often spend most of their time waiting: for an HTTP API, a database or object storage. Sequential code waits for each request in turn; with asyncio, 100 API pages can be in flight at once, so total time approaches the slowest request rather than the sum, without the overhead and shared-state risks of 100 threads. It does **not** speed up CPU-bound work (parsing, maths): that needs processes or vectorized libraries.",
  analogy:
    "One waiter serving many tables: after taking an order (sending a request) the waiter does not stand at the kitchen door (blocking), but serves other tables and comes back when the dish is ready (await resumes).",
  howItWorks: [
    {
      heading: "Coroutines, tasks and the event loop",
      blocks: [
        { type: "steps", items: [
          { title: "`async def fetch(...)`", md: "Defines a coroutine function. `fetch()` creates a coroutine object; nothing runs yet." },
          { title: "`asyncio.run(main())`", md: "Creates an event loop, runs `main()` to completion, then closes the loop. Use it once, at the program's entry point." },
          { title: "`await something`", md: "Suspends the current coroutine; the loop runs other ready work and resumes this one when `something` completes." },
          { title: "`asyncio.create_task(coro)` / `gather` / `TaskGroup`", md: "Wrap coroutines in Tasks so they run **concurrently**. Awaiting coroutines one after another (`await a(); await b()`) runs them sequentially." },
        ] },
      ],
    },
    {
      heading: "gather vs TaskGroup",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "asyncio.gather(*coros)" }, { title: "async with asyncio.TaskGroup() (3.11+)" }],
          rows: [
            { label: "Results", cells: ["List in argument order", "Read `task.result()` after the block"] },
            { label: "One task fails", cells: ["First exception propagates; other tasks keep running unless you cancel them (`return_exceptions=True` collects errors instead)", "Remaining tasks are cancelled; errors are raised together as an `ExceptionGroup` (handle with `except*`)"] },
            { label: "Recommended for", cells: ["Simple fan-out where you want all results", "Structured concurrency: no task outlives the block"], verdict: "good" },
          ],
        },
      ],
    },
    {
      heading: "Never block the loop",
      blocks: [
        { type: "callout", tone: "warning", title: "One blocking call stops every coroutine", md: "`time.sleep`, `requests.get`, a synchronous database driver or a long CPU loop inside `async def` holds the only thread, so no other coroutine runs until it returns. Use async libraries (`asyncio.sleep`, an async HTTP client, an async DB driver) or move blocking calls to a worker thread with `await asyncio.to_thread(func, *args)`." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Event loop interleaving three coroutines started by gather",
        desc: "The loop starts orders, customers and products; each awaits sleep and yields; the loop resumes customers first (0.1 s), then products (0.2 s), then orders (0.3 s), and gather returns results in argument order.",
        provenance: "conceptual",
        lanes: [
          { id: "loop", label: "event loop" },
          { id: "o", label: "fetch orders (0.3 s)" },
          { id: "c", label: "fetch customers (0.1 s)" },
          { id: "p", label: "fetch products (0.2 s)" },
        ],
        nodes: [
          { id: "o1", label: "start, await sleep", lane: "o" },
          { id: "c1", label: "start, await sleep", lane: "c" },
          { id: "p1", label: "start, await sleep", lane: "p" },
          { id: "idle", label: "all waiting: loop idles", lane: "loop", tone: "advanced" },
          { id: "c2", label: "done customers", lane: "c", tone: "result" },
          { id: "p2", label: "done products", lane: "p", tone: "result" },
          { id: "o2", label: "done orders", lane: "o", tone: "result" },
          { id: "res", label: "gather returns [orders, customers, products]", lane: "loop", tone: "result" },
        ],
        edges: [
          { from: "o1", to: "loop", label: "yield", kind: "return" },
          { from: "c1", to: "loop", label: "yield", kind: "return" },
          { from: "p1", to: "loop", label: "yield", kind: "return" },
          { from: "loop", to: "c2", label: "resume at 0.1 s", kind: "message" },
          { from: "loop", to: "p2", label: "resume at 0.2 s", kind: "message" },
          { from: "loop", to: "o2", label: "resume at 0.3 s", kind: "message" },
        ],
        steps: [
          { label: "1. Each task runs until its first await, then yields to the loop", show: ["o1", "c1", "p1"] },
          { label: "2. While all three wait, no Python code runs", show: ["idle"] },
          { label: "3. The loop resumes each task when its wait ends: shortest first", show: ["c2", "p2", "o2"] },
          { label: "4. gather returns results in the order the coroutines were passed", show: ["res"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "python",
    template: "async def {name}({params}):\n    {value} = await {awaitable}\n\nasync def main():\n    {results} = await asyncio.gather({coros})\n\nasyncio.run(main())",
    parts: [
      { key: "name", label: "coroutine function", md: "`async def` makes calling it return a coroutine object." },
      { key: "awaitable", label: "awaitable", md: "A coroutine, Task or Future: `asyncio.sleep(1)`, `client.get(url)`.", tone: "definition" },
      { key: "value", label: "await result", md: "The value the awaitable produced." },
      { key: "coros", label: "coroutines", md: "Run concurrently by gather; results come back in this order.", tone: "result" },
      { key: "results", label: "results list", md: "One entry per coroutine." },
      { key: "params", label: "parameters", md: "Ordinary parameters.", optional: true },
    ],
  },
  examples: [
    {
      title: "Concurrent waits with asyncio.gather",
      lang: "python",
      code: `import asyncio


async def fetch(name: str, delay: float) -> str:
    print(f"start {name}")
    await asyncio.sleep(delay)
    print(f"done  {name}")
    return f"{name}: ok"


async def main() -> None:
    results = await asyncio.gather(
        fetch("orders", 0.3),
        fetch("customers", 0.1),
        fetch("products", 0.2),
    )
    print(results)


asyncio.run(main())`,
      run: "cpython",
      output: { kind: "text", text: `start orders
start customers
start products
done  customers
done  products
done  orders
['orders: ok', 'customers: ok', 'products: ok']` },
      walkthrough: [
        { lines: [4, 8], md: "`asyncio.sleep` stands in for network I/O. At `await` the coroutine pauses and gives control back to the loop." },
        { lines: [12, 16], md: "`gather` wraps the three coroutines in tasks. All three start before any finishes: the three `start` lines come first." },
        { lines: [5, 7], md: "They finish in order of their wait (0.1, 0.2, 0.3 s), not the order they were started, so the whole run takes about as long as the slowest wait instead of the sum." },
        { lines: [17, 17], md: "The results list is in **argument** order regardless of finishing order." },
        { lines: [20, 20], md: "`asyncio.run` starts the event loop for `main()` and closes it at the end." },
      ],
    },
    {
      title: "TaskGroup, a concurrency limit and failure handling",
      lang: "python",
      code: `import asyncio

limit = asyncio.Semaphore(2)
running = 0
peak = 0


async def download(page: int) -> int:
    global running, peak
    async with limit:
        running += 1
        peak = max(peak, running)
        await asyncio.sleep(0.01)
        running -= 1
    if page == 4:
        raise ValueError(f"page {page} is corrupt")
    return page * 10


async def main() -> None:
    try:
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(download(p)) for p in range(1, 4)]
        print([t.result() for t in tasks])
        print("peak concurrent downloads:", peak)

        async with asyncio.TaskGroup() as tg:
            for p in range(3, 6):
                tg.create_task(download(p))
    except* ValueError as group:
        for exc in group.exceptions:
            print("failed:", exc)


asyncio.run(main())`,
      run: "cpython",
      output: { kind: "text", text: `[10, 20, 30]
peak concurrent downloads: 2
failed: page 4 is corrupt` },
      walkthrough: [
        { lines: [3, 3], md: "A semaphore with 2 permits: at most two downloads hold it at once (protects an API's rate limit or a connection pool)." },
        { lines: [10, 14], md: "`async with limit` waits for a permit. The counters record how many downloads ran at the same time." },
        { lines: [22, 25], md: "The `TaskGroup` block only exits when every task is done. Three tasks, but the peak is 2 because of the semaphore." },
        { lines: [27, 29], md: "In the second group page 4 raises. The TaskGroup cancels the tasks still running and raises an `ExceptionGroup`." },
        { lines: [30, 32], md: "`except*` (3.11+) handles the `ValueError`s inside the group; only one task failed." },
      ],
    },
    {
      title: "A blocking call freezes the loop; to_thread does not",
      lang: "python",
      code: `import asyncio
import threading


def wait_for_signal(signal: threading.Event, timeout: float) -> str:
    # Blocking: parks the calling thread until the event is set or the timeout passes.
    return "signal seen" if signal.wait(timeout) else "timed out"


async def heartbeat(signal: threading.Event) -> None:
    await asyncio.sleep(0)
    signal.set()


async def main() -> None:
    signal = threading.Event()
    task = asyncio.create_task(heartbeat(signal))
    print("blocking call in the loop:", wait_for_signal(signal, 0.2))
    await task

    signal = threading.Event()
    task = asyncio.create_task(heartbeat(signal))
    result = await asyncio.to_thread(wait_for_signal, signal, 5)
    print("blocking call in a thread:", result)
    await task


asyncio.run(main())`,
      run: "cpython",
      output: { kind: "text", text: `blocking call in the loop: timed out
blocking call in a thread: signal seen` },
      walkthrough: [
        { lines: [5, 7], md: "An ordinary blocking function, like a synchronous HTTP or database call." },
        { lines: [10, 12], md: "A coroutine that, once the loop runs it, sets the event." },
        { lines: [16, 18], md: "Calling the blocking function directly inside `main` holds the loop's only thread, so `heartbeat` never gets to run and the wait times out." },
        { lines: [21, 24], md: "`asyncio.to_thread` runs the blocking function in a worker thread and awaits it, so the loop stays free: `heartbeat` runs and the signal is seen." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Calling a coroutine without awaiting it",
      wrong: { lang: "python", code: "async def save(row): ...\n\nasync def main():\n    save(row)  # returns a coroutine; nothing runs" },
      right: { lang: "python", code: "async def main():\n    await save(row)" },
      why: "Calling a coroutine function only creates a coroutine object. Without `await` (or a task) the body never runs, and Python warns *coroutine 'save' was never awaited* when it is garbage-collected.",
    },
    {
      title: "Awaiting in a loop when you meant concurrency",
      wrong: { lang: "python", code: "for url in urls:\n    pages.append(await fetch(url))" },
      right: { lang: "python", code: "pages = await asyncio.gather(*(fetch(u) for u in urls))" },
      why: "Each `await` waits for one request before starting the next, so it is as slow as synchronous code. Create tasks (gather, TaskGroup) to overlap the waits, and add a Semaphore if the server has limits.",
    },
    {
      title: "Blocking calls inside async def",
      wrong: { lang: "python", code: "async def fetch(url):\n    time.sleep(1)\n    return requests.get(url).text" },
      right: { lang: "python", code: "async def fetch(url):\n    await asyncio.sleep(1)\n    return await asyncio.to_thread(lambda: requests.get(url).text)" },
      why: "Blocking calls hold the single loop thread, so every other coroutine stops (example 3). Use async libraries or `to_thread`.",
    },
  ],
  whenToUse: [
    "Many independent network or disk waits: calling paginated APIs, fetching files from object storage, health checks.",
    "Servers and clients that handle many connections at once (async web frameworks).",
    "When you need fine control over concurrency limits, timeouts (`asyncio.timeout`) and cancellation.",
  ],
  whenNotToUse: [
    "CPU-bound work (parsing, number crunching): asyncio runs one coroutine at a time; use multiprocessing or vectorized libraries.",
    "A handful of sequential calls in a script: synchronous code is simpler.",
    "When your libraries are all synchronous and cannot be wrapped cheaply: threads may be simpler.",
  ],
  interview: [
    { q: "What is the difference between concurrency and parallelism in asyncio?", a: "asyncio provides concurrency: many tasks make progress by interleaving at await points on one thread. Parallelism means code running at the same instant on several cores, which asyncio does not give you; use processes for that.", level: "Intermediate" },
    { q: "What does await actually do?", a: "It suspends the current coroutine until the awaitable completes and returns control to the event loop, which runs other ready tasks. When the awaited operation finishes, the loop resumes the coroutine with the result (or raises its exception).", level: "Intermediate" },
    { q: "gather vs TaskGroup?", a: "Both run tasks concurrently. gather returns results in order and, by default, propagates the first exception while other tasks keep running. TaskGroup (3.11+) is structured: when one task fails it cancels the rest and raises all errors as an ExceptionGroup, and no task outlives the block.", level: "Advanced" },
    { q: "How do you call a blocking library from async code?", a: "Run it in a thread with `await asyncio.to_thread(func, *args)` (or `loop.run_in_executor`), so the event loop keeps running. Better, use an async-native library.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
    { entryId: "note:etl-retries", label: "Theory note: retries in pipelines", href: "/notes/etl-retries" },
    { entryId: "day:e107", label: "Daily lesson (engineer path): rate limits and retries", href: "/daily/engineer/day/107" },
  ],
  practice: [
    { kind: "python-exercise", ref: "rate-limiter-class", href: "/practice/python/rate-limiter-class", label: "Rate limiter class (the limit a Semaphore enforces)" },
    { kind: "python-exercise", ref: "collect-paginated-results", href: "/practice/python/collect-paginated-results", label: "Collect paginated results" },
    { kind: "python-exercise", ref: "simulated-worker-pool", href: "/practice/python/simulated-worker-pool", label: "Simulated worker pool (scheduling concurrent jobs)" },
    { kind: "daily", ref: "e103", href: "/daily/engineer/day/103", label: "Daily (engineer) day 103: API requests with Python" },
  ],
  revision: [
    "`async def` → coroutine; nothing runs until awaited or wrapped in a task.",
    "`await` = pause here, let the loop run others, resume with the result.",
    "`asyncio.run(main())` once at the entry point.",
    "gather / TaskGroup for concurrency; Semaphore to limit it.",
    "Never block the loop: async libraries or `asyncio.to_thread`.",
    "I/O-bound only; CPU-bound needs processes.",
  ],
  keyTerms: [
    { term: "Coroutine", md: "The object returned by calling an `async def` function; it can be suspended and resumed." },
    { term: "Event loop", md: "The scheduler that runs ready tasks and resumes them when their I/O completes." },
    { term: "Task", md: "A coroutine scheduled to run concurrently on the loop (`asyncio.create_task`)." },
    { term: "Structured concurrency", md: "Tasks are bound to a block (TaskGroup) and cannot outlive it." },
  ],
  references: ["PEP 492 (Coroutines with async and await syntax)", "PEP 654 (Exception Groups and except*)", "Python 3.12 docs: asyncio (Coroutines and Tasks, Synchronization Primitives)"],
});
