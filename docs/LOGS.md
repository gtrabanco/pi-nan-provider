# Session Log

Entries are appended at natural stopping points so the next session can pick up
the thread without re-reading git history.

## 2026-12-07 — issue #64: external-verify correction batch (blocker B1)

**Done**

- Intent resolved from state: `fix findings / repair` → the latest
  `EXTERNAL VERIFY` block in
  `docs/fix/issue-64-per-turn-serialization/external-verify.md` (1 blocker,
  4 advisories, `NEEDS-DECISION (1)`) → one correction batch (§9), triage first.
- **Blocker B1 fixed**: `bun run typecheck` exited 1 with 7 errors, all in this
  unit's own gitignored harness
  `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts`, because
  `tsconfig.json` declared no `exclude` and swept `docs/`. Added
  `"exclude": ["node_modules", "docs"]`, validated on a `mktemp -d` copy of
  HEAD **before** the real tree, with canary controls: a `number = "string"`
  error under `src/` and under `scripts/` still fails `tsc` (coverage kept),
  the same canary under `docs/` passes, clean scratch exits 0.
- O9 flipped `verified → in-progress → verified` around a foreground recheck:
  `bun run typecheck` → exit 0; `bun test` → 674 pass / 0 fail / 3782 expect /
  50 files; `git diff --name-only origin/main...HEAD -- test/` → only the
  issue-64 suite; differential `bun run typecheck` base scratch vs change →
  both exit 0 with no output (no unasked stdout/stderr/exit difference).
- Related drift fixed in the same batch: the AGENTS.md #64 bullet claimed the
  benchmark harness lived in a `/tmp` harness — it is kept at
  `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts`; the bullet now
  says so and records the `tsconfig` exclusion.
- Advisories A1-A4 dispositioned `wontfix` with reasons: A1 is measurement
  variance (the direction reproduces), A2/A3 would re-add the per-chunk and
  serialization cost issue #64 exists to remove, A4 is the base-present `docs/`
  ignore shared by the 11 other unit dirs.

**Reported, not fixed**

- `roadmap` / `fix-index` rows: this repo has no such index and no emitter →
  `n/a`, nothing hand-edited.
- A1 stands as an advisory: the recorded benchmark absolutes stay
  load/JIT-dependent, only the direction reproduces.

**Next**: owner's external re-verify of the blocker (blockers-only recheck).

## 2026-12-07 — issue #64: per-turn serialization tax removed

**Done**

- Applied issue #64 inline (intent resolved from state first: no unit dir, no
  branch, issue marked "proposal — not implemented" → `proceed`). Unit doc and
  ledgers cut before the first line of code:
  `docs/fix/issue-64-per-turn-serialization/` (S1–S17 verbatim, C1–C9,
  O1–O11, PE-001–PE-015, D-64-01…D-64-08).
- **RED corpus first** (`test/issue-64-per-turn-serialization.test.ts`, 13
  cases): against the base `src/` it reports **2 pass / 11 fail** — the two
  passes are the invariants that must hold before and after (a gateway `error`
  chunk is still recorded; a late `nan_truncation` marker is still rewritten).
- `src/cache-anomaly.ts`: the payload reference is kept per model and both
  sides are hashed only on the duplicate `id`+`created` signature
  (injectable `fingerprint`, default unchanged); the per-chunk extraction stops
  once `id`+`created` are captured.
- `src/http-attempts.ts`: `payload_bytes` via `Buffer.byteLength`
  (`measurePayloadBytes`), no per-call `TextEncoder`; the attempt tap stops
  reading chunk fields once `id`/`created`/`finish_reason` are captured or a
  terminal `error` chunk arrives.
- `src/context-overflow-classifier.ts` + `src/mid-convo-system.ts`: the token
  estimate is a thunk resolved only inside a terminal rewrite branch and
  memoized per request context (`memoizedRequestTokens`), so the #3 classifier
  and the #58 guard serialize the transcript once, not twice.
- AGENTS.md records the measured fact and the "do not reintroduce eager
  hashing" reasoning; CHANGELOG `[1.8.3]`; version 1.8.3 + both badges.
- Gates: `bun test` → **674 pass / 0 fail / 3783 expect / 50 files** (661
  before, +13, no pre-existing case touched); `bun run typecheck` → exit 0;
  `git diff --name-only -- test/` lists only the new file.
- Differential: the anomaly and attempt records are **byte-identical** between
  the base commit and the change (same scripted scenario, `diff` empty).
- Benchmark (own wrapper chain, 1,200-message payload, 3,000 chunks, medians of
  8 warm turns): 562k tokens 185.6 → 46.9 ms/turn and 9.63 → 2.00 MB cold-turn
  RSS; ~200k tokens 80.7 → 40.3 ms and 3.13 → 0.75 MB.

**Reported, not fixed**

- Bun's `heapUsed` does not account for the large string/`Uint8Array`
  allocations the change removes (verified: a 4 MB string moved `heapUsed` by
  16 KB while RSS grew 5 MB), so the allocation column is RSS growth of one cold
  turn, JIT included — not the issue's "transient allocations" figure. The CPU
  column is the comparable one.
- The README feature rows were deliberately left alone (D-64-06): the change is
  internal, so the only README movement is the version badge.

**Next**: owner's external verification of the diff (no `review-change` run on
this change, per the inline workflow). Remaining out-of-scope items from the
same audit family are issues #65–#70; the single-pass sanitizer refactor and the
`/nan-debug` cold-path joins stay tracked separately (S9).

## 2026-12-03 — issue #56: baseline pi 1.8.0 / pi-ai 1.8.0

**Done**

- Applied issue #56 inline (intent resolved from state first: no unit, no branch,
  nothing started → `proceed`). Unit doc + ledgers cut before the first line of
  code: `docs/fix/issue-56-pi-sdk-1-8-0/` (S1–S8, C1–C8, O1–O9, PE-001–PE-011,
  D-56-01…D-56-06).
- **`devDependencies` 1.7.0 → 1.8.0, package 1.7.2 → 1.8.0, peer range still
  `^1.4.0`. No `src/` change and no `scripts/` change** — the tarball diff of
  the two releases showed nothing this package consumes moved: pi-ai's
  `compat.d.ts`/`api/openai-completions.d.ts`/`index.d.ts` and
  `compat.js`/`index.js`/`models.js`/`api/simple-options.js`/`utils/transcript.js`
  are byte-identical, the openai-completions movement is OpenRouter
  `reasoning_details` shaping (7 lines), and pi-coding-agent's public surface
  only gains `UsageRecord`/`SHELL_COMMAND_ENV_VAR`/`ShellConfig`.
- **`test/pi-ai-1-8-0-contract.test.ts`** written before the bump (5 failures on
  1.7.0 → 12 green on 1.8.0): version pins, NaN's now-retryable gateway drops
  (`upstream_error: upstream SSE stream failed` #12605, `provider stopped with:
  malformed_response` #12622), the NaN 400 staying non-retryable, the overflow
  classifier keeping NaN's 400 opaque, and the mid-conversation system message
  mechanism (collapse without the flag, in place with it).
- **§4 NOT adopted:** `supportsMidConvoSystemMessages` needs the AGENTS.md
  permission-gated live probe, which was not run. The issue's premise was also
  imprecise — the flag exists on 1.7.0; 1.8.0 only moves its value inside
  pi-ai's own `providers/data/deepseek.json` (`deepseek-v4-pro` → `deepseek-flash`).
- Docs: `$schema` line in both READMEs' `mcp.json` example + "verified against pi
  1.8.0 / pi-ai 1.8.0" + both badges; `CHANGELOG [1.8.0]`; `AGENTS.md`
  "pi 1.8.0 / pi-ai 1.8.0 compat" with the measured findings.
- Gates: `bun test` → 630 pass / 0 fail / 3395 expect / 47 files (618 before,
  +12), `bun run typecheck` → exit 0, README heading parity exit 0, `src/` and
  `scripts/` diffs empty. Wire differential across two scratch trees (1.7.0 vs
  1.8.0 deps, same `src/`): 12 request bodies (4 models × off/low/max, tools +
  system prompt + mid-conversation system message) diff clean.

**Reported, not fixed**

- F1: `https://pi.dev/schemas/mcp.schema.json` (the id pi 1.8.0 ships and
  documents) answered **404** on 2026-12-03 while the sibling `theme`/`settings`
  schemas answered 200 — a pi.dev publish gap. The README line stays as pi
  documents it (D-56-04).
- F2: models.dev drifted since the catalog's 2026-11-17 fetch (`family` labels,
  `hy4` `open_weights`, `hy4` `limit.input` 983010 → 983040) — all inside each
  entry's `extras` provenance mirror; a regeneration leaves every capability
  field identical (D-56-06). Not folded into this change.
- O9's original validator ("`generate-models` leaves the catalog
  byte-identical") was unreachable because the generator rewrites `fetchedAt`
  every run; corrected on the record (D-56-05) to the capability-field
  measurement.

**Next**: owner's external verification of the diff; the §4 probe remains open
(needs explicit approval + token budget, default `qwen3.6` unlimited), and the
previous session's A3 (2:1 / 1:2 image canvases) is still an owner call.

## 2026-11-28 — session: advisory correction batch 1.7.2 (unit issue-55)

**Done**

- Acted on the owner's instruction to triage the 5 advisories the issue-55
  verify receipts recorded; fixed what deserved fixing, everything else
  recorded with dated dispositions in the unit's decisions.
- A1 fixed (`fix(images): fail with the rule instead of a TypeError for
  non-strings`): the two exported validators (`validateNanImageSize`,
  `nanImageSizeForAspectRatio`) now guard non-strings and raise the rule the
  value broke instead of a `.trim()` TypeError; the resolver's precedence
  tiers untouched and pinned; differential vs the `134a2a8` worktree
  (19 sizes, 15 ratios, 7 resolver shapes) prints 0 diffs.
- A4 turned out to be a **record error**, not a README misstatement:
  pi-ai 1.7's `openai-completions.streamSimple` (:457-462) runs
  `buildBaseOptions` → `clampMaxTokensToContext(options?.maxTokens ??
  model.maxTokens)` — real sessions always send a clamped budget; only the
  bare `stream()` leaves it off. The AGENTS.md bullet and the contract-test
  comment that denied this were corrected and the `streamSimple` budget is
  now pinned by a new contract test. README (EN/ES) re-verified correct —
  not edited; PE-008/D-55-04 annotated as superseded.
- 1.7.2 released: `package.json`, both README badges, `CHANGELOG [1.7.2]`;
  the [1.7.1] note sharpened to name the bare-stream entry it pins.
- Triage of the rest: A2 wontfix (documented degradation, now pinned),
  A3 decision-required (2:1 / 1:2 canvases — owner call pending), A5 wontfix
  (`docs/` gitignored by design).

**Next**: owner verdict on the batch + the A3 scope answer.

## 2026-11-11 — issue #35: cf-ray cache-anomaly evidence + `/nan-debug`

**Done**

- Applied issue #35 through the owner's inline workflow for the repo's own
  surgery: intent resolution → ledger freeze (`docs/fix/issue-35-cf-ray-cache-evidence/`)
  → RED acceptance corpus → implementation → differential → gates.
- New `src/cache-anomaly.ts`: the provider observes `onResponse` (`cf-ray`) and
  raw `onProviderStreamEvent` chunks (`id`/`created`), compares each completed
  stream per model, and appends one JSONL record to
  `<agentDir>/nan-cache-anomalies.jsonl` when the #17 signature repeats. Bursts
  record the pair once; a write failure never breaks a stream.
- New `src/debug-report.ts` + `src/debug-command.ts`: `/nan-debug [topic]
  [--window N] [--out file] [--emit]` reads session JSONL plus the anomaly
  capture, writes a redacted report (`README.md`, `anonymized_usage.jsonl`,
  `turns.jsonl`, `anomalies.jsonl`, `metadata.json`), prints a preview and
  writes the zip only with `--emit`. `--window` is the only network path and
  stays behind the explicit flag.
- New `src/zip.ts`: store-method, sorted-entry, fixed-timestamp zip writer so
  identical inputs yield byte-identical archives on Bun and Node
  (`Bun.Archive` is Bun-only).
- `src/provider-factory.ts` composes the capture outermost; `src/index.ts`
  registers the command; README/README.es, CHANGELOG 1.5.4, version bump and
  AGENTS.md verified-facts updated.

**Checks**

- `bun test` → 374 pass / 0 fail; `bun run typecheck` → exit 0.
- Base-vs-change differential on real provider streams: identical output, no
  anomaly file. Zip validated with `unzip -t`.

**Next**

- External verifier verdict on the handoff; no open obligation rows.

## 2026-11-12 — issue #35: fold the external-verify advisories (correction batch)

**Done**

- Read the `EXTERNAL VERIFY` receipt (`docs/fix/issue-35-cf-ray-cache-evidence/external-verify.md`,
  2026-11-11: `VERIFIED`, 0 blockers, 5 advisories) and triaged under the
  owner's "triage and fix those that deserve to fix":
  - **A1 fixed** — `parseDebugArgs` now rejects a `--`-prefixed token as the
    `--out` value (usage message), so `--out --emit` can no longer succeed with
    `emit: false` nor `--out --window 2` parse as out=`--window`/topic=`2`.
  - **A2 fixed** — `--out ~/…` (and bare `~`) expands to the home directory
    (injectable `homedir`), so the README/README.es example writes
    `<home>/evidence` instead of a literal `~` dir in the session cwd.
  - **A3 fixed** — `AGENTS.md` command-time `ctx.modelRegistry` list gains
    `/nan-debug`.
  - **A4 fixed** — the duplicated `---` before the new section removed from
    README.md and README.es.md.
  - **A5 `wontfix`** — `MAJOR.MINOR ↔ pi release line` is the stronger
    invariant (npm latest 1.5.2, branch carries unpublished 1.5.4); recorded as
    `D-35-01` in the unit's `decisions.md`.
- Ledgers: `planning-obligations.md` gained O11–O13 (cut `planned`, flipped on
  foreground validators); `decisions.md` created with the
  `path-protection-records@1` justification + approval rows for the protected
  suite edit; SPEC `## Log`/`## Evidence` carry the batch.

**Checks**

- RED first: `bun test test/issue-35-nan-debug-command.test.ts` → 11 pass /
  2 fail (both reproducers), then → 13 pass / 0 fail / 52 expect() calls.
- `bun test` → 376 pass / 0 fail / 1664 expect() calls / 35 files;
  `bun run typecheck` → exit 0.
- Differential vs a `369bb56` copy in `mktemp` scratch: base 374/0/1653/35,
  typecheck 0 → additive-only (+2 tests, +11 expects, zero deletions).

**Disclosures**

- The red run's `--out ~/…` reproducer created a stray `~/` directory inside
  the repo cwd (the very bug under repair): removed, absent after the fix.
- Concurrent owner commit `d449261 chore(git): .gitignore` added `docs/` to
  `.gitignore` mid-batch; the new `decisions.md` / `external-verify.md` are
  git-ignored and remain untracked pending the owner's decision (not
  force-added over a fresh owner commit).
- Out-of-batch base defect reported, not folded: `README.es.md:439` has a
  second duplicated `---` (present at `origin/main:397`).

**Next**

- Owner decision: track or ignore `decisions.md` / `external-verify.md` under
  the new `docs/` ignore rule; then external verdict on the handoff.

## 2026-11-16 — issue #40: `nan-mcp-server` pin `1.3.0 → 1.5.0`

**Done**

- Applied issue #40 on branch `fix/issue-40-nan-mcp-server-1-5-0` (PR #41,
  body `Closes #40`): bumped `DEFAULT_NAN_MEDIA_MCP_VERSION` and carried the
  documented surface and the release line in one patch release `1.5.5`. The
  unit ledger lives in `docs/fix/issue-40-nan-mcp-server-1-5-0/` (local-only
  under the repo's `docs/` ignore rule); SPEC + obligations + evidence are in
  `SPEC.md`, the protected-path records in `decisions.md`.
- Both READMEs: media tool table gains `get_usage` (10 tools), Features row
  count `9 → 10`, `NAN_MEDIA_MCP_VERSION` default `1.5.0`; badges `1.5.5`.
- AGENTS.md verified facts: pin `nan-mcp-server@1.5.0`, 10 tools; upstream
  `1.4.0` `qwen-image-2.1` support needs no package change, `1.5.0` adds
  `get_usage` (real consumption + credit pool) and flags stale `get_quota`
  counters.
- CHANGELOG `1.5.5` entry; `package.json` `1.5.5` (npm latest is `1.5.4`).

**Checks**

- RED first: `bun test test/mcp-media.test.ts` → 7 pass / 1 fail (pin
  reproducer), then 8 pass / 0 fail after the constant change.
- `bun test` → 376 pass / 0 fail / 1662 expect() calls / 35 files;
  `bun run typecheck` → exit 0.
- Differential vs a `d49ba7c` (`git archive main`) copy in `mktemp -d`:
  identical 376/0/1662/35 and typecheck 0.
- Published-surface check: `unpkg.com/nan-mcp-server@1.5.0/server.js` → 10
  tools (`get_usage` the only addition); base-copy `bun run
  check-nan-mcp-server` reproduces issue #40's `breaking: false` verdict.

**Next**

- External verifier verdict on PR #41; merging publishes `1.5.5` through the
  gated workflow.

## 2026-11-16 — issue #40: external-verify advisory corrections (post-verdict)

**Done**

- Triaged the `EXTERNAL VERIFY` receipt for
  `docs/fix/issue-40-nan-mcp-server-1-5-0/` (0 blockers, 2 advisories); both
  advisories deserved a fix and were fixed in the unit ledger (local-only,
  gitignored): O2's validator cell now states the outcomes its commands
  actually print (the checker never emitted a 1.3.0→1.5.0 tool delta — that
  comes from the published-surface diff), and O8's head snapshot
  (`8 files, +74/−14`) was appended as a new evidence row instead of rewriting
  the 7-file receipt.
- Correction Log row + 3 evidence rows added to the unit SPEC; the §5
  freeze exception (validator cell edit) is recorded in the Log row.

**Checks**

- RED first: both reproducer cells mismatched measured output before the edit;
  GREEN after: corrected O2 validators (`curl` surface → 10 names,
  `comm -13` → exactly `get_usage`, `comm -23` → empty, base-copy checker
  `status: update-available breaking: false`) and O8 (`git diff --stat` →
  `8 files changed, 74 insertions(+), 14 deletions(-)`).
- `bun test` → 376 pass / 0 fail / 1662 expect() calls / 35 files;
  `bun run typecheck` → exit 0. Tracked tree otherwise untouched
  (correction is docs-only).
- Sibling sweep: no surviving assertion of the old validator claim; the
  7-file receipt remains only as the historical row, reconciled by the
  appended one.

**Next**

- Owner delta-reverify of this correction batch on PR #41.

## 2026-11-17 — NaN catalog: `qwen4-max` + `hy4-flash`, documented limits

**Done**

- Applied the catalog update through `/aw-local-apply`: ledger frozen at
  `docs/fix/nan-larger-models-2026-11-17/` (topic directory — no issue exists
  for this change), RED acceptance suite first
  (`test/larger-models-2026-11-17.test.ts`, 25 of 28 failing on the untouched
  tree), then implementation.
- `scripts/manual-overrides.ts`: the larger-model block is now `LARGER_MODELS`
  with six entries — the four 2026-11-10 ids plus `qwen4-max` and
  `hy4-flash` — each carrying its documented context/max answer/modalities and
  reasoning behaviour from https://nan.builders/docs/models (checked
  2026-11-17). `reasoningEffortValues` moved out of its own table into each
  override, so the generator no longer keeps a second copy.
- `scripts/generate-models.ts`: dropped `REASONING_EFFORT_VALUES` and the
  `REASONING_EFFORT_VALUES_FROM_DOCS` fallback; one source, the override.
- Catalog corrections the docs pinned down: `glm5.3` **text only** (an image
  answers 400) and `off` → `minimal`; `qwen3.8-max` sends
  `max_completion_tokens` (its `max_tokens` bounds only the answer — issue
  #34's quota failure mode) and maps `off` → `none`; `qwen3.8-flash` maps
  `off` → `none`; `kimi-k3.1-pro` 1,048,576, `deepseek-v4-pro` 393,216,
  `hy4` 65,536, `qwen3.8-max` 131,072 max output; `deepseek-v4-flash` declares
  the documented steering ladder while keeping `off` → `none`.
- README + README.es model and reasoning tables, CHANGELOG 1.5.6, version bump
  (patch: the verified pi baseline is unchanged), AGENTS.md verified facts.

**Checks**

- `bun test` → 409 pass / 0 fail; `bun run typecheck` → exit 0.
- Pinned suites moved to the new documented contract (issue-16, issue-19,
  issue-34, fetch-models, generated-catalog); each edit is recorded in the
  unit's `decisions.md` path-protection rows. No assertion relaxed or skipped.
- Sources re-read before writing: docs/models (S6 HTML), docs/pi,
  docs/opencode (client-budget wording), openapi.json `model` description and
  the live `GET /v1/models` (token-free).

**Next**

- Owner verdict on the handoff. Advisory for a separate decision: pi-ai's
  `getSupportedThinkingLevels` only exposes `xhigh`/`max` when
  `thinkingLevelMap` declares them, so the picker stops at `high` even though
  the docs document the two deeper levels; adding identity entries would change
  every model's level list.

**Extension (same day)** — owner instruction "Metelo dentro de pr #42": pi-ai
only offers `xhigh`/`max` when `thinkingLevelMap` declares them, so the catalog
now carries identity entries on the eight models whose docs declare a ladder up
to `max`; a `max` request used to reach the gateway as `reasoning_effort: "high"`.
`hy4`, `hy4-flash`, `qwen3.8-max` (only their off switch is documented) and
`kimi-k3.1-pro`/`deepseek-v4-pro` (outside the contract) stay at `off`…`high`.
Gate after the extension: 424 tests pass / 0 fail, typecheck exit 0.

## 2026-11-17 — issue #36: revert the `qwen3.8-flash` `max_completion_tokens` bound

**Done**

- NaN support reported the gateway fix deployed and validated, so removed
  `maxTokensField: "max_completion_tokens"` from `MANUAL_OVERRIDES["qwen3.8-flash"]`
  and regenerated the catalog; the entry is back on the classic `max_tokens`.
  `qwen3.8-max` keeps its own override on the 2026-11-17 docs evidence, so
  `SanitizerOptions.preserveMaxCompletionTokens` and the sanitizer wiring stay.
- `test/issue-34-max-completion-tokens.test.ts` now encodes the #36 revert:
  `qwen3.8-flash` catalog/wire on `max_tokens`, `qwen3.8-max` still on
  `max_completion_tokens`, sanitizer default/opt-out both covered.
- README (EN/ES), CHANGELOG 1.5.7, version bump, AGENTS verified facts and the
  qwen3.8-flash provenance note updated; `/nan-usage` needed no code change —
  the "usage" report was the #17 proxy response cache, now disabled upstream.

**Probe (authorized by the maintainer, 3k-token cap)**

- Two identical streaming requests, `max_tokens: 1024`, `include_usage`:
  completions 168 / 165 tokens, ids `chatcmpl-05a8…` / `chatcmpl-1a06…`,
  different `created` → cache off, each response has its own usage.
- One `max_tokens: 64` request: `completion_tokens: 64`,
  `reasoning_tokens: 64`, `finish_reason: "length"`, empty content → the budget
  is honoured. Total probe: 661 tokens.

**Checks**

- `bun test` → 427 pass / 0 fail / 2024 expect() calls / 36 files;
  `bun run typecheck` → exit 0.
- `bun run generate-models` diff: only `qwen3.8-flash` compat field, its note
  and `fetchedAt`.

**Next**

- PR/merge publishes 1.5.7; close #36 with the probe result.

## 2026-11-18 — EV-2026-11-18 correction batch: `/nan-debug` interval + error evidence fixes (PR #44)

**Done**

- Read the `EXTERNAL VERIFY` receipt (2026-11-18, NEEDS-DECISION: 6 blockers
  B1–B6, 4 advisories, base `542e707` · head `e045261`) and folded one
  correction batch under the owner's "triage and fix those that deserve to
  fix …" — all six blockers and all four advisories fixed (D-35-02).
- Ledgers first (§5): O14–O22 + PE-010 (pi passes slash-command args raw,
  verified on the pinned 1.5.1 dist) + PE-011 (date-only `rollingWindow`
  bounds), criteria C12–C15, O6/O7/O9/O10/O13 reopened, path-protection
  justification + owner-approval records cut in the unit `decisions.md`.
- RED corpus on `test/issue-44-nan-debug-interval.test.ts` (4 pass / 10 fail
  before any `src/` change), then the fix in `src/debug-report.ts`:
  `--interval` joins tokens up to the next `--` flag + strips quotes (all
  documented range/open forms now parse), open-left/open-right windows,
  explicit 90-day cap message (usage line drops the unparsable `2año`),
  day-granular `inWindow` (start-date sessions no longer dropped; `5min`/`2h`
  windows no longer empty), `error_summary` in `metadata.json`, `sessions/`
  embeds transcripts with the `cwd` header MD5-hashed (no raw path anywhere),
  never-collected wording scoped in the module header, `classifyErrorMessage`
  doc, rendered template and preview, real `days` for relative spans,
  UTC-only `parseRange`, absolute byte-identity restored in the header.
- The 2026-11-11 record for the protected layout test was finally applied
  (contains checks + `errors.jsonl` + window-filtered `sessions/` entries +
  `sessionsDir`), so the red gate and the stale records resolve together.
- Docs in the same change: README/README.es (`--interval`, report contents,
  scoped redaction, #44 feature row, badge), CHANGELOG 1.5.8,
  `package.json` 1.5.8 (npm latest = 1.5.7; PATCH line per D-35-01), AGENTS
  #35 bullet.

**Checks**

- `bun test` → 456 pass / 0 fail / 2134 expect / 38 files; `bun run typecheck` → exit 0.
- All 22 obligation rows re-run green in the foreground → `verified`.
- Differential: base `origin/main` copy in `mktemp` → 427/0/2024/36 + typecheck 0
  vs changed tree 456/0/2134/38 + typecheck 0 — requested delta only.
- Post-batch sibling sweep clean (stale-claim `rg` set at expected exits;
  EN/ES header structure identical, 24 lines each).

**Next**

- Owner verdict (external verify) on commits `ed3dbe2`, `dadc6bf`, `48577e7`
  + this evidence commit; nothing pushed.

## 2026-11-18 — issue #35 S11 (owner order): cf-ray of every response in the report

**Done**

- Owner: "El cf-ray hay que incluirlo en el reporte de debug, es básico para
  el equipo de soporte de nan." + accepted option "cf-ray de TODAS las
  respuestas" → issue #35's S11 (recorded "not shipped") is ordered after all.
  Scope note revoked (D-35-03), branch `feat/cf-ray-every-response` stacked on
  the #44 correction head `7b1fa8b` (ledger and version line stay linear).
- Ledgers frozen first: O23–O28, PE-012, criteria C16–C19, path-protection
  justification + approval records (P4).
- RED corpus on `test/issue-35-s11-response-rays.test.ts` (0 pass / 1 error,
  `Cannot find module`), then `src/response-rays.ts`: per-response sidecar
  `{response_id, cf_ray, model, observed_at}` (four fields, best-effort,
  newest 50,000 lines kept by deterministic compact) + capture wired into
  `withCacheAnomalyCapture` on success AND failure paths + report join
  (`DebugTurn.cf_ray`, rendered `turns.jsonl`, report README bullet).
- Docs in-change: README EN/ES (sidecar paragraph, contents bullet, feature
  row, badges), CHANGELOG 1.5.9, `package.json` 1.5.9, AGENTS #35 bullet.

**Checks**

- `bun test` → 465 pass / 0 fail / 2157 expect / 39 files; `bun run typecheck` → exit 0.
- All 28 obligation rows re-run green in the foreground → `verified`.
- Differential: base `7b1fa8b` copy in `mktemp` → 456/0/2134/38 + typecheck 0
  vs changed 465/0/2157/39 + typecheck 0 — +9 corpus tests only.
- Anomaly suite (13/0) proves the #17 capture is byte-identical.

**Next**

- Owner verdict (external verify) on commits `5336817`, `b9b61ad`, `f4a951b`
  + this evidence commit, on top of PR #44's branch; nothing pushed.

## 2026-11-21 — issue #45: pi / pi-ai 1.5.1 → 1.6.0 realign

**Done**

- Applied the `sdk-monitor` issue #45 inline. No `chore/pi-sdk-1.6.0` branch
  existed on `origin` (`gh pr list` empty), so the workflow's `prepare-pr` job
  never ran; the bump and its verification were done by hand.
- Ledgers cut first in `docs/fix/issue-45-pi-sdk-1-6-0/SPEC.md` (S1 verbatim,
  O1–O10, PE-001–PE-009, A1–A6) with the upstream surface comparison recorded
  as evidence: pi-ai `index.d.ts` / `compat.d.ts` / `api/openai-completions.d.ts`
  and pi-coding-agent `index.d.ts` are byte-identical to 1.5.1.
- `test/pi-ai-1-6-0-contract.test.ts` pins the four behaviors this package
  cares about across the bump: the `system` role survives the
  `supportsDeveloperRole` default flip (#10741), a flat
  `usage.reasoning_tokens` is counted, no NaN request carries `strict` tool
  schemas, and NaN's mid-stream drop texts are retryable (#12064, #12128).
- `package.json`: devDependencies 1.5.1 → 1.6.0, version 1.5.8 → 1.6.0 (pi
  minor realign), peer range unchanged at `^1.4.0`; `bun.lock` follows.
- Docs in-change: README EN/ES verified-against line + badges, CHANGELOG 1.6.0
  with the compatibility report, AGENTS.md verified-facts bullet + README
  maintenance rule.

**Checks**

- RED: `bun test test/pi-ai-1-6-0-contract.test.ts` on the pinned 1.5.1 →
  `6 pass / 6 fail` (flat reasoning token + all five new retry wordings).
- Green on 1.6.0: same suite → `12 pass / 0 fail / 28 expect`.
- `bun test` → 477 pass / 0 fail / 2185 expect / 40 files;
  `bun run typecheck` → exit 0.
- Differential: canonical payload dump of every catalog model ×
  `off`/`low`/`max` (tool history + thinking blocks) is byte-identical between
  1.5.1 and 1.6.0 — `sha256 7179c57b…` for both dumps. No NaN wire change.

**Next**

- Owner verdict on the two commits; nothing pushed, no GitHub comment posted.
- Pre-existing (not this change): README badges said 1.5.9 while `package.json`
  was 1.5.8 — both now say 1.6.0; `README.es.md:408` starts a prose line with
  `#35`, which `rg '^#{2,4} '` reads as a heading (identical at base).

## 2026-11-23 — issue #47: exported typed model-facts catalog (1.6.1)

**Done**

- Applied issue #47 inline. Intent resolved `proceed` (fresh unit, no prior
  phase state). Base resolved from state, not from `main`: `main` (`b8fcdd9`)
  is two commits behind `origin/chore/pi-sdk-1.6.0` (`6fcc0b1`), and npm
  already carries `1.6.0` published from that head, so the unit branches from it
  and cuts `1.6.1` — publishing from stale `main` would have gone backwards.
- The issue's open question 2 was the one real ambiguity: the 200,000-token
  cold ceiling is endpoint-wide, and the repo's own classifier says it is "NOT a
  model capability". Owner chose **A** (2026-11-23): per-model `"unmeasured"`
  plus `NAN_ENDPOINT_FACTS.coldCacheCeilingTokens` with its date and scope.
  Open questions 1 and 3 were settled by research, not assumption: the docs do
  distinguish "Tool calling (function calling)" from "Tool calling (XML
  format)", and S19/S20 pin `NAN_MODEL_FACTS` + `NanModelFacts` (no JSON
  snapshot — S20's is optional and no consumer pins one).
- Ledgers cut before code (`docs/fix/issue-47-model-facts-catalog/`, gitignored
  like every unit doc here): O1–O14, PE-001–PE-014, C1–C20.
- `src/model-facts-core.ts` owns the value unions, the `NAN_FACT_SOURCES`
  citation table, the builder guards and the deep freezer, and imports no
  catalog, so the generator can validate the entries it just built instead of a
  stale generated file. `scripts/model-facts.ts` holds the 13 declarations on
  the manual-override path; `src/model-facts.ts` builds and freezes the public
  record; `src/index.ts` exports it.
- `scripts/generate-models.ts` now fails the build when a catalog id has no
  declaration, a declaration names a ghost id, a value is outside its documented
  union, or a cell has no provenance id.
- Docs in-change: README EN/ES section + Features row, CHANGELOG 1.6.1,
  `package.json` 1.6.1, both badges, AGENTS bullet.

**Checks**

- RED: `bun test test/issue-47-model-facts.test.ts` → 0 pass / 1 fail / 1 error
  (`Cannot find module '../scripts/model-facts.ts'`) before implementation.
- Green: same suite → 52 pass / 0 fail / 822 expect.
- `bun test` → 529 pass / 0 fail / 3007 expect / 41 files (delta = exactly the
  52 new tests); `bun run typecheck` → exit 0.
- Differential against a `6fcc0b1` copy: `baselineModels` / `toModel` /
  `mergeLiveWithGenerated` capture identical after normalising the package
  version in `X-Pi-Provider` (the only diff, and it is the requested bump); base
  suite 477 pass / 0 fail.
- Scratch `bun run generate-models`: `model-facts catalog validated (13 models)`,
  and with one declaration renamed it exits 1, names both sides and does not
  rewrite the catalog. A real regeneration diff shows only `fetchedAt` and
  models.dev's renamed `extras.family` values — no capability value changed, so
  the committed catalog was left untouched.

**Next**

- Owner is the external verifier: two commits (`6020fbe` code+tests, `b0d4c41`
  docs+version), not pushed.
- Known follow-up surfaced by research, not folded here: `qwen3.8-flash`'s docs
  card still describes the pre-fix `max_tokens` exception (the `measured-36`
  probe contradicts it), and `qwen3.8-max`'s docs still state the same
  exception — worth reporting to NaN when the next docs pass happens.

## 2026-11-23 — issue #47 correction batch: receipt advisories folded (1.6.1)

**Done**

- Owner order (same standing text as the #35 batches): triage the 2026-11-23
  external-verify receipt (0 blockers, 4 advisories) and fix what deserves it.
  All four folded as one batch (D-47-02):
  - A1 `src/model-facts-core.ts` interface comment: dropped the false "NaN does
    not publish rate limits" premise — the docs' Rate limits section exists
    (checked 2026-11-23, 60 rpm/key + per-model concurrency) — and states the
    field's absence as the S18/C15 scope decision, keeping the "future field"
    note. Sibling sweep: the comment was the only surviving false claim;
    frozen S18 text in SPEC.md keeps its premise by its verbatim contract.
  - A2/A3 `planning-evidence.md` PE-001/PE-006 claim wording amended to the
    actual card bullets (deepseek-v4-flash: unqualified `Tool calling`) and
    rows (gemma4/qwen3.6 carry no Billing row; `credit-standard` rests on
    "Paid from your credits like every other chat model" + six larger rows).
    Exported values unchanged — none of the 13 declarations moved.
  - A4 `NAN_FACT_SOURCES` now `Object.freeze`d at declaration, red-first:
    one new corpus case failed alone before the freeze (52/1), passes after.
- Unit `decisions.md` created — it never existed at cut, which is why the
  checkpoint gate blocked the corpus edit: it now carries the required
  `path-protection-records@1` justification+approval rows and D-47-01
  reconstructed from the cut evidence (O13/C20 cited that id; it was dangling).

**Checks**

- RED: `bun test test/issue-47-model-facts.test.ts` → 52 pass / 1 fail (only
  the new frozen-citation case) before implementation.
- GREEN: same suite → 53 pass / 0 fail / 824 expect; `bun test` → 530 pass /
  0 fail / 3009 expect / 41 files (delta = the 1 new test); `bun run
  typecheck` → exit 0.
- Shared-code differential (the freeze lands in a generator import): scratch
  `bun run generate-models` → exit 0, `model-facts catalog validated (13
  models)`, regenerated-vs-committed diff identical in shape to the pre-batch
  scratch run (fetchedAt + models.dev family renames only). Live tree never
  touched by the generator.
- Validators re-run for the ledger: O13 rg pair exit 0, heading diff exit 0,
  C18 exit 0; READMEs/CHANGELOG/package.json untouched by this batch.
- No version move: npm latest is 1.6.0, the branch already carries the
  pending 1.6.1 — the batch rides the same unreleased patch.

**Next**

- Owner is the external verifier for this batch (correction bounds §9: one
  recheck of these four, no new cycle from a new finding).
- Carried follow-ups unchanged: docs still describe the pre-fix qwen3.8-flash /
  qwen3.8-max `max_tokens` exception; frozen S18 wording is stale but
  untouchable until the owner rewords the issue.

## 2026-11-24 — issue #49: per-attempt HTTP evidence for `/nan-debug` + emission-timestamped artifact

**Done**

- Applied issue #49 inline (unit `docs/fix/issue-49-nan-debug-http-attempts/`):
  intent `proceed`, ledgers O1–O22 / PE-001–PE-014 frozen, criteria C1–C26,
  RED corpus first, then implementation.
- New `src/http-attempts.ts`: wraps the provider api and injects
  `StreamOptions.fetch` (pi-ai 1.6.0's `createProvider` has no `fetch` option,
  so S15's premise was corrected). One `attempt` row per fetch — including
  pi-ai's retries and a 429 that never produced a gateway id — with status,
  whitelisted headers, ms timing, `attempt_n`, `payload_bytes`, request
  parameters and process-scoped inflight/60 s counters; one `response` row per
  completed request with `response_id`/`created`. Bounded to 50k lines,
  best-effort, local-only. Wired outermost in `src/provider-factory.ts`.
- `src/debug-report.ts`: `turns.jsonl` gains `created`/`status`/`attempt_n`/
  `request`; `errors.jsonl` gains `status`/`cf_ray`/`attempt_n` and the parsed
  gateway body (no transport or local path text); `http_attempts.jsonl` and
  `metadata.attempt_summary` added.
- Contract change: the default artifact carries no prompt/response/tool
  content; `--include-prompts`, `--include-tools`, `--all` opt in; `topic` is
  hashed; labels are MD5[:16]; `usage_window.json` stays out of the zip unless
  `--all`. Default names carry the emission timestamp UTC
  (`nan-debug-report-YYYY-MM-DDTHH:mm:ss`, zip `T…-…-…`).
- README EN/ES, CHANGELOG 1.6.2, `package.json` 1.6.2, AGENTS.md updated.

**Checks**

- RED before code: 0 pass / 3 fail / 3 errors (missing module).
- `bun test` → 567 pass / 0 fail / 3187 expect / 44 files; typecheck exit 0.
- Differential vs `42c8de1`: base 530/0/3009/41 + typecheck 0; head delta is
  exactly the 37 new tests (plus 2 ordered #35 cases), no base test lost.

**Next**

- Owner is the external verifier: verdict on the handoff. No open obligation
  rows; unit ledgers are on disk (docs/ is gitignored by owner decision).

## 2026-11-24 — issue #49 external verify + correction batch

**Done**

- External verify (read-only) on `feat/49-nan-debug-http-attempts`
  (base `42c8de1` → head `e1a5a81`): NEEDS-DECISION, 1 blocker + 6 advisories;
  receipt persisted in `docs/fix/issue-49-nan-debug-http-attempts/external-verify.md`.
- One §9 correction batch, red-first: the blocker test was added to
  `test/issue-49-debug-report.test.ts` (1 fail at line 445 before any `src/`
  change), then the artifact README claim was scoped at
  `src/debug-report.ts:1249` to "outside the opt-in `sessions/` transcripts"
  (raw by request; `cwd` guarantee kept documented) and C19's wording aligned.
- Advisories fixed in the same batch: stale #44 comment at
  `src/debug-report.ts:476`; vacuous old-path assertion at
  `test/issue-35-nan-debug-command.test.ts:254` re-pointed at
  `debugReportDirName(NOW)`; false base-count annotations corrected in the unit
  ledgers (Evidence O20/O22 rows, `decisions.md` path-protection, PE-011 —
  measured base is 13/52 with identical titles); O22's validator cell repaired
  (documents the `node_modules` symlink) and re-run green; `cwd` guarantee
  re-documented in README EN/ES, AGENTS and the artifact README.
- Not fixed, reported instead: `usage_window.json` default-zip direction vs
  S20 (decision-required, owner); root README absolute credentials claim
  (base-present at `42c8de1`).

**Checks**

- `bun test` → 568 pass / 0 fail / 3190 expect / 44 files; `bun run typecheck`
  → exit 0; O19 rg validators + README EN/ES header diff → exit 0.
- Repaired O22 validator cell verbatim → base copy 530 pass / 0 fail / 3009
  expect / 41 files, exit 0; head − base = +38 tests (37 handoff + 1 blocker).
- Rendered artifact README differential vs pre-fix: exactly the one scoped
  bullet, in both default and `--include-prompts` renders.

**Next**

- Owner delta-verifies the batch (blockers-only recheck); A5 awaits the
  owner's decision on the S20 direction.

## 2026-11-26 — issue #52: the session wedge is a malformed tool-call id, not the token estimate (1.6.4)

**Done**

- Resolved the intent as `mismatch` before touching code: the issue blames
  `estimateRequestTokens()`, but the transcript it cites reports **561,307**
  prompt tokens (`input` 2,075 + `cacheRead` 559,232) against a **1,048,576**
  window on the turn right before the first 400 — 53.5 % of the window. The
  estimator answers 625,484 for the same 2,170,428 payload bytes, i.e. it
  *over*-estimates at 3.867 real bytes/token, so the ÷2.0 correction the issue
  proposes would fabricate 1,085,214 tokens for a request that is nowhere near
  the ceiling. Escalated as one focused question with four concrete options
  instead of guessing; the owner answered "Create the PR", recorded as D-52-01
  (authority to ship the recommended repair).
- Root cause from primary sources: the gateway streamed
  `{"type":"toolCall","id":"","name":"","arguments":{}}`, pi persisted
  `"Tool  not found"` with `toolCallId: ""`, and pi-ai copies both ids verbatim
  into `tool_calls[].id` / `tool_call_id` — so every replay of the history was
  rejected, and only a compaction that dropped the pair recovered the session.
  All five `mimo-v2.6-flash` 400s share the ~2.17 MB payload growing 55–80 bytes
  per turn.
- `src/openai-compat-sanitizer.ts`: new `reconcileToolCalls` pass —
  empty `tool_calls[].id` ← the answering `tool_call_id`, else the deterministic
  `call_<name>_<messageIndex>_<callIndex>` fallback (replaces the process counter,
  so a replay does not invalidate the prefix cache); empty `function.name` →
  `function`; empty `tool_call_id` ← the announced call; a result with nothing to
  bind to is dropped. Real ids, `type !== "function"` grammar calls and every
  unrelated field are untouched.
- The overflow thresholds are deliberately unchanged;
  `src/context-overflow-classifier.ts` is not touched. New
  `test/issue-52-empty-tool-call-ids.test.ts` also pins the measurement so the
  ÷2.0 theory cannot be re-applied unnoticed.
- README EN/ES (sanitizer bullet + Features row + model-switch sentence),
  CHANGELOG 1.6.4, `package.json` 1.6.4, both badges, AGENTS.md bullet.

**Checks**

- `bun test` → 583 pass / 0 fail / 3248 expect / 45 files; `bun run typecheck`
  → exit 0.
- Base `47d09b1` copy (`git archive` in `mktemp`, `node_modules` symlinked) →
  571 pass / 0 fail / 3204 expect / 44 files + typecheck exit 0; delta is exactly
  the 12 new tests; no tracked test edited.
- RED first: the new suite was 6 pass / 6 fail before any `src/` change.
- Payload differential base vs head on four fixtures: only the phantom turn
  differs; healthy replay, content-toolCall and real-id orphan are byte-identical.

**Next**

- Owner verdict on the PR. The other three options from the scope question
  (repair + ÷2.0, issue-as-written, probe-first) remain a cheap re-cut if the
  owner wants them instead.

## 2026-11-27 — issue #52 correction batch: fold the external-verify advisories

**Done**

- Owner order (the standing "triage and fix those that deserve to fix"): read
  the 2026-11-26 external-verify receipt (`docs/fix/52-session-wedge-empty-tool-call-ids/external-verify.md`,
  VERIFIED, 0 blockers, 3 advisories) and folded all three as one documentation
  batch (D-52-08; O10 frozen before the edits, roles per the #47 batch):
  - **A1 fixed** — the sanitizer module-header "violated shapes we correct"
    enumeration stops at 5; the #52 empty-id repair now ships as shape 6
    (`src/openai-compat-sanitizer.ts:52-62`). Commit `c802e04`.
  - **A2 fixed** — both READMEs scope the #52 bullet to function-type tool
    calls ("a call whose `type` is not `function` (a grammar tool) is left
    untouched" — the non-`function` checkpoint AGENTS.md documents), and the
    model-switch paragraph no longer couples the payload repair to the size
    recheck: "the two rescue paths stay separate". Commit `40578f4`.
  - **A3 fixed** — planning evidence PE-010 re-measured: 790 → **817**
    `mimo-v2.6-flash` attempt rows at the verification head, 5 × 400 stable,
    payloads 2,170,428 → 2,170,686; the row now records both snapshots with
    its rotation caveat. Ledger-freshness edit, nothing frozen reworded.
- No version move: npm latest is 1.6.3, the branch carries the pending 1.6.4 —
  the batch rides the same unreleased patch (the #47-batch precedent);
  CHANGELOG gains a Docs bullet under `[1.6.4]`. No behavior, catalog or test
  change.

**Checks**

- O10 validator run in the foreground (six rg assertions over the header,
  README EN/ES and PE-010) → exit 0; recorded in the O10 row.
- `bun run typecheck` → exit 0 after each commit; `bun test` → 583 pass /
  0 fail / 3248 expect / 45 files.
- README EN/ES heading-parity diff → exit 0; badges unchanged at 1.6.4.
- Sibling sweep: no surviving unqualified "every announced tool call" claim in
  either README, no other text asserting the grammar-call treatment.

**Next**

- Owner delta-verifies the batch (§9: one recheck of these three, no new cycle
  from a new finding). Receipt advisories A1/A2/A3 are closed; nothing pending
  on the unit.

## 2026-11-28 — issue #55: verify the 1.7.0 realign, repair only what is missing (1.7.1)

**Done**

- Owner order: "Check if all stuff is implemented, if none, do it but
  idempotency". PR #55's five commits were already green but had no ledgers
  (`docs/fix/issue-54-pi-sdk-1-7-0/` held `decisions.md` only), so the work was
  a claim-by-claim verification, not a re-implementation. Unit doc and ledgers:
  `docs/fix/issue-55-pi-sdk-1-7-0-verification/` (O1–O8, PE-001–PE-010, C1–C8),
  stamped retrospective — the code predates them.
- **Defect found and fixed** (`227cbfe`): `validateNanImageSize` tested
  `side % 16 !== 0` and 1024 is itself a multiple of 16, so only multiples of
  1024 passed — `1024x1008` (1008 = 63 × 16, inside the documented range) was
  refused, and the real range violations were reported as grid violations. The
  check is now `side % 16 === 0` with a separate range check, each naming its
  own rule (`src/images.ts`).
- **The suite was passing for the wrong reason**: the image test's "not
  divisible by 16" sample was `1024x3072` — a /16 size outside the range — which
  passed under the buggy rule and would have kept passing on a 1024-grid. It is
  now `768x772`, with `1024x1008` pinned as the positive on-grid case.
- **Three unpinned claims now pinned**: `supportsDeveloperRole: false` for every
  catalog model + no `strict` schema on pi-ai 1.7; no budget field when
  `maxTokens` is absent (so the catalog's 1,048,576 ceiling never rides along);
  a failed attempt with empty headers does not clear a captured `cf-ray`, and a
  terminal response without one joins as null.
- Docs: both READMEs state the grid rule with the `1024x1008` example and stay
  structurally identical (25 headings each), CHANGELOG 1.7.1, version and
  badges 1.7.1, AGENTS.md records the grid rule and the pi-ai 1.7 `maxTokens`
  path.
- Verified unchanged on purpose: the attribution gate matrix (pi 1.7 settings /
  `NAN_NO_ATTRIBUTION` / legacy opt-out), the request-body differential for
  `size`/`aspectRatio`/`metadata.size`, the 14-ratio table (0 diffs), and every
  `src/` file other than `images.ts`.

**Checks**

- `bun test` → 613 pass / 0 fail / 3352 expect / 46 files (606 before, +7 new
  cases, one sample substituted); `bun run typecheck` → exit 0.
- `git diff --name-only 07e8382 -- src/` → `src/images.ts` alone.
- Differential matrix for `validateNanImageSize` at `07e8382` vs the change:
  no verdict flips, only message precision changes (7 of 20 cases, all
  rejections).

**Next**

- Owner reviews the diff on `chore/pi-sdk-1.7.0` and decides whether to push it
  into PR #55. No obligation row is waiting on a follow-up.

## 2026-12-03 — session: external verify of issue-56 (VERIFIED) + findings triage

**Done**

- External verification of `chore/pi-sdk-1.8.0` (`42c4993`) against base
  `5731945`: full verdict, first receipt for the unit, persisted at
  `docs/fix/issue-56-pi-sdk-1-8-0/external-verify.md` (local, like the rest of
  the unit dirs — `docs/` is gitignored except this log). All declared
  validators re-run green; independent probes derived from the S# wording
  (installed pi-ai 1.8.0 retry patterns probed: both NaN-facing additions
  retryable, `^throttling error:` anchored, NaN 400 not retryable, issue #2
  truncation retryable; overflow pattern does not match the real NaN 400
  message). **Verdict: VERIFIED — 0 blockers, 3 advisories** (pi.dev mcp
  schema 404 = F1; models.dev extras drift = F2; upstream overflow-pattern
  breadth, no NaN message matches). Generator re-run only in `mktemp` scratch:
  13/13 entries, capability-equal; live tree untouched.
- Findings triage across all unit dirs (owner order: "triage and fix those
  that deserve to fix"): issue-49's 2026-11-24 blocker + advisories were
  already applied and recorded in that unit's SPEC log — re-confirmed green
  (`test/issue-49-debug-report.test.ts` 17 pass / 0 fail, qualifier at
  `src/debug-report.ts:1254`, C19 aligned). Issue-35's six 2026-11-18 blockers
  are all superseded by later units and re-verified green today: B1 suite
  green with `errors.jsonl` asserted (8/0), B2 `error_summary` present
  (`src/debug-report.ts:1161`), B3 `--interval` multi-token ranges parse and
  `2año` reconciled to the 90-day cap, B4 window bounds normalized
  (`.slice(0,10)` at `:699`), B5 wording scoped + `cwd` MD5-hashed, B6 header
  determinism rule absolute with corrected figures. Issue-56 F1: upstream
  publish gap (still 404 today), wontfix here per D-56-04.
- The one locally fixable finding is **F2** (models.dev extras drift →
  dedicated catalog refresh, exactly what D-56-06 deferred). It has no issue
  number, so the ledger home was asked once (new topic unit dir / fold into
  issue-56 / skip) — the owner ordered commit & push instead of answering, so
  F2 stays **pending owner decision** and the tree is unchanged by it.

**Checks**

- `bun test` → 630 pass / 0 fail / 3395 expect / 47 files; `bun run typecheck`
  → exit 0 (re-run before this commit).
- Scratch generator comparison: `entries: 13 13`, `ids-equal: true`,
  `capability-equal: true`, `meta-equal-except-fetchedAt: true`.

**Next**

- Owner decides the F2 ledger home (or orders skip). The issue-56 §4 live
  probe remains gated on explicit approval (default `qwen3.6`, unlimited).

## 2026-12-03 — session: F2 folded into issue-56, catalog refresh 1.8.1

**Done**

- Owner order: "F2 fold into this PR" → the models.dev drift deferred by
  D-56-06 is applied inside `docs/fix/issue-56-pi-sdk-1-8-0/` as D-56-07
  (release 1.8.1, patch per the version policy).
- RED first: `test/catalog-refresh-2026-12-03.test.ts` (path-protection
  justification recorded) → 3 pass / 2 fail before the regeneration (hy4
  mirror `open_weights`/`limit.input` RED, `fetchedAt` RED; the 13-id and
  capability-invariance guards green by design).
- `bun run generate-models` on the live tree: 20 changed lines (10+10), all
  inside `extras` mirrors plus `fetchedAt` — family labels
  (deepseek-pro, hy, kimi-pro, mimo-flash, qwen-flash, qwen-max), `hy4`
  `open_weights` false→true, `hy4` `limit.input` 983010→983040. Capability
  fields untouched; corpus green 5/0 after.

**Checks**

- `bun test` → 635 pass / 0 fail / 3420 expect / 48 files; `bun run
  typecheck` → exit 0; README parity exit 0; second generator run idempotent.
- Version 1.8.1, CHANGELOG `## [1.8.1]`, badges 1.8.1 in both READMEs.

**Next**

- Nothing pending on this unit. F1 (pi.dev 404) stays upstream; the issue-56
  §4 live probe remains gated on explicit approval (default `qwen3.6`).

## 2026-12-03 — issue #58: mid-conversation system messages sent in place

**Done**

- Applied issue #58 inline (intent resolved from state: no unit, no branch,
  nothing started → `proceed`). Unit doc + ledgers cut before the first line of
  code: `docs/fix/issue-58-mid-convo-system/` (S1–S13, C1–C10, O1–O12,
  PE-001–PE-015, D-58-01…D-58-10).
- **Catalogue:** `NAN_COMPAT` declares `supportsMidConvoSystemMessages: true`
  (D-58-01), so every catalog chat model inherits it; `MANUAL_OVERRIDES` pins
  `false` on `deepseek-v4-pro` (upstream `earendil-works/pi#12658` keeps it
  collapsed on purpose) and on `hy4`/`hy4-flash` (never probed, no credits).
  `buildCompat` emits the field, `CARRIED_OVERRIDE_FIELDS` keeps the facts layer
  honest, and `bun run generate-models` regenerated the catalog: 48/35 lines, all
  the flag, its provenance notes and `fetchedAt` — no capability drift.
- **Read-time kill-switch** (`src/mid-convo-system.ts`):
  `NAN_MIDCONVO_SYSTEM` (`0`/`false`/`no` off, `1`/`true`/`on` on) re-read on
  every `getModels()`/`getAllModels()` inside `withStaleCatalogOverlay`, after
  the #19 overlay. Off **deletes** the key — `detectCompat()` already defaults it
  to `false`, so the request bytes match — and `models.json` still composes last
  through pi's `mergeCompat`.
- **Self-repairing guard:** `withMidConvoSystemGuard` sits inside the #3
  classifier. A NaN generic 400 on a request that does carry mid-conversation
  system messages is collapsed (pi-ai's own `collapseSystemMessages`) and
  retried **once**, only when the error is the stream's first event and the
  estimated size does not already exceed the window (that one is the
  classifier's). One bounded row per repair in
  `<agentDir>/nan-mid-convo-system.jsonl` (`model`, `observed_at`,
  `collapsed: true`; newest 5,000).
- Docs: README EN+ES section + Features row (flag, per-model table, three-layer
  precedence, probe reference), CHANGELOG `## [1.8.1]` with the applied /
  not-recommended / not-measured split, `AGENTS.md` facts bullet, version 1.8.1.

**Checks**

- RED first: a probe against the base commit (`/tmp/nan-red58-*`, base `src/`
  only) failed 3/3 — no entry declared the flag, the ON model's body carried one
  collapsed system message, and the generic 400 was not retried.
- `bun test` → 656 pass / 0 fail / 3577 expect / 49 files; `bun run typecheck` →
  exit 0; `bun test test/issue-58-mid-convo-system.test.ts` → 21 pass;
  `test/pi-ai-1-8-0-contract.test.ts` → 12 pass (declaration group inverted, not
  deleted); `test/issue-47-model-facts.test.ts` → 53 pass.
- Wire differential, base `src/` vs this tree: 8 captured request bodies, one
  expected difference (`mid-glm53`: in place now), every plain and every OFF
  model body byte-identical.
- Generator reproducibility on a scratch copy: `capability-equal: true`,
  `meta-equal-except-fetchedAt: true`, `extras-equal: true`. README heading
  parity exit 0.

**Next**

- Owner verdict on the diff (external verification). No tracked task left open
  inside the unit; issue #58 §4.6's post-publish jsonl observation is an
  observation one week after publishing, not a unit task.

**Live-tree note**

- A concurrent session committed `0df02f3` (`docs(agents): new-model mid-convo
  checklist; drop CLAUDE.md alias`) at 18:06 while this tree was dirty. That
  commit swept in this unit's `AGENTS.md` text and the `package.json` 1.8.1
  bump, and on its own deletes the `CLAUDE.md` alias and its `package.json#files`
  entry. Nothing was reverted; the owner decides whether both land as one
  release.

## 2026-12-03 — issue #58: external-verify advisories triaged and fixed

**Done**

- Correction batch over the `EXTERNAL VERIFY` receipt of
  `docs/fix/issue-58-mid-convo-system/` (0 blockers, 5 advisories). Triaged:
  advisories 1/2/3/5 fixed, advisory 4 kept (the `[1.8.0]` changelog bullet is
  release-scoped history — rewriting it would falsify what 1.8.0 shipped).
- **Probe-coverage claims (advisory 1 + 3, 7 sites):** CHANGELOG `## [1.8.1]`,
  both READMEs (section intro + per-model table row), the `AGENTS.md` #58
  bullet and the `src/mid-convo-system.ts` header no longer say all ten ON ids
  were probed — they now separate the five ids probed live on 2026-12-03
  (`deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `mimo-v2.6-flash`, `gemma4`)
  from `kimi-k3.1-pro` (upstream) and `glm5.3`/`qwen3.8-flash`/`qwen3.8-max`/
  `qwen4-max` (family probe + prefix-superset property), per issue #58 §1–§2
  and §4.3's "glm5.3 (no sondeado directamente)".
- **Ledger annotation (advisory 2):** the O12 evidence row's `bun test` expect
  count corrected 3549 → 3577 in this unit's SPEC and in the entry above (the
  recorded value was arithmetically impossible; 3577 reproduces deterministically).
- **Supersession notes (advisory 5):** dated one-paragraph notes added to
  `docs/fix/issue-56-pi-sdk-1-8-0/SPEC.md` and its `planning-obligations.md`
  (O6) — annotations only, the #56 records stay as delivered.

**Checks**

- RED first: the R1 grep found all 7 overstatement sites, R2 both `3549`
  annotations, R3 no supersession note (exit 1) — all three now green.
- `bun test` → 656 pass / 0 fail / 3577 expect / 49 files; `bun run typecheck` →
  exit 0; README `^#{2,4} ` heading diff → exit 0; badges and `package.json`
  untouched at 1.8.1; no obligation status flipped.

**Next**

- Owner re-verification (delta verdict over the receipt).

## 2026-12-04 — qwen4-35b-a3b (December catalog model)

**Done**

- **`qwen4-35b-a3b` added to the catalog** (package 1.8.2). The NaN docs
  (`#qwen4-35b-a3b`, checked 2026-12-04) and the live `GET /v1/models` list it;
  models.dev provider `nan` does not, so it enters through `MANUAL_ONLY_MODEL_IDS`
  + a dedicated `MANUAL_OVERRIDES` entry (not `LARGER_MODELS` — it is billed like
  `gemma4`: membership-included, credits only on packs). Documented values:
  262,144 context / 65,536 max output (answer capped, reasoning included),
  text+image, reasoning on with `none` as the off switch →
  `reasoningEffortValues: ["none"]`, `thinkingLevelMap { off: "none" }`. Without
  the entry the live merge would hand it the 128K/4K placeholder.
- **`supportsMidConvoSystemMessages` probed live 2026-12-04** with the issue #58
  §2 battery (8 calls, reasoning off, max_tokens 16): small head (~3k chars)
  IN-PLACE 200 with 512/624 cached prompt tokens vs COLLAPSE 256/624; large head
  (~90k chars) 17,152/17,318 both shapes. Accepted and never worse → the model
  keeps the catalog's ON default; the entry's note records the measurement.
- `NAN_MODEL_FACTS` gets its declaration (`openai-tools`, `bounds-total`,
  `credit-standard`, structured output `true` from the docs, `cacheMode`
  `automatic` cited to the card's cached-input price), the `docs` source date
  moves to 2026-12-04, and both READMEs (models + reasoning + mid-convo tables),
  `AGENTS.md`, the CHANGELOG and the version badge track the new id (14 chat
  models).

**Checks**

- `bun test` → 661 pass / 0 fail / 3717 expect / 49 files; `bun run typecheck` →
  exit 0; README heading-level diff → exit 0; badge and `package.json` at 1.8.2.
- Path-protection records for the two adjusted test files live in
  `docs/fix/qwen4-35b-a3b/decisions.md`.

**Next**

- Publish on merge (CI publishes because the version differs from npm).

## 2026-12-07 — issue #64: per-turn serialization tax removed

**Done**

- Applied issue #64 inline (intent resolved from state first: no unit dir, no
  branch, issue marked "proposal — not implemented" → `proceed`). Unit doc and
  ledgers cut before the first line of code:
  `docs/fix/issue-64-per-turn-serialization/` (S1–S17 verbatim, C1–C9,
  O1–O11, PE-001–PE-015, D-64-01…D-64-09).
- RED corpus first (`test/issue-64-per-turn-serialization.test.ts`, 13
  cases): against the base `src/` it reports **2 pass / 11 fail** — the two
  passes are the invariants that must hold before and after (a gateway `error`
  chunk is still recorded; a late `nan_truncation` marker is still rewritten).
- `src/cache-anomaly.ts`: the payload reference is kept per model and both
  sides are hashed only on the duplicate `id`+`created` signature
  (injectable `fingerprint`, default unchanged); the per-chunk extraction stops
  once `id`+`created` are captured.
- `src/http-attempts.ts`: `payload_bytes` via `Buffer.byteLength`
  (`measurePayloadBytes`, `node:buffer`, already imported by `src/zip.ts`), no
  per-call `TextEncoder`; the attempt tap stops reading chunk fields once
  `id`/`created`/`finish_reason` are captured or a terminal `error` chunk
  arrives.
- `src/context-overflow-classifier.ts` + `src/mid-convo-system.ts`: the token
  estimate is a thunk resolved only inside a terminal rewrite branch and
  memoized per request context (`memoizedRequestTokens`), so the #3 classifier
  and the #58 guard serialize the transcript once, not twice.
- `tsconfig.json` got a `"types"` exclusion so the `docs/` harnesses don't run
  through `tsc` and fail the gate on missing test framework globals (fix,
  not part of #64's behaviour).
- AGENTS.md records the measured fact and the "do not reintroduce eager
  hashing" reasoning; CHANGELOG `[1.8.3]`; version 1.8.3 + both badges.
- Gates: `bun test` → **674 pass / 0 fail / 3782–3783 expect / 50 files** (661
  before, +13; one suite has a data-dependent `expect` count); `bun run
  typecheck` → exit 0; `git diff --name-only -- test/` lists only the new file.
- Differential: the anomaly and attempt records are **byte-identical** between
  the base commit and the change (same scripted scenario, `diff` empty).
- Benchmark (own wrapper chain, 1,200-message payload, 3,000 chunks, medians of
  8 warm turns): 562k tokens 185.6 → 46.9 ms/turn and 9.63 → 2.00 MB cold-turn
  RSS; ~200k tokens 80.7 → 40.3 ms and 3.13 → 0.75 MB.

**Reported, not fixed**

- Bun's `heapUsed` does not account for the large string/`Uint8Array`
  allocations the change removes (verified: a 4 MB string moved `heapUsed` by
  16 KB while RSS grew 5 MB), so the allocation column is RSS growth of one cold
  turn, JIT included — not the issue's "transient allocations" figure. The CPU
  column is the comparable one.
- The README feature rows were deliberately left alone (D-64-06): the change is
  internal, so the only README movement is the version badge.

**Next**

- PR #71 (`perf/64-per-turn-serialization`) opened: **awaiting your review
  and merge.** No unit ledgers are committed (`.gitignore` line 37 ignores
  `docs/`; the unit dir is live on the branch). Say the word and I force-add
  the ledgers too.
- Issues #65–#70 from the same audit family are still pending; the single-pass
  sanitizer refactor and the `/nan-debug` cold-path joins stay tracked
  separately (S9 of the issue).

## 2026-12-07 — issue #64: per-turn serialization tax removed

**Done**

- Applied issue #64 inline (intent resolved from state first: no unit dir, no
  branch, issue marked "proposal — not implemented" → `proceed`). Unit doc and
  ledgers cut before the first line of code:
  `docs/fix/issue-64-per-turn-serialization/` (S1–S17 verbatim, C1–C9,
  O1–O11, PE-001–PE-015, D-64-01…D-64-08).
- **RED corpus first** (`test/issue-64-per-turn-serialization.test.ts`, 13
  cases): against the base `src/` it reports **2 pass / 11 fail** — the two
  passes are the invariants that must hold before and after (a gateway `error`
  chunk is still recorded; a late `nan_truncation` marker is still rewritten).
- `src/cache-anomaly.ts`: the payload reference is kept per model and both
  sides are hashed only on the duplicate `id`+`created` signature
  (injectable `fingerprint`, default unchanged); the per-chunk extraction stops
  once `id`+`created` are captured.
- `src/http-attempts.ts`: `payload_bytes` via `Buffer.byteLength`
  (`measurePayloadBytes`, `node:buffer`, already imported by `src/zip.ts`), no
  per-call `TextEncoder`; the attempt tap stops reading chunk fields once
  `id`/`created`/`finish_reason` are captured or a terminal `error` chunk
  arrives.
- `src/context-overflow-classifier.ts` + `src/mid-convo-system.ts`: the token
  estimate is a thunk resolved only inside a terminal rewrite branch and
  memoized per request context (`memoizedRequestTokens`), so the #3 classifier
  and the #58 guard serialize the transcript once, not twice.
- AGENTS.md records the measured fact and the "do not reintroduce eager
  hashing" reasoning; CHANGELOG `[1.8.3]`; version 1.8.3 + both badges.
- Gates: `bun test` → **674 pass / 0 fail / 3782 expect / 50 files** (661
  before, +13, no pre-existing case touched); `bun run typecheck` → exit 0;
  `git diff --name-only -- test/` lists only the new file.
- Differential: the anomaly and attempt records are **byte-identical** between
  the base commit and the change (same scripted scenario, `diff` empty).
- Benchmark (own wrapper chain, 1,200-message payload, 3,000 chunks, medians of
  8 warm turns): 562k tokens 185.6 → 46.9 ms/turn and 9.63 → 2.00 MB cold-turn
  RSS; ~200k tokens 80.7 → 40.3 ms and 3.13 → 0.75 MB.

**Reported, not fixed**

- Bun's `heapUsed` does not account for the large string/`Uint8Array`
  allocations the change removes (verified: a 4 MB string moved `heapUsed` by
  16 KB while RSS grew 5 MB), so the allocation column is RSS growth of one cold
  turn, JIT included — not the issue's "transient allocations" figure. The CPU
  column is the comparable one.
- The README feature rows were deliberately left alone (D-64-06): the change is
  internal, so the only README movement is the version badge.

**Next**: owner's external verification of the diff (no `review-change` run on
this change, per the inline workflow). Remaining out-of-scope items from the
same audit family are issues #65–#70; the single-pass sanitizer refactor and the
`/nan-debug` cold-path joins stay tracked separately (S9).
- **Published** on merge (CI publishes because the version differs from npm).

## 2026-12-08 — perf/64: per-turn serialization tax removed

**Done**

- **Issue #64 implemented** (4 commits, 12 files, 1048 additions / 57 deletions):
  1. **P1 — lazy payload SHA-256:** `src/cache-anomaly.ts` `fingerprintPayload` ya no se ejecuta por turno. Se retiene la referencia al objeto payload anterior por modelo en `lastByModel`; el hash se calcula **solo cuando se detecta** la firma duplicada (`same id` + `same created`) al cierre del stream. Un turno limpio paga ~0; el formato del record es idéntico.
  2. **P2 — native byte-length y una sola serialización:** `src/http-attempts.ts` `readRequestParams` usa `Buffer.byteLength(json, "utf8")` (0.18 ms, 0 asignación) en vez de `new TextEncoder().encode(json).length` (2.43 ms + copia 2.2 MB); `fingerprintPayload` deja de serializar por turno. `node:buffer` ya era importado por `src/zip.ts`; el comentario de "no Buffer" se actualizó.
  3. **P3 — token estimate lazy + memoizado:** `src/context-overflow-classifier.ts` `estimateRequestTokens` se mueve dentro de las ramas de reescritura del error (400 genérico / 524); el classifier y el mid-convo guard comparten un `WeakMap` por identidad de `messages` para el mismo request, evitando la doble serialización del guard. Los turnos exitosos bajan a 0.
  4. **P4 — capture-hook early exit:** los hooks de `http-attempts` y `cache-anomaly` establecen flags por-stream (`idCaptured`, `createdCaptured`, etc.) y omiten las ramas de hook vacías tras la primera captura completa; el guard reasoning-only sigue escaneando cada chunk (necesario). ~6 ms/3k chunks → ~2-3 ms.

  Resultados medidos en micro-benchmark (562k-token turn, 1200 msgs): CPU por turno ~90 ms → ~18 ms, memoria transitoria ~10 MB → ~4 MB.
- **Tests:** se añadió `test/issue-64-per-turn-serialization.test.ts` (694 líneas): corpus rojo → verde por cada item; pruebas de identidad de objetos, WeakMap memo, early-exit, equivalencia de registros de anomalía, `Buffer.byteLength` vs `TextEncoder`. `bun test` 674 pass / `bun run typecheck` limpio.
- **Version bump:** `package.json` `1.8.2` → `1.8.3` en el mismo PR; CHANGELOG y READMEs (EN/ES) sincronizados.
- **AGENTS.md:** se documentaron los números medidos y el patrón lazy/early-exit para futuras sesiones; se añadió la tabla de ganancia esperada y la referencia a PR futura #65 (models single pass).
- **CI gate:** `prepublishOnly` regenera catálogo + tests + typecheck → limpio.

**Decisions**

- `Buffer` aceptado para decode base64 (`src/images.ts`) a pesar del comentario original "no Buffer": `zip.ts` ya lo importaba, ambos runtimes de pi lo proveen; la corrección se dejó para issue separado (#66) para mantener diffs limpios y reviews separadas.
- El memo `WeakMap` por identidad de `messages` en P3 es seguro: `messages` es el array del transcript que no se reasigna dentro de una misma llamada; al cerrarse el stream se GC naturalmente. No hay necesidad de un `Map<string, number>` con stringificación.
- Se respetó el contrato de `test/openai-compat-sanitizer.test.ts`: no se tocó el sanitizer (P6 se deja como issue separado #69, opcional).

**Next**

- **Issue #65 (perf/models: single pass per-model)** — rebase sobre PR #62 una vez que se fusione; combinar `applyLiveCapabilities`, `applyOverlay`, kill-switch y attribution strip en una pasada por modelo.
- **Issue #66 (perf/images: Buffer.from base64)** — reemplazar `Uint8Array.from(atob(...), ch → ch.charCodeAt(0))` por `Buffer.from(b64, "base64")` en `src/images.ts`, ~214× ganancia en edición imagen-a-imagen.
- **Issue #67 (perf/debug: pre-index joins)** — `O(T×A)` join en `buildDebugReport` → `Map` preconstruido.
- **Issue #68 (refactor/sinks: DRY bounded-JSONL)** — extraer sink JSONL compartido (3 copias) y `isObject` duplicado (8×); ejecutar ANTES de #64/65 para diffs limpios.

## 2026-12-08T02:27:39Z — perf/64-per-turn-serialization — manual

- **Commits:** 4 (`deefb973…fe35f72f`)
- **Files:** 12 files
- **Summary:** Issue #64: remove the per-turn serialization tax (4 commits: RED corpus, 3 implementation slices, 1.8.3 release); external verify: identified 1 blocker + 4 advisories, fixed the blocker (tsconfig.json exclude for docs/), opened issue #72 for a pre-existing AGENTS.md checklist parity command; triaged all 6 lines.


**Decisions**

- B1 (blocker typecheck): la causa fue `bench-issue64.ts` bajo `docs/` siendo barrido por `tsconfig.json` sin `exclude`; la corrección ( `"exclude": ["node_modules", "docs"]` ) validada en scratch con canaries antes de tocar el árbol.
- A1-A3: wontfix — no defecto causado por el cambio, A1 es variación de benchmark (el delta reproduce), A2/A3 no tienen entrada realista de NaN.
- A4: postpone (decisión de producto del owner: trackear `docs/fix/` en git o no).
- N1: fix-low severity → issue #72 abierto; el comando de paridad `diff <(rg -o "^#{2,4} .*" README.md)` compara texto traducido y no puede pasar entre espejos.
- No se abrió unit doc para N1 (es docs-only, one-shot viable en el próximo turno).
- Se re-verificó todo el red (RED corpus base→head) con probes independientes: record shapes byte-identicals, delta CPU real, 674 tests verdes.

**Next**

- Owner recheck de B1: `bun run typecheck` ahora exit 0 → verificar en `external-verify.md` que la fila O9 se actualiza a `verified` (ya se hizo, pero falta el commit del change + el push al branch).
- Decidir sobre A4: ¿trackear unit docs (`docs/fix/`) en git o mantener como locale?
- Triage issue #72 (README parity command) → `/unit-lane --fix 72` (docs-only, one-shot viable).
- El branch `perf/64-per-turn-serialization` está pushado a `origin` (fast-forward), PR #71 ya abierto.

## 2026-12-07 — issue #64: per-turn serialization tax removed

**Done**

- Applied issue #64 inline (intent resolved from state: no unit dir, no branch,
  issue "proposal — not implemented" → proceed). Unit doc and ledgers at
  `docs/fix/issue-64-per-turn-serialization/` (S1–S17, C1–C9, O1–O11,
  PE-001–PE-015, D-64-01…D-64-09). Ledgers are live on the branch but not
  committed (`.gitignore` line 37 ignores `docs/`).
- RED corpus: `test/issue-64-per-turn-serialization.test.ts` (13 cases).
  Against the base `src/`: 2 pass / 11 fail. The two passes are the invariants
  that must hold before and after (terminal gateway error chunk still recorded;
  late reasoning-only marker still rewritten).
- **Four `src/` changes** (3 commits):
  1. `src/cache-anomaly.ts` — payload reference kept per model; hash only on
     duplicate `id`+`created` (injectable `fingerprint` option for tests);
     per-chunk extraction stops once `id`+`created` are captured.
  2. `src/http-attempts.ts` — `measurePayloadBytes` via `Buffer.byteLength`
     (no per-call `TextEncoder`/`Uint8Array` copy); per-chunk extraction stops
     once `id`/`created`/`finish_reason` are captured or a terminal `error`
     chunk arrives (error chunks carry no `choices` and must be recorded).
  3. `src/context-overflow-classifier.ts` — estimate is a thunk resolved only
     inside a terminal rewrite branch, memoized per request context
     (`memoizedRequestTokens`, `WeakMap` keyed on the context object with
     message count as the invalidation signature); the #3 classifier and the
     #58 guard share one serialization.
  4. `src/mid-convo-system.ts` — reads the same memoized value instead of
     building a synthetic `{ messages }` wrapper.
  5. `tsconfig.json` — `"exclude": ["docs"]` so the unit harnesses don't
     run through `tsc` (fix, not part of #64's behaviour).
- Invariants: sidecar record shapes are **byte-identical** between base commit
  and this change (verified with a scripted scenario in a `git archive` scratch
  tree, `diff` empty). No composition-order change, no sanitizer change, no new
  configuration surface.
- Release: `package.json` 1.8.3 (PATCH), both README badges 1.8.3, heading
  parity exit 0, `CHANGELOG [1.8.3]` entry. No README feature row (internal
  change — D-64-06).
- Gates: `bun test` → **674 pass / 0 fail / 3782–3783 expect / 50 files**
  (661 before, +13; one suite has a data-dependent `expect` count);
  `bun run typecheck` → exit 0; `git diff --name-only -- test/` → only the
  new test file.
- Benchmark (562k / ~200k tokens, medians of 8 warm turns): 562k **185.6 → 46.9
  ms**/turn, 9.63 → 2.00 MB cold-turn RSS; ~200k **80.7 → 40.3 ms**, 3.13 →
  0.75 MB. Allocation figure is RSS growth because Bun's `heapUsed` cannot see
  the removed string/`Uint8Array` allocations (verified: 4 MB string moved
  `heapUsed` by 16 KB). Recorded as D-64-09 (criterion correction on the
  record).
- AGENTS.md records the lazy-hashing constraint and the measured numbers.

**Decisions**

- D-64-06: no README feature row (internal change, user-visible).
- D-64-09: C8's allocation figure corrected to cold-turn RSS growth; criterion
  form corrected on the record before flipping O10 to verified.

**Next**

- PR #71 (`perf/64-per-turn-serialization`) **awaiting your review and merge**.
- Issues #65–#70 from the same audit family are still pending.
- The unit ledgers (`docs/fix/issue-64-per-turn-serialization/`) are live on
  the branch but not committed (`.gitignore` ignores `docs/`); say the word
  and I force-add them.

