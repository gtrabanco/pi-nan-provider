# Decisions — issue #123

- **D-123-01 — default mode is `shadow` (S5, PE-002).** Issue #123 recommended
  `shadow` ("datos desde día uno sin riesgo") while leaving the final default to
  the owner; the unit ships that recommendation and exposes `off`, `shadow` and
  `enforce` through `NAN_ADMISSION_MODE` and `/nan-settings admission`. `shadow`
  never waits and never changes a response, so the default is behaviour-neutral;
  the owner can flip it from settings without a release. Recorded for the
  external verifier.
- **D-123-02 — `NAN_ADMISSION_RPM` defaults to 60 (S4, S5).** The measured
  burst (p50 48, p90 63, peak 70 POSTs/min) points at the ~60 rpm per-key
  ceiling the issue asks shadow to calibrate; the sidecar records the exact
  window count so the real threshold can be tuned without code.
- **D-123-03 — deterministic 429 classifier (S3.3, S4, PE-009).** Explicit quota
  evidence (quota/billing/credits/monthly/plan text or error type/code, a
  quota/credit header signal, or a `Retry-After` above 300 s) classifies
  `quota`; explicit throttle evidence (`rate limit`, `too many requests`,
  `retry`, short `Retry-After`, rate-limit headers) classifies `throttle`;
  anything else defaults to `throttle` with `uncertain: true` as the issue asks
  and stores the capped message for calibration. No live gateway probe was run.
- **D-123-04 — admission sits in the fetch path, tap stays outermost (S3.1,
  S3.4, PE-003, PE-004).** The stream wrapper wraps `options.fetch`, so every
  POST (pi-ai's own retry attempts included) joins the window and can be
  delayed; the wrapper never swallows or rewrites a response. The #49 attempt
  tap creates the outer request id and passes a per-stream symbol state that
  admission updates before the fetch, which writes `admission_wait_ms` into the
  attempt row. Composition order is attempt tap → anomaly capture → admission →
  overflow → mid-convo → reasoning-only guard → sanitizer for both api entries.
- **D-123-05 — wait refusals are local errors, not fake 429s (S3.1, S4.2).** A
  wait that cannot fit `maxWaitMs` or a full queue throws
  `AdmissionWaitError` before the request (`admission_timeout` /
  `admission_queue_full`), records the decision in the bounded sidecar and never
  calls fetch. `/nan-debug` classifies both as class `other` with additive
  `error_subtype` values because no provider response existed; existing
  `error_subtypes` metadata keeps only observed keys so the #116 exact pin is
  unchanged.
- **D-123-06 — settings and storage (S5, PE-005).** `admissionMode` joins
  `NanProviderState` in `<agentDir>/nan-provider.json`; env wins over persisted
  over the default. `/nan-settings admission <off|shadow|enforce>` validates
  before writing and status shows the effective value and source.
- **D-123-07 — fail-loud configuration (S3.5).** Invalid env values throw
  `AdmissionConfigError` naming the variable and value at fetch time (before
  any request is spent) rather than silently falling back; `off` is the
  explicit off switch and records nothing.
- **D-123-08 — release metadata and docs.** One `fix` changeset fragment cites
  #123; `package.json` version stays 1.10.8 (never bumped in a PR). Both README
  footers credit `Javi3Code/jai-inference` and both document the env vars,
  `/nan-settings admission`, the sidecar and the "postpone, never hide"
  contract.
- **D-123-09 — no repo-wide `bun fmt` baseline rewrite.** The repo's formatter
  baseline is not clean (pre-existing finding); only touched files are kept
  formatted and the deterministic gates are the verified evidence.

## Path protection records

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-123-admission.test.ts | P1 | 2026-12-20 | execute-phase | New RED corpus for issue #123 (configuration/fingerprint, classification, shadow, enforce/wait/queue, #49 interaction, settings and /nan-debug); written before implementation and type-annotated during the same unit without relaxing any assertion.
justification | test/issue-49-http-attempts.test.ts | P2 | 2026-12-20 | execute-phase | Issue #123 S3.4 adds `admission_wait_ms` to the #49 attempt record. The exact-shape pin gains that single key and the new field is asserted to be 0 without admission; every privacy/no-content assertion stays byte-identical.
approval | test/issue-49-http-attempts.test.ts | P2 | 2026-12-20 | human-owner | Owner instruction "Apply to this repository: issue #123" S3.4 explicitly requires `admission_wait_ms` in the #49 attempt record; the exact-key pin must include it.
justification | README.md, README.es.md | P4 | 2026-12-20 | execute-phase | Mirrored docs: admission feature row, env vars, `/nan-settings admission`, sidecar and the mandatory footer credit to Javi3Code/jai-inference.
justification | AGENTS.md | P4 | 2026-12-20 | execute-phase | Records issue #123's verified facts: contract, defaults, sidecar, wrapper chain and evidence fields.
justification | docs/LOGS.md | P5 | 2026-12-20 | execute-phase | Session entry appended directly because `.agentic-workflow/journal/` does not exist in this clone.
justification | test/decisions.md | P1 | 2026-12-20 | execute-phase | New-corpus row for `test/issue-123-admission.test.ts` and the #49 shape-pin justification row.
```
