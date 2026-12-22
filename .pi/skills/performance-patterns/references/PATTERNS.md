# Performance patterns — the measured catalogue

Read by [`../SKILL.md`](../SKILL.md). Twelve patterns this repository applied to
its own per-turn chain, each with the issue that measured it and the shape of
the change. Nothing here is a general claim about JavaScript: a row exists
because this tree produced the number, on the pinned Bun/Node runtime, against
this package's payload shapes.

**How to read a row.** `measured` is the figure the issue recorded — the range
when the runs disagreed, never the flattering single digit. `shape` is the
structural change, and it is the part that transfers; the figure is a snapshot
of one host and must be re-run before it is quoted again. A row whose number is
stale is republished, not kept beside the old one.

## The table

| id  | pattern                                                              | measured                                                                       | issue |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----- |
| P1  | lazy evidence: fingerprint or serialize only when a consumer fires   | per-turn wrapper, 562k tokens: 185.6 → 46.9 ms; ~200k tokens: 80.7 → 40.3 ms   | #64   |
| P2  | memoize a pure per-request value by object identity                  | two guards, one serialization per request instead of two                       | #64   |
| P3  | measure bytes natively instead of copying them                       | `Buffer.byteLength` replaces a per-call `TextEncoder` copy                     | #64   |
| P4  | decode base64 natively, keep `atob` as the validator                 | 2 MiB payload: ~190 ms → ~1 ms including validation                            | #66   |
| P5  | stop extracting from a stream once the terminal fields are captured  | per-chunk extraction ends at the first `finish_reason`                         | #64   |
| P6  | index instead of scanning; group once instead of per row             | 4 800 turns × 19 200 attempt rows: 689 → 211 ms                                | #67   |
| P7  | one composition pass per served set; return the provider's own array | one resolution per `getModels()`, no allocation when nothing changes           | #65   |
| P8  | compact a sidecar below its cap so the next append is cheap          | a compact cost 253–1003 ms per record once the file hit its cap                | #77   |
| P9  | a retry loop needs a breaker that cannot re-arm itself               | 13 consecutive ~600 s attempts (~2 h) before the breaker existed               | #63   |
| P10 | one helper per concern; rounding stays at the call site              | four `isObject` copies and two separator patterns collapsed to two modules     | #68   |
| P11 | the fused pass was measured and rejected                             | shipped 0.30–0.52 ms; fused delta −22 % … +17 % and slower on array-heavy      | #69   |
| P12 | an estimator was blamed for a payload defect                         | the 3.47 divisor over-estimates by 11.4 %; the wedge was an empty tool-call id | #52   |

## The rows

### P1 — Lazy evidence

The per-turn wrapper used to serialize the payload for every turn whether or not
anyone read the result. Two consumers asked for it (a cache tripwire and a token
estimate), and neither fires on a clean turn.

```ts
// before: every turn pays the serialization, nobody reads it
const bytes = JSON.stringify(payload).length;

// after: the reference is kept, the cost is paid only on the branch that uses it
lastByModel.set(model.id, { id, created, payload });
// …and only when a duplicate signature is detected:
const fingerprint = fingerprintPayload(previous.payload);
```

Measured in issue #64: 185.6 → 46.9 ms per turn at 562k tokens, and 9.63 → 2.00
MB of cold-turn RSS growth. Keep the _reference_ cheap and the _work_ lazy; a
lazy thunk that captures a fresh copy is not lazy.

### P2 — Memoization by object identity

A pure value derived from a request object is memoized on that object, with the
message count as the invalidation signature: an appended transcript changes the
count, so a stale answer is impossible.

```ts
const requestTokenEstimates = new WeakMap<object, { messageCount: number; tokens: number }>();

export function memoizedRequestTokens(context: …): number {
	const messageCount = Array.isArray(context.messages) ? context.messages.length : -1;
	const cached = requestTokenEstimates.get(context);
	if (cached !== undefined && cached.messageCount === messageCount) return cached.tokens;
	const tokens = estimateRequestTokens(context);
	requestTokenEstimates.set(context, { messageCount, tokens });
	return tokens;
}
```

`WeakMap`, not `Map`: the key is a request that must stay collectable. And the
signature is load-bearing — a cache keyed on identity alone would answer for a
transcript that grew.

### P3 — Native byte measurement

```ts
// before: copy the string into a Uint8Array to ask for its size
new TextEncoder().encode(JSON.stringify(payload)).length;

// after: the buffer primitive already owns an O(1)-ish length
Buffer.byteLength(JSON.stringify(payload) ?? "", "utf8");
```

`node:buffer` is already a hard dependency here (`src/zip.ts`), so this adds
nothing to the tree.

The overflow estimator adopted this in issue #105: `estimateRequestTokens` in
`src/context-overflow-classifier.ts` now measures UTF-8 bytes with
`Buffer.byteLength`, so it speaks the same unit as the HTTP tap's `payload_bytes`.
ASCII estimates are unchanged (byte length equals code-unit length there) and a
non-ASCII transcript stops under-counting. The byte-derived 3.47 divisor stayed
put (P12).

### P4 — Native base64 decode, native validator

```ts
// before: a per-character loop over the atob string
new Uint8Array(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));

// after: decode natively, validate with the API whose acceptance is the contract
atob(data); // throws DOMException on anything the old path refused
const bytes = Buffer.from(data, "base64"); // ~190 ms → ~1 ms at 2 MiB
```

The validator is not decoration: `Buffer.from(…, "base64")` silently skips
characters outside the alphabet, so decoding alone would turn a local error into
a paid request that can only fail upstream (issue #66.)

### P5 — Early-exit capture

A stream tap that collects observability fields stops extracting once they are
all captured, while the caller's hook keeps receiving every chunk:

```ts
// before: every chunk runs the extraction
onChunk(chunk) { collect(chunk); forward(chunk); }

// after: extraction ends at the first terminal observation, forwarding never does
onChunk(chunk) { if (pending) collect(chunk); forward(chunk); }
```

An `error` chunk is terminal and carries no `choices`, so it ends extraction
too. The reasoning-only guard is the documented exception: it scans every chunk
on purpose, because its trigger is the absence of content across the whole turn.

### P6 — Index, don't scan

Three history-proportional scans became one indexed pass:

```ts
// before: resolve each turn's terminal attempt by linear search
const terminal = attemptsOnly.find((row) => row.request_id === turn.id && row.terminal);

// after: build the join key once — first occurrence wins, exactly what find returned
const terminalByKey = new Map();
for (const row of attempts) {
	const key = `${row.request_id}|${row.attempt_n}`;
	if (row.terminal && !terminalByKey.has(key)) terminalByKey.set(key, row);
}
```

The "first occurrence wins" detail is the equivalence proof: a rebuild that
picked the last row would answer differently on a retried request. Outputs stayed
byte-identical (issue #67.)

### P7 — One composition pass per served set

Every `getModels()` read ran its side work per model: an attribution gate that
read settings through a closure, an environment parse, an overlay rebuild. The
fix resolves the gate and the setting once per call, walks the set once, and
returns the provider's own array when no stage acts on a model.

The marker that makes "needs nothing" decidable is a `WeakMap` tag, not a field
comparison:

```ts
const catalogBuilt = new WeakMap<object, number>();

export function isCatalogCurrent(model: object): boolean {
	return catalogBuilt.get(model) === liveCapsGeneration; // a caps change re-applies
}
```

A field-list comparison would drift the day the builder grows a field and would
quietly serve a stale value (issue #65.)

### P8 — Bound the file below its cap

A capped JSONL sink that keeps exactly `maxLines` rows compacts on every append
once it reaches the cap, because the next append makes one row too many. The
repair trims a watermark instead:

```ts
export function sidecarCompactionPlan(maxLines: number) {
	const watermark = Math.min(Math.floor(maxLines / 10), Math.max(0, maxLines - 1));
	return { compactAt: maxLines, keepAfterCompact: maxLines - watermark };
}
```

A 50 000-row cap now lets 5 000 records pass per rewrite. Measured cost of the
old behaviour: 253–1003 ms per record on a 27 MB file — a per-turn stall, and
the dominant cost of the suite before it was fixed (issue #77.)

### P9 — A breaker that cannot re-arm itself

A retryable error that is not transient turns a retry loop into a burn. The
guard here counts consecutive markers per model and, past the threshold, emits a
message that is deliberately **not** retryable:

```ts
const REASONING_ONLY_BREAKER_THRESHOLD = 2;
// printed count is bounded at threshold + 1: a raw count equal to 429/500/502/…
// would match pi-ai's status-code branch and re-arm the retry loop.
```

The memoized outcome matters as much as the count: the guard's `result()` and its
iterator events must agree, or one path reports terminal while the other retries.

### P10 — One helper per concern

The move is only worth it when the helper is genuinely shared. Here the shared
primitive formats an integer; the rounding stays with each caller because the
callers disagreed on purpose (`Math.trunc` for counts, `Math.round` for an
average). The sanitizer keeps its own stricter predicate, because merging it
would flip every call site to accepting arrays (issue #68.)

### P11 — The rejected fusion

`sanitizeOpenAICompatPayload` walks the message list twice: schema conformance,
then tool-call reconciliation. A fused single pass was written, proven
byte-identical over 4 152 cases, and rejected: the shipped step costs 0.30–0.52
ms on the real wire shape, the fused delta stayed between −22 % and +17 % across
runs, and the array-heavy shape regressed consistently (1.45–1.91 → 1.85–2.06
ms).

The lesson is the measurement discipline, not the code: an optimisation whose
entire prize is a sub-millisecond step inside a 47 ms turn is not worth a fused
loop, and "byte-identical" is a precondition for the comparison, never a reason
to ship it.

### P12 — The estimator was innocent

A session wedged on NaN's generic 400 for two hours, and the first conclusion was
"the token estimator under-counts". Measured: the real ratio was 3.867 bytes per
token, so the 3.47 divisor _over_-estimates by 11.4 %, and the proposed ÷2.0
would have fabricated 1,085,214 tokens for a request at 53.5 % of the window.

The actual defect was on the wire: an announced tool call with an empty id and an
empty name, which every replay of the history re-sent until a compaction dropped
the pair. The classifier's thresholds stayed where they were.

When a symptom points at a threshold, re-derive the threshold from the data
before moving it.

## What measurement changed here

- **A fused walk lost to clarity** (P11) — no code shipped.
- **A re-pin was withdrawn** (issue #20): a 403 above ~256k tokens looked like a
  ceiling, so the catalog pinned 32,768; re-measured, `max_tokens: 393216`
  answered 200 and the pin was only capping the model. Measure, then decide —
  never re-pin on suspicion.
- **A cache signature was not the wedge** (P12).
- **A "2x faster" folklore did not transfer**: the upstream perf catalogue this
  skill is ported from measured `readFileSync(path, "utf8")` _faster_ than the
  Buffer form, and `+=` in a loop faster than `push` + `join`, on both engines.
  Neither is asserted here as a rule, because this package does not read files in
  a hot path and its string building is not the budget.

## Evidence index

| figure                                                              | where it is recorded                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| per-turn wrapper, RSS, lazy fingerprint, `WeakMap` memo, early exit | `AGENTS.md`, issue #64 bullet; harness `bench/issue-64-per-turn-serialization/bench.ts`                                                                                                                                                                                                          |
| base64 decode and validator                                         | `AGENTS.md`, issue #66 bullet; `src/images.ts` comment at the decode site                                                                                                                                                                                                                        |
| debug-report indexing                                               | `AGENTS.md`, issue #67 bullet; `test/issue-67-debug-report-indexing.test.ts`                                                                                                                                                                                                                     |
| served-set composition                                              | `AGENTS.md`, issue #65 bullet; `test/issue-65-served-set-pipeline.test.ts`                                                                                                                                                                                                                       |
| sidecar watermark                                                   | `AGENTS.md`, issue #77 bullet; `test/issue-77-sidecar-compaction.test.ts`                                                                                                                                                                                                                        |
| circuit breaker                                                     | `AGENTS.md`, issue #63 bullet; `test/issue-63-reasoning-only-circuit-breaker.test.ts`; harnesses `bench/issue-63-reasoning-only-circuit-breaker/diff-guard.mjs` (writes both trees' messages) and `bench/issue-63-reasoning-only-circuit-breaker/diff-guard-compare.mjs` (diffs shape and class) |
| shared helpers and rounding                                         | `AGENTS.md`, issue #68 bullet; `test/issue-68-shared-helpers.test.ts`                                                                                                                                                                                                                            |
| fused-pass refutation                                               | `AGENTS.md`, issue #69 bullet; `docs/fix/issue-69-sanitizer-single-pass/SPEC.md`                                                                                                                                                                                                                 |
| estimator vs payload defect                                         | `AGENTS.md`, issue #52 bullet; `test/issue-52-empty-tool-call-ids.test.ts`                                                                                                                                                                                                                       |

## Re-measuring

```bash
bun bench/issue-69-sanitizer-single-pass/bench.ts        # before/after, three payload shapes
bun bench/issue-64-per-turn-serialization/bench.ts       # the per-turn wrapper chain
bun bench/issue-69-sanitizer-single-pass/diff-probe.ts   # equivalence over 4 152 cases
bun bench/issue-68-shared-helpers/diff-probe.ts          # equivalence of the shared helpers
BASE=<base tree> bun bench/issue-63-reasoning-only-circuit-breaker/diff-guard.mjs  # writes /tmp/nan63-{base,change}.json
bun bench/issue-63-reasoning-only-circuit-breaker/diff-guard-compare.mjs          # diffs them: shape and class
```

Run them on a quiet host and disclose the load average with the figure: the
issue #69 record shows the same code moving ±20 % between runs at load 6–8, which
is why a range is published and a digit is not.

**Re-run on this head** (2026-12-09, Bun 1.4.6, host load 3.05 on 6 cores), same
harness, base `96da5f7^` vs this tree: the 562k-token turn went **20.6 → 5.2 ms**
(median of 8 warm turns, RSS growth **8.93 → 2.56 MB**) and the 200k turn
**8.9 → 3.0 ms** (**2.88 → 0.75 MB**). The RSS figures replicate the recorded
9.63 → 2.00 MB and the ratio replicates; the absolute timings do not, because
the recorded run's host was about nine times slower per turn on the same code.
That is the reason P1 keeps the issue's snapshot and this line carries the fresh
one — re-run before quoting either.
