# Issue #63 — reasoning-only stream guard circuit breaker

https://github.com/gtrabanco/pi-nan-provider/issues/63

Baseline: `main` @ `a776e1f` (PR #75 merged, tree clean), `package.json` 1.8.3,
`devDependencies` pinned to pi 1.8.0 / pi-ai 1.8.0. Baseline gates on that commit,
run in the foreground: `bun test` → **725 pass / 0 fail / 3971 expect / 53 files**;
`bun run typecheck` → exit 0 (PE-001, evidence row 1).

This unit applies the issue as written: the guard gains a process-wide breaker
keyed on `modelId` + the `reasoning_only_stream` marker, so a deterministic
reasoning-only spiral is retried twice and then surfaced as a **non-retryable**
error. No host/core change, no settings change, no new configuration surface, no
live NaN call (the issue is a from-evidence proposal; nothing here needs a probe).

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #63"

- **S2** (issue title): "Fix proposal: reasoning-only stream guard circuit
  breaker — stop the retry burn on repeated deterministic reasoning-only
  streams"

- **S3** (issue header): "**Type:** fix proposal · **Scope:**
  `src/reasoning-only-stream-guard.ts` · **Convention:** tests-first (red commit
  before green) · **Status:** report only — not implemented yet."

- **S4** (issue §Production evidence): "One session with `mimo-v2.6-flash`,
  entry context ~421K tokens (~40% of the model's 1M window), experienced:" —
  `stop=error raw=length out=23612 reason_tok=23612 dur=606368   <<< reasoning-only`
  / `(× 13 consecutive times over ~2 h)` — "Every attempt produced **only
  reasoning** (21K–25K reasoning tokens, zero content, zero tool calls) for
  ~606 s (NaN's 600 s cap, i.e. the reasoning-character budget was already
  exceeded for that prompt size), and NaN closed the stream with its
  `nan_truncation.reason: "reasoning_only_stream"` marker. The host kept
  retrying because:" — [1] "the guard rewrites the cut to `stopReason: "error"` +
  an `errorMessage` containing the word **\"timeout\"**," [2] "`\"timeout\"`
  matches pi-ai's `RETRYABLE_PROVIDER_ERROR_PATTERN`," [3] "this operator's
  `~/.pi/agent/settings.json` sets `retry.maxRetries: 200` (long-session/headless
  posture)." — "The loop ended only because the operator aborted twice (20:41Z,
  20:51Z). ~2 h of unbilled turns were burned on a **deterministic, state-shaped
  failure**: same context in → same reasoning spiral out. Retrying can never fix
  it."

- **S5** (issue §The gap): "The guard is per-stream only. `observedMarker` is a
  closure-local flag; **the guard has no memory across retries**, so every
  attempt looks brand-new and stays maximally retryable. Meanwhile the generic
  cap for this is the host's `retry.maxRetries` — a number that does not know
  _why_ it is retrying." — "A low generic cap (3–5) still burns 30–50 min on a
  deterministic failure, and it spends retry budget that genuinely transient
  errors (real 429s, 5xx blips) deserve." — "A high generic cap is deliberate
  for long sessions (see above) — it is not the bug, and we should not force
  operators to choose between headless resilience and 2-h burns."

- **S6** (issue §Proposed fix): "A circuit breaker keyed on the **failure
  signature** (`modelId` + `reasoning_only_stream` marker), persistent across
  retries within the process:"
  - **S6a**: "**Attempt 1–2** (N configurable, default 2): current behavior —
    rewrite to retryable `error` (\"timeout\" wording). A one-off reasoning-only
    cut is plausibly transient; retrying is correct."
  - **S6b**: "**Attempt N+1 with the same consecutive signature**: rewrite to a
    **non-retryable** error instead — drop the \"timeout\" wording (or otherwise
    avoid `RETRYABLE_PROVIDER_ERROR_PATTERN` matches) and make the message
    actionable:" — "> Reasoning-only stream repeated N times for `<modelId>`:
    NaN cut every turn before any answer content. This is deterministic for the
    current context/model state, not transient. Reduce the context (compact or
    start a fresh session), lower the thinking level, or switch models."
  - **S6c**: "**Reset conditions:** first stream without the marker, or a model
    change → counter cleared, retryability restored."
  - **S6d**: "Effects: kills the burn (4 × 10 min instead of 2 h), keeps retry
    behavior for genuine transients, requires no host/core change, no settings
    change, and no new configuration surface (hard-coded N with a documented
    constant is fine for a first cut; a tunable can enter later through the
    package's existing config policy if a use case appears)."

- **S7** (issue §Implementation sketch):
  - **S7a**: "Module-level (per modelId) consecutive-marker counter shared by
    both wrapped paths (`stream`, `streamSimple`) — the guard already chains
    `onProviderStreamEvent`, so the hook point exists today."
  - **S7b**: "`rewriteReasoningOnlyMessage(message, observedMarker)` gains the
    breaker state: same call shape, two distinct rewrites."
  - **S7c**: "Non-retryable wording must be validated against the current pi-ai
    retry patterns tests, so the \"word\" that the message avoids is pinned by a
    test, not by memory."
  - **S7d**: "Sibling suite: red-first per `IR4`-style flow (breaker state
    transitions, wording-selection logic, reset paths, no-interference with
    marker-less `length` streams and issue-#16 runaway `length`)."

- **S8** (issue §Related context): "The existing message's static \"420 s /
  45,000-reasoning-character\" summary does not reflect which limit actually
  fired (here it was the 600 s cap); the actionable rewrite is a good moment to
  stop quoting numbers the marker does not carry." — "Secondary observation from
  the same incident: on failing turns `cacheRead` drops from ~400K to 0 (full
  reprocess) and nothing lands in `nan-cache-anomalies.jsonl`. Logged separately
  as a watch item for the issue-#35 anomaly class — mentioned here only as
  provenance, **not** part of this fix." — "Compact-only mitigations (pi
  `compaction.modelOverrides`) do not solve this"

- **S9** (live instruction, supersedes A-03 and D-63-05): "Solo una anotación
  no actualices la versión en el package.json este issue forma parte de la
  versión 1.8.3"

## Assumptions (stated, not requested)

- **A-01** — "N configurable" (S6a) never becomes a configuration surface: S6d
  explicitly prefers "hard-coded N with a documented constant … for a first
  cut". The constant is exported and documented; no env var, no `models.json`
  key, no pi option (D-63-01).
- **A-02** — No sidecar record is added for breaker rows. The issue asks for the
  breaker, not for evidence capture; the repo's `.jsonl` sidecars exist where an
  issue asked for them (#35, #49, #58) (D-63-04).
- **A-03 (superseded by S9)** — the assumption was that `package.json` gets a
  PATCH bump (1.8.3 → 1.8.4) plus a matching `CHANGELOG.md` section and README
  badges, because `AGENTS.md` §Version policy asks for a bump in every
  code-changing PR and the issue carried no counter-instruction. S9 corrects it:
  issue #63 is **part of 1.8.3**, which is still unpublished (`npm view
@gtrabanco/pi-nan-provider version` → `1.8.2`), so the version stays 1.8.3 and
  the entries ride in the existing `[1.8.3]` section (D-63-05, rewritten).
- **A-04** — The retryable message keeps a pattern word pi-ai classifies as
  retryable; only the _numbers_ S8 objects to are dropped (see D-63-02).

## Acceptance criteria

| id  | S#                               | Criterion                                                                                                                                                                                                                                                                                     | Check                                                                                                                                                                                                                                                |
| :-- | :------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S6a, S4                          | The first two consecutive marker-carrying streams of one model are rewritten to a **retryable** error carrying the guard's message and the attempt counter; pi-ai 1.8.0 `isRetryableAssistantError` returns `true` for both.                                                                  | `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` exits 0, `retryable attempts` group                                                                                                                                                  |
| C2  | S6b                              | The third and every later consecutive marker on the same model is rewritten to a **non-retryable** error that names the model id and carries the actionable guidance (reduce the context / lower the thinking level / switch models); `isRetryableAssistantError` returns `false`.            | same file, `breaker trips` group                                                                                                                                                                                                                     |
| C3  | S6b, S7c                         | The breaker wording can never become retryable by accident: counts that coincide with pi-ai's retryable HTTP status codes (429/500/502/503/504/520/524/525) still yield `isRetryableAssistantError === false`.                                                                                | same file, `wording is non-retryable by construction` group (drives the breaker to those counts)                                                                                                                                                     |
| C4  | S6c                              | The first stream **without** the marker clears the counter, so the next marker is retryable again (both a successful `stop` stream and a marker-less `length` cut reset).                                                                                                                     | same file, `reset` group                                                                                                                                                                                                                             |
| C5  | S6c                              | A model change clears the counter: after a tripped model A, the first marker on model B is retryable, and switching back to A starts over.                                                                                                                                                    | same file, `model change resets` group                                                                                                                                                                                                               |
| C6  | S7a                              | `stream` and `streamSimple` share one counter (attempt 1 on `stream` + attempt 2 on `streamSimple` + attempt 3 on `stream` trips the breaker).                                                                                                                                                | same file, `shared counter` group                                                                                                                                                                                                                    |
| C7  | S7d                              | No interference: a marker-less `length` cut (issue #16 runaway shape) stays `length` with no `errorMessage`, a marker-less `stop` is untouched, and a marker-carrying `stop` is untouched.                                                                                                    | same file, `no interference` group                                                                                                                                                                                                                   |
| C8  | S8                               | The retryable message no longer quotes the static "420 s / 45,000-reasoning-character" summary; both messages describe the cut without claiming which limit fired (the marker documents those limits, the emitted text must not).                                                             | `rg -c 'reasoning-only stream guard: the 420                                                                                                                                                                                                         | 45,000-reasoning-character' src/reasoning-only-stream-guard.ts`prints no output (exit 1 — the old message text is gone) and the`wording`group asserts over the emitted messages that neither contains`420`or`45,000` and that both stay non-overflow                                                                     |
| C9  | S3, S7d                          | No existing suite expectation changes; the deterministic gates stay clean with the new file added.                                                                                                                                                                                            | `bun test` exits 0 with ≥725 pass; `bun run typecheck` exits 0; `git diff --name-only a776e1f -- test/` lists only the new file                                                                                                                      |
| C10 | S1, S9                           | The change ships with its documentation surface and **no version bump**: `package.json` stays 1.8.3, the CHANGELOG entries live inside the existing `[1.8.3]` section, both README mirrors carry the features row and keep their 1.8.3 badge, and `AGENTS.md` states the breaker.             | `bun -e 'console.log(require("./package.json").version)'` prints `1.8.3`; `rg -c "1\.8\.4" package.json CHANGELOG.md README.md README.es.md AGENTS.md` prints no output (exit 1); `sed -n '/^## \[1.8.3\]/,/^## \[1.8.2\]/p' CHANGELOG.md            | rg -c "issues/63"`prints`1`; `rg -c "#63" AGENTS.md README.md README.es.md`prints at least`1`per file (README uses the repo's issue-link style);`diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` prints nothing (issue #72: translated headings differ in text, so the level sequence is the check) |
| C11 | S1 (base parity)                 | Every touched behaviour that the issue did **not** ask to change is byte-identical to the base commit: the marker-less paths, the `stop` path, the caller-hook chaining and the existing #21 suite.                                                                                           | `bun test test/issue-21-reasoning-only-stream.test.ts` exits 0 unchanged; the base-vs-change differential in the Evidence table shows no unasked stdout difference; `git diff a776e1f -- test/issue-21-reasoning-only-stream.test.ts` prints nothing |
| C12 | EXV-2026-12-08 blocker 1, S1, S2 | The `src/provider-factory.ts` wiring comment states the conditional contract (names `REASONING_ONLY_BREAKER_THRESHOLD`) and no longer contains `so pi-ai retries it as a retryable error`; the guard header's rewrite sentence carries the same condition instead of the unconditioned claim. | `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` exits 0, `external-verify correction` comment group                                                                                                                                  |
| C13 | EXV-2026-12-08 blocker 2, S1     | `/nan-debug` still reports the breaker message: `classifyErrorMessage(<breaker message>)` returns `transport`, and a two-turn session (retryable + breaker) yields `counts.anomalies.reasoningOnlyStream = 2` with both `turns[].error = "transport"`.                                        | same file, `/nan-debug recognizes the breaker message` group                                                                                                                                                                                         |
| C14 | S3                               | No collateral damage: the widened classifier reclassifies nothing pre-existing, both debug-report suites stay green, and the full gates stay clean.                                                                                                                                           | `bun test` exits 0 with 0 fail; `bun run typecheck` exits 0; `bun test test/issue-35-debug-report.test.ts test/issue-49-debug-report.test.ts` exits 0                                                                                                |

## Scope notes

- **The state is process-wide, not per provider instance.** pi retries the agent
  turn (`agent-session.js` `_handlePostAgentRun` → `_prepareRetry`), which
  re-enters the same provider api the guard wrapped once at factory time, so a
  module-level counter observes every attempt (PE-003, PE-004). The key is
  `model.id` exactly as S7a says; a different model clears the state.
- **The count is bounded before it is printed** (D-63-03). A raw count that
  happens to equal `429`, `500`, `502`, `503`, `504`, `520`, `524` or `525`
  matches pi-ai's status-code alternative and would flip the breaker message
  back to retryable — measured, not assumed (PE-006, C3).
- **Non-retryability is asserted through pi-ai's own classifier**, not through a
  substring of our choosing: `isRetryableAssistantError` is imported from
  `@earendil-works/pi-ai/utils/retry` in the test only (the repo already does
  this in `test/pi-ai-1-8-0-contract.test.ts`; `src/` keeps root-only imports).
- **A marker-carrying stream is counted whatever its terminal `stopReason`**: the
  marker is NaN's statement that the turn was cut reasoning-only, so the
  consecutive count is the signature. The rewrite still requires
  `stopReason === "length"` (pre-existing contract, C7).
- **No new config surface** (S6d): the threshold is an exported constant with a
  documented default of 2.

## Evidence

| date       | work                                         | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | checks                                                                                                                                                                 |
| :--------- | :------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | PE-001 baseline (pre-change)                 | this tree at `a776e1f`: `bun test` → **725 pass / 0 fail / 3971 expect / 53 files**; `bun run typecheck` → exit 0; `package.json` 1.8.3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | ok                                                                                                                                                                     |
| 2026-12-08 | O12 RED receipt (S3/S7d)                     | `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` on the unmodified tree → **0 pass / 1 fail / 1 error**: `SyntaxError: Export named 'REASONING_ONLY_BREAKER_THRESHOLD' not found in module '.../src/reasoning-only-stream-guard.ts'`                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok                                                                                                                                                                     |
| 2026-12-08 | O12 RED detection proof (§3, fixtures first) | scratch `mktemp -d /tmp/nan63-…` (`git archive a776e1f` + a shim exporting the two new names over the BASE guard; removed after the run) → **7 pass / 10 fail**, every failure a requested behaviour: the reproducer group fails at "Expected: false, Received: true" (all 13 cuts retryable), no attempt counter in the message, no breaker, no reset, no shared counter, and the static figures still emitted — the corpus measures the property, not the export name                                                                                                                                                                                                                                      | ok                                                                                                                                                                     |
| 2026-12-08 | O1, O2, O4, O5, O6                           | `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` → **17 pass / 0 fail / 108 expect**: attempts 1–2 retryable with the counter, attempt 3+ non-retryable (`isRetryableAssistantError === false`) with model id + the three guidance clauses, both reset shapes, both reset triggers, and one counter across `stream`/`streamSimple`                                                                                                                                                                                                                                                                                                                                                            | ok                                                                                                                                                                     |
| 2026-12-08 | O3                                           | same run, collision group: one 525-attempt pass; at counts 429/500/502/503/504/520/524/525 `isRetryableAssistantError` is `false` and `isContextOverflow` is `false` — the bounded count holds (`/tmp` probe PE-006 showed the raw count would be retryable at all eight)                                                                                                                                                                                                                                                                                                                                                                                                                                    | ok                                                                                                                                                                     |
| 2026-12-08 | O7                                           | `bun test test/issue-21-reasoning-only-stream.test.ts` → **13 pass / 0 fail / 33 expect**; `git diff a776e1f -- test/issue-21-reasoning-only-stream.test.ts` prints nothing; the no-interference group pins the marker-less `length`, marker-less `stop`, marker+`stop` and caller-hook paths                                                                                                                                                                                                                                                                                                                                                                                                                | ok                                                                                                                                                                     |
| 2026-12-08 | O8                                           | `rg -c 'reasoning-only stream guard: the 420\|45,000-reasoning-character' src/reasoning-only-stream-guard.ts` → no output (exit 1); the `wording` group asserts neither emitted message contains `420`/`45,000` and both stay non-overflow, while the retryable one keeps "timed out"                                                                                                                                                                                                                                                                                                                                                                                                                        | ok                                                                                                                                                                     |
| 2026-12-08 | O9                                           | `bun test` → **742 pass / 0 fail / 4079 expect / 54 files** (725 before, +17); `bun run typecheck` → exit 0; `git status --porcelain -- test/` lists only `?? test/issue-63-reasoning-only-circuit-breaker.test.ts` and `git diff --name-only a776e1f -- test/` prints only that file                                                                                                                                                                                                                                                                                                                                                                                                                        | ok                                                                                                                                                                     |
| 2026-12-08 | O10 (first pass, superseded by S9)           | `package.json` had been bumped to 1.8.4 with a `[1.8.4]` CHANGELOG section and README badges to match; the owner then instructed S9 ("no actualices la versión … este issue forma parte de la versión 1.8.3")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | superseded                                                                                                                                                             |
| 2026-12-08 | O10 (after S9)                               | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `rg -c "1\.8\.4" package.json CHANGELOG.md README.md README.es.md AGENTS.md` → no output (exit 1); `sed -n '/^## \[1.8.3\]/,/^## \[1.8.2\]/p' CHANGELOG.md \| rg -c "issues/63"` → `1` (the fix lives in the unreleased 1.8.3 section, ordered Added → Changed → Fixed → Not done); `rg -c "#63" AGENTS.md README.md README.es.md` → `2`/`2`/`2`; README heading levels 26 EN / 26 ES with an identical level sequence (issue #72: the text differs by translation) and the badges still read `version-1.8.3-blue`                                                                                                                      | ok                                                                                                                                                                     |
| 2026-12-08 | O11 differential (§6)                        | one script importing BOTH guards (base `a776e1f` archive and this tree) and driving the same 11-scenario matrix — marker-less `length`, marker-less `stop`, marker+`stop`, single marker, two markers, the 13-attempt reproducer, model switch A→B→A, marker/clean/marker, `streamSimple`, mixed paths, caller hook — with the breaker reset per scenario: **structural differences: 0** (stopReason, usage, responseId, content and the received chunks are identical) and classification differs only where a breaker trips (13 cuts: base `true×13` → change `true,true,false×11`; A→B→A: `true,true,false,true,true`; marker/clean/marker: `true,true,false,false,true`; mixed paths: `true,true,false`) | ok                                                                                                                                                                     |
| 2026-12-08 | ledger amendment (pre-verification)          | C8/O8 and C10/O10 as cut named validators that could not hold as written: the file legitimately documents the 45,000/420 s limits in its header (product documentation, not the message), and this repo's READMEs cite issues as links (`[#63](…)`) rather than "issue #63". Both were corrected to measure the property they name before any verification ran; recorded in `## Log`                                                                                                                                                                                                                                                                                                                         | ok                                                                                                                                                                     |
| 2026-12-08 | correction batch RED (O13, O14, O16)         | `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` before the fix → **17 pass / 4 fail / 112 expect**: `classifyErrorMessage(<breaker message>)` expected `transport` got `other`; the session fixture counted `1` instead of `2`; `src/provider-factory.ts` still contained `so pi-ai retries it as a retryable error`; the guard header still contained `classifies as retryable.` — both blocker reproducers, for the right reason                                                                                                                                                                                                                                                           | ok                                                                                                                                                                     |
| 2026-12-08 | O13, O14, O16 after the fix                  | same command → **21 pass / 0 fail / 116 expect**; the breaker message is produced by driving the guard (never copied), classified `transport`, counted `2` with both turns `transport`; both comment pins green; `rg -c "D-63-07" docs/fix/63-reasoning-only-circuit-breaker/decisions.md` → `1`                                                                                                                                                                                                                                                                                                                                                                                                             | ok                                                                                                                                                                     |
| 2026-12-08 | O15 differential (stability)                 | `bun test test/issue-35-debug-report.test.ts test/issue-49-debug-report.test.ts` → **25 pass / 0 fail / 166 expect** on THIS tree and on a `git archive a776e1f` scratch copy — identical, so the widened `reasoning-only stream (?:guard                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | repeated)`pattern reclassifies nothing pre-existing;`bun test`→ **746 pass / 0 fail / 4087 expect / 54 files** (742 + the 4 corpus tests);`bun run typecheck` → exit 0 | ok  |
| 2026-12-08 | sibling sweep (S3, full symbol sweep)        | `rg "so pi-ai retries it"` matches only the pin test's negative assertion; both `src/debug-report.ts` recognizers carry the widened alternation; every other reasoning-only surface (README/AGENTS/CHANGELOG wording, the issue-21 and issue-35 expectations, `renderDebugReport`'s anomaly line) unchanged and green                                                                                                                                                                                                                                                                                                                                                                                        | ok                                                                                                                                                                     |

## Log

- 2026-12-08 — Intent resolved from state: issue #63 OPEN, no unit dir, no
  precondition in the body → `proceed` (`continue`, new unit, P0 first).
- 2026-12-08 — P0: ledgers cut before the first line of code (`SPEC.md`,
  `planning-evidence.md` with PE-001…PE-012, `planning-obligations.md` with
  O1…O12, `decisions.md` with the path-protection records and D-63-01…06).
- 2026-12-08 — P0.5/§3: the wording was measured before it was coded. A `/tmp`
  probe over 15 candidate messages against the pinned pi-ai classified the
  retryable branch and the breaker branch correctly but exposed that a raw count
  equal to `429|500|502|503|504|520|524|525` flips the breaker message back to
  retryable (PE-006) → the printed count is bounded (D-63-03).
- 2026-12-08 — P1: RED corpus written first (17 cases) and proven RED twice —
  missing exports on the unmodified tree, then 7 pass / 10 fail against a
  scratch copy where the new names are shimmed over the **base** guard, each
  failure a requested behaviour.
- 2026-12-08 — P2: `src/reasoning-only-stream-guard.ts` gains the process-wide
  breaker (one decision memoized per stream, model-keyed), the two rewrites and
  the bounded count; the two near-identical `stream`/`streamSimple` closures
  collapse into `guardedCall` so both share one counter (S7a).
- 2026-12-08 — P3: differential against the `a776e1f` archive (11 scenarios, 0
  structural differences, classification changes only where the breaker trips),
  release markers (1.8.4 + CHANGELOG), both README mirrors, the `AGENTS.md`
  bullet, and both gates in the foreground.
- 2026-12-08 — Ledger amendment before verification: C8/O8 corrected to measure
  what it names (the emitted message text, not the file's product
  documentation).
- 2026-12-08 — S9 (live owner instruction) superseded A-03/D-63-05: no
  `package.json` bump, because issue #63 is part of the unreleased 1.8.3 (npm
  still serves 1.8.2). Reverted the 1.8.4 markers, moved the two CHANGELOG
  bullets into the existing `[1.8.3]` section (Changed + a new Fixed
  subsection) and rewrote C10/O10 to assert the no-bump contract.
- 2026-12-08 — Handoff: branch `fix/63-reasoning-only-circuit-breaker`, commits
  `ac713ab` (RED corpus) → `453c6e7` (guard) → `36faf8a` (docs + 1.8.3
  changelog) → the session-log commit. Unpushed on purpose: pushing and opening
  the PR needs the owner's go. The receipt harnesses live in this unit dir
  (`diff-guard.mjs` + `diff-guard-compare.mjs`, `wording-probe.mjs`); `docs/*`
  is gitignored, so the ledgers and harnesses are disk-only until the owner
  settles the force-add question carried from issue #65.
- 2026-12-08 — **Correction batch applied** (owner instruction S1–S3, receipt
  `external-verify.md` NEEDS-DECISION 2): ledgers extended first (O13–O16,
  PE-013–PE-015, C12–C14), RED corpus committed as `ff650c9`, then the fixes —
  `src/debug-report.ts` recognizers widened to
  `reasoning-only stream (?:guard|repeated)` (blocker 2), the
  `src/provider-factory.ts` wiring comment reworded to the conditional contract
  (blocker 1), the guard header sentence conditioned (advisory 2), and the two
  wontfix dispositions recorded as D-63-07. Full gates in the foreground:
  746 pass / 0 fail / 4087 expect / 54 files, typecheck exit 0, and the
  base-vs-change debug-report differential identical (25/0/166 both trees).
  The corpus lives inside the unit's own suite so
  `git diff --name-only a776e1f -- test/` still lists only that file (O9's
  validator stays literal). No obligation row left open; no version bump (S9,
  still unreleased 1.8.3).
- 2026-12-08 — PR **#76** opened on the owner's instruction (base `main`, head
  `fix/63-reasoning-only-circuit-breaker`, `MERGEABLE`/`CLEAN`, no checks: this
  repository ships no `pull_request` workflow — only the manual `workflow_dispatch`
  publish and the two weekly dependency checks — so the local foreground gate is
  the evidence).
