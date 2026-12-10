# Decisions — fix/issue-49-nan-debug-http-attempts

Decisions behind the frozen ledgers and the post-freeze corrections. The
path-protection records the checkpoint gate reads for `**/*.test.*` changes are
at the bottom.

## Decision log

| ID | Decision | Alternatives considered | Rationale |
|---|---|---|---|
| D-49-01 | Ship as PATCH `1.6.2`. | `1.7.0` (rejected: MAJOR.MINOR tracks the verified pi line, which is `1.6.x`; MINOR is reserved for a pi minor realign); `1.6.1` (rejected: published, never reused). | AGENTS.md version policy; PE-007 |
| D-49-02 | Implement the HTTP tap as an api wrapper that injects `StreamOptions.fetch` and composes outermost in `provider-factory.ts`, not as a `createProvider` option. | `createProvider({ fetch })` (impossible: no such field in pi-ai 1.6.0, PE-001); patching the OpenAI client (not reachable); using `onResponse` (never fires for a rejected attempt, PE-003). | PE-001..PE-004 keep S15's behaviour (one tap, every attempt) at the only point the pinned pi-ai exposes. |
| D-49-03 | The local report directory and the zip carry the same files; `topic` is stored as `topic_hash` (MD5[:16]) in every artifact file and shown in clear only on the console preview. | Two render variants (local rich, zip stripped — rejected: one artifact is what the preview can honestly describe); dropping the topic entirely (rejected: S25 allows "hasheado"). | S20/S24/S25: the preview must describe exactly what will be shared; the console is not an artifact. |
| D-49-04 | Path labels/session ids use MD5[:16], no per-report salt. | Keep 12 (rejected: S27 flags it); per-report salt (rejected: breaks cross-report session linking, which is exactly how support correlates reports — S27 states the trade-off). | PE-010, S27 |
| D-49-05 | `usage_window.json` is written to the local report but excluded from the zip unless `--all`. | Always in the zip (rejected: S17 lists it "solo privado"); never (rejected: `--all` is defined as the pre-#49 full dump). | PE-009, S17, S21 |
| D-49-06 | An errored turn is correlated to its attempt rows by model + the turn's own time span: attempts whose `ended_at` falls in `[turn_ts - model_ms - 65s, turn_ts + 2s]`, latest wins, tie by highest `attempt_n`. | Join by `response_id` (impossible: an errored turn has none); no join (rejected: C10 requires `status`/`cf_ray`/`attempt_n` in `errors.jsonl`). | pi's transcript records only the terminal error (S7); 65 s covers pi-ai's 60 s max server-requested retry delay. When nothing matches, the three cells stay `null` — never guessed. |
| D-49-07 | Attempt `kind: "attempt"` rows are written immediately; a `kind: "response"` row is appended on completion. | Buffer the whole logical request (rejected: a crash loses the 429 evidence that is the point); write only at completion (same). | S2/S4: the rejected attempt must survive on disk at the moment it happens. |
| D-49-08 | Unknown/unmatched values stay `null` (no `0` sentinel) in attempt and error rows; `payload_bytes` is `null` only when no payload was observed. | Zero sentinels (rejected: "0 bytes" and "not measured" are different facts, the same posture as the model-facts `"unmeasured"` rule). | honest evidence |
| D-49-09 | The unit ledgers stay on disk untracked (`docs/` is gitignored by the owner). | Force-add (rejected: overrides a fresh owner ignore rule, as the #35 log already recorded for the same conflict). | PE-011 |
| D-49-10 | Split the timing explicitly (`time_to_header_ms` per attempt, `duration_ms` per logical request) instead of keeping the ambiguous `latency_ms`; read at most 8 KB of a cloned non-2xx body to keep only `error.type`/`error.code`; accept both error shapes in one parser. | Keep `latency_ms` as time-to-headers (rejected: the reference CSV uses `latency_ms` for the full attempt and `first_byte_ms` for headers — support would misread it); store the error body/message (rejected: S23/S26 and the shared artifact stay content-free); require only the raw envelope (rejected: pi-ai 1.6.0 never writes it, PE-015). | PE-015, PE-016, PE-017 |

## Path protection records

`test/issue-49-http-attempts.test.ts` and `test/issue-49-debug-report.test.ts`
/ `test/issue-49-nan-debug-command.test.ts` are new protected paths; the
existing #35/#44 suites change because issue #49 explicitly orders the schema
and naming change (S19, S25, S27). The checkpoint gate reads these records.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-49-http-attempts.test.ts, test/issue-49-debug-report.test.ts, test/issue-49-nan-debug-command.test.ts | P1 | 2026-11-24 | execute-phase | New RED corpus for issue #49: one case per requested rule (attempt tap, 429 headers without an id, retry counting, process-scoped inflight/RPM, payload_bytes, request parameters, bounded sink; turns/errors joins, attempt_summary, default-no-content, flags, topic hash, 16-char labels, naming, preview). Written before any src/ change; no pre-existing assertion touched.
justification | test/issue-35-debug-report.test.ts | P4 | 2026-11-24 | execute-phase | S19 orders the #35 suite adjusted to the new schema: default artifact has no sessions/ (S20), the layout gains http_attempts.jsonl (C12/S16), the preview changes (S24), labels are 16 chars (S27) and transport messages are dropped (S23). Every adjusted case keeps its original subject; nothing is skipped or deleted.
justification | test/issue-35-nan-debug-command.test.ts | P4 | 2026-11-24 | execute-phase | S18: default directory/zip names now carry the emission timestamp, so the default-path assertions move to the computed names; `--out` assertions stay byte-identical (explicit paths unchanged). The sharing-flag and usage-window-zip cases live in the new `test/issue-49-nan-debug-command.test.ts` (O17/O18), not in this file: base and head both run this suite at 13 tests / 52 expects with identical titles.
justification | test/issue-44-nan-debug-interval.test.ts | P4 | 2026-11-24 | execute-phase | S23/S24/S26: the transport-message case now asserts the message is dropped (no local exception text) instead of the 200-char fragment; the sessions/ cases pass `includePrompts` because content is opt-in from issue #49 on. The interval, error_summary and preview subjects stay unchanged.
justification | test/issue-49-http-attempts.test.ts, test/issue-49-debug-report.test.ts | P2/P3 | 2026-11-24 | execute-phase | Correction batch from the reporter's V002 review (O23–O26, C27–C29): the corpus is extended red-first — dual error-shape parsing, per-attempt `error_type`/`error_code`, `time_to_header_ms`, and response `duration_ms`/`usage`/`finish_reason`. Existing cases only rename the timing field and add the new fields to fixtures; no assertion relaxed, skipped or deleted.
justification | test/issue-35-s11-response-rays.test.ts | P4 | 2026-11-24 | execute-phase | Only the four-field ray shape stays pinned; the file is re-run untouched as the regression proof that the #49 tap did not change the S11 contract (PE-013). No edit expected; if an edit becomes necessary it is recorded here before the change.
approval | test/issue-49-http-attempts.test.ts, test/issue-49-debug-report.test.ts, test/issue-49-nan-debug-command.test.ts, test/issue-35-debug-report.test.ts, test/issue-35-nan-debug-command.test.ts, test/issue-44-nan-debug-interval.test.ts | P1 | 2026-11-24 | human-owner | Owner instruction: "Apply to this repository: issue #49", whose acceptance criteria explicitly order "ajustar los tests existentes de #35/#44 al nuevo nombrado" and the privacy/naming schema change the adjusted assertions encode.
```
