# Decisions — issue #67

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path changes. The frozen planning lives in `SPEC.md`;
this file records what was decided while applying the issue.

## Path protection records

`test/issue-67-debug-report-indexing.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation. `src/debug-report.ts`
is the issue's single scoped source file (S2).

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-67-debug-report-indexing.test.ts | P1 | 2026-12-09 | execute-phase | The unit's acceptance suite: C1 (indexed terminal-attempt join, duplicate first-wins), C2 (anomaly bucket equivalence), C3 (per-model average equivalence) and the structural rule of S10 (no per-turn `.find`, no per-row `.filter`) are frozen here. Written before the implementation; the structural group fails on the unmodified tree.
approval | test/issue-67-debug-report-indexing.test.ts | P1 | 2026-12-09 | human-owner | Owner instruction S1 ("Apply to this repository: issue #67") authorizes applying the issue, whose acceptance criteria mandate a regression test for the new shape.
justification | src/debug-report.ts | P1 | 2026-12-09 | execute-phase | The file the issue scopes (S2): `buildDebugReport` joins and `renderDebugReport` aggregation.
approval | src/debug-report.ts | P1 | 2026-12-09 | human-owner | Same S1 authorization; the issue names this file as its whole scope.
```

## D-67-01 — First duplicate wins, because that is what the removed scan returned

`Array#find` returns the first match in `attemptsOnly` order, so the index is
built in that order and a repeated `(request_id, attempt_n)` never overwrites
the first entry. A plain `Map#set` would silently prefer the last duplicate —
an output change nobody asked for (S9). The duplicate is not expected from the
tap (the tuple is the logical request's attempt identity, PE-004), so this is a
guard against a corrupted sidecar, pinned by the duplicate-key test instead of
being left to luck.

## D-67-02 — `findTerminalAttempt` stays a scan

S6 keeps it: the failed-request correlation is model + the turn's own span plus
pi-ai's 60 s retry delay (PE-003), not an id. It runs only inside the
`if (errorClass)` branch, so indexing it would buy nothing and would replace a
span correlation with an identity one — a behaviour change outside this issue.
The test pins the call shape so the refactor cannot drift into it.

## D-67-03 — The anomaly bucket is still read per row

S10 forbids the per-row *scan*. Grouping the window-filtered anomalies once by
`model` + `date` and mapping each row's own bucket keeps the old per-row
`{kind, detected_at}` object shape (fresh objects, file order) while removing
the O(rows × anomalies) walk. Reusing the bucket array object itself would
share mutable state across rows; the map step avoids that.

## D-67-04 — Timing is evidence, not a suite assertion

S13 asks for an optional timing note. A wall-clock threshold in `bun test`
would be flaky on a shared host (the suite budget is already measured by hand
in AGENTS.md), so the before/after is measured on a synthetic window built from
this unit's fixture, base archive vs change, and recorded in `## Evidence`.

## D-67-05 — No version bump: the change rides in the unreleased 1.8.3

S12 and AGENTS.md ask for a PATCH bump, and the first pass of this unit cut
1.8.4. The owner superseded that (S14, 2026-12-09): "This changes must be part
of version 1.8.3 which haven't been released yet". `package.json` therefore
stays `1.8.3`, both README badges stay `1.8.3` (repo rule: badge ==
`package.json/version`), and the existing `## [1.8.3]` section — still
unpublished, npm serves 1.8.2 — gains this issue's bullet under `### Changed`.
No `## [1.8.4]` section exists. Same disposition as issues #63/#65/#66/#77.
