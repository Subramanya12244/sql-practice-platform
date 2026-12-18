import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-file-handling.md (/notes/python-file-handling). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-file-handling",
  sourceHash: "f1f24c62eebe",
  title: "File handling: open, stream, encode, publish atomically",
  summary: "Open files with an explicit mode and encoding inside with, stream big files line by line, use pathlib for paths, choose text or binary mode deliberately, and publish outputs atomically with a temp file plus os.replace.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Read source and note side by side in full: definition, 4 how-it-works steps, modes, 5 mistakes, 5 best practices, 3 exercises and 4 interview answers match the source; Quick revision carried into takeaways word for word.", "All 5 source code blocks checked: 4 verbatim, including the tempfile examples unchanged; Mermaid (index 3) redrawn with the same 4 nodes, 3 edges and the os.replace label. No output shows a temp-dir path: only names such as customers.txt and errors.log, which are fixed.", "Ran all 4 cpython examples with .venv-daily python -I: outputs match. Added claims checked by running them: 76 chars = 78 bytes (È and è take 2 bytes each), a UTF-8 decode of b'caf\\xe9' without errors= raises UnicodeDecodeError, with_suffix('.log.tmp') gives errors.log.tmp, and x/r mode errors are as shown.", "Visual: screenshots OK. The blank PDF page 10 is a known engine defect."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "open, with, Path", md: "`open(path, mode, encoding=...)` returns a **file object**. The **`with`** statement closes it automatically. **`pathlib.Path`** represents paths and offers helpers such as `read_text`, `glob` and `mkdir`." },
        { type: "prose", md: "Most pipelines start or end with a file: a vendor CSV drop, a JSON export, a log, a Parquet file in object storage. Basic, but **mistakes here corrupt data**." },
        {
          type: "bullets", style: "cross",
          items: [
            "**Wrong encodings** turn names into mojibake.",
            "Files left open **leak handles**; partially written files get picked up by downstream jobs.",
            "Reading a 20 GB file with `read()` **crashes the worker**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: from bytes on disk to lines",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "open() → OS handle → text or binary → one line at a time",
            desc: "open asks the OS for a handle in a mode. In text mode the bytes are decoded with the encoding and newlines are translated, giving str; in binary mode you get raw bytes. Iterating yields one buffered line at a time. Leaving the with block flushes and closes the handle, even on error.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "disk", label: "bytes on disk", shape: "db" },
              { id: "h", label: "OS file handle", sub: "mode r / w / a / x" },
              { id: "text", label: "text mode", sub: "decode with encoding + translate newlines", tone: "definition" },
              { id: "bin", label: "binary mode (b)", sub: "raw bytes", tone: "advanced" },
              { id: "lines", label: "for line in f", sub: "one buffered line at a time", tone: "result" },
              { id: "close", label: "leave with", sub: "flush + close, even on error", shape: "pill", tone: "result" },
            ],
            edges: [
              { from: "disk", to: "h", label: "open()" },
              { from: "h", to: "text", label: "str" },
              { from: "h", to: "bin", label: "bytes" },
              { from: "text", to: "lines" },
              { from: "lines", to: "close" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Modes",
          columns: [{ title: "Does" }, { title: "File exists" }, { title: "File missing" }],
          rows: [
            { label: "`r`", cells: ["read", "reads it", "`FileNotFoundError`"] },
            { label: "`w`", cells: ["write", "**truncates it**", "creates it"], verdict: "bad" },
            { label: "`a`", cells: ["append", "writes at the end", "creates it"] },
            { label: "`x`", cells: ["create-only", "`FileExistsError`", "creates it"], verdict: "good" },
            { label: "`+ b`", cells: ["binary variant (`rb`, `wb`...)", "bytes, no decoding", "-"] },
          ],
          note: "The exists / missing behaviour is checked in the modes example in section 7.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: open and pathlib",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "with open(path, \"r\", encoding=\"utf-8\") as f:\n    for line in f:              # streaming, constant memory\n        ...\n\nwith open(path, \"w\", encoding=\"utf-8\", newline=\"\") as f:\n    f.write(\"text\\n\")\n\nfrom pathlib import Path\np = Path(\"data\") / \"raw\" / \"orders.csv\"\np.parent.mkdir(parents=True, exist_ok=True)\np.write_text(\"...\", encoding=\"utf-8\")\nfor f in Path(\"data\").glob(\"*.csv\"): ...\np.suffix, p.stem, p.name, p.exists(), p.stat().st_size",
          annotations: [
            { line: 1, note: "Always an explicit `encoding`." },
            { line: 2, note: "Streaming: constant memory." },
            { line: 5, note: "`newline=\"\"` when the writer (e.g. `csv`) manages line endings." },
            { line: 9, note: "`/` joins path parts portably." },
            { line: 10, note: "Create parent folders; no error if they exist." },
            { line: 12, note: "Glob for every CSV in a folder." },
            { line: 13, note: "Metadata without opening the file." },
          ],
        },
        {
          type: "table",
          columns: ["attribute", "for Path(\"data\") / \"raw\" / \"orders.csv\""],
          rows: [["p.name", "orders.csv"], ["p.stem", "orders"], ["p.suffix", ".csv"], ["p.parent", "data/raw"]],
          caption: "Path anatomy (values printed by the modes example in section 7).",
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: write, append, read; bytes and encodings",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "margin", tone: "definition", md: "All examples work inside a **temporary directory**, so they leave no files behind." },
        {
          type: "example",
          example: {
            title: "Write, append, stream with line numbers, inspect metadata",
            lang: "python",
            code: "import tempfile\nfrom pathlib import Path\n\nwith tempfile.TemporaryDirectory() as tmp:\n    base = Path(tmp)\n    path = base / \"raw\" / \"customers.txt\"\n    path.parent.mkdir(parents=True)\n\n    with open(path, \"w\", encoding=\"utf-8\") as f:\n        f.write(\"ALFKI,Alfreds Futterkiste\\n\")\n        f.write(\"BLAUS,Blauer See Delikatessen\\n\")\n\n    with open(path, \"a\", encoding=\"utf-8\") as f:\n        f.write(\"MÈRE,Mère Paillarde\\n\")\n\n    with open(path, encoding=\"utf-8\") as f:\n        for number, line in enumerate(f, start=1):\n            print(number, line.rstrip(\"\\n\"))\n\n    print(path.name, path.suffix, path.stat().st_size, \"bytes\")\n    print([p.name for p in base.rglob(\"*.txt\")])",
            run: "cpython",
            output: { kind: "text", text: "1 ALFKI,Alfreds Futterkiste\n2 BLAUS,Blauer See Delikatessen\n3 MÈRE,Mère Paillarde\ncustomers.txt .txt 78 bytes\n['customers.txt']" },
            walkthrough: [
              { lines: [4, 7], md: "Scratch directory, a nested path, its parent folder created." },
              { lines: [9, 14], md: "`w` creates the file, `a` adds to it." },
              { lines: [16, 18], md: "Iterate lines; `rstrip(\"\\n\")` removes the line ending." },
              { lines: [20, 21], md: "78 bytes for 76 characters: `È` and `è` take 2 bytes each in UTF-8. `rglob` searches recursively." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same bytes, different encodings",
            desc: "café encoded as latin-1 is the bytes b'caf\\xe9'. Decoding them as latin-1 gives café back. Decoding as UTF-8 fails on the byte e9; with errors=replace it becomes the replacement character, caf�.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "b", label: "b'caf\\xe9'", sub: "\"café\".encode(\"latin-1\")", shape: "db" },
              { id: "l1", label: "café", sub: "read_text(encoding=\"latin-1\")", tone: "result" },
              { id: "u8", label: "caf�", sub: "utf-8, errors=\"replace\"", tone: "warning" },
            ],
            edges: [
              { from: "b", to: "l1", label: "right encoding" },
              { from: "b", to: "u8", label: "wrong encoding" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Binary mode and encodings",
            lang: "python",
            code: "import tempfile\nfrom pathlib import Path\n\nwith tempfile.TemporaryDirectory() as tmp:\n    p = Path(tmp) / \"latin1.txt\"\n    p.write_bytes(\"café\".encode(\"latin-1\"))\n    print(p.read_bytes())                                  # b'caf\\xe9'\n    print(p.read_text(encoding=\"latin-1\"))                 # café\n    print(p.read_text(encoding=\"utf-8\", errors=\"replace\")) # caf�",
            run: "cpython",
            output: { kind: "text", text: "b'caf\\xe9'\ncafé\ncaf�" },
            walkthrough: [
              { lines: [6, 7], md: "Write and read raw `bytes`: no decoding." },
              { lines: [8, 8], md: "The encoding that wrote the bytes reads them back correctly." },
              { lines: [9, 9], md: "Wrong encoding: without `errors=\"replace\"` this raises `UnicodeDecodeError`." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: atomic publish",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        { type: "prose", md: "Write to a temporary file, then rename it into place, so **readers never see half a file**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Writer → orders.csv.tmp → os.replace → orders.csv → reader",
            desc: "The writer job writes orders.csv.tmp. When it is complete, os.replace renames it to orders.csv in one atomic step on the same file system. The downstream reader only ever opens orders.csv, which is either the old complete file or the new complete file.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "job", label: "Writer job", shape: "pill" },
              { id: "tmpfile", label: "orders.csv.tmp", sub: "may be partial", tone: "warning", shape: "note" },
              { id: "final", label: "orders.csv", sub: "always complete", tone: "result", shape: "note" },
              { id: "reader", label: "Downstream reader", shape: "pill" },
            ],
            edges: [
              { from: "job", to: "tmpfile", label: "write" },
              { from: "tmpfile", to: "final", label: "os.replace (atomic)", tone: "result" },
              { from: "final", to: "reader", label: "read" },
            ],
            steps: [
              { label: "Write everything to the temp name", show: ["job", "tmpfile"] },
              { label: "Rename in one atomic step", show: ["final"] },
              { label: "Readers only see the final name", show: ["reader"] },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Atomic only on **one file system**: keep the temp file in the same directory." },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: filter a large log, publish atomically",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Generate `app.log`", md: "10,000 lines; every 1000th (`i % 1000 == 0`) is `ERROR`." },
            { title: "Stream it", md: "Read `app.log` line by line, write matches to `errors.log.tmp`." },
            { title: "Publish", md: "`os.replace` renames the temp file to `errors.log`.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Stream, filter, write temp, rename",
            lang: "python",
            code: "import os\nimport tempfile\nfrom pathlib import Path\n\nwith tempfile.TemporaryDirectory() as tmp:\n    src = Path(tmp) / \"app.log\"\n    with open(src, \"w\", encoding=\"utf-8\") as f:\n        for i in range(10_000):\n            level = \"ERROR\" if i % 1000 == 0 else \"INFO\"\n            f.write(f\"2024-01-01T00:00:{i % 60:02d} {level} event={i}\\n\")\n\n    out = Path(tmp) / \"errors.log\"\n    part = out.with_suffix(\".log.tmp\")\n    count = 0\n    with open(src, encoding=\"utf-8\") as fin, open(part, \"w\", encoding=\"utf-8\") as fout:\n        for line in fin:                       # one line in memory at a time\n            if \" ERROR \" in line:\n                fout.write(line)\n                count += 1\n    os.replace(part, out)                      # atomic on the same file system\n\n    print(count, \"errors;\", sorted(p.name for p in Path(tmp).iterdir()))",
            run: "cpython",
            output: { kind: "text", text: "10 errors; ['app.log', 'errors.log']" },
            walkthrough: [
              { lines: [7, 10], md: "Build a 10,000-line log: i = 0, 1000, ... 9000 are ERROR lines (10 of them)." },
              { lines: [12, 13], md: "`with_suffix(\".log.tmp\")` gives `errors.log.tmp`." },
              { lines: [15, 19], md: "Two files in one `with`; only the current line is in memory." },
              { lines: [20, 22], md: "After the rename, no `.tmp` file is left: only `app.log` and `errors.log`." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "path = \"data\" + \"/\" + name" }, { type: "code", lang: "python", code: "text = open(path).read()   # huge file, platform encoding" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "path = Path(\"data\") / name" }, { type: "code", lang: "python", code: "with open(path, encoding=\"utf-8\") as f: ..." }] },
          verdict: "Portable paths, explicit encoding, streamed reads, guaranteed close.",
        },
        {
          type: "example",
          example: {
            title: "w truncates, a appends, x refuses, r needs the file",
            lang: "python",
            code: "from pathlib import Path\n\nwith open(\"run.txt\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"day 1\\n\")\nwith open(\"run.txt\", \"a\", encoding=\"utf-8\") as f:\n    f.write(\"day 2\\n\")\nprint(Path(\"run.txt\").read_text(encoding=\"utf-8\").splitlines())\n\nwith open(\"run.txt\", \"w\", encoding=\"utf-8\") as f:   # meant \"a\"?\n    f.write(\"day 3\\n\")\nprint(Path(\"run.txt\").read_text(encoding=\"utf-8\").splitlines())\n\ntry:\n    open(\"run.txt\", \"x\", encoding=\"utf-8\")\nexcept FileExistsError as e:\n    print(\"x mode:\", type(e).__name__)\ntry:\n    open(\"missing.txt\", \"r\", encoding=\"utf-8\")\nexcept FileNotFoundError as e:\n    print(\"r mode:\", type(e).__name__)\n\np = Path(\"data\") / \"raw\" / \"orders.csv\"\nprint(p.name, p.stem, p.suffix, p.parent.as_posix())",
            run: "cpython",
            output: { kind: "text", text: "['day 1', 'day 2']\n['day 3']\nx mode: FileExistsError\nr mode: FileNotFoundError\norders.csv orders .csv data/raw" },
            walkthrough: [
              { lines: [3, 7], md: "`w` then `a`: both lines kept." },
              { lines: [9, 11], md: "`w` again: yesterday's lines are **gone**." },
              { lines: [13, 20], md: "`x` refuses an existing file; `r` refuses a missing one." },
              { lines: [22, 23], md: "Path anatomy used in section 3." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Not specifying `encoding`: the default **depends on the platform**.",
            "`f.read()` or `readlines()` on huge files.",
            "Opening with `\"w\"` when you meant `\"a\"`, **truncating yesterday's data**.",
            "Building paths with string concatenation instead of `Path` or `os.path.join`.",
            "Writing outputs **in place**, so a crash leaves a partial file that downstream jobs load.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Habits",
          columns: [{ title: "Do" }, { title: "Because" }],
          rows: [
            { label: "Big files", cells: ["iterate lines, or `f.read(1 << 20)` chunks for binary", "constant memory"], verdict: "good" },
            { label: "Every open", cells: ["`with`", "closed + flushed even on error"], verdict: "good" },
            { label: "Outputs", cells: ["temp name + `os.replace`", "no half files"], verdict: "good" },
            { label: "Tests / scratch", cells: ["`tempfile.TemporaryDirectory()`", "nothing left behind"], verdict: "good" },
            { label: "Analytics files", cells: ["Parquet via pandas or pyarrow", "columnar, better than CSV"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "Why use with open(...) instead of open and close?",
        "How do you process a file larger than memory?",
        "How do you avoid downstream jobs reading a half-written file?",
        "What is the difference between text and binary mode?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Mode that creates but fails if the file exists?", md: "`\"x\"`: raises `FileExistsError`, protecting an earlier run's output." },
            { title: "Count lines in a 10 GB file?", md: "`with open(p, encoding=\"utf-8\") as f: n = sum(1 for _ in f)`: iteration streams." },
            { title: "Why `newline=\"\"` when writing CSV?", md: "`csv` writes its own line endings; without it Windows adds an extra `\\r`: blank rows." },
            { title: "`with open(...)` vs open/close?", md: "Closes even when an exception is raised: no leaked handles, buffers flushed." },
            { title: "File larger than memory?", md: "Stream: iterate lines, read chunks, or `pandas.read_csv(..., chunksize=N)`." },
            { title: "Avoid half-written files downstream?", md: "Temp file in the same directory, then `os.replace` (atomic on one file system); or a `_SUCCESS` marker after the data." },
            { title: "Text vs binary mode?", md: "Text decodes to `str` and translates newlines; binary returns raw `bytes` (images, compressed files, exact bytes)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`with open(p, mode, encoding=\"utf-8\")` always.",
    "Modes: `r`, `w` (truncate), `a`, `x`, plus `b` for binary.",
    "Iterate lines to stream big files.",
    "`pathlib.Path` for joins, globbing and metadata.",
    "Atomic publish: write temp, then `os.replace`.",
    "`tempfile` for scratch space.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the atomic-publish diagram in section 5 with the same nodes and edges." }],
});
