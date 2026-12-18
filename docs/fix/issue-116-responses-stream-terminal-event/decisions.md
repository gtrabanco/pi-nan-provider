# Decisions — issue #116 (responses stream without terminal event breaker + debug subtype)

Decision log for this unit, plus the path-protection records the checkpoint gate
reads when a protected path (`**/*.test.*`) changes.

## Decision log

`justification | path | phase | date | owner | reason`

justification | test/issue-116-responses-stream-terminal-event.test.ts | P1 | 2026-12-17 | execute-phase | new acceptance suite authored RED-first: responses terminal-event breaker (threshold, disable, reset, scope, message metadata), non-retryable safety, `/nan-debug` subtype and feedback draft
justification | src/reasoning-only-stream-guard.ts | P2 | 2026-12-17 | execute-phase | extend the #63/#73 breaker to the `/v1/responses` stream-without-terminal-event class with metadata capture and attributed non-retryable message
justification | src/debug-report.ts | P2 | 2026-12-17 | execute-phase | classify the new `responses_stream_without_terminal_event` error subtype without changing `error_summary`'s pinned shape
justification | src/nan-feedback.ts | P2 | 2026-12-17 | execute-phase | include the subtype in the anonymous feedback draft when present
justification | README.md, README.es.md, AGENTS.md | P3 | 2026-12-17 | execute-phase | document the extended breaker, subtype and verified fact; keep README mirrors and heading parity
justification | .changesets/ | P3 | 2026-12-17 | execute-phase | PATCH changeset fragment for the released behaviour change

## Path protection records

`test/issue-116-responses-stream-terminal-event.test.ts` is a new protected path
(`**/*.test.*`), authored RED-first before any implementation.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-116-responses-stream-terminal-event.test.ts | P1 | 2026-12-17 | execute-phase | Acceptance suite for issue #116: responses terminal-event breaker thresholds/messages/metadata, reset/scope/disable invariants, non-retryable safety, `/nan-debug` error subtype and feedback draft. Written before implementation and failing on the unmodified tree for the requested reasons.
approval | test/issue-116-responses-stream-terminal-event.test.ts | P1 | 2026-12-17 | human-owner | Owner instruction S1 ("Apply to this repository: issue #116") authorizes applying the owner resolution on the issue (S4), whose §2 requires a RED corpus first.
```

---

## D-116-01 — Separate consecutive counter for the silent-close class

The reasoning-only marker breaker and the `/v1/responses` silent-close breaker
are distinct failure signatures. They share the resolved threshold (`NAN_REASONING_BREAKER_THRESHOLD`
/ `reasoningBreakerThreshold`) and provider scope, but each keeps its own
per-model consecutive count: a marker cut must not trip the silent-close
breaker and vice versa. Every completed stream resets the counter of the class
it did not exhibit, and a model change resets both; `resetReasoningOnlyStreamBreaker`
remains the single test seam and resets both.

## D-116-02 — Original pi-ai text intact + truthful non-retryable clause

pi-ai 1.10.0's `RETRYABLE_PROVIDER_ERROR_PATTERN` contains the exact substring
`stream ended before a terminal response event`, while `isRetryableAssistantError`
checks `NON_RETRYABLE_PROVIDER_LIMIT_ERROR_PATTERN` first and that list
includes `billing`. To satisfy both owner requirements — the terminal error is
non-retryable and keeps pi-ai's original text intact — the breaker message
includes the original pi-ai error verbatim and states truthfully that the
failure is a NaN server-side defect, "not a billing or quota problem". With the
pinned pi-ai 1.10.0 classifier this yields `isRetryableAssistantError === false`
even if metadata numbers collide with retryable status tokens. The retryable
attempts (1..N) and threshold 0 leave the original pi-ai message byte-intact
and retryable. The non-retryable test group pins both halves under pi-ai 1.10.0.

## D-116-03 — Metadata source: guard-local fetch/onResponse capture

The guard sits inside `withHttpAttemptCapture` and `withCacheAnomalyCapture`;
it does not write or read their sidecars. It wraps the provided `fetch` and
`onResponse` to count attempts, keep the terminal HTTP status and capture
`cf-ray` and `x-litellm-call-id` per stream, plus the response id from
`response.created`/`completed` events or the terminal message; duration is
measured from guard entry to terminal rewrite. Fields not captured are omitted
from the message rather than invented. No new sidecar, no new root export.

## D-116-04 — `/nan-debug` subtype is additive

`turns.jsonl` and `errors.jsonl` gain `error_subtype` (null unless the message
is the pi-ai terminal-event error or our breaker message containing it);
`metadata.json` gains a separate `error_subtypes` count object. The existing
`error_summary` exact shape (issue #44 pin) is untouched, and `error` stays
`transport` with terminal `status=200`. Proxy-timeout (`timed out`/524) and
reasoning-only rows keep `error_subtype = null`, so the three classes remain
distinguishable without re-probing. Error rows now use the already-computed
`terminalAttempt` (response row when present, otherwise the span-correlated
attempt) so a response-row failure reports its real `status`/`cf_ray`/`attempt_n`
instead of null; failed requests without a response row keep the previous
span-correlation behavior.

## D-116-05 — No formatter rewrite

As recorded in D-73-06, `bun fmt` rewrites the baseline tree (hundreds of
unrelated files); touched files keep the repository's existing style manually.
No repo-wide formatter commit is included.

## D-116-06 — `docs/fix` ledger shape kept; validator template mismatch

The resolved canary `unit-doc validate` targets the `docs/features/<slug>`
template and refuses every `docs/fix` unit (same refusal as D-73-07 / D-103-12).
The unit keeps the repository's established `docs/fix` SPEC + planning ledgers
shape; the refusal is recorded in Evidence rather than creating a second docs
tree.
