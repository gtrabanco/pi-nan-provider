# Decisions — 138-pi-provider-core-import-sweep

Recorded per the unit's obligations; the log carries revisions.

path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/repo-layout-sweep.test.ts | P1 | 2026-12-29 | execute-phase | The unit's S3 requires a NEW sweep suite `test/repo-layout-sweep.test.ts` with one existence/import assertion per retirement row r1–r17 (RED-first on main, green row-by-row as P2–P5 land). The file does not exist at main; path protection flags every new test file, and the unit doc's `## Applicable tests` names this exact path as a P1 deliverable.
