# External verify — issue #64 (per-turn serialization tax)

Date: **2026-12-07** (UTC) · verifier run: read-only (no edit, commit, branch or
forge mutation; scratch trees under `mktemp -d`, removed after).

```text
EXTERNAL VERIFY — base: 3490590 · head: 1dda432
Blockers: 1 —
  docs/fix/issue-64-per-turn-serialization/bench-issue64.ts:17 (with tsconfig.json, which declares no "exclude") ·
    reproducer: `bun run typecheck` in the head working tree → exit 1, 7 errors, all in that file
    (TS2307 ×5 for `./src/*.ts`, TS2339:123, TS2504:158); it is the declared gate of C7 / S14 / O9.
    base-vs-head: `git archive origin/main` scratch → `bun run typecheck` exit 0;
    `git archive HEAD` scratch (committed bytes only) → exit 0;
    head working tree (unit harness present) → exit 1. The unit's own benchmark harness is the only cause;
    the shipped diff is green. Smallest action: exclude `docs` from the typecheck
    (`tsconfig.json` → `"exclude": ["node_modules", "docs"]`) or move the harness out of tsc's sweep,
    then re-run `bun run typecheck` and correct the O9/C7 receipt — /aw-local-apply owns the correction.
Advisories: 4 —
  1. docs/fix/issue-64-per-turn-serialization/bench-issue64.ts (O10 / S3 / C8): the recorded absolutes
     (562k 185.6→46.9 ms, 9.63→2.00 MB) did not reproduce on this run — measured 98.13→13.31 ms median and
     6.60→1.88 MB cold RSS (562k), 60.45→7.74 ms and 2.75→0.75 MB (200k). Direction and magnitude class hold;
     the figures are load/JIT-dependent, the delta is the claim. Advisory, not a blocker: O10's validator only
     requires both turn sizes with CPU and allocation printed and the delta recorded, and it re-runs green.
  2. src/http-attempts.ts:499-512 and src/cache-anomaly.ts:250-256: the early exits keep the FIRST
     `id`/`created`/`finish_reason` seen (base overwrote with the last), and an `error` chunk arriving after a
     captured `finish_reason` is no longer read. Unrealistic ordering for the OpenAI-completions SSE this
     package consumes (one finish chunk, error chunks without `choices`), so no realistic reproducer → advisory.
  3. src/context-overflow-classifier.ts:141-151: the memo invalidates on message count only; a same-count
     in-place transcript mutation would read a stale estimate. Already recorded by the unit as PE-014 (unknown,
     owner pi maintainers) with this mitigation → advisory, not new.
  4. The unit dir (SPEC, ledgers, this receipt) is gitignored (`.gitignore:37` `docs/`), so it is not in the
     commit — same convention as the 11 other unit dirs; the receipt stays local. Pre-existing at base → advisory.
Sibling sweep: clean — `rg "TextEncoder|hash(es|ing|ed)? (the )?payload|SHA-256 on every|payload fingerprint|payloadSha"`
  outside node_modules finds only the new text describing the change (CHANGELOG [1.8.3], the AGENTS.md #64 bullet,
  the rewritten src/http-attempts.ts header, the new test's header) or the new test file; no surviving mention
  asserts the old truth as current. Checked specifically and still TRUE: src/mid-convo-system.ts:254-258
  ("tools and prompt travel inside the leading system message … the messages array is the whole request") —
  pi normalizes before our wrappers (pi-coding-agent dist/core/model-runtime.js:498,509 → normalizeContext;
  pi-ai dist/utils/transcript.js:23-27 returns `{ messages }`), so the guard's number is unchanged from base.
Completeness: S1-S13, S15, S16, S17 resolved (validators re-run here: issue-64 suite 13 pass/0 fail/65 expect;
  the six C5 suites 86/0/343; C6 scope greps exit as recorded; C9 version 1.8.3, two `version-1.8.3-blue`,
  heading parity exit 0, one `## [1.8.3]`; S17 no file overlap with PR #62; benchmark direction re-run) ·
  open ids: S14 (its `bun run typecheck` half fails — the blocker above) ·
  obligations: O1-O8, O10, O11 reproduced green here; O9 partially reproduced (`bun test` ✓, test-file list ✓,
  `bun run typecheck` ✗).
Spot check: bun test → 674 pass / 0 fail / 3782 expect / 50 files → match (SPEC `## Evidence` O9, verbatim)
Verdict: NEEDS-DECISION (1)
```

## What was run (command → observed)

| command                                                                                      | observed                                                                                                     |
| :------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `bun test`                                                                                   | 674 pass / 0 fail / 3782 expect / 50 files — matches O9                                                      |
| `bun run typecheck`                                                                          | **exit 1**, 7 errors, all in `bench-issue64.ts` — does not match O9/C7                                       |
| `bun test test/issue-64-per-turn-serialization.test.ts`                                      | 13 pass / 0 fail / 65 expect — matches O1–O6                                                                 |
| same suite with `src/` reverted to `origin/main` (scratch)                                   | **2 pass / 11 fail / 43 expect** — matches the RED-corpus row                                                |
| six C5 suites                                                                                | 86 pass / 0 fail / 343 expect — matches O7                                                                   |
| `git diff --stat -- src/provider-factory.ts src/openai-compat-sanitizer.ts`                  | no output (exit 0) — matches O8                                                                              |
| `git diff --name-only -- src/`                                                               | `cache-anomaly.ts`, `context-overflow-classifier.ts`, `http-attempts.ts`, `mid-convo-system.ts` — matches O8 |
| `rg -c "process\.env\." src/{cache-anomaly,http-attempts,context-overflow-classifier}.ts`    | no output, exit 1 — matches O8                                                                               |
| `bun -e '…version…'` / `rg -o "version-…-blue"` / heading `diff` / `rg -c "^## \[1\.8\.3\]"` | `1.8.3` / two `1.8.3-blue` / exit 0 / `1` — matches O11                                                      |
| `git diff --name-only origin/main…HEAD -- test/`                                             | only `test/issue-64-per-turn-serialization.test.ts` — matches O9                                             |
| own probe `/tmp/probe64.ts` (base vs head, identical script)                                 | see below                                                                                                    |

## Independent probe (verifier-written, base vs head, identical script)

| claim                                                                           | base `3490590`                   | head `1dda432`                                                                      |
| :------------------------------------------------------------------------------ | :------------------------------- | :---------------------------------------------------------------------------------- |
| S4/S10 payload `JSON.stringify` — after 2 clean turns                           | 2                                | **0**                                                                               |
| S4/S10 payload `JSON.stringify` — total over 6 turns (2 duplicates)             | 6                                | **4** (only the two detections)                                                     |
| S4/S10 anomaly records (fields, `payload_match`, both `payload_sha256`)         | 2 records                        | **byte-identical** to base                                                          |
| S5/S11 `TextEncoder` constructions per request                                  | 1                                | **0**                                                                               |
| S5/S11 `payload_bytes` (multibyte payload)                                      | 171 = utf8 bytes                 | **171 = utf8 bytes** (string length 107)                                            |
| S6/S12 context serializations — success turn                                    | 1                                | **0**                                                                               |
| S6/S12 context serializations — generic-400 turn through classifier + #58 guard | 2                                | **1** (both read the same memoized number)                                          |
| S7/S13 anomaly-capture chunk reads over 3 chunks                                | id 9 / created 3 (every chunk)   | **id 3 / created 1** (first chunk only)                                             |
| S7/S13 attempt-tap chunk reads over 3 chunks                                    | id/created/choices/error 3/3/3/3 | **1/1/1/1**                                                                         |
| S7/S13 caller hook still receives every chunk                                   | 3/3 and 2/2                      | **3/3 and 2/2** (chaining intact)                                                   |
| S7 gateway `error` chunk fields recorded                                        | `server_error`/`upstream`        | **identical**                                                                       |
| S13 late `nan_truncation` marker after both taps captured                       | rewritten                        | **rewritten** (`stopReason: "error"`); the taps read it 0 times, the guard reads it |
| S8 response rows (`response_id`, `created`, `finish_reason`, `status`)          | —                                | **identical to base**                                                               |

Benchmark re-run (O10 validator, both trees, harness copied into `mktemp -d` roots only):
`562k-token turn … base median 98.13 ms / 6.60 MB` vs `head 13.31 ms / 1.88 MB`;
`200k-token turn … base 60.45 ms / 2.75 MB` vs `head 7.74 ms / 0.75 MB` — base > head on both sizes.

## Contract-text qualifier check

No binding sentence was removed or rewritten. `AGENTS.md` and `CHANGELOG.md` are additions only; the only
rewritten lines are the two README version badges (`1.8.2` → `1.8.3`). In `src/`, the two rewritten comment
blocks keep every qualifier of the rules they document: `classifyContextOverflowError` still reads
"when — and only when", and its 400/524 conditions are the same conjunctions re-nested for laziness
(`isGenericNanBadRequest && hasValidWindow && isFinite(estimate) && estimate > window`; same for 524 vs the
200,000 ceiling). No conditional became absolute or the reverse.

Corrections belong to `/aw-local-apply` (one batch → one blockers-only recheck).

---

## Triage notes (2026-12-07, `/triage-issue` pass over this receipt + session finding N1)

Every line re-verified against the tree at `fe35f72` before the verdict (receipt rule 1:
evidence, never authority). No criteria catalogue in this project
(`docs/workflow/VERIFICATION_CRITERIA.md` absent) → `Criteria: workflow-generic` on every verdict.

- ↳ triaged 2026-12-07: **wontfix (obsolete)** — B1 (typecheck blocker). Re-verified:
  `bun run typecheck` → exit 0 at `fe35f72`; the fix (`tsconfig.json` `"exclude"`) shipped in
  `fe35f72` and is pushed. No issue opened (already-fixed rule).
- ↳ triaged 2026-12-07: **wontfix (bounded)** — A1 (benchmark absolutes). The recorded figures
  were a dated measurement (2026-12-07, medians of 8 warm turns); a re-run under different load
  gives different absolutes while the delta (the claim O10's validator checks) reproduces.
  "Fixing" the row would mean editing a measurement — fabricating evidence. No issue.
- ↳ triaged 2026-12-07: **wontfix (no reproducer)** — A2 (first-vs-last capture; error chunk
  after `finish_reason`). Re-verified against pi-ai 1.8.0: `finish_reason` is terminal
  (`dist/api/openai-completions.js:307-315`, stream-end check `:431`), `id`/`created` repeat on
  every chunk of one stream, and a gateway `error` chunk carries no `choices` — no realistic NaN
  input reaches the divergent path. Receipt rule 1: reproduces nothing → wontfix, failed check
  named above. No issue.
- ↳ triaged 2026-12-07: **wontfix (no reproducer, owner recorded)** — A3 (memo invalidation by
  message count). Re-verified: pi builds a fresh context per call
  (`pi-coding-agent dist/core/model-runtime.js:498,509` → `normalizeContext`), so the WeakMap key
  is per-request; the same-count-mutation scenario is PE-014 (`unknown`, owner: pi maintainers)
  with this mitigation already the recorded design (D-64-03). No issue.
- ↳ triaged 2026-12-07: **postpone (decision-required)** — A4 (unit dirs gitignored). Reproduces
  (`git check-ignore` → ignored; 13 unit dirs, all local-only) but it is a base-present repo-wide
  convention, not a change-caused defect. The disposition (track `docs/fix/` unit docs in git vs
  keep the ignore) is the owner's product judgment — presented, not acted on. No issue opened
  pending that decision.
- ↳ triaged 2026-12-07: **fix-now, low severity** — N1 (AGENTS.md checklist parity command
  compares translated heading text; fails at base and head). Issue **#72** opened
  (https://github.com/gtrabanco/pi-nan-provider/issues/72) with `## Surfaces`
  (`batch-scheduler --infer-surfaces 72` → `surface-unknown`), dated verdict comment posted,
  no urgency label (non-high), `needs-triage` not present (nothing to remove), fix-index entry
  n/a (repo has no fix index). Route: `/unit-lane --fix 72`.
- P1 (verdict `NEEDS-DECISION` pending owner recheck) is the receipt's own state, not a finding:
  B1 is fixed, so the owner's blockers-only recheck is the open step.
