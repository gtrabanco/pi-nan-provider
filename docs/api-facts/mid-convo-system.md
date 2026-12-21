# mid-conversation system messages (issues #58/#59)

- **Mid-conversation system messages are sent in place (issue #58, package 1.8.1).**
  `NAN_COMPAT` declares `supportsMidConvoSystemMessages: true` (the shared compat
  layer where `supportsFinishReason`/`supportsUsageInStreaming` already live), so
  every catalog chat model inherits it and `scripts/generate-models.ts#buildCompat`
  emits it; `MANUAL_OVERRIDES.midConvoSystemMessages` pins the exception. The three
  exceptions are `deepseek-v4-pro` (`false` follows upstream pi-ai's own
  `chat:deepseek-v4-pro`, which #12658 leaves collapsed on purpose while
  `chat:deepseek-flash` is true) and `hy4`/`hy4-flash` (never probed — no credits);
  the probe record and its tables live in issue #58 §2 and the per-model checklist
  is the section above. `qwen4-35b-a3b` joined the ON set with its own live probe
  on 2026-12-04 (issue #58 §2 battery, 8 calls, accepted and never worse). An
  uncatalogued live id keeps pi-ai's `undefined` (collapse):
  nobody measured it, so it gets no claim.
  **Read-time kill-switch:** `NAN_MIDCONVO_SYSTEM` (`0`/`false`/`no` off,
  `1`/`true`/`on` on) is re-read on every `getModels()`/`getAllModels()` call in
  `withStaleCatalogOverlay`, AFTER the #19 overlay — `src/mid-convo-system.ts`,
  `applyMidConvoSystemSetting`. Off DELETES the key instead of writing `false`,
  because `getCompat` resolves it as `model.compat.supportsMidConvoSystemMessages ??
detectCompat().supportsMidConvoSystemMessages` and `detectCompat()` defaults it to
  `false` (`api/openai-completions.js:1262,1308`): same request bytes, no key.
  Precedence, documented in both READMEs: catalog (`MANUAL_OVERRIDES` → regenerate)
  → env → `models.json`, which composes last because pi's `mergeCompat` merges compat
  per field (`dist/core/provider-composer.js:9-24`). `NAN_MODEL_FACTS`'
  `compat` cell reports `override` when either compat-scoped override supplies it.
  **Self-repairing guard:** `withMidConvoSystemGuard` sits INSIDE the #3
  classifier (factory order: attempt tap → anomaly capture → classifier →
  mid-convo repair → reasoning-only guard → sanitizer). It acts only when the
  model's effective flag is true, the transcript really carries a system message
  after the leading run (`hasMidConversationSystemMessages`), the terminal error is
  NaN's exact generic 400, the message is not a rate limit, and the estimated request
  size does NOT already exceed `contextWindow` — that 400 belongs to the #3
  classifier, and a retry cannot shrink a request. On a match it collapses with
  pi-ai's own `collapseSystemMessages` (root export, no subpath import) and retries
  exactly ONCE, only when the error was the stream's first event (a gateway 400
  emits no `start`, so a splice cannot duplicate delivered text). One row per repair
  in `<agentDir>/nan-mid-convo-system.jsonl` (`model`, `observed_at`,
  `collapsed: true`; newest 5,000, best-effort like the response-ray sidecar).
  Regression tests: `test/issue-58-mid-convo-system.test.ts` (catalogue, wire,
  kill-switch, guard, guard scope, sidecar) and the inverted declaration group in
  `test/pi-ai-1-8-0-contract.test.ts`.
