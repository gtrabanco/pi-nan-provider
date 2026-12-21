# context overflow and cold-cache 524 (issues #3/#18)

- **Cold-cache 524 wedge: measured practical ceiling + two-threshold classifier**
  (issue #18, measured 2026-10-01 with direct cold curl probes, no pi in the
  loop): api.nan.builders sits behind Cloudflare with a 120 s Proxy Read
  Timeout. A COLD prompt of 208,036 tokens (~960 KB body) answered in 12.9 s;
  ~220k and ~286k tokens returned HTTP 524 `origin_response_timeout` at ~126 s
  (JSON body or Cloudflare HTML page). Warm (cached) requests of the same size
  answer in ~10 s. pi-ai (0.99.x–1.0.0) lists "524" in
  `RETRYABLE_PROVIDER_ERROR_PATTERN` (retrying an identical cold payload always
  fails) and `isContextOverflow()` matches nothing → the session wedges.
  `src/context-overflow-classifier.ts` therefore has TWO independent
  thresholds: the 400 branch (issue #3) keys on the model's `contextWindow`;
  the 524 branch keys on `NAN_COLD_CACHE_CEILING_TOKENS` = 200,000 ONLY
  (conservative midpoint below the last-working 208k measurement) — the
  declared catalog windows are NOT reduced. A 524 below the ceiling stays a
  transient retryable error. Compaction is a single pass with no hard-truncation
  fallback in pi, so the rewrite rescues sessions that one compaction can bring
  under the ceiling; far-over sessions still wedge (same limit as the #3 path).
