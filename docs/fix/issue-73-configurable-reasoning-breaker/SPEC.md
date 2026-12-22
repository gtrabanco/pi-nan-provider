# Issue #73 — configurable reasoning-only circuit breaker threshold and provider scope

https://github.com/gtrabanco/pi-nan-provider/issues/73

Baseline: `main` @ `16a4736`, `package.json` **1.10.6**, devDependencies pi / pi-ai
**1.10.0**. Baseline gates on that commit, run in the foreground: `bun test` →
**1139 pass / 0 fail / 7392 expect / 77 files** in 4.64 s; `bun run typecheck` →
exit 0 (PE-001).

Issue #73 is a tracking issue whose Fase A shipped in #101. The two 2026-12-17 comments
add a concrete, unblocked work item (configurable reasoning-only circuit breaker
threshold) and a scope correction (the breaker applies only to models registered by
this package's provider(s)). This unit applies those two comments; the rest of #73
stays tracking for NaN-side triggers and is intentionally untouched.

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #73"

- **S2** (issue title): "catalog: capabilities /v1/models does not publish (vision,
  reasoning, mode schema) — blocked on NaN"

- **S3** (issue #73 addendum, 2026-12-17, verbatim):
  "**Make the threshold configurable (env var + persisted config), for any model — with
  the qwen4-35b-a3b incidents as the motivating case.**"
  - **S3a**: "**Shape:** `NAN_REASONING_BREAKER_THRESHOLD` env var (parse like the
    existing gates: integer ≥ 1, invalid → default 2; `0`/`off` → disable the breaker
    entirely, restoring pre-#63 always-retryable behavior for operators who prefer the
    host retry loop to own the decision) and a persisted entry in `nan-provider.json`
    next to the other runtime toggles, so PI WEB sessions without env access can set it
    too."
  - **S3b**: "**Scope note:** the breaker itself stays per-model-id and
    reset-on-clean-stream — only the threshold becomes tunable. No per-model config (a
    single global knob keeps the failure-story simple; per-model hangs on the same
    `REASONING_ONLY_BREAKER_THRESHOLD`-per-model-id state)."
  - **S3c** (Pieces):
    1. "Config surface: `src/nan-state.ts` (persisted toggle) + env read in the guard
       factory; precedence env > persisted > default, same as `mediaMcp`."
    2. "`withReasoningOnlyStreamGuard` factory takes the resolved threshold;
       module-level read resolved once per provider build (matching the
       one-pass-per-served-set discipline of #65)."
    3. "Threshold `0` disables the breaker (all marker cuts stay retryable): pinned by
       test."
    4. "README (EN + ES): the #63 section gains the config row + env var; features
       table row updated."
    5. "Tests: RED corpus first — default (2), env override, invalid value → default,
       `0` disables, persisted-config resolution, reset-on-clean-stream unchanged."
    6. "Changeset fragment (PATCH) — behavior-affecting, released surface."

- **S4** (issue #73 correction, 2026-12-17, verbatim):
  "**Correction to the addendum above (2026-12-17, owner directive) — scope of the
  configurable breaker**"
  - **S4a**: "The breaker (and its future configurable threshold) **must only ever
    apply to models served by the `nan` provider(s) this package registers**, never to
    other providers installed in the same host (e.g. `pi-qdiv0-unlimited` and any other
    extension's models)."
  - **S4b**: "The boundary is structural today (wrapper chain only wraps `nan` models)
    — keep it that way, and pin it in a test (e.g. the guard's rewrite never fires when
    `model.provider !== \"nan\"`-registered ids, using the existing test
    provider-steering harnesses)."
  - **S4c**: "Config parse/reset: the threshold resolution lives in `src/nan-state.ts`
    - guard factory, both package-private, no new export surface — preserving \"NaN
      setting\" semantics."
  - **S4d**: "README (EN/ES) must state the guard's scope explicitly: \"applies to
    models registered by this provider; the `nan_truncation` marker is
    NaN-gateway-specific\"."

## Assumptions (marked, not requirements)

- **A1** — The persisted entry is a number stored next to `mediaMcp` in
  `nan-provider.json` under the key `reasoningBreakerThreshold` (`0` disables, integer
  ≥ 1 sets the threshold). The issue names the file and the precedence but not the JSON
  key; `reasoningBreakerThreshold` is the unambiguous camelCase sibling of `mediaMcp`.
- **A2** — "invalid → default 2" applies to an explicitly set env var even when a
  persisted value exists: an explicit but malformed env var is an invalid override, not
  a fall through to persisted state. Blank/absent env falls through to persisted, then
  default.
- **A3** — "no new export surface" means no addition to `src/index.ts` / the package
  root. Internal module exports used by `provider-factory.ts`, the guard and tests are
  the repo's existing internal pattern (`nan-state.ts` already exports its helpers).
- **A4** — The breaker's non-retryable wording remains non-retryable by construction for
  any configured threshold: the printed attempt bound skips numbers that collide with
  pi-ai's retryable status-code pattern (issue #63 O3 invariant carried forward).

## Context

`src/reasoning-only-stream-guard.ts` (issue #63) keeps a consecutive-marker count per
`model.id` and uses the exported constant `REASONING_ONLY_BREAKER_THRESHOLD = 2`:
attempts 1–2 are rewritten to a retryable error, attempt 3+ to a non-retryable one. The
2026-12-17 addendum makes that threshold configurable through
`NAN_REASONING_BREAKER_THRESHOLD` and the persisted `nan-provider.json` entry
(precedence env > persisted > default 2, with `0`/`off` disabling the breaker), and the
same-day correction bounds the breaker to models served by the provider(s) this package
registers.

## Acceptance criteria

| id  | S#                       | Criterion                                                                                                                                                                                                  | Check                                                                                                                                                                                                                                                                           |
| :-- | :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S3a, S3c-1, S3c-5        | Default threshold is 2; an integer env override sets the consecutive trip point; an invalid env value falls back to 2; `0`/`off` disables the breaker entirely                                             | `bun test test/issue-73-configurable-reasoning-breaker.test.ts` exits 0 with the `config resolution` and `threshold 0` groups                                                                                                                                                   |
| C2  | S3a, S3c-1, S3c-5        | Persisted `reasoningBreakerThreshold` in `<agentDir>/nan-provider.json` is used when env is unset, and env wins when both exist                                                                            | same suite, `persisted` group exits 0                                                                                                                                                                                                                                           |
| C3  | S3c-2, S3c-3, S3a, S3c-5 | `withReasoningOnlyStreamGuard` takes the resolved threshold; attempts up to N stay retryable, N+1+ are non-retryable with the actionable model-named message; threshold 0 keeps every marker cut retryable | same suite, `guard threshold` and `threshold 0` groups exit 0                                                                                                                                                                                                                   |
| C4  | S3b, S3c-5               | Reset-on-clean-stream and model-change reset stay unchanged; marker-less paths stay untouched                                                                                                              | same suite, `reset unchanged` group exits 0; `bun test test/issue-21-reasoning-only-stream.test.ts test/issue-63-reasoning-only-circuit-breaker.test.ts` exits 0                                                                                                                |
| C5  | S3c-2                    | The provider factory resolves the threshold once per provider build and both api entries (`openai-completions`, `openai-responses`) receive it                                                             | same suite, `provider build` group exits 0                                                                                                                                                                                                                                      |
| C6  | S4a, S4b, S4c            | The guard rewrites nothing and records no breaker count for a model whose `model.provider` differs from this package's registered provider id; no new export is added to `src/index.ts`                    | same suite, `provider scope` and `export surface` groups exit 0                                                                                                                                                                                                                 |
| C7  | S3c-4, S4d               | README EN + ES document the env var, persisted entry, `0`/`off`, precedence and the provider scope; features table row updated; heading level parity preserved                                             | `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` prints nothing; both READMEs carry the env var, key and scope statement                                                                                                                                   |
| C8  | S3c-6                    | A PATCH changeset fragment exists for issue #73 and `package.json` version is untouched (never bumped in a PR)                                                                                             | `.changesets/*.md` contains a `fix` fragment citing issue 73; `git diff 16a4736 -- package.json` prints nothing                                                                                                                                                                 |
| C9  | S1                       | Deterministic gates stay clean and the suite has no budget regression versus the base commit on the same host                                                                                              | `bun test` exits 0 (0 fail) and stays within the same-host base timing envelope (recorded with host load context in Evidence); `bun run typecheck` exits 0; no formatter rewrite of unrelated files (amended before verification: repo baseline fails `fmt:check` on 243 files) |
| C10 | S1                       | Frozen-failure corpus written before implementation and proven RED for the requested behaviour, then green                                                                                                 | same suite fails on the unmodified tree for config/threshold/scope reasons; passes after the change                                                                                                                                                                             |
| C11 | S3b, S1                  | Differential against the base commit shows no unrequested behavioural change: default threshold 2, reset rules, marker-less paths, `stream`/`streamSimple` sharing remain identical                        | scratch differential recorded in Evidence; existing suites unchanged                                                                                                                                                                                                            |

## Risk tier

Computed with the resolved CLI (`@gtrabanco/agentic-workflow@5.1.0-canary.20261217.2`):

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "4 path(s) carry executable content: src/nan-state.ts, src/provider-factory.ts, src/reasoning-only-stream-guard.ts, …",
	"reason_kind": "executable-content",
	"task_size": {
		"understood": true,
		"contained_risk": "contained",
		"resumable_from_diff": true,
		"ceremony": "unit-doc",
		"verification": "gates"
	},
	"signals": [],
	"paths": {
		"changed": [
			"src/reasoning-only-stream-guard.ts",
			"src/nan-state.ts",
			"src/provider-factory.ts",
			"test/issue-73-configurable-reasoning-breaker.test.ts",
			"README.md",
			"README.es.md",
			"AGENTS.md",
			".changesets/issue-73-configurable-reasoning-breaker.md"
		],
		"escalating": [
			"src/nan-state.ts",
			"src/provider-factory.ts",
			"src/reasoning-only-stream-guard.ts",
			"test/issue-73-configurable-reasoning-breaker.test.ts"
		],
		"inert": [".changesets/issue-73-configurable-reasoning-breaker.md", "AGENTS.md", "README.es.md", "README.md"]
	}
}
```

## Evidence

| date       | work                                   | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | checks                             |
| :--------- | :------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------- |
| 2026-12-17 | O12 — RED corpus first                 | `bun test test/issue-73-configurable-reasoning-breaker.test.ts` on the unmodified `16a4736` tree → **0 pass / 1 fail / 1 error**: `SyntaxError: Export named 'NAN_REASONING_BREAKER_THRESHOLD_ENV' not found in module '.../src/nan-state.ts'`; the same suite after the implementation → **28 pass / 0 fail / 138 expect**                                                                                                                                                                                                                       | ok                                 |
| 2026-12-17 | O1 — config resolution                 | `bun test test/issue-73-configurable-reasoning-breaker.test.ts` → `config resolution` group pass: default 2, env `5`/`1` → 5/1, invalid (`abc`, `2.5`, `-1`, `0.5`, `1e2`, `2x`, `NaN`) → 2, `0`/`off`/`OFF`/`off` → 0, env name exported internally                                                                                                                                                                                                                                                                                              | ok                                 |
| 2026-12-17 | O2 — persisted config + precedence     | same run, `persisted` group pass: `nan-provider.json` `4` → 4, persisted `0` → 0, env `6` beats persisted `4`, env `off` beats persisted `4` → 0, invalid env `nonsense` with persisted `4` → default 2, invalid persisted `-3`/`2.5` → 2, persisted `"off"`/`"7"` parsed with the same rules                                                                                                                                                                                                                                                     | ok                                 |
| 2026-12-17 | O3 — guard threshold                   | same run, `guard threshold` group pass: threshold 1 (1 retryable, 2 non-retryable `at least 2 times`, model id + guidance), threshold 5 (1..5 retryable with `attempt N of 5`, 6 trips), default option threshold 2 unchanged, collision threshold 499 (499 retryable then trip non-retryable through `isRetryableAssistantError`), `stream`/`streamSimple` share the counter                                                                                                                                                                     | ok                                 |
| 2026-12-17 | O4 — threshold 0 disables              | same run, `threshold 0` group pass: 10 consecutive markers all `stopReason: error` + `isRetryableAssistantError === true` with no `repeated at least` wording; env `off` and persisted `0` both resolve to 0 and disable through the resolved threshold                                                                                                                                                                                                                                                                                           | ok                                 |
| 2026-12-17 | O5 — provider wiring + reset unchanged | same run, `provider build` and `reset unchanged` groups pass: env threshold 1 resolved through the real `createNanCompatibleProvider` + openai-completions stream (attempt 1 retryable, attempt 2 non-retryable); clean `stop`, marker-less `length` (stays `length`, no errorMessage) and model-change resets unchanged; `bun test test/issue-21-reasoning-only-stream.test.ts test/issue-63-reasoning-only-circuit-breaker.test.ts test/issue-64-per-turn-serialization.test.ts` → **49 pass / 0 fail / 218 expect**                            | ok                                 |
| 2026-12-17 | O6 — provider scope                    | same run, `provider scope` group pass: `provider: "pi-qdiv0-unlimited"` model 5 marker streams stay `length` with no errorMessage and do not advance the nan breaker (next nan marker is `attempt 1 of 2`); mismatched terminal `message.provider` stays `length`; configured `providerId: "helmcode"` scopes to that id instead of hard-coded nan; factory foreign-model stream stays `length`                                                                                                                                                   | ok                                 |
| 2026-12-17 | O7 — export surface                    | same run, `export surface` group pass: `src/index.ts` contains none of `withReasoningOnlyStreamGuard`, `resolveReasoningBreakerThreshold`, `NAN_REASONING_BREAKER_THRESHOLD`; `src/index.ts` is untouched (`git diff --name-only 16a4736 -- src/index.ts` empty)                                                                                                                                                                                                                                                                                  | ok                                 |
| 2026-12-17 | O8 — README mirrors + AGENTS           | `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` → no output; `rg -c 'applies to models registered by this provider' README.md` → `3`; `rg -c 'se aplica a los modelos registrados por este provider' README.es.md` → `3`; `rg -c 'NAN_REASONING_BREAKER_THRESHOLD' README.md README.es.md` → `5` each; env rows, persisted table rows, features rows and scope notes present in both; AGENTS.md verified-facts bullet updated                                                                                               | ok                                 |
| 2026-12-17 | O9 — changeset fragment                | `bun run changeset --type fix --issue 73 --text ...` wrote `.changesets/2026-12-17-fix-25a91f47.md` (`type: fix`, `issue: 73`); `git diff 16a4736 -- package.json` → no output (version stays 1.10.6)                                                                                                                                                                                                                                                                                                                                             | ok                                 |
| 2026-12-17 | O10 — deterministic gates              | `bun test` → **1167 pass / 0 fail / 7530 expect / 78 files** exit 0 in 6.89 s on a shared host at load average 6.43 (base `16a4736` run on the same host under comparable load measured 7.65 s; clean-host baseline at cut measured 4.64 s; the new suite standalone runs in 1.41 s, the same as the existing issue-63 suite's 1.41 s); `bun run typecheck` → exit 0 (`No type errors in 129 files`); only `test/issue-73-configurable-reasoning-breaker.test.ts` was added under `test/` (no existing test file modified)                        | ok                                 |
| 2026-12-17 | O11 — differential                     | scratch `git archive 16a4736` + `node_modules` symlink, one script driving both guards with marker-less `length`/`stop`, marker+`stop`, single/two/13 markers, A-B-A model switch, marker/clean/marker reset, `streamSimple`, mixed paths and caller hook → `diff -u base change` → no output (**0 structural differences**); scratch removed                                                                                                                                                                                                     | ok                                 |
| 2026-12-17 | documentation/state                    | unit ledgers recorded; `bun <resolved-pin> unit-doc issue-73-configurable-reasoning-breaker validate docs/fix/issue-73-configurable-reasoning-breaker/SPEC.md` refused with `Missing section: Objective / Why / User outcome / Impact / Non-goals / Future cost / Applicable tests / Known pre-existing issues / Tasks / Progress log / Next / References` — the canary validator expects the `docs/features/<slug>` template, not this repo's `docs/fix` ledger shape (same refusal recorded in issue #103, D-103-12); kept the repo's own shape | n/a (refused by template mismatch) |

## Log

- 2026-12-17 — Intent resolved from state: issue #73 OPEN, no unit dir, but the two 2026-12-17 comments carry a concrete addendum + scope correction and there is no prior unit claiming it → `proceed` (new unit, P1 first).
- 2026-12-17 — P0: ledgers cut before the first line of code (`SPEC.md`, `planning-evidence.md` PE-001…PE-011, `planning-obligations.md` O1…O12, `decisions.md` D-73-01…07 and the path-protection record); risk tier computed `standard` with the resolved CLI and pasted into SPEC.
- 2026-12-17 — P1: RED corpus written first (`test/issue-73-configurable-reasoning-breaker.test.ts`, 28 cases) and proven RED on the unmodified tree for the missing config surface.
- 2026-12-17 — P2: implemented threshold resolution in `src/nan-state.ts` (env → persisted → default, `0`/`off` disables), configurable collision-safe breaker in `src/reasoning-only-stream-guard.ts` (per-model id, reset-on-clean-stream, provider scope), and once-per-provider-build wiring in `src/provider-factory.ts` (both api entries).
- 2026-12-17 — P3: README EN/ES + AGENTS documented the env var, persisted key, precedence, disable value and provider scope; PATCH changeset fragment created; no version bump.
- 2026-12-17 — Ledger amendment before verification: C9/O10 dropped the formatter gate because `bun fmt` rewrites 243 baseline files (unrelated churn); budget validator expressed as same-host parity because the shared host ran at load average 6.43 (base 7.65 s vs head 6.89 s).
- 2026-12-17 — O11 differential against a `git archive 16a4736` scratch: 11 default scenarios structurally identical; scratch removed.
- 2026-12-17 — `unit-doc validate` run after evidence write: refused by the canary template check (expects `docs/features` objective/why/... sections, absent from every `docs/fix` unit); recorded as the same template mismatch issue #103 documented rather than introducing a second docs tree.
- 2026-12-17 — Handoff: diff summary, obligations 12/12 verified, gates run in foreground; awaiting the owner's external verification (no self-approval).

## External verify — issue #73 (EXV-2026-12-17)

External verify by a read-only verifier session (not the implementer). This block is the receipt: the next run is a delta verdict only if corrections land after it.

```
EXTERNAL VERIFY — base: 16a4736266d46b7984f1617b6995912c8b1de1e1 · head: 8ecebc609581227149d7829beef590f0942129ae
Blockers: 0
Advisories: 0 (new findings; the two #63-receipt advisories below are recorded, not recounted)
Known: 3 — src/debug-report.ts:523/:542 breaker-wording regexes extended per #63's EXV blocker 2 (fixed, suites green); docs/fix/63-reasoning-only-circuit-breaker/external-verify.md advisories 1 (model-id interpolation unquoted) and 3 (issue-35 fixture legacy text) are unchanged by this diff and stay owned by that receipt; unit-doc validate template refusal → D-73-07 (same as issue #103 D-103-12)
Sibling sweep: clean — AGENTS.md #63 bullet reworded to the tunable contract with no surviving old-truth claim; provider-factory wiring comment names the configured threshold; docs/generated/units.md is stale for issue-73 (predates it, regeneration is not this verdict's surface)
Completeness: S1–S4 resolved (C1–C11 and O1–O12 re-ran green or hold their recorded dispositions: O12 RED proven by the O12 evidence row; unit-doc validate refusal recorded as D-73-07)
Spot check: bun test → match (reported 1167/0/7530/78; observed at head 8ecebc6 identical, 4.77 s)
Verdict: VERIFIED
```

Supporting detail (commands observed at head):

| command                                                         | observed                                                                                                                                                                                                                                           |
| :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun test`                                                      | 1167 pass / 0 fail / 7530 expect / 78 files (reported: same; 4.77 s, inside the ≤5 s budget)                                                                                                                                                       |
| `bun run typecheck`                                             | exit 0 (`No type errors in 129 files`)                                                                                                                                                                                                             |
| `bun test test/issue-73-configurable-reasoning-breaker.test.ts` | 28 pass / 0 fail / 138 expect                                                                                                                                                                                                                      |
| `bun test test/issue-21-… test/issue-63-… test/issue-64-…`      | 49 pass / 0 fail / 218 expect (existing suites unchanged and green)                                                                                                                                                                                |
| `git diff 16a4736 -- package.json`                              | empty (version untouched)                                                                                                                                                                                                                          |
| `git diff --name-only 16a4736 -- src/index.ts`                  | empty; `rg` finds no breaker/config symbol in `src/index.ts`                                                                                                                                                                                       |
| README parity                                                   | `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` empty; scope statement ×3 each; `NAN_REASONING_BREAKER_THRESHOLD` ×5 each; persisted-key rows present in both                                                                |
| `unit-doc … validate`                                           | `ok: false` — the D-73-07 template refusal, reproduced verbatim                                                                                                                                                                                    |
| changeset                                                       | `.changesets/2026-12-17-fix-25a91f47.md` (`type: fix`, `issue: 73`)                                                                                                                                                                                |
| verifier probes (own, /tmp scratch, removed)                    | P1 threshold-3 boundary; P2 collision bounds at 4/428/499/524; P3 threshold-0 counter stays consistent; P4 blank/empty env fall-through, `0000002`, 20-digit overflow; P5 persisted odd shapes (`-0`, `"0.0"`, `1e21`, 20-digit string) — all pass |

Verifier hygiene disclosure: this session ran `bun run fmt` once (rewrites 251 files — confirms D-73-06's baseline observation) and restored the tree with `git checkout -- .` immediately; the tree stands clean at `8ecebc6`. No commit, push, branch or forge mutation was made. The receipt block itself is the only edit this session wrote, per the template's persist instruction.
