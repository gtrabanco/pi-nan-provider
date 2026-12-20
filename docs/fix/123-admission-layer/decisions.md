# Decisions — issue #123

- **D-123-01 — default mode is `shadow` (S5, PE-002).** Issue #123 recommended
  `shadow` ("datos desde día uno sin riesgo") while leaving the final default to
  the owner; the unit ships that recommendation and exposes `off`, `shadow` and
  `enforce` through `NAN_ADMISSION_MODE` and `/nan-settings admission`. `shadow`
  never waits and never changes a response, so the default is behaviour-neutral;
  the owner can flip it from settings without a release. **RATIFIED by the owner
  2026-12-20**: `shadow` is the final default. Data presented with the decision
  (replay of the owner's own `nan-http-attempts.jsonl`, 23.5k POSTs, 12-17→12-20):
  enforce with the stock knobs (rpm 60, wait 30 s) would have retained only 17
  of the 127 dead 429s, while Retry-After feedback retention reaches 104/127 —
  enough signal to keep shadow measuring and activate enforce later with tuned
  knobs (`NAN_ADMISSION_RPM=40`, `NAN_ADMISSION_MAX_WAIT_MS>=45000`) without a
  release. Recorded for the external verifier.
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
  `AdmissionWaitError` before the request (token `admission_timeout` at apply
  time, renamed `admission_wait_exceeded` by D-123-10 / `admission_queue_full`),
  records the decision in the bounded sidecar and never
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
- **D-123-10 — the wait-expiry refusal stays retryable BY DECISION; the token
  is `admission_wait_exceeded` (P6 correction batch, external-verify receipt
  2026-12-20 advisory 1).** pi-ai's `RETRYABLE_PROVIDER_ERROR_PATTERN` contains
  the member `"timeout"`, so the applied token `admission_timeout` made pi's
  default retry loop re-run the turn with no recorded intent either way. The
  refusal is TIME-BASED, not deterministic like the #63/#116 cuts: the cause
  drains with the 60 s window, so a retry can genuinely succeed — the owner's
  own measurement has 47/100 gateway 429s recovering on attempt 2 (PE-012).
  Retryability is therefore kept, but made EXPLICIT and never accidental: the
  refusal message carries the truthful invitation `you can retry your request
once the 60 s window drains` (the phrasing pi-ai's own retryable family uses),
  and the token renames to `admission_wait_exceeded` — no pattern word inside —
  so the classification can only come from the decision. Bounded and visible:
  ≤ pi `maxRetries` (default 3, `settings-defaults.js:17-23`) × the wait budget,
  each attempt paced by admission itself (the loop can never burst past the
  threshold), and every attempt evidenced (`admission_wait_ms`, sidecar rows).
  `admission_queue_full` stays non-retryable (queue-local condition, no window
  recovery). Consequence chain: `/nan-debug` subtype `admission_timeout`
  becomes `admission_wait_exceeded` (class stays `other`), the sidecar
  `decision` cell becomes `wait_exceeded`, and every doc surface states the new
  token. Contrast with the #63/#116 rationale: those messages DESCRIBE an
  unchanging condition (the stream was cut; it will fail again), where
  retryability burns hours; this one asks for a re-send after a knowable wait.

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
justification | src/jsonl-sink.ts | P6 | 2026-12-20 | execute-phase | Receipt blocker B1 (external-verify 2026-12-20): header comment still asserted four evidence sidecars; corrected to the five bounded sinks the package actually owns (comment only; the writer code is untouched).
justification | src/admission.ts | P6 | 2026-12-20 | execute-phase | Receipt advisory A1 (external-verify 2026-12-20): refusal token renamed `admission_timeout` → `admission_wait_exceeded` so retryability comes from the recorded decision D-123-10, not from pi-ai's retry pattern matching the literal substring "timeout". Message grammar, the FIFO gate, the sidecar cells (decision `timeout` → `wait_exceeded`), the symbol-state handoff and every behavioral contract are unchanged; the token constant is exported under the new name only (no importer outside src/admission.ts used the old constant).
justification | src/debug-report.ts | P6 | 2026-12-20 | execute-phase | Receipt advisory A1 sibling sync (D-123-10): `/nan-debug` subtype `admission_timeout` → `admission_wait_exceeded` (union member, matcher substring, metadata README prose). Classifier structure untouched; the #116 `responses_stream_without_terminal_event` exact-count pin is unaffected (verified by re-run).
justification | test/issue-123-admission.test.ts | P6 | 2026-12-20 | execute-phase | Token rename sibling sync (D-123-10): the acceptance corpus's enforced assertions keep their kind — refusal message contains the new token, sidecar error/decision cells assert `wait_exceeded`, `/nan-debug` subtype asserts `admission_wait_exceeded`. No assertion relaxed, deleted or skipped; every case still pins the same behavior as at the receipt's head.
justification | README.md, README.es.md, AGENTS.md | P6 | 2026-12-20 | execute-phase | Receipt B1/A2/A1 doc sync: sidecar fleet count five (README rows already at five; AGENTS #77 bullet corrected from three with the two missing sinks named), AGENTS #68 delegation clause corrected to four creators, and every admission refusal token renamed to `admission_wait_exceeded` (D-123-10) so no living surface states the old token.
justification | test/issue-123-corrections.test.ts | P6 | 2026-12-20 | execute-phase | New correction corpus for the 2026-12-20 EXTERNAL VERIFY receipt (B1 fleet count, A1 retry semantics under D-123-10, A2 AGENTS staleness): written before the corrections, RED at de86ec7 for the receipt's failing shapes; after the fixes it pins (a) the new refusal retryable BY DECISION (not by an accidental word match), (b) queue-full still non-retryable, (c) real gateway throttle/transport wording still retried, (d) the fleet-count parity of src/jsonl-sink.ts and AGENTS.md with the READMEs.
justification | docs/fix/123-admission-layer/decisions.md, SPEC.md (all unit ledger files) | P6 | 2026-12-20 | execute-phase | Correction-batch bookkeeping for the receipt: D-123-10 records the retryability decision with its measured/bounded/evidenced rationale; O13-O15 + PE-011/PE-012 freeze the correction obligations; Evidence correction rows C1-C3 record foreground-run validators; the NEVER-DO appended note stays out of the contract text.
```
