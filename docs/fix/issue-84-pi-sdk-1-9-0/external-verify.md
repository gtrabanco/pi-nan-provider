# EXTERNAL VERIFY — issue #84 (pi 1.9.0 / pi-ai 1.9.0 baseline)

```
EXTERNAL VERIFY — base: 4b0bdfa · head: bee19b7
Blockers: 0
Advisories: 3
  - SPEC.md (C7/O6 validator): rg -q "baseline before 1.9.0" AGENTS.md exits 1 — the relabeled text exists
    (AGENTS.md:762-763, "the baseline before\n1.9.0") but wraps across lines, so the single-line pattern
    fails. Intent (S6) satisfied; validator pattern is line-wrap-brittle.
  - planning-obligations.md O8: the RED-corpus validator (fail with devDeps 1.8.0) cannot be re-run
    read-only without downgrading dependencies; accepted on the recorded receipt (Evidence: 9 pass / 2 fail
    on 1.8.0 → 11 pass / 0 fail on 1.9.0).
  - test/pi-ai-1-9-0-contract.test.ts:110-116: the "limit is not captured" guard tests only the NaN 400
    wording; the byte-identity of utils/overflow.js 1.8.0→1.9.0 (PE-001) is the real guarantee. Advisory only.
Sibling sweep: clean — test/pi-ai-1-8-0-contract.test.ts header cross-references #84 and marks its own
  version pins superseded; AGENTS.md 1.8.0 bullet relabeled; CHANGELOG/READMEs consistent; no surviving
  mention asserts devDeps are still 1.8.0.
Completeness: S0–S7 all resolved (C1–C8 re-run below); obligations O1–O7 validators re-run green, O8 on
  recorded receipt.
Spot check: bun test (full suite) → 811 pass / 0 fail / 4547 expect / 63 file, matches the reported receipt → match.
Independent probes (S3 wording): Google allowance/limit patterns do not capture near-miss NaN messages
  ("Your monthly limit … reached", "reached today's usage allowance"), NaN 429 rate-limit stays retryable,
  520/524 stay retryable and non-overflow — 6/6 pass (scratch, removed).
Validators re-run: package values `1.9.0 1.9.0 1.9.0 ^1.4.0 ^1.4.0` (O1) · git diff src/ scripts/ empty
  (O2) · contract + overflow suites 22 pass / 0 fail (O3/O4) · badge/line/parity (O5) · CHANGELOG/AGENTS
  markers (O6, modulo the wrap advisory) · bun test 811/0, bun run typecheck exit 0 (O7).
Verdict: VERIFIED
```
