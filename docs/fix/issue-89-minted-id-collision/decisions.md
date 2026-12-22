# Decisions — fix/issue-89-minted-id-collision

Decision log for this unit. The frozen decisions live in the unit doc's
`## Log`; this file carries the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes, plus the decisions behind
post-freeze corrections.

## Decision log

| ID      | Decision                                                                                                                                                                                                                                                                                                          | Alternatives considered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Rationale                                                                                                                              |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| D-89-05 | Fold the PR #95 external-verify receipt's advisories as one correction batch (owner S9, 2026-12-10): A1 (result-echoed real ids still collide) becomes the walk-order adoption-collision rule (D-89-04) with a red-first echo group; A2 (the dangling "S8" citation) becomes the S9 reference in this SPEC's Log. | Leave the advisories recorded only (rejected: owner S9 orders "Arregla 2 y 3"); rewrite the echoed `tool_call_id` to the folded id (rejected: the #52 frozen contract — "a result whose call id is real is never rewritten" — and the result side is where the gateway's echo defect lives, not something the repair can rewrite without violating the contract); check adoption collisions against the transcript-wide seed (rejected: an id first announced AFTER the adopting call must not block adoption, or clean out-of-order transcripts would change bytes nobody asked to change). | Owner S9 verbatim 2026-12-10 (this batch); external-verify receipt dated 2026-12-10 in `external-verify.md` (0 blockers, 2 advisories) |

## Path protection records

`test/issue-89-minted-id-collision.test.ts` is a protected path (`**/*.test.*`);
the correction batch extends the frozen corpus red-first, so the checkpoint gate
reads these records.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-89-minted-id-collision.test.ts | P4 | 2026-12-10 | execute-phase | Owner S9 (2026-12-10, "Arregla 2 y 3 en esta unidad"): new RED echo group only — the receipt advisory 1 reproducer (result-echoed real id on the phantom's result) plus result-never-rewritten, shared-ladder, walk-order scoping, two-echo rungs and a self-consistent-echo byte pin. No existing assertion relaxed, deleted or skipped.
approval | test/issue-89-minted-id-collision.test.ts | P4 | 2026-12-10 | human-owner | Owner S9 2026-12-10 (this batch): "Arregla 2 y 3 en esta unidad, reporta lo que falte en #917 sobre el número 5" — an explicit recorded owner order to fold the receipt's advisories, which the applied workflow turns into a red-first corpus extension
```
