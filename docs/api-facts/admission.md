# in-process admission layer (issue #123)

- **In-process admission layer (issue #123, verified 2026-12-20).** `src/admission.ts`
  sits between the #35 cache-anomaly capture and the #3/#18 overflow classifier
  (chain: attempt tap #49 → anomaly capture #35 → admission #123 → overflow #3/#18
  → mid-convo repair #58 → reasoning-only guard #63/#73 → sanitizer #52/#89) for
  both api entries in `src/provider-factory.ts`. Contract "postpone, never hide":
  an exact 60 s sliding window per hashed API-key fingerprint (`fingerprintApiKey`,
  SHA-256 prefix, never the raw key), no hidden retries, no credential rotation,
  NaN-only scope, and a 429 the gateway still returns reaches the caller and
  every sidecar unchanged. `NAN_ADMISSION_MODE` / `/nan-settings admission`
  (`admissionMode` in `nan-provider.json`, env → persisted → default): `shadow`
  is the shipped default (the issue's recommendation, owner-ratified 2026-12-20),
  never waits, and records `would_wait_ms` plus each real 429's
  throttle-vs-quota classification from headers (`Retry-After`, rate-limit
  headers) and text (`x-should-retry` captured, unknown defaults to throttle with
  `uncertain: true`) and `no_wait_correct` in the bounded
  `nan-admission-shadow.jsonl` sidecar (`createBoundedJsonlSink`). `enforce`
  waits FIFO up to `NAN_ADMISSION_MAX_WAIT_MS` (30000) and `NAN_ADMISSION_MAX_QUEUED`
  (32), failing before the request with `admission_wait_exceeded` / `admission_queue_full`
  (sidecar row + `/nan-debug` `error_subtype`, class `other`) rather than a fake
  429; a real throttle 429's `Retry-After` feeds the window, quota does not.
  `NAN_ADMISSION_RPM` defaults to 60 and all four env vars fail loudly on invalid
  values; `off` is an explicit no-op. Every wait is recorded as `admission_wait_ms`
  on the #49 attempt record (optional field for fixtures, always emitted);
  `src/http-attempts.ts` shares the per-stream symbol state
  `ADMISSION_ATTEMPT_STATE`. Regression corpus:
  `test/issue-123-admission.test.ts`; unit: `docs/fix/123-admission-layer/`.
