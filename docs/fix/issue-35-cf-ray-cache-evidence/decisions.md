# Decisions — fix/issue-35-cf-ray-cache-evidence

Decision log for post-freeze corrections on this unit. The frozen decisions
live in the unit doc's `## Log`; this file carries the path-protection records
the correction batches require and the decisions behind them.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-35-01 | Fold four of the five external-verify advisories (2026-11-11) as one correction batch: A1 `--out` rejects a `--`-prefixed value; A2 `~/…` in `--out` resolves against the home directory; A3 `AGENTS.md` command-time list gains `/nan-debug`; A4 duplicate `---` removed from README/README.es. Advisory A5 (CHANGELOG feature-in-PATCH) gets disposition `wontfix` — the `MAJOR.MINOR ↔ pi release line` alignment is the stronger invariant (npm latest 1.5.2, branch carries unpublished 1.5.4, pi at 1.5.x); bumping to 1.6.0 would falsely mark a pi-1.6 verified baseline, and the 1.5.4 entry already records the rationale | Leave all advisories recorded (rejected: the owner directed "triage and fix those that deserve to fix"); bump the version to 1.6.0 (rejected: breaks the alignment scheme AGENTS.md defines and re-signals a pi baseline nobody verified); expand `~` only in docs (rejected: the docs example would keep lying to humans who type it) | Owner instruction 2026-11-12 (apply batch), external-verify receipt dated 2026-11-11 in `external-verify.md` (0 blockers, 5 advisories) |
| D-35-02 | Correction batch for the 2026-11-18 receipt (6 blockers B1–B6, 4 advisories): fix all six blockers and fold all four advisories (A1 README sync, A2 version/CHANGELOG under D-35-01's PATCH-alignment ruling → 1.5.8 since npm latest is 1.5.7, A3 relative-span day counts, A4 dead local-time clause); O9's redaction invariant is scoped with a `sessions/` carve-out because PR #44 §1 explicitly orders raw transcripts into the zip | Leave the gate red / report-only (rejected: the owner directed to fix); defer advisories to a follow-up issue (rejected: "until you fixed full symbol/related stuff" forbids leaving the related surface half-fixed); bump 1.6.0 (rejected: same alignment argument as D-35-01) | Owner instruction 2026-11-18 (this batch), external-verify receipt dated 2026-11-18 in `external-verify.md` (NEEDS-DECISION, 6 blockers) |

## Path protection records

`test/issue-35-nan-debug-command.test.ts` is a protected path (`**/*.test.*`);
the correction batch extends the frozen corpus red-first, so the checkpoint
gate reads these records.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-35-nan-debug-command.test.ts | P5 | 2026-11-12 | execute-phase | External-verify advisories A1 and A2 (receipt 2026-11-11) fold here: both judging cases are new corpus for new behaviour (flag-token rejection for --out, leading-~ expansion), written red-first before the implementation; no existing assertion is relaxed, deleted or skipped
approval | test/issue-35-nan-debug-command.test.ts | P5 | 2026-11-12 | human-owner | Owner instruction 2026-11-12 (apply batch): "Apply to this repository: triage and fix those that deserve to fix but understand the context before fix and check you haven't broke another different thing, if you have done, start the loop again until you fixed full symbol/related stuff" — an explicit recorded owner order to repair the receipt's findings, which the applied workflow turns into a red-first corpus extension
justification | test/issue-44-nan-debug-interval.test.ts | P1 | 2026-11-18 | execute-phase | EV-2026-11-18 correction batch: new RED corpus for blockers B2-B5 and advisory A3 of the 2026-11-18 receipt (error_summary in metadata, every documented --interval form at the command boundary, interval start-date filtering, sessions/ redaction scope, relative-span day counts), written before the implementation; no existing assertion is relaxed, deleted or skipped
approval | test/issue-44-nan-debug-interval.test.ts | P1 | 2026-11-18 | human-owner | Owner instruction 2026-11-18 (this batch): "Apply to this repository: triage and fix those that deserve to fix but understand the context before fix and check you haven't broke another different thing, if you have done, start the loop again until you fixed full symbol/related stuff" — explicit recorded owner order to repair the receipt's blockers, which the applied workflow turns into a red-first corpus
justification | test/issue-35-debug-report.test.ts | P1 | 2026-11-18 | execute-phase | EV-2026-11-18 B1: applies the layout edit already recorded on 2026-11-11 (declared file list incl. errors.jsonl via contains checks, window-filtered sessions/ entries, sessionsDir passed to renderDebugReport) and scopes the fixture comment at line 75 to the PR #44 sessions/ carve-out; no assertion is relaxed, deleted or skipped
approval | test/issue-35-debug-report.test.ts | P1 | 2026-11-18 | human-owner | Owner instruction 2026-11-18 (this batch): "Apply to this repository: triage and fix those that deserve to fix but understand the context before fix and check you haven't broke another different thing, if you have done, start the loop again until you fixed full symbol/related stuff" — explicit recorded owner order to repair the receipt's blockers, of which B1 is the red layout gate
```
| D-35-03 | Ship issue #35's S11 shape ("log every `cf-ray`") as a persistent response-ray sidecar — `<agentDir>/nan-response-rays.jsonl` with `{response_id, cf_ray, model, observed_at}`, newest 50,000 lines — joined into the report's `turns.jsonl` as `cf_ray`, captured on both stream success and failure; the S8–S10 anomaly pair capture stays exactly as it is | Keep only anomaly-pair rays (rejected: owner S1 2026-11-18 calls the ray basic for NaN support, and the pair alone requires waiting for a recurrence); capture rays only during `--window` report runs (rejected: headers are gone by report time — capture must be continuous); merge rays into the anomaly file (rejected: different lifecycle; that file must stay the #17 signature record) | Owner order 2026-11-18 ("El cf-ray hay que incluirlo en el reporte de debug…") + accepted option "cf-ray de TODAS las respuestas"; issue #35 S11; stacked delivery on `7b1fa8b` keeps ledgers and the version line (1.5.8 → 1.5.9) linear |

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-35-s11-response-rays.test.ts | P4 | 2026-11-18 | execute-phase | Owner-ordered S11 shipment (S1/S2): new RED corpus for the response-ray sidecar (capture on success and failure, four-field redaction shape, line cap, unwritable-path safety) and the turns.jsonl cf_ray join, written before the implementation; no existing assertion is relaxed, deleted or skipped
approval | test/issue-35-s11-response-rays.test.ts | P4 | 2026-11-18 | human-owner | Owner order 2026-11-18: "El cf-ray hay que incluirlo en el reporte de debug, es básico para el equipo de soporte de nan." + accepted option "cf-ray de TODAS las respuestas — Captura persistente nueva en el proveedor (sidecar responseId→cf-ray) + join en turns.jsonl y el reporte: rays disponibles siempre, sin esperar recurrencia. Es la alternativa S11 que #35 dejó fuera — requiere unidad/spec nueva"
```
