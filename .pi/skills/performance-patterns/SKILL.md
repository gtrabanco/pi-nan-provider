---
name: performance-patterns
description: >
  Measured performance guidance for this package's Bun/Node hot paths: the
  patterns this repository actually measured, the numbers behind each one, and
  the ways an unmeasured optimisation has already gone wrong here. Use when a
  loop, a payload walk, a cache, a sidecar write or a serialization step is
  about to be "optimised", when a performance claim needs evidence, or before
  adding a benchmark.
---

# Performance patterns (this package's measurements)

The catalogue of optimisations that survived a measurement in this repository,
and the ones that did not. Every row cites the issue that measured it, so a
reader can re-run the harness instead of trusting this page.

Two rules bound the whole skill:

- **No unmeasured multiple.** A number this repository did not produce is not
  advice; it is folklore with a citation-shaped hole. The rows in
  [`references/PATTERNS.md`](references/PATTERNS.md) carry only figures from
  `docs/fix/**` and `AGENTS.md`.
- **A rejected optimisation is a result.** Two of the strongest rows here are
  "this looked worth doing and measured worthless" (P11) and "the estimator was
  blamed for a payload defect" (P12). Deleting them would leave the next reader
  to re-run the same experiment.

## When to use

- A hot path is about to change: a per-turn wrapper, a payload walk, a cache, a
  sidecar append, a base64 or byte measurement.
- Someone asks "which is faster", or a change is justified with a multiple that
  has no command next to it.
- `bun test` got slower, a session stalls per turn, or a file grows without a
  bound.
- Before adding a case to a benchmark or a row to the catalogue.

Not for: web/browser work (this package ships no browser surface), profiling
tooling, or a micro-optimisation whose measured gain sits inside the noise
band. Read P11 first if the change is a rewrite of a working loop.

## The loop

1. **Measure the site, not the idea.** Use a committed harness (see
   "Measuring here"). If no harness covers the site, the change is not yet a
   measured optimisation — write the case, or leave the code alone.
2. **Read the direction, not the digit.** A delta inside the host's noise floor
   is not a win. Issue #69 is the worked example: the fused pass was
   byte-identical and its delta flipped sign between runs (−22 % … +17 % on the
   same code), so it lost.
3. **Change the structure, not the syntax.** A `Set` for repeated membership, an
   index instead of a scan, a memo instead of a recomputation, a bound instead
   of a rewrite. Loop micro-rewrites are the last resort and the first thing to
   regress.
4. **Re-measure after the change**, and rewrite the row that quotes the old
   number in the same commit. A stale figure is a false claim with a command
   beside it.
5. **Keep the invariant the measurement did not touch.** A speed change must
   not move an output byte, a timestamp, a rotation order or an error message
   nobody asked to change — prove it with a differential, not with a vibe.

## The patterns that paid here

The twelve rows, their measured evidence and their before/after code live in
[`references/PATTERNS.md`](references/PATTERNS.md). Short form:

| id  | pattern                                                              | measured in |
| --- | -------------------------------------------------------------------- | ----------- |
| P1  | lazy evidence: hash or serialize only when a consumer fires          | issue #64   |
| P2  | memoize a pure per-request value by object identity                  | issue #64   |
| P3  | measure bytes natively instead of copying them                       | issue #64   |
| P4  | decode base64 natively, keep `atob` as the validator                 | issue #66   |
| P5  | stop extracting from a stream once the terminal fields are captured  | issue #64   |
| P6  | index instead of scanning; group once instead of per row             | issue #67   |
| P7  | one composition pass per served set; return the provider's own array | issue #65   |
| P8  | compact a sidecar below its cap so the next append is cheap          | issue #77   |
| P9  | a retry loop needs a breaker that cannot re-arm itself               | issue #63   |
| P10 | one helper per concern; rounding stays at the call site              | issue #68   |
| P11 | the fused pass was measured and rejected                             | issue #69   |
| P12 | an estimator was blamed for a payload defect                         | issue #52   |

## What a hit means

The patterns above are structural, so they are judged, not grepped. A scan for
`.forEach(`, `.includes(` or `+=` in this tree would report hundreds of cold
sites and tell a reader nothing; that is why this port drops the upstream
detector table instead of copying it. When a reviewer wants a starting point,
the honest one is: which code runs per turn (see P1–P7), and which file grows
without a bound (P8).

## Measuring here

Committed harnesses live under `bench/<unit>/`, run from the repository root:

```bash
bun bench/issue-69-sanitizer-single-pass/bench.ts        # payload walk, three shapes, self-checks the work
bun bench/issue-64-per-turn-serialization/bench.ts       # the per-turn wrapper chain
bun bench/issue-69-sanitizer-single-pass/diff-probe.ts   # equivalence, not timing
bun bench/issue-68-shared-helpers/diff-probe.ts          # equivalence of the shared helpers
bun bench/issue-70-skills-perf-ts/probe.ts               # which skills pi loads, plus the skill screen
bun bench/issue-63-reasoning-only-circuit-breaker/wording-probe.mjs  # breaker text still non-retryable
```

`bench.ts` refuses to report a number when the code under test did no work, and
`diff-probe.ts` prints `identical` over a seeded corpus — both exist because a
benchmark of nothing and an unproven equivalence are the two ways this kind of
claim goes quietly wrong. The sanitizer pair defaults to this tree's shipped
module and its sibling candidate, so the bare command measures the pair the unit
compared; pass two module paths to compare something else.

`bench/` is a code directory, not documentation: the harnesses typecheck with
the rest of the tree (`bun run typecheck`), and none of them ships, because
`package.json` `files` lists neither `bench/` nor `test/`. `docs/` is
documentation only — a harness kept there would sit under `docs/*` (gitignored)
and a clone would lose the command this page names.

## Guardrails

- **Never quote a number without its command.** The harness path and the run it
  came from travel with the figure.
- **Never treat a zero as a negative result.** A counter that reports 0 can mean
  "not measured at this scale", not "does not happen" — issue #58's cache probe
  states the same rule for `cached_tokens`.
- **Never use a wall-clock assertion as a gate.** Timings move with host load;
  tests assert behaviour and byte equality, and the suite has a 5 s budget
  (`AGENTS.md`), not a latency target.
- **Never optimise a path that runs once per process.** The per-turn chain
  (P1–P7) is where the budget goes; a startup path costs nothing per request.
- **Never let a speed change alter a record shape.** The sidecars are joined by
  tests and by `/nan-debug`; a faster writer that changes a field breaks an
  evidence contract.

## Done when

- The site was measured with a named harness, or the change was abandoned
  because the measurement said "inside the noise".
- The invariant the change could have disturbed is proven unchanged by a
  differential or a pinned test.
- Any figure quoted from this skill was re-read against the harness output on
  this head, with the host load disclosed when it matters.

→ Next: `/review-change` for the code change, or `references/PATTERNS.md` for
the row that matches the site.
