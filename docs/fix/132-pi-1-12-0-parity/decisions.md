# Decision log — fix/132-pi-1-12-0-parity

Append-only ledger (owner: `skills/unit-lane/SKILL.md` §Inputs). The unit opened
with zero open questions — the pre-spec's `open_question_count: 0` /
`questions: none` line is the one-shot evidence; no `runner needs-input` halt
occurred.

```text
open-questions@1
Unit: 132-pi-1-12-0-parity
Open questions: 0
Pending: none
Route back: none
Continuation: none
Decision: none
```

## Decisions

**D1 — owner decision, 2026-12-28 — package version move deferred (S5/C8).**
Authority: repo version policy (AGENTS.md § Version policy) as applied by the
issue's own checklist item 6, which names the corner and offers either PATCH
(1.11.1) "carrying the re-verification, or defer both into the next real
release". Decided: **defer**. Why: pi shipped MINOR 1.12.0, but this unit
changes no shipped surface (devDeps + CI + docs only), and
`scripts/release.ts` refuses a zero-fragment PATCH/`--auto` by construction —
a 1.11.1 stamp would require burning a changeset fragment or an explicit
forced `--version` on a release with no user-visible delta. MINOR `1.12.x`
stays available for the next real user-facing release line. Revisit trigger:
this unit's return leg (or any later one) landing a shipped surface while the
verified line is pi 1.12.0.

**D2 — lane decision, 2026-12-28 — unit folder name `132-pi-1-12-0-parity`.**
Authority: `runner unit-route 132` → `unknown unit: 132` (no fix-index /
roadmap carrier exists in this clone to map the number), so the lane names the
folder directly and carries the issue number in the name per the fix template
convention (`fix/<issue-number>-<topic>`).

## Consumed-surface cmp receipts (C2 — filled at P2)

Reference receipts from the 2026-12-27 issue-side diff were re-measured at
this unit's own instant; `sha256` below is over each extracted tarball file,
and every `cmp` verdict is `identical` unless a delta is stated.

To be filled by P2 (E-line cites this file; scratch dir is `mktemp -d` under
`/tmp` and is removed at close).
