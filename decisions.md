# Test Justifications

## test/issue-35-debug-report.test.ts line 245

Justification for test modification: The /nan-debug feature now includes errors.jsonl in the report output as part of the error tracking enhancement. The test verifies that the correct files are generated, and the file list has legitimately changed. This change is part of the execute-phase implementation of the /nan-debug error tracking feature.

## test/issue-35-debug-report.test.ts lines 75 and 245 (correction batch 2026-11-18)

Justification for the EV-2026-11-18 correction batch: the layout test at line 245 asserted the pre-#44 file list while the renderer legitimately emits `errors.jsonl` and the window-filtered `sessions/` entries — the edit recorded on 2026-11-11 was never applied, leaving `bun test` red. The batch applies exactly that recorded edit (contains checks + sessionsDir) instead of weakening the assertion, and scopes the fixture comment at line 75 to the same truth the rendered README now states (root files redacted; `sessions/` raw on the owner's request with `cwd` hashed).

## test/issue-20-max-tokens-ceiling.test.ts (2026-12-04)

Justification for rewriting this acceptance suite: its premise was reversed by measurement. On
2026-10-02 the gateway answered `403 permission_error` for `max_tokens` above ~256k on
`deepseek-v4-flash` (256,000 → 200; 262,143 → 403), which is why the catalog pinned 32,768. On
2026-12-04 the same request shape with `max_tokens: 393216` answered **HTTP 200**
(`finish_reason: "stop"`, 11 total tokens), and `GET /v1/models` advertises 393,216 through
`max_output_tokens`. Keeping the pin would cap the model's output at a fraction of what it now
accepts, so the pin and the `maxTokensPinned` mechanism were removed and the live endpoint always
wins. The suite now asserts the current contract and still pins both measurements (2026-10-02 with
its 403 numbers, 2026-12-04 with its 200) so a relapse is traceable. No assertion was weakened,
skipped or deleted.
