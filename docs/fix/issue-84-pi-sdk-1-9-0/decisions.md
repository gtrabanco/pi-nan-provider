# Decisions — issue #84

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes. The frozen decisions live in
`SPEC.md`; this file records the ones taken while applying the issue and the
records for every protected file this unit touches.

## Decision log

`justification | path | phase | date | owner | reason`

justification | package.json | P1 | 2026-12-09 | execute-phase | devDependencies 1.8.0 → 1.9.0 and version 1.8.3 → 1.9.0 (S1/S2); the MINOR bump follows the version policy (pi 1.9.0 line)
justification | bun.lock | P1 | 2026-12-09 | execute-phase | lockfile follows the devDependency bump (transitive pi pins move with it)
justification | test/pi-ai-1-9-0-contract.test.ts | P2 | 2026-12-09 | execute-phase | the S3 corpus: version pins + NaN retry/overflow invariants, written RED-first against 1.8.0
justification | test/pi-ai-1-8-0-contract.test.ts | P2 | 2026-12-09 | execute-phase | its two version pins become floor checks (`>= 1.9.0`); its NaN-facing pins (retry, overflow, mid-conversation transcript) stay untouched because 1.8.0→1.9.0 left every runtime file byte-identical (PE-001)
justification | README.md, README.es.md | P3 | 2026-12-09 | execute-phase | badge `version-1.9.0-blue` + "verified against pi 1.9.0 / pi-ai 1.9.0" (S4); peer range stays `^1.4.0`
justification | CHANGELOG.md | P4 | 2026-12-09 | execute-phase | `## [1.9.0]` entry with the measured tarball findings (S5)
justification | AGENTS.md | P4 | 2026-12-09 | execute-phase | "pi 1.9.0 / pi-ai 1.9.0 compat" entry + relabel of the 1.8.0 bullet as "the baseline before 1.9.0" (S6)
justification | docs/LOGS.md | P4 | 2026-12-09 | execute-phase | session entry for this unit

## Path protection records

`test/pi-ai-1-9-0-contract.test.ts` is a new protected path (`**/*.test.*`),
authored RED-first before the dependency bump; `test/pi-ai-1-8-0-contract.test.ts`
is an existing protected path whose two version pins were re-pointed (the rest of
the suite is byte-untouched).

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/pi-ai-1-9-0-contract.test.ts | P2 | 2026-12-09 | execute-phase | The unit's corpus: S3 (version pins + NaN retry/overflow invariants) is frozen here. Written before the bump; fails 2 cases on the unmodified tree (pi-ai 1.8.0), which is the RED receipt.
justification | test/pi-ai-1-8-0-contract.test.ts | P2 | 2026-12-09 | execute-phase | The 1.8.0→1.9.0 diff left every runtime file this package consumes byte-identical (PE-001), so the suite's NaN-facing pins stay; only the two version pins move to floor checks, with the reason in the header comment.
approval | test/pi-ai-1-9-0-contract.test.ts, test/pi-ai-1-8-0-contract.test.ts | P2 | 2026-12-09 | human-owner | Owner instruction S0 ("Apply to this repository: issue #84") authorizes applying the issue, whose checklist names both files (S3: the new contract test).
```

## Path protection records — 2026-12-09 "arregla todos" correction batch

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/2026-12-09-arregla-todos.test.ts | P6 | 2026-12-09 | execute-phase | Owner instruction "Arregla todos" (2026-12-09): the whole batch is repair, no new feature surface. This new test file IS the frozen-failure corpus for the four open findings (C1–C4); authoring it RED-first is the batch's first act, before any src/docs fix, per the repo's own apply-order (§2 RED before anything).
```
