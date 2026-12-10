# External verify receipts — issue #56

## EXTERNAL VERIFY — 2026-12-03 (full verdict, first receipt for this unit)

```
EXTERNAL VERIFY — base: 5731945 (origin/main) · head: 42c4993 (chore/pi-sdk-1.8.0)
Blockers: 0
Advisories: 3 —
  (1) https://pi.dev/schemas/mcp.schema.json still answers HTTP 404 (re-measured
      2026-12-03 during this verify; theme.schema.json 200). Already on record as F1 /
      D-56-04 — a pi.dev publish gap, documented honestly in both READMEs as pi's
      canonical value. Advisory: upstream documentation state, not change-caused.
  (2) models.dev extras drift persists (family labels, hy4 open_weights/limit.input,
      qwen3.8-max now listed upstream) — re-confirmed by a scratch generate-models run:
      entries 13/13, ids-equal true, capability-equal true, meta-equal-except-fetchedAt
      true. Already on record as F2 / D-56-06. Advisory: provenance-mirror drift only;
      the package consumes none of it. [Closed 2026-12-03: owner folded F2 into this
      unit — catalog regenerated in 1.8.1, mirror-only diff, capability fields
      identical; see the SPEC log and D-56-07 in decisions.md.]
  (3) test-derived observation: pi-ai 1.8.0's new overflow pattern
      /decoded body exceeds \d+ bytes/i would also match a hypothetical NaN gateway
      message containing that exact wording. No known NaN message uses it (the real NaN
      400 "Invalid request. Check your request parameters." does not match — probed
      independently). Upstream-sourced pattern, out-of-domain input, not change-caused.
Sibling sweep: clean — no stale "current verified baseline"/badge-1.7.2 mentions;
  the 1.7.0 AGENTS.md bullet is correctly relabeled "the baseline before 1.8.0";
  supportsMidConvoSystemMessages mentions in AGENTS.md/CHANGELOG/LOGS all state the
  NOT-adopted truth consistently with the code.
Completeness: S1–S8 resolved — C1–C8 all re-run green; obligations O1–O9 all
  verified with validators re-run green here (O9's generator comparison re-run in a
  scratch copy; live tree untouched and left byte-identical).
Spot check: bun test test/pi-ai-1-8-0-contract.test.ts → 12 pass / 0 fail /
  31 expect() → match with the reported O3/O4/O6 output.
Verdict: VERIFIED
```

Verification notes (this receipt):

- Declared validators re-run, observed results: `bun -e` version check →
  `1.8.0 1.8.0 1.8.0 ^1.4.0 ^1.4.0`; `git diff --name-only 5731945 -- src/ scripts/`
  → empty; `bun test` → 630 pass / 0 fail / 3395 expect / 47 files;
  `bun test test/pi-ai-1-8-0-contract.test.ts test/context-overflow-classifier.test.ts`
  → 23 pass / 0 fail; `bun run typecheck` → exit 0; README `$schema` counts → 1/1,
  header parity diff exit 0; `rg supportsMidConvoSystemMessages
  scripts/models.generated.ts` → 0 matches; CHANGELOG `## [1.8.0]`, README
  "verified against pi 1.8.0 / pi-ai 1.8.0" ×2, badges `version-1.8.0-blue` ×2,
  AGENTS.md compat entry ×1 — all as reported.
- Independent probes (writer's tests are not evidence): extracted the installed
  pi-ai 1.8.0 `RETRYABLE_PROVIDER_ERROR_PATTERN` and probed it —
  `upstream_error: upstream SSE stream failed` retryable,
  `provider stopped with: malformed_response` retryable, `^throttling error:`
  anchored (mid-sentence "a throttling error: x" does not match), deterministic NaN
  400 not retryable, issue #2 `Stream ended without finish_reason` retryable: ALL
  QUIET. Overflow pattern probed against the real NaN 400 text: no match.
- Mutation-path discipline: `bun run scripts/generate-models.ts` executes only in a
  `mktemp -d` scratch copy (live `scripts/models.generated.ts` verified byte-identical
  via `git status` — clean). Scratch and probe files removed afterwards.
- `git diff --numstat -- test/` shows only the new contract test (209 additions,
  0 deletions) — no pre-existing case edited (C2).
