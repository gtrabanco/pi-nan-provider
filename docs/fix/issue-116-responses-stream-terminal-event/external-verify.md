# EXTERNAL VERIFY — issue #116 (branch fix/116-responses-stream-terminal-event)

```
EXTERNAL VERIFY — base: ab196a5 · head: d51d8e0
Blockers: 0
Advisories: 2
Known: 0
Sibling sweep: clean
Completeness: S1, S2, S3, S4 resolved (O1–O11 verified)
Spot check: bun test test/issue-116-responses-stream-terminal-event.test.ts on a git-archive ab196a5 copy in mktemp → RED for the requested groups (match, with one group-count drift vs the receipt)
Verdict: VERIFIED
```

2026-12-18 — Read-only verification session; this file is the only tree addition (uncommitted).

## Command: observed result (all run by this session)

- `bun test` → **1183 pass / 0 fail / 7659 expect / 79 files**, exit 0 — matches SPEC O8 exactly.
- `bun run typecheck` → exit 0 (130 files) — matches.
- `bun test test/issue-116-responses-stream-terminal-event.test.ts` at HEAD → **16 pass / 0 fail / 129 expect**.
- Unit suite: `bun test test/issue-103-nan-report-feedback.test.ts test/issue-44-nan-debug-interval.test.ts test/issue-35-debug-report.test.ts test/issue-49-debug-report.test.ts` → **54 pass / 0 fail** (error_summary exact shape, feedback schema intact).
- `bun test test/release-changesets.test.ts` → 26 pass / 0 fail.
- `diff <(rg -o '^#{2,4} ' README.md) <(rg -o '^#{2,4} ' README.es.md)` → empty (C6).
- `rg responses_stream_without_terminal_event README.md README.es.md AGENTS.md` → present in all three with issue #116 links; README version badge 1.10.6 == package.json.
- `git diff ab196a5 -- package.json` → empty (C6/O7); `.changesets/2026-12-17-fix-5e42e319.md` carries `type: fix, issue: 116`.
- pi-ai mechanism re-checked against the installed 1.10.0: `RETRYABLE_PROVIDER_ERROR_PATTERN` contains `stream ended before a terminal response event` (`dist/utils/retry.js:122`) and `isRetryableAssistantError` tests `NON_RETRYABLE_PROVIDER_LIMIT_ERROR_PATTERN` (contains `"billing"`, line 18) FIRST — D-116-02's design is real and load-bearing.
- Own probes (not the shipped suite):
  - P1: the shipped breaker-message shape is `isRetryableAssistantError === false` and `isContextOverflow === false` even with colliding `cf-ray=500`/`429`/`duration_ms=524` metadata; the raw pi-ai phrase alone stays retryable. PASS.
  - P2: through the real guard wrapper, default threshold 2 trips exactly on the 3rd consecutive cut (attempts 1–2 keep the original retryable text), threshold 0 never trips across 4 cuts, and a model change resets the counter (BLOCKER-stability check clean: verified via the suite's reset/model-change groups + wrapper-level probe). PASS.
  - P3: `classifyErrorSubtype` → null for proxy-timeout and reasoning-only messages, the new subtype for both raw pi-ai and breaker texts; `classifyErrorMessage` stays `transport`. PASS.

## Blockers

None. No change-caused defect reproduced on realistic input.

## Advisories

1. **Base-RED rerun drift (note, not a defect).** Redo on a `git archive ab196a5` scratch copy: `6 pass / 10 fail / 82 expect` vs the receipt's `6 pass / 9 fail / 73 expect`. The failing groups are the same requested ones (breaker threshold/metadata, non-retryable safety, shared counter, debug subtype, feedback, provider wiring); the count difference is environment-dependent abort points in the RED corpus, not a behavior divergence — the RED property (corpus fails on the unmodified tree for the missing behavior, passes at HEAD) reproduces.
2. **`errors.jsonl` status/cf_ray/attempt_n cells change from null to real values for response-row failures** (`src/debug-report.ts:1173`, `terminal = terminalAttempt` instead of `terminalForError`). This is an existing-output change, but it is documented (D-116-04), directed at S4's diagnostic goal, additive for the new subtype, and pinned by the shipped suite + neighboring suites; a response-row failure's `error` stays `transport`. Advisory because the output that changed was previously null (information-producing change), not a truth flip.

## Notes for the next run

- This is unit `docs/fix/issue-116-responses-stream-terminal-event` (branch `fix/116-responses-stream-terminal-event`, unmerged at HEAD `d51d8e0`). A future run after corrections should be a **delta verdict** against this receipt.
- `runner unit-doc validate` refuses this SPEC (canary validates the `docs/features` template, D-116-06) — the refusal is a template mismatch, re-verified empty-output here; it does not gate the verdict.
