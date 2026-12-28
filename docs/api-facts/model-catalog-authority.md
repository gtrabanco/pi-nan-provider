# model catalog: authority order, live capability rows, which models exist

- **Catalog authority order** (maintainer instruction, revised 2026-12-04):
  1. a **live measurement** (the gateway's measured behaviour always wins);
  2. **https://nan.builders/docs/models** as recorded in a
     `scripts/manual-overrides.ts` note, with its check date;
  3. the **live `GET /v1/models`** numbers (`max_input_tokens`,
     `max_output_tokens`), applied at runtime over the snapshot.
     **models.dev was REMOVED from the chain on 2026-12-04** (maintainer
     decision): it is updated by hand, usually lags a NaN launch by days, and was
     unavailable exactly when a new model had to ship. `scripts/generate-models.ts`
     now performs **no network I/O** — `scripts/manual-overrides.ts` is the single
     source — and fails instead of guessing when a field is missing. When the docs
     change and an override predates the change, re-verify against the live
     gateway first: a measured override usually encodes a real failure mode the
     docs may not describe. Every divergence or exclusion is recorded with
     provenance.

- **Live capability discovery** (verified 2026-12-04 against the live gateway
  with an `sk-` key): `GET /v1/models` rows carry `mode` (`chat`, `embedding`,
  `rerank`, `audio_speech`, `audio_transcription`; image/video rows carry no
  `mode`), `max_input_tokens` and `max_output_tokens` — but only on some rows
  (`qwen3.6`, `gemma4`, `mimo-v2.6-flash` reported neither limit, and
  `glm5.3`/`glm5.3-flash`/`qwen3.8-flash` no output limit). `src/fetch-models.ts`
  parses all three (`listLiveModels`), applies the discovered limits over the
  committed snapshot on every read (`applyLiveCapabilities`, fed by a
  module-level map because the #19 overlay rebuilds from the snapshot), and
  classifies non-chat ids by `mode` before falling back to
  `NON_CHAT_MODEL_IDS`. **The endpoint wins over the snapshot for those two
  limits** — the one measured exception being `mimo-v2.6-flash`'s 2^20 clamp
  (`MEASURED_PINS`, issue #101) — because NaN changes them without notice:
  `deepseek-v4-flash` advertised 393,216 while issue #20 measured a 403 above
  ~256k on 2026-10-02, so the catalog pinned 32,768; re-measured 2026-12-04,
  `max_tokens: 393216` answers HTTP 200 and the pin was withdrawn (it was
  capping the model). `glm5.3` went 512K → 1M the same way. If a limit ever
  looks wrong again, measure first and then decide — never re-pin on
  suspicion. Unmeasured capabilities (`reasoning`, `input`) are never inferred
  from the endpoint; an uncatalogued chat id whose row asserts nothing stays
  `reasoning: false`, `input: ["text"]` — but since issue #101 the row's own
  `supports_reasoning` / `supports_vision` / `reasoning_effort_levels` do reach
  the placeholder, so a model NaN launches is usable with no release.

- **`GET /v1/models` publishes the capability row (issue #101, verified
  2026-12-11).** Every row now carries `display_name`, `context_window`,
  `max_input_tokens`, `max_output_tokens`, `max_tokens_semantics`, `mode`
  (including `image_generation` / `video_generation`), `reasoning_effort_levels`
  and the `supports_*` flags (`vision`, `reasoning`, `none_reasoning_effort`,
  `mid_conversation_system`, `tool_choice`, `function_calling`,
  `parallel_function_calling`, `response_schema`, `json_object`, `audio_input`,
  plus `function_calling_endpoints` since the 2026-12-14 capture).
  `src/fetch-models.ts` reads all of them with TRI-STATE semantics: `true` and
  `false` are measurements, `null`/absent/ill-typed is _unmeasured_ and the key
  is simply omitted — never coerced to `false`. The measured counterexamples:
  `kimi-k3.1-pro` publishes `null` while being known to support the capability,
  and `glm5.3` published `null` for mid-conversation system messages while
  accepting them in place. `context_window` answers when `max_input_tokens` is
  absent (three chat rows carry only the former), and the two generation modes
  are in `NON_CHAT_MODES` so a new image/video model cannot escape as chat.
  **`mimo-v2.6-flash` is the one measured pin**: the wire advertises
  `context_window: 1,050,000` but four boundary probes (2026-12-11) all answered
  `200` with `prompt_tokens: 1,048,570` and a truncated tail, so
  `MEASURED_PINS` serves 2^20 = 1,048,576 — a measurement beats the endpoint,
  confined to that cell.
  **Two verify advisories folded the same day (package 1.9.5).** (a) The
  read-time overlay applies **each limit on its own**: `applyLiveCapabilities`
  used to require both `contextWindow` and `maxTokens` to be numbers before it
  applied either, so a partially declared model received neither the endpoint's
  number nor the measured pin; the non-chat guard is now the row's own `mode`,
  not the shape of the model (an embedding row carries numbers too, and none of
  them may land on a chat model). (b) `supports_mid_conversation_system` is
  **adopted when the row asserts `true`** — the vendor measuring exactly what
  the issue #58 battery probes for — on catalogue entries and placeholders
  alike, so a model NaN launches keeps its mid-conversation system messages
  without a release. The `true`-only half of that advisory is **SUPERSEDED on
  2026-12-14** by the owner's precedence contract below: a measured `false` now
  wins too. The `null`/absent half stands — a model the endpoint says nothing
  about keeps its recorded value, which is why `deepseek-v4-pro` still declares
  `false` (upstream decision; its row publishes no mid-conversation flag).
  **The 2026-12-14 addendum (package 1.10.2) is the precedence contract.** The
  live wire beats `MANUAL_OVERRIDES` for anything it _measures_ — limits,
  `supports_*`, `reasoning_effort_levels`, `function_calling_endpoints`,
  `max_tokens_semantics` — applied at serve time by `applyWireCapabilities`
  (shared by the merge and the read-time overlay), which moves `reasoning`,
  `input`, the compat flag and the offered ladder only when the row publishes a
  present, well-typed value that differs; `MEASURED_PINS` still applies last and
  user configuration (`models.json`, `NAN_MIDCONVO_SYSTEM`) still composes above
  everything. `supports_mid_conversation_system: true` **and `false`** are both
  adopted; a `null`/absent cell never competes. Consequences recorded in the
  facts: `gpt-6.1-terra` is `openai-tools-reasoning-only` (SUPERSEDED 2026-12-15:
  this 2026-12-14 wire-only reading called it `responses-only`; the issue #110
  probes re-measured the 2026-12-11 card's condition further down — terra keeps
  chat tools exactly at `reasoning_effort: none`), and the Claude trio records
  `structuredOutput: false` (no response schema on the wire). A chat model whose
  `function_calling_endpoints` omits `/v1/chat/completions` is **served
  tools-less**: pi-ai has no "tools unsupported" model flag, so
  `SanitizerOptions.dropTools` deletes `tools`/`tool_choice` in the payload
  boundary for that model, which prevents the gateway's `400 param=tools`; a row
  that publishes no list keeps its tools unless the catalog carries a tool pin
  for that id (issue #114: an absent wire cell never competes, so
  `gpt-6.1-terra` answers `drop-unless-effort-none` and `gpt-6.1-sol` /
  `gpt-6-astra` answer `drop`; unmeasured ids keep tools). The same addendum
  **retired `qwen3.8-max`'s `maxTokensField: "max_completion_tokens"`** on NaN's
  own 2026-12-14 answer (their `visible_answer` value for that model was not
  measured by them; treat it as `total`, which our 32/32 probe already showed),
  so no catalog entry opts out of the classic field any more while the
  per-model sanitizer mechanism stays for a `models.json` opt-in. Captures:
  `test/fixtures/nan-models-wire-2026-12-11.json` is the phase-A record and
  `test/fixtures/nan-models-wire-2026-12-14.json` is the addendum's (28 rows, 21
  with `function_calling_endpoints`, the seven December ids carrying full rows).

- **`GET /api/agents/models` is still NOT usable by this package**, and is no
  longer needed (checked 2026-12-04). It lives on `cloud-api.nan.builders`
  behind a signed-in session: an `sk-` key answers
  `401 {"error":"session_required"}` and the same message lists the only
  API-key read-only routes (`/api/workspaces`, `/api/workspaces/{uuid}`,
  `/api/usage/quota`). It is absent from
  `https://nan.builders/openapi.json`, and `api.nan.builders/api/agents/models`
  answers 404. Issue #101 removed the motive: `supports_vision` /
  `supports_reasoning` now come from `/v1/models`. Do not wire it, and do not
  scrape the CLI session file for it. `openapi.json` still ships the old `Model`
  schema (`id`/`object`/`created`/`owned_by`), so a field rename is still
  detectable only by the divergence check, not by schema validation — that ask
  stays open in #73.

- **Which models exist**: https://nan.builders/docs/models is the source of
  truth (maintainer instruction, reaffirmed 2026-09-29), cross-checked against
  the `model` param description in https://nan.builders/openapi.json, plus
  (since 2026-11-10) the live `GET /v1/models` for models NaN launches before
  the docs catch up (see "Larger models" below). The original
  seven documented chat models declare 1M-token windows where the docs say so —
  `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.8-flash` and `mimo-v2.6-flash` at
  **1,048,576**, `qwen3.6` and `gemma4` at **262,144** — and the first three
  carry a `MANUAL_OVERRIDES.contextWindow` because models.dev lagged (rounded
  1,000,000 for the first two, stale 262,144 for `qwen3.8-flash`; docs checked
  2026-10-14).
  **December 2026: `qwen4-35b-a3b`** — the Qwen 4 small MoE (35B total, 3B
  active), documented in https://nan.builders/docs/models#qwen4-35b-a3b
  (checked 2026-12-04) and listed by the live `GET /v1/models` (2026-12-04),
  absent from models.dev provider `nan`. It entered the catalog in package 1.8.2
  as a manual-only entry with its own `MANUAL_OVERRIDES` block (not part of
  `LARGER_MODELS`): contextWindow **262,144**, maxTokens **65,536** (the answer
  is capped at 65,536 tokens, reasoning included), text+image, reasoning true,
  `reasoningEffortValues: ["none"]` and `thinkingLevelMap { off: "none" }`
  (the docs keep it out of the effort table, so only the off switch has a
  source). Billing is membership-included like `gemma4` (`no counter · credits
on packs only`), so `NAN_MODEL_FACTS.billingClass` is `credit-standard`. Its
  `supportsMidConvoSystemMessages` was probed live on 2026-12-04 (8 calls, a
  ~3k-char and a ~90k-char head): IN-PLACE answered 200 with 512/624 and
  17,152/17,318 cached prompt tokens against COLLAPSE's 256/624 and
  17,152/17,318, so it keeps the catalog's ON default.
  Official chat models (checked 2026-11-17): community `deepseek-v4-flash`,
  `mimo-v2.6-flash`, `qwen3.8-flash`, `glm5.3-flash`, `qwen3.6`, `gemma4`
  (all text+image vision) + `glm5.3` (~753B MoE, **text only** since the
  2026-11-17 docs — an image, audio, video or file part answers 400, earlier
  turns included; the old card said multimodal, models.dev now says text-only).
  **glm5.3 is a general catalog model since 2026-11-10** (NaN announced "a
  partir de ahora ya NO habrá modelos exclusivos por tier"; the live
  `GET /v1/models` lists it for a non-premium key, checked 2026-11-10). It was
  premium live-only before (`LIVE_ONLY_MODEL_IDS` in the generator and
  `LIVE_ONLY_MODEL_DATA` in `src/fetch-models.ts`); both were REMOVED in
  package 1.5.1 as dead code once nothing was tier-gated. Its values live in
  `MANUAL_OVERRIDES["glm5.3"]` (1,048,576 / 131,072, **text only**,
  reasoningEffortValues minimal/low/medium/high/xhigh/max,
  `thinkingLevelMap { off: "minimal" }` — GLM cannot stop reasoning and the
  docs apply `none` as `minimal`, name "GLM 5.3") over the models.dev entry
  (text-only, 1,000,000). The overlay/merge paths now treat it like any
  catalogued id (issue #19's invariant is intact: the store decides which ids
  exist, the generated catalog decides their capabilities). `src/usage.ts` no
  longer has a `premium` flag (removed in 1.5.1 at the maintainer's request);
  its token windows are a known follow-up, NaN moved to credits.
  **Larger models — six, all documented since 2026-11-17** (the docs' own
  label; NaN bills them as "larger model" because they use credits faster):
  `kimi-k3.1-pro`, `qwen3.8-max`, `qwen4-max`, `deepseek-v4-pro`, `hy4`,
  `hy4-flash`. They live in `scripts/manual-overrides.ts` as `LARGER_MODELS`
  (renamed from `EXTERNAL_MODELS` in package 1.5.6), each with a provenance
  note citing https://nan.builders/docs/models (checked 2026-11-17):
  contextWindow 1,048,576 per NaN's 1M convention except the two Alibaba
  flagships (1,000,000, the first-party vendor value); maxTokens from the
  card's "Max answer" (kimi 1,048,576, deepseek-v4-pro 393,216, hy4 and
  hy4-flash 65,536, qwen3.8-max 131,072, qwen4-max 131,072) — pi-ai clamps the
  outgoing budget to the context room (`clampMaxTokensToContext`), so a large
  documented ceiling never becomes an over-context request; input from the
  card (`deepseek-v4-pro` is text-only); reasoning true; cost 0 (maintainer
  decision). `qwen4-max` and `hy4-flash` are the two ids the catalog never had
  — models.dev provider `nan` lists neither, so they enter through
  `MANUAL_ONLY_MODEL_IDS`; the other four are models.dev entries corrected by
  the overrides. Reasoning: the docs keep `kimi-k3.1-pro` and
  `deepseek-v4-pro` out of the contract and state their `none` aliases are NOT
  mapped, so they declare no effort values and no `thinkingLevelMap`;
  `qwen3.8-max` carried `maxTokensField: "max_completion_tokens"` because its
  `max_tokens` bounds only the visible answer (issue #34's quota failure
  mode) — **retired in package 1.10.2** on NaN's 2026-12-14 answer that the
  card's value was not measured by them and the model must be treated as
  `total` until they re-measure (issue #101 addendum, S16; see the 2026-12-14
  addendum bullet above): no catalog entry opts out of the classic field any
  more; `qwen3.8-flash` used the same interim field from #34 until NaN support
  confirmed the deployed `max_tokens` fix on 2026-11-17, when #36 reverted it
  (package 1.5.7) — do not reintroduce it without a new measurement;
  `qwen4-max`, `qwen3.8-flash`, `hy4`, `hy4-flash` and `qwen3.8-max`
  map `off` to `none`; `hy4` reasons by default with the gateway applying
  `low` when no level is sent.
  When the docs or models.dev change, re-verify the values (docs win; a
  measurement wins over the docs).
  Removed by the provider: `glm5.2` (2026-09-05) and `mimo-v2.5` (checked
  2026-09-29 — zero mentions in the docs and in openapi.json, and models.dev
  dropped it too; superseded by `mimo-v2.6-flash`). models.dev may re-list a
  removed id, so the generator excludes them via `PROVIDER_REMOVED_MODEL_IDS`,
  and the four community ids the docs require (`qwen3.6`, `gemma4`,
  `deepseek-v4-flash`, `mimo-v2.6-flash`) are `REQUIRED_MODEL_IDS` — if one
  never reaches the catalog (from models.dev or from a manual-only entry),
  generation exits non-zero instead of inventing data.
  `mimo-v2.6-flash` entered through `MANUAL_ONLY_MODEL_IDS` while models.dev
  lacked it; models.dev started listing it on 2026-09-29, and the generator
  then skips the manual entry (attaching its note to the models.dev-derived
  entry) so the id is never emitted twice.
  Non-chat endpoints: qwen3-embedding, rerank, kokoro (TTS), whisper (STT),
  flux-2-klein and qwen-image-2.1 (images) and `minimax-h3` (video; listed by
  the live `/models` with owned_by "nan", models.dev output video, checked
  2026-11-10) — MCP-bridge territory, not chat
  catalog models. The classification is now applied at RUNTIME too:
  `NON_CHAT_MODEL_IDS` is exported from `src/fetch-models.ts` (single source
  of truth: id → provenance reason), imported by `scripts/generate-models.ts`
  (one definition, no duplicate), enforced by `mergeLiveWithGenerated` (those
  ids land in the `nonChat` bucket and never enter the registry), and filtered
  defensively by `baselineModels`. The generator excluded `qwen-image-2.1` via
  this constant before (it also sits on models.dev with `limit.output: 0`,
  excluded instead of being flagged "needs manual verification" forever); all
  seven ids are now under the same guard so they can never be emitted as chat
  models or registered at runtime.
- NaN can close an SSE stream **before** `finish_reason`. The catalog sets
  `supportsFinishReason: true` so pi-ai raises the retryable
  `Stream ended without finish_reason` (pi-ai's `RETRYABLE_PROVIDER_ERROR_PATTERN`
  matches `"ended without"`, so the turn is retried) instead of silently
  synthesizing `stop`/`toolUse`. `supportsUsageInStreaming` is `true` for chat
  models (issue #7): NaN's published schema does not document `stream_options`,
  but the live gateway honors `stream_options.include_usage` — measured
  2026-09-16 on `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `mimo-v2.5` and
  `gemma4` (0 usage chunks without the flag, exactly 1 with it, carrying
  prompt/completion/reasoning/cached counts; a real pi session then recorded
  real tokens where it recorded zeros). The sanitizer gates its
  `stream_options` removal on the model's effective
  `compat.supportsUsageInStreaming`, so the stock catalog reports real usage and
  a per-model `models.json` override of `false` restores the strict payload
  (`test/issue-4-token-usage.test.ts`, `test/issue-7-streaming-usage-default.test.ts`;
  issues #2, #4, #7). Regression tests:
  `test/issue-2-truncated-stream.test.ts`, `test/issue-4-token-usage.test.ts`,
  `test/issue-7-streaming-usage-default.test.ts`;
  issues #2, #4 and #7.

- **The catalog declares `thinkingLevelMap` for reasoning suppression** (issue #16, measured 2026-09-27 against live gateway, repro script in the issue; extended 2026-11-17 from the docs for every model they now document). `deepseek-v4-flash` → `{ off: "none" }` (0 reasoning tokens, reproducible); `glm5.3-flash` and `glm5.3` → `{ off: "minimal" }` (38 reasoning tokens + answer; `none` does NOT work on glm5.3-flash — 13,382 tokens — and the docs state GLM always reasons, so `none` is applied as `minimal`); `qwen3.6`, `gemma4`, `qwen3.8-flash`, `qwen4-max`, `qwen4-35b-a3b`, `qwen3.8-max`, `hy4`, `hy4-flash` → `{ off: "none" }` (the NaN docs state that with no parameter these models reason by default and that `none` turns reasoning off — https://nan.builders/docs/models#controlling-reasoning, checked 2026-11-17 and 2026-12-04 for `qwen4-35b-a3b` — so `off` must send `none` explicitly). `kimi-k3.1-pro` and `deepseek-v4-pro` declare NO map: the docs keep them out of the reasoning contract and state their `none` aliases are not mapped, so `off` sends nothing and the model decides. pi-ai's `buildRequest` maps `reasoning: "off"` → `reasoningEffort: undefined` → fires the off-branch that checks `model.thinkingLevelMap?.off` (verified in pi-ai 1.5.1, `api/openai-completions.js` ~line 715). `reasoningEffortValues` is catalog documentation only — pi and pi-ai never read it (`rg reasoningEffortValues node_modules/@earendil-works` → no match on 1.5.1) — and it now lives in ONE place, each model's `MANUAL_OVERRIDES` entry, with no fallback map in the generator. Ladders follow the docs: `deepseek-v4-flash` `none`+minimal…max (the measured fact that only `none` _suppresses_ is unchanged and still drives its off map), `mimo-v2.6-flash` `none`/low…max (`minimal` is applied as `low`, `xhigh` as `max`), GLM and the two new models include `xhigh`. `xhigh` and `max` are opt-in in pi-ai: `getSupportedThinkingLevels` only lists them when the map carries a non-null entry for that level, and `clampThinkingLevel` silently degrades a request for either one to `high` otherwise (pi-ai 1.5.1 `dist/models.js:701-713`; its README says both "are opt-in and require a non-null map entry"). NaN accepts both, so every model whose docs declare a ladder up to `max` now carries identity entries `{ xhigh: "xhigh", max: "max" }` — `deepseek-v4-flash`, `gemma4`, `qwen3.6`, `glm5.3`, `glm5.3-flash`, `qwen3.8-flash`, `qwen4-max`, `mimo-v2.6-flash` (the gateway applies `xhigh` as `max` there) — while `hy4`, `hy4-flash`, `qwen3.8-max` and `qwen4-35b-a3b` (docs document only the off switch) keep `off` alone in the SNAPSHOT and `kimi-k3.1-pro`/`deepseek-v4-pro` (outside the contract) declare no `off` at all. Since the 2026-12-14 precedence contract the served model widens to whatever the wire publishes: those four rows publish the full ladder, so `applyWireCapabilities` adds the `xhigh`/`max` identity entries at serve time (the snapshot keeps its narrower map as the offline fallback), and `kimi-k3.1-pro`/`deepseek-v4-pro` keep sending no parameter because their rows publish no ladder. Verified end to end: before the entries a `max` request reached the gateway as `reasoning_effort: "high"`; now it reaches it as `"max"`. **The December 2026 seven project every level the card says the gateway translates** (issue #99, external-verify advisory A1, folded): their cards state which value each alias is applied as, and pi-ai resolves the wire value through that same map (`params.reasoning_effort = model.thinkingLevelMap?.[level] ?? level`, `api/openai-completions.js` ~line 655, verified on 1.9.1), so each entry sends the applied value instead of the requested alias — `glm5.4` `{ off: "low", minimal: "low", xhigh: "xhigh", max: "max" }`, `gpt-6.1-terra` `{ off: "none", minimal: "low", xhigh: "xhigh", max: "xhigh" }`, `gpt-6.1-sol`/`gpt-6-astra` `{ off: "low", minimal: "low", xhigh: "xhigh", max: "xhigh" }`, the Claude trio `{ off: "none", minimal: "low", xhigh: "max", max: "max" }`. `minimal` is selectable on every reasoning model (`getSupportedThinkingLevels` only filters `xhigh`/`max`), so leaving it unmapped sent the literal alias. That gap is now closed everywhere the cards state an application (issue #99 advisory A1 + the #101 follow-up fold, 2026-12-11): `mimo-v2.6-flash` and `hy4` map `minimal: "low"` (their cards document the application), and `qwen3.6`, `gemma4` and `qwen4-35b-a3b` map `minimal: "none"` (the qwen3.6/gemma4 contract row says "minimal turns it off too"; the same Qwen 4 reasoning family). `hy4-flash` (card documents only the off switch), `qwen3.8-max`/`qwen4-max` ("minimal to max" — a distinct documented level, identity) and the out-of-contract `kimi-k3.1-pro`/`deepseek-v4-pro` keep the alias verbatim by design. The README limits table records which models' `maxTokens` DOES bound reasoning plus answer (`qwen4-max`, `qwen4-35b-a3b`, `hy4`, `hy4-flash`, `mimo-v2.6-flash` per the 2026-11-17 docs plus the 2026-12-04 qwen4-35b-a3b card) versus the measured case where it does not (max_tokens=512 on deepseek-v4-flash still yielded 13,376 reasoning tokens).

- **Catalog cost is pinned to 0** (generator constant `NAN_CATALOG_COST`, recorded
  in `GENERATED_CATALOG_META.notes`). NaN bills a credit pool (1 credit ≈ 0.026 €),
  not per-token USD, so pi's per-token cost estimate has nothing to report. models.dev
  provider `nan` started publishing a DERIVED USD conversion on 2026-11-17
  (deepseek-v4-flash 0.29484 / 1.17936, glm5.3 1.37592 / 4.32432, …), which is not a
  price NaN charges; adopting it would make pi display that estimate as real money.
  A model with a confirmed per-token price can still override `cost` through
  `MANUAL_OVERRIDES`; to adopt models.dev's numbers everywhere, delete the constant.
  Regression test: `test/larger-models-2026-11-17.test.ts`.

- **`deepseek-v4-flash` reasoning_effort: the docs are stale, the measurement
  wins** (re-probed live 2026-10-14). The docs claim the parameter is "any value
  (no effect)"; a three-model probe disproves it — `none` gave **0** reasoning
  tokens with a full answer on `deepseek-v4-flash`, `mimo-v2.6-flash` and
  `qwen3.6`, while `low` gave 57 / 22 / 951 and omitting the parameter 63 / 17 /
  905 (`minimal` on deepseek gave 109). So `none` disables reasoning and every
  other value leaves it on. The catalog keeps `reasoningEffortValues: ["none"]`
  and `thinkingLevelMap { off: "none" }`, and `mimo-v2.6-flash` — which the docs
  called "depth not adjustable" — gains `thinkingLevelMap { off: "none" }` for
  the same reason. `qwen3.8-flash` stays unmapped: only `none` was sampled for
  it, so no other level is mapped. Probe: short prompt, `max_tokens: 2048`,
  streaming with `include_usage`; 10 requests, under 50k tokens.

- **The provider engine lives in `pi-provider-core` (issue #136, 2026-12-28).**
  Since the P3 engine swap this package runs on `pi-provider-core@1.12.1` (npm,
  runtime dependency): the strict sanitizer, the reasoning-only and overflow
  guards, the admission layer, the evidence taps (http-attempts, cache-anomaly,
  response-rays, mid-convo), the pi-ai loader and the pi command adapters are
  the core's. This package keeps only the NaN side of the contract, installed
  through `src/core-connection.ts` (`activateProfile` + `setCatalogAccess` +
  `setCatalogMeta` + `setImageModels` + `setAspectRatioSizes`): the generated
  catalog, `MEASURED_PINS`, the non-chat ids, the image table and the quota
  table. The NaN profile keeps the on-disk identity — `sidecarPrefix: "nan"`
  → `nan-*.jsonl`, `settingsFile: "nan-provider.json"`, `envPrefix: "NAN"` so
  `NAN_*` still wins and the core's generic `PI_CORE_*` is only the fallback.
  Three vendor pieces keep their slots with stated reasons
  (`src/provider-factory.ts` header): the mid-convo guard (the core's 1.12.x
  lazy stream proxy has no `result()`, which the core's own classifier calls at
  stream creation — the 20 ON-pinned ids would throw pre-wire), the read-time
  served-set composer (the core composer reaches the catalog registry, which
  breaks injected-deps consumers) and the synchronous default evidence sinks
  (`src/jsonl-sink.ts`, the #77 "row exists when the turn exits" contract).
  The seam carries **this package's** `isDedicatedModelId` /
  `responsesTwinBaseId` / `chatCompletionsToolPolicyFor` from
  `src/fetch-models.ts`: passing the core's own exports of those names makes
  the core recurse through the catalog access until the stack blows.
  Regression pins: `test/issue-58-mid-convo-system.test.ts`,
  `test/extension-load.test.ts`, `test/issue-47-model-facts.test.ts`,
  `test/issue-77-agent-dir-isolation.test.ts`, `test/env-base-url.test.ts`.
