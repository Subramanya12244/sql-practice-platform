import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d019.md (Daily day 19). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d019",
  sourceHash: "814231ae3ead",
  title: "Day 19: Files: open(), with, reading, writing, pathlib and encodings",
  summary: "A file survives the program: open() asks the operating system for a file object in a mode (r, w, a, x), a with block always closes it, you read whole, as a list or line by line, write strings that carry their own newlines, build portable paths with pathlib.Path, and pass encoding=\"utf-8\" explicitly.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["examples-3-4 / transform after Example 4, op `level = line.split()[0]; counts[level] += 1` | wrong: on `counts = {}` this raises KeyError: 'INFO' (CPython), the exact failure Example 4 avoids | right: the lesson's line `counts[level] = counts.get(level, 0) + 1`.", "Nits (not failing): modes comparison \"add `b`\" row does not fit the File missing / File exists columns; `with` diagram set-up node says \"open the file\" although `open()` runs before the context manager's set-up.", "Checked: 8 code blocks verbatim; line refs correct; UTF-8 bytes of café [99, 97, 102, 195, 169] run in CPython.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed examples-3-4 transform op to counts[level] = counts.get(level, 0) + 1 as in the lesson.", "HP1 re-check: examples-3-4 transform op is now counts[level] = counts.get(level, 0) + 1, matching the lesson code. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Open a text file for reading, writing or appending with `open()`, and say what each mode does to existing content.",
          "Use a `with` block so a file is always closed, and say why that matters.",
          "Read a file whole, line by line, or as a list of lines, and pick the method for the file size.",
          "Build and inspect paths with `pathlib.Path`; read, write, check and delete files through it.",
          "Choose an encoding on purpose and explain what goes wrong with the wrong one.",
        ] },
      ],
    },
    {
      id: "why-files",
      heading: "Why programs need files",
      kicker: "2",
      covers: ["Understand", "Why programs need files"],
      blocks: [
        { type: "callout", tone: "definition", title: "File", md: "A **named block of data on disk** that survives after the program ends. Variables vanish when it ends. A **text file** holds characters: `.txt`, `.csv`, `.json`, `.log`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Your program talks to the disk through a file object",
            desc: "The program asks the operating system to open a file. The operating system returns a file object, a handle that remembers the file and the current position. The program reads or writes through it, then closes it so the operating system finishes writing and releases the file.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "prog", label: "your program", sub: "variables live in memory", shape: "service" },
              { id: "fo", label: "file object", sub: "handle: file + position", tone: "definition", shape: "pill" },
              { id: "os", label: "operating system", sub: "opens, writes, releases", shape: "box" },
              { id: "disk", label: "disk", sub: "survives the program", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "prog", to: "os", label: "open(path, mode)" },
              { from: "os", to: "fo", label: "returns" },
              { from: "fo", to: "disk", label: "read / write" },
              { from: "fo", to: "os", label: "close()", style: "dashed" },
            ],
            caption: "Input arrives as a file (a downloaded export); output leaves as a file (a report, a cleaned data set).",
          },
        },
        { type: "margin", md: "DataForge's browser Python has a small in-memory file system: each example first creates the file it needs, so it behaves the same in the browser and on your computer." },
      ],
    },
    {
      id: "modes",
      heading: "open() and modes",
      kicker: "3",
      covers: ["open() and modes", "Common misconception"],
      blocks: [
        { type: "prose", md: "`open(path, mode, encoding=...)` returns the file object. The **mode** says what you intend to do:" },
        { type: "comparison", title: "What each mode does to an existing file", columns: [{ title: "File missing" }, { title: "File exists" }], rows: [
          { label: "`\"r\"` read (default)", cells: ["`FileNotFoundError`", "reads from the start"], verdict: "neutral" },
          { label: "`\"w\"` write", cells: ["creates it", "**empties it immediately**, even if you write nothing"], verdict: "bad" },
          { label: "`\"a\"` append", cells: ["creates it", "adds to the end, keeps what is there"], verdict: "good" },
          { label: "`\"x\"` exclusive create", cells: ["creates it", "`FileExistsError`: a safe way to avoid overwriting"], verdict: "good" },
          { label: "add `\"b\"` (`\"rb\"`)", cells: ["raw bytes, not text", "for images and archives; not needed for text"] },
        ] },
        {
          type: "compare",
          left: { title: "Misconception: `\"w\"` adds", tone: "warning", blocks: [{ type: "prose", md: "`\"w\"` **replaces** the file. Opening an existing file with `\"w\"` is the most common way to lose data by accident." }] },
          right: { title: "Use `\"a\"` to add", tone: "result", blocks: [{ type: "prose", md: "Think twice before opening an existing file with `\"w\"`. Example 3 shows `['first run', 'second run']` after `\"a\"`, then `['fresh start']` after `\"w\"`." }] },
        },
      ],
    },
    {
      id: "with-statement",
      heading: "The with statement",
      kicker: "4",
      covers: ["The with statement"],
      blocks: [
        { type: "code", lang: "python", code: "with open(\"notes.txt\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"hello\\n\")\n# the file is closed here", caption: "From the lesson.", annotations: [
          { line: 1, note: "set-up: open, bind the file object to `f`" },
          { line: 3, note: "clean-up: `close()` runs here, even after an error" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A context manager: set-up, block, guaranteed clean-up",
            desc: "When the with block starts, the context manager does its set-up (open the file). The block runs. Whether it finishes normally or fails half way, the clean-up runs: for a file object that is close(), which flushes the buffer to disk.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "enter", label: "set-up", sub: "open the file", shape: "pill" },
              { id: "block", label: "with block", sub: "read / write via f", tone: "definition" },
              { id: "ok", label: "finishes", shape: "note" },
              { id: "err", label: "error half way", tone: "warning", shape: "note" },
              { id: "close", label: "close()", sub: "buffer flushed to disk", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "enter", to: "block" },
              { from: "block", to: "ok" },
              { from: "block", to: "err", style: "dashed" },
              { from: "ok", to: "close" },
              { from: "err", to: "close", label: "still runs" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Without with", md: "`f = open(...)` means you must remember `f.close()`, also when an error happens. Forgetting leaves data stuck in a **buffer** (memory Python fills before writing to disk), so the file looks empty or short. Day 27 writes its own context managers." },
        {
          type: "example",
          example: {
            title: "Data waits in the buffer until close()",
            lang: "python",
            code: "f = open(\"buf.txt\", \"w\", encoding=\"utf-8\")\nf.write(\"hello\\n\")\nprint(repr(open(\"buf.txt\", encoding=\"utf-8\").read()))\nf.close()\nprint(repr(open(\"buf.txt\", encoding=\"utf-8\").read()))",
            run: "cpython",
            output: { kind: "text", text: "''\n'hello\\n'" },
            walkthrough: [
              { lines: [1, 3], md: "Still open: the text is in the buffer, the file on disk reads as empty in this run." },
              { lines: [4, 5], md: "After `close()` the data is on disk. A `with` block does this for you." },
            ],
          },
        },
      ],
    },
    {
      id: "reading",
      heading: "Reading: three ways",
      kicker: "5",
      layout: "wide",
      covers: ["Reading: three ways"],
      blocks: [
        { type: "comparison", title: "Pick by file size", columns: [{ title: "Returns" }, { title: "Memory" }], rows: [
          { label: "`f.read()`", cells: ["the whole file as one string", "everything: a 5 GB file is 5 GB of memory"], verdict: "neutral" },
          { label: "`f.readlines()`", cells: ["a list of lines, each still ending in `\"\\n\"`", "everything"], verdict: "neutral" },
          { label: "`for line in f:`", cells: ["one line at a time", "only that line: the default for anything large"], verdict: "good" },
        ] },
        {
          type: "trace",
          code: "with open(\"fruit.txt\", encoding=\"utf-8\") as f:\n    print(repr(f.readline()))\n    print(repr(f.read()))\n    print(repr(f.read()))",
          steps: [
            { line: 1, vars: { position: "start", file: "'apple\\nbanana\\ncherry\\n'" }, note: "Opening starts at the beginning." },
            { line: 2, vars: { position: "after apple", printed: "'apple\\n'" }, note: "`readline()`: the next line, newline included." },
            { line: 3, vars: { position: "end", printed: "'banana\\ncherry\\n'" }, note: "`read()`: the **remaining** content." },
            { line: 4, vars: { position: "end", printed: "''" }, note: "Already at the end: `\"\"`, not the content again." },
          ],
          caption: "The file object remembers a position (end of Example 2; printed values are the lesson's output). Open the file again to start over.",
        },
        { type: "callout", tone: "tip", title: "Strip the newline", md: "Every line except possibly the last ends with `\"\\n\"`; `print` adds another, so you get blank lines between them. Use `line.rstrip(\"\\n\")` or `line.strip()` (Day 4)." },
      ],
    },
    {
      id: "writing",
      heading: "Writing",
      kicker: "6",
      covers: ["Writing"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "`f.write(text)` writes a string and **returns the number of characters**; it adds **no newline**.",
          "Numbers need `str()` or an f-string first.",
          "`f.writelines(list_of_strings)` writes each string as given, again with no newlines.",
          "`print(text, file=f)` writes and **adds** the newline.",
        ] },
        {
          type: "example",
          example: {
            title: "write, writelines and print(file=...) side by side",
            lang: "python",
            code: "with open(\"out.txt\", \"w\", encoding=\"utf-8\") as f:\n    print(f.write(\"a\"), f.write(str(42)))\n    f.writelines([\"x\", \"y\"])\n    print(\"line\", 7, file=f)\nwith open(\"out.txt\", encoding=\"utf-8\") as f:\n    print(repr(f.read()))",
            run: "cpython",
            output: { kind: "text", text: "1 2\n'a42xyline 7\\n'" },
            walkthrough: [
              { lines: [2, 2], md: "Character counts 1 and 2; the number went through `str()`." },
              { lines: [3, 4], md: "`writelines` glues `x` and `y` on; only `print` ended the line." },
              { lines: [5, 6], md: "Everything ran together except the final `\\n` from `print`." },
            ],
          },
        },
      ],
    },
    {
      id: "pathlib",
      heading: "Paths and pathlib",
      kicker: "7",
      layout: "wide",
      covers: ["Paths and pathlib"],
      blocks: [
        { type: "comparison", title: "Relative or absolute", columns: [{ title: "Starts from" }], rows: [
          { label: "relative: `data/sales.csv`", cells: ["the **working directory** (where the program runs)"] },
          { label: "absolute", cells: ["the root of the disk"] },
          { label: "`\"data\" + \"\\\\\" + name`", cells: ["breaks on other systems: separators differ"], verdict: "bad" },
          { label: "`Path(\"data\") / \"sales.csv\"`", cells: ["`/` joins with the right separator"], verdict: "good" },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["path"], rows: [["reports/2026/jan.txt"]] }],
          op: "p.name, p.stem, p.suffix, p.parent",
          opLang: "python",
          output: { type: "table", columns: ["name", "stem", "suffix", "parent"], rows: [["jan.txt", "jan", ".txt", "reports/2026"]] },
          caption: "A `Path` reports its parts as properties (Example 5's printed output). `stem` is the name without its extension.",
        },
        { type: "glossary", items: [
          { term: ".exists() / .is_file()", md: "`True` or `False`" },
          { term: ".mkdir(parents=True, exist_ok=True)", md: "create the folder and its parents; no error if it exists" },
          { term: ".iterdir() / .glob(\"*.txt\")", md: "list a folder / matching paths (sort before printing)" },
          { term: ".read_text() / .write_text()", md: "open, read or write, and close in one call" },
          { term: ".unlink()", md: "delete the file" },
        ] },
      ],
    },
    {
      id: "encodings",
      heading: "Encodings",
      kicker: "8",
      covers: ["Encodings"],
      blocks: [
        { type: "callout", tone: "definition", title: "Encoding", md: "Disks store **bytes**, not characters. An encoding is the rule that converts characters to bytes and back. **UTF-8** can represent every character: the sensible default for files you create." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same bytes, two decoding rules: café or cafÃ©",
            desc: "café encoded as UTF-8 is five bytes: 99, 97, 102, 195, 169. Decoding them as UTF-8 gives café back. Decoding the same bytes as Latin-1 reads 195 and 169 as two separate characters and shows cafÃ©.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "txt", label: "\"café\"", sub: "4 characters", shape: "pill" },
              { id: "bytes", label: "UTF-8 bytes", sub: "99 97 102 195 169 (5 bytes)", shape: "db" },
              { id: "good", label: "read as utf-8", sub: "café", tone: "result" },
              { id: "bad", label: "read as latin-1", sub: "cafÃ©", tone: "warning" },
            ],
            edges: [
              { from: "txt", to: "bytes", label: "encode(\"utf-8\")" },
              { from: "bytes", to: "good", label: "matching rule" },
              { from: "bytes", to: "bad", label: "wrong rule", style: "dashed" },
            ],
            caption: "Byte values executed below; café / cafÃ© and the lengths 4 and 5 are Example 6's printed output.",
          },
        },
        {
          type: "example",
          example: {
            title: "Look at the bytes",
            lang: "python",
            code: "word = \"café\"\nprint(list(word.encode(\"utf-8\")))\nprint(list(word.encode(\"latin-1\")))\nprint(word.encode(\"utf-8\").decode(\"latin-1\"))\ntry:\n    word.encode(\"latin-1\").decode(\"utf-8\")\nexcept UnicodeDecodeError as e:\n    print(\"UnicodeDecodeError:\", e.reason)",
            run: "cpython",
            output: { kind: "text", text: "[99, 97, 102, 195, 169]\n[99, 97, 102, 233]\ncafÃ©\nUnicodeDecodeError: unexpected end of data" },
            walkthrough: [
              { lines: [2, 3], md: "`é` is two bytes in UTF-8, one in Latin-1." },
              { lines: [4, 4], md: "Wrong rule, no error: garbled text." },
              { lines: [5, 8], md: "Wrong rule the other way: an error." },
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "Python's default depends on the operating system: **always** pass `encoding=\"utf-8\"`.",
          "Old Windows export? Try `encoding=\"cp1252\"` or `\"latin-1\"`.",
          "`newline`: leave the default for text; pass `newline=\"\"` only when the `csv` module asks (Day 20).",
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "result", title: "Sample vs real data", md: "Pipelines read raw exports and write cleaned output. **Streaming** line by line, **closing** reliably and getting the **encoding** right separate a job that works on a sample from one that survives real data." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "with open(path, mode, encoding=\"utf-8\") as f:\n    ...", caption: "Open with a context manager.", annotations: [
          { line: 1, note: "`path`: string or `Path`; `mode`: r, w, a, x; `f` exists only inside the block" },
        ] },
        { type: "code", lang: "python", code: "for line in f:\n    line = line.rstrip(\"\\n\")\n\np = Path(\"out\") / \"report.txt\"\np.parent.mkdir(parents=True, exist_ok=True)\np.write_text(\"text\", encoding=\"utf-8\")", caption: "Iterate lines; path operations.", annotations: [
          { line: 5, note: "make sure the folder exists first" },
        ] },
        { type: "table", columns: ["Call", "Returns"], rows: [
          ["`open(path, \"r\")`", "A file object for reading."],
          ["`f.read()`", "The remaining content as one string."],
          ["`f.readline()`", "The next line, or `\"\"` at the end."],
          ["`f.readlines()`", "A list of all remaining lines."],
          ["`f.write(s)`", "The number of characters written."],
          ["`f.writelines(seq)`", "`None`; writes each string unchanged."],
          ["`Path(p) / \"x\"`", "A new `Path`."],
          ["`p.exists()`, `p.is_file()`", "`True` or `False`."],
          ["`p.name`, `p.stem`, `p.suffix`", "Parts of the final path component, as strings."],
          ["`p.read_text()`, `p.write_text(s)`", "The text; the number of characters written."],
          ["`p.glob(\"*.txt\")`", "An iterator of matching paths (sort it before printing)."],
          ["`p.unlink()`", "`None`; deletes the file."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: write then read, three ways to read lines",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Write, then read back", "Example 2: Three ways to read lines"],
      blocks: [
        { type: "code", lang: "python", code: `with open("fruit.txt", "w", encoding="utf-8") as f:
    n = f.write("apple\\n")
    f.write("banana\\n")
    f.write("cherry\\n")
print(n)

with open("fruit.txt", encoding="utf-8") as f:
    text = f.read()
print(repr(text))
print(len(text))`, caption: "Example 1", annotations: [
          { line: 1, note: "`\"w\"` creates the file" },
          { line: 2, note: "each line needs its own `\\n`; returns 6 characters" },
          { line: 9, note: "`repr` makes the newlines visible" },
        ] },
        { type: "code", lang: "text", code: "6\n'apple\\nbanana\\ncherry\\n'\n20", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `with open("fruit.txt", "w", encoding="utf-8") as f:
    f.write("apple\\nbanana\\ncherry\\n")

with open("fruit.txt", encoding="utf-8") as f:
    print(f.readlines())

with open("fruit.txt", encoding="utf-8") as f:
    for number, line in enumerate(f, start=1):
        print(number, line.rstrip("\\n"))

with open("fruit.txt", encoding="utf-8") as f:
    print(repr(f.readline()))
    print(repr(f.read()))
    print(repr(f.read()))`, caption: "Example 2", annotations: [
          { line: 5, note: "list: newlines kept" },
          { line: 8, note: "streaming loop, numbered with `enumerate`" },
          { line: 14, note: "position already at the end: `''`" },
        ] },
        { type: "code", lang: "text", code: "['apple\\n', 'banana\\n', 'cherry\\n']\n1 apple\n2 banana\n3 cherry\n'apple\\n'\n'banana\\ncherry\\n'\n''", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: w erases, a appends; line-by-line processing",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: \"w\" erases, \"a\" appends", "Example 4: Processing a file line by line"],
      blocks: [
        { type: "code", lang: "python", code: `with open("log.txt", "w", encoding="utf-8") as f:
    f.write("first run\\n")
with open("log.txt", "a", encoding="utf-8") as f:
    f.write("second run\\n")
with open("log.txt", encoding="utf-8") as f:
    print(f.read().splitlines())

with open("log.txt", "w", encoding="utf-8") as f:
    f.write("fresh start\\n")
with open("log.txt", encoding="utf-8") as f:
    print(f.read().splitlines())

try:
    open("log.txt", "x")
except FileExistsError:
    print("x mode refuses to overwrite")`, caption: "Example 3", annotations: [
          { line: 3, note: "`\"a\"`: added to the end" },
          { line: 8, note: "`\"w\"` on an existing file: old content gone" },
          { line: 14, note: "`\"x\"`: the file exists, so it refuses" },
        ] },
        { type: "code", lang: "text", code: "['first run', 'second run']\n['fresh start']\nx mode refuses to overwrite", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `lines = ["INFO start", "WARN slow query", "", "INFO loaded 40 rows", "ERROR disk full", "INFO done"]
with open("app.log", "w", encoding="utf-8") as f:
    f.write("\\n".join(lines) + "\\n")

counts = {}
with open("app.log", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if not line:
            continue
        level = line.split()[0]
        counts[level] = counts.get(level, 0) + 1

for level in sorted(counts):
    print(level, counts[level])`, caption: "Example 4", annotations: [
          { line: 7, note: "one line in memory at a time" },
          { line: 9, note: "skip the blank line" },
          { line: 12, note: "count per level (Day 10 `get` pattern)" },
          { line: 14, note: "sorted for stable output" },
        ] },
        { type: "code", lang: "text", code: "ERROR 1\nINFO 3\nWARN 1", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["line in app.log"], rows: [["INFO start"], ["WARN slow query"], ["(blank)"], ["INFO loaded 40 rows"], ["ERROR disk full"], ["INFO done"]], highlightRows: [2] }],
          op: "level = line.split()[0]; counts[level] = counts.get(level, 0) + 1",
          opLang: "text",
          output: { type: "table", columns: ["level", "count"], rows: [["ERROR", 1], ["INFO", 3], ["WARN", 1]] },
          caption: "The streaming count of Example 4: the blank line is skipped; the counts are the lesson's printed output.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: pathlib; encodings and a report writer",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: pathlib", "Example 6: Encodings and a safe report writer"],
      blocks: [
        { type: "code", lang: "python", code: `from pathlib import Path

folder = Path("reports") / "2026"
folder.mkdir(parents=True, exist_ok=True)
(folder / "jan.txt").write_text("100\\n", encoding="utf-8")
(folder / "feb.txt").write_text("120\\n", encoding="utf-8")

p = folder / "jan.txt"
print(p)
print(p.name, p.stem, p.suffix, p.parent)
print(p.exists(), (folder / "mar.txt").exists())
print(p.read_text(encoding="utf-8").strip())
print([x.name for x in sorted(folder.glob("*.txt"))])
p.unlink()
print([x.name for x in sorted(folder.iterdir())])`, caption: "Example 5", annotations: [
          { line: 4, note: "create the folder first" },
          { line: 5, note: "write without an explicit `open`" },
          { line: 13, note: "sorted: disk listing order is not guaranteed" },
          { line: 14, note: "delete `jan.txt`" },
        ] },
        { type: "code", lang: "text", code: "reports/2026/jan.txt\njan.txt jan .txt reports/2026\nTrue False\n100\n['feb.txt', 'jan.txt']\n['feb.txt']", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `from pathlib import Path

word = "café"
print(len(word), len(word.encode("utf-8")), len(word.encode("latin-1")))
Path("w.txt").write_bytes(word.encode("utf-8"))
print(Path("w.txt").read_text(encoding="utf-8"))
print(Path("w.txt").read_text(encoding="latin-1"))

sales = {"Berlin": 1200, "Lisbon": 950, "Oslo": 780}
with open("report.txt", "w", encoding="utf-8") as f:
    f.write("City | Sales\\n")
    for city, amount in sorted(sales.items()):
        f.write(f"{city} | {amount}\\n")
    print("Total |", sum(sales.values()), file=f)
print(Path("report.txt").read_text(encoding="utf-8"), end="")`, caption: "Example 6", annotations: [
          { line: 4, note: "4 characters, 5 UTF-8 bytes, 4 Latin-1 bytes" },
          { line: 7, note: "wrong encoding: garbled `cafÃ©`" },
          { line: 13, note: "f-string turns the number into text" },
          { line: 14, note: "`print(..., file=f)` adds the newline" },
        ] },
        { type: "code", lang: "text", code: "4 5 4\ncafé\ncafÃ©\nCity | Sales\nBerlin | 1200\nLisbon | 950\nOslo | 780\nTotal | 2930", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Files at work", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Reading raw exports", cells: ["`for line in f` (Examples 2, 4)", "millions of lines, small memory; `read()` would load it all"] },
          { label: "Writing reports, cleaned data", cells: ["`\"w\"` fresh output, `\"a\"` running journal (Example 3)", "decides whether history is kept"] },
          { label: "Organising folders of files", cells: ["`pathlib` + `glob` (Example 5)", "one file per day or region; portable output paths"] },
          { label: "Handling foreign text", cells: ["explicit `encoding=\"utf-8\"` (Example 6)", "accents and symbols break default-encoding jobs"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`\"w\"` on an existing file: emptied, no error",
            "`write()` without `\"\\n\"`: `applebananacherry`",
            "no `with`, no `close()`: data missing",
            "second `read()` gives `\"\"`",
            "printing unstripped lines: blank lines between",
            "wrong encoding: `UnicodeDecodeError` or `cafÃ©`",
            "`\"data\" + \"\\\\\" + name`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`\"a\"` to add, `\"x\"` to be safe",
            "end every line with `\"\\n\"`",
            "always `with open(...) as f:`",
            "reopen the file or keep the first result",
            "`line.rstrip(\"\\n\")`",
            "pass the right `encoding`",
            "`Path(\"data\") / name`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Two of the mistakes, run",
            lang: "python",
            code: "with open(\"fruit.txt\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"apple\\nbanana\\n\")\nwith open(\"fruit.txt\", encoding=\"utf-8\") as f:\n    for line in f:\n        print(line)\ntry:\n    open(\"missing.txt\")\nexcept FileNotFoundError as e:\n    print(type(e).__name__)",
            run: "cpython",
            output: { kind: "text", text: "apple\n\nbanana\n\nFileNotFoundError" },
            walkthrough: [
              { lines: [3, 5], md: "Each line keeps its `\\n` and `print` adds another: blank lines." },
              { lines: [6, 9], md: "Mode `\"r\"` (the default) needs the file to exist." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "Standard form", md: "`with open(path, \"r\", encoding=\"utf-8\") as f:`" },
          { term: "Modes", md: "`r` read, `w` replace, `a` append, `x` exclusive create, `b` bytes" },
          { term: "Reading", md: "`for line in f` memory-friendly; `f.read()` one string; `f.readlines()` a list" },
          { term: "pathlib", md: "`Path(a) / b`, `.name`, `.stem`, `.suffix`, `.exists()`, `.glob()`, `.read_text()`, `.write_text()`" },
          { term: "Encoding", md: "bytes in, bytes out: the encoding is the translation rule" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 20 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write", md: "`scores.txt` with `ada 90`, `bo 72`, `cy 85` in a `with` block." },
          { title: "Append", md: "`di 60`." },
          { title: "Read line by line", md: "Print names with score 80 or more, in file order, then `Total lines: 4`." },
          { title: "Check", md: "Prints `ada`, `cy`, `Total lines: 4`; `Path(\"scores.txt\").read_text().count(\"\\n\")` is 4." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 20 (CSV and JSON)", md: "Write `people.csv` with a header and two rows; read it back with `for line in f` and `line.split(\",\")`. Feel how much work `csv.DictReader` will save." },
      ],
    },
  ],
  takeaways: [
    "`open()` returns a file object; a `with` block closes it, even after an error.",
    "`\"r\"` reads, `\"w\"` replaces (even writing nothing), `\"a\"` appends, `\"x\"` refuses to overwrite.",
    "Loop over the file for one line at a time; `read()` and `readlines()` load everything.",
    "The file object keeps a position: a second `read()` returns `\"\"`.",
    "`write()` never adds a newline; strip `\"\\n\"` when reading.",
    "`pathlib.Path` builds portable paths: `/`, `.name`, `.stem`, `.suffix`, `.glob()`, `.unlink()`.",
    "Always pass `encoding=\"utf-8\"`; garbled `cafÃ©` means the wrong rule.",
  ],
});
