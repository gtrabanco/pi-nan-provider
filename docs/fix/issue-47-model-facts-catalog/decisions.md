# Decisions — fix/issue-47-model-facts-catalog

Decision log for this unit. The frozen decisions live in the unit doc's
`## Log`; this file carries the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes, plus the decisions behind
post-freeze corrections.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-47-01 | Ship the unit as PATCH `1.6.1` (reconstructed 2026-11-23: this file did not exist at cut, while O13/C20 already cite this id — recorded from the frozen cut evidence, not invented). | `1.7.0` MINOR (rejected: MINOR is reserved for pi minor realigns, and the verified baseline is the pi 1.6.x line); `1.6.0` (rejected: npm latest is already `1.6.0`, published from `6fcc0b1`, and a published version is never reused). | SPEC `## Log` "version target 1.6.1"; PE-011 (npm `1.6.0` published; patch slot keeps MAJOR.MINOR aligned); AGENTS.md version policy |
| D-47-02 | Fold all four advisories of the 2026-11-23 external-verify receipt as one correction batch: A1 the `NanModelFacts` comment drops the false "NaN does not publish rate limits" premise (the docs' Rate limits section exists, checked 2026-11-23) and keeps the S18 exclusion as a scope decision; A2/A3 amend PE-001/PE-006 claim wording to what the docs actually say (deepseek-v4-flash's bullet is `Tool calling`, gemma4/qwen3.6 cards carry no Billing row); A4 freezes `NAN_FACT_SOURCES` with a red-first corpus assertion. The receipt's 0 blockers stay untouched. | Leave the advisories recorded only (rejected: the owner directed "triage and fix those that deserve to fix"); export rate-limit fields now that the docs publish them (rejected: C15/S18 pin their absence — adding surface is a new ask, not a fix); rewrite frozen S18 text in `SPEC.md` (rejected: the verbatim-request contract forbids edits beyond pipe escapes — the stale premise there is the owner's quoted issue text and is reported, not altered). | Owner instruction 2026-11-23 (this batch), external-verify receipt dated 2026-11-23 in `external-verify.md` (0 blockers, 4 advisories) |

## Path protection records

`test/issue-47-model-facts.test.ts` is a protected path (`**/*.test.*`); the
correction batch extends the frozen corpus red-first, so the checkpoint gate
reads these records.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-47-model-facts.test.ts | P4 | 2026-11-23 | execute-phase | External-verify advisory A4 (receipt 2026-11-23) folds here: one new judging case (`NAN_FACT_SOURCES` / `META.sources` frozen) written red-first before the freeze lands; no existing assertion is relaxed, deleted or skipped — the other 52 cases and every provenance pin stay byte-identical
approval | test/issue-47-model-facts.test.ts | P4 | 2026-11-23 | human-owner | Owner instruction 2026-11-23 (this batch): "Apply to this repository: triage and fix those that deserve to fix but understand the context before fix and check you haven't broke another different thing, if you have done, start the loop again until you fixed full symbol/related stuff" — an explicit recorded owner order to repair the receipt's findings, which the applied workflow turns into a red-first corpus extension
```
