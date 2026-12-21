# diagnostics: sidecars, attempts, /nan-debug (issues #35/#49/#67/#77/#68/#64)

- **Evidence sidecars: one bounded writer with a 10 % watermark (issue #77,
  measured 2026-12-08).** `src/jsonl-sink.ts` owns the append/compact contract
  for the five bounded sidecars (`nan-http-attempts.jsonl`, `nan-response-rays.jsonl`,
  `nan-mid-convo-system.jsonl`, `nan-feedback-sends.jsonl` and, since issue
  #123, `nan-admission-shadow.jsonl`); the four `create*FileSink` creators plus
  `recordFeedbackSend`'s inline sink delegate to it. The old copies kept exactly `maxLines` rows after a compact, so the next
  append made `lines = maxLines + 1` and compacted again: once a file reached its
  cap **every record rewrote the whole file** — measured 253–1003 ms per record on
  a 27 MB / 50 000-line attempts sidecar, a per-turn stall for real sessions and
  the dominant cost of `bun test`. A compact now trims `maxLines / 10` rows below
  the cap (`sidecarCompactionPlan`), which buys exactly that many appends before
  the next rewrite while the hard cap and the newest-row contract stay put. The
  suite also owns its agent dir now: `test/agent-dir-isolation.ts` is preloaded
  by `bunfig.toml`, points `PI_CODING_AGENT_DIR` at a per-process temp dir, keeps
  that dir as the fallback when a suite clears the variable as cleanup, and
  removes it on exit — before this, wire suites appended fake rows into the
  developer's real sidecars. `.githooks/pre-push` skips catalog regen + tests +
  typecheck when every pushed path is `docs/LOGS.md` or
  `.agentic-workflow/journal/**`. Regression
  tests: `test/issue-77-sidecar-compaction.test.ts`,
  `test/issue-77-agent-dir-isolation.test.ts`,
  `test/issue-77-pre-push-log-only.test.ts`.

- **`/nan-debug`'s cold path is indexed, not scanned (issue #67, measured
  2026-12-09).** `buildDebugReport` used to resolve each successful turn's
  terminal attempt with `attemptsOnly.find(...)` (O(turns × attempts)), re-filter
  the whole anomaly file per aggregate row, and `renderDebugReport` filtered all
  rows once per model for the preview line. The report now builds the
  `(request_id, attempt_n)` terminal-attempt map once (first occurrence wins —
  what `Array#find` returned), groups anomalies once by `model` + `date`, and
  aggregates `{turns, tokens}` per model in one pass over `rows`. Outputs are
  byte-identical: the pinned #35/#44/#49 suites are untouched and a base-vs-change
  differential (rendered files + zip hash) is identical. Measured on a synthetic
  window of 4,800 turns × 19,200 attempt rows: build median 689 ms → 211 ms;
  rendering is serialization-dominated and not claimed as faster.
  `findTerminalAttempt` keeps its span-based scan for failed turns (it runs only
  on errored turns). Regression test:
  `test/issue-67-debug-report-indexing.test.ts`.

- **Shared value helpers live in `src/value-utils.ts` (issue #68).** The
  `isObject` predicate was declared in four modules
  (`cache-anomaly`, `http-attempts`, `debug-report`, `provider-factory`) and the
  thousands-separator pattern `\B(?=(\d{3})+(?!\d))` in two (`usage.ts`
  `formatCount` and the debug report's per-turn average column); both now come from the one leaf
  module, which imports nothing so it cannot create a cycle. Behaviour is the
  caller's: `formatCount` keeps `Math.trunc` (a partial request is not a
  request) and the report's per-turn average keeps `Math.round`, because the
  shared primitive only formats an integer. **`src/openai-compat-sanitizer.ts`
  keeps its own `isPlainObject` on purpose** — that predicate also rejects
  arrays, so merging it into `isObject` would flip every sanitizer call site to
  accepting arrays. The bounded sink keeps its single definition in
  `src/jsonl-sink.ts`; `createCacheAnomalyFileSink` stays the one unbounded
  append sidecar (no cap, and it exists to keep #17 relapse evidence).
  Regression tests: `test/issue-68-shared-helpers.test.ts`.

- **Cache-anomaly evidence + `/nan-debug` (issue #35, verified 2026-11-11 on
  pi-ai 1.5.1; the upstream cache was disabled 2026-11-17):** NaN support
  confirmed the proxy response cache is off — two identical requests now return
  two real completions, each with its own usage — so the #17 replay is fixed.
  The capture below stays as a relapse tripwire. pi-ai's `StreamOptions.onResponse(response, model)` is the
  only response-header surface (`ProviderResponse = { status, headers }`,
  called by openai-completions right after the HTTP response). The gateway
  `id`/`created` pair comes from raw `onProviderStreamEvent` chunks: pi-ai copies
  only `chunk.id` into `AssistantMessage.responseId`, and `created` is never
  persisted. `src/cache-anomaly.ts` wraps the provider api immediately inside
  the #49 attempt tap (`withCacheAnomalyCapture`), compares each completed stream against the
  previous one **per model**, and on the #17 signature (same `id` + `created`)
  appends one record to `<agentDir>/nan-cache-anomalies.jsonl`. Bursts record
  the first pair once; a differing signature resets the baseline. The record is
  local-only (model, id/created, both `cf-ray`, ISO timestamps, payload
  SHA-256); no content, credentials or paths. `--window`'s usage fetch is the
  only network path in `/nan-debug` and stays behind the explicit flag.
  `src/debug-report.ts` reads `<agentDir>/sessions/**/*.jsonl` (filename date
  prefix, else mtime), extracts only assistant `provider: "nan"` turns, and
  renders the 2026-11-10 report shape plus `turns.jsonl`. PR #44 (2026-11-18)
  adds `errors.jsonl` rows and `error_summary` in `metadata.json` and adds
  `--interval` (day-granular windows capped
  at 90 days, mutually exclusive with `--window`; its value joins tokens up to
  the next `--` flag because pi passes slash-command args raw). Since 1.5.9
  every response's `cf-ray` is appended by the same wrapper to
  `<agentDir>/nan-response-rays.jsonl` (`{response_id, cf_ray, model,
observed_at}`, newest 50,000 lines, best-effort — `src/response-rays.ts`)
  and joined into `turns.jsonl` as `cf_ray` (issue #35 S11, owner order
  2026-11-18; null when uncaptured). The zip is built by
  `src/zip.ts` (store method, sorted entries, fixed 1980-01-01 timestamps)
  because `Bun.Archive` is Bun-only and pi also runs on Node. Session/worktree
  labels are MD5[:16] since issue #49 (no salt, so a session links across
  reports); `errorMessage` maps to
  `overflow|rate_limited|invalid_request|transport|other`.

- **HTTP attempt tap (issue #49, verified 2026-11-24 on pi-ai 1.6.0; hook
  contract widened in 1.7.0):**
  `CreateProviderOptions` has **no** `fetch` field — issue #49's claim that
  "`createProvider` acepta el `fetch` en options" is wrong for the pinned
  version. `fetch` is a `StreamOptions` field forwarded to the OpenAI client
  (`dist/api/openai-completions.js:createClient`). `retryProviderRequest`
  retries by re-invoking the same client with `maxRetries: 0`; on 1.6.0
  `onResponse` fired only **after** that loop, so a rejected attempt never
  reached it (1.7.0 reports failed attempts too, but still without per-attempt
  timing, attempt number or payload size).
  `src/http-attempts.ts` therefore wraps the provider api outermost
  (`withHttpAttemptCapture`) and injects `StreamOptions.fetch` — the only tap
  that sees every attempt, including a 429 that never produced a gateway `id`.
  It appends one `attempt` row per fetch (status, whitelisted headers, ms
  timing, `attempt_n`, `payload_bytes`, request parameters, process-scoped
  inflight/60 s counters) and one `response` row per completed request
  (`response_id`/`created`) to `<agentDir>/nan-http-attempts.jsonl`, bounded to
  50k lines and best-effort. `onPayload` is awaited once per logical request
  before the retry loop, so the payload size and parameters measured there hold
  for every attempt; the request body itself is never read (consuming the SDK's
  request body would break the call). A non-2xx response is cloned and at most
  8 KB are read to keep only `error.type`/`error.code` (never the body or its
  message). A fetch rejection sets `transport_error` (the exception name), while
  `error_type`/`error_code` stay the gateway's. `time_to_header_ms` is start →
  headers; the response row carries `duration_ms` (first attempt start →
  completion), `usage` and the raw `finish_reason`, so the artifact is a
  superset of the reporter's per-attempt CSV. The default report carries no prompt,
  response or tool content: `sessions/` is opt-in (`--include-prompts`,
  tool calls stripped; `--include-tools` keeps them; `--all` also puts
  `usage_window.json` in the zip), embedded transcripts keep only their
  `cwd` header MD5-hashed, `topic` is a `topic_hash`, and
  `errors.jsonl` stores only gateway-body fields. `errors.jsonl` correlates a
  failed logical request to its terminal attempt by model + the turn's own span
  (pi records no response id for a failure), leaving the cells null when
  nothing matches. `parseGatewayError` accepts BOTH shapes that reach the
  transcript: the raw HTTP body `{"error":{…}}` and pi-ai's normalized
  `429: {"message":…,"type":…,"code":…}` (verified against the pinned SDK:
  `formatProviderError(normalizeProviderError(APIError.generate(...)))` emits
  the inner object without the `error` envelope — requiring `parsed.error`
  alone silently nulled every structured field). Regression tests: `test/issue-49-http-attempts.test.ts`,
  `test/issue-49-debug-report.test.ts`, `test/issue-49-nan-debug-command.test.ts`.
  Regression tests: `test/issue-35-cache-anomaly-capture.test.ts`,
  `test/issue-35-debug-report.test.ts`, `test/issue-35-nan-debug-command.test.ts`.

- **The per-turn serialization tax is gone (issue #64, package 1.8.3, measured
  2026-12-07).** The four costs that ran before every `/chat/completions` left
  are now lazy or native, and none of the sidecar records changed shape (a
  base-vs-change differential of the anomaly and attempt rows is byte-identical):
  cache-anomaly keeps the **payload reference** per model in `lastByModel` and
  hashes both sides only when the duplicate `id`+`created` signature is
  detected (an injectable `fingerprint` option exists for tests; the default is
  still `fingerprintPayload`), so a clean turn pays no `JSON.stringify` and no
  SHA-256 — the capture is a relapse tripwire since NaN disabled the gateway
  response cache on 2026-11-17; `payload_bytes` is measured with
  `Buffer.byteLength` (`measurePayloadBytes`, `node:buffer`, already imported by
  `src/zip.ts`) instead of a per-call `TextEncoder` copy; the token estimate is a
  thunk resolved only inside a terminal rewrite branch and memoized per request
  context (`memoizedRequestTokens`, a `WeakMap` keyed on the context object with
  the message count as invalidation signature) so the #3 classifier and the #58
  guard share one serialization; the #49 attempt tap and the #35 anomaly capture
  stop their per-chunk extraction once `id`/`created`/`finish_reason` (or an
  `error` chunk, which is terminal and carries no `choices`) are captured while
  the caller hook keeps receiving every chunk, and the #21 guard still scans
  every chunk on purpose. Benchmark on this repo's wrapper chain (harness at
  `bench/issue-64-per-turn-serialization/bench.ts`,
  medians of 8 warm turns, 1,200-message payload): 562k tokens 185.6 → 46.9 ms
  per turn and 9.63 → 2.00 MB cold-turn RSS; ~200k tokens 80.7 → 40.3 ms and
  3.13 → 0.75 MB. Bun's `heapUsed` cannot see the removed string/`Uint8Array`
  allocations, so the allocation figure is RSS growth. Regression tests:
  `test/issue-64-per-turn-serialization.test.ts` (11 of its 13 cases were RED on
  the base commit; the two invariants — gateway error capture and the late
  reasoning-only marker — passed before and after by design). The harness lives
  in `bench/`, which is typechecked like the rest of the tree and is not shipped:
  `bun bench/issue-64-per-turn-serialization/bench.ts` runs it on this head.
