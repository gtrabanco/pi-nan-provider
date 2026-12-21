# reasoning-only stream limit and breakers (issues #21/#63/#73/#116)

- **Reasoning-only stream limit** (https://nan.builders/docs/models
  #reasoning-only-stream-limit, checked 2026-10-14): NaN closes a turn that
  produced only reasoning once it passes 45,000 reasoning characters, or after
  420 s without visible output (600 s once the turn has demonstrably exceeded
  that character count); the character budget also scales with prompt size
  (~150,000 headroom + half the prompt, capped at 300,000). The cut is
  `finish_reason: "length"` on an empty delta plus a final usage chunk marked
  `estimated: true`, `billed: false` and carrying
  `nan_truncation: { reason: "reasoning_only_stream" }`.
  `src/reasoning-only-stream-guard.ts` (issue #21) keys on that marker;
  earlier comment/message text said "60,000 characters" and was corrected to
  the documented figures. The unreleased 1.8.3 line also gives the guard a
  **circuit breaker** (issue #63): a marker-carrying cut is not always
  transient, and issue #63's production session burned 13 consecutive ~600 s
  attempts (~2 h) on the same context because every one of them stayed
  retryable. The guard now keeps a consecutive-marker count per `model.id`
  (`REASONING_ONLY_BREAKER_THRESHOLD`, default 2): attempts up to the threshold
  keep the retryable `error` ("timed out", which
  `RETRYABLE_PROVIDER_ERROR_PATTERN` matches), and from the next one the
  terminal message becomes **non-retryable** with the model id and the fix
  guidance (reduce the context, lower the thinking level, or switch models). The
  count resets on the first stream without the marker and on a model change.
  Issue #73 made the threshold tunable without a new public export:
  `NAN_REASONING_BREAKER_THRESHOLD` (integer ≥ 1; invalid → 2; `0`/`off`
  disables the breaker so every cut stays retryable) and the persisted
  `reasoningBreakerThreshold` in `<agentDir>/nan-provider.json`, precedence env
  → persisted → default, resolved once per provider build in `nan-state.ts` and
  passed to both api entries of the factory. The guard is scoped to models whose
  `provider` matches the registering provider id (the `nan_truncation` marker is
  NaN-gateway-specific); a foreign provider's terminal message is never rewritten
  and never advances the breaker. Two details are load-bearing: the outcome is
  recorded once per stream (memoized — `result()` and the iterator events all
  reach the same message), and the printed count is bounded below threshold+1
  past the status-code tokens `429|500|502|503|504|520|524|525` because printing
  one bare would match pi-ai's status-code branch and silently re-arm the retry
  loop (`test/issue-63-reasoning-only-circuit-breaker.test.ts` and
  `test/issue-73-configurable-reasoning-breaker.test.ts` pin both, and assert
  non-retryability through pi-ai's own `isRetryableAssistantError`).

- **Responses stream closed without a terminal event breaker (issue #116).**
  NaN's `/v1/responses` route can return HTTP 200 and close the SSE stream
  without `response.completed` / `response.incomplete` / `response.failed`;
  pi-ai 1.10.0 throws `OpenAI Responses stream ended before a terminal response
  event`, which its retry pattern matches. `src/reasoning-only-stream-guard.ts`
  extends the #63/#73 breaker to this class with its own per-model consecutive
  counter, the same resolved threshold/provider scope, and the same reset rules
  (threshold `0`/`off` leaves every cut retryable with pi-ai's original text).
  Attempts 1..N keep the original retryable message; from N+1 the message is
  non-retryable, names the NaN gateway with HTTP status and `/v1/responses`,
  keeps the original pi-ai text intact, and carries captured `cf-ray`,
  `attempt_n`, `duration_ms` and `request_id`/call id (`x-litellm-call-id`, else
  response id). Because pi-ai's retry pattern contains the original phrase, the
  breaker message also carries a truthful "not a billing or quota problem"
  clause, which its non-retryable pattern matches first (D-116-02; pinned by
  `test/issue-116-responses-stream-terminal-event.test.ts`, including colliding
  metadata). `/nan-debug` keeps `error: "transport"` and terminal `status: 200`
  and adds the additive `error_subtype: "responses_stream_without_terminal_event"`
  on `turns.jsonl`/`errors.jsonl` plus a separate `error_subtypes` metadata
  count; proxy-timeout and reasoning-only rows keep `error_subtype: null`, and
  `/nan-debug --report` includes the subtype in the feedback draft when present.
