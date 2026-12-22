# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.11.0] - 2026-12-22

### Changed

- Re-align the release line with pi 1.11.0 (pi shipped a MINOR): the same #128 adoption content already shipped in 1.10.11 is republished under the pi-minor-aligned version 1.11.0. No code change; the pi/pi-ai 1.11.0 re-verification gate is green (contract suite, bun test, typecheck). (#128)

## [1.10.11] - 2026-12-22

### Added

- Adopt pi-ai 1.11.0 cache family for NaN: the Claude 5.5 trio carries Anthropic cache typing (cacheControlFormat anthropic + supportsLongCacheRetention + promptCacheKeyMode enabled) with promptCache {short:300, long:3600} so pi's cache-warmer schedules refreshes; the sanitizer preserves injected cache_control blocks on text parts; cost.cacheRead/cacheWrite carry the dashboard per-1M credit rates on the 16 credit-billed models (USD slots stay 0, /v1/usage remains the billing truth); supportsMidConvoToolAdditions true on the #58-bis-probed ids (deepseek-v4-flash, qwen4-35b-a3b, qwen4-max). (#128)
- Adopt pi-ai 1.11.0 cache family on NaN: the Claude 5.5 trio carries the Anthropic prompt-cache typing (cacheControlFormat anthropic, supportsLongCacheRetention, promptCacheKeyMode enabled) plus promptCache TTL tiers {short:300, long:3600} so pi's cache-warmer schedules its max_tokens:1 refreshes; cost.cacheRead/cacheWrite now carry the per-1M CREDIT rates from the maintainer's Credit packs dashboard (16 credit-billed models, membership models stay 0, USD slots stay 0) so the warming economics gate opens; midConvoToolAdditions (#58-bis) ON for deepseek-v4-flash, qwen4-35b-a3b and qwen4-max after the owner-approved live probes (cache_control/prompt_cache_key accepted with cached_tokens reported, tools appearing mid-conversation answered 200 with tool_calls); the sanitizer now preserves injected cache_control labels on text parts and tools while keeping the strict shape byte-identical for unlabeled models. (#128)

## [1.10.10] - 2026-12-21

### Added

- Dedicated GPU endpoints surface as pi chat models: GET /dedicated/v1/models merged at refresh (personal key, base_model name, placeholder limits), chat over the usual /v1/chat/completions URL with the dedicated-mode sanitizer (no tools/reasoning/remote images), ids survive filterModels/overlay. (#121)
- Add the /nan-gpu command, twelve deferred nan_gpu_* tools over the nan GPU CLI with deterministic policy and human approval, /nan-mcp GPU gate, /nan-settings nanGpuShell shell block, and the /nan-usage dedicated GPU section. The GPU plane is keyed by NAN_GPU_KEY only (D-120-17, owner decision): no NAN_API_KEY fallback, gate refusal reason, and the /nan-usage dedicated read + CLI enrichment key on it. CORRECTION (2026-12-21, NaN support): the GPU plane rides the personal key — NAN_GPU_KEY is reverted; GPU reads (status, usage dedicated section, model-refresh list) authenticate with the same NAN_API_KEY/stored credential as chat, and the GPU gate is the #120 toggle alone. (#120)

## [1.10.9] - 2026-12-20

### Fixed

- Add the in-process admission layer (shadow + enforce) with an exact per-key 60 s window, bounded FIFO wait, throttle/quota 429 classification, admission_wait_ms evidence and /nan-settings admission. (#123)

## [1.10.8] - 2026-12-19

### Fixed

- Make the reasoning-only circuit breaker threshold configurable via NAN_REASONING_BREAKER_THRESHOLD and the persisted nan-provider.json entry, and scope the breaker to models registered by this provider. (#73)
- Extend the reasoning circuit breaker to /v1/responses streams closed without a terminal event (attributed non-retryable failure with cf-ray/attempt_n/duration/call-id) and add the /nan-debug responses_stream_without_terminal_event error subtype. (#116)
- Add the deterministic /nan-feedback flow, deferred nan_feedback tool, thin published skill and /nan-settings feedbackModel, and harden the shared feedback client with burst spacing, one in-flight send, a single 503 busy retry and the token-pack clarification. (#119)
- Anchor the feedback burst wait to the most recent send: after five consecutive sends fewer than 10 s apart the next send waits until 10 s have passed since the latest one (EV-2026-12-19 A1), instead of a refill rate measured from the first send. (#119)

## [1.10.7] - 2026-12-18

### Fixed

- Make the reasoning-only circuit breaker threshold configurable via NAN_REASONING_BREAKER_THRESHOLD and the persisted nan-provider.json entry, and scope the breaker to models registered by this provider. (#73)
- Extend the reasoning circuit breaker to /v1/responses streams closed without a terminal event (attributed non-retryable failure with cf-ray/attempt_n/duration/call-id) and add the /nan-debug responses_stream_without_terminal_event error subtype. (#116)

## [1.10.6] - 2026-12-15

### Changed

- **Typechecking runs through `bun check --incremental` instead of
  `bunx tsc --noEmit`.** The `typecheck` script name is unchanged — the
  pre-push hook, CI and every doc/citation keep invoking
  `bun run typecheck` — only the command moved. A warm check of the tree
  takes ~40 ms instead of tsc's full pass; cold checks use all CPU cores.
  The incremental cache lives in Bun's global state, not the git tree.
- **Formatter: `bun fmt`** (`scripts.fmt`) plus a `fmt:check` counterpart
  (`bun fmt --check`) for gates. The 2026-12-15 tree currently has ~250
  already non-conforming files (mostly `docs/` ledgers and historical
  session logs), so `bun fmt` is NOT wired into the pre-push gate yet — run
  it deliberately; a gate wiring after a normalization pass would be a
  separate change.

## [1.10.5] - 2026-12-15

### Fixed

- **`-responses` twins answer 403 and the cached catalog ignored the tool
  pins** ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).
  NaN upstream only knows the base model id, so a payload carrying
  `gpt-6.1-sol-responses` answered HTTP 403 `This API key does not have access
to the requested model`; the shared wrapper now rewrites a twin's outgoing
  `model` to its catalog `twinBaseId` before any caller `onPayload` sees it
  (non-twin payloads stay byte-identical). A second repair pins sol/astra with
  `toolsNeverOnChat` and applies the catalog tool pins whenever the wire
  publishes no `function_calling_endpoints` (cached catalog or silent row):
  terra `drop-unless-effort-none`, sol/astra `drop`, unmeasured ids `keep`.
  Models travelling by `openai-responses` never take the chat tool policy.
- **Responses twins now inherit the base row's live capabilities and are
  overlaid when stale** ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).
  `applyOverlay` skipped every `openai-responses` entry, so a persisted stale
  twin kept old limits/`thinkingLevelMap`/`compat` after an upgrade; and
  `applyLiveCapabilities`/`mergeLiveWithGenerated` stopped at the chat entry,
  so live `/v1/models` limits and flags never reached the twin. The overlay now
  includes `openai-responses`, and twins resolve their base id's live row when
  they have none of their own (own row wins; measured pins follow the base id).
- **Reasoning-only stream guard covers the `/v1/responses` route**
  ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)). A live probe
  of the route on 2026-12-15 measured the reasoning-only cut as
  `response.incomplete` with `incomplete_details.reason: "max_output_tokens"`
  and the marker nested at `response.nan_truncation.reason:
"reasoning_only_stream"`. The guard only read top-level chunk fields, so the
  `-responses` twins could hit the #21/#63 wedge without the rewrite; nested
  detection is now checked alongside the chat top-level marker (the #21/#63
  breaker and the chat path are unchanged).

## [1.10.4] - 2026-12-15

### Fixed

- **`/v1/responses` reasoning items lose `status` before replay**
  ([#112](https://github.com/gtrabanco/pi-nan-provider/issues/112)).
  NaN emits `type: "reasoning"` items with `status: "completed"` and rejects
  that field when the client resends the item inside `input`
  (`400 Unknown parameter: 'input[N].status'`), while `message` and
  `function_call` items accept it. pi-ai stores the reasoning item in the
  thinking block's signature and replays it verbatim, so multi-turn sessions on
  the `-responses` twins wedged on the second turn. The shared payload
  sanitizer now processes responses-shaped payloads (`input` array, no
  `messages`) and strips `status` from `type: "reasoning"` input items only,
  keeping `encrypted_content`, `id`, `summary` and every other field; the chat
  sanitizer path is unchanged.

## [1.10.3] - 2026-12-15

### Fixed

- **`gpt-6.1-terra` keeps its chat function tools exactly at
  `reasoning_effort: none`** ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)).
  The 2026-12-14 wire-only reading dropped `tools` for terra on every request;
  the 2026-12-15 live probes re-measured the card's condition: HTTP 200 with
  `finish_reason: "tool_calls"` at `none` (streaming included) and HTTP 400 at
  `low`/`medium`/`high`/`xhigh`. The tool policy is now effort-conditional for
  terra — the sanitizer reads the outgoing payload's own resolved
  `reasoning_effort` (`thinkingLevelMap.off` → `"none"`), keeps `tools` only at
  `none`, and still drops them everywhere else. `gpt-6.1-sol`, `gpt-6-astra`
  and uncatalogued responses-only ids keep the unconditional drop.

### Added

- **`/v1/responses` transport twins for the closed GPT trio and `glm5.4`**
  ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)).
  `gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`, `gpt-6-astra-responses`
  and `glm5.4-responses` duplicate their base catalog entry with
  `api: "openai-responses"`, streamed through pi-ai's native Responses API
  (resolved from the same host-pinned pi-ai instance as the completions
  factory; both apis share the wrapper chain). A session picks the transport by
  model id: `nan/gpt-6.1-terra` is plain chat at reasoning on (tools with
  `thinking: off`), while its twin runs tools with reasoning on — the route a
  real-session workaround proved against the same base URL and key. Twins
  surface exactly while their base id is a live `/models` id and share its
  limits, ladder and modalities. The `/v1/responses` route's
  mid-conversation-system, stream-cut marker, usage reporting, cache fields
  and error shapes remain **unmeasured** (no probe was run).
- **The facts carry the reasoning-mode condition**:
  `NAN_MODEL_FACTS["gpt-6.1-terra"].toolCalling` moves to
  `openai-tools-reasoning-only` (superseding the 2026-12-14 wire-only reading)
  and the four twins declare `openai-responses`; the union and the
  `issue-110` provenance citation ship with them.

## [1.10.2] - 2026-12-14

### Added

- **The live capability row now gates the tool surface per endpoint**
  ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) addendum,
  2026-12-14). `GET /v1/models` publishes `function_calling_endpoints` on 21 of
  its 28 rows, which separates "the model supports tools" from "this endpoint
  accepts tools". A chat model whose list omits `/v1/chat/completions` —
  `gpt-6-astra`, `gpt-6.1-sol` and `gpt-6.1-terra` today — is served without a
  `tools` payload instead of provoking the gateway's `400 param=tools`; a row
  that publishes no list is _unmeasured_ and keeps its tools. pi-ai exposes no
  "tools unsupported" flag, so the drop happens at the payload boundary the
  sanitizer already owns, and `NAN_MODEL_FACTS[id].toolCalling` records the
  distinction instead of a silent `false`.
- **Wire-measured values beat the snapshot at serve time** (the 2026-12-14
  precedence contract). `applyWireCapabilities` — shared by the live merge and
  the read-time overlay — moves `reasoning`, `input`, the mid-conversation
  compat flag, the offered effort levels and the limits when the row publishes
  a present, well-typed value, so a model stays current without a release. The
  measured `mimo-v2.6-flash` pin still applies last, and `models.json` /
  `NAN_MIDCONVO_SYSTEM` still compose above the provider. A `null`/absent cell
  never overwrites the catalog: absence is unmeasured, never `false`.

### Changed

- **`qwen3.8-max` sends the classic `max_tokens` again.** It carried
  `max_completion_tokens` from 2026-11-17 on the card's "bounds the visible
  answer only" sentence; a 32/32 probe (2026-12-11) showed reasoning cut at the
  ceiling, and NaN answered on 2026-12-14 that their `visible_answer` value for
  this model was not measured by them and that it must be treated as `total`
  until they re-measure. No catalog entry opts out of the classic field any
  more; the per-model sanitizer exemption stays for a `models.json` opt-in.
- **`gpt-6.1-terra` becomes `responses-only` and the Claude trio records no
  structured output**, both from the 2026-12-14 wire and the same precedence
  rule. The cards had said terra accepts function tools on
  `/v1/chat/completions` with reasoning off, and that Claude supports
  `json_schema`; the wire publishes `/v1/responses` only (with
  `supports_function_calling: false`) for terra and no response schema for the
  Claude models. A measured `false` now wins over a manual value, so the facts
  and the served behaviour follow the wire; the card claims stay in the entry
  notes with their dates. `parallelToolCalls` is measured (not
  `"unmeasured"`) on the seven December ids.

## [1.10.1] - 2026-12-12

### Added

- **The media endpoints are a typed, programmatic API**
  ([#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)).
  `nanEmbedRaw` and `nanRerankRaw` are exported from the package root and return
  the parsed gateway payload — `data[].embedding` plus `usage`, and
  `results[].index`/`relevance_score` — instead of the conversation summary a
  tool must return. `nanEmbed`/`nanRerank` are now built on them, so there is one
  POST and one `nanRequest` transport (auth, validated base URL, timeout, abort
  signal) with no second way to get a NaN credential wrong. Per-request by
  design: no batching, no pacing, no retry — the consumer owns those, and
  `fetchImpl` is where a paced transport plugs in. The media gate keeps
  governing only the tool surface: `NAN_MEDIA_MCP=0` / `/nan-mcp disable` hides
  the five tools and leaves the export callable. `encoding_format` decides the
  vector type at compile time (`number[]` for `float`, `string` for `base64`).
  Tool output, wire bodies and error strings are byte-identical: a differential
  against 1.10.0 over every untouched behaviour (both request bodies, the Bearer
  header, the embed summary including its base64 quirk, the rerank lines, the
  `No results` fallback, the no-key error and a 401) differs in zero lines.

### Fixed

- **The base64 embed summary no longer reports a character count as
  "dimensions"** (known-1 from
  [#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)). With
  `encoding_format: "base64"` the summary now reads `base64 payload (N chars)`
  instead of printing the blob's character length as a dimension count. The
  payload shape is still unmeasured against the live gateway, so the summary
  names the payload rather than decoding or guessing dimensions; the float-mode
  summary literal is byte-identical, and the tool description and both README
  tool rows say the same now.

## [1.10.0] - 2026-12-12

### Changed

- **Adopted pi 1.10.0 / pi-ai 1.10.0** ([#105](https://github.com/gtrabanco/pi-nan-provider/issues/105)).
  `devDependencies` move from 1.9.1 to 1.10.0, the package version takes
  `1.10.0` because pi shipped a minor, and the peer range stays `^1.4.0`.
  Tarball diff (`npm pack` + `cmp`) over the consumed surface: every pi-ai file
  this package reads is byte-identical to 1.9.1; the only pi-ai type change is
  the additive `AnthropicMessagesSettings` re-export. pi-coding-agent changes
  the extension loader (pending namespaces, resource-path dedup) and adds the
  `PendingNamespace` type; the BREAKING `codemode` `reachesTools` change does
  not apply because every tool here registers synchronously inside the awaited
  factory. The #58 mid-conversation re-verification trigger does not fire
  (`utils/transcript.js` and `api/openai-completions.js` are byte-identical),
  so no live probe was run and no quota was spent. Empirical gate with the bump
  and no `src/` edit: the suite and `bun run typecheck` pass. New
  `test/pi-ai-1-10-0-contract.test.ts` (RED on 1.9.1 by construction);
  `test/pi-ai-1-9-0-contract.test.ts`'s pi-coding-agent case became a plain
  `>= 1.9.0` floor.
- **The overflow estimate now measures UTF-8 bytes** ([#105](https://github.com/gtrabanco/pi-nan-provider/issues/105),
  Part C.2.1). `estimateRequestTokens` divided UTF-16 code units (`.length`)
  while the HTTP attempt tap records `payload_bytes` with `Buffer.byteLength`.
  It now measures bytes with the same byte-derived 3.47 divisor, exported as
  `ESTIMATED_BYTES_PER_TOKEN`: ASCII transcripts are unchanged and a CJK/emoji
  transcript is counted by its wire size, which is the safe direction for an
  overflow rewrite. The 3.47 calibration is the #52 measurement (3.867
  bytes/token, an 11.4 % over-estimate), not a new guess.
- **The version-policy example moved with the release** ([#105](https://github.com/gtrabanco/pi-nan-provider/issues/105)).
  `AGENTS.md` said `1.10.x` would claim a pi 1.10 "that does not exist"; pi
  1.10.0 now does, so the example names 1.10.0 and 1.11.x as the next number
  that would be premature.

### Added

- **`pi-sdk-reverify`, the third repo-local skill** ([#105](https://github.com/gtrabanco/pi-nan-provider/issues/105)).
  It codifies the per-release pass this package has run by hand
  (#45/#54/#56/#84/#105): resolve the release from npm first, diff the consumed
  tarball surface named in its `references/`, decide the #58 probe trigger by
  file identity, check the #8 loader contract and the extension symbols, run the
  empirical gate with no `src/` edit, and emit adopt-now / adopt-later /
  not-applicable lists plus the NaN capability sweep. Repo-local and unshipped,
  like the other two; `EXPECTED_SKILLS` grows to three.

### Changed (part of the 1.9.3 release)

- **`NAN_BASE_URL` now applies to every NaN surface, not just the media tools.**
  One shared validated resolver (`src/base-url.ts`) feeds chat, models, images,
  usage and the media tools: `NAN_BASE_URL` wins, the documented
  `https://api.nan.builders/v1` stays the default, and the issue #88 transport
  rule (https-only, plain `http://` solely for a loopback host) is enforced at
  provider load — an invalid value fails loudly instead of shipping the Bearer
  key insecurely on any surface.

## [1.9.5] - 2026-12-11

> **Version note:** this release first carried the number `1.10.0` in an
> unreleased tree; renumbered to `1.9.5` before publishing under the owner's
> version-policy decision of 2026-12-11 (MAJOR.MINOR follows the verified pi
> line — pi 1.9.1 — and PATCH is the package's own cadence; `1.10.0` would
> claim a pi 1.10 that does not exist). Unpublished, so no number was burned.

### Fixed

- **The seven December 2026 models now keep mid-conversation system messages in place** ([#59](https://github.com/gtrabanco/pi-nan-provider/issues/59) closed): `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5` were declared `false` as "unmeasured", never rejected. All seven were probed live on 2026-12-11 with the issue #58 §2 battery, re-run at the ~5.6–7.3k scale the rules require where the backend reports no cache at ~470 tokens. Measured gains: `glm5.4` 448 cached in place against 0 collapsed, `gpt-6.1-terra`/`gpt-6.1-sol` 5,619 against 0, `claude-haiku-5-5` 6,932 against 0. The Claude trio needed an explicit `cache_control` block. `claude-sonnet-5-5`/`claude-opus-5-5` are neutral (0 on both shapes with the warm-up proving the metric works) and `gpt-6-astra` does not report the cache metric at all, so its delta is unmeasured rather than neutral. The five ids that were already ON by family/upstream provenance (`glm5.3`, `qwen3.8-flash`, `qwen3.8-max`, `qwen4-max`, `kimi-k3.1-pro`) were re-verified in the same run: all neutral, all accepted.
- **`hy4` and `hy4-flash` now keep mid-conversation system messages in place** ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) verify advisory 3, closing the last probe-gated cell): both were `false` under "unmeasured, not rejected" because the endpoint publishes no `supports_mid_conversation_system` for them. Probed live on 2026-12-11 with the issue [#58](https://github.com/gtrabanco/pi-nan-provider/issues/58) §2 battery — warm1/warm2 answered 200, and the IN-PLACE shape answered 200 with the same or better prefix-cache hit than the collapsed form (`hy4` 1,408/1,507 cached in both; `hy4-flash` 1,024/1,507 in place against 0 collapsed). The same run measured `hy4`'s `off` map: `reasoning_effort: none` returned 0 reasoning tokens against 45 for `minimal` and 48 omitted.
- **The read-time capability overlay applies each token limit on its own** ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) verify advisory 1): it used to require both `contextWindow` and `maxTokens` to be numbers before applying either, so a model that declared only one of them received neither the endpoint's number nor the measured `mimo-v2.6-flash` pin. The non-chat guard now keys on the row's own `mode`, so an embedding or image row can never lend its numbers to a chat model.
- **`supports_mid_conversation_system` from `/v1/models` now reaches the model** ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) verify advisory 3): the flag was parsed and dropped. A row that asserts `true` — the vendor measuring what the [#58](https://github.com/gtrabanco/pi-nan-provider/issues/58) battery probes for — sets `compat.supportsMidConvoSystemMessages` on catalogue entries and placeholders alike, so a model NaN launches keeps mid-conversation system messages without a release. A `false` or an absent key adds nothing, so `hy4`/`hy4-flash` stay collapsed until the endpoint publishes it or a probe runs.
- **`minimal` now reaches the gateway as the level each card applies it as on the five pre-existing models where the #99 advisory-A1 fold deferred the mapping** ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) follow-up): `mimo-v2.6-flash` and `hy4` forward `minimal` to `low` (their cards document the application), and `qwen3.6`, `gemma4` and `qwen4-35b-a3b` forward it to `none` ("minimal turns it off too"). `hy4-flash`, `qwen3.8-max`, `qwen4-max` and the out-of-contract models keep the alias verbatim by design.

### Added

- **The live `/v1/models` row is consumed as a full capability row** ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101),
  phase A of [#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)).
  The endpoint now publishes `display_name`, `context_window`,
  `reasoning_effort_levels`, `max_tokens_semantics` and the `supports_*` flags
  per model (verified 2026-12-11, 28 rows); `parseLiveRow` reads all of them and
  the live payload ships as `test/fixtures/nan-models-wire-2026-12-11.json`.
- **A model NaN launches tomorrow needs no release.** An uncatalogued live chat
  id now reaches a session with the wire's own `reasoning`, `input`
  (`text+image` when `supports_vision` is asserted) and effort ladder, plus a
  `thinkingLevelMap` derived by a cited rule (`supports_none_reasoning_effort:
true` → `off: "none"`, `false` → `off: "minimal"`, absent → no map). The
  placeholder stays conservative exactly where the row is silent.
- **Tri-state parsing, never a fabricated `false`.** A `supports_*` value of
  `null` or an absent key is _unmeasured_: the field is omitted, so nothing
  downstream can read silence as a negative. A wire `false` survives as `false`
  (both GLM models really cannot stop reasoning).
- **`NON_CHAT_MODES` covers `image_generation` and `video_generation`.**
  `flux-2-klein`, `qwen-image-2.1` and `minimax-h3` were already excluded by
  their individual `NON_CHAT_MODEL_IDS` rows, but a _new_ image or video model
  would have surfaced as a chat model with a 128K/4K placeholder.
- **`NAN_MODEL_FACTS` cites the endpoint.** A new `live-models` provenance id
  backs the cells the wire measures: `parallelToolCalls` is now `true` on the
  seven rows that assert `supports_parallel_function_calling`, and
  `structuredOutput` becomes measured on eleven models. Cells whose row stays
  silent (or asserts only half the pair) stay `"unmeasured"`.
- **`/nan-debug --report <turn-id|last>` sends one call's anonymous report to NaN** ([#103](https://github.com/gtrabanco/pi-nan-provider/issues/103)). The report body is `POST`ed to `/v1/feedback` with the same Bearer key the provider uses, and it carries only whitelisted evidence: `type`, a message built from the model, the classified error, the HTTP status, the attempt count and the duration, `client: { name: "pi-nan-provider", version }`, and the gateway call id (`x-litellm-call-id`, else the response id) when one was captured — never prompt, completion, response body, tool content or path. The exact JSON is printed and the send waits for `ctx.ui.confirm`, so a person always authorises it; `--report` never writes a debug artifact.
- **`403 entitlement_required` is a terminal, visible outcome**: the command says the account needs an active paid subscription and does not retry. `429`/`503` surface the status, `error.code` and `Retry-After`. A bounded local counter (`nan-feedback-sends.jsonl`) refuses past agent 20/h · 100/day or human 10/h · 50/day before spending a request.
- **`turns.jsonl` exposes the selector and the call id**: `turn_id` (`<session_id>:<turn>`) and `call_id` (`x-litellm-call-id`, else the response id). The HTTP attempt tap's whitelist now captures `x-litellm-call-id`, the header NaN's feedback schema names; its client-minted `request_id` is never sent to NaN, and an uncaptured call id is omitted instead of invented.

### Changed

- **`mimo-v2.6-flash` is pinned at the measured 2^20 input clamp.** The endpoint
  advertises `context_window: 1,050,000`, but four boundary probes (2026-12-11)
  all answered `200` with `prompt_tokens: 1,048,570` and a truncated tail, so
  `MEASURED_PINS` in `src/fetch-models.ts` serves 1,048,576 — the inverse of the
  usual endpoint-wins rule, confined to that one cell, with its citation in code.
- **`glm5.3-flash` and `mimo-v2.6-flash` declare the full acceptance ladder.**
  The wire lists `none` on `glm5.3-flash` (accepted, applied as `minimal`) and
  `minimal`/`xhigh` on `mimo-v2.6-flash` (applied as `low`/`max`), so the
  snapshot records every level the gateway accepts and each `thinkingLevelMap`
  keeps the value actually sent. `qwen4-35b-a3b`'s ladder is confirmed (the
  endpoint publishes all seven with `supports_none_reasoning_effort: true`).
- **Documented baseline: pi 1.9.1 / pi-ai 1.9.1** (devDependencies were already
  on 1.9.1; the READMEs now say so). Peer range unchanged at `^1.4.0`.

### Unchanged on purpose

- `qwen3.8-max` keeps its `max_completion_tokens` override until NaN answers what
  `max_tokens_semantics: "visible_answer"` means (`#73`, S10), and the five
  models whose mid-conversation flag the wire leaves `null` keep their current
  value (S11). `max_input_tokens` population policy, `null` policy,
  docs↔wire authority, the `openapi.json` schema and cost stay in #73 (S12).

## [1.9.4] - 2026-12-11

### Added

- **Seven NaN chat models in the catalog** ([#99](https://github.com/gtrabanco/pi-nan-provider/issues/99)):
  `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`,
  `claude-sonnet-5-5` and `claude-opus-5-5`, all served by an external provider
  with ZDR. Values from
  [the model cards](https://nan.builders/docs/models) and the live
  `GET /v1/models` (both checked 2026-12-11, which report the same limits):
  `glm5.4` **1,048,576 / 131,072**, the three GPT **1,050,000 / 128,000**, the
  three Claude **1,000,000 / 128,000**; every one text+image and reasoning on.
  Without the entries the seven reached a session only through the live overlay,
  so the docs-only capabilities — modalities, reasoning, the effort ladder —
  never arrived.
- **The GPTs' tool restriction is data, not prose.** `NAN_MODEL_FACTS.toolCalling`
  gains `openai-tools-reasoning-only` (`gpt-6.1-terra`: function tools on
  `/v1/chat/completions` only with `reasoning_effort: none`) and
  `responses-only` (`gpt-6.1-sol`, `gpt-6-astra`: a request carrying function
  tools there answers 400), plus `none` for future use. In a pi session the two
  `responses-only` models are plain-chat models (`pi --no-tools`), which both
  READMEs state next to the table.
- **`NAN_FACT_SOURCES` gains `docs-99`** — the same docs URL checked 2026-12-11 —
  so the seven new entries cite the date they were actually verified instead of
  inheriting the 2026-12-04 citation.

### Changed

- **Reasoning maps now send the level the gateway applies.** `glm5.4` declares
  exactly `low`/`high`/`max` (the card applies `none`/`minimal` as `low` and
  `medium` as `high`) and maps `off` → `low`; `gpt-6.1-sol`/`gpt-6-astra` map
  `off` → `low` because they cannot stop reasoning; the Claude trio maps `xhigh`
  → `max` and the GPTs map `max` → `xhigh`. All seven also map `minimal` → `low`,
  the level their cards apply it as — pi-ai resolves the wire value through that
  same map, so `minimal` never reaches the gateway as a level it translates.
  Every entry still exposes `off`…`max`, so no selection level disappeared.
- **NaN's per-token credit rates are recorded in the provenance notes and both
  READMEs** — including the `cacheWrite` rate the catalog never carried and the
  long-prompt multipliers (GPT over 272,000 tokens; `claude-haiku-5-5` over
  100,000). `cost` stays `0` per the 2026-11-17 credit-pool decision: NaN bills
  a credit pool, and a prompt-length tier has no field in pi's cost type.
- `billingClass`: `claude-haiku-5-5` is `credit-standard` (the card bills it at
  flash-model credits), the other six are `credit-larger`.
- **`supportsMidConvoSystemMessages` stays `false` on all seven**: never probed,
  so no ON claim, matching the `hy4`/`hy4-flash` precedent. The probe is pending
  in [#59](https://github.com/gtrabanco/pi-nan-provider/issues/59).

### Notes

- The catalog ships **21** chat models (14 → 21); every pre-existing entry's
  provider-consumed fields are byte-identical, verified by a base-vs-change
  differential against `c2b4b30`.

## [1.9.3] - 2026-12-10

> **pi 1.9.1 / pi-ai 1.9.1 baseline re-verification.** The tarball diff
> (`npm pack`, 1.9.0 vs 1.9.1) shows every pi-ai file this package consumes
> byte-identical to 1.9.0; only `PI_AI_VERSION` and the third-party provider
> catalogs moved. devDependencies pin 1.9.1; the package stays 1.9.3 — the
> version marks the verified baseline line (pi 1.9.x), and nothing here
> needed a new release beyond the devDeps bump.

> **Media tools read and transport controls (issue #88).** Audit run-1 finding
> `media-nanstt-arbitrary-file-read-exfil` (HIGH).
> **Audit run-1 hardening: media-tool read/transport controls (#88), sanitizer
> id collisions (#89) and CI/state-write hardening (#91), plus the typebox
> declaration (#94).** Every fix re-proven against the baseline before
> implementation.

### Baseline

- **pi 1.9.1 / pi-ai 1.9.1 re-verified** (devDependencies 1.9.0 → 1.9.1).
  Every pi-ai file this package consumes is byte-identical to 1.9.0
  (`compat.js`, `models.js`, `openai-completions.js`, `transcript.js`,
  `overflow.js`, `retry.js`, types); only `PI_AI_VERSION` and third-party
  provider catalogs moved. On the host, pi 1.9.1's system prompt now names
  the model in a `model` section (upstream fix for Qwen 4 35B A3B skipping
  reasoning on ~half of its agent turns — also benefits NaN's
  `qwen4-35b-a3b`). No `src/` change; no catalog or override touched; no
  live probe run (the #58 re-verification trigger does not fire).
- `test/pi-ai-1-9-0-contract.test.ts`: the exact version pins became floor
  checks (`PI_AI_VERSION` >= 1.9.0, pi-coding-agent within the verified
  1.9.x line), following the issue #84 pattern; the NaN retry/overflow
  invariant pins are byte-unchanged.
- Peer range unchanged at `^1.4.0`; package version stays 1.9.3 (no new
  release: no src/ or scripts/ change, catalog untouched).

### Security

- **`nan_stt` no longer uploads whatever path it is handed.** The read path is
  absolute, stays inside the session working directory after `..` and symlink
  resolution (`resolve` + prefix check, then `realpath` on both sides), must be
  a regular file, and its size is checked **before** a byte is read: above the
  25 MB ceiling the tool refuses with the limit named. The leading bytes must
  match a recognised audio container (`wav`, `mp3`, `m4a`, `ogg`, `flac`,
  `webm`, `aiff`, `caf`, `amr`, `au`) — a private key, a config file or an
  image is refused before any request is made.
- **`NAN_BASE_URL` is validated on every request.** `https://` only; plain
  `http://` is accepted solely for a loopback host (`localhost`, `127.0.0.1`,
  `::1`), so the Bearer key can no longer ride a silent downgrade to plain
  http.
- **pi's abort signal reaches the request and the timeout still fires.** The
  transport now always sees the internal controller: the caller's signal
  forwards into it and a cancelled turn reports `was aborted` instead of being
  mislabelled as a timeout.
- **Remote text is capped at 8 KiB** on both boundaries: the error body is read
  bounded (no more 500 KB `429` pages in the transcript) and every tool result
  — reranker documents included — is truncated with an explicit marker before
  it reaches the conversation.
- **`nan_tts` writes `0640`** and names the file from a short hash of the text
  unless `outputName` is given, so the prompt's own words are no longer the
  filename.

- **Minted tool-call ids can no longer collide with gateway-planted ids**
  ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89), LOW
  `sanitizer-duplicate-tool-call-ids`). `reconcileToolCalls` now collects
  every id the transcript carries — real, planted or previously minted —
  and a colliding mint yields with the smallest free numeric suffix
  (`…-2`, `…-3`), deterministic and append-stable, adopted by its answering
  result. No counter, no randomness (the prefix cache stays warm); real ids
  are never rewritten; a transcript without a planted collision is
  byte-identical to before. An empty-id call whose answering result echoes a
  real id another call already announced also folds on the call side with the
  same ladder — the real `tool_call_id` is never rewritten, an id first
  announced after the call does not block adoption, and the result keeps the
  echoed id, which now names the announced call that owns it.
- **`nan-provider.json` writes are crash-consistent**
  ([#91](https://github.com/gtrabanco/pi-nan-provider/issues/91)):
  `writeState` lands the merged document in a temp file and renames it over
  the live path, so a crash mid-write can no longer corrupt the persisted
  toggles (whose fail-open read would re-enable tools the user disabled).
  Merge and fail-open semantics are unchanged.
- **The SDK-version workflow no longer interpolates registry-derived text**
  into bash or JS (defense-in-depth, [#91](https://github.com/gtrabanco/pi-nan-provider/issues/91)):
  the JSON report travels as a workflow artifact and every consumer parses
  the file; the PR branch name is derived from the file inside node. The
  report heredoc, the github-script template literal and the single-quoted
  report re-interpolation are gone.
- **`prepare-sdk-update-pr.mjs` fails closed on non-semver bump values**
  ([#91](https://github.com/gtrabanco/pi-nan-provider/issues/91)): only
  `X.Y.Z` reaches `package.json`; a malformed or hostile dist-tag aborts
  the PR preparation instead.
- **A failed host-anchored pi-ai resolution now fails loudly** instead of
  binding a stale copy from the extension's own tree
  ([#90](https://github.com/gtrabanco/pi-nan-provider/issues/90), LOW
  `loader-silent-stale-binding`). With a host entrypoint available the anchored
  resolve is authoritative: a rejected anchor, an empty result or a runtime
  without `import.meta.resolve` raises `PiAiStreamingApiResolutionError` naming
  the anchor and the specifier, and the stale module is never imported — the
  audit bound a `STALE-0.85-DECOY` copy with zero notices. Without a host
  entrypoint the loader prints one informational notice (stdout, never
  stderr), naming the specifier, and only then reads the extension tree; `createRequire` stays in that branch, where it is the last
  resort rather than an anchor (pi-ai publishes only `types`/`import` export
  conditions, so `require.resolve` cannot resolve it). The test pin that froze
  the silent fallback as desired behaviour is reverted, with the reason in
  `test/decisions.md`.

### Changed

- **`ToolAnnotations` on the five media tools**: `readOnlyHint: true` on
  `nan_stt`, `nan_embed`, `nan_rerank` and `nan_voices`; `destructiveHint:
false` on `nan_tts` (it only adds a file).
- **`nan_stt`'s description now declares the real read scope** — absolute path,
  session directory, regular file, 25 MB, recognised container — instead of
  "an audio file".
- Version `1.9.2` → `1.9.3`.

## [1.9.2] - 2026-12-10

> **Native media tools replace the community `nan-mcp-server` bridge
> (issue #85).** Applied on `feat/85-native-media-tools` in PR #87.

### Changed

- **The five media tools that had no native coverage are now registered
  through `pi.registerTool()`** — `nan_tts` (kokoro `/v1/audio/speech`, writes
  under `~/nan-mcp-output`/`NAN_OUTPUT_DIR`, never overwriting: `-2`, `-3`,…),
  `nan_stt` (whisper `/v1/audio/transcriptions`), `nan_embed` (qwen3-embedding
  `/v1/embeddings`, batched), `nan_rerank` (Qwen3-Reranker `/v1/rerank`) and
  `nan_voices` (static kokoro catalog; the upstream `list_voices` registration
  bug is not forked). Tools call the API directly with the `NAN_API_KEY`
  env var (env-only auth by owner decision S3, 2026-12-10 — the stored
  `/login nan` credential is not consulted); no `npx` child process, no
  third-party release
  cycle. Exposure: `nan_tts`/`nan_voices` direct, the occasional-use trio
  `deferred` (tool_search-discoverable).
- **The media MCP bridge and its weekly pin check are removed** — the bridge
  never connected on PI WEB-class hosts (no extension handles
  `mcp_servers_change`), and upstream `nan-mcp-server` stopped releasing.
  Gone: the `nan-media` `registerMcpServer` registration,
  `scripts/check-nan-mcp-server.ts`, its test, the
  `check-nan-mcp-server-update.yml` workflow and the npm script. `get_quota`
  is not ported (its counters froze when NaN moved to the credit pool;
  `/nan-usage` is the real surface). Images, model listing and usage keep
  their existing native surfaces.
- **`/nan-mcp` now manages the native tools** — same env/persisted-switch
  precedence (`NAN_MEDIA_MCP` → `mediaMcp` in `<agentDir>/nan-provider.json`
  → enabled), re-read live.

### Changed

- `package.json` 1.9.1 → 1.9.2 (PATCH on the 1.9 line: PR #87 lands after
  1.9.1 shipped, so the media-tools work takes its own release).

## [1.9.1] - 2026-12-09

> **Correction batch: "arregla todos" (owner 2026-12-09).** Fixes the open
> findings the 2026-12-09 triage sweep left behind, plus the unit-ledger policy
> change; no behavior change on any wire surface.

### Fixed

- **The #64 token-estimate memo validates its cache entry on the message count
  _plus_ the last message's identity** (`src/context-overflow-classifier.ts`).
  A same-count structural edit of the terminal message would have served a
  stale request-size estimate. Append-only transcripts keep the same fast path
  (issue #64, A4/PE-014 hardening; corpus `test/2026-12-09-arregla-todos.test.ts`).
- **The pi-ai 1.9 Google-allowance guard suite gains the missing NaN shapes**:
  the near-miss retryable 429 wording and the Cloudflare 5xx transient family
  are now pinned, closing issue-84 verify advisory 2 (the advisory's original
  worry — an uncaptured NaN shape — is now covered by a test, not just by the
  1.8.0→1.9.0 byte-identity receipt).
- **Unit ledgers under `docs/fix/` are tracked by default** (`.gitignore`
  negations replace the per-unit `git add -f` escape hatch, closing the
  issue-64 A4 _postpone_ decision the owner settled in this batch): a fresh
  clone can now audit every EXTERNAL VERIFY receipt; per-unit force-adds are
  retired.
- **issue #84 verify advisory 1 folded**: the C7/O6 validator is
  wrap-tolerant (`rg -U -q "baseline before\\s+1\\.9\\.0"`), recorded in the
  unit's SPEC and obligations ledgers.

### Changed

- `package.json` 1.9.0 → 1.9.1 (PATCH: bug fixes + docs + the unit-ledger
  policy change; no code surface changes beyond the memo hardening).

## [1.9.0] - 2026-12-09

> **Baseline realign with pi 1.9.0 / pi-ai 1.9.0.** The tarball diff of the two
> releases (`npm pack` of both, `cmp`/`diff -u` per file) found **nothing this
> package consumes**: every runtime file it touches is byte-identical.
> `devDependencies` pin 1.9.0; the package version follows pi's minor line per
> the version policy. Peer range stays `^1.4.0` — nothing here needs 1.9.0.

### Changed

- **The verified baseline moves to pi 1.9.0 / pi-ai 1.9.0** (issue #84).
  Measured on the real tarballs: `dist/index.js`, `dist/models.js`,
  `dist/api/openai-completions.js`, `dist/api/simple-options.js`,
  `dist/utils/transcript.js`, `dist/utils/overflow.js`,
  `dist/image-models.js`, `dist/env-api-keys.js` and
  `dist/providers/data/deepseek.json` are byte-identical 1.8.0→1.9.0, and
  pi-coding-agent's `dist/core/provider-composer.js`,
  `dist/core/extensions/loader.js` and `dist/index.d.ts` are too. What DID
  move, and why it does not touch this package:
  - `pi-ai` `dist/utils/retry.js` adds three Google AI Ultra allowance
    patterns (`reached (?:your monthly|today's) .*?(?:allowance|limit)`,
    `Monthly Google AI Ultra allowance reached`, `is not available on the
Google AI Ultra plan`) — to the **non-retryable** provider-limit pattern,
    not the retryable one. NaN's invariants are pinned unchanged: the
    deterministic NaN 400 stays non-retryable, `Stream ended without
finish_reason` (#2) and `upstream_error: upstream SSE stream failed`
    (#12605) stay retryable, and the Google patterns capture no NaN message.
  - `pi-ai` `dist/types.d.ts` adds the `google-interactions` API /
    `google-ai-ultra` provider (unrelated to NaN) and optional `rank`/`label`
    on `BaseModel` — cosmetic, **not adopted** (no real motive today).
  - `pi-coding-agent` `dist/core/model-runtime.js` only appends the
    google-ai-ultra builtin provider; `dist/core/model-resolver.js` becomes
    rank-aware in fuzzy lookups (NaN registers no rank, so its models are
    unaffected).
- **New contract suite** `test/pi-ai-1-9-0-contract.test.ts` pins the 1.9.0
  runtime and NaN's retry/overflow invariants. The 1.8.0 suite keeps its
  NaN-facing pins (retry, overflow, mid-conversation transcript) and its
  version pins become floor checks — the 1.8.0→1.9.0 diff left every runtime
  file byte-identical, so those pins still hold on 1.9.0.
- **The #58 mid-convo probes stay valid:** `utils/transcript.js` and
  `api/openai-completions.js` are unchanged, so the re-verification trigger
  in AGENTS.md does not fire. No live probe was run; no quota was spent.

### Fixed

- Nothing to fix: `src/` and `scripts/` are byte-identical to the pre-bump
  head (`git diff --name-only` empty), and the whole suite (811 tests) passes
  on the new baseline with no case edited.

## [1.8.3] - 2026-12-04

> **Performance release.** Every chat turn is ~3× faster with ~2–4× less memory overhead, image edits are ~20× faster to prepare, evidence sidecars no longer stall after reaching their cap, and `/nan-debug` builds reports ~30× quicker. Details below.

### Added

- **Live token limits from `GET /v1/models`.** The endpoint reports more than
  ids: `mode`, `max_input_tokens` and `max_output_tokens` (verified 2026-12-04
  with an `sk-` key on the live gateway). `src/fetch-models.ts` now parses all
  three (`listLiveModels`) and applies them over the committed snapshot, so a
  model NaN launches today is usable at its real context window and output
  ceiling the moment the next refresh runs — no package release, no docs parse,
  no 128K/4K placeholder. The discovered limits live in a module-level map
  because the read-time overlay ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19))
  rebuilds every catalogued model from the snapshot on each read; without that
  step the rebuild would undo the endpoint's numbers. `mode` also classifies
  ids the `NON_CHAT_MODEL_IDS` constant does not know yet (`embedding`,
  `rerank`, `audio_speech`, `audio_transcription`, …).
- **`deepseek-v4-flash`'s withdrawn output ceiling.** Issue #20 pinned 32,768
  on 2026-10-02 because the gateway answered `403 permission_error` above ~256k
  (256,000 → 200; 262,143 → 403). Re-measured on 2026-12-04, `max_tokens:
393216` answers **HTTP 200** (`finish_reason: "stop"`, 11 total tokens) and
  the endpoint advertises 393,216, so the pin — and the `maxTokensPinned`
  mechanism added earlier in this same release — is gone. It only capped the
  model at a fraction of what it now accepts. Nothing else is allowed to
  second-guess the live limits.
- **The snapshot now records the endpoint's own numbers** for the rows it
  describes: `hy4`/`hy4-flash` 1,000,000 / 64,000, `qwen3.8-flash` 1,000,000,
  `qwen4-max` 131,000. The documented values (`1M` → 1,048,576, `64K` → 65,536,
  `131K` → 131,072) stay in the provenance notes. An offline start therefore
  agrees with the gateway instead of shipping a ceiling above the real one.

### Changed

- **The measurement harnesses moved out of `docs/` into `bench/`.**
  `docs/*` is gitignored, so a harness kept there was either force-added or
  invisible to every clone — which is how the performance skill came to name a
  `bun docs/fix/…/bench-issue64.ts` command that no clone could run. Every
  benchmark, differential probe and loader receipt now lives in
  `bench/<unit>/` with the same per-unit grouping: tracked without an escape
  hatch, covered by `bun run typecheck`, and still outside `package.json`
  `files`, so an install is unchanged. `test/repo-layout.test.ts` keeps both
  halves true — no runnable file under `docs/`, and every `bun <path>` command
  the guidance names resolves.
- **`/nan-debug` stops scanning its own history ([#67](https://github.com/gtrabanco/pi-nan-provider/issues/67)).**
  The cold path paid three history-proportional scans: every successful turn
  linear-scanned the attempt sidecar to resolve its terminal attempt
  (`attemptsOnly.find(...)`), every aggregate row re-filtered the whole anomaly
  file, and the preview's per-model average line filtered all rows once per
  model. `src/debug-report.ts` now builds the `(request_id, attempt_n)`
  terminal-attempt index once (first occurrence wins, exactly what
  `Array#find` returned), groups anomalies once by `model` + `date`, and
  aggregates `{turns, tokens}` per model in one pass over `rows`. Outputs are
  byte-identical — the pinned report suites (`issue-49`, `issue-35`, `issue-44`)
  and a base-vs-change differential over a synthetic window agree on the
  rendered files and the zip hash. Measured on 4,800 turns × 19,200 attempt
  rows: build median **689 ms → 211 ms**; rendering stays
  serialization-dominated and unchanged. `findTerminalAttempt` keeps its
  span-based walk for failed requests (it runs only on errored turns).
  Regression test: `test/issue-67-debug-report-indexing.test.ts`.

- **The read path is one pass per served set (issue
  [#65](https://github.com/gtrabanco/pi-nan-provider/issues/65)).** Every
  `getModels()`/`getAllModels()` read used to run its side work once **per
  model**: the attribution gate called pi's `getSettings()` through a closure,
  `applyMidConvoSystemSetting` re-parsed `NAN_MIDCONVO_SYSTEM` through its
  default argument even though the module comment promised the kill-switch "is
  read once per served set", and the live-capability spread added by #62 made it
  a third per-model step. `createServedSetComposer` in `src/provider-factory.ts`
  now resolves both controls **once per read call** and walks the set a single
  time in the documented precedence — overlay (which already owns the endpoint
  limits) → kill-switch → attribution strip last, so a baked header never
  survives a disabled gate. A set that needs nothing is returned as the
  provider's own array, the healthy-session case, with no intermediate objects;
  that call is decided by a generation-tagged marker (`catalogBuilt` /
  `isCatalogCurrent` in `src/fetch-models.ts`) rather than a field comparison,
  so a persisted store entry always takes the overlay — the #19 behaviour that
  repairs stale capability data — and a live-caps change re-applies on the next
  read. Served entries are behavior-identical (same objects, same precedence, no
  wire or catalog change); the win is intent-correctness plus the removed
  per-model allocations — µs per read, not a turn-level change, since reads
  happen at startup, `/model` switches and catalog refreshes. Pinned by
  `test/issue-65-served-set-pipeline.test.ts` (equivalence against the pre-change
  chain over catalog/stale/image/non-chat/uncatalogued entries, resolution
  counters, identity and the flip group) and
  `test/issue-65-cross-provider-caps.test.ts` (a provider created while endpoint
  caps already exist serves them on its first reads).
- **One bounded writer for the evidence sidecars, with a 10 % compaction
  watermark (issue [#77](https://github.com/gtrabanco/pi-nan-provider/issues/77)).**
  `src/jsonl-sink.ts` now owns the append/compact contract shared by
  `nan-http-attempts.jsonl`, `nan-response-rays.jsonl` and
  `nan-mid-convo-system.jsonl`. The three copies kept exactly `maxLines` rows
  after a compact, so the very next append overflowed and compacted again: once a
  file reached its cap, **every record rewrote the whole file** — measured at
  253–1003 ms per record on a 27 MB / 50 000-line attempts sidecar, i.e. a
  per-turn stall for real sessions. A compact now trims `maxLines / 10` rows
  below the cap, which buys that many appends before the next rewrite while the
  hard cap and the newest-row contract stay unchanged.
- **The suite owns its agent dir.** `bunfig.toml` preloads
  `test/agent-dir-isolation.ts`, which points `PI_CODING_AGENT_DIR` at a
  per-process temp dir (kept as the fallback when a suite clears the variable as
  cleanup) and removes it on exit — before this, the wire suites appended fake
  evidence rows into the developer's real `~/.pi/agent` sidecars and paid their
  file cost. The local pre-push gate also skips catalog regeneration, tests and
  typecheck when every pushed path is `docs/LOGS.md` or
  `.agentic-workflow/journal/**`: a `/log-session` push cannot change code, while
  any other path — and any range the hook cannot prove log-only — keeps the full
  gate. A manual run of the hook from a terminal, which has no ref pairs to read,
  counts as undecidable too: it runs the full gate instead of blocking the shell
  inside `cat`.
- **models.dev is gone from the catalog chain.** `bun run generate-models` no
  longer performs any network I/O: `scripts/manual-overrides.ts` is the single
  source of limits, modalities, reasoning, the effort ladder, the max-tokens
  field and the compat flags, and the generator fails instead of guessing when a
  field is missing. models.dev is updated by hand, usually lags a NaN launch by
  days and was unavailable exactly when a new model had to ship (maintainer
  decision, 2026-12-04). Every entry kept its provenance note, so nothing lost
  its citation; `extras` (the raw models.dev mirror) is no longer emitted, and
  `NAN_MODEL_FACTS_META` drops `modelsDevProvider` while keeping `source` and
  `fetchedAt`.
- **Every catalog model declares the full reasoning ladder.** `xhigh` and `max`
  are opt-in in pi-ai — a level missing from `thinkingLevelMap` is unreachable
  and a request for it is silently clamped to `high` — so the catalog now
  carries identity entries on all fourteen models instead of the subset whose
  docs table happened to list them. A level the gateway ignores has no effect;
  a missing entry made it unselectable. `kimi-k3.1-pro` and `deepseek-v4-pro`
  expose the ladder **without** an `off` mapping, because their docs state the
  `none` alias is not mapped on them, and `off` therefore still sends no
  parameter. GLM keeps `off: "minimal"`: `none` does not suppress reasoning
  there (13,382 tokens measured against 38 for `minimal`, issue #16).
- `MANUAL_ONLY_MODEL_IDS` / `MANUAL_ONLY_MODELS` were renamed
  `MODEL_DETAIL_NOTES` / `DETAILED_MODELS`: with no automatic source left, the
  map is a per-model provenance paragraph, and the generator prefixes it with
  `detail: "<id>"` instead of `manual-only: "<id>"`.
- **`/images/edits` decodes reference images natively (issue #66).** The
  base64 → bytes step ran `Uint8Array.from(atob(data), charCodeAt)`: a throwaway
  binary string plus a per-character JS loop building the byte array. A 2 MiB
  reference measured ~190 ms that way on Bun 1.4.6 (a cold run — a warmed loop
  re-measured at 28–64 ms depending on machine load) against ~1 ms for the native
  path (`Buffer.from(data, "base64")`, the `node:buffer` primitive `src/zip.ts`
  already imports), so a four-reference edit stops moving most of a second of
  user-visible latency into the runtime. The local failure state is kept: an
  `atob` validation pass still rejects base64 outside the standard alphabet
  before any request is spent, which `Buffer.from` alone would have skipped
  silently. `sniffImageMimeType` keeps its own `atob` head read — 16 characters,
  µs either way. See
  [#66](https://github.com/gtrabanco/pi-nan-provider/issues/66).

- **One internal module for the shared value helpers (issue #68).** `isObject`
  was declared in four modules and the thousands-separator pattern in two;
  `src/value-utils.ts` now owns both and every former copy imports it. Nothing
  about behaviour moves: `formatCount` still truncates and the debug report's
  per-turn average still rounds (the shared primitive formats an integer, the
  caller owns the rounding), and the sanitizer keeps its own `isPlainObject` —
  that predicate also rejects arrays, so folding it into `isObject` would have
  changed a verdict on every sanitizer call site. The bounded sidecar writer
  (issue
  [#77](https://github.com/gtrabanco/pi-nan-provider/issues/77)) already had one
  definition; `src/jsonl-sink.ts` remains the only place that appends or compacts
  it, and `createCacheAnomalyFileSink` stays unbounded on purpose (it has no cap
  and exists to keep #17 relapse evidence). Pinned by
  `test/issue-68-shared-helpers.test.ts` (structural and behavioural) plus a
  base-vs-change differential over the six touched modules.

- **The retryable reasoning-only message stops quoting numbers the marker does
  not carry.** It claimed the "420 s / 45,000-reasoning-character" limit while
  NaN's marker only reports `reason: "reasoning_only_stream"` — the incident that
  prompted the breaker below had actually hit the 600 s cap. The message now
  reports the attempt number instead, and keeps a word pi-ai classifies as
  retryable on purpose.

### Fixed

- **The README EN↔ES parity check compares heading levels, not heading text
  ([#72](https://github.com/gtrabanco/pi-nan-provider/issues/72)).** Rule 3 of
  the README maintenance contract and the pre-push checklist documented
  `rg -o "^#{2,4} .*"` — a full-line comparison between two mirrors written in
  different languages, so it reported every heading as differing by
  construction and the checklist could never pass on a healthy change. An agent
  that ran it either dropped the whole checklist (losing the badge, peer and
  feature-row controls that do pass) or "fixed" the READMEs by un-translating
  their headings. Both spots now use `rg -o "^#{2,4} "` (levels only), the form
  the unit validators already used.
  `test/issue-72-readme-heading-parity.test.ts` pins it: the two READMEs must
  carry the same heading-level sequence, and `AGENTS.md` must keep documenting
  the level-only form in both places, so the text form cannot come back.

- **Reasoning-only streams no longer burn the whole retry budget.** The #21
  guard rewrote every `reasoning_only_stream` cut to a retryable error, so a
  deterministic spiral — the same context producing the same reasoning-only turn
  — was retried until the host's `retry.maxRetries` gave up. Issue #63's
  production session spent ~2 h on 13 consecutive ~600 s attempts before the
  operator aborted. `src/reasoning-only-stream-guard.ts` now keeps a
  consecutive-marker count per `model.id`: the first
  `REASONING_ONLY_BREAKER_THRESHOLD` (2) cuts of a model stay retryable, and from
  the next one the turn fails with a non-retryable message naming the model and
  the fix (reduce the context, lower the thinking level, or switch models). The
  count resets on the first stream without the marker and on a model change. The
  printed count is bounded at threshold+1 on purpose: a raw count equal to
  `429|500|502|503|504|520|524|525` matches pi-ai's status-code branch and would
  silently re-arm the retry loop. `/nan-debug` keeps recognizing both rewrites as
  reasoning-only transport anomalies — its classifier now matches the breaker
  wording too, so a session that trips the breaker still counts in
  `reasoningOnlyStream` instead of falling to `other`. See
  [#63](https://github.com/gtrabanco/pi-nan-provider/issues/63).

- **The per-turn serialization tax is gone** (issue
  [#64](https://github.com/gtrabanco/pi-nan-provider/issues/64)). Four pieces of
  work ran synchronously before every `/chat/completions` left; all four now
  cost nothing on a clean turn:
  - cache-anomaly keeps a **reference** to the request payload per model and
    hashes both sides only when the duplicate `id`+`created` signature is
    detected. NaN disabled the gateway response cache on 2026-11-17, so that
    capture is a relapse tripwire — it no longer costs a full `JSON.stringify` +
    SHA-256 on every turn.
  - `payload_bytes` in `nan-http-attempts.jsonl` is measured with
    `Buffer.byteLength` instead of allocating a `TextEncoder` and a full
    `Uint8Array` copy of the payload per turn.
  - The token estimate behind the issue #3 / issue #18 error classifiers is now
    a thunk resolved only on a terminal rewrite branch, memoized per request so
    the issue #58 guard reads the same number instead of serializing the
    transcript a second time.
  - The issue #49 attempt tap and the issue #35 anomaly capture stop reading
    chunk fields once `id`/`created`/`finish_reason` (or a terminal gateway
    `error` chunk) are captured. The issue #21 reasoning-only guard still scans
    **every** chunk — that is its contract, and a late-chunk marker is pinned by
    a test.
- **Nothing recorded changed shape.** `nan-cache-anomalies.jsonl` and
  `nan-http-attempts.jsonl` keep byte-identical records (verified with a
  base-vs-change differential), the `src/provider-factory.ts` composition order
  is untouched, and the sanitizer is untouched. No new configuration surface.
- **Measured** on this package's own wrapper chain (1,200-message payload,
  3,000 raw chunks, medians of 8 warm turns): 562k tokens **185.6 → 46.9 ms** per
  turn and **9.63 → 2.00 MB** cold-turn RSS growth; ~200k tokens **80.7 → 40.3
  ms** and **3.13 → 0.75 MB**. Bun's `heapUsed` does not account for the removed
  string/`Uint8Array` allocations, so the allocation figure is RSS growth.

### Known limitations

- **Capability discovery blocked on NaN** ([#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)).
  No reachable endpoint publishes `supports_vision` / `supports_reasoning` for an
  API key. `GET /v1/models` returns only ids, `mode` and token limits;
  `GET /api/agents/models` (the only known source for those two fields) requires
  a signed-in session and answers `401 session_required` for `sk-` keys.
  Tracked in issue #73 — waiting on the NaN team to either allow API keys on
  that route or publish both fields on `/v1/models`. Until then, modalities and
  reasoning support stay catalog-only: an uncatalogued live id gets conservative
  defaults (`reasoning: false`, `input: ["text"]`) until it is catalogued by hand.

## [1.8.2] - 2026-12-04

### Added

- **`qwen4-35b-a3b` in the catalog.** The Qwen 4 small MoE (35B total, 3B
  active) NaN added in December 2026. The docs
  ([Models](https://nan.builders/docs/models#qwen4-35b-a3b), checked 2026-12-04)
  and the live `GET /v1/models` (2026-12-04) list it; models.dev provider `nan`
  does not, so it ships as a manual-only entry — without it the live merge would
  hand it the 128K/4K placeholder and pi would compact around 100K of a 262K
  window. Documented values: **262,144 context / 65,536 max output** (the answer
  is capped at 65,536 tokens, reasoning included), text+image, reasoning on by
  default with `reasoning_effort: "none"` as its off switch. The catalog
  declares `thinkingLevelMap.off: "none"` and only that value: the docs keep
  the model out of the effort table, so no steering level has a source. Billing
  is membership-included like `gemma4` (`no counter · credits on packs only`),
  not a larger model.
- **`supportsMidConvoSystemMessages` probed on `qwen4-35b-a3b`** (2026-12-04).
  The issue #58 §2 battery ran 8 calls — a ~3k-char head and a ~90k-char head —
  and the in-place shape answered **HTTP 200** with 512/624 cached prompt tokens
  (small) and 17,152/17,318 (large) against COLLAPSE's 256/624 and
  17,152/17,318. Accepted and never worse, so the model keeps the catalog's ON
  default.

### Changed

- Catalog provenance for the new model records the docs check date (2026-12-04)
  and the live `/v1/models` check of the same day; `NAN_MODEL_FACTS` carries its
  facts (`openai-tools`, `bounds-total`, `credit-standard`, structured output
  documented, cache mode cited to the docs card's cached-input price).

## [1.8.1] - 2026-12-03

### Added

- **Mid-conversation system messages are sent in place** (`compat.supportsMidConvoSystemMessages: true`
  on the catalog default, [issue #58](https://github.com/gtrabanco/pi-nan-provider/issues/58)).
  pi appends a `system` message mid-transcript when the prompt is amended or a
  tool definition changes; folding it into the leading prompt rewrites the
  request head, the prefix NaN's prompt cache keys on, so the whole conversation
  is re-prefilled. Measured on the live gateway (2026-12-03):
  `deepseek-v4-flash` went from **0/408** cached prompt tokens (folded) to
  **256/408** (in place), and the offline corpus of 79,948 turns shows 94.3 % of
  the turn pairs carrying such a message losing more than five cache-hit points
  against 6.3 % of the control. It also follows pi-ai 1.8.0, whose own provider
  data declares the flag in 13 families (121 entries).

  Applied to the ten catalog models approved in issue #58 §1:
  `deepseek-v4-flash`, `glm5.3`, `glm5.3-flash`, `qwen3.6`, `qwen3.8-flash`,
  `qwen3.8-max`, `qwen4-max`, `kimi-k3.1-pro`, `mimo-v2.6-flash` and `gemma4`.
  Five were probed live on 2026-12-03 (`deepseek-v4-flash`, `glm5.3-flash`,
  `qwen3.6`, `mimo-v2.6-flash`, `gemma4`); `kimi-k3.1-pro` follows upstream,
  and `glm5.3`, `qwen3.8-flash`, `qwen3.8-max` and `qwen4-max` follow their
  family's probe plus the prefix-superset property (issue #58 §1–§2).

  Kept **off where it is not the recommended shape**: `deepseek-v4-pro`, because
  upstream pi-ai keeps that model out of the flag on purpose while its sibling
  `deepseek-flash` is on (`earendil-works/pi#12658`, "gets one merged leading
  prompt") — the same per-model exception upstream ships.

  Kept **off for now because they were not probed**: `hy4` and `hy4-flash`
  (the live probe needed credits and was not run). Off here means "unmeasured",
  not "rejected", and both are documented as such.

- **`NAN_MIDCONVO_SYSTEM` kill-switch**: `0`/`false`/`no` removes the flag,
  `1`/`true`/`on` forces it, re-read on every `getModels()`/`getAllModels()`
  call so it applies to the next request without a restart or a republish. A
  per-model `models.json` `compat` override composes last and still wins.
- **Self-repairing 400 guard**: a NaN `400 Invalid request. Check your request
parameters.` on a request that does carry mid-conversation system messages is
  collapsed into the head and retried once, with the event recorded in
  `<agentDir>/nan-mid-convo-system.jsonl` (`model`, `observed_at`, `collapsed`).
  A 400 that is plausibly a context overflow stays with the issue #3 classifier
  — a retry cannot shrink the request — and no other error is retried.

### Changed

- `NAN_MODEL_FACTS`' `compat` cell provenance now reports `override` when either
  compat-scoped override (the issue #34 request field or the issue #58 flag)
  supplies the value.

## [1.8.0] - 2026-12-03

Verified against **pi 1.8.0 / pi-ai 1.8.0**. No `src/` change: the upgrade moves
nothing this package sends, and the peer range stays `^1.4.0`.

Catalog provenance refresh (issue #56's F2, folded by owner order). The 2026-11-17
fetch had drifted on models.dev; the regeneration moves **only the mirror** —
every field the provider consumes is unchanged (13 ids, capability fields and
the 0-cost pin identical).

### Changed

- **Baseline realigned to pi 1.8.0** (`devDependencies` 1.7.0 → 1.8.0, package
  version 1.8.0 — the MINOR tracks the pi release line as the version policy
  requires). pi-ai 1.8.0's `compat.d.ts`, `api/openai-completions.d.ts` and
  `index.d.ts` are byte-identical to 1.7.0, and so are `compat.js`, `index.js`,
  `models.js`, `api/simple-options.js` and `utils/transcript.js`; the
  openai-completions movement is how streamed `reasoning_details` deltas are
  parsed (OpenRouter/Bifrost). No `src/` or `scripts/` change was needed.
- **NaN's gateway drops are retried again, upstream.** pi-ai 1.8.0 adds
  `upstream.?sse.?stream.?failed` (#12605) to the retryable pattern, so an
  `upstream_error: upstream SSE stream failed` cut from NaN's LiteLLM gateway is
  retried instead of failing the turn (issue #2's failure mode, another cause).
  `provider stopped with: malformed_response` (#12622) and the Bedrock-only
  `^throttling error:` prefix come with the same release; the deterministic NaN
  `400 Invalid request. Check your request parameters.` stays non-retryable and
  the truncated-stream error stays retryable.
- **`supportsMidConvoSystemMessages` is not adopted.** The flag already existed
  on pi-ai 1.7.0 (1.8.0 only moves it between two DeepSeek entries in its own
  provider data). Adding it to the NaN catalog needs a live gateway measurement
  that has not been run, so no catalog entry declares it and a mid-conversation
  system message is still collapsed into the leading one — the same request
  bytes as before. The mechanism is pinned offline by
  `test/pi-ai-1-8-0-contract.test.ts`, so a future probe only has to measure the
  gateway.
- **The new overflow pattern does not touch NaN.** pi-ai 1.8.0's classifier
  gains `/decoded body exceeds \d+ bytes/i` (OpenCode Go); it captures no NaN
  message, so the package's own two overflow thresholds are untouched and still
  needed (issues #3 and #18).
- `scripts/models.generated.ts` regenerated: `family` labels
  (deepseek-pro, hy, kimi-pro, mimo-flash, qwen-flash, qwen-max), `hy4`
  `open_weights` false → true and `limit.input` 983010 → 983040, all inside
  each entry's `extras` provenance mirror, plus `fetchedAt`.
- New `test/catalog-refresh-2026-12-03.test.ts`: the mirror pins were RED
  before the regeneration; the capability-invariance guard (13 ids, hy4's
  provider-consumed fields, the cost pin) stays green and will catch any
  future refresh that touches provider-consumed data.

### Added

- **`mcp.json` schema line** documented in both READMEs: pi 1.8.0 publishes
  `https://pi.dev/schemas/mcp.schema.json`, and the `$schema` key gives editors
  validation and completion for the file. As of 2026-12-03 that URL answers
  `404` on pi.dev (the sibling `theme`/`settings` schemas answer `200`) while the
  schema ships inside the `pi-coding-agent` package with that same `$id`.

## [1.7.2] - 2026-11-28

### Fixed

- **A non-string reaching the exported image-size validators crashed with a
  `TypeError` instead of naming the rule.** `validateNanImageSize` and
  `nanImageSizeForAspectRatio` are published surfaces (direct library or
  extension use outside codemode's value checks); both now guard the type and
  raise the same rule message the shape guards raise.
  `resolveNanImageSize`'s precedence tiers are untouched — a non-string
  canonical option still degrades to the next tier, now pinned so the
  degradation stays documented behavior.

### Changed

- The pi-ai 1.7 `maxTokens` record now distinguishes the two
  openai-completions entries: the bare `stream()` emits a budget only from an
  explicit `options.maxTokens` (the 1.7.1 pin below was and is accurate for
  that entry), while `streamSimple()` — the entry real sessions reach through
  pi's `ModelRuntime.streamSimple` — runs `buildBaseOptions`, whose
  `clampMaxTokensToContext(model, context, options?.maxTokens ??
model.maxTokens)` always puts a clamped budget on the wire. The earlier
  record denied the `buildBaseOptions` run the `streamSimple` entry makes; the
  AGENTS bullet and the contract-test comment were corrected and the
  `streamSimple` behavior is now pinned by the contract suite. The README's
  clamp sentence was re-verified against this and is correct as written.

## [1.7.1] - 2026-11-28

### Fixed

- **Image `size` validation treated "divisible by 16" as a multiple of 1024.**
  The grid test was `side % 16 !== 0`, and 1024 is itself a multiple of 16, so
  only multiples of 1024 passed: `1024x1008` — a height sitting exactly on
  NaN's 16-px grid, inside the documented 256–1536 range — was rejected, and the
  real range violations were reported as grid violations. The rule is now
  `side % 16 === 0`, and the two checks report separately, so a rejected value
  names the rule it actually broke ("divisible by 16", "between 256 and 1536",
  "between 1:3 and 3:1"). No request that NaN accepts is refused any more.

### Changed

- The image suite's "not divisible by 16" sample was `1024x3072` (a /16 size
  outside the range), so it passed for the wrong reason; it is now `768x772`,
  with `1024x1008` pinned as the positive on-grid case.
- Three claims the 1.7.0 realign asserted are now pinned by tests: the catalog
  keeps `supportsDeveloperRole: false` and sends no `strict` schema on pi-ai
  1.7, an absent `maxTokens` sends no budget field through the bare `stream()`
  entry (the `streamSimple` budget is pinned separately since 1.7.2), and a
  failed attempt with empty headers does not clear a captured `cf-ray`.

## [1.7.0] - 2026-11-28

Verified baseline: pi 1.7.0 / pi-ai 1.7.0 (peer range unchanged, `^1.4.0`).

### Added

- **Native image models accept pi 1.7's canonical size options.**
  `models.generateImages(painter, context, { size: "1536x1024" })` and
  `{ aspectRatio: "16:9" }` now reach NaN instead of being silently dropped by
  the provider. `size` is validated against NaN's published envelope
  (`WIDTHxHEIGHT`, each side divisible by 16 and 256–1536, ratio 1:3–3:1;
  `auto` passes through) and the supported ratios map to the largest exact
  canvas (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`). Precedence is
  `size` > `aspectRatio` > `metadata.size`, so the extension-side escape hatch
  keeps working. An unusable value now fails locally with the rule it broke,
  instead of spending one of the 100 monthly image requests on a guaranteed 400.
- **`NAN_NO_ATTRIBUTION`** turns the `X-Pi-Provider` header off (`1`, `true`,
  `yes` or `on`).

### Changed

- **The attribution gate follows a setting pi no longer has.** pi 1.7 removed
  telemetry entirely — `enableInstallTelemetry`, `PI_TELEMETRY` and the install
  report — and its client identity is now sent unconditionally, so the old gate
  silently became a permanent "enabled" on 1.7. The package now owns the switch
  (`NAN_NO_ATTRIBUTION`) and still honors `enableInstallTelemetry: false` on
  pi 1.4–1.6 hosts, so an existing opt-out is never reversed.
- **devDependencies realigned** to `@earendil-works/pi-ai` / `pi-coding-agent`
  1.7.0; the consumed type surface is unchanged (`compat.d.ts` and
  `api/openai-completions.d.ts` byte-identical to 1.6.0).
- **`/nan-debug` and cache-anomaly notes reflect pi-ai 1.7's hook contract:**
  `onResponse` now fires once per attempt, error responses included. The
  `cf-ray` join was already last-wins and is now pinned by a test; the HTTP
  attempt tap stays, since the hook still carries no per-attempt timing,
  attempt number or payload size.

## [1.6.4] - 2026-11-26

### Fixed

- **A malformed tool call can no longer wedge a session (issue #52).** A
  `mimo-v2.6-flash` session sat on HTTP 400 `Invalid request. Check your request
parameters.` for two hours across every retry and thinking level. The report
  blamed `estimateRequestTokens()`; the transcript says otherwise — the request
  that failed carried 561,307 prompt tokens against a 1,048,576 window (the
  estimator answered 625,484 for the same bytes, i.e. it _over_-estimates at
  3.867 bytes/token), so nothing was over the window to compact. What the payload
  did carry is a phantom tool call the gateway streamed with `id: ""` and
  `name: ""`, plus pi's `"Tool  not found"` result with `tool_call_id: ""`;
  every later replay of the history returned the same opaque 400.
  `sanitizeOpenAICompatPayload` (`src/openai-compat-sanitizer.ts`) now reconciles
  announced tool calls with the `tool` messages that answer them, in one ordered
  pass: a missing id is filled from the answering result (or from a deterministic
  positional fallback), an empty `function.name` becomes `function`, an empty
  `tool_call_id` binds to the call it answers, and a result with nothing to bind
  to is dropped as the only schema-valid outcome. Real ids, grammar-tool calls
  and every unrelated field are left untouched. The overflow thresholds are
  deliberately unchanged: the ~2.0 divisor the issue proposed would fabricate an
  overflow (1,085,214 estimated tokens) for a request at 53.5 % of the window, so
  the measured calibration is pinned by
  `test/issue-52-empty-tool-call-ids.test.ts` instead.

### Docs

- Folded the three external-verify advisories as one documentation batch: the
  sanitizer module header now enumerates the #52 empty-id repair among the
  shapes it corrects (shape 6), and both READMEs scope the #52 bullet to
  function-type tool calls — non-`function` grammar calls were always left
  untouched — while keeping the overflow-size recheck and the payload repair
  as separate rescue paths. No behavior, version or catalog change.

## [1.6.2] - 2026-11-24

### Added

- **`/nan-debug` now carries per-attempt HTTP evidence (issue #49).** A
  provider-level tap injects `StreamOptions.fetch`, so every HTTP attempt is
  recorded — including the retries pi-ai hides and the `429`s that never produce
  a gateway `id`. Each `nan-http-attempts.jsonl` row carries status, the
  whitelisted response headers (`cf-ray`, `x-request-id`, `Retry-After`,
  `x-should-retry`, `rate-limit-*`), the gateway `error_type`/`error_code` of a
  non-2xx body, millisecond `time_to_header_ms`, `attempt_n`, `payload_bytes`,
  the request parameters and the process-scoped inflight/60 s counters. The
  per-request `response` row adds `duration_ms`, token `usage` and the raw
  `finish_reason`. The report embeds the window-filtered rows as
  `http_attempts.jsonl`, with a mapping table to the reference attempt CSV.
- `turns.jsonl` gains the gateway `created`, the terminal `status`, `attempt_n`
  and the request parameters; `errors.jsonl` gains `status`, `cf_ray`,
  `attempt_n` and the parsed OpenAI-style `error_type`/`error_code`/`error_param`;
  the parser accepts both the raw HTTP envelope and the `status: {inner object}`
  shape pi-ai actually writes; `metadata.json` gains `attempt_summary` (status
  counts, 429 ratios per model/hour, longest 429 streak).

### Changed

- **The shared artifact carries no content by default.** `sessions/` is opt-in
  (`--include-prompts`, with tool calls stripped; `--include-tools` keeps them;
  `--all` equals both plus `usage_window.json`), `topic` is hashed, path labels
  are MD5[:16], transport/local error text is never stored, and
  `usage_window.json` stays out of the zip unless `--all`. The preview states
  exactly what will be shared.
- **The default report directory and zip are named after the emission
  timestamp** (`nan-debug-report-YYYY-MM-DDTHH:mm:ss`, UTC; the zip uses `-`
  instead of `:`), so consecutive runs no longer overwrite each other. `--out`
  is respected verbatim.

## [1.6.1] - 2026-11-23

### Added

- **`NAN_MODEL_FACTS`: an exported, typed, provenance-carrying model-facts
  catalog (issue #47).** One frozen entry per billed chat model — limits, cost
  rates, modalities, reasoning contract and compat, plus the facts that used to
  live only in prose: `toolCalling` (`openai-tools` / `xml`), `maxTokensSemantics`
  (total vs visible-answer budget), `thinkingBudget`, `cacheMode`, `billingClass`,
  `parallelToolCalls`, `structuredOutput` and `coldCeilingTokens`. Every cell
  carries a provenance id resolved by `NAN_MODEL_FACTS_META.sources`, and the
  one measurement that is endpoint-wide rather than per-model (the cold-prompt
  524 ceiling) ships separately as `NAN_ENDPOINT_FACTS` instead of being
  attributed to every model. Facts only: no policy, no pi Model objects, no
  network read, and the provider registration path is untouched.

## [1.6.0] - 2026-11-21

### Changed

- **Realigned with pi 1.6.0 / pi-ai 1.6.0 (issue #45).** devDependencies
  `1.5.1 → 1.6.0`; the package version follows the verified pi release line
  (`1.5.8 → 1.6.0`). The peer range stays `^1.4.0`: nothing in this package
  needs 1.6.0, and the verified baseline is not the support range.

### Added

- **pi-ai 1.6.0 contract tests** (`test/pi-ai-1-6-0-contract.test.ts`): the NaN
  `system` role stays `system` even though 1.6.0 flipped the
  `supportsDeveloperRole` default to OpenAI's own API (#10741), a flat
  `usage.reasoning_tokens` is now counted, no NaN request carries `strict`
  tool schemas, and NaN's mid-stream drop texts (`Connection closed.`, bare
  `ECONNRESET`/`EPIPE`/`ETIMEDOUT`, `connection reset by peer`) are retryable.

### Compatibility notes (upstream 1.6.0 → this package)

- **Type surface unchanged.** pi-ai `index.d.ts`, `compat.d.ts` and
  `api/openai-completions.d.ts`, and pi-coding-agent `index.d.ts`, are
  byte-identical to 1.5.1. No `src/` change was needed.
- **Wire unchanged.** A base-vs-change capture (every catalog model ×
  `off`/`low`/`max`, with tool history and thinking blocks) is byte-identical
  between 1.5.1 and 1.6.0 — same request bodies, same reported usage.
- **Upstream-only wins for NaN users:** more gateway drop wordings are retried
  automatically, reasoning is counted when a gateway reports it flat, MCP
  `tool_search` tools survive resume/`/reload` again, and `reload()` re-emits
  `session_start` so the media MCP server reconnects.
- **Not affected:** the 1.6.0 breaking change (extension components `render()`
  returning `readonly string[]`) — this package registers no TUI components;
  the removed `resolveModelScope`/`restoreModelFromSession` exports — not
  imported; the new strict-schema guard (#12049) — `openai-completions`
  defaults `supportsStrictMode: false`, so NaN never sends `strict`.

## [1.5.8] - 2026-11-18

### Added

- **cf-ray of every response in the debug report (issue #35 S11, owner order
  2026-11-18).** The provider appends `{response_id, cf_ray, model,
observed_at}` for every stream that produced a gateway id to the local
  `<agentDir>/nan-response-rays.jsonl` sidecar (success and failure paths,
  newest 50,000 lines, best-effort writes, four fields only), and `/nan-debug`
  joins it into `turns.jsonl` as `cf_ray` (null when uncaptured). NaN support
  gets the rays of any pair of calls without waiting for an anomaly
  recurrence; the #17 anomaly capture is unchanged.

### Added

- **`/nan-debug` error tracking and flexible `--interval` windows (issue #44).**
  The report gains `errors.jsonl` (one row per errored turn: error class,
  200-character message fragment, MD5 hash of the full message, input/output
  tokens, response id), `error_summary` (total + byClass) in `metadata.json`,
  an errors line in the preview, and the raw window-filtered session JSONL
  files under `sessions/`. `--interval` accepts relative spans (`5min`, `2h`,
  `3d`, `1mes`), date/time ranges (`2026-11-10 - 2026-11-11 17:30`,
  `10:30 - 11:00`, `23:00 - 01:00`), open ends (`2026-11-10 -`,
  `- 2026-11-10`), year-months (`2026-11 - 2026-12`) and single timestamps; it
  is mutually exclusive with `--window`, capped at 90 days, and parsed
  deterministically with no LLM calls.

### Fixed

- **EV-2026-11-18 correction batch (6 blockers, 4 advisories).** Every
  documented `--interval` range/open form now parses at the command boundary
  (the value spans tokens up to the next `--` flag, quotes stripped);
  interval windows include sessions on their start date at `--window` parity
  (day-granular filtering); `metadata.json` carries `error_summary`;
  `sessions/` hashes the `cwd` header so no raw path reaches the report and
  the redaction wording (report template, README EN/ES, module header) is
  scoped to that truth; relative spans report their real day count; the
  interval parser reads UTC only; the module header again states byte-identical
  zip output unconditionally with the correct 200-char/hash figures; and the
  full test gate is green again with the #44 layout-test edit applied.

## [1.5.7] - 2026-11-17

### Changed

- **`qwen3.8-flash` sends `max_tokens` again (issue #36).** NaN support reported
  the gateway fix deployed and validated (`max_tokens` honours a 1,024-token
  budget), so the interim `max_completion_tokens` override from issue #34 is
  removed and `bun run generate-models` puts the model back on the classic
  field. `qwen3.8-max` keeps its own `max_completion_tokens` override, which
  comes from the 2026-11-17 docs and is independent of the #34 interim. The
  sanitizer's per-model opt-out (`SanitizerOptions.preserveMaxCompletionTokens`)
  stays: it is the mechanism that carries `qwen3.8-max`.
- **The proxy response cache is gone.** NaN disabled it on 2026-11-17: two
  identical requests now return two real completions, each with its own usage
  (the issue #17 replay). The `/nan-debug` cache-anomaly capture stays as a
  relapse tripwire and the READMEs record the new state.

## [1.5.6] - 2026-11-17

### Added

- **`qwen4-max` and `hy4-flash` in the catalog.** Both are chat models NaN serves
  (live `GET /v1/models`, 2026-11-17) and documents on
  [Models](https://nan.builders/docs/models), but models.dev provider `nan` lists
  neither, so without a catalog entry the live merge would have handed them the
  128K/4K placeholder. Documented values: `qwen4-max` 1,000,000 / 131,072 with the
  full `reasoning_effort` ladder; `hy4-flash` 1,048,576 / 65,536, text+image, with
  `none` as its off switch. Both carry `thinkingLevelMap.off`, so `thinking: off`
  reaches the gateway as `reasoning_effort: "none"`.

### Fixed

- **`xhigh` and `max` are now selectable on the models whose docs declare them.**
  pi-ai treats both levels as opt-in: `getSupportedThinkingLevels` only lists them
  when the catalog's `thinkingLevelMap` carries a non-null entry, and any request
  for them was silently clamped to `high` — so `max` reached the gateway as
  `reasoning_effort: "high"`. The catalog now declares identity entries for
  `deepseek-v4-flash`, `gemma4`, `qwen3.6`, `glm5.3`, `glm5.3-flash`,
  `qwen3.8-flash`, `qwen4-max` and `mimo-v2.6-flash` (where NaN applies `xhigh`
  as `max`). It matters concretely on `qwen3.6`/`gemma4`, whose documented
  reasoning cap is 16,384 tokens at `high` and 32,768 at `xhigh`/`max`. The
  models whose docs document only the off switch (`hy4`, `hy4-flash`,
  `qwen3.8-max`) and the two outside the reasoning contract
  (`kimi-k3.1-pro`, `deepseek-v4-pro`) stay at `off`…`high`.
- **`glm5.3` is text-only.** The card and the pi page now state that an image, audio,
  video or file part answers 400 (earlier turns included); the catalog still declared
  `text, image` from the 2026-10-14 docs. models.dev agrees.
- **`glm5.3` / `glm5.3-flash` map `thinking: off` to `minimal`** — the docs state GLM
  cannot stop reasoning and applies `none` as `minimal`, its shortest reasoning
  (`glm5.3` previously mapped to `low`).
- **`qwen3.8-max` sends `max_completion_tokens`.** Its `max_tokens` bounds only the
  visible answer and the reasoning bills on top of it — the quota blowout issue #34
  fixed for `qwen3.8-flash`, now also documented for this model.
- **The larger models declare their documented limits** instead of the flat 32,768
  default: `kimi-k3.1-pro` 1,048,576, `deepseek-v4-pro` 393,216, `hy4` 65,536,
  `qwen3.8-max` 131,072. `kimi-k3.1-pro` and `deepseek-v4-pro` stay outside the
  reasoning contract (the docs do not map their `none` aliases), so no
  `reasoning_effort` is sent for them.
- **`qwen3.8-flash` maps `thinking: off` to `none`.** The docs now state `none` turns
  its reasoning off; the catalog previously declared the parameter as
  "accepted but not adjustable" and sent nothing.
- `reasoning_effort` ladders follow the 2026-11-17 docs: `deepseek-v4-flash` declares
  `none` + the steering values (the measured `none`-only suppression is unchanged and
  still drives its off map), `mimo-v2.6-flash` declares `none`/`low`…`max`, and the
  `qwen3.6`/`gemma4`/GLM ladders include `xhigh`. The effort list now lives only in
  `scripts/manual-overrides.ts`; the generator's duplicate map is gone.

## [1.5.5] - 2026-11-16

### Changed

- **Media MCP bridge pin `nan-mcp-server@1.3.0 → 1.5.0`** (issue #40, auto-created by
  `scripts/check-nan-mcp-server.ts`; verdict "safe to bump"). Every tracked tool is
  still exposed, and `1.5.0` adds one: `get_usage` — real consumption and the credit
  pool from `GET /v1/usage`, which the server recommends over the legacy `get_quota`
  whose counters can be stale (flagged when they lag behind real activity). Native
  `pi.registerMcpServer()` registration forwards it automatically as
  `mcp__nan_media__get_usage`; no bridge code changed. The upstream `1.4.0`
  `qwen-image-2.1` image support needs no package change either (the native image
  model already exists in `src/images.ts`). Both READMEs document the 10-tool surface
  and the new default.

## [1.5.4] - 2026-11-12

### Changed

- **`/nan-usage` rewrote its output around NaN's credits billing system** (issue #37).
  Replaced monthly-token-cap bars with a credits-first layout:
  a progress bar showing `used / allowance (remaining)` of your plan's
  credit bucket, a period start/end, and per-model rows (`inputM / cachedM /
outM · credits (cr)`), sorted by credits consumed. The static fallback
  (no API key) still shows the documented monthly caps table. The old
  “models with monthly caps / uncapped models / window totals” sections are
  gone.

## [1.5.3] - 2026-11-11

Feature release: cache-anomaly evidence capture and the deterministic `/nan-debug`
collector. Patch version because the verified pi baseline is unchanged (pi-ai 1.5.1 /
pi 1.5.x); no provider API surface changed.

Bugfix release: `qwen3.8-flash` requests are bounded by `max_completion_tokens` so the
reasoning phase stops billing the quota unchecked. Verified against pi-ai 1.51 / pi 1.5.x.

### Added

- **`cf-ray` capture on the #17 cache signature (issue #35).** When two streams
  for the same model return the same gateway `id` + `created`, the provider
  appends one record to `<agentDir>/nan-cache-anomalies.jsonl` with the model,
  both `cf-ray` values, ISO timestamps and a SHA-256 of the request payload.
  Headers come from pi-ai's `onResponse`; the pair comes from raw
  `onProviderStreamEvent` chunks because pi only persists `id`. Local-only: no
  prompt/response content, no credentials, no paths, no upload; a write failure
  never breaks a stream.
- **`/nan-debug [topic] [--window N] [--out file] [--emit]`.** Deterministic,
  no-LLM collector that reads session JSONL plus the anomaly capture and writes
  a redacted report (`README.md`, `anonymized_usage.jsonl`, `turns.jsonl`,
  `anomalies.jsonl`, `metadata.json`), prints a preview, and writes the
  shareable zip only with `--emit`. `--window` additionally fetches
  `GET /v1/usage` for the same period (permission-gated by the explicit flag).
  `--out` rejects a flag token as its value (no silently dropped `--emit` or
  `--window`) and expands a leading `~/` to the home directory, so the README
  example writes where it says. Session/worktree labels are MD5-truncated to 12
  chars, `errorMessage` is
  reduced to a fixed class, and identical inputs produce byte-identical zip
  bytes.

### Fixed

- **`qwen3.8-flash` sends `max_completion_tokens` instead of `max_tokens`
  (issue #34).** NaN confirmed maintainer-side (2026-11-11, quoted in the
  issue) that on this model `max_tokens` does not bound the reasoning phase,
  the excess bills against the quota (explaining the 796M tokens against the
  500M cap in the 2026-09-27 `/v1/usage` survey), and
  `max_completion_tokens` IS respected as the interim bound until their
  prepared gateway fix ships. `ManualModelOverride` gains a `maxTokensField`
  override, applied per entry by the generator; the strict-schema sanitizer
  keeps its `max_completion_tokens → max_tokens` rename as the default (NaN's
  published OpenAPI schema still only documents `max_tokens`) but exempts
  models whose effective `compat.maxTokensField` is
  `max_completion_tokens`, so the field survives to the wire through the
  baseline catalog, the live merge, `models.json` overrides and the #19
  stale-store overlay alike. Scope is `qwen3.8-flash` only: accepting the
  field on the other flash models is unverified live (permission-gated probe
  needed before extending). The #21 reasoning-only-stream guard already
  covers the caveat NaN attached to their answer, so no change was needed
  there. The catalog override carries a provenance note and a revert plan:
  once NaN ships their fix, remove it —
  `test/issue-34-max-completion-tokens.test.ts` pins the override and fails
  on purpose until it is removed.

## [1.5.2] - 2026-11-10

Bugfix release: stale persisted catalogs from pre-#15 package versions no longer register
NaN's non-chat endpoints as chat models. Verified against pi-ai 1.5.1 / pi 1.5.x.

### Fixed

- **Non-chat ids dropped from stale stores at read time (issue #32).** A
  `models-store.json` written by a package version older than #15 persists `kokoro`,
  `whisper`, `rerank`, `qwen3-embedding`, `flux-2-klein`, `qwen-image-2.1` and
  `minimax-h3` as chat entries; pi-ai's cache-only restore surfaces them verbatim and
  #15's live-merge filter never runs, so they registered as chat models and a
  `pi update --models` refresh did not clear them. The #19 read-time overlay
  (`withStaleCatalogOverlay`) now drops chat-type entries whose id is in
  `NON_CHAT_MODEL_IDS` on both `getModels()` and `getAllModels()`. Image models are
  untouched: `flux-2-klein` / `qwen-image-2.1` survive as `type: "image"` entries.
  Healthy paths are unaffected — the baseline catalog and the live merge already
  exclude non-chat ids, so the filter only acts on stale-store restores.

## [1.5.1] - 2026-11-10

Catalog update for the models NaN launched on 2026-11-10 and its removal of tier-exclusive
models. Patch release: the verified pi baseline stays 1.5.x; no runtime API surface changes.

### Added

- **Four external-provider (ZDR) chat models**: `kimi-k3.1-pro`, `qwen3.8-max`,
  `deepseek-v4-pro` and `hy4`. NaN's docs and OpenAPI do not list them yet, but the live
  `GET /v1/models` does (checked 2026-11-10), so they enter the generated catalog through
  `MANUAL_ONLY_MODEL_IDS` with per-model provenance notes: contextWindow from NaN's pricing
  page ("1M context": 1,048,576, and 1,000,000 for `qwen3.8-max` per its first-party vendor
  value), maxTokens 32,768 per https://nan.builders/docs/pi, input from first-party vendor
  modalities on models.dev (text for `deepseek-v4-pro`, text+image for the others),
  reasoning on, cost 0. No `reasoning_effort` mapping is declared: how the gateway handles
  it for external providers is unmeasured.

### Changed

- **`glm5.3` moves from premium live-only into the general catalog.** NaN removed
  tier-exclusive models on 2026-11-10 and the live `/models` lists `glm5.3` for a
  non-premium key. It keeps the capability values it carried (name "GLM 5.3", 1,048,576 /
  131,072, text+image, reasoning effort low/medium/high/max, `thinkingLevelMap { off: "low" }`)
  as a `MANUAL_OVERRIDES` entry over the models.dev data.
- The dead live-only mechanism (`LIVE_ONLY_MODEL_IDS` in the generator,
  `LIVE_ONLY_MODEL_DATA` in `src/fetch-models.ts`) is removed; the live merge and the stale
  catalog overlay treat `glm5.3` like any catalogued id.
- **`minimax-h3` is classified as non-chat** (`NON_CHAT_MODEL_IDS`): the live `/models`
  lists it with owned_by "nan" and models.dev reports a video output modality, so it is
  never registered as a chat model or placeholder.
- **`/nan-usage` no longer flags any model as premium.** The `premium` field is removed from
  the quota table (`src/usage.ts`) together with the 👑 marker it drew on `glm5.3`, since
  NaN has no premium tier after the 2026-11-10 switch to credits. `glm5.3` keeps its
  documented rolling window (400M/4h).
- README (EN/ES) model tables, `/nan-usage` examples and AGENTS.md model facts updated.

### Known follow-ups

- `/nan-usage` still reports token windows (monthly caps, `glm5.3` rolling window) although
  NaN moved to credits.
- `reasoning_effort` behavior of the four external models needs a permission-gated live probe.

Patch release verified against pi 1.5.1 / pi-ai 1.5.1 (released 2026-11-09). devDependencies move
from 1.5.0 to 1.5.1; the peer range stays `^1.4.0` (the floor only rises on pi minor realigns).

### Compatibility with pi 1.5.1 (verified 2026-11-10)

- `dist/compat.d.ts` and `dist/compat.js` are **byte-identical** to 1.5.0. `index.d.ts` only
  adds a `cache-warming` re-export; `api/openai-completions.d.ts` adds the optional
  `promptCacheKeyMode` compat field. The surface this package consumes is unchanged.
- All 315 tests and typecheck pass against 1.5.1 unchanged.

### Changed (pi-ai behavior, provider-side impact)

- **`tools: []` is no longer sent by default** (pi-ai #11843): sessions with tool history and all
  tools disabled previously carried an empty `tools` array, which vLLM 0.20+ (also behind
  LiteLLM) rejects with `tools must not be an empty array`. NaN sits behind LiteLLM, so this
  removes a potential 400 on NaN sessions where every tool is turned off mid-conversation. No
  catalog change needed — NaN serves OpenAI-protocol models, so the removed default was never
  required here; the new `compat.requiresToolsWithToolHistory` opt-in exists in `models.json`
  should a proxy ever demand the field.
- **`fitMaxTokens` reserves a proportional margin** (pi-ai #10497): the default `maxTokens` fit
  now keeps 15% of the estimated input unused (instead of a small fixed token margin), capped so
  a near-full window still allows up to 32,768 output tokens. This reduces the requests that
  trigger NaN's generic 400 `Invalid request` near the declared window — the same failure mode
  `src/context-overflow-classifier.ts` rescues downstream — and is pure pi-ai behavior: the
  catalog's declared windows are untouched.
- **Retry pattern gains "cut short after the reply had begun"** (pi-ai #11879): dropped upstream
  streams phrased that way are now retried. Our issue #2 contract is intact — the pattern still
  contains `"ended without"`, so NaN's missing-`finish_reason` truncations stay retryable
  (`test/issue-2-truncated-stream.test.ts`, `test/generated-catalog.test.ts`).

### Added (documented for NaN users; `models.json`-only, no code)

- Contract tests pinning the 1.5.1 behavior for NaN (`test/pi-ai-1-5-1-contract.test.ts`):
  no catalog model ever sends `tools: []` with tool history and all tools disabled, and no
  catalog entry sets the new compat opt-outs — pi-ai's safe defaults govern NaN.

- New OpenAI-completions compat escape hatches available per model in `~/.pi/agent/models.json`:
  `compat.requiresToolsWithToolHistory` (send `tools: []` when history has tool calls — for
  proxies that require the field), `compat.requiresNonNullAssistantContent` (send `""` instead of
  `null` in assistant messages that only carry tool calls), and `compat.promptCacheKeyMode`
  (`auto`/`enabled`/`disabled` — control `prompt_cache_key`; `auto` never enables it for NaN).

## [1.5.0] - 2026-11-02

Minor realigns with the pi release line (pi 1.5.0, released 2026-11-02). The type surface
consumed by this package is **byte-identical** to 1.4.0 in `compat.d.ts`, `index.d.ts`,
and `api/openai-completions.d.ts`; devDependencies and peer range floor move from 1.4.0 to
1.5.0 (expressed as `^1.4.0`).

### Compatibility with pi 1.5.0 (verified 2026-11-02)

- `compat.d.ts`, `index.d.ts`, and `api/openai-completions.d.ts` are **byte-identical**
  to 1.4.0 — no type changes to the surface this package consumes.
- pi-ai 1.5.0 drops TypeBox re-exports from the root index (TypeBox is now only on
  compat), but this package never imports `Type`/`TSchema`/`Static` from the bare
  pi-ai root — only from compat where it stays available. Unaffected.
- Two new exports in 1.5.0 (`utils/streaming-json.ts`, `utils/string-enum.ts`) are not
  consumed by this package.
- pi-schema 1.5.0 replaces TypeBox for tool argument validation in pi itself; the
  validation engine change is upstream-side and does not affect provider-side behavior.
- All tests and typecheck pass against 1.5.0.
- Peer range floor rises from `^1.3.0` to `^1.4.0`.

### Added

- **Extension changelog support**: the `pi` field in `package.json` now includes
  `"changelogPath": "CHANGELOG.md"` so pi shows changelog entries to users on the
  next fresh launch after an update (pi 1.5.0 feature).

## [1.4.0] - 2026-10-26

Minor realigns with the pi release line (pi 1.4.0, released 2026-10-21) and adds a
provider attribution header. `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent`
devDependencies move from 1.3.0 to 1.4.0; **the peer range floor rises from `>=0.99.0` to
`1.3.0`** (now expressed as `^1.3.0`).

### Compatibility with pi 1.4.0 (verified 2026-10-24)

- The pi-ai 1.4.0 type surface this package consumes only ADDS exports
  (`utils/identity.ts`: `ClientIdentity`/`UserAgentMode`/`PI_ATTRIBUTION`, plus
  `PI_AI_VERSION`); `compat.d.ts` and `api/openai-completions.d.ts` are byte-identical to
  1.3.0. All tests and typecheck pass against 1.4.0.
- `transform-messages.js` is identical to 1.3.0 — the cross-model thinking drop is intact,
  so `CROSS_MODEL_GUARD_PI_AI_CEILING` stays `1.3.0` (the guard still only registers on
  older hosts and remains deprecated).
- The `thinkingLevelMap.off` branch in `buildRequest` still fires (~line 665).
- pi-ai 1.4.0 routes provider attribution headers through `options.identity`
  (`getIdentityHeaders`); extensions' `before_provider_headers` no longer see the
  OpenRouter/NVIDIA/OpenCode headers. This package never used that hook — unaffected.
- `RETRYABLE_PROVIDER_ERROR_PATTERN` now wraps status codes in `(?<![a-z0-9])…(?![a-z0-9])`
  lookarounds (no more false retries on digits inside request ids) and adds more gateway
  upstream-failure wordings (`upstream.?request.?failed`, `stream disconnected before
completion`, …) — directly relevant to NaN's LiteLLM gateway, upstream-side.
- Upstream fixes benefiting NaN users (OpenAI Completions API): whitespace-only tool output
  no longer produces a 400 (#8720), and sessions no longer break after recovery from an
  output-limit cutoff (#11227 — relevant to NaN's reasoning-only stream truncations).
- pi 1.4.0 fixes loading extensions that import `@earendil-works/pi-ai/models` (#11156):
  `clampThinkingLevel` becomes usable on pi >= 1.4.0 hosts (would require version-gating;
  the peer floor stays >= 0.99.0, so subpath imports remain avoided).

### Removed

- **The cross-model thinking guard** (`src/cross-model-thinking-guard.ts`, the
  `NAN_THINKING_GUARD` opt-out and `src/pi-ai-version.ts`), as scheduled in 1.3.0: pi-ai
  1.3.0 drops cross-model thinking in `transformMessages` itself, and the peer floor now
  guarantees every supported host ships that fix. The version gate, the env opt-out and
  their tests (`test/cross-model-thinking-guard.test.ts`, `test/pi-ai-version.test.ts`)
  are gone with it. The opaque-400 → context-overflow reclassification (issue #3 layer 2)
  stays — oversized tool outputs and images are not thinking blocks and pi-ai cannot
  shrink them.

### Added

- **Provider attribution header**: every model registered by this package's providers now
  carries `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>` (new `src/attribution.ts`),
  attached at model level so pi-ai merges it over its identity headers on every supported
  host (verified on pi-ai 0.99.1 and 1.4.0 alike). It covers the generated baseline, the
  live merge (matched, live-only and unknown-id placeholders), the stale-catalog overlay,
  image models and the `/nan-usage` quota fetch. pi's own `User-Agent` is never rewritten;
  the header is silently omitted when the package version cannot be resolved.
  **Privacy gate**: the extension wires the header to pi's `enableInstallTelemetry`
  setting — with telemetry disabled the header is stripped from every read (evaluated
  live, so a mid-session change applies on the next request); the gate is installed at
  `src/index.ts` and consumed by `withProviderAttribution`, the stale-catalog overlay
  wrappers and the usage fetch.

### Changed

- The SDK version-check workflow now runs daily at 00:00 UTC **Monday through Saturday**
  (maintainer decision): it catches the measured evening release cluster (43% of pi
  publishes land 19:00–23:59 UTC) within about an hour. Sunday is excluded; a release
  published that day is caught by the Monday 00:00 run.

## [1.3.0] - 2026-10-15

Minor realigns with the pi release line (pi 1.3.0). Resolves the SDK version-check
issue #25: `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent` devDependencies
move from 1.2.0 to 1.3.0; the peer range stays `>=0.99.0 <2`.

### Compatibility with pi 1.3.0 (verified 2026-10-15)

- The pi-ai 1.3.0 type surface this package consumes is unchanged: `compat.d.ts` and
  `api/openai-completions.d.ts` are byte-identical to 1.2.0, the `thinkingLevelMap.off`
  branch in `buildRequest` still fires, and the only removed export
  (`utils/assistant-message-frame`) is unused here. All 318 tests and typecheck pass
  against 1.3.0.
- **pi-ai 1.3.0 implements the upstream fix for issue #3**: `transformMessages` now
  DROPS thinking blocks produced by a different model instead of downgrading them to
  unbounded plain text (`if (!isSameModel) return []`). The replayed cross-model
  reasoning can therefore no longer overflow the destination window on pi >= 1.3.0.
- pi-ai 1.3.0's `RETRYABLE_PROVIDER_ERROR_PATTERN` expands with gateway/upstream wording
  ("The service is temporarily unavailable" #10965, upstream-provider wrapper text
  #10842) and pi fixed OpenAI-compatible streams where a proxy such as LiteLLM sends
  reasoning and content in the same chunk (#10926) — both directly relevant to NaN's
  LiteLLM gateway. These are upstream-side; no package code rides on them.

### Changed

- **The cross-model thinking guard is now VERSION-GATED and deprecated.** pi-ai 1.3.0
  drops cross-model thinking itself, so the guard only registers when the host's resolved
  pi-ai is older than 1.3.0 (new `src/pi-ai-version.ts` resolves the host's instance with
  the same host-anchored strategy as the loader; an undeterminable version keeps the
  guard on as the conservative older-pi default). The guard is scheduled for **removal in
  the next package release** — users on pi < 1.3.0 should update pi. New
  `crossModelThinkingGuardCovers()` and `registerCrossModelThinkingGuard(pi, { piAiVersion })`
  are tested in `test/cross-model-thinking-guard.test.ts` and `test/pi-ai-version.test.ts`.
- `test/issue-3-model-switch-overflow.test.ts` acceptance criteria updated to the new
  upstream reality (not weakened): the replayed-thinking scenario now pins pi-ai 1.3.0's
  own drop behavior (turn succeeds with the guard disabled), and the opaque-400 →
  context-overflow reclassification contract is still exercised end-to-end through an
  over-window request pi-ai cannot shrink (oversized user content).
- Both READMEs note the guard's version gating and the update recommendation for
  pi < 1.3.0 users.

### Added

- **Automated SDK update PRs** (completes the issue #25 automation): the weekly
  `check-pi-sdk-versions` workflow now prepares a branch + PR when a minor/major bump (or
  a peer-range warning) is detected — `scripts/prepare-sdk-update-pr.mjs` bumps the
  devDependencies, the workflow runs `bun install && bun test && bun run typecheck`,
  attaches a type-surface diff (`index.d.ts` / `compat.d.ts` / `openai-completions.d.ts`)
  between the old and new tarballs, and opens the PR idempotently (`chore/pi-sdk-<version>`).
  The `sdk-monitor` issue now lists the concrete bumps instead of static package names.
  Documented in `docs/sdk-version-monitoring.md` (whose stale peer-range lines were also
  corrected to `>=0.99.0 <2`).
- **pi-ai contract tests** (`test/pi-ai-contract.test.ts`): pin the upstream behaviors
  this package relies on — `transformMessages` drops cross-model thinking (including
  signed/redacted blocks) while same-model thinking survives, and a LiteLLM-style chunk
  carrying reasoning + content together (upstream #10926) yields a thinking block that
  precedes the text block. Focused failure messages point at the recorded facts in
  `AGENTS.md` instead of surfacing as unrelated acceptance failures.

---

## [1.2.1] - 2026-10-15

Patch: removes the dead official web-search bridge.

### Removed

- **The `nan-search` MCP bridge.** NaN's official remote MCP server
  (`https://api.nan.builders/mcp`) no longer exposes any tool: `initialize` answers
  with an empty `capabilities.tools` and `tools/list` returns `{"tools":[]}` — verified
  with a valid key on 2026-10-15 — and every MCP mention disappeared from NaN's docs
  (the old `/docs/mcp` page now redirects to `/docs/agent-setup`). Registering a server
  that exposes nothing only left a tool-less `nan-search` entry in `/mcp`, so the bridge,
  its `NAN_MCP_TOOLS` env var, and its persisted `webSearch` toggle are gone.
- `test/mcp-search.test.ts` (the removed bridge's test file).

### Changed

- `/nan-mcp` now manages only the community media server; `web-search` (and its
  aliases `search`, `web_search`, `official`, `nan-web-search`) are no longer accepted
  targets, and the `webSearch` key is no longer written to `nan-provider.json`.
- Both READMEs carry a warning block explaining that `web_search`/fetch must now come
  from the user's own MCP server (with a `mcp.json` example), plus the
  "Built with NaN" badge.

---

## [1.2.0] - 2026-10-14

Minor realigns with the pi release line (pi 1.2.0). Closes issue #23.

### Added

- **Catalog authority order is now explicit** (`AGENTS.md`): a manual override
  while the docs have not changed, then https://nan.builders/docs/models as the
  source of truth, then models.dev — a downstream mirror a human updates later.
  When the docs change and an override predates it, the docs win **but the
  override is re-probed live first**; when the probe disagrees with the docs,
  the measurement wins.
- **`LIVE_ONLY_MODEL_DATA`** (`src/fetch-models.ts`): documented capabilities
  for tier-gated live-only models. `glm5.3` (premium) previously registered live
  with the blind `UNKNOWN_MODEL_LIMITS` placeholder (128K/4K, text-only, no
  reasoning), contradicting the docs. It now gets `1,048,576` / `131,072`,
  text+image input and `thinkingLevelMap { off: "low" }`, applied by both
  `mergeLiveWithGenerated` and `buildOverlayMap`. It stays out of the static
  baseline so a non-premium key never sees a model it cannot call, and the
  stored catalog still decides which ids exist (issue #19 invariant intact).

### Changed

- **pi SDK `1.0.0 → 1.2.0`** (`@earendil-works/pi-ai` and
  `@earendil-works/pi-coding-agent`, devDependencies). Drop-in: pi-ai 1.2.0's
  `index.d.ts` is byte-identical to 1.0.0, and the peer range `">=0.99.0 <2"`
  already covered it, so no code changed. The package version realigns to the
  pi release line per the `AGENTS.md` version policy.
- **Context windows follow the docs**: `deepseek-v4-flash`, `glm5.3-flash` and
  `qwen3.8-flash` move to `1,048,576`. models.dev had the rounded `1,000,000`
  for the first two and a stale `262,144` for `qwen3.8-flash`, while the docs
  state "1M token context (1,048,576 tokens)". The earlier `qwen3.8-flash`
  override had been withdrawn on 2026-09-07 when the docs read "262K token
  context, the model's native window".
- **`mimo-v2.6-flash` can now disable reasoning**: the docs called its depth
  "not adjustable", but the live gateway makes `reasoning_effort` effective at
  the off end, so the catalog gains `thinkingLevelMap { off: "none" }`.
- **`deepseek-v4-flash` reasoning contract re-verified**: the docs' "any value
  (no effect)" claim is stale. A 2026-10-14 probe (with `mimo-v2.6-flash` and
  `qwen3.6` as controls) gave 0 reasoning tokens for `none` on all three, while
  `low`/omitted kept reasoning on (57/63, 22/17, 951/905) and `minimal` gave 109. The measured behavior stays: `reasoningEffortValues: ["none"]` plus
  `thinkingLevelMap { off: "none" }`.
- **Reasoning-only stream limit** documented with the gateway's real figures in
  `src/reasoning-only-stream-guard.ts`: 45,000 reasoning characters / 420 s
  (600 s once the turn has passed that count), not the previously stated
  60,000.

### Verified

- `bun test` — 330 pass / 0 fail; `bun run typecheck` clean;
  `bun run generate-models` idempotent.
- The live probe and the path-protection records for the updated tests live in
  `docs/fix/docs-as-source-of-truth/decisions.md`.

## [1.0.2] - 2026-10-12

### Changed

- **Media MCP bridge pin bumped `nan-mcp-server@1.1.2 → 1.3.0`** (issue #22,
  auto-created by `scripts/check-nan-mcp-server.ts`; verdict "safe to bump,
  non-breaking"). Verified from the published tarballs: every bridged tool is
  still present and `1.3.0` adds exactly one tool, `get_quota` (read-only,
  free, third-party dashboard route `/api/usage/quota`). Because the bridge
  registers the whole server with `exposure: "direct"`, `get_quota` is exposed
  automatically as `mcp__nan_media__get_quota` — documented in both READMEs,
  `AGENTS.md`, and the `NAN_MEDIA_MCP_VERSION` default. The `renderIssueBody`
  bump hint pointed at the nonexistent `src/mcp/nan-media.ts`; corrected to
  `src/mcp/media-server.ts`.

## [1.0.1] - 2026-10-02

### Fixed

- **`deepseek-v4-flash` max-token ceiling** (issue #20): the gateway rejects
  `max_tokens` above ~256k for this model with `403 permission_error`
  (measured 2026-10-02: 256,000 → 200; 262,143 → 403), and the models.dev
  value `384000` made every request fail. The catalog pins `maxTokens: 32768`
  per the official NaN pi docs via `MANUAL_OVERRIDES`; `contextWindow`
  unchanged. The issue-#19 read-time overlay propagates it to stale stores.
- **Reasoning-only stream guard** (issue #21): NaN can close a reasoning-only
  stream with `finish_reason: "length"` on an empty delta plus an unbilled
  `nan_truncation { reason: "reasoning_only_stream" }` marker that pi-ai
  discarded, surfacing a useless empty turn. The provider now classifies it as
  a retryable error instead of a silent stop.

## [1.0.0] - 2026-10-01

### Changed

- **Version scheme now tracks pi**: the package MAJOR.MINOR aligns with the pi
  release line the release is verified against (pi 1.0.0 → package `1.0.x`);
  PATCH is the normal cadence between pi minor releases. The peer dependency
  range stays independent (`>=0.99.0 <2`) — the version marks the verified
  baseline, not the support range. Documented in `AGENTS.md`.

### Fixed

- **Large cold prompts no longer wedge the session on HTTP 524** (issue #18).
  Cold requests above ~208k tokens (~1 MB body) past Cloudflare's 120 s Proxy
  Read Timeout return `524 origin_response_timeout` with no provider body:
  pi-ai retried the identical cold payload 3× (always failing) and
  `isContextOverflow()` matched nothing, so the session wedged permanently
  (measured: cold 208,036 tokens OK at 12.9 s; ~220k and ~286k → 524 at ~126 s;
  same sizes warm answer in ~10 s). The provider now reclassifies a 524 on an
  estimated over-ceiling request as a context overflow so pi compacts and
  retries — same mechanism as the issue #3 generic-400 rewrite, but keyed on
  the measured cold-cache practical ceiling `NAN_COLD_CACHE_CEILING_TOKENS`
  (200,000 tokens) instead of the model's declared window. A 524 on a smaller
  request stays a genuine transient retryable error. The catalog's declared
  context windows are unchanged; the practical ceiling is documented in the
  READMEs and `AGENTS.md`.
- **A stale persisted catalog no longer shadows new capability data**
  (issue #19). pi-ai restores `models-store.json` entries verbatim at
  cache-only registration and lets them replace the static baseline per
  id+type, so a catalog written by an older package version (e.g. without
  `thinkingLevelMap`) silently disabled the #16 fix after upgrades.
  `src/provider-factory.ts` now wraps `getModels`/`getAllModels` so the
  generated catalog's capability data (chat ids, plus image ids from the image
  baseline) is applied at read time: the persisted store decides which ids
  exist, the generated catalog decides capabilities; ids outside the catalog
  (premium live-only `glm5.3`, ghosts) pass through untouched. Upgrading the
  package now takes effect without deleting `~/.pi/agent/models-store.json`.

## [0.11.0] - 2026-10-01

### Added

- **Native NaN image models for pi 1.0** (flux-2-klein, qwen-image-2.1). Registered as pi image models (type "image", api "nan-images"), reachable from codemode with models.generateImages() and from extensions with ctx.modelRegistry.generateImages(). flux-2-klein supports text-to-image and image-to-image (POST /v1/images/edits, up to 4 references); qwen-image-2.1 supports text-to-image. Both require the inference tier, are rate-limited separately from chat (20 req/min, 100 req/month shared) and do not consume the chat token budget. Requests ask for b64_json; the MIME type is sniffed from the decoded bytes because NaN returns no MIME type. Sources: https://nan.builders/docs/models and https://nan.builders/openapi.json (checked 2026-10-01).
- MCP server description for nan-search and nan-media (shown in pi's system prompt and used to rank MCP tools in tool search).

### Changed

- **pi 1.0.0 support**: peer range widened from "`>=0.99.0 <1`" to
  "`>=0.99.0 <2`"; devDependencies moved to pi/pi-ai 1.0.0. The package code is
  unchanged for this — pi-ai 1.0.0's public type surface is identical to 0.99.1.
- **MCP tool ids documented for pi >=0.99.2**: pi now sanitizes every character
  except `[A-Za-z0-9_]`, so the tools are `mcp__nan_search__web_search` and
  `mcp__nan_media__*` (hyphens on pi 0.99.0-0.99.1).

### Documentation

- Media bridge tool list updated to `nan-mcp-server@1.1.2`'s real surface
  (8 tools: the 5 previously documented plus `list_models`, `embed_text`,
  `rerank_documents`). `AGENTS.md` and both READMEs now match the pinned server;
  no code change. Also records the issue #17 triage verdict
  (`docs/fix/issue-17-gateway-cache/decisions.md`): payload provably clean, NaN
  gateway response cache identified as the anomaly.

## [0.10.3] — 2026-10-01

### Fixed

- **Non-chat live `/models` ids are no longer registered as chat models**
  (issue #15). NaN's `GET /v1/models` endpoint returns ids for
  embedding/rerank/TTS/STT/image endpoints (`qwen3-embedding`, `rerank`,
  `kokoro`, `whisper`, `flux-2-klein`, `qwen-image-2.1`) alongside chat
  models, so the live `/models` merge was registering them as chat models —
  pi's chat picker offered them and requests failed with 404.
  - `src/fetch-models.ts` now exports `NON_CHAT_MODEL_IDS` (single source of
    truth: id → provenance reason) imported by `scripts/generate-models.ts` —
    one definition, no duplicate. The generator already excluded
    `qwen-image-2.1`; all six ids are now in the same guard.
  - `mergeLiveWithGenerated` skips the placeholder for those ids and reports
    them in a new `MergedCatalog.nonChat: string[]` bucket; they never enter
    the provider registry. `resolveCatalog` exposes
    `ResolvedCatalog.nonChatIds: string[]` (`[]` on the fallback path).
  - `baselineModels` filters them defensively as an extra safety layer.
  - Uncatalogued CHAT ids (not in the list above) keep getting the
    conservative placeholder — that behavior is unchanged.

## [0.10.2] — 2026-10-01

### Fixed

- **Cross-model thinking guard no longer misfires on pi 0.99 virtual models.**
  In the `context` hook `ctx.model` is the virtual selection (`api:
"pi-virtual"`), not the physical model the router picks for that request, so
  the guard's same-model check never matched and it stripped every replayed
  thinking block — including same-physical-model reasoning on a continuation,
  losing the prompt cache and thinking continuity. Virtual selections are now
  exempt (the routed physical target is not exposed to the hook). Regression
  tests: `test/cross-model-thinking-guard.test.ts`.

- **MCP bridges now resolve the stored `/login nan` credential** (issue #14).
  The factory-time `ExtensionAPI` has no `modelRegistry` (verified pi 0.99.1),
  so stored credentials are now resolved at extension load time via
  `readStoredCredential("nan")` from `@earendil-works/pi-coding-agent`, with env
  fallback. Precedence: stored credential → env var.
  - Web-search: no longer silently skips registration — a `console.warn` now
    clarifies the missing key (mentions `/login nan` and `NAN_API_KEY`).
  - Media: no longer spawns the child process with an empty API key (which
    caused `"MCP connection closed"`). Refuses to register without a key and warns.
  - `/nan-mcp enable` now uses the real command-context `ctx.modelRegistry`
    (was using `pi.modelRegistry` which is undefined on `ExtensionAPI`) and only
    claims "Native servers registered" when they actually are (fixes false
    success message when no key resolves).
  - `/nan-mcp status` no longer prints `API key: [object Promise].` (missing
    `await` on the async key status call).
    Regression tests: `test/mcp-search.test.ts`, `test/mcp-media.test.ts`,
    `test/nan-mcp-command.test.ts`.

- **Reasoning model `finish_reason: "length"` wedge when `thinking: "off"`**
  (issue #16). pi-ai maps `reasoning: "off"` to `reasoningEffort: undefined`;
  the NaN catalog had no `thinkingLevelMap` entries, so no `reasoning_effort`
  was sent, and NaN did NOT disable reasoning — runaway reasoning (13–14K
  tokens), `finish_reason: "length"` with zero answer text, empty assistant
  message, wedged session.
  - Added `thinkingLevelMap` to the generated catalog: deepseek-v4-flash
    (`off → "none"`, 0 reasoning tokens), glm5.3-flash (`off → "minimal"`,
    38 reasoning tokens; measured 2026-09-27, repro included in the issue),
    **qwen3.6** and **gemma4** (`off → "none"`). The last two close a gap left
    by the measured-only fix: the NaN docs state that with no parameter both
    models reason by default (16,384-token budget) and that `none`/`minimal`
    skip the reasoning phase entirely
    (https://nan.builders/docs/models#controlling-reasoning, checked
    2026-10-01), so `thinking: "off"` must send `reasoning_effort: "none"`
    explicitly. The prior regression test that asserted qwen3.6 sends nothing
    was codifying that gap and has been corrected (qwen3.8-flash, whose depth
    is genuinely not adjustable, now covers the no-map case).
  - Added `thinkingLevelMap` field to `GeneratedModelEntry` and propagated it
    through `toModel()`, the generator, and the legacy fallback path in
    `src/index.ts`.
  - Corrected `reasoningEffortValues`: deepseek-v4-flash from `[]` to
    `["none"]` (only "none" has deterministic effect), glm5.3-flash from
    `["low","medium","high","max"]` to include `"minimal"` (accepted by the
    gateway, effective but not documented).
  - Updated README limits table with a note that `maxTokens` does NOT bound
    the reasoning phase (measured: max_tokens=512 still yielded 13,376
    reasoning tokens).
    Regression tests: `test/issue-16-thinking-level-map.test.ts` (end-to-end
    payload test through the real provider and mock gateway); updated
    `test/generated-catalog.test.ts` (thinkingLevelMap contract + glm5.3-flash
    override now has a non-contextWindow field).

## [0.10.1] — 2026-09-30

### Fixed

- **No more `MCP server "nan-media" is registered, but no loaded extension connects MCP servers`.**
  Hosts that build pi's resource loader without `extensionFactories` (PI WEB
  sessions) load no built-in extension at all, so `builtin:mcp` never connects
  the registered servers and pi reports them as an extension error right after
  `session_start`. `src/mcp/host-support.ts` now detects the missing connector
  through the `/mcp` command (`pi.getCommands()` unavailable → conservative
  "present"), claims `mcp_servers_change` so pi's report stays silent, and warns
  once per session with the fix (`pi config` → Built-in extensions → `mcp`).
  `/nan-mcp status` states the missing connector; `/nan-mcp enable` persists the
  toggle without registering a server that can never connect. Registrations in a
  healthy `pi` CLI session are untouched. Regression tests:
  `test/mcp-host-connector.test.ts`.

## [0.10.0] — 2026-09-29

### Breaking

- **peerDependencies require `pi >= 0.99.0`**: bumped from `>=0.83.0 <1` to
  `>=0.99.0 <1` for both `@earendil-works/pi-ai` and
  `@earendil-works/pi-coding-agent`. Older pi versions should stay on package
  0.9.x; no registerTool bridge fallback for pi <0.99.
- **Tool names changed from `nan_*` to `mcp__<server>__<tool>`**:
  `nan_web_search` → `mcp__nan-search__web_search`;
  `nan_generate_image` / `nan_edit_image` / `nan_text_to_speech` /
  `nan_list_voices` / `nan_speech_to_text` → `mcp__nan-media__*`.
  MCP now uses native `pi.registerMcpServer()` (session-scoped, visible in
  `/mcp` with source "extension").
- **MCP bridges registered natively via `pi.registerMcpServer()`**: servers are
  session-scoped, appear in `/mcp` with source "extension", and `mcp.json`
  entries with the same name take precedence. `exposure: "direct"` on both
  servers — tools are declared to the model like built-ins.
- **`/nan-mcp` now registers/unregisters live**: `enable` calls
  `pi.registerMcpServer()` (immediate); `disable` calls
  `pi.unregisterMcpServer()` (immediate — tools hidden right away).
- **Missing API key at registration**: if `NAN_API_KEY` is not set at
  extension load, the web-search server is NOT registered (previously it
  registered and errored at call time). Guidance is written to the console.
- **Media server now connects eagerly** (at registration time), not spawned per
  call. The stdio client (`src/mcp/stdio-client.ts`) is deleted; the media MCP
  server is registered natively with `exposure: "direct"`, command, args, and
  timeout (seconds) in the server config. Timeout: 120 seconds (converted from
  120,000 ms); per-request progress notifications reset the timeout.

### Changed

- **Upgraded `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent` from 0.87.1 to 0.99.1.**
  Zero source-code changes required — all 0.99.x diffs are backward-compatible
  at the import boundary: `ProviderModel<TApi>` union type is assignable where
  `Model<TApi>[]` was used; `ExtensionToolContext` supersedes `ExtensionContext`;
  the factory `await factory(api)` pattern persists. Gate green: 207 tests,
  687 expects, typecheck clean.
- **Native MCP migration** (see Breaking above): deleted `src/mcp/stdio-client.ts`,
  `src/mcp/nan-search.ts`, `src/mcp/nan-media.ts`; extracted gate resolution,
  API key resolution, media command/version/timeout helpers into new modules
  (`src/mcp/api-key.ts`, `src/mcp/media-server.ts`). Rewired `/nan-mcp` command
  to call `pi.registerMcpServer()` / `pi.unregisterMcpServer()` directly.
  All tests retargeted to the new contract.

- **Test rewrites**: `test/mcp-search.test.ts` and `test/mcp-media.test.ts`
  replaced ToolDefinition-wrapper tests with native MCP registration config
  tests. `test/compat.test.ts` updated to verify registerMcpServer calls
  instead of registerTool. `test/nan-mcp-command.test.ts` rewritten for
  native register/unregister.
  Justifications recorded in `docs/fix/native-mcp-migration/decisions.md`.

## [0.9.0] — 2026-09-29

### Changed

- **The catalog now takes _which models exist_ from
  [https://nan.builders/docs/models](https://nan.builders/docs/models)**
  (maintainer instruction, reaffirmed 2026-09-29); models.dev keeps supplying
  the numeric limits for the ids it documents. The publish workflow failed on
  `bun run generate-models` because models.dev had dropped `mimo-v2.5`, and the
  docs and the OpenAPI `model` list no longer mention it either (zero mentions
  in both, checked 2026-09-29) — `mimo-v2.6-flash` supersedes it.
  - The required-model guard now checks the docs' community chat set
    (`qwen3.6`, `gemma4`, `deepseek-v4-flash`, `mimo-v2.6-flash`) against what
    actually reaches the catalog — from models.dev **or** from a manual-only
    entry — and its failure message no longer calls models.dev the authority.
  - **`mimo-v2.6-flash` is now listed by models.dev** (2026-09-29): the
    generator stops emitting a second manual-only entry for it, keeps the
    models.dev values and attaches the manual provenance note to that entry, so
    the id can never land in the catalog twice. The manual-only entry remains
    as the fallback for the next time models.dev drops a model.
  - `qwen-image-2.1` (new on models.dev) is excluded as a non-chat model
    (`NON_CHAT_MODEL_IDS`) instead of being flagged `needs manual
verification` on every regeneration.
  - `/nan-usage` drops the `mimo-v2.5` quota row: its only source was the docs,
    and the docs no longer document the model. Historical consumption for
    `mimo-v2.5` still appears under the "models missing from the documented
    table" section.

### Removed

- **Breaking: `mimo-v2.5` leaves the static fallback catalog.** Removed by NaN
  (absent from the docs and the OpenAPI model list, checked 2026-09-29;
  superseded by `mimo-v2.6-flash`, same 1,048,576 context / 131,072 max output).
  It is recorded in `PROVIDER_REMOVED_MODEL_IDS` with its provenance, so a
  regeneration can never resurrect it, and `test/generated-catalog.test.ts`
  pins the exclusion the same way `glm5.2` is pinned. Sessions whose
  `models.json` names `mimo-v2.5` resolve it through the live `/models`
  refresh if the gateway still serves it (with placeholder limits), otherwise
  as an unknown id — use `mimo-v2.6-flash`.

## [0.8.1] — 2026-09-29

### Changed

- **devDependencies `@earendil-works/pi-ai` / `@earendil-works/pi-coding-agent` 0.84.4 → 0.87.1** ([#13](https://github.com/gtrabanco/pi-nan-provider/issues/13)).
  The `peerDependencies >=0.83.0 <1` constraint is untouched and `node scripts/check-pi-sdk-versions.mjs --report` exits 0.
  The pi-ai 0.86 breaking change (provider stream entry points `Provider.stream`, `ProviderStreams.stream/streamSimple`,
  `StreamFunction` now take a branded `TranscriptContext = { messages: Message[] }` instead of the public
  `Context = { systemPrompt?: string; messages; tools? }`; `normalizeContext(context)` produces it)
  required every test's context-literal sites to switch to `normalizeContext()` (6 test call sites). No
  `src/` file needed a behavioral change: `wrapApiForStrictSanitization` only rewrites `options.onPayload`
  and forwards `context` untouched, and `withContextOverflowClassification` forwards `context` untouched
  and only _reads_ it for the estimate — `estimateRequestTokens` still counts prompt + tools under
  `TranscriptContext` because they ride inside `messages[0]` (`toolsAdded`), so the JSON of `messages`
  carries them. Runtime behavior of the extension is unchanged.

## [0.8.0] — 2026-09-27

### Changed

- **`/nan-usage` now reads NaN's `GET /v1/usage` endpoint**
  ([API reference · Usage](https://nan.builders/docs/api#tag/usage), OpenAPI spec
  checked 2026-09-27) instead of the dashboard endpoint that required a NaN CLI
  session cookie. The endpoint is authenticated with the same personal API key
  used for chat — pi's stored credential (`/login nan`) or `NAN_API_KEY` — so the
  command no longer depends on the CLI at all.

  The endpoint reports consumption, never caps: `src/usage.ts` requests the
  window's `totals` (`limit=1` — the daily rows are never needed, `totals` always
  spans the whole window) and merges them with the documented `MODEL_QUOTAS`
  (https://nan.builders/docs/models). Output now includes the effective window,
  per-model usage vs. monthly cap, request counts, window totals, all-time totals,
  and models missing from the documented table. The default window is the current
  UTC month (aligned with the monthly caps and the billing reset);
  `/nan-usage <days>` (1–90, the endpoint's maximum) selects a rolling window and
  `/nan-usage help` prints the usage line.

  Failures are mapped from the documented statuses: `401` → run `/login nan` or
  fix `NAN_API_KEY`, `404` → the account has no usage identity, `429` → retry
  after `Retry-After` (30 requests/min, a budget separate from the model
  endpoints), `409` → service-key alias, `400`/`5xx` → endpoint detail. Without
  an API key the command still prints the static quota table, now pointing at
  `/login nan` / `NAN_API_KEY`.

- **(breaking) The NaN CLI login flow is gone from `/nan-usage`.** The command
  never reads `~/.config/nan/session.json` or `cloud-api.nan.builders` anymore:
  users who only ever ran `nan auth login` must authenticate pi instead
  (`/login nan` or `NAN_API_KEY`). `test/nan-usage-command.test.ts` guards this
  by scanning the module for any runtime reference to the CLI session.

### Added

- Optional `/nan-usage [days]` argument (1–90 rolling window) with argument
  completion, plus injectable `fetchImpl` / `resolveApiKey` seams for tests
  (`NanUsageCommandOptions`).

## [0.7.0] — 2026-09-25

### Added

- **`mimo-v2.6-flash` catalog entry (manual-only — not yet on models.dev).**
  NaN serves this omnimodal model (text, image, audio input) but models.dev
  provider `nan` does not list it yet. It enters the catalog with the same
  limits as `mimo-v2.5`: 1,048,576 context / 131,072 max output / 1.0B monthly
  quota. A `reasoning_effort_values: []` note records that the parameter is
  accepted but depth is model-managed (https://nan.builders/docs/models,
  checked 2026-09-25). When models.dev adds it, the generator will emit its
  data natively and the manual override will no longer be needed.

- **`reasoning_effort_values` on every generated model entry.**
  Each model now carries the effort levels that the NaN docs declare as
  available (https://nan.builders/docs/models #controlling-reasoning).
  The values flow through to the pi model-selector so the UI can offer the
  correct granularity per model.

  | Model                                                                | Reasoning effort values                                |
  | :------------------------------------------------------------------- | :----------------------------------------------------- |
  | `glm5.3`, `glm5.3-flash`                                             | `low` · `medium` · `high` · `max` (fully controllable) |
  | `qwen3.6`, `gemma4`                                                  | `none` · `minimal` · `low` · `medium` · `high` · `max` |
  | `deepseek-v4-flash`, `qwen3.8-flash`, `mimo-v2.5`, `mimo-v2.6-flash` | _empty_ (accepted but model-managed)                   |

- **`/nan-usage` now shows `mimo-v2.6-flash` quota (1.0B/month).**

### Changed

- Added `reasoningEffortValues` field to `GeneratedModelEntry` and the
  generated catalog. Sources: NaN docs (https://nan.builders/docs/models
  #controlling-reasoning, checked 2026-09-25) — models.dev does not expose
  this field.

## [0.6.11] — 2026-09-22

### Fixed

- **Extension failed to load on the pi CLI since 0.6.10: `ResolveMessage: NameTooLong while resolving package 'data:text/javascript;base64,...' from '/$bunfs/root/pi'` ([#10](https://github.com/gtrabanco/pi-nan-provider/issues/10)).**
  `src/pi-ai-loader.ts` aliased `import.meta` to a local variable before reading `.resolve`. pi's jiti loader rewrites `import.meta.url` and
  `import.meta.resolve` but leaves a bare `import.meta` in its CommonJS wrapper, which is a `SyntaxError` there; jiti then falls back to importing
  the wrapper as a `data:` URL, which the compiled Bun binary cannot resolve. The loader now references `import.meta.resolve` directly.
  `test/extension-load.test.ts` forbids bare `import.meta` expressions in `src/`.

- **pi-web crash on model open/switch: `undefined is not an object (evaluating 'block.name.length')` ([#8](https://github.com/gtrabanco/pi-nan-provider/issues/8)).**
  v0.6.10 anchored on `import.meta.resolve("@earendil-works/pi-ai")` alone, which resolved relative to the importing module — the extension tree's
  stale hoisted `@earendil-works/pi-ai@0.85.1`. The true fix resolves with the host process entrypoint as the resolver's parent so the derived root is
  the instance the host loaded (verified on pi-web 1.202609.0 / pi 0.87.0 / Bun: `qwen3.6` and `gemma4` respond `stop=stop`, no crash). New exported
  seams `hostAnchorUrl()` and `resolvePiAiSpecifier()` keep the anchor testable; guarded by `test/issue-8-pi-ai-instance.test.ts`.

## [0.6.10] — 2026-09-21

### Fixed

- **pi-web models crash: `undefined is not an object (evaluating 'block.name.length')` before any network call ([#8](https://github.com/gtrabanco/pi-nan-provider/issues/8)).**
  On pi-web's sessiond-on-Bun loader path (pi-web 1.202609.0 / pi 0.87.0 / Bun), `resolveOpenAICompletionsApi()` fell back to a bare subpath import
  `@earendil-works/pi-ai/api/openai-completions.lazy`. The bare root `@earendil-works/pi-ai` was NOT aliased to the compat entrypoint under this
  loader — the observed namespace was the pi-ai 0.87 CORE (which has no `openAICompletionsApi`), and the bare subpath specifier resolved to a stale
  hoisted copy: `@earendil-works/pi-ai@0.85.1` under `~/.pi/agent/npm/node_modules`. That 0.85.1 version's `estimateMessageTokens` has no `system`
  branch, so it treated pi 0.87's string-content `system` transcript message as a block list and crashed on `block.name.length`. No network request
  was ever made.

  New `src/pi-ai-loader.ts` binds the openai-completions streaming factory to the **same** `@earendil-works/pi-ai` package instance as the
  extension's statically imported bare root — if the root exposes `openAICompletionsApi` it is used directly; otherwise a FILE URL is derived from
  `import.meta.resolve("@earendil-works/pi-ai")` (sibling `api/openai-completions.lazy.js`, then `compat.js`). No bare pi-ai subpath specifier
  is ever imported again from `src/`; resolution failure is loud (`PiAiStreamingApiResolutionError`) instead of silently loading a stale copy.
  Guarded by `test/issue-8-pi-ai-instance.test.ts` and the updated `test/extension-load.test.ts`.

### Added

- `test/issue-8-pi-ai-instance.test.ts` — regression tests with real temp-package fixtures proving the streaming factory is bound to the host-resolved
  package instance (a decoy sibling copy must never be selected), the file-URL derivation path, and a typed `PiAiStreamingApiResolutionError` on
  failure; plus a default-host test against the installed pi-ai. `test/extension-load.test.ts` now also forbids dynamic bare pi-ai subpath imports
  anywhere in `src/`.

## [0.6.9] — 2026-09-16

### Fixed

- **Token usage is no longer all-zero by default: chat models now opt in to streaming usage ([#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)).**
  The generated catalog declared `supportsUsageInStreaming: false` everywhere because NaN's published schema
  (`https://nan.builders/openapi.json`) does not document `stream_options`, so usage read as zero unless every user rediscovered and set the
  per-model flag by hand. The reporter measured the live gateway on 2026-09-16 with two identical streaming calls per model, differing only in
  `stream_options`: `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `mimo-v2.5` and `gemma4` each returned **0** usage chunks without the flag and
  exactly **1** with `stream_options: { include_usage: true }`, carrying prompt/completion/reasoning/cached token counts; a real pi session then
  recorded `{input:168, output:3, cacheRead:39040, totalTokens:39211}` where it had recorded zeros. The schema is silent, not forbidding, so the
  catalog (and the uncatalogued live-model placeholder) now declares `supportsUsageInStreaming: true`: pi-ai asks for the usage chunk, the
  sanitizer forwards `stream_options`, and pi reports real token counts out of the box. The conservative path remains as an explicit per-model
  opt-out — a `models.json` override of `false` strips `stream_options` and keeps the strict payload (the sanitizer gating itself shipped in 0.6.7
  with #4; this release only corrects the default).

### Added

- `test/issue-7-streaming-usage-default.test.ts` — end-to-end acceptance tests through the real pi-ai adapter and a mock NaN gateway that only
  emits the usage chunk when the request carried `stream_options.include_usage` (matching the measurement): a stock catalog model and an
  uncatalogued live model must both send the opt-in and surface non-zero usage; an explicit `false` override must keep the strict payload.

## [0.6.8] — 2026-09-14

### Changed

- **Bumped the media MCP bridge pin to `nan-mcp-server@1.1.2`** (auto-detected by `scripts/check-nan-mcp-server.ts`, see #6).
  Every bridged tool (`generate_image`, `edit_image`, `text_to_speech`, `list_voices`, `speech_to_text`) is still present and its zod input
  schema is unchanged, so the bump is non-breaking for this bridge. The upstream breaking change renamed `embed` → `embed_text` and
  `rerank` → `rerank_documents`, and added `list_models` — none of which this package bridges (optional future work).

## [0.6.7] — 2026-09-13

### Fixed

- **A model that declares streaming usage now reports real token counts instead of an all-zero `message.usage` ([#4](https://github.com/gtrabanco/pi-nan-provider/issues/4)).**
  The strict-schema sanitizer removed `stream_options` from every outgoing `/chat/completions` payload unconditionally. pi-ai only emits
  `stream_options: { include_usage: true }` when the model's effective `compat.supportsUsageInStreaming` is not `false`, and an OpenAI-compatible
  gateway only returns the terminal usage chunk when asked for it — so a user who truthfully overrode the flag through `models.json` still got zeros:
  the sanitizer silently undid the override. Rule 4 is now gated on the model's effective compat: when `supportsUsageInStreaming` is `true` the
  sanitizer forwards `stream_options` untouched, and pi's session accounting, context tracking and downstream tooling see real input/output/cache
  counts. Every other model keeps the exact strict payload as before (`stream_options` and `store` removed; `store` is never preserved). The
  generated catalog default stays `false` — NaN's published schema does not document `stream_options`, so opting in remains an explicit,
  per-model user decision rather than a guessed capability.

### Added

- `test/issue-4-token-usage.test.ts` — end-to-end acceptance tests through the real pi-ai adapter and a mock NaN gateway that only emits the usage
  chunk when the request carried `stream_options.include_usage` (like the real endpoint): an opted-in catalog model and a glm5.3 `models.json`-style
  override must both receive `stream_options` and surface non-zero usage; without the opt-in the conservative strict payload is unchanged.

## [0.6.6] — 2026-09-13

### Fixed

- **A NaN model switch that still overflows no longer wedges the session on the opaque `400 Invalid request. Check your request parameters.` ([#3](https://github.com/gtrabanco/pi-nan-provider/issues/3)).**
  The `0.6.3`/`0.6.4` cross-model thinking guard drops the reasoning pi-ai replays across a model switch, so the request usually fits. When a request
  still exceeds the destination model's context window — the guard is disabled with `NAN_THINKING_GUARD=0`, the inflation is not a `thinking` block
  (large tool outputs, images), or the window is smaller — NaN's LiteLLM gateway answers the generic 400 instead of naming the overflow. pi's
  auto-compaction keys on pi-ai's `isContextOverflow()`, whose documented patterns do not match that generic text, so the session stuck at the
  ceiling (upstream `earendil-works/pi#9409`, listed by the issue).

  New `src/context-overflow-classifier.ts` makes the package **re-check the request size on the way out**: when the terminal error carries NaN's
  generic-400 marker and the request we sent was estimated to exceed the model's context window, the error message is rewritten into a form that
  matches pi-ai's overflow patterns (original provider text preserved), so pi compacts and retries instead of stalling. Reclassification is
  conservative — a generic 400 on a within-window request is left untouched, so unrelated errors are never mislabelled. Estimation uses the same
  chars/3.47 ratio as the issue's offline measurements (system prompt and tool schemas counted explicitly). Wired into the shared provider factory
  after the strict-schema sanitizer, so it applies to every NaN-compatible provider.

### Added

- `test/issue-3-model-switch-overflow.test.ts` — end-to-end acceptance tests through the real pi-ai adapter and a mock NaN gateway: with
  `NAN_THINKING_GUARD=0` an over-window replay's generic 400 must be classifiable as a context overflow; with the guard enabled the same session
  must fit and succeed; a generic 400 on a within-window request must stay a generic error.
- `test/context-overflow-classifier.test.ts` — unit coverage for the estimator, the generic-400 matcher, and the conservative reclassification.

## [0.6.5] — 2026-09-13

### Fixed

- **Intermittent "Stream ended without finish_reason" no longer stalls a turn silently ([#2](https://github.com/gtrabanco/pi-nan-provider/issues/2)).**
  The generated catalog declared `supportsFinishReason: false`, so when NaN's LiteLLM gateway closed an SSE stream before the final
  `finish_reason` chunk, pi-ai synthesized `stop`/`toolUse` and the turn ended mid-answer with no error and no retry (observed on
  `glm5.3-flash`: 2 of 42 turns truncated in one real session). The catalog now declares `supportsFinishReason: true`: pi-ai raises
  `Stream ended without finish_reason`, which matches its retryable-provider pattern (`"ended without"`), so the turn is retried
  automatically. A model whose gateway never emits `finish_reason` now fails **loudly** after the retry budget instead of stalling
  silently. Regression tests (`test/issue-2-truncated-stream.test.ts`) drive the real pi-ai `openai-completions` adapter with a
  truncated SSE stream and assert `stopReason: "error"` plus a retryable classification.
- **The streaming-usage declaration no longer contradicts the request sanitizer.** `supportsUsageInStreaming` is now `false`,
  matching the fact that `src/openai-compat-sanitizer.ts` strips `stream_options` (NaN's strict schema does not document it).
  Previously the flag was `true`, so pi-ai requested usage it never received; usage stays zero, but the declaration is now honest.
- **`glm5.3` is now documented by models.dev** (1M context / 131,072 max output, checked 2026-09-13). It stays deliberately
  **live-only** (premium tier): a new `LIVE_ONLY_MODEL_IDS` generator guard keeps it out of the static fallback so a non-premium key
  never sees a model it cannot call when the live `/models` fetch is unavailable; premium keys still receive it live with the
  conservative placeholder limits. Catalog exclusion notes are now recorded unconditionally, so a regeneration cannot drop the
  reason a model is absent.
- `deepseek-v4-flash` provenance note updated: models.dev now lists the DeepSeek V4.1 Flash entry with image input too; the override
  is kept as a pin, not presented as a divergence.

### Added

- `test/issue-2-truncated-stream.test.ts` — end-to-end acceptance tests through the real pi-ai adapter: a truncated stream must
  produce `stopReason: "error"` and be classified retryable, never a silent `stop`.

## [0.6.4] — 2026-09-11

### Fixed

- **Switching to `qwen3.6` (262K context) still returned the generic HTTP 400 after 0.6.3.** The 0.6.3 guard capped
  each replayed cross-model `thinking` block at 16,000 chars, but nothing bounded the **sum** across messages —
  measured on real sessions, replayed reasoning is **30–60% of the whole context** (e.g. 356,723 of 903,464 chars in
  one session; 349,882 of 749,525 in another). A session above qwen3.6's 262K window therefore still overflowed.

  `src/cross-model-thinking-guard.ts` now **drops every replayed cross-model `thinking` block outright** instead of
  capping it. Only the reasoning trace is removed — each model's answers and tool results stay intact, so `qwen3.6`
  can still answer questions about research done by `glm5.3-flash`/`deepseek-v4-flash`. Same-model replay is never
  altered (signatures and continuity depend on it), non-NaN targets and non-assistant messages are untouched, and the
  input is never mutated. `NAN_THINKING_GUARD=0` disables it.

  Offline simulation over the maintainer's real sessions (chars/3.47 + ~31K tools + ~12K system, no live tokens): one
  session went 334K → 223K tokens and another 268K → 167K (it was **over** the 262K window); every sampled session
  fits after the drop. Tests cover the drop, sibling/tool-call preservation, multiple blocks,
  same-model/undefined/foreign-provider no-ops, the measured size reduction, the env opt-out, and the extension
  wiring.

## [0.6.3] — 2026-09-10

### Fixed

- **HTTP 400 `Invalid request. Check your request parameters.` on NaN model switch caused by an unbounded replayed
  reasoning trace.** pi-ai's `transformMessages` downgrades a previous model's `thinking` blocks to plain assistant
  text **with no size bound** when history is replayed into a different model
  (`packages/ai/src/api/transform-messages.ts`, still true on pi 0.85.1 and `main`). A long or degenerate reasoning
  trace — observed in the wild: `glm5.3-flash` ending with `stopReason: "length"` after emitting a 445,888-char /
  131,072-token thinking block — is therefore replayed as a 445 KB assistant `content` string. On a 262K-context NaN
  model (`qwen3.6`) that pushes the request past its window, and NaN's gateway answers a generic 400 instead of an
  error that names the context overflow. Live-verified 2026-09-10: the exact outgoing payload returns 200 on
  `deepseek-v4-flash` and `glm5.3-flash` (both 1M-context), and 200 on `qwen3.6` once only that replayed message is
  removed.

  `src/cross-model-thinking-guard.ts` now runs on pi's `context` hook (registered from `src/index.ts`), which fires
  **before** pi-ai converts the blocks, and caps each replayed cross-model `thinking` block at
  `MAX_CROSS_MODEL_THINKING_CHARS` (16,000 chars, ~4K tokens) with a visible truncation marker. Same-model replay is
  never altered (signatures and continuity depend on it), non-NaN targets and non-assistant messages are untouched,
  and the input is never mutated. `NAN_THINKING_GUARD=0` disables it. Tests cover the cap, the marker,
  signature/sibling preservation, same-model/undefined/foreign-provider no-ops, multiple blocks, the env opt-out, and
  the extension wiring.

  This is a bounded mitigation, not the root fix: the unbounded conversion belongs upstream. Tracking issue:
  https://github.com/gtrabanco/pi-nan-provider/issues/3 (see also https://github.com/earendil-works/pi/issues/6167).

## [0.6.2] — 2026-09-09

### Fixed

- **HTTP 400 `Invalid request. Check your request parameters.` on NaN session replay / model switch.**
  NaN's gateway validates every `/chat/completions` payload against a strict OpenAI Chat Completions
  schema (https://nan.builders/openapi.json) that is narrower than what pi-ai emits by default. On a
  replayed history (or _any_ request) the payload could carry shapes NaN rejects: an `assistant`
  `content` array containing a `toolCall` block (NaN allows only `text` / `image_url` parts, and expects
  tool calls in a separate `tool_calls` field), an OpenAI-only `reasoning_details` field on assistant
  messages, an unknown content-part type (e.g. `thinking`), and undocumented top-level fields
  (`store`, `stream_options`, `max_completion_tokens`).

  A provider-side request sanitizer (**`src/openai-compat-sanitizer.ts`**) now runs on every outgoing
  payload via the `onPayload` hook in `src/provider-factory.ts`, so every provider registered through
  the shared factory is schema-valid regardless of which pi-ai version the runtime bundles:

  - assistant `toolCall` blocks are always moved into the standard `tool_calls` field
    (`{ id, type: "function", function: { name, arguments: "<json>" } }`) and never left in `content`;
  - `reasoning_details` is stripped and generic `reasoning` content is carried into `reasoning_content`
    (the field NaN understands);
  - `thinking` content parts are folded into `text`; unknown content parts are dropped; `image_url`
    parts are preserved;
  - `store` / `stream_options` are removed and `max_completion_tokens` is mapped to `max_tokens`;
  - an **empty `tools` array is dropped** — NaN rejects `tools: []` with the same 400 (live-verified),
    while `stream: true`, a `system` message, string content, and a `tool` role message are accepted;
    a non-empty `tools` list is preserved;
  - a caller-supplied `onPayload` is preserved and chained after sanitization.

  Regression tests cover the happy path and the edge cases (single-`toolCall` assistant message,
  dedupe against existing `tool_calls`, `reasoning_details`, `thinking`, unknown parts, `image_url`,
  string/object arguments, missing tool-call id, `store`/`stream_options` / empty-`tools` removal,
  `max_completion_tokens` mapping, same-model reasoning replay, and the `onPayload` chain).

## [0.6.1] — 2026-09-09

### Fixed

- Initial mitigation for the intermittent "Stream ended without finish_reason" gateway truncation: the generated catalog set
  `supportsFinishReason: false`. **Superseded by 0.6.5** — that flag hid the truncation instead of recovering it; see
  [#2](https://github.com/gtrabanco/pi-nan-provider/issues/2).

## [0.6.0] — 2026-09-09

### Added

- **Automated nan-mcp-server update detection**. New `scripts/check-nan-mcp-server.ts`
  (wired as `bun run check-nan-mcp-server`) compares the npm registry against the pinned
  `DEFAULT_NAN_MEDIA_MCP_VERSION`, inspects the _live_ server tool surface via unpkg, and reports
  whether a bump is **non-breaking** or **breaking** for the bridged tools, plus the upstream commit
  list. A new scheduled workflow (`.github/workflows/check-nan-mcp-server-update.yml`, weekly +
  manual) opens/refreshes a single `dependencies`-labelled update issue when a newer release exists.
  Read-only against the repo; never auto-bumps.
- Bridged-tool constants (`NAN_MEDIA_MCP_SERVER_TOOLS`) typed as the single source of truth for both
  the media tool specs and the check script, so the bridge cannot drift from the surface it claims.
- Tests for the check script (`test/check-nan-mcp-server.test.ts`): version compare, tool-surface
  extraction, breaking/safe verdict, report builder, and injected-fetch network fetchers.

### Changed

- **Pinned nan-mcp-server to `1.0.8`** (verified non-breaking: the server tool surface is unchanged;
  upstream only tightened `edit_image` validation, added docs/tests).
- `nan_edit_image` schema now enforces `minItems: 1` / `maxItems: 4` on `images`, matching the
  upstream 1.0.8 zod schema (previously the annotation said "up to 4" without enforcing it).
- Schema-mirroring comments updated from v1.0.7 to v1.0.8.

## [0.5.2] — 2026-09-07

### Changed

- **Catalog re-verified against NaN docs** (https://nan.builders/docs/models + openapi.json, 2026-09-07): `qwen3.8-flash` contextWindow reverted from 1M back to 262,144 (docs still say "262K token context, the model's native window"; models.dev agrees). Withdrawal recorded with full provenance note.
- `deepseek-v4-flash` override note strengthened — now cites both [NaN docs](https://nan.builders/docs/models) and the vision content-parts in [openapi.json](https://nan.builders/openapi.json).
- README tables updated: removed stale `glm5.2` row, corrected `qwen3.8-flash` to 262K, documented premium `glm5.3` placeholder behavior (EN + ES).

### Added

- **Provider-removed model guard**: `PROVIDER_REMOVED_MODEL_IDS` in the generator prevents regeneration from resurrecting models NaN removed (e.g. `glm5.2` — still listed by models.dev but absent from the official API model list).
- Premium `glm5.3` flagged as **unemittable** in catalog metadata — absent from models.dev and no source documents its max output tokens (no-fabrication rule). Premium keys still get it live via the `/models` refresh with conservative placeholders (128K context / 4K output).

### Fixed

- Catalog now matches the [official chat model list](https://nan.builders/openapi.json) (`model` parameter description): deepseek-v4-flash, mimo-v2.5, qwen3.8-flash, glm5.3-flash, qwen3.6, gemma4 (community) + glm5.3 (premium, unemittable).
- Test contract: catalog set, exclusion guards, and note provenance pinned to verified facts.

## [0.5.1] — 2026-09-05

### Changed

- Removed `glm5.2` from catalog (provider-removed).

## [0.5.0] — 2026-09-05

### Added

- Manual capability overrides via `MANUAL_OVERRIDES` with mandatory provenance notes (`scripts/manual-overrides.ts`).
- Support for pi >= 0.83 (forks using 0.83).
- New test: `extension-load.test.ts` — regression guard for the pi-ai aliasing failure.

### Fixed

- **Extension load failure under pi's pi-ai aliasing**: bare-root `@earendil-works/pi-ai` import + dynamic `resolveOpenAICompletionsApi` — works in bundled CLI, Node-mode jiti aliases, and compiled-binary virtualModules.

## [0.4.0] — 2026-09-04

- Initial public release of the nan provider package for pi.

[Unreleased]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.5...HEAD
[0.6.5]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.4...v0.6.5
[0.6.4]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/gtrabanco/pi-nan-provider/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/gtrabanco/pi-nan-provider/releases/tag/v0.4.0
