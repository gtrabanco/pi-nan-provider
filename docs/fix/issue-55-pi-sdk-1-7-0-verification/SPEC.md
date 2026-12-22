# Issue #55 — pi 1.7.0 realign: verify every claim, repair only what is missing

https://github.com/gtrabanco/pi-nan-provider/issues/55

PR #55 (`chore/pi-sdk-1.7.0`) carries five commits that realign this package with
pi 1.7.0 / pi-ai 1.7.0, add the canonical image `size`/`aspectRatio` options and
give the attribution header a package-owned opt-out. It shipped without the
workflow's planning ledgers (`docs/fix/issue-54-pi-sdk-1-7-0/` held only
`decisions.md`), so nothing had checked the PR's own claims against the code.

This unit is that check, run inline: **verify first, then implement only what is
actually missing, idempotently.** It is not a re-implementation of #54 — code
that already behaves correctly is left byte-identical, and the one defect it
found (a range test standing in for a grid test) is repaired together with the
test that had been passing for the wrong reason.

## Verbatim request (frozen)

- **S1**: "Check if all stuff is implemented, if none, do it but idempotency"
  (the live instruction, answering the continuation question with
  "custom: …"; applied to the repository as the earlier prompt's
  "Apply to this repository: issue #55").
- **S2** (issue #55 body, the claims to verify): "`chore(deps)`: devDependencies
  1.6.0 → 1.7.0; package `1.6.4` → `1.7.0` (MINOR tracks the pi release line).
  Peer range stays `^1.4.0`"; "`feat(images)`: `size` and `aspectRatio` reach
  NaN. `size` is validated against NaN's published envelope (`WIDTHxHEIGHT`,
  sides divisible by 16 and 256–1536, ratio 1:3–3:1, `auto` allowed) and
  `aspectRatio` resolves through a fixed table (`1:1`, `16:9`, `9:16`, `4:3`,
  `3:4`, `3:2`, `2:3`) to the largest exact canvas. Precedence `size` >
  `aspectRatio` > `metadata.size`. Unusable values fail locally with the rule
  they broke".

## Acceptance criteria

| id  | S#     | Criterion                                                                                                                                                                                                                                                                                                                                                                      | Check                                                                                                                                                                                                               |
| :-- | :----- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | S1     | Nothing already correct is rewritten: `src/attribution.ts`, `src/index.ts`, `src/provider-factory.ts`, `src/cache-anomaly.ts`, `src/http-attempts.ts`, the catalog and `package.json` stay byte-identical to `07e8382` apart from the version bump, and inside `src/` only the one repair in C2 moves. The READMEs and CHANGELOG DO move — C6/C8 make them part of the change. | `git diff --stat 07e8382 -- src/attribution.ts src/index.ts src/provider-factory.ts src/cache-anomaly.ts src/http-attempts.ts scripts/` prints nothing; `git diff --stat 07e8382 -- src/` shows `images.ts` only    |
| C2  | S1, S2 | The grid rule is the documented one: a side that is a multiple of 16 inside 256–1536 is accepted (`1024x1008` = 63 × 16), and a size that breaks the range or the grid says so with the rule it broke.                                                                                                                                                                         | `bun test test/nan-images.test.ts` exits 0                                                                                                                                                                          |
| C3  | S1, S2 | No image test passes for the wrong reason: the "not divisible by 16" sample is off the grid (`768x772`), and the positive on-grid case is pinned.                                                                                                                                                                                                                              | `bun test test/nan-images.test.ts` exits 0; `rg -c '1024x1008' test/nan-images.test.ts` prints `1`                                                                                                                  |
| C4  | S2     | Every supported ratio still resolves to the same canvas it did at `07e8382`, and every documented rejection still rejects — `aspectRatio` behaviour is untouched.                                                                                                                                                                                                              | differential probe over 10 ratios prints `diffs: 0`                                                                                                                                                                 |
| C5  | S1, S2 | The 1.7.0 wire claims are pinned, not asserted: `supportsDeveloperRole: false` for every catalog model and no `strict` schema reaches NaN on pi-ai 1.7.                                                                                                                                                                                                                        | `bun test test/pi-ai-1-7-0-contract.test.ts` exits 0                                                                                                                                                                |
| C6  | S1, S2 | An absent `maxTokens` sends no budget field, so the catalog's 1,048,576 ceiling never rides along uninvited; documented with the path that makes the README's clamp claim true.                                                                                                                                                                                                | `bun test test/pi-ai-1-7-0-contract.test.ts` exits 0                                                                                                                                                                |
| C7  | S1, S3 | A failed attempt with empty headers does not clear a captured `cf-ray`, and a terminal response without one still joins as null.                                                                                                                                                                                                                                               | `bun test test/issue-35-cache-anomaly-capture.test.ts` exits 0                                                                                                                                                      |
| C8  | S1     | The realign's own gates stay green with no pre-existing test skipped, relaxed or deleted; the suite delta (606 → 613 cases) is exactly the added cases, and the single substitution (`1024x3072` → `768x772`) is the case that was passing for the wrong reason.                                                                                                               | `bun test` exits 0; `bun run typecheck` exits 0; `git diff 07e8382 --numstat -- test/` reports exactly one deletion in `test/nan-images.test.ts` (the retired `1024x3072` sample) and nothing removed anywhere else |

**S3** (supporting evidence for C7, quoted from `src/cache-anomaly.ts`): the
wrapper "overwrites its `cf-ray` with each reported response: the last one is the
response that actually streamed" — the comment the new case pins.

## Scope notes

- **The absent ledgers are not retro-fitted** (D-55-01): this unit's ledgers are
  authored at `07e8382`+, after the code they describe, and every row says so.
  Presenting a post-hoc ledger as pre-execution would be the defect the workflow
  exists to prevent.
- **The 606 → 613 delta is the whole change** (D-55-02): 7 new cases, one
  restructured case repaired to test what its name says. No base test lost.
- **The defect repaired is behavioural, not cosmetic** (D-55-03): the old test
  rejected `1024x1008`, a size NaN accepts by its own published rule, and the
  message it produced named a rule that was not the one broken.

## Log

- 2026-11-28 — Unit opened on `chore/pi-sdk-1.7.0` at `07e8382` (clean tree,
  PR #55 open). Intent resolved from the owner's answer: verify, implement only
  what is missing, idempotently.
- 2026-11-28 — Verification pass: 12 independent probes (NaN OpenAPI envelope,
  ratio table, size matrix, base-vs-head request bodies, attribution gate
  matrix, `cf-ray` assignment, pi-ai 1.7 `maxTokens` path, README heading and
  badge parity). Nine findings, one of them a defect (grid test), three claims
  unpinned, five doc/state gaps — ledgered as O1–O8.
- 2026-11-28 — P1: `validateNanImageSize` grid/range split; the image suite's
  mis-specified sample repaired and two positive cases added.
- 2026-11-28 — P2: claim pins in `test/pi-ai-1-7-0-contract.test.ts` (4: `system`
  role, no `strict`, no budget field) and one in
  `test/issue-35-cache-anomaly-capture.test.ts`.
- 2026-11-28 — P3: docs. CHANGELOG 1.7.1 (the repaired validation is user-facing),
  both READMEs' `size` sentence, `AGENTS.md` verified-facts note, `docs/LOGS.md`.
- 2026-11-28 — P4: gates (`bun test` → 613 pass / 0 fail / 3352 expect / 46 files,
  `bun run typecheck` → exit 0) and the differential against `07e8382`.
- 2026-11-28 — Correction batch opened (owner: triage the verify receipts'
  5 advisories). Triage: A1 fix, A4 record correction, A2/A3/A5 dated
  dispositions (D-55-08). Ledgers O9–O11 and PE-011 cut before any edit.
- 2026-11-28 — P1 (batch): RED cases reproduced the `TypeError` defect in all
  three non-string probes, then `validateNanImageSize` and
  `nanImageSizeForAspectRatio` were guarded (`sizeRuleError`/`gotLabel`) so
  every unusable value names the rule it broke; resolver tiers untouched.
- 2026-11-28 — P2 (batch): while verifying A4 against the pinned runtime, the
  entry-point truth emerged (`streamSimple` runs `buildBaseOptions` → always
  a clamped budget; only bare `stream()` leaves it off): contract suite
  retitled + comment corrected + new `streamSimple` pin; AGENTS bullet
  corrected; PE-008/D-55-04 annotated as superseded.
- 2026-11-28 — P3 (batch): 1.7.2 release (package.json, badges ÷2, CHANGELOG
  [1.7.2]; [1.7.1] note sharpened to name the bare-stream entry).
- 2026-11-28 — P4 (batch): gates — `bun test` → 618 pass / 0 fail / 3364
  expect / 46 files, `bun run typecheck` → exit 0; parity + badge checks
  green; the stale AGENTS claim gone (`rg` exit 1).

## Evidence

| date               | work                    | proof                                                                                                                                                                                                                                                                                                                                                                                        | checks |
| :----------------- | :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-11-28         | baseline (pre-change)   | `bun test` → 606 pass / 0 fail / 3323 expect / 46 files at `07e8382`; `bun run typecheck` → exit 0                                                                                                                                                                                                                                                                                           | ok     |
| 2026-11-28         | O1, O2 RED              | `bun test test/nan-images.test.ts` on `07e8382` + the new cases → `1024x1008` refused with "divisible by 16", `768x772` accepted silently (no case covered it), `128x128`/`1600x1024` blamed on the grid                                                                                                                                                                                     | ok     |
| 2026-11-28         | O1, O2                  | `bun test test/nan-images.test.ts` → 36 pass / 0 fail / 107 expect (on-grid acceptance, three grid rejections, range rejections naming the range, `auto`, both endpoints, precedence, unsupported ratio)                                                                                                                                                                                     | ok     |
| 2026-11-28         | O1, O2 matrix           | `validateNanImageSize` at `07e8382` vs the change over 20 values: no verdict flips; 7 messages become precise (`1000x1000` and `768x772` → "divisible by 16"; `1024x3072`, `1600x1024`, `128x128`, `0x0`, `16x9` → "between 256 and 1536")                                                                                                                                                   | ok     |
| 2026-11-28         | O3                      | `git diff --stat 07e8382 -- src/attribution.ts src/index.ts src/provider-factory.ts src/cache-anomaly.ts src/http-attempts.ts scripts/` → no output; `git diff --name-only 07e8382 -- src/` → `src/images.ts`                                                                                                                                                                                | ok     |
| 2026-11-28         | O4                      | differential over 14 ratios (`1:1` … `2:3`, `32:18`, `1/1`, `2:1`, `21:9`, `0:1`, `16:0`, empty) against a `07e8382` worktree → `diffs: 0`                                                                                                                                                                                                                                                   | ok     |
| 2026-11-28         | O5                      | `bun test test/pi-ai-1-7-0-contract.test.ts` → 7 pass / 0 fail / 30 expect (per-attempt `onResponse`, legacy signature, `system` role, no `strict`, no budget field for `kimi-k3.1-pro`)                                                                                                                                                                                                     | ok     |
| 2026-11-28         | O6                      | `bun test test/issue-35-cache-anomaly-capture.test.ts` → 16 pass / 0 fail / 38 expect (empty-header attempt keeps the ray; terminal response without a ray joins as `null`)                                                                                                                                                                                                                  | ok     |
| 2026-11-28         | O7                      | `bun test` → 613 pass / 0 fail / 3352 expect / 46 files; `bun run typecheck` → exit 0; `git diff 07e8382 --numstat -- test/` → `28/0`, `38/1`, `78/0` (the single deletion is the retired `1024x3072` sample)                                                                                                                                                                                | ok     |
| 2026-11-28         | O7 differential (suite) | `07e8382` worktree copy (node_modules symlinked) → 606 pass / 0 fail / 3323 expect / 46 files; head → 613 / 0 / 3352 — delta is exactly the 7 added cases                                                                                                                                                                                                                                    | ok     |
| 2026-11-28         | O8                      | `rg -q "1024x1008" README.md README.es.md && rg -q "1.7.1" CHANGELOG.md package.json && diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c "^#{2,4} " README*.md` → 25 each; badges `version-1.7.1-blue` ×2                                                                                                                                               | ok     |
| 2026-11-28         | docs surface            | CHANGELOG `## [1.7.1]` present; `package.json` 1.7.1; AGENTS.md records the grid rule and the pi-ai 1.7 `maxTokens` path; `docs/LOGS.md` session entry appended (no `.agentic-workflow/` in this repo, PE-003)                                                                                                                                                                               | ok     |
| 2026-11-28 (batch) | O9                      | `bun test test/nan-images.test.ts` → 40 pass / 0 fail / 115 expect (number/null into both validators raise the rule messages; the resolver still degrades non-string tiers to undefined) — the RED run first showed 3 failures with `value.trim is not a function`, then green after the guard                                                                                               | ok     |
| 2026-11-28 (batch) | O11                     | differential matrix (19 size values, 15 ratios, 7 resolver shapes) through the real module on both trees → 0 diffs, non-string resolver rows included                                                                                                                                                                                                                                        | ok     |
| 2026-11-28 (batch) | O10                     | `bun test test/pi-ai-1-7-0-contract.test.ts` → 8 pass / 0 fail / 34 expect: bare-`stream()` pin unchanged (no budget field) + the new `streamSimple` pin (budget number, > 0, ≤ 1,048,576, clamped from the catalog ceiling); `rg -q 'which that adapter does not use' AGENTS.md` → exit 1; README EN/ES clamp sentence re-verified true (streamSimple + buildBaseOptions) and NOT rewritten | ok     |
| 2026-11-28 (batch) | release                 | `bun test` → 618 pass / 0 fail / 3364 expect / 46 files; `bun run typecheck` → exit 0; parity validator exit 0; badges `version-1.7.2-blue` ×2; `package.json` 1.7.2; CHANGELOG `[1.7.2]` on top of the sharpened `[1.7.1]`                                                                                                                                                                  | ok     |
