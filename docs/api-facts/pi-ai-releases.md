# pi / pi-ai release compat receipts (1.0.0 → 1.12.0)

- **pi 1.12.0 / pi-ai 1.12.0 compat** (verified 2026-12-28; devDependencies
  1.11.0 → 1.12.0 in `docs/fix/132-pi-1-12-0-parity`; **no release stamped —
  version deferral recorded as D1** in the unit's `decisions.md`: no shipped
  surface changes, and the release tool refuses a zero-fragment PATCH by
  construction, so MINOR 1.12.x stays available for the next real user-facing
  release line; peer range unchanged at `^1.4.0`). **No `src/` change and no
  live probe (zero quota):** the registry tarball diff (2026-12-28, `cmp -s`
  per file over the full CONSUMED_SURFACE list, receipts + sha256 pins in the
  unit's `decisions.md`) shows the consumed surface byte-identical 1.11.0 →
  1.12.0 — 15/15 pi-ai files (including the #58 probe triggers
  `utils/transcript.js` / `api/openai-completions.js`, so the trigger does NOT
  fire) and 6/6 pi-coding-agent files; `dist/utils/version.js` differs only in
  the `PI_AI_VERSION` string. What moved around it, inert for NaN's
  `openai-completions` route: (a) pi-ai device-flow OAuth files
  (`dist/auth/oauth/*.js` — google-ai-ultra, radius, xai, kimi-coding, load)
  add `verificationUriComplete`; NaN auth is a static env API key
  (`envApiKeyAuth`), the surface is never touched; (b) `PREFERRED_PROVIDER_IDS`
  re-homes from pi-coding-agent `core/preferred-providers.js` (file dropped)
  to pi-ai `dist/providers/preferred.js`; the named issue note said the old
  file keeps re-exporting it, but the 1.12.0 tarball shows NO re-export — the
  pi-coding-agent consumers (`oauth-selector.js`, `interactive-mode.js`) import
  `@earendil-works/pi-ai/providers/preferred` directly; either way this package
  imports neither file; (c) provider data tables and the bundled pi-coding-agent
  chunks refreshed (bundle-hash churn).

- **pi 1.11.0 / pi-ai 1.11.0 compat** (verified 2026-12-22; devDependencies
  1.10.0 → 1.11.0; **no release implied yet** — no `src/` or shipped-surface
  change, so nothing to publish until real user-facing work lands; peer range
  unchanged at `^1.4.0` because nothing this package consumes needs 1.11.0).
  **No `src/` change comes from the release and no live probe was run (zero
  quota):** the tarball diff (`npm pack`, 1.10.0 vs 1.11.0, `cmp` per file)
  shows pi-ai's wire surface byte-identical — `dist/index.js`,
  `dist/api/openai-completions.js`, `dist/api/simple-options.js`,
  `dist/utils/transcript.js`, `dist/utils/overflow.js`, `dist/types.d.ts`,
  `dist/index.d.ts` — so the #58 re-verification trigger does NOT fire.
  What moved around it, inert for NaN's `openai-completions` route:
  (a) pi-ai `dist/utils/retry.js` adds the retryable
  `schema_enforcement_failed` pattern (Claude 5.6 strict-schema stop reason;
  `
  "is not supported, because it is not a JSON Schema keyword"` detection +
  session-scoped non-strict resend in the new `dist/api/strict-tool-rejections.js`)
  plus websocket/codex-limit transport wordings — NaN's `qwen3.6` never sends
  Anthropic strict tools, and our truncated-stream breaker contract is pinned
  green in `test/pi-ai-1-11-0-contract.test.ts`;
  (b) `dist/models.js` adds decision/image model entries (`type:` classifier
  /image, `classifierModelOverrides`/`imageModelOverrides`), exports
  `mergeHeaders` (case-insensitive header merge, also fixes `models.json`
  override headers losing to extension headers) and the #11692 fix (checking a
  provider's auth no longer refreshes an expired OAuth token);
  (c) `dist/providers/compat-schema.js` adds `thinkingConfig` (`level` /
  `budget`) and `requiresToolCallId` compat keys and expands the
  `supportsStrictMode` note — the Gemini served-without-version family
  (`gemini-helium`, `gemini-pro-latest`) needed all three; NaN routes only
  `openai-completions`/`openai-responses`, so none is reachable, but the
  thinkingTokenBudget open candidate (qwen4-35b-a3b) now has a schema-backed
  field family to probe against;
  (d) `dist/identity.js` sends a client token in `User-Agent` to pi.dev
  first-party hosts only — irrelevant to the NaN gateway;
  (e) pi-coding-agent `core/model-resolver.js` gains provider
  `getDefaultModelId()` recommendations + `findProviderDefault` (NaN has no
  built-in row in `defaultModelPerProvider`, so selection stays
  saved-preference → first available), `core/extensions/loader.js` drops
  `normalizeUnicodeSpaces` (this package never used it),
  `core/provider-composer.js` routes classifiers/images by declared
  implementation (`chatApis`/`imageApis`/`classifierApis`),
  `core/extensions/types.d.ts` adds `ToolDefinition.directCallError` — useful
  later for the deferred GPU/feedback tools' codemode UX, not adopted now.
  Empirically the gate passed with the bump and no `src/` edit: `bun install`
  + `bun test` (pre-change suite) + `bun run typecheck` exit 0. The new floors
  live in `test/pi-ai-1-11-0-contract.test.ts` (RED on 1.10.0 by construction;
  8 pass). Adopt-later candidates are recorded in the session receipt
  (log-session) and in the docs/LOGS.md entry; the release procedure is
  codified in `.pi/skills/pi-sdk-reverify`. **Adopted same-day (owner-approved
  live batch, 2026-12-22; probes on deepseek-v4-flash + qwen4-35b-a3b, every
  arm HTTP 200 with cached_tokens reported, plus the write→replay TTL probe
  hitting at +290s):** (1) the Claude 5.5 trio carries the Anthropic cache
  family — cacheCompat (cacheControlFormat anthropic, supportsLongCacheRetention,
  promptCacheKeyMode enabled) + promptCache {short:300, long:3600} — so
  pi-coding-agent's cache-warmer schedules its max_tokens:1 refresh and the
  sanitizer preserves the injected cache_control blocks; (2) cost.cacheRead/
  cacheWrite carry the dashboard CREDIT rates (18 models; USD slots stay 0)
  so the warming economics gate opens; (3) midConvoToolAdditions (#58-bis)
  ON for deepseek-v4-flash, qwen4-35b-a3b, qwen4-max after the tools-appear-
  mid-conversation arms answered 200 with tool_calls emitted; (4) NOT adopted,
  with evidence: session-affinity headers catalog-wide (the gateway accepts
  cache_fields but the affinity headers have no schema surface and no measured
  benefit) and chatTemplateKwargs thinking variables (the gateway's only
  documented variable is enable_thinking, an exact alias of reasoning_effort
  none we already send). The probe battery is pinned in
  test/nan-cache-affinity-catalog.test.ts.

- **pi 1.10.0 / pi-ai 1.10.0 compat** (verified 2026-12-12; devDependencies
  1.9.1 → 1.10.0, package 1.9.5 → **1.10.0** because pi shipped a minor, peer
  range unchanged at `^1.4.0` because nothing this package consumes needs
  1.10.0). **No `src/` change comes from the release:** the tarball diff
  (`npm pack`, 1.9.1 vs 1.10.0, `cmp` per file) shows every pi-ai file this
  package consumes byte-identical — `dist/compat.js`, `dist/index.js`,
  `dist/models.js`, `dist/models.d.ts`, `dist/api/openai-completions.js`,
  `dist/api/simple-options.js`, `dist/utils/transcript.js`,
  `dist/utils/overflow.js`, `dist/utils/retry.js`, `dist/utils/identity.js`,
  `dist/env-api-keys.js`, `dist/types.d.ts`, `dist/compat.d.ts`,
  `dist/providers/compat-schema.js` — so the #58 re-verification trigger does
  NOT fire and no live probe was run (zero quota). What moved is inert for NaN:
  pi-ai `dist/index.d.ts` adds the `AnthropicMessagesSettings` type re-export
  (Anthropic route only); pi-coding-agent changes `core/extensions/loader.js`
  (`registerPendingNamespace`/`getPendingNamespaces` plus a `getResourcePathKey`
  dedup), `core/extensions/types.d.ts` (the new `PendingNamespace` interface and
  the `reachesTools` doc note) and `dist/index.d.ts` (that type export), while
  `core/provider-composer.js`, `core/model-resolver.js` and `dist/config.js` are
  byte-identical. **The BREAKING `codemode` `reachesTools` change does not
  apply:** every tool here registers synchronously inside the awaited factory,
  so `pi.registerPendingNamespace` has nothing to wait for and is deliberately
  not adopted. Empirically the gate passed with the bump and no `src/` edit:
  `bun install` + the pre-change suite (1,011 pass in 71 files) + `bun run
typecheck` exit 0. The pre-change floor pins in
  `test/pi-ai-1-9-0-contract.test.ts` now also pass (they were already floors);
  its pi-coding-agent case lost its `< 2.0.0` upper bound in the same change,
  leaving the NaN-facing invariant pins byte-unchanged. The new floors live in
  `test/pi-ai-1-10-0-contract.test.ts` (RED on 1.9.1 by construction). Issue
  #105; the release procedure is codified in `.pi/skills/pi-sdk-reverify`.

- **pi 1.9.1 / pi-ai 1.9.1 compat** (verified 2026-12-10, the baseline before 1.10.0;
  re-verification on top of the 1.9.0 baseline; devDependencies 1.9.0 → 1.9.1, **package version
  stays 1.9.3** — no src/ or scripts/ change, so there is nothing to release;
  peer range unchanged at `^1.4.0` because nothing here needs 1.9.1). **No `src/` change,
  no `scripts/` change:** the tarball diff (`npm pack`, 1.9.0 vs 1.9.1,
  `cmp`/`diff -u` per file) shows every pi-ai file this package consumes
  byte-identical to 1.9.0 — `dist/compat.js`, `dist/index.js`,
  `dist/models.js`, `dist/api/openai-completions.js`,
  `dist/api/simple-options.js`, `dist/utils/transcript.js`,
  `dist/utils/overflow.js`, `dist/utils/retry.js`, `dist/types.d.ts` and
  `dist/index.d.ts` — and so is the #58 re-verification trigger: no live probe,
  no quota spent. What moved is inert for NaN: `dist/utils/version.js`
  (`PI_AI_VERSION` bump), the third-party provider catalogs
  (`providers/data/{together,openrouter,radius,…}.json`, other vendors'
  pricing), and on pi-coding-agent `dist/core/model-resolver.js` (one line: the
  Radius virtual default `balanced` → `deepseek-v4.1-flash`, third-party),
  `dist/core/agent-session.js` (the system prompt now names the model in a
  `model` section — host-side; upstream notes it fixes Qwen4 35B A3B skipping
  reasoning on ~half its agent turns, which also helps NaN's `qwen4-35b-a3b`),
  extension type exports (additive `SystemPromptModel`) and Radius/settings
  surfaces this package never imports. The version pins in
  `test/pi-ai-1-9-0-contract.test.ts` became floor checks (PI_AI_VERSION ≥
  1.9.0; pi-coding-agent within 1.9.x), leaving the NaN-facing invariant pins
  byte-unchanged. Regression test: that file. Verified on top of PR #95.

- **pi 1.9.0 / pi-ai 1.9.0 compat** (verified 2026-12-09, the baseline before
  1.9.1; devDependencies 1.8.0 → 1.9.0, package 1.8.3 → 1.9.0, peer range
  unchanged at `^1.4.0` because nothing here needs 1.9.0). **No `src/` change,
  no `scripts/` change:** the tarball diff (`npm pack`, 1.8.0 vs 1.9.0,
  `cmp`/`diff -u` per file) shows pi-ai `dist/index.js`, `dist/models.js`,
  `dist/api/openai-completions.js`, `dist/api/simple-options.js`,
  `dist/utils/transcript.js`, `dist/utils/overflow.js`,
  `dist/image-models.js`, `dist/env-api-keys.js` and
  `dist/providers/data/deepseek.json` byte-identical, and pi-coding-agent
  `dist/core/provider-composer.js`, `dist/core/extensions/loader.js` and
  `dist/index.d.ts` byte-identical too. What DID move, and why it does or does
  not touch this package:
  - `dist/utils/retry.js` adds three Google AI Ultra allowance patterns
    (`reached (?:your monthly|today's) .*?(?:allowance|limit)`,
    `Monthly Google AI Ultra allowance reached`, `is not available on the
Google AI Ultra plan`) to `NON_RETRYABLE_PROVIDER_LIMIT_ERROR_PATTERN` —
    a Google monthly allowance is an account limit, not a transient throttle.
    `RETRYABLE_PROVIDER_ERROR_PATTERN` is unchanged, so every NaN invariant
    holds: the deterministic NaN 400 stays non-retryable, `Stream ended
without finish_reason` (#2) and `upstream_error: upstream SSE stream
failed` (#12605) stay retryable, and the three Google patterns capture no
    NaN message. Pinned in `test/pi-ai-1-9-0-contract.test.ts`.
  - `dist/types.d.ts` adds the `google-interactions` API and
    `google-ai-ultra` provider (unrelated to NaN), and optional `rank?`/`label?`
    on `BaseModel` (cosmetic ordering/note fields for model lists). **Not
    adopted** — no real motive today; the issue's §3 records the one future
    candidate (labeling uncatalogued live placeholders) and why it waits.
  - pi-coding-agent `dist/core/model-runtime.js` only appends the
    google-ai-ultra builtin provider; `dist/core/model-resolver.js` becomes
    rank-aware in fuzzy lookups (lowest rank wins). NaN registers no `rank`,
    so its models are unaffected. `provider-composer.d.ts` gains JSDoc and the
    two optional fields; `provider-composer.js` is byte-identical.
  - **The #58 mid-convo re-verification trigger does NOT fire:**
    `utils/transcript.js` and `api/openai-completions.js` are byte-identical
    1.8.0→1.9.0, so the adopted `supportsMidConvoSystemMessages` probes stay
    valid. No live probe was run; no quota spent.
  - The 1.8.0 contract suite keeps its NaN-facing pins (retry, overflow,
    mid-conversation transcript); only its version pins became floor checks
    (`>= 1.9.0`), and `test/pi-ai-1-9-0-contract.test.ts` carries the new
    version pins. Regression test: that file. Issue #84.

- **pi 1.8.0 / pi-ai 1.8.0 compat** (verified 2026-12-03, the baseline before
  1.9.0; devDependencies 1.7.0 → 1.8.0, package 1.7.2 → 1.8.0, peer range
  unchanged at `^1.4.0` because nothing here needs 1.8.0). **No `src/` change,
  no `scripts/` change:** every symbol `src/` imports still exists, and a
  tarball diff (`npm pack`, 1.7.0 vs 1.8.0) shows `dist/compat.js`,
  `dist/index.js`, `dist/models.js`, `dist/api/simple-options.js` and
  `dist/utils/transcript.js` byte-identical, while pi-ai's `compat.d.ts`,
  `api/openai-completions.d.ts` and `index.d.ts` are byte-identical too. What
  DID move, and why it does or does not touch this package:
  - `dist/api/openai-completions.js` changes 7 lines: streamed
    `reasoning_details` deltas now go through `parseOpenAIReasoningDetail`
    (signature-only `reasoning.text` becomes `text: ""`) and merge only when
    the `index` matches — OpenRouter/Bifrost shaping. NaN replays
    `reasoning_content`, untouched.
  - `RETRYABLE_PROVIDER_ERROR_PATTERN` gains `upstream.?sse.?stream.?failed`
    (#12605, "upstream_error: upstream SSE stream failed"),
    `^throttling error:` (Bedrock's `ThrottlingException` prefix, anchored and
    case-insensitive) and `provider stopped with: malformed_response` (#12622,
    Gemini). The first is **directly relevant**: NaN's LiteLLM gateway closes
    SSE streams mid-turn (issue #2), so that drop is now retried with no
    package change; the NaN-facing pins live in
    `test/pi-ai-1-8-0-contract.test.ts`. The deterministic NaN 400 stays
    non-retryable and the truncated-stream error stays retryable.
  - `utils/overflow.js` gains one pattern, `/decoded body exceeds \d+ bytes/i`
    (OpenCode Go byte-size limit). It does not capture a NaN message, so the
    #3/#18 classifiers are untouched and still needed.
  - `dist/types.d.ts` adds `KnownImageApi "openrouter-chat-images"` (the old
    `openrouter-images` stays) and `sessionId?` on
    `ProviderRequestOptions`/`ImagesOptions`; `pi-coding-agent`'s
    `dist/index.d.ts` only ADDS `UsageRecord`, `SHELL_COMMAND_ENV_VAR` and
    `ShellConfig`. Both are additive for `nan-images` and the extension API.
  - **MCP config types are re-derived from the published `mcp.json` schema**
    (`core/mcp-servers.d.ts` → `mcp-config-schema.ts`: `MCP_EXPOSURES` gains
    `deferred`/`hidden`, `MCP_EXPOSURE_ALIASES` added). This package registers
    no MCP server since issue #85, so the surface is unused here; the `deferred`
    exposure is what the native `nan_stt`/`nan_embed`/`nan_rerank` tools use at
    the `pi.registerTool()` level.
  - **`supportsMidConvoSystemMessages` is NOT new in 1.8.0** — the compat key,
    `resolveTranscript(context, getCompat(model).supportsMidConvoSystemMessages)`
    (`api/openai-completions.js:80`) and `collapseSystemMessages` exist on
    1.7.0 too. 1.8.0 only moves the value inside its own
    `providers/data/deepseek.json` (`chat:deepseek-v4-pro` true → absent,
    `chat:deepseek-flash` absent → true). **The flag is now ADOPTED by issue
    #58** (the gate #56 §4 named — a maintainer-approved live probe — was met on
    2026-12-03): every catalog chat model declares it, `true` for the twenty ON
    ids (the ten approved in issue #58 §1, `qwen4-35b-a3b`, `hy4`/`hy4-flash`
    probed on 2026-12-11 under the #101 verify's advisory 3, and the seven
    December models probed the same day for the issue #59 closure) and `false`
    only for `deepseek-v4-pro` (upstream #12658 collapses it on purpose).
    Probed live in total: five on 2026-12-03, `qwen4-35b-a3b` on 2026-12-04, and
    every other ON id on 2026-12-11 — the five that had only family/upstream
    provenance re-verified, the seven December models measured for the first
    time. **Issue #59 is closed by that run**, and its §3 growth rule is what
    decided the cost: a backend that reports no cache at ~470 tokens must be
    re-measured at ~5.6–7.3k before its delta is called neutral, which is where
    `gpt-6.1-terra`/`gpt-6.1-sol` (0 collapsed → 5,619 in place), `claude-haiku-5-5`
    (0 → 6,932) and `glm5.4` (0 → 448) showed their real gain while
    `claude-sonnet-5-5`/`claude-opus-5-5` stayed 0/0 with the warm-up proving the
    metric works, and `gpt-6-astra` reported no cache on any shape — unmeasured
    rather than neutral. The `hy4` probe also measured its `off` map:
    `reasoning_effort: none` returned 0 reasoning tokens against 45 for
    `minimal` and 48 omitted, so the endpoint's absent
    `supports_none_reasoning_effort` is silence, not a negative. The mechanism is
    pinned in `test/pi-ai-1-8-0-contract.test.ts` (flag absent or false → one
    leading system message carrying the later text; flag set → the later
    message stays in place).
  - `mcp.json` `$schema`: pi 1.8.0 prescribes
    `"$schema": "https://pi.dev/schemas/mcp.schema.json"` and ships
    `schemas/mcp.schema.json` with that `$id`, but the URL answered **404** on
    2026-12-03 while `schemas/theme.schema.json` and
    `schemas/settings.schema.json` answered 200 — a pi.dev publish gap, not a
    wrong id. Both READMEs document the line as pi does.
    Regression test: `test/pi-ai-1-8-0-contract.test.ts`. Issue #56.

- **pi 1.7.0 / pi-ai 1.7.0 compat** (verified 2026-11-28, the baseline before
  1.8.0; devDependencies 1.6.0 → 1.7.0, package 1.6.4 → 1.7.0, peer range
  unchanged at `^1.4.0` because only the image options are new and they are
  read defensively). pi-ai `index.d.ts` only ADDS `PiImage*`/`PiDecision*` type
  re-exports, `compat.d.ts` and `api/openai-completions.d.ts` are byte-identical
  to 1.6.0, and every symbol this package imports still exists
  (`getAgentDir`, `readStoredCredential`, `ProviderConfig`, both
  `registerProvider` overloads, `registerMcpServer`/`unregisterMcpServer`;
  MCP config types unchanged). What DID move:
  - **Telemetry removed** (`/api/report-install`, `Settings.enableInstallTelemetry`,
    `SettingsManager.get/setEnableInstallTelemetry()`, `PI_TELEMETRY`), and
    `getClientIdentity(settingsManager)` became `getClientIdentity()` which always
    sends `PI_ATTRIBUTION`. The attribution gate therefore no longer reads the
    removed setting on 1.7: `src/attribution.ts` owns
    `NAN_NO_ATTRIBUTION` (any of `1`/`true`/`yes`/`on` disables the header) and
    still honors `enableInstallTelemetry: false` on pi 1.4–1.6 hosts
    (`resolveProviderAttributionEnabled`). Without that change the old gate
    silently became a permanent "enabled" on 1.7, re-identifying users who had
    opted out.
  - **`ImagesOptions` gained `aspectRatio` and `size`** (1.6.0 had neither), and
    codemode 1.7 accepts `models.generateImages(model, ctx, { aspectRatio, size })`
    — it validates that exact key set (so `n`/`seed`/`guidance` remain
    extension-only) and forwards `{ ...options, signal }` into
    `ProviderImages.generateImages`. NaN accepts only a `WxH` canvas (sides
    divisible by 16, 256–1536, ratio 1:3–3:1; `auto` allowed), so
    `src/images.ts` resolves `options.size` (validated) and
    `NAN_ASPECT_RATIO_SIZES` (1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3) before falling
    back to `metadata.size`; an unusable value fails locally instead of spending
    one of the 100 monthly image requests on a guaranteed 400. "Divisible by 16"
    is a grid, not a multiple test (package 1.7.1): `1024x1008` = 63 × 16 is a
    valid canvas, so the check is `side % 16 === 0` and the range check is
    separate — the pre-1.7.1 `side % 16 !== 0` only admitted multiples of 1024.
    The maxTokens budget is an entry-point fact on pi-ai 1.7's
    openai-completions path: the bare `stream()` feeds `options` straight into
    `buildParams`, so an explicit `options.maxTokens` is sent verbatim and an
    absent one sends no budget field at all, while `streamSimple()` — the
    entry real sessions reach through `ModelRuntime.streamSimple` — runs
    `buildBaseOptions`, whose budget is
    `clampMaxTokensToContext(model, context, options?.maxTokens ??
model.maxTokens)`: the ceiling is always on the wire there, clamped to the
    room left (pi-ai `api/simple-options.js:31-56`,
    `api/openai-completions.js:457-462`). pi's agent loop sets no `maxTokens`
    of its own, so what gets clamped is the catalog ceiling. Both entries are
    pinned by `test/pi-ai-1-7-0-contract.test.ts` (the entry-point pin added
    in 1.7.2: the earlier record denied the `buildBaseOptions` run the
    `streamSimple` entry makes).
  - **`onResponse` fires once per attempt, error responses included**
    (`onErrorResponse` in `utils/provider-retry.js`, wired by
    `api/openai-completions.js`); 1.6.0 called it only after the retry loop.
    `src/cache-anomaly.ts` already overwrote `cf-ray` on every callback, so the
    last (real) response owns it — pinned by `test/issue-35-cache-anomaly-capture.test.ts`.
    The #49 tap stays necessary: the hook has no per-attempt start time, attempt
    number or payload size.
  - Reasoning replay metadata is now encoded in `thinkingSignature`
    (`encodeThinkingSignature`: field/details/opaque) and decoding is backward
    compatible — a 1.6.0 session's plain field name decodes to `kind: "field"`
    and NaN keeps replaying `reasoning_content`, so nothing changed on the wire.
  - Looked relevant, is not: `cost.imageOutput`/`Usage.imageOutput` (catalog cost
    is pinned to 0, NaN bills credits), the new canonical `pi-image` API
    (`POST <baseUrl>/image`; NaN has no such endpoint — `nan-images` stays),
    `compat.supportsReasoningReplay` (read only by
    `api/bedrock-converse-stream.js`), `--agent-dir` (the artifacts call
    `getAgentDir()` per record, no module-load cache), and `models.js` merging the
    dynamic store once per publish (`getModels()` hot path, #12311) — a dynamic
    entry still REPLACES the baseline by id+type, so the #19 read-time overlay is
    still required.
    Regression tests: `test/pi-ai-1-7-0-contract.test.ts` (per-attempt
    `onResponse`, legacy `thinkingSignature` replay), plus the image and
    attribution groups. Issue #54.

- **pi 1.6.0 / pi-ai 1.6.0 compat** (verified 2026-11-21; devDependencies
  1.5.1 → 1.6.0, package 1.5.8 → 1.6.0, peer range
  unchanged at `^1.4.0` because nothing here needs 1.6.0). **No `src/` change:** pi-ai
  `dist/index.d.ts`, `dist/compat.d.ts`, `dist/api/openai-completions.d.ts` and
  pi-coding-agent `dist/index.d.ts` are byte-identical to 1.5.1, and a base-vs-change
  capture of every catalog model × `off`/`low`/`max` (tool history + thinking blocks
  included) is byte-identical on the wire. What DID move, and why it does or does not
  touch this package:
  - `detectCompat()` now defaults `supportsDeveloperRole` to **true only for
    api.openai.com** (#10741), sending `system` everywhere else. The generated catalog
    pins `supportsDeveloperRole: false` per entry, so NaN's wire never moved — pinned by
    `test/pi-ai-1-6-0-contract.test.ts`.
  - `parseChunkUsage` falls back to a **top-level `usage.reasoning_tokens`** when
    `completion_tokens_details.reasoning_tokens` is absent (0 on 1.5.1). NaN reports the
    nested field, so this is tolerance only.
  - `RETRYABLE_PROVIDER_ERROR_PATTERN` gains `connection.?closed`, bare
    `ECONNRESET|ECONNABORTED|ECONNREFUSED|ETIMEDOUT|EPIPE` (lookaround-guarded),
    `connection reset by peer` and the Codex websocket lifetime text (#12064, #12128,
    #12124). Directly relevant to NaN's LiteLLM gateway, which closes SSE streams
    mid-turn (issue #2): those drops are now retried with no package change. The
    deterministic NaN 400 stays non-retryable.
  - `constrained-sampling.js` rejects schema nodes without `type` in strict mode
    (#12049). Unreachable for NaN: `openai-completions` keeps
    `supportsStrictMode: false` in `detectCompat()`, so no `strict` field is ever sent
    (pinned by the same contract test). The `supportsStrictMode` compat key itself is
    documented and added to the Mistral schema only.
  - pi-coding-agent: the **breaking** change (extension components `render()` returning
    `readonly string[]`) does not apply — this package registers no TUI components;
    `core/model-resolver.d.ts` drops `resolveModelScope` / `restoreModelFromSession`
    (never imported); `ExtensionRuntime.reportError` is additive. Upstream fixes that
    help NaN users: MCP `tool_search` tools survive resume/`/reload`, and
    `AgentSession.reload()` emits `session_start` again under
    `bindExtensions({})`, so the media MCP server reconnects.
  - `env-api-keys.js` gains the Qwen Token Plan per-plan variables; `PI_AI_VERSION` is
    `1.6.0`. Neither is used by this package.
    Regression test: `test/pi-ai-1-6-0-contract.test.ts` (RED on 1.5.1 for the flat
    reasoning-token and retry-coverage groups, green on 1.6.0). Issue #45.

- **pi 1.4.0 / pi-ai 1.4.0 compat** (verified 2026-10-24): devDependencies bumped 1.3.0 → 1.4.0; **the peer range floor rose to
  `"^1.3.0"`** and the version-gated cross-model thinking guard plus
  `src/pi-ai-version.ts` were REMOVED as scheduled (pi-ai >= 1.3.0 drops
  cross-model thinking itself). The pi-ai 1.4.0 type surface only ADDS exports
  (`utils/identity.ts`: `ClientIdentity`/`UserAgentMode`/`PI_ATTRIBUTION`, and
  `PI_AI_VERSION`); `compat.d.ts` and `api/openai-completions.d.ts` are
  byte-identical to 1.3.0. `transform-messages.js` (cross-model thinking drop)
  is identical to 1.3.0 → `CROSS_MODEL_GUARD_PI_AI_CEILING` stays `1.3.0`.
  The `thinkingLevelMap.off` branch in `buildRequest` still fires (~line 665).
  Attribution headers moved to `options.identity` (`getIdentityHeaders`);
  `before_provider_headers` no longer sees OpenRouter/NVIDIA/OpenCode headers
  (this package never used the hook). `RETRYABLE_PROVIDER_ERROR_PATTERN`:
  status codes now wrapped in `(?<![a-z0-9])…(?![a-z0-9])` lookarounds plus
  more upstream-failure wordings — upstream-side, relevant to the LiteLLM
  gateway. Upstream fixes benefiting NaN users: whitespace-only tool output no
  longer 400s on OpenAI Completions (#8720); sessions survive output-limit
  cutoff recovery (#11227). pi 1.4.0 fixes extension imports of
  `@earendil-works/pi-ai/models` (#11156) — `clampThinkingLevel` usable on
  pi >= 1.4.0 hosts, subpath imports still avoided (peer floor >= 0.99.0).
  All tests + typecheck pass against 1.4.0. **New in this release:**
  `src/attribution.ts` attaches `X-Pi-Provider:
gtrabanco/pi-nan-provider@<version>` to every registered model (pi-ai
  merges `model.headers` over identity headers on 0.99.1 and 1.4.0 alike),
  covering baseline, live merge, placeholders, overlay, image models and the
  `/nan-usage` fetch; omitted silently when the version is unreadable, and
  GATED on `NAN_NO_ATTRIBUTION` plus pi's legacy `enableInstallTelemetry`
  setting (privacy: the header identifies the package; gate evaluated live on
  every read, installed by the extension entrypoint via
  `configureProviderAttribution`, stripped on read paths by the overlay wrappers
  when disabled). See the 1.7.0 bullet for why the setting alone stopped being
  enough.

- **pi 1.3.0 / pi-ai 1.3.0 compat** (verified 2026-10-15): devDependencies bumped 1.2.0 → 1.3.0; the peer range stays
  `">=0.99.0 <2"`. The pi-ai 1.3.0 `compat.d.ts` and `api/openai-completions.d.ts`
  surfaces are byte-identical to 1.2.0; `index.d.ts` only drops the
  `utils/assistant-message-frame` re-export (unused here), and the
  `thinkingLevelMap.off` branch in `buildRequest` still fires. **pi-ai 1.3.0 lands
  the upstream fix for issue #3**: `transformMessages` now DROPS cross-model
  `thinking` blocks (`if (!isSameModel) return []`) instead of downgrading them to
  unbounded text — the cross-model-thinking guard was therefore VERSION-GATED
  (`CROSS_MODEL_GUARD_PI_AI_CEILING = "1.3.0"`; registers only on hosts older than
  that, unknown version keeps it on) and was REMOVED in package 1.4.0 (peer floor
  raised to `>=1.3.0`, as scheduled). `RETRYABLE_PROVIDER_ERROR_PATTERN`
  expands with gateway/upstream wording ("service is temporarily unavailable" #10965,
  upstream wrapper text #10842) and #10926 fixes OpenAI-compatible streams where
  LiteLLM sends reasoning and content in the same chunk — both relevant to NaN's
  LiteLLM gateway, both upstream-side. Package tests (319) and typecheck pass against
  1.3.0; the issue-3 acceptance tests were re-pointed at the new upstream reality
  (thinking scenario pins pi-ai's drop; the opaque-400 reclassification contract is
  exercised via oversized user content pi-ai cannot shrink).

- **pi 1.2.0 / pi-ai 1.2.0 compat** (verified 2026-10-14): the peer range stays `">=0.99.0 <2"` (1.2.0 is inside it). The pi-ai
  1.2.0 index/compat type surface is byte-identical to 1.0.0 (`index.d.ts` diff is
  empty); the only additions are `KnownProvider` gaining `"azure"` (renamed from
  `"azure-openai-responses"` in pi 1.0.3 — not used here), a new
  `"openai-decisions"` classifier API, `SamplingParams`/`SamplingParamsByThinkingLevel`
  type aliases (fields pi-ai already honored; `models.json`-only), and a new
  optional `RefreshModelsContext.baseUrl`. `ThinkingLevelMap`, `ImageModel`,
  `ImageApi`, `OpenAICompletionsCompat`, `createProvider`, `envApiKeyAuth`,
  `registerMcpServer`/`unregisterMcpServer` and `registerVirtualModel` are all
  unchanged, and the `thinkingLevelMap.off` branch in `buildRequest` still fires
  at `api/openai-completions.js` ~line 719. The package's tests (328) and
  typecheck pass against 1.2.0 unchanged; the upgrade is devDependency-only.

- **pi 1.0.0 / pi-ai 1.0.0 compat** (verified 2026-10-01): the peer range was
  widened to `">=0.99.0 <2"` (from `">=0.99.0 <1"`); the pi-ai 1.0.0
  index/compat/types type surfaces are identical to 0.99.1 (the release only adds
  a `./models` subpath, Anthropic federation env consts, and a z.ai CN overflow
  pattern); the package's tests and typecheck pass against 1.0.0 unchanged.
