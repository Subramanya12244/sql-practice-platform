#!/usr/bin/env python3
"""Sum real per-agent token usage from Claude Code subagent transcripts.

Usage: python3 token_usage.py <out.json> [session-prefix ...]

Reads every task transcript (<root>/<session>/tasks/a*.output, JSONL) and,
for each assistant message, takes the `usage` block (deduplicated by message
id): input_tokens, output_tokens, cache_read_input_tokens and
cache_creation_input_tokens. The numbers are those the API reported. Nothing
is estimated. A transcript that no longer exists cannot be counted; the
report must say so.
"""
import glob, json, os, sys

ROOT = "/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project"
out = sys.argv[1]
only = sys.argv[2:]
rows = []
for f in sorted(glob.glob(ROOT + "/*/tasks/a*.output")):
    sess = f.split("/")[-3]
    if only and not any(sess.startswith(p) for p in only):
        continue
    seen, first, model = {}, None, None
    for line in open(f, errors="ignore"):
        try:
            o = json.loads(line)
        except Exception:
            continue
        m = o.get("message") or {}
        if first is None and m.get("role") == "user":
            c = m.get("content")
            first = c if isinstance(c, str) else "".join(
                x.get("text", "") for x in c if isinstance(x, dict))
        u = m.get("usage")
        if m.get("role") == "assistant" and u:
            seen[m.get("id") or len(seen)] = u
            if m.get("model") and m["model"] != "<synthetic>":
                model = m["model"]
    if not seen:
        continue
    s = lambda k: sum(int(u.get(k) or 0) for u in seen.values())
    r = dict(session=sess[:8], agent=os.path.basename(f)[:-7], model=model,
             api_calls=len(seen), input=s("input_tokens"),
             output=s("output_tokens"), cache_read=s("cache_read_input_tokens"),
             cache_creation=s("cache_creation_input_tokens"),
             task=(first or "")[:120].replace("\n", " "))
    r["total"] = r["input"] + r["output"] + r["cache_read"] + r["cache_creation"]
    rows.append(r)
json.dump(rows, open(out, "w"), indent=1)
print(f"{len(rows)} agents -> {out}")
