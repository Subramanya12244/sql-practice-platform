import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d023.md (Daily day 23). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d023",
  sourceHash: "f87c929a8b81",
  title: "Day 23: Dates and times: datetime, timedelta, parsing and time zones",
  summary: "date, datetime and timedelta are values you can compare, sort, add and subtract; strptime parses text with an exactly matching format and strftime/isoformat write it; naive datetimes have no zone while aware ones do, astimezone shows the same moment elsewhere, and month arithmetic, daylight saving and naive/aware mixing are the classic traps.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; all 13 fences verbatim; lines checked by script; strftime codes table, both readings of 03/04/2026, UTC times, 29 days and 2026-03-07T06:45:00 run in CPython and match.", "Source issue for the lead (not the note): d023.md line 13 swaps the readings (\"4th of March in much of the world and the 3rd of April in the United States\"); the note is right (day-first 3 April, US 4 March, verified), so the note and the printed lesson disagree until the lesson is fixed.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Create `date`, `datetime` and `timedelta` values and read their parts (year, month, day, weekday, hour).",
          "Add and subtract time with `timedelta`; measure a gap in days and in seconds.",
          "Parse text with `strptime` and `fromisoformat`; format with `strftime` and `isoformat`.",
          "Tell naive from timezone-aware datetimes and convert between zones.",
          "Recognise the pitfalls: month arithmetic, daylight saving, naive/aware mixing, wrong format codes.",
        ] },
      ],
    },
    {
      id: "dates-are-values",
      heading: "Dates are values, not text",
      kicker: "2",
      covers: ["Understand", "Dates are values, not text"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "\"03/04/2026\" as text is two different dates",
            desc: "Read day-first, 03/04/2026 is the 3rd of April 2026; read month-first, as in the United States, it is the 4th of March 2026. A date value removes the ambiguity.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "txt", label: "\"03/04/2026\"", sub: "text", tone: "warning", shape: "doc" },
              { id: "dm", label: "2026-04-03", sub: "%d/%m/%Y: day first" },
              { id: "md", label: "2026-03-04", sub: "%m/%d/%Y: month first (US)" },
            ],
            edges: [
              { from: "txt", to: "dm", label: "much of the world" },
              { from: "txt", to: "md", label: "United States" },
            ],
            caption: "Both dates from an executed `strptime` run (see the pitfalls section).",
          },
        },
        { type: "comparison", title: "Three classes in the datetime module", columns: [{ title: "Holds" }, { title: "Example" }], rows: [
          { label: "`date`", cells: ["year, month, day", "`date(2026, 3, 15)`"] },
          { label: "`datetime`", cells: ["a date plus hour, minute, second, microsecond", "`datetime(2026, 3, 15, 14, 30)`"] },
          { label: "`timedelta`", cells: ["a **duration**", "3 days, 90 minutes"] },
        ], note: "`from datetime import date, datetime, timedelta`. Values can be compared, sorted and subtracted." },
        { type: "callout", tone: "tip", title: "Fixed dates only", md: "`datetime.now()` and `date.today()` change every day, so results cannot be checked. Reproducible pipelines **pass the date in** as an argument; every example here uses fixed dates." },
      ],
    },
    {
      id: "creating-reading",
      heading: "Creating and reading",
      kicker: "3",
      covers: ["Creating and reading"],
      blocks: [
        { type: "callout", tone: "definition", title: "Argument order", md: "Always **year, month, day**, then hour, minute, second. Prints in ISO form `2026-03-15`: year-month-day, which also sorts correctly as text." },
        { type: "table", columns: ["Expression", "Value for date(2026, 3, 15)"], rows: [
          ["`d.year, d.month, d.day`", "2026 3 15"],
          ["`d.weekday()`", "6 (Monday 0 ... Sunday 6)"],
          ["`d.strftime(\"%A\")`", "Sunday"],
          ["`datetime(2026, 3, 15, 14, 30)`", "2026-03-15 14:30:00"],
          ["`dt.hour, dt.minute`", "14 30"],
        ], caption: "Values from Example 1's printed output. `.isoweekday()` numbers the week 1 to 7 instead." },
        {
          type: "array",
          name: "weekday() numbers, Monday to Sunday",
          values: [0, 1, 2, 3, 4, 5, 6],
          highlight: { cells: [[6]], tone: "result" },
          caption: "Monday is 0. Highlighted: 15 March 2026, a Sunday (6).",
        },
      ],
    },
    {
      id: "timedelta",
      heading: "Arithmetic with timedelta",
      kicker: "4",
      layout: "wide",
      covers: ["Arithmetic with timedelta"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Dates minus dates give durations; dates plus durations give dates",
            desc: "date(2026, 3, 15) minus date(2026, 3, 1) is a timedelta of 14 days. 1 March plus 30 days is 31 March. 15 March minus two weeks is 1 March.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "m1", label: "2026-03-01", sub: "start" },
              { id: "m15", label: "2026-03-15", sub: "end", tone: "definition" },
              { id: "m31", label: "2026-03-31", sub: "start + timedelta(days=30)", tone: "result" },
            ],
            edges: [
              { from: "m1", to: "m15", label: "end - start = 14 days" },
              { from: "m1", to: "m31", label: "start + 30 days", style: "dashed" },
            ],
            caption: "Dates and gaps from Example 2's printed output. `end - timedelta(weeks=2)` lands back on 2026-03-01.",
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Build from `days`, `seconds`, `minutes`, `hours` or `weeks`. **No `months`**: months have different lengths.",
          "Stored as days, seconds and microseconds, so `.days` is only the **whole-days part**.",
          "`.total_seconds()` is the full length; divide by 3600 for hours.",
          "Compare (`delta > timedelta(days=7)`) and multiply by a number.",
        ] },
        {
          type: "example",
          example: {
            title: "How 36 hours is stored",
            lang: "python",
            code: "from datetime import timedelta\nd = timedelta(hours=36)\nprint(repr(d))\nprint(d.days, d.seconds, d.total_seconds() / 3600)\nprint(d * 2, d > timedelta(days=1))",
            run: "cpython",
            output: { kind: "text", text: "datetime.timedelta(days=1, seconds=43200)\n1 43200 36.0\n3 days, 0:00:00 True" },
            walkthrough: [
              { lines: [3, 4], md: "1 day plus 43200 seconds: `.days` alone says 1, not 1.5." },
              { lines: [5, 5], md: "Multiply and compare like numbers." },
            ],
          },
        },
      ],
    },
    {
      id: "parsing-formatting",
      heading: "Parsing and formatting",
      kicker: "5",
      covers: ["Parsing and formatting"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "strptime parses text in; strftime formats text out",
            desc: "The text 15/03/2026 14:30 is parsed with the format %d/%m/%Y %H:%M into the datetime 2026-03-15 14:30:00, which strftime with %d %b %Y, %H:%M writes as 15 Mar 2026, 14:30 and isoformat writes as 2026-03-15T14:30:00.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "in", label: "\"15/03/2026 14:30\"", sub: "text", shape: "doc" },
              { id: "dt", label: "datetime", sub: "2026-03-15 14:30:00", tone: "definition", shape: "pill" },
              { id: "out1", label: "\"15 Mar 2026, 14:30\"", sub: "strftime", tone: "result", shape: "doc" },
              { id: "out2", label: "\"2026-03-15T14:30:00\"", sub: "isoformat", tone: "result", shape: "doc" },
            ],
            edges: [
              { from: "in", to: "dt", label: "strptime(\"%d/%m/%Y %H:%M\")" },
              { from: "dt", to: "out1", label: "strftime(\"%d %b %Y, %H:%M\")" },
              { from: "dt", to: "out2", label: "isoformat()" },
            ],
            caption: "Values from Example 3's printed output.",
          },
        },
        { type: "table", columns: ["Code", "Means", "For 2026-03-15 00:00"], rows: [
          ["`%Y`", "four-digit year", "2026"], ["`%m`", "month number", "03"], ["`%d`", "day", "15"], ["`%H`", "hour, 24-hour clock", "00"], ["`%M`", "minute", "00"], ["`%S`", "second", "00"], ["`%b`", "short month name", "Mar"], ["`%B`", "full month name", "March"], ["`%A`", "weekday name", "Sunday"],
        ], caption: "Codes from the lesson; the last column from an executed `strftime(\"%Y %m %d %H %M %S %b %B %A\")`." },
        { type: "callout", tone: "warning", title: "Exact match", md: "The format must match the text **exactly**, separators included, or `strptime` raises `ValueError`. For ISO text use `date.fromisoformat(\"2026-03-15\")` / `datetime.fromisoformat(...)` and `.isoformat()`. Store and exchange ISO whenever you can." },
      ],
    },
    {
      id: "time-zones",
      heading: "Time zones: naive and aware",
      kicker: "6",
      layout: "wide",
      covers: ["Time zones: naive and aware"],
      blocks: [
        {
          type: "compare",
          left: { title: "Naive", tone: "warning", blocks: [{ type: "prose", md: "No time zone: 09:00 is a different instant in Oslo and in Tokyo." }] },
          right: { title: "Aware", tone: "result", blocks: [{ type: "prose", md: "Carries a `tzinfo`: its offset from **UTC** (the world reference, no daylight saving)." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One instant, three clocks: astimezone changes only the display",
            desc: "12:00 UTC on 15 March 2026 is shown as 14:00 at +02:00 and 07:00 at -05:00. They are the same moment, so subtracting the UTC value and the +02:00 value gives 0:00:00.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "plus2", label: "14:00+02:00", sub: "timezone(timedelta(hours=2))" },
              { id: "utc", label: "12:00+00:00", sub: "timezone.utc", tone: "definition", shape: "pill" },
              { id: "minus5", label: "07:00-05:00", sub: "timezone(timedelta(hours=-5))" },
            ],
            edges: [
              { from: "utc", to: "plus2", label: "astimezone" },
              { from: "utc", to: "minus5", label: "astimezone" },
            ],
            notes: [{ target: "utc", md: "`utc - utc.astimezone(plus2)` is `0:00:00`", tone: "result", side: "bottom" }],
            caption: "Values from Example 4's printed output.",
          },
        },
        { type: "comparison", title: "Zone tools", columns: [{ title: "Does" }], rows: [
          { label: "`timezone.utc`, `timezone(timedelta(hours=2))`", cells: ["UTC; a fixed offset"] },
          { label: "`zoneinfo.ZoneInfo(\"Europe/Berlin\")`", cells: ["a real region with its daylight saving rules (system time zone database)"] },
          { label: "`.astimezone(zone)`", cells: ["**converts**: same moment, different clock"], verdict: "good" },
          { label: "`.replace(tzinfo=zone)`", cells: ["**relabels** without converting: only when you know the naive value's zone"], verdict: "neutral" },
          { label: "naive `-` aware", cells: ["`TypeError`"], verdict: "bad" },
        ], note: "Safe habit: store timestamps in UTC, convert to local time only for display." },
        {
          type: "example",
          example: {
            title: "replace relabels, astimezone converts",
            lang: "python",
            code: "from datetime import datetime, timedelta, timezone\n\nplus2 = timezone(timedelta(hours=2))\nnaive = datetime(2026, 3, 15, 12, 0)\nutc = naive.replace(tzinfo=timezone.utc)\nrelabelled = utc.replace(tzinfo=plus2)\nconverted = utc.astimezone(plus2)\nprint(relabelled)\nprint(converted)\nprint(utc - relabelled, utc - converted)",
            run: "cpython",
            output: { kind: "text", text: "2026-03-15 12:00:00+02:00\n2026-03-15 14:00:00+02:00\n2:00:00 0:00:00" },
            walkthrough: [
              { lines: [5, 5], md: "Fine: we know the naive value was UTC." },
              { lines: [6, 7], md: "`replace` keeps 12:00 and swaps the label; `astimezone` moves the clock to 14:00." },
              { lines: [10, 10], md: "The relabelled value is a different moment, wrong by the offset." },
            ],
          },
        },
      ],
    },
    {
      id: "pitfalls",
      heading: "Common pitfalls",
      kicker: "7",
      covers: ["Common pitfalls"],
      blocks: [
        { type: "comparison", title: "Five traps", columns: [{ title: "What happens" }, { title: "Do instead" }], rows: [
          { label: "Month arithmetic", cells: ["31 January + 30 days = 2 March", "compute from `year` and `month`; decide what to do when the day does not exist"], verdict: "bad" },
          { label: "Daylight saving", cells: ["a local day is 23 or 25 hours; `+ timedelta(days=1)` keeps the clock time, not 24 real hours", "compare in UTC (Example 5)"], verdict: "bad" },
          { label: "Naive + aware", cells: ["`TypeError`", "make both aware"], verdict: "bad" },
          { label: "Ambiguous text", cells: ["`03/04/2026` read two ways", "agree on a format"], verdict: "bad" },
          { label: "`.days` alone", cells: ["`timedelta(hours=36).days` is 1, not 1.5", "`.total_seconds()`"], verdict: "bad" },
        ] },
        {
          type: "example",
          example: {
            title: "Month-end and ambiguous text, run",
            lang: "python",
            code: "from datetime import date, datetime, timedelta\n\njan31 = date(2026, 1, 31)\nprint(jan31 + timedelta(days=30))\ntry:\n    print(jan31.replace(month=2))\nexcept ValueError as error:\n    print(\"ValueError:\", error)\nprint(datetime.strptime(\"03/04/2026\", \"%d/%m/%Y\").date(), datetime.strptime(\"03/04/2026\", \"%m/%d/%Y\").date())",
            run: "cpython",
            output: { kind: "text", text: "2026-03-02\nValueError: day 31 must be in range 1..28 for month 2 in year 2026\n2026-04-03 2026-03-04" },
            walkthrough: [
              { lines: [4, 4], md: "30 days is not \"one month\"." },
              { lines: [5, 8], md: "\"Same day next month\" does not exist for 31 January: you must decide (for example, clamp to 28)." },
              { lines: [9, 9], md: "Same text, two dates, depending on the agreed format." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"astimezone changes the moment\"", tone: "warning", blocks: [{ type: "prose", md: "It never does." }] },
          right: { title: "Same instant", tone: "result", blocks: [{ type: "prose", md: "12:00 UTC and 14:00 at +02:00 are one instant: subtracting gives zero." }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Time drives data work: daily and monthly reports, retention windows, event ordering, incremental loads. One time-zone or month-end mistake **silently shifts revenue to the wrong day**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `from datetime import date, datetime, timedelta, timezone

d = date(2026, 3, 15)
dt = datetime.strptime("2026-03-15 14:30", "%Y-%m-%d %H:%M")
later = dt + timedelta(hours=36)
text = later.strftime("%d %b %Y, %H:%M")
aware = dt.replace(tzinfo=timezone.utc)`, annotations: [
          { line: 4, note: "parse" },
          { line: 5, note: "shift" },
          { line: 6, note: "format" },
          { line: 7, note: "mark a naive value as UTC" },
        ] },
        { type: "table", columns: ["Call", "Returns"], rows: [
          ["`date(y, m, d)`, `datetime(y, m, d, h, mi)`", "A date or datetime."],
          ["`d.weekday()`", "0 (Monday) to 6 (Sunday)."],
          ["`d2 - d1`", "A `timedelta`."],
          ["`timedelta(days=, hours=, minutes=, weeks=)`", "A duration."],
          ["`delta.days`, `delta.total_seconds()`", "Whole days; the full length in seconds."],
          ["`datetime.strptime(text, fmt)`", "A parsed datetime; `ValueError` on mismatch."],
          ["`dt.strftime(fmt)`", "Formatted text."],
          ["`date.fromisoformat(s)`, `dt.isoformat()`", "Parse and write ISO text."],
          ["`dt.replace(tzinfo=tz)`", "A copy relabelled with the zone."],
          ["`dt.astimezone(tz)`", "The same moment shown in another zone."],
          ["`timezone.utc`, `timezone(timedelta(hours=n))`", "UTC; a fixed offset."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: creating dates, timedelta arithmetic",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Creating dates and reading their parts", "Example 2: Arithmetic with timedelta"],
      blocks: [
        { type: "code", lang: "python", code: `from datetime import date, datetime

d = date(2026, 3, 15)
print(d)
print(d.year, d.month, d.day)
print(d.weekday(), d.strftime("%A"))
dt = datetime(2026, 3, 15, 14, 30)
print(dt)
print(dt.hour, dt.minute)
print(d < date(2026, 12, 1))`, caption: "Example 1", annotations: [
          { line: 4, note: "ISO form" },
          { line: 6, note: "number and name of the weekday" },
          { line: 10, note: "dates compare as values" },
        ] },
        { type: "code", lang: "text", code: "2026-03-15\n2026 3 15\n6 Sunday\n2026-03-15 14:30:00\n14 30\nTrue", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `from datetime import date, datetime, timedelta

start = date(2026, 3, 1)
end = date(2026, 3, 15)
gap = end - start
print(gap, gap.days)
print(start + timedelta(days=30))
print(end - timedelta(weeks=2))

delta = datetime(2026, 3, 16, 6, 0) - datetime(2026, 3, 15, 0, 0)
print(delta, delta.days, delta.total_seconds() / 3600)
print(timedelta(hours=36).days, timedelta(hours=36).total_seconds())`, caption: "Example 2", annotations: [
          { line: 5, note: "date minus date: a `timedelta`" },
          { line: 11, note: "`.days` is 1, the full gap is 30.0 hours" },
          { line: 12, note: "36 hours: `.days` 1, 129600 seconds" },
        ] },
        { type: "code", lang: "text", code: "14 days, 0:00:00 14\n2026-03-31\n2026-03-01\n1 day, 6:00:00 1 30.0\n1 129600.0", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: parsing and formatting, fixed offsets",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Parsing and formatting", "Example 4: Fixed-offset time zones"],
      blocks: [
        { type: "code", lang: "python", code: `from datetime import date, datetime

a = datetime.strptime("15/03/2026 14:30", "%d/%m/%Y %H:%M")
b = datetime.strptime("March 15, 2026", "%B %d, %Y")
print(a, b)
print(a.strftime("%d %b %Y, %H:%M"))
print(a.isoformat(), date.fromisoformat("2026-03-15"))
try:
    datetime.strptime("2026-03-15", "%d/%m/%Y")
except ValueError as error:
    print("ValueError:", error)`, caption: "Example 3", annotations: [
          { line: 4, note: "`%B`: full month name; no time given, so 00:00" },
          { line: 9, note: "format does not match the text" },
        ] },
        { type: "code", lang: "text", code: "2026-03-15 14:30:00 2026-03-15 00:00:00\n15 Mar 2026, 14:30\n2026-03-15T14:30:00 2026-03-15\nValueError: time data '2026-03-15' does not match format '%d/%m/%Y'", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `from datetime import datetime, timedelta, timezone

utc = datetime(2026, 3, 15, 12, 0, tzinfo=timezone.utc)
plus2 = timezone(timedelta(hours=2))
minus5 = timezone(timedelta(hours=-5))
print(utc)
print(utc.astimezone(plus2))
print(utc.astimezone(minus5))
print(utc - utc.astimezone(plus2))
try:
    utc - datetime(2026, 3, 15, 12, 0)
except TypeError as error:
    print("TypeError:", error)`, caption: "Example 4", annotations: [
          { line: 3, note: "aware from the start" },
          { line: 9, note: "same moment: zero" },
          { line: 11, note: "aware minus naive" },
        ] },
        { type: "code", lang: "text", code: "2026-03-15 12:00:00+00:00\n2026-03-15 14:00:00+02:00\n2026-03-15 07:00:00-05:00\n0:00:00\nTypeError: can't subtract offset-naive and offset-aware datetimes", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: daylight saving, a report window",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Named zones and daylight saving", "Example 6: A realistic report window"],
      blocks: [
        { type: "code", lang: "python", code: `from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

berlin = ZoneInfo("Europe/Berlin")
utc = ZoneInfo("UTC")
before = datetime(2026, 3, 28, 12, 0, tzinfo=berlin)
after = before + timedelta(days=1)
print(before, before.utcoffset())
print(after, after.utcoffset())
print(after.astimezone(utc) - before.astimezone(utc))`, caption: "Example 5 (`python local`: needs the system time-zone database)", annotations: [
          { line: 7, note: "one calendar day later, same clock time" },
          { line: 10, note: "real elapsed time: 23 hours" },
        ] },
        { type: "code", lang: "text", code: "2026-03-28 12:00:00+01:00 1:00:00\n2026-03-29 12:00:00+02:00 2:00:00\n23:00:00", caption: "Output shown in the lesson: Berlin moves from +01:00 to +02:00 on 29 March 2026." },
        { type: "code", lang: "python", code: `from datetime import datetime, timedelta, timezone

raw = [
    ("a", "2026-03-10T23:30:00+02:00"),
    ("b", "2026-03-12T09:00:00+00:00"),
    ("c", "2026-03-14T20:00:00-05:00"),
    ("d", "2026-03-01T10:00:00+00:00"),
]
end = datetime(2026, 3, 15, tzinfo=timezone.utc)
start = end - timedelta(days=7)
by_day = {}
for name, text in raw:
    moment = datetime.fromisoformat(text).astimezone(timezone.utc)
    if start <= moment < end:
        by_day.setdefault(moment.date().isoformat(), []).append(name)
print(start.date(), "to", end.date())
for day in sorted(by_day):
    print(day, by_day[day])`, caption: "Example 6", annotations: [
          { line: 10, note: "seven-day window ending on a fixed date" },
          { line: 13, note: "parse, then convert to UTC" },
          { line: 14, note: "half-open window: `start <= moment < end`" },
          { line: 15, note: "group by UTC day" },
        ] },
        { type: "code", lang: "text", code: "2026-03-08 to 2026-03-15\n2026-03-10 ['a']\n2026-03-12 ['b']", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["name", "raw text"], rows: [["a", "2026-03-10T23:30:00+02:00"], ["b", "2026-03-12T09:00:00+00:00"], ["c", "2026-03-14T20:00:00-05:00"], ["d", "2026-03-01T10:00:00+00:00"]] }],
          op: "fromisoformat(text).astimezone(timezone.utc); keep start <= moment < end",
          opLang: "python",
          output: { type: "table", columns: ["name", "UTC moment", "in window?"], rows: [["a", "2026-03-10T21:30:00+00:00", "yes"], ["b", "2026-03-12T09:00:00+00:00", "yes"], ["c", "2026-03-15T01:00:00+00:00", "no: at or after end"], ["d", "2026-03-01T10:00:00+00:00", "no: before start"]] },
          caption: "UTC moments computed by running the example's conversion. `c` looks like 14 March locally but is 15 March in UTC, so the window excludes it.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Dates at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Reporting periods", cells: ["`timedelta` ranges (Examples 2, 6)", "daily, weekly, monthly filters"] },
          { label: "Cleaning date columns", cells: ["`strptime` + `isoformat` (Example 3)", "many layouts into one reliable form"] },
          { label: "Combining regions", cells: ["convert to UTC first (Examples 4, 6)", "correct comparison and ordering"] },
          { label: "Retention and expiry", cells: ["subtract dates, compare with a `timedelta`", "\"inactive for more than 90 days\""] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`%m` for minutes, `%Y` for a two-digit year",
            "`timedelta(days=30)` as \"one month\"",
            "naive minus aware: `TypeError`",
            "`replace(tzinfo=...)` to convert zones",
            "`delta.days` for 36 hours: 1",
            "`datetime.now()` in a repeatable function",
            "`03/04/2026` with no agreed order",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`%M` minutes, `%y` two-digit year",
            "compute months from `year` and `month`",
            "keep both aware, ideally UTC",
            "`astimezone(zone)`",
            "`delta.total_seconds()`",
            "pass the date in as an argument",
            "agree day-first or month-first",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Create", md: "`date(y, m, d)`, `datetime(y, m, d, h, mi)`, `timedelta(days=, hours=)`" },
          { term: "Gap", md: "`end - start` gives a `timedelta`; `.total_seconds()` for the exact length" },
          { term: "Codes", md: "`%Y %m %d %H %M %S %b %B %A`; `strptime` parses, `strftime` formats" },
          { term: "Zones", md: "`timezone.utc`, `dt.astimezone(zone)`, `dt.replace(tzinfo=zone)` (label only)" },
          { term: "Weekday", md: "Monday is 0" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 24 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Days between", md: "`days_between(a, b)` on two ISO strings; print it for `\"2026-01-31\"` and `\"2026-03-01\"`." },
          { title: "Parse and shift", md: "Parse `\"05 Mar 2026 18:45\"`, add 36 hours, print ISO." },
          { title: "Check", md: "29 days; last line `2026-03-07T06:45:00`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 24 (classes and objects)", md: "Create `dt = datetime(2026, 3, 15)` and look at `dir(dt)`: its methods and attributes belong to the object." },
      ],
    },
  ],
  takeaways: [
    "`date`, `datetime`, `timedelta` are values: compare, sort, add, subtract.",
    "Date minus date is a `timedelta`; use `.total_seconds()`, not `.days` alone.",
    "`strptime` needs an exactly matching format; `strftime`/`isoformat` write text; prefer ISO.",
    "There is no month in `timedelta`: 31 January + 30 days is 2 March.",
    "Naive has no zone, aware has one; never mix them. Store UTC, convert for display.",
    "`astimezone` shows the same moment elsewhere; `replace(tzinfo=...)` only relabels.",
    "Across a daylight-saving change, `+ timedelta(days=1)` on local time is not 24 real hours.",
  ],
});
