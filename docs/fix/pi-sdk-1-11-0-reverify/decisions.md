# Decision log — pi SDK 1.11.0 re-verification

Frozen decisions live in the session receipt (docs/LOGS.md entry) and will move
to this unit's SPEC.md if the release work becomes a full unit. This file holds
the path-protection records the edit gate requires for every protected path the
re-verification touches, in the unit's own shape (`path-protection-records@1`).

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/pi-ai-1-11-0-contract.test.ts, test/decisions.md | P1 | 2026-12-22 | execute-phase | New RED-first contract suite for the pi-ai/pi-coding-agent 1.11.0 re-verification, following the issue #105/#84 precedent: floor pins for both packages at 1.11.0 plus the NaN retry/overflow invariants re-pinned on the new runtime (the new upstream `schema_enforcement_failed` retryable pattern, the deterministic NaN 400 staying non-retryable, the truncated-stream wordings staying retryable, and `utils/overflow.js` — byte-identical 1.10.0→1.11.0 — keeping NaN's classification). It fails its two floor cases on the pre-change 1.10.0 tree and passes after the bump. No pre-existing test is touched, relaxed or replaced by it; the mirrored row in test/decisions.md records the corpus per the repo test-decisions contract (docs first, code second).
```
