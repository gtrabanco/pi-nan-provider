# External verify — issue #63 (reasoning-only stream circuit breaker)

Date: 2026-12-08 (UTC) · base `origin/main` @ `a776e1f` · head `fix/63-reasoning-only-circuit-breaker` @ `94a07bc`
Prior receipts: none for this unit (the LOGS "Next: external verify" lines are
planned steps, not verdicts) → full verdict, once.

```
EXTERNAL VERIFY — base: a776e1fd64e6b6c99a797771b725382b829e20e1 · head: 94a07bc3a61492eb0fe1436f950abe65444e6d4f
Blockers: 2 — each: file:line, reproducer, base-vs-head evidence
  1. src/provider-factory.ts:401 — surviving comment asserts the old truth: "rewrites the terminal message so pi-ai retries it as a retryable error (issue #21)". Reproducer: drive 3 consecutive marker streams through withReasoningOnlyStreamGuard → attempt 3 is isRetryableAssistantError === false (verifier probe P1), so the comment is false for every cut from the 3rd on. Base-vs-head: at a776e1f the single rewrite was always retryable (comment true, base differential base(true×13)); at head the same wiring line describes only attempts 1–2. Smallest action: reword the comment to name REASONING_ONLY_BREAKER_THRESHOLD (comment-only).
  2. src/debug-report.ts:470 and :488 — the sibling recognizer kept the old assumption: both the `transport` ERROR_PATTERN and isReasoningOnlyStreamError key on the phrase "reasoning-only stream guard", which the new breaker message ("Reasoning-only stream repeated at least 3 times for <model> …") does not carry. Reproducer: buildDebugReport over a session whose 3rd+ turn carries the breaker errorMessage → counts.anomalies.reasoningOnlyStream = 1 for 2 guard turns, turns[].error = "other" instead of "transport" (verifier probes P7: classify_breaker "other" vs classify_retryable "transport"; P8: count 1). Base-vs-head: the base guard's only message always matched (test/issue-35-debug-report.test.ts:126 pins transport + count 1); base never emits an unmatched guard message, head emits one by design. Smallest action: extend both regexes to the breaker wording (e.g. `reasoning-only stream (?:guard|repeated)`) or include the phrase in the breaker message, plus one test row.
Advisories: 3 — each: file:line, why advisory
  1. src/reasoning-only-stream-guard.ts:141 (breakerReasoningOnlyMessage) — the model id is interpolated unquoted; probe P6 shows a hypothetical id containing a bare retryable status-code token (e.g. "qwen-500") makes the non-retryable message retryable again. Out-of-domain today: no current NaN chat id contains 429|500|502|503|504|520|524|525 as a bare token, so no realistic input fires it (D-63-03 bounded the printed count, not the id).
  2. src/reasoning-only-stream-guard.ts:22-24 — the rewritten header sentence still states the rewrite "classifies as retryable" unconditionally; the condition (first two cuts) appears only two paragraphs below. Prose, internally qualified.
  3. test/issue-35-debug-report.test.ts:126 — fixture still carries the removed "420 s / 45,000-reasoning-character" message text; it simulates a pre-fix session transcript and still classifies as transport, so it asserts no current output.
Sibling sweep: list — src/provider-factory.ts:401 and src/debug-report.ts:470/:488 are the two surviving old-truth mentions (blockers 1–2). Checked clean: README.md / README.es.md features row and reasoning-only note (both now conditional on the breaker), AGENTS.md #21 bullet (breaker documented), CHANGELOG [1.8.3] entries, src/reasoning-only-stream-guard.ts header, src/mid-convo-system.ts:48 (about splice safety, not retryability), CHANGELOG #21 historical entries and docs/LOGS.md history (describing what shipped then).
Completeness: S1, S3, S4, S6a–S6d, S7a, S7c, S7d, S8, S9 resolved — C1–C11 and obligations O1–O12 all re-ran green here (bun test 742/0/4079/54; typecheck exit 0; new suite 17/108; issue-21 suite 13/33 unchanged; C8/C10 rg and README heading checks; O11 differential 0 structural differences; O12 RED 0 pass/1 fail/1 error with the export SyntaxError on the a776e1f scratch). S2, S5, S7b carry no explicit (Implements: S#) row, but their substance was verified directly (S6d: no config surface, only the exported constant — probe P5 + D-63-01/A-01; S5: process-wide counter — probes P1/P3; S7b: two rewrites, one call shape — cited in the src docstring) — no need silently dropped, no open ids.
Spot check: bun test → match (reported O9: 742 pass / 0 fail / 4079 expect / 54 files; observed at head 94a07bc: identical)
Verdict: NEEDS-DECISION (2)
```

Supporting detail (commands observed at head `94a07bc`):

| command | observed |
| :--- | :--- |
| `bun test` | 742 pass / 0 fail / 4079 expect / 54 files (reported: same) |
| `bun run typecheck` | exit 0 |
| `bun test test/issue-63-reasoning-only-circuit-breaker.test.ts` | 17 pass / 0 fail / 108 expect |
| `bun test test/issue-21-reasoning-only-stream.test.ts` | 13 pass / 0 fail / 33 expect; `git diff a776e1f -- test/issue-21-…` empty |
| `git diff --name-only a776e1f -- test/` | only `test/issue-63-reasoning-only-circuit-breaker.test.ts` |
| `rg -c '…420\|45,000-reasoning-character' src/reasoning-only-stream-guard.ts` | no output (exit 1) |
| C10 checks | version `1.8.3`; no `1.8.4` (exit 1); CHANGELOG [1.8.3] `issues/63` → 1; `#63` → 2/2/2; README heading level sequences equal |
| O11 `diff-guard.mjs` + `diff-guard-compare.mjs` vs `git archive a776e1f` scratch | structural differences: 0; classification only where the breaker trips (base `true×13` → head `true,true,false×11`, etc.) |
| O12 RED on the `a776e1f` scratch + shipped corpus | 0 pass / 1 fail / 1 error — `SyntaxError: Export named 'REASONING_ONLY_BREAKER_THRESHOLD' not found` |
| verifier probes (own, `/tmp` scratch, removed after) | P1 boundary 1/2 retryable, 3+ not, wording + options passthrough; P2 reset by marker-less `length`; P3 iterator-only consumption counts once; P4 both messages non-overflow; P5 threshold 2; P6/P7/P8 as cited above |
