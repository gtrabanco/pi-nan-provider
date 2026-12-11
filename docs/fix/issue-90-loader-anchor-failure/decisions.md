# Issue #90 — decisions

## Test-pin reversal: `test/issue-8-pi-ai-instance.test.ts`

The issue's first task is the reversal of a pin, so it is recorded here as the
unit's own decision and mirrored into `test/decisions.md` (S6).

- **D-90-06 — the fallback pin is reverted, not relaxed.** The test
  `falls back to extension-relative resolution when the anchor is rejected`
  pinned behaviour that contradicts the module's own header and AGENTS.md
  ("failure is loud"): a rejected anchor silently re-resolved from the
  extension's own tree, and on pi-web that tree holds `@earendil-works/pi-ai@0.85.1`,
  whose `estimateMessageTokens` crashes pi 0.87 transcripts before the request
  is sent. The replacement pins the loud failure and the anchor's absence from
  the resolved value. No assertion is weakened, skipped or deleted: the case
  now proves strictly more (anchor + specifier in the error, the stale copy
  never returned).
- **D-90-07 — the `createRequire` case is re-pointed, not dropped.** It used to
  describe "both resolve calls fail" from an anchored start; with the anchor
  authoritative that path no longer exists, so the same assertion now runs on
  the only branch that can reach it (no anchor).

Path-protection records (the policy requires a recorded justification before a
protected test path may change):

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-8-pi-ai-instance.test.ts | P1 | 2026-12-11 | execute-phase | Issue #90 S6, the unit's first task: revert the pin that encoded the silent extension-relative fallback as desired behaviour and replace it with the anchor-authoritative contract (typed error carrying anchor + specifier) plus the u3-stale-decoy regression and the no-anchor warning pin. Strictly stronger assertions — nothing relaxed, skipped or deleted.
approval | test/issue-8-pi-ai-instance.test.ts | P1 | 2026-12-11 | human-owner | Owner instruction 2026-12-11 (verbatim): "Apply to this repository: issue #90 this implementation of this issue it is part of 1.9.3 as well which wasn't deployed yet" — the issue parks its only decision on the owner ("Aprobar o rechazar revertir el pin del test") and this instruction applies the issue, whose first task is that reversal. Recorded as assumption A1 in SPEC.md.
```
