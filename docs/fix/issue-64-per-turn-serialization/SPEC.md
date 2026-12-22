# Issue #64 — remove the per-turn serialization tax

https://github.com/gtrabanco/pi-nan-provider/issues/64

Baseline: `main` @ `3490590` (tree clean), `package.json` 1.8.2, `devDependencies`
pinned to pi 1.8.0 / pi-ai 1.8.0. `bun test` → 661 pass / 0 fail / 3717 expect /
49 files; `bun run typecheck` → exit 0 (PE-001).

The issue is the approved plan (audit 2026-12-07, measured with a bun
micro-benchmark). This unit applies it as written: four items, no new
configuration surface, no sidecar-shape change, no composition change. **No live
NaN call is made** — the issue's numbers are the measurement of record, and the
unit adds no probe.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #64".

- **S2** (issue header): "**Type:** performance (measured, audit 2026-12-07) ·
  **Scope:** `src/cache-anomaly.ts`, `src/http-attempts.ts`,
  `src/context-overflow-classifier.ts` (+ the estimator call in
  `src/mid-convo-system.ts`) · **Convention:** tests-first · **Bump:** PATCH
  (`1.8.z`) — `package.json` MAJOR.MINOR stays in lockstep with the verified pi
  line (pi 1.8.0 → package 1.8.x); MINOR only if the change rides the PR that
  verifies pi's next release line · **Status:** proposal — not implemented."

- **S3** (issue §Goal): "Remove the per-turn CPU/memory tax this provider adds
  in front of every `/chat/completions` call. Measured with a bun
  micro-benchmark over a realistic 562k-token turn (~1,200 messages, ~1.95 MB
  payload JSON, ~3000 raw stream chunks):" — table: "Today | ~90 ms | ~10 MB",
  "After this issue | ~15-18 ms | ~4 MB" — "(Scales with prompt size: a
  ~200k-token turn goes from ~30 ms to ~7-10 ms.) All of it is synchronous work
  before the request leaves, i.e. pure added latency on every turn."

- **S4** (issue §1): "Eager payload SHA-256 (~60 ms/turn) → hash only when the
  duplicate signature is detected". "`fingerprintPayload()` (full stringify +
  SHA-256 + hex) runs from `onPayload` on every logical request (the tap
  confirmed `onPayload` fires once per logical request, before pi-ai's retry
  loop). Its only consumer is `payload_match` inside
  `nan-cache-anomalies.jsonl`, written when issue #17's duplicate `id`+`created`
  signature recurs — and NaN confirmed the gateway response cache was disabled
  on 2026-11-17, so the capture is today a relapse tripwire that never fires
  while still paying 60 ms/turn." "Proposal: keep a **reference to the previous
  payload object** per model in cache-anomaly's `lastByModel` (the object is
  already in scope in the same `onPayload` closure) and hash **both sides only
  when** the duplicate signature (`same id` and `same created`) is detected at
  stream completion. Record shape, `payload_match` semantics and both
  `payload_sha256` values come out identical; a clean turn pays ~0."

- **S5** (issue §2): "One serialization + native byte-length (~8 ms + 2.2 MB →
  ~6 ms + 0)". "`readRequestParams()` stringifies the whole payload (~5.8 ms —
  needed once per turn for `payload_bytes` + request params) and then measures
  bytes with `new TextEncoder().encode(json).length`: **2.43 ms** plus a full
  ~2.2 MB `Uint8Array` copy, and a fresh `TextEncoder` allocated per call.
  `Buffer.byteLength(json, \"utf8\")` measures the same bytes in **0.18 ms**
  with zero allocation (measured). `node:buffer` is already imported by
  `src/zip.ts`; both pi runtimes (Node CLI, Bun sessiond) provide it." "With
  item 1 landed, cache-anomaly stops stringifying/hashing at capture time
  entirely, so the second per-turn payload stringify disappears without any
  cross-hook cache machinery."

- **S6** (issue §3): "Eager token estimate (~6.5 ms/turn, ×2 on errors) → lazy +
  memoized". "`estimateRequestTokens(context)` is computed by the issue-#3
  classifier on **every** `stream`/`streamSimple` call, but its value is only
  read when the terminal event is NaN's generic 400 or a Cloudflare 524 — and
  the mid-conversation guard (`midConvoRepairApplies`) recomputes it again on
  the error path. Proposal: compute inside the rewrite branches only, memoized
  by messages identity for the duration of the request so the classifier and
  the guard compare the same number without a second serialization. Successful
  turns drop to 0."

- **S7** (issue §4): "Capture-hook chain early exit (~6 ms per 3,000 chunks →
  ~2-3 ms)". "Three async `onProviderStreamEvent` closures run per raw chunk
  (issue-#49 attempt tap, issue-#35 anomaly capture, issue-#21 reasoning-only
  guard). The attempt tap and the anomaly capture can stop their per-chunk work
  once `id`/`created`/`finish_reason`/gateway `error` are observed (per-stream
  flag); the guard's marker probe is a cheap property check and **must keep
  scanning every chunk** (its contract). Fewer awaits on the chunk path; every
  downstream hook keeps running."

- **S8** (issue §"What is explicitly unchanged"): "The recorded sidecar shapes
  (`nan-cache-anomalies.jsonl`, `nan-http-attempts.jsonl`) — byte-identical
  records." / "The composition order in `src/provider-factory.ts`; sanitizer
  behavior and output." / "pi-ai's own payload build and SSE parsing — the
  serialization cost that remains per turn after this is upstream, not ours."

- **S9** (issue §"Out of scope"): "Single-pass sanitizer refactor (~3 ms more;
  tracked separately)." / "`/nan-debug` cold-path joins (tracked separately)." /
  "Any sidecar/contract change or new configuration surface."

- **S10** (acceptance 1): "Unit test proves zero `createHash`/payload
  `JSON.stringify` from cache-anomaly on a clean turn; the existing anomaly
  record is still produced when the duplicate signature recurs."

- **S11** (acceptance 2): "`readRequestParams` measures bytes via
  `Buffer.byteLength`; no per-call `TextEncoder` allocation."

- **S12** (acceptance 3): "Token estimator runs only on terminal rewrite
  branches; classifier and mid-convo guard use the same memoized value for the
  same request."

- **S13** (acceptance 4): "Attempt tap / anomaly capture stop their per-chunk
  work after the captured fields are complete; reasoning-only guard still scans
  every chunk (regression test pins the marker detection on a late chunk)."

- **S14** (acceptance 5): "`bun test` and `bun run typecheck` pass with the
  existing suites' expectations untouched."

- **S15** (acceptance 6): "PR description carries the same micro-benchmark
  before/after (562k-token and ~200k-token turns)."

- **S16** (acceptance 7): "Version bump in the same PR (PATCH); README rows
  updated if user-visible, `README.md` ↔ `README.es.md` in sync; `CHANGELOG.md`
  entry."

- **S17** (issue §Related): "No conflict with PR #62 (`src/fetch-models.ts`/scripts
  — different files)." / "Same pattern family as gtrabanco/agentic-workflow#867
  (lazy-load and prefilter instead of eager full scans; there it targets
  SQLite/git, here payload serialization)."

## Acceptance criteria

| id  | S#      | Criterion                                                                                                                                                                                                                                                       | Check                                                                                                                                                                                                                                                                                                                                                               |
| :-- | :------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S10, S4 | cache-anomaly computes **no** payload fingerprint on a clean turn, and still records the same anomaly (same fields, `payload_match`, both `payload_sha256`) when the duplicate `id`+`created` signature recurs.                                                 | `bun test test/issue-64-per-turn-serialization.test.ts` exits 0, clean-turn group: injected fingerprint counter 0 and no `JSON.stringify` of the payload; duplicate group: 2 fingerprints and a record equal to the pre-change shape                                                                                                                                |
| C2  | S11, S5 | `readRequestParams` measures `payload_bytes` with `Buffer.byteLength` (same number as the utf8 byte length) and allocates no `TextEncoder`.                                                                                                                     | `bun test test/issue-64-per-turn-serialization.test.ts` exits 0, bytes group: `payload_bytes` equals `Buffer.byteLength(JSON.stringify(payload))`, the multibyte payload counts multi-byte characters, and a `TextEncoder` constructor spy records 0 calls                                                                                                          |
| C3  | S12, S6 | The token estimate is evaluated only on terminal rewrite branches: a successful turn serializes the context zero times, and a generic-400 turn that passes through both the classifier and the mid-convo guard serializes it exactly once for the same request. | `bun test test/issue-64-per-turn-serialization.test.ts` exits 0, estimate group: `toJSON` counter 0 on a success stream, 1 on the composed 400 path, and the guard/classifier read the same number                                                                                                                                                                  |
| C4  | S13, S7 | The attempt tap and the anomaly capture stop their per-chunk extraction once the captured fields are complete while still chaining the caller hook; the reasoning-only guard still sees a marker that arrives on a late chunk.                                  | `bun test test/issue-64-per-turn-serialization.test.ts` exits 0, chunk group: property-getter counters stop after capture, the caller hook still sees every chunk, and the late-marker turn is rewritten                                                                                                                                                            |
| C5  | S8      | Invariants hold: sidecar record shapes unchanged, composition order unchanged, sanitizer output unchanged, every hook still chained.                                                                                                                            | `bun test test/issue-35-cache-anomaly-capture.test.ts test/issue-35-s11-response-rays.test.ts test/issue-49-http-attempts.test.ts test/issue-21-reasoning-only-stream.test.ts test/issue-52-empty-tool-call-ids.test.ts test/issue-58-mid-convo-system.test.ts` exits 0; `git diff --stat -- src/provider-factory.ts src/openai-compat-sanitizer.ts` prints nothing |
| C6  | S9      | Out of scope stays untouched: no sanitizer refactor, no `/nan-debug` change, no new env var/config surface.                                                                                                                                                     | `git diff --stat` over `src/` names only `cache-anomaly.ts`, `http-attempts.ts`, `context-overflow-classifier.ts`, `mid-convo-system.ts`; `rg -c "process\\.env\\." src/cache-anomaly.ts src/http-attempts.ts src/context-overflow-classifier.ts` prints no new name                                                                                                |
| C7  | S14     | Gates pass with pre-existing expectations untouched: no existing test file is edited.                                                                                                                                                                           | `bun test` exits 0 with ≥661 pass; `bun run typecheck` exits 0; `git diff --name-only` lists no `test/` file other than the new one                                                                                                                                                                                                                                 |
| C8  | S15     | A micro-benchmark measures the same wrapper chain on the base commit and on the change, for a 562k-token and a ~200k-token turn, and reports CPU plus the allocation figure the runtime can actually observe.                                                   | the benchmark output is in `## Evidence` (base vs change, both turn sizes); the allocation column is cold-turn RSS growth, because Bun's `heapUsed` does not account for the removed string/`Uint8Array` allocations (verified, D-64-09)                                                                                                                            |
| C9  | S16, S2 | PATCH release marked: `package.json` 1.8.3, both README badges read `version-1.8.3-blue`, heading parity holds, `CHANGELOG.md` carries a `## [1.8.3]` entry; README rows are touched only if the change is user-visible (none is — decided in D-64-06).         | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `rg -o "version-[0-9.]+-blue" README*.md` → two `1.8.3`; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "## \\[1.8.3\\]" CHANGELOG.md` → 1                                                                                                              |

## Scope notes

- **Lazy fingerprint holds one payload reference per model** in `lastByModel`,
  exactly as S4 proposes. Memory retained between turns is one payload object
  per model in use; nothing is retained per chunk or per attempt.
- **The memo is keyed on the request context object** (a `WeakMap`) with the
  message count as the invalidation signature, so an appended message
  re-computes while the classifier and the guard within one request share one
  serialization. It never outlives the context object (D-64-03).
- **`Buffer` comes from `node:buffer`**, the same import `src/zip.ts` already
  uses; both pi runtimes provide it (PE-006).
- **Early exit keeps the caller hook chained**: the tap stops _its own_
  extraction work, never a downstream hook, and an SSE `error` chunk ends
  capture immediately so the gateway error fields are never missed (D-64-04).
- **No new configuration surface** (S9): the change is internal to the three
  modules plus the estimator call site in the guard.

## Evidence

| date       | work                                                                     | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | checks |
| :--------- | :----------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-07 | baseline (pre-change)                                                    | `main` @ `3490590`, clean tree, `package.json` 1.8.2; `bun test` → **661 pass / 0 fail / 3717 expect / 49 files**; `bun run typecheck` → exit 0; `npm view` lists 1.8.2 as the newest published version                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | ok     |
| 2026-12-07 | PE-002, PE-003, PE-004, PE-011, PE-013 (pinned code)                     | `node_modules/@earendil-works/pi-ai/dist/api/openai-completions.js:127` (`await options?.onPayload?.(params, model)` once, before `retryProviderRequest` at `:136`), `:284` (`await options?.onProviderStreamEvent?.(chunk, model)` per chunk), `:288-292` (`finish_reason` only inside `choices[0]`); `src/provider-factory.ts:344-358` (one `context` object forwarded through every wrapper); `src/cache-anomaly.ts`/`src/mid-convo-system.ts` (the two estimator/`payload_match` paths)                                                                                                                                                                                                                                                                             | ok     |
| 2026-12-07 | RED corpus (S10–S13)                                                     | `bun test test/issue-64-per-turn-serialization.test.ts` with `src/` stashed to the base commit → **2 pass / 11 fail**: every requested rule fails (clean-turn `JSON.stringify` counter 2 not 0; 0 fingerprints of 2; `TextEncoder` constructions 1 not 0; estimate serializations 1/2 instead of 0/1; chunk getters read 4×/12× instead of 0 after capture) and the two invariants pass (terminal `error` chunk recorded; late marker rewritten)                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-07 | O1, O2, O3, O4, O5, O6                                                   | `bun test test/issue-64-per-turn-serialization.test.ts` → **13 pass / 0 fail / 65 expect** (cache-anomaly clean turn 0 fingerprints + 0 serializations, duplicate 2 fingerprints and `payload_match` true/false per payload, `payload_sha256` = SHA-256 of each side; anomaly chunk getters 0 after capture; `payload_bytes` = `Buffer.byteLength` and > string length on a multi-byte payload with 0 `TextEncoder` constructions; estimate 0 on success and 0 on a non-classifiable error, 1 on the composed over-window 400 and 1 on the repaired turn; attempt-tap chunk getters 0 after capture with the hook chained 4/4; terminal error chunk still recorded; late `nan_truncation` marker rewritten)                                                             | ok     |
| 2026-12-07 | O7                                                                       | `bun test test/issue-35-cache-anomaly-capture.test.ts test/issue-35-s11-response-rays.test.ts test/issue-49-http-attempts.test.ts test/issue-21-reasoning-only-stream.test.ts test/issue-52-empty-tool-call-ids.test.ts test/issue-58-mid-convo-system.test.ts` → **86 pass / 0 fail / 343 expect** (sidecar shapes, hook chaining, burst-once, attempt rows, marker contract, empty-tool-call repair)                                                                                                                                                                                                                                                                                                                                                                  | ok     |
| 2026-12-07 | O7 (differential, byte level)                                            | same scripted scenario driven in a base-commit scratch tree (`git archive 3490590` + `node_modules` symlink) and in this tree: the printed `nan-cache-anomalies.jsonl` + `nan-http-attempts.jsonl` records are **identical** (`diff` exits 0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ok     |
| 2026-12-07 | O8                                                                       | `git diff --stat -- src/provider-factory.ts src/openai-compat-sanitizer.ts` → no output (composition order and sanitizer untouched); `git diff --name-only -- src/` → exactly `src/cache-anomaly.ts`, `src/context-overflow-classifier.ts`, `src/http-attempts.ts`, `src/mid-convo-system.ts`; `rg -c "process\.env\." src/cache-anomaly.ts src/http-attempts.ts src/context-overflow-classifier.ts` → no output, exit 1 (no environment surface)                                                                                                                                                                                                                                                                                                                       | ok     |
| 2026-12-07 | O9                                                                       | `bun test` → **674 pass / 0 fail / 3782 expect / 50 files** (661 before, +13; a second run reported 3783 expect — one suite has a data-dependent `expect` count, pass/fail/files stable); `bun run typecheck` → exit 0; `git diff --name-only -- test/` prints nothing and `git status --porcelain -- test/` lists only `?? test/issue-64-per-turn-serialization.test.ts`                                                                                                                                                                                                                                                                                                                                                                                               | ok     |
| 2026-12-07 | O10                                                                      | own harness (1,200-message payload, 3,000 raw chunks through the registered chain, 8 warm turns + one cold turn for RSS), base scratch tree vs this tree: **562k tokens**: 185.55 → 46.92 ms/turn median (mean 176.87 → 52.39) and 9.63 → 2.00 MB cold-turn RSS; **~200k tokens**: 80.73 → 40.29 ms median (mean 87.64 → 32.18) and 3.13 → 0.75 MB. harness kept at `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts` (copy to a tree root and run with bun); `payload_json_chars` 2,016,165 / 725,640. Absolute values differ from the issue's harness (this one awaits the whole 5-wrapper hook chain per chunk); the delta is the claim                                                                                                                    | ok     |
| 2026-12-07 | O11                                                                      | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `rg -o "version-[0-9.]+-blue" README.md README.es.md` → `version-1.8.3-blue` twice; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c "^## \[1\.8\.3\]" CHANGELOG.md` → `1`; README feature rows untouched (D-64-06)                                                                                                                                                                                                                                                                                                                                                                                                                                          | ok     |
| 2026-12-07 | correction batch, blocker B1 of `external-verify.md` (one batch, per §9) | The external verdict's single blocker reproduced first: `bun run typecheck` → **exit 1**, 7 errors, all in this unit's own harness `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts` (gitignored under `docs/`, referenced by O10) because `tsconfig.json` declared no `exclude` and swept it. Base archive and the committed head bytes both exit 0, so the cause was the harness, not the shipped diff. Fix validated on a `mktemp -d` copy of HEAD **before** the real tree: `"exclude": ["node_modules", "docs"]` → exit 0; coverage negative controls in the same scratch — a `number = "string"` canary under `scripts/` and under `src/` both still fail `tsc` (coverage kept), the same canary under `docs/` passes (excluded), clean scratch exits 0 | ok     |
| 2026-12-07 | O9 recheck (blockers-only, touched rows only)                            | `bun run typecheck` → exit 0; `bun test` → **674 pass / 0 fail / 3782 expect / 50 files**; `git diff --name-only origin/main...HEAD -- test/` → only `test/issue-64-per-turn-serialization.test.ts`; differential `bun run typecheck` base scratch vs change → both exit 0 with no output (no unasked stdout/stderr/exit difference)                                                                                                                                                                                                                                                                                                                                                                                                                                    | ok     |

## Log

- 2026-12-07 — Unit opened on `main` @ `3490590` (clean tree, 1.8.2). Intent
  resolved from state: no unit dir, no branch, issue #64 `Status: proposal — not
implemented` → `proceed` with a new unit. Ledgers cut before the first line of
  code.

- 2026-12-07 — P1: RED corpus written first (`test/issue-64-per-turn-serialization.test.ts`,
  13 cases) and run against the base `src/` (**2 pass / 11 fail**; the two passes are the
  invariants that must survive: terminal gateway error capture and the late reasoning-only
  marker). Then `src/cache-anomaly.ts`: payload reference kept per model, both sides hashed
  only on the duplicate signature (D-64-01/02), per-chunk extraction stops after `id`+`created`.
- 2026-12-07 — P2: `src/http-attempts.ts` measures `payload_bytes` with
  `Buffer.byteLength` (D-64-05) and stops per-chunk extraction once
  `id`/`created`/`finish_reason` are captured or an `error` chunk arrives (D-64-04); the
  reasoning-only guard is untouched and a late-marker turn is pinned.
- 2026-12-07 — P3: `src/context-overflow-classifier.ts` takes a thunk and memoizes it on the
  request context (D-64-03); `src/mid-convo-system.ts` reads the same memo. Success paths
  serialize 0, the composed 400 path serializes 1.
- 2026-12-07 — P4: `AGENTS.md` fact bullet, `CHANGELOG [1.8.3]`, version 1.8.3, both README
  badges; no README feature row (D-64-06). `docs/LOGS.md` session entry.
- 2026-12-07 — P5: gates re-run in the foreground, sidecar differential byte-identical, and
  the base-vs-change benchmark recorded (O10). Every obligation is `verified`.
- 2026-12-07 — Correction batch after `external-verify.md` (1 blocker, 4 advisories): O9 flipped
  back to `in-progress`, then fixed. The blocker was this unit's own `bench-issue64.ts` failing
  `bun run typecheck` (7 errors) because `tsconfig.json` had no `exclude`; fixed with
  `"exclude": ["node_modules", "docs"]`, validated in a `mktemp -d` copy first with canary
  controls proving `src/` and `scripts/` stay typechecked. O9 re-run in the foreground and
  flipped back to `verified` (typecheck exit 0; 674 pass / 0 fail; test-file list unchanged).
  Advisories A1-A4 dispositioned `wontfix` with reasons in the handoff — A1 is measurement
  variance, A2/A3 would re-add the per-chunk/serialization cost issue #64 removes, A4 is
  base-present repo convention. No other obligation row was touched.
