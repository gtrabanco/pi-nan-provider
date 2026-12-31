# @gtrabanco/𝜋-nan-provider

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Built with NaN](https://nan.builders/badge/built-with-nan-compact.svg)](https://cloud.nan.builders/r/7GK06FX8)

[NaN Builders](https://cloud.nan.builders/r/7GK06FX8) model provider + native media tools for [pi](https://github.com/earendil-works/pi).

Registers the `nan` provider via `pi.registerProvider()` using NaN's OpenAI-compatible API (`https://api.nan.builders/v1`), the five native media tools (`nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`, `nan_voices`) via `pi.registerTool()` ([#85](https://github.com/gtrabanco/pi-nan-provider/issues/85)), the deferred `nan_feedback` tool with its thin published `nan-feedback` skill ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)), and the twelve deferred `nan_gpu_*` tools / `/nan-gpu` command for NaN Dedicated GPU ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)).

> [!NOTE]
> **Requirements:** pi **≥ 1.4.0** (peer range `^1.4.0`). The package is verified against **pi 1.12.0 / pi-ai 1.12.0**; the peer floor only rises on pi minor realigns.

## 🚀 Quick Start

1. **Get an API Key**: [Claim your NaN API key here](https://cloud.nan.builders/r/7GK06FX8) (referral link).
2. **Install**:
   ```bash
   pi install npm:@gtrabanco/pi-nan-provider
   ```
3. **Authenticate**:
   ```bash
   export NAN_API_KEY="sk-your-key-here"
   ```
4. **Verify**:
   ```bash
   pi --list-models nan
   ```

---

**Docs in English** (this file) · [Documentación en español](README.es.md)

## 🔑 Authentication

`resolve()` checks the stored credential first, then falls back to the matching environment variable.

| Method            | Command / Action             | Notes                                          |
| :---------------- | :--------------------------- | :--------------------------------------------- |
| **Env Var**       | `export NAN_API_KEY="..."`   | Fastest for local development.                 |
| **`/login`**      | `pi > /login nan`            | Persistent; stores in `~/.pi/agent/auth.json`. |
| **Manual Config** | Edit `~/.pi/agent/auth.json` | Direct JSON manipulation.                      |

Get a key from the [NaN platform](https://cloud.nan.builders/r/7GK06FX8) (user settings → API Keys; referral link).

## ⚙️ Configuration

### Environment variables

| Variable                          | Default                       | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :-------------------------------- | :---------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NAN_API_KEY`                     | —                             | Your NaN `sk-` key. Checked after the stored credential (see [Authentication](#-authentication)).                                                                                                                                                                                                                                                                                                                                                           |
| `NAN_NO_ATTRIBUTION`              | —                             | `1` / `true` / `yes` / `on` removes the `X-Pi-Provider` attribution header. Live-evaluated: applies on the next request without a restart.                                                                                                                                                                                                                                                                                                                  |
| `NAN_MIDCONVO_SYSTEM`             | on                            | `0` / `false` / `no` removes the mid-conversation system-message flag; `1` / `true` / `on` forces it. Re-read on every model read (see [Mid-conversation system messages](#-mid-conversation-system-messages)).                                                                                                                                                                                                                                             |
| `NAN_REASONING_BREAKER_THRESHOLD` | `2`                           | Consecutive reasoning-only cuts of one model before the circuit breaker makes the turn non-retryable. Integer ≥ 1 sets the trip point; invalid values fall back to 2; `0` / `off` disables the breaker so every cut stays retryable. Explicit env wins over the persisted `reasoningBreakerThreshold` in `<agentDir>/nan-provider.json`. The guard applies to models registered by this provider only; the `nan_truncation` marker is NaN-gateway-specific. |
| `NAN_ADMISSION_MODE`              | `shadow`                      | Admission layer mode (`off` / `shadow` / `enforce`, issue #123). Explicit env wins over the persisted `admissionMode` set by `/nan-settings admission`. Shadow counts every POST in a 60 s window per hashed API key and records `would_wait_ms` without waiting; enforce waits in a bounded FIFO queue; `off` records and waits for nothing. An invalid value fails loudly before a request.                                                               |
| `NAN_ADMISSION_RPM`               | `60`                          | Exact sliding-window threshold per API-key fingerprint for the admission layer. Positive integer; invalid values fail loudly. The shadow sidecar records the measured window so the real threshold can be calibrated.                                                                                                                                                                                                                                       |
| `NAN_ADMISSION_MAX_WAIT_MS`       | `30000`                       | Enforce-only cap on the FIFO wait. A wait that cannot fit fails before the request as `admission_wait_exceeded` (never a fake gateway 429). Non-negative integer; invalid values fail loudly.                                                                                                                                                                                                                                                               |
| `NAN_ADMISSION_MAX_QUEUED`        | `32`                          | Enforce-only cap on simultaneous queued requests. An extra waiter fails before the request as `admission_queue_full`. Positive integer; invalid values fail loudly.                                                                                                                                                                                                                                                                                         |
| `NAN_MEDIA_MCP`                   | —                             | Per-session override (`0` or `false` disables the media tools).                                                                                                                                                                                                                                                                                                                                                                                             |
| `NAN_GPU_TOOLS`                   | —                             | Per-session override (`0` or `false` disables the twelve GPU tools; legacy alias `NAN_GPU_MCP`). `/nan-mcp gpu disable` persists `gpuTools`; applies on next load or `/reload`.                                                                                                                                                                                                                                                                             |
| `NAN_BASE_URL`                    | `https://api.nan.builders/v1` | Inference base for **every NaN surface** — chat, models, images, usage and the media tools. Validated through one shared resolver: `https://` only, with plain `http://` accepted solely for a loopback host (`localhost`, `127.0.0.1`, `::1`) — the Bearer key never travels over plain http. An invalid value fails loudly at provider load.                                                                                                              |

Every `NAN_*` variable above has the engine's generic alias: the `NAN` name is read first and `PI_CORE_<same suffix>` only answers when the `NAN` one is unset, so an existing environment behaves exactly as before (`PI_CORE_BASE_URL`, `PI_CORE_API_KEY`, `PI_CORE_MIDCONVO_SYSTEM`, `PI_CORE_NO_ATTRIBUTION`, `PI_CORE_ADMISSION_*`, `PI_CORE_MEDIA_MCP`, …) — see [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core).

### Per-model overrides (`models.json`)

Override any model's `compat` per-model in `~/.pi/agent/models.json` (pi's docs → Per-model Overrides); overrides compose above the registered provider, and pi merges compat per field, so a per-model value wins last without dropping the catalog's other compat keys:

```json
{
	"providers": {
		"nan": {
			"modelOverrides": {
				"glm5.3-flash": { "compat": { "supportsFinishReason": true } },
				"some-model": { "compat": { "supportsUsageInStreaming": false } },
				"hy4": { "compat": { "supportsMidConvoSystemMessages": true } }
			}
		}
	}
}
```

The flags the catalog manages (details in the sections below):

- `supportsFinishReason` — [truncated streams](#️-intermittent-truncated-streams-auto-retry-no-silent-stall). `false` restores the old silent-stall behavior — not recommended.
- `supportsUsageInStreaming` — `false` makes the sanitizer strip `stream_options` (for a model that does not report streaming usage). It is `true` by default ([#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)).
- `supportsMidConvoSystemMessages` — [mid-conversation system messages](#-mid-conversation-system-messages).
- **pi-ai 1.5.1+ escape hatches** (unchanged in 1.6.0): `compat.requiresToolsWithToolHistory: true` restores sending `tools: []` in conversations with tool history; `compat.requiresNonNullAssistantContent: true` sends `""` instead of `null` in assistant messages that only carry tool calls; `compat.promptCacheKeyMode: "disabled"` guarantees `prompt_cache_key` is never sent (the default `auto` never enables it for NaN).

### Decision classifier (`pi-nan-config.json`)

`qwen4-35b-a3b-decide` is registered in the `nan` provider as a pi-ai classifier (`type: "classifier"`), never as a chat model ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)). The provider consumes [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core)'s classifier catalog contract: the generated row converts to `api: "typesafe-system-one"` with `compat.imageInput: "images"` and `inputLimits.images.maxPerRequest: 8`, and the shared factory registers it under the provider's `classifiers` map. Decisions POST `/v1/systemone` with `{ model, state, questions }` (text and up to 8 inline base64 images); the catalog also carries the explicit `NON_CHAT_MODEL_IDS` row citing `https://nan.builders/docs/api` (checked 2026-12-29), and the live `mode: "decision"` row keeps the id out of every chat surface (`getModels`, `filterModels`, overlay, served set). Core's `registerDeciderHooks(pi)` resolves it from the host registry for the tool-call prefilter and compaction decision — no provider collision: another configured provider's classifier still wins unless the pin names `nan`.

Preference and kill-switch live in the core's config file `pi-nan-config.json` (searched from the workspace up to the filesystem root, then the pi agent dir; the filename derives from the NaN profile):

```json
{
	"defaultModel": "auto",
	"router": {
		"policy": "default",
		"decider": { "provider": "nan", "model": "qwen4-35b-a3b-decide" }
	}
}
```

- **Activate (default):** omitting the file (or `defaultModel: "auto"` with `router.policy: "default"`) lets the core resolve the configured classifier candidates and then any available classifier; NaN's classifier is picked automatically when no other provider supplies one, or when pinned as above.
- **Turn it off without touching code:** `router.policy: "never"` disables classification (no decider spend) or `defaultModel: "off"` stops recommending the router model.
- **Pin another decider:** `router.decider: { "provider": "<other-provider>", "model": "<classifier-id>" }` (for example a qdiv0/`clef-2` classifier on that host).
- **Visible in `/nan-settings`:** the status output prints the effective decider provider/model, router policy, `defaultModel` and the resolved config path. Billing: `/v1/systemone` bills input at 12 credits/M and output at 0 (`/v1/decisions` also reports 1.2 credits/M cached input); `NAN_MODEL_FACTS["qwen4-35b-a3b-decide"]` records the facts. Env overrides follow the core pattern (`NAN_*` first, `PI_CORE_*` fallback) for every provider env family.

## ✨ Features

| Area                                 | What you get                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Two-layer model catalog**          | Build-time generated fallback (pi always starts, even offline) merged with the live `GET /v1/models` list; `filterModels` then hides whatever your key cannot call. The live row is now a full capability row — `display_name`, `reasoning_effort_levels` and every `supports_*` flag — so a model NaN launches tomorrow arrives with its real reasoning, vision, effort ladder and a derived `thinkingLevelMap`, with no package release ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). A flag the endpoint omits or sends as `null` stays _unmeasured_, never `false`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Read-time catalog overlay**        | Capability data is re-applied from the generated catalog on every `getModels()` / `getAllModels()` read, so a `models-store.json` written by an older package version can neither shadow it ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) nor re-register non-chat ids as chat models ([#32](https://github.com/gtrabanco/pi-nan-provider/issues/32)). The store decides _which_ ids exist; the generated catalog decides _what they can do_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Non-chat endpoint guard**          | `NON_CHAT_MODEL_IDS` keeps embedding / rerank / TTS / STT / image / video ids out of pi's chat picker, and the endpoint's own `mode` classifies ids the constant does not know yet — `image_generation` and `video_generation` included, so a brand-new image or video model can never surface as chat ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Endpoint-scoped tool surface**     | The live row's `function_calling_endpoints` decides whether a chat model can carry client-side tools: a model listing `/v1/responses` only (`gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.1-terra`) is served without a `tools` payload instead of answering `400 param=tools`, and `NAN_MODEL_FACTS[id].toolCalling` records the distinction — with one documented condition: `gpt-6.1-terra` accepts chat function tools **exactly at `reasoning_effort: none`** (its 2026-12-15 live probes), so its `tools` ride at that effort and drop at every other ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). A row that omits the chat endpoint keeps the unconditional drop (`gpt-6.1-sol`, `gpt-6-astra`, uncatalogued responses-only ids). When the wire publishes no endpoint list (cached catalog or a silent row), the catalog pins answer for the measured ids — `gpt-6.1-terra` (`drop-unless-effort-none`), `gpt-6.1-sol`/`gpt-6-astra` (`drop`) — while unmeasured ids keep tools ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)). The same precedence makes a present wire `reasoning`, `input`, mid-conversation flag or effort ladder win over the snapshot, while a `null`/absent cell never overwrites the catalog ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) addendum, 2026-12-14).                                                                                                                                    |
| **Responses transport twins**        | Four catalog entries — `gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`, `gpt-6-astra-responses` and `glm5.4-responses` — duplicate their base model with `api: "openai-responses"` so a pi session can pick pi-ai's native `/v1/responses` transport and use function tools with reasoning on ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). Each twin appears exactly while its base id is a live `/models` id, shares its limits, ladder and modalities, and inherits the base row's live capabilities (own row wins if NaN ever publishes one); the base chat entries keep their own behaviour (glm5.4's already carries tools on `/v1/chat/completions`). Each twin's outgoing payload `model` is rewritten to its base id before the request leaves (NaN upstream only knows the base id; the suffixed alias answers HTTP 403), so sessions pick the local alias ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Strict payload sanitizer**         | Every `/chat/completions` body is rewritten to match [NaN's published schema](https://nan.builders/openapi.json) before it leaves pi, whatever pi-ai version is bundled — including tool-call/result ids, so a phantom call streamed with `id: ""` cannot wedge the session ([#52](https://github.com/gtrabanco/pi-nan-provider/issues/52)), and a minted id can never collide with one the gateway planted elsewhere in the history ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89)). `/v1/responses` payloads are sanitized too: `status` is stripped from replayed `type: "reasoning"` input items (NaN rejects that field on replay with `400 Unknown parameter: 'input[N].status'`) while `encrypted_content` and the rest of each item stay intact ([#112](https://github.com/gtrabanco/pi-nan-provider/issues/112)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Context-overflow rescue**          | NaN's generic `400 Invalid request` is reclassified as an overflow when the request is estimated over the model's window ([#3](https://github.com/gtrabanco/pi-nan-provider/issues/3)), and a cold-cache `524` over `NAN_COLD_CACHE_CEILING_TOKENS` too ([#18](https://github.com/gtrabanco/pi-nan-provider/issues/18)) — pi compacts and retries instead of wedging.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Truncated-stream retry**           | `supportsFinishReason: true` turns an SSE stream closed before `finish_reason` into a retryable error instead of a silent stall ([#2](https://github.com/gtrabanco/pi-nan-provider/issues/2)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Streaming token usage**            | `stream_options.include_usage` is on by default, so pi reports real input/output/reasoning/cache counts ([#4](https://github.com/gtrabanco/pi-nan-provider/issues/4), [#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Reasoning controls**               | Per-model `reasoningEffortValues` + `thinkingLevelMap` ([#16](https://github.com/gtrabanco/pi-nan-provider/issues/16)), the reasoning-only stream guard with its circuit breaker — retryable for the first two consecutive reasoning-only cuts of a model by default, non-retryable afterwards, with the threshold configurable through `NAN_REASONING_BREAKER_THRESHOLD` or `reasoningBreakerThreshold` in `nan-provider.json` (`0` / `off` disables) and scoped to models registered by this provider ([#21](https://github.com/gtrabanco/pi-nan-provider/issues/21), [#63](https://github.com/gtrabanco/pi-nan-provider/issues/63), [#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)) — the same breaker now also covers NaN's `/v1/responses` silent close (HTTP 200 SSE ended with no terminal event): retryable up to the configured count, then non-retryable with a message attributing the failure to the NaN gateway, keeping pi-ai's original text and carrying `cf-ray`, `attempt_n`, `duration_ms` and the captured `request_id`/call id ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)) — and the per-model max-token field (`qwen3.8-max` retired its `max_completion_tokens` override on NaN's 2026-12-14 answer that it is `total`; `qwen3.8-flash` returned to `max_tokens` after NaN's gateway fix, [#34](https://github.com/gtrabanco/pi-nan-provider/issues/34) → [#36](https://github.com/gtrabanco/pi-nan-provider/issues/36)). |
| **Mid-conversation system messages** | pi's mid-transcript `system` message is sent in place instead of folded into the leading prompt, which keeps NaN's prompt cache alive ([#58](https://github.com/gtrabanco/pi-nan-provider/issues/58)); `NAN_MIDCONVO_SYSTEM` and a per-model `models.json` override turn it off, and a generic 400 caused by the in-place form is collapsed and retried once.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Model-facts export**               | `NAN_MODEL_FACTS` — one frozen, typed entry per billed chat model: limits, cost rates, reasoning contract, tool protocol, `max_tokens` semantics, thinking budget, cache mode and billing class, every cell carrying a provenance id ([#47](https://github.com/gtrabanco/pi-nan-provider/issues/47)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Attribution header**               | `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>` on every request, removed by `NAN_NO_ATTRIBUTION` (and by pi's install-telemetry opt-out on pi ≤ 1.6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Native image models**              | `flux-2-klein` and `qwen-image-2.1` registered as pi `type: "image"` models, reachable from codemode and extensions, with pi 1.7's canonical `{ size, aspectRatio }` options.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Native media tools**               | `nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`, `nan_voices` registered through `pi.registerTool()` with TypeBox schemas ([#85](https://github.com/gtrabanco/pi-nan-provider/issues/85)), managed with `/nan-mcp`. Works on every host the package loads on, PI WEB included, where MCP servers cannot connect. `nan_stt` uploads only a regular audio file from inside the session directory, ≤25 MB, and every request requires an `https://` base ([#88](https://github.com/gtrabanco/pi-nan-provider/issues/88)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Dedicated GPU tools**              | Twelve deferred `nan_gpu_*` tools (namespace `nan_gpu`, one per step, `outputSchema` and annotations) plus the human `/nan-gpu` command over the `nan` CLI (≥0.2.14) with deterministic policy: integer-micros `--max-eur` (≤6 decimals, no rounding), quote consent matrix, human approval records in the agent dir, capabilities gating, uncertain-outcome verification, resume/publication preconditions and safe artifact inspection. `/nan-mcp gpu` gates the tools, `/nan-settings nanGpuShell` blocks direct `nan gpu` shell calls, and `/nan-usage` lists dedicated endpoints from `GET /dedicated/v1/models` with optional silent CLI balance/jobs enrichment ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)). Active dedicated endpoints also surface as chat models automatically (personal key, `base_model` as the name, dedicated-mode sanitizer, chat over the usual URL) — see “Dedicated endpoints as chat models” below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Programmatic media API**           | `nanEmbedRaw` / `nanRerankRaw` exported from the package root return the typed payload — vectors, scores and usage — to a consumer that is not a model tool call, on the same `nanRequest` transport and outside the media gate, one request per call ([#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Credits reporting**                | `/nan-usage` shows credits balance with a progress bar, per-model breakdown (input / cached / output in M, credits consumed), and billing period — all from `GET /v1/usage` ([#37](https://github.com/gtrabanco/pi-nan-provider/issues/37)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Provider core engine**             | The provider engine — the sanitizer, the stream guards, the overflow classifier, the admission layer, the evidence taps and the pi command adapters — is [`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core) (`1.12.x`, a runtime dependency since [#136](https://github.com/gtrabanco/pi-nan-provider/issues/136)). Issue [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138) finished the retirement that #136 left open: the local engine copies are gone and what stays is the NaN vendor layer only — the generated catalog and its measured pins, the image table, the quota table, the grounding wrappers that keep this package's attribution version, and the NaN-only policy (feedback, GPU, media tools). The NaN profile keeps the historical object names — sidecars `nan-*.jsonl`, settings `nan-provider.json` — and `NAN_*` stays the first env family, with the core's generic `PI_CORE_*` alias as the fallback ([#136](https://github.com/gtrabanco/pi-nan-provider/issues/136)).                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Cache-anomaly evidence**           | `cf-ray` capture on the repeated `id` + `created` gateway signature ([#17](https://github.com/gtrabanco/pi-nan-provider/issues/17)) plus the deterministic `/nan-debug` collector ([#35](https://github.com/gtrabanco/pi-nan-provider/issues/35)) with per-error evidence, every response's `cf-ray` joined into `turns.jsonl` (S11), flexible `--interval` windows ([#44](https://github.com/gtrabanco/pi-nan-provider/issues/44)) and the HTTP attempt tap ([#49](https://github.com/gtrabanco/pi-nan-provider/issues/49)): status, whitelisted headers, invisible retries (`attempt_n`), process-scoped concurrency/RPM and `payload_bytes` — the zip carries no prompt or tool content unless you opt in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Feedback reporting**               | `/nan-debug --report <turn-id\|last>` composes an anonymous `POST /v1/feedback` report from one turn — model, classified error, HTTP status, attempts, duration and the gateway call id, never prompt, completion, body or path — prints the exact JSON and sends it only after your confirmation; a `403 entitlement_required` is reported as a paid-subscription requirement (token packs without a subscription do not grant access) and never retried; `503 busy` retries once after `Retry-After`; one request is allowed in flight and five consecutive sends are spaced by 10 s; a local counter refuses past the documented agent/human limits ([#103](https://github.com/gtrabanco/pi-nan-provider/issues/103), [#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Decision classifier (System One)** | `qwen4-35b-a3b-decide` is registered as a pi-ai `type: "classifier"` model through `pi-provider-core`'s classifier catalog contract (`api: "typesafe-system-one"`, `compat.imageInput: "images"`, 8-image cap, `contextWindow: 262144`, cost 12/0/1.2/0 credits/M), never as a chat model — `NON_CHAT_MODEL_IDS` and the live `mode: "decision"` row keep it out of every chat selector and served set. Core's `registerDeciderHooks(pi)` resolves it for tool-call/compaction decisions by catalog presence or the `pi-nan-config.json` pin (`router.decider`, kill-switch `router.policy: "never"` / `defaultModel: "off"`), and `/nan-settings` surfaces the effective config ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Deterministic feedback flow**      | `/nan-feedback [--yes\|--no] [what to report]` reads a compact local turn index, makes one bounded LLM call to pick the turn and draft `type` + `message`, and sends through the shared `POST /v1/feedback` client: `--yes` sends directly, `--no` prints only the draft, and no flag confirms first; `request_id`, `model`, `client` and `reporter` always come from captured evidence, never the LLM, and secret-like text is rejected. The deferred `nan_feedback` tool exposes the same core to agents (published thin `nan-feedback` skill: it never composes `curl` or raw payloads), and `/nan-settings feedbackModel <catalog-id\|inherit>` chooses the drafting model (default unlimited `qwen4-35b-a3b`, or `inherit` for the session model) ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **In-process admission layer**       | The engine's admission layer (delivered here since [#123](https://github.com/gtrabanco/pi-nan-provider/issues/123), moved to `pi-provider-core` by the [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138) sweep) sits between the #35 anomaly capture and the #3/#18 overflow classifier and smooths NaN's per-minute 429 burst with an exact 60 s sliding window per hashed API-key fingerprint plus a bounded FIFO queue ([#123](https://github.com/gtrabanco/pi-nan-provider/issues/123)). `shadow` (default) never waits: it records `would_wait_ms`, throttle-vs-quota classification of every real 429 (headers and text) and whether skipping the wait was right in the bounded `nan-admission-shadow.jsonl` sidecar. `enforce` waits up to `NAN_ADMISSION_MAX_WAIT_MS` and fails with `admission_wait_exceeded` / `admission_queue_full` before spending a request; every wait is recorded as `admission_wait_ms` on the #49 attempt row. A 429 the gateway still returns reaches the caller and every sidecar unchanged — postpone, never hide; no hidden retries, no credential rotation, NaN-only scope, fail-loud env vars and an explicit `off` switch.                                                                                                                                                                                                                                                                                                     |
| **Bounded evidence sidecars**        | The five local sidecars (`nan-http-attempts.jsonl`, `nan-response-rays.jsonl`, `nan-mid-convo-system.jsonl`, `nan-feedback-sends.jsonl`, `nan-admission-shadow.jsonl`) compact with a 10 % watermark instead of rewriting the whole file on every record once they reach their cap, and the test suite owns its own agent dir, so no test writes fake rows into `~/.pi/agent` ([#77](https://github.com/gtrabanco/pi-nan-provider/issues/77)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **pi integration**                   | Model refresh driven by pi's Models runtime, per-model `models.json` overrides, and the extension changelog (`pi.changelogPath`) that pi shows after an update. The streaming API is bound to the pi-ai instance the host itself loaded: when a host entrypoint is available it is authoritative, so a failed host-anchored resolve stops the load with a typed error naming it instead of binding a stale copy from the extension's own tree ([#90](https://github.com/gtrabanco/pi-nan-provider/issues/90)); with no entrypoint the extension prints one informational notice (stdout, never stderr) and reads its own tree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Commands:

| Command                                                                                                                                                                                                                                           | Purpose                                                                                                                                                                                                                                           |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/nan-mcp`                                                                                                                                                                                                                                        | Manage the native media tools (`status` / `enable` / `disable`) and GPU tools (`gpu status` / `gpu enable` / `gpu disable`)                                                                                                                       |
| `/nan-usage [1-90]`                                                                                                                                                                                                                               | Credits balance with usage bar, per-model breakdown (in / cached / out in M · credits cr), and all-time totals                                                                                                                                    |
| `/nan-debug [topic] [--window N] [--interval FLEX] [--out path] [--emit] [--include-prompts] [--include-tools] [--all]`                                                                                                                           | Redacted, reproducible evidence package for NaN; content is opt-in                                                                                                                                                                                |
| `/nan-debug --report <turn-id\|last> [--type T] [--reporter human\|agent]`                                                                                                                                                                        | Compose one call's anonymous feedback report and send it to `POST /v1/feedback` after your confirmation                                                                                                                                           |
| `/nan-feedback [--yes\|--no] [what to report]`                                                                                                                                                                                                    | One bounded LLM call picks the local debug turn and drafts an anonymous feedback report; `--yes` sends, `--no` prints only, no flag confirms                                                                                                      |
| `/nan-gpu [status] · capabilities · quote <model\|kind> [--minutes 5-120] [--spot] … · approve <quote-id> --max-eur EUR [--accept-unverified] [--accept-restricted] · show <job-id> · stop <job-id> [--inference] · download <job-id> --out PATH` | Human deterministic steps over the `nan` GPU CLI; `approve` writes the only spending approval record (quote id + integer micro cap + expiry + consent flags) that `nan_gpu_launch` accepts                                                        |
| `/nan-settings [status] · /nan-settings feedbackModel <catalog-id\|inherit> · /nan-settings admission <off\|shadow\|enforce> · /nan-settings nanGpuShell <block\|allow\|status>`                                                                  | Persist the feedback drafting model, the admission mode and the direct `nan gpu` shell block in `nan-provider.json` (feedback default `qwen4-35b-a3b`, or `inherit` for the session model; admission default `shadow`; nanGpuShell default allow) |

---

## ⚙️ How it works

The provider uses a **two-layer model catalog plus a read-time overlay** to ensure reliability:

| Layer                       | Source                                                | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :-------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1. Committed snapshot**   | `scripts/models.generated.ts`                         | Generated offline from `scripts/manual-overrides.ts` — the single source for limits, modalities, reasoning and compat, each value with its provenance note. Ensures pi can always start, even if the network fails. models.dev is not consulted.                                                                                                                                                                                                                                                        |
| **2. Live `/models` Fetch** | NaN Runtime API                                       | Fetches the models your key can actually call **and their full capability row**: `mode`, `max_input_tokens`, `max_output_tokens`, `display_name`, `reasoning_effort_levels` and the `supports_*` flags. Limits override the snapshot's; capabilities fill the placeholders, so a model NaN launches today is usable at its real window and its real reasoning/vision/ladder with no package update (see the capability-row feature above). `filterModels` hides anything the live list does not return. |
| **3. Read-time Overlay**    | `withStaleCatalogOverlay` (`src/provider-factory.ts`) | Re-applies generated capability data on every `getModels()` / `getAllModels()` read, so a `models-store.json` written by an older package version cannot shadow it ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) nor re-register non-chat ids as chat models ([#32](https://github.com/gtrabanco/pi-nan-provider/issues/32)).                                                                                                                                                         |

> [!IMPORTANT]
> **Live list**: The live list is authoritative. Since 2026-11-10 NaN no longer has tier-exclusive models, so every catalog model is meant to be available to every key; a model the live `/models` response does not list for your key is still filtered out.

NaN's live `/models` also returns non-chat endpoint ids (embedding, rerank, TTS, STT, image, video). These are **not registered** as chat models — the endpoint's own `mode` field classifies the ones it reports, and `NON_CHAT_MODEL_IDS` from `src/fetch-models.ts` covers the rest (image and video endpoints publish no `mode`). The merge skips their placeholders and places them in an observable `nonChat` bucket; `baselineModels` also filters them defensively, and the read-time overlay drops chat-type entries whose id is in that list — a stale store written before #15 (issue #32) cannot resurrect them. This prevents pi's chat picker from offering endpoints that cannot serve chat (requests would 404).

The registration is synchronous on purpose: the generated fallback catalog is available immediately, and pi's Models runtime drives the live refresh (network refresh at interactive startup and periodically, cache-only at registration), persisting the overlay between runs.

### 🧾 Strict request sanitizer

NaN answers HTTP 400 `Invalid request. Check your request parameters.` for any body that does not match the schema it publishes at [nan.builders/openapi.json](https://nan.builders/openapi.json) — a schema stricter than what pi-ai emits in several places. `pi-provider-core` (moved there by the [#138](https://github.com/gtrabanco/pi-nan-provider/issues/138) sweep) rewrites every outgoing `/chat/completions` payload on the way out, so no pi-ai version or conversation shape can produce an invalid request:

- an assistant `content` array carrying a tool call is moved into the top-level `tool_calls` field (NaN's `ContentPart` accepts only `text` and `image_url`);
- every announced function-type tool call carries a non-empty `id` and a non-empty `function.name` — a call whose `type` is not `function` (a grammar tool) is left untouched — and every `tool` message's `tool_call_id` names the call it answers: a phantom call streamed with `id: ""` is repaired positionally instead of wedging the session on NaN's opaque 400 ([#52](https://github.com/gtrabanco/pi-nan-provider/issues/52)). Fallback ids come from the message position, so a replayed history keeps the gateway's prefix cache warm, and a real id is never rewritten;
- a minted id never collides with an id the transcript already carries. The fallback algorithm is public, so a gateway can plant a real id equal to the id a later empty-id call would be given; every id in the transcript — real, planted or previously minted — is collected before the repair pass, and a mint that would collide yields with the smallest free numeric suffix (`…-2`, `…-3`), which its answering result adopts. The suffix is derived from the id alone, never from a counter or randomness, so a replayed history stays byte-identical and the prefix cache stays warm; a transcript with no planted collision is sanitized exactly as before ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89));
- an empty-id call whose answering result echoes a real id another call already announced folds on the call side with the same numeric-suffix ladder (the real `tool_call_id` is never rewritten — the [#52](https://github.com/gtrabanco/pi-nan-provider/issues/52) contract), an id first announced after the call does not block adoption, and the result keeps the echoed id, which now names the announced call that owns it ([#89](https://github.com/gtrabanco/pi-nan-provider/issues/89));
- `reasoning_details` is stripped, and unknown content parts (e.g. `thinking`) are folded into a `text` part so reasoning is not silently lost;
- fields NaN's schema does not list are removed: `store` always, an empty `tools` array always, and `stream_options` unless the model's `compat.supportsUsageInStreaming` says the gateway reports it;
- `max_completion_tokens` is renamed to `max_tokens` (the documented field) unless the model's `compat.maxTokensField` opts out ([#34](https://github.com/gtrabanco/pi-nan-provider/issues/34); no catalog model opts out today — `qwen3.8-max` used it until NaN's 2026-12-14 answer made it `total`, [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) addendum).

A caller-supplied `onPayload` hook is preserved and chained after sanitization.

### 🏷️ Attribution header

Every model this package registers carries an `X-Pi-Provider: gtrabanco/pi-nan-provider@<version>` HTTP header, added on top of whatever identity headers pi-ai sends (pi's own `User-Agent` is never modified). It identifies the requests coming from this provider extension — including the `/nan-usage` quota fetch — and it is omitted silently when the package version cannot be resolved. User `models.json` overrides that replace a model entry replace its headers too.

The header **can be turned off**: `NAN_NO_ATTRIBUTION=1` (`true`, `yes` or `on` also work) removes it from every request, and on pi ≤ 1.6 `enableInstallTelemetry: false` keeps doing the same. pi 1.7 removed telemetry altogether — the setting, `PI_TELEMETRY` and the install report are gone, and pi sends its own attribution unconditionally — so there the environment variable is the switch. The gate is evaluated live, so toggling it applies on the next request without a restart.

### 🧠 Model-switch safety

When you switch models, older pi-ai versions replayed the previous model's reasoning as plain assistant text with **no size bound**, which could overflow a 262K-context model's window; NaN answered with a generic `400 Invalid request. Check your request parameters.` that looked like a provider bug (upstream tracking: [pi-nan-provider#3](https://github.com/gtrabanco/pi-nan-provider/issues/3)). pi-ai 1.3.0 fixed this upstream (`transformMessages` now drops thinking blocks from a different model) and this package requires **pi ≥ 1.4.0** (peer range `^1.4.0`), so the extension-side guard that used to mitigate it was **removed in package 1.4.0** — no action is needed, upstream handles it.

A request can still overflow on its own merits — oversized tool outputs, images, or a destination window simply smaller than the content — and NaN answers the same generic 400 instead of naming the overflow, while pi's auto-compaction does not recognize it, so the session would wedge at the ceiling. The provider therefore **re-checks the request size on the way out**: when that generic 400 arrives for a request estimated over the model's window, the error is rewritten into a context-overflow message pi recognizes, so it compacts and retries instead of stalling. A generic 400 on a within-window request is left untouched, so unrelated errors are never mislabelled. The two rescue paths stay separate: a payload defect that would provoke the 400 — like the empty tool-call ids of [#52](https://github.com/gtrabanco/pi-nan-provider/issues/52) — is repaired before the request leaves pi (see the sanitizer above), while the size recheck only judges how large the request is.

### ⏱️ Intermittent truncated streams (auto-retry, no silent stall)

NaN's LiteLLM gateway occasionally closes an SSE stream **before** emitting the final `finish_reason` chunk (observed on `glm5.3-flash`; [issue #2](https://github.com/gtrabanco/pi-nan-provider/issues/2)). The catalog declares `supportsFinishReason: true`, so pi-ai turns that into the error `Stream ended without finish_reason` — which matches pi's retryable-provider pattern and is **retried automatically**, instead of silently accepting a half-finished answer. If a gateway version never sends `finish_reason`, the turn now fails visibly once the retry budget is exhausted.

The override that controls this (`compat.supportsFinishReason`) lives in [Per-model overrides](#per-model-overrides-modelsjson).

**Streaming token usage:** `supportsUsageInStreaming` is `true` by default. NaN's published schema does not document `stream_options`, but the live gateway honors it — measured 2026-09-16 ([#7](https://github.com/gtrabanco/pi-nan-provider/issues/7)): two identical streaming calls per model, 0 usage chunks without the flag and exactly 1 with it, on `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `gemma4` and `mimo-v2.5` (since removed). pi therefore reports real input/output/reasoning/cache token counts instead of zeros. If a model turns out not to report streaming usage, override it per model with `supportsUsageInStreaming: false` (see [Per-model overrides](#per-model-overrides-modelsjson)) — the request sanitizer then strips `stream_options` and the payload stays strict.

### 💬 Mid-conversation system messages

pi appends a `system` message to the transcript when the prompt is amended or a tool definition changes. Whether it reaches the gateway **in place** or folded into the leading system message is a pi-ai compat flag (`compat.supportsMidConvoSystemMessages`); the catalog declares it **on** for every chat model the owner approved in issue #58 §1.

Collapsing rewrites the request head — the exact prefix a prompt cache keys on — so the whole conversation is re-prefilled:

| Evidence                                                           | Result                                                                                                                                                                    |
| :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Live probe, 2026-12-03 (`deepseek-v4-flash`, cached prompt tokens) | **0/408** collapsed vs **256/408** in place                                                                                                                               |
| Offline corpus, 79,948 turns (2026-11-10 → 12-03)                  | **94.3 %** of the turn pairs carrying a mid-conversation system message lost more than 5 cache-hit points, vs **6.3 %** of the control                                    |
| pi-ai 1.8.0's own provider data                                    | on in **13 families** (121 entries): anthropic, openai, openrouter, azure, github-copilot, moonshotai(-cn), kimi-coding, fireworks, opencode(-go), deepseek, openai-codex |

The same probe found `mimo-v2.6-flash` neutral (the same cache either way) and `qwen3.6` block-aligned (in place neither improves nor hurts at 6.4k tokens), so both follow the upstream default. Full probe tables: [issue #58](https://github.com/gtrabanco/pi-nan-provider/issues/58).

| Models                                                                                                                                                               |   Flag    | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deepseek-v4-flash`, `glm5.3`, `glm5.3-flash`, `qwen3.6`, `qwen3.8-flash`, `qwen3.8-max`, `qwen4-35b-a3b`, `qwen4-max`, `kimi-k3.1-pro`, `mimo-v2.6-flash`, `gemma4` |   ✅ on   | Approved in issue #58 §1: probed live 2026-12-03 for `deepseek-v4-flash`, `glm5.3-flash`, `qwen3.6`, `mimo-v2.6-flash` and `gemma4` (in place accepted, HTTP 200, never worse — 62.7 % cache win on `deepseek-v4-flash`); `qwen4-35b-a3b` probed live 2026-12-04 (HTTP 200, 512/624 cached prompt tokens in place against 256/624 collapsed on a ~3k-char head, 17,152/17,318 on a ~90k-char head); `kimi-k3.1-pro` follows upstream, `glm5.3`, `qwen3.8-flash`, `qwen3.8-max` and `qwen4-max` follow their family's probe and the prefix-superset property                                                                                                                                                                                        |
| `deepseek-v4-pro`                                                                                                                                                    |  ❌ off   | pi-ai keeps it off on purpose while its sibling `deepseek-flash` is on ([#12658](https://github.com/earendil-works/pi/issues/12658): "gets one merged leading prompt")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `hy4`, `hy4-flash`                                                                                                                                                   | ✅ active | **Probed live on 2026-12-11** (issue #101 verify advisory 3, the issue #58 §2 battery): warm1/warm2 answered 200, and the IN-PLACE shape answered 200 with the same or better prefix-cache hit than the collapsed form (`hy4` 1,408/1,507 cached in both; `hy4-flash` 1,024/1,507 in place against 0 collapsed), so `hy4`'s `off` map is measured too — `reasoning_effort: none` returned 0 reasoning tokens against 45 for `minimal` and 48 with the parameter omitted. The endpoint had published no `supports_mid_conversation_system` for either when this was probed; the 2026-12-14 wire publishes `true` for both, so the catalog and the endpoint now agree                                                                                |
| `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`                                                  | ✅ active | **Probed live on 2026-12-11** (issue [#59](https://github.com/gtrabanco/pi-nan-provider/issues/59) closure): all seven accepted the IN-PLACE shape at the reduced size and, where the backend reported no cache at ~470 tokens, again at the ~5.6–7.3k scale the probe rules require. Gains: `glm5.4` 448 cached in place against 0 collapsed; `gpt-6.1-terra`/`gpt-6.1-sol` 5,619 against 0; `claude-haiku-5-5` 6,932 against 0. Neutral (never worse): `claude-sonnet-5-5`/`claude-opus-5-5` report 0 on both shapes while the warm-up shows the metric works, and `gpt-6-astra` reports no cache on any shape, so its delta is unmeasured rather than neutral. The Claude trio needs an explicit `cache_control` block, which the probe carried |

Three ways to change it, in the order they apply:

1. **Catalog** (this package): `MANUAL_OVERRIDES` in `scripts/manual-overrides.ts` decides the generated value — an id without `midConvoSystemMessages` inherits the ON default, and `midConvoSystemMessages: false` pins it off. Regenerate with `bun run generate-models`.
2. **Environment** (any session): `NAN_MIDCONVO_SYSTEM` — `0`/`false`/`no` removes the flag, `1`/`true`/`on` forces it. Re-read on every `getModels()`/`getAllModels()` call, so it applies to the next request without a restart or a republish.
3. **`models.json`** (your machine): `compat: { "supportsMidConvoSystemMessages": false }`. pi merges compat per field (`mergeCompat`), so this wins last without dropping the other compat keys.

**If the gateway ever rejects the in-place form**, the provider repairs it instead of failing the turn: a NaN `400 Invalid request. Check your request parameters.` on a request that does carry mid-conversation system messages is collapsed and retried **once**, and the event is recorded in `<agentDir>/nan-mid-convo-system.jsonl` (`model`, `observed_at`, `collapsed`). A 400 that is plausibly a context overflow stays with the overflow classifier (issue #3) — a retry cannot shrink the request — and no other error is retried.

### 🚦 Admission layer

NaN's gateway throttles per minute; the owner's own sidecar showed 429s clustering around a burst (p90 = 63 POSTs in the previous 60 s) while concurrency stayed near zero. Issue [#123](https://github.com/gtrabanco/pi-nan-provider/issues/123) adds an in-process admission layer at the provider boundary — between the #35 anomaly capture and the #3/#18 overflow classifier — with the contract **postpone, never hide**:

- **Exact 60 s sliding window per API-key fingerprint** (SHA-256 prefix; the raw key is never stored or logged). Every POST joins the window, including pi-ai retries.
- **`shadow` (default)**: never waits and never changes a response. `nan-admission-shadow.jsonl` records each POST's `would_wait_ms` and, for every real 429, the throttle-vs-quota classification from headers (`Retry-After`, `rate-limit-*`) and message text, plus `x-should-retry` and whether skipping the wait was the right call. Unknown 429s default to `throttle` with `uncertain: true` so shadow measures the real threshold.
- **`enforce` (opt-in)**: FIFO wait bounded by `NAN_ADMISSION_MAX_WAIT_MS` and `NAN_ADMISSION_MAX_QUEUED`. A wait beyond the budget fails **before** the request as `admission_wait_exceeded` (or `admission_queue_full`), visible in the sidecar and `/nan-debug`, never converted into a fake 429. A real throttle 429's `Retry-After` feeds the window as measured feedback; a quota/exhaustion 429 passes immediately and does not feed the wait.
- **Evidence**: `admission_wait_ms` is written on every #49 attempt row (0 in shadow, the real wait in enforce) and appears in `/nan-debug`'s `http_attempts.jsonl`; `admission_wait_exceeded` / `admission_queue_full` are additive `error_subtype` values.
- **Scope and switches**: only models registered by this provider are touched; a 429 the gateway still returns reaches the caller and every sidecar exactly as before (no hidden retries, no multi-key rotation). Invalid env values fail loudly naming the variable and value; `off` is an explicit no-op.

## 🛠️ Native Media Tools

Since [issue #85](https://github.com/gtrabanco/pi-nan-provider/issues/85), this package registers five native media tools through `pi.registerTool()` — no MCP, no subprocess, no third-party release cycle (the community `nan-mcp-server` the old bridge spawned is no longer maintained).

The media tools are **enabled by default**. Use `/nan-mcp` (or `NAN_MEDIA_MCP=0`) to disable them.

| Tool         | Endpoint                                  | Purpose                                                                                                                                                                                                                                                                                                                                                    |
| :----------- | :---------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nan_tts`    | `POST /v1/audio/speech` (kokoro)          | Audio synthesis from text; the file lands in `~/nan-mcp-output/` (`NAN_OUTPUT_DIR`) with mode `0640`, named from a short hash of the text unless `outputName` is given, and never overwriting an existing name (`-2`, `-3`, …).                                                                                                                            |
| `nan_stt`    | `POST /v1/audio/transcriptions` (whisper) | Transcribe a local audio file (≤ 25 MB / ~2 min); plain text or verbose JSON with per-segment timings. The path must be **absolute, inside the session working directory**, a regular file, and a recognised audio container (`wav`, `mp3`, `m4a`, `ogg`, `flac`, `webm`, `aiff`, `caf`, `amr`, `au`) — anything else is refused before a request is made. |
| `nan_embed`  | `POST /v1/embeddings` (qwen3-embedding)   | 4096-dimension vectors for RAG/semantic search; batched input supported. Returns a summary (items, dims or base64 payload size, input tokens).                                                                                                                                                                                                             |
| `nan_rerank` | `POST /v1/rerank` (Qwen3-Reranker)        | Order documents by relevance to a query; returns score + original index per document.                                                                                                                                                                                                                                                                      |
| `nan_voices` | — (static catalog)                        | The kokoro voice ids `nan_tts` accepts, grouped by language. No API call, no arguments.                                                                                                                                                                                                                                                                    |

Exposure: `nan_tts` and `nan_voices` are declared to the model (`direct`); the occasional-use tools `nan_stt`, `nan_embed` and `nan_rerank` are `deferred` — discoverable by tool_search without spending system-prompt tokens.

The five tools also declare their `ToolAnnotations`: `nan_stt`, `nan_embed`, `nan_rerank` and `nan_voices` are `readOnlyHint: true`; `nan_tts` is `destructiveHint: false`, because it only adds a file and never overwrites one.

**Read and transport controls ([#88](https://github.com/gtrabanco/pi-nan-provider/issues/88)).** `nan_stt` no longer reads whatever the model names: the path must be absolute and stay inside the session working directory once `..` and symlinks are resolved, the entry must be a regular file, the size gate (25 MB) runs before a byte is read, and the leading bytes must match an audio container. Separately, every request validates `NAN_BASE_URL` (https-only, loopback http the only exception — the same shared resolver that now also feeds chat, models, images and usage), forwards pi's abort signal together with the request timeout, and caps any remote text — error bodies and tool results alike — at 8 KiB before it reaches the conversation.

### 🧩 Programmatic media API: `nanEmbedRaw` / `nanRerankRaw`

The same two endpoints are also plain exported code, for a **package consumer** rather than a model tool call ([#107](https://github.com/gtrabanco/pi-nan-provider/issues/107)). The tool wrappers must return a summary — six 4096-dimension vectors would flood a context window — so the raw payload comes back from its own primitive:

```ts
import { nanEmbedRaw, nanRerankRaw } from "@gtrabanco/pi-nan-provider";

const { data, usage } = await nanEmbedRaw({ input: ["first text", "second text"] });
const vectors: number[][] = data.map((row) => row.embedding); // float is the default
usage?.prompt_tokens;

const { results } = await nanRerankRaw({ query: "…", documents: texts, top_n: 10 });
results.map((row) => [row.index, row.relevance_score]); // the gateway's order
```

- **Per request, nothing more.** One POST per call: no batching, no pacing, no retry, so the caller owns its limits — wrap `fetchImpl` if you need pacing.
- **One transport.** `NAN_API_KEY`, the validated `NAN_BASE_URL`, the timeout and the abort signal all come from `nanRequest`, the same path the tools use.
- **Not gated.** `NAN_MEDIA_MCP` / `/nan-mcp` govern the _tools_ a model can call; a consumer that imports the module has already chosen to use it.
- **Typed by format.** `encoding_format: "base64"` returns `string` vectors; the default `float` returns `number[]`.

### 🛠️ Management Command: `/nan-mcp`

| Command            | Effect                                                                 |
| :----------------- | :--------------------------------------------------------------------- |
| `/nan-mcp status`  | Shows the media tools gate state and its source.                       |
| `/nan-mcp enable`  | Enables the media tools (persisted in `<agentDir>/nan-provider.json`). |
| `/nan-mcp disable` | Disables them persistently.                                            |

Precedence: an explicit `NAN_MEDIA_MCP` env var overrides the persisted toggle for the session; the key (`NAN_API_KEY`) is only needed when a tool actually calls the API — `nan_voices` needs none, and the tools register even before `/login nan`.

> [!NOTE]
> The toggle applies when the extension loads. If you run `/nan-mcp disable` **mid-session**, run `/reload` (or restart pi) to see it applied to the active tool set.

### Why native tools instead of the MCP bridge

- **Works on PI WEB.** pi connects `registerMcpServer` servers through the extension that handles `mcp_servers_change` — the built-in `mcp` extension, which PI WEB-class hosts do not load. There, the old bridge silently never connected. `pi.registerTool()` works on every host this package loads on.
- **No `npx` spawn.** No child process, no npm cache, no dependency on a third party's release cadence — and no weekly pin-check workflow (removed together with the bridge).
- **Real schemas.** TypeBox parameter schemas, `label` and `promptGuidelines` instead of JSON-Schema-translated MCP shapes.
- **Auth is env-only.** The tools read `NAN_API_KEY` — the stored `/login nan` credential is not consulted here, by owner decision (S3, 2026-12-10).

Images stay on the native `ProviderImages` surface ([Native NaN image models](#pi-features-and-nan-models)); usage stays on [`/nan-usage`](#-credits-nan-usage) (`GET /v1/usage`); the model list stays on the live catalog. The legacy per-model `get_quota` was **not** ported: its counters froze when NaN moved to the credit pool (the old server itself flagged them and recommended `get_usage`).

### pi features and NaN models

- **Virtual models** — register a router under `nan` (`pi.registerVirtualModel({ provider: "nan", ... })`);
  it routes to the physical NaN models with no provider-side configuration.
- **Codemode** — works with any tool-calling NaN model. The media tools `nan_tts`/`nan_voices` use
  `exposure: "direct"`, and the `deferred` ones stay callable. Requires pi's built-in `codemode`
  extension.
- **Classifier models** — not applicable: NaN exposes no classifier API (chat plus
  embedding/rerank/audio/image endpoints only), so this provider registers no `type: "classifier"` models.

- **Native NaN image models** — flux-2-klein (text-to-image + image-to-image) and
  qwen-image-2.1 (text-to-image) are registered as pi image models (`type: "image"`,
  api `"nan-images"`). They do not appear in `/model`; they are reached through codemode
  with `models.generateImages(model, { input })` or from extensions with
  `ctx.modelRegistry.generateImages()`:

  ```
  const painter = await models.getModelOfType("image", "nan", "flux-2-klein")
  const result = await models.generateImages(painter, { input: [{ type: "text", text: "A red fox in the snow, watercolor" }] })
  if (result.stopReason !== "stop") return result.errorMessage
  for (const block of result.output) if (block.type === "image") image(block)
  ```

  On pi 1.7+ the third argument takes the provider-neutral options: `{ size: "1536x1024" }` for a concrete canvas or `{ aspectRatio: "16:9" }` for one of `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`. NaN accepts only `WIDTHxHEIGHT` with each side on the 16-pixel grid (a multiple of 16, so `1024x1008` is fine — 1008 = 63 × 16) and between 256 and 1536 (ratio 1:3–3:1, `auto` allowed), so `size` is validated and `aspectRatio` resolves to the largest exact canvas; anything unusable fails locally with the rule it broke instead of spending one of the monthly image requests on a guaranteed `400`. `size` wins over `aspectRatio`, and `metadata.size` (plus `n`, `seed` and `guidance`, which codemode does not expose) still works from extension code.

  Both models need the "inference" membership tier (403 otherwise); the image endpoints
  are rate-limited separately from chat (20 requests/min, 100 requests/month shared
  between the two models) and do not consume the chat token budget.
  [NaN docs](https://nan.builders/docs/models) and [OpenAPI](https://nan.builders/openapi.json)
  (checked 2026-10-01).

---

PI SDK updates (`@earendil-works/pi-ai` / `@earendil-works/pi-coding-agent`) are no longer
monitored by a scheduled CI: the engine and the host-SDK absorption live in
[`pi-provider-core`](https://github.com/gtrabanco/pi-provider-core) and the
`check-pi-sdk-versions` workflow + script were retired (issue #136). Pin bumps are
deliberate human work — run the re-verification procedure in
`.pi/skills/pi-sdk-reverify/SKILL.md` (`bun test` + `bun run typecheck` gate).

---

## 🎮 Dedicated GPU: `/nan-gpu` and `nan_gpu_*`

The deterministic half of NaN's Dedicated GPU CLI is exposed as twelve **deferred** tools in namespace `nan_gpu` (one tool per step, discoverable through tool_search / codemode, TypeBox schemas, `outputSchema` for structuredContent, and annotations that separate read-only inspection from spending/destructive actions) plus a human slash command ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)); auth rides the SAME personal key as chat (`NAN_API_KEY` / `/login nan` — NaN support confirmed the personal key authorizes GPU resources, 2026-12-21) and the `/nan-gpu` unavailable notice only fires when the tools were disabled through `/nan-mcp gpu`.

- **Read-only:** `nan_gpu_status` (lists dedicated endpoints through `GET /dedicated/v1/models` with the personal key even without the CLI, plus CLI balance/jobs when available), `nan_gpu_check` (inference model or managed job kind), `nan_gpu_check_image`, `nan_gpu_check_tensor`, `nan_gpu_quote`, `nan_gpu_jobs`, `nan_gpu_show`.
- **Local/offline:** `nan_gpu_prepare_python` (packs `job.json` locally; never executes or uploads it).
- **Spending/destructive:** `nan_gpu_launch`, `nan_gpu_stop`, `nan_gpu_publish` (all annotated `destructiveHint: true`).
- **Non-spending file action:** `nan_gpu_download` (lists tar entries and reads a bounded root `report.json` directly from the archive bytes — never extracts, never follows links or traversal).

**Deterministic approval.** Quotes are cached in `<agentDir>/nan-gpu-quotes.json`. Only the human command writes an approval to `<agentDir>/nan-gpu-approvals.json`:

```
/nan-gpu quote Qwen/Qwen2.5-0.5B-Instruct --minutes 15
/nan-gpu approve <quote-id> --max-eur 2.375
```

`nan_gpu_launch` refuses without an unexpired approval for that quote, refuses an increased or mismatching cap, and sends only the consent flags derived from the quote's `compatibility × requires_consent × restricted` matrix (`--accept-unverified` / `--accept-restricted`); a model or prompt injection cannot fabricate an approval because no tool creates one. Caps are integer micros (1 EUR = 1,000,000 micros) and `--max-eur` parses/formats at most six decimals without rounding. `max_cost_micros` is the approval ceiling in both directions: `approve` refuses a `--max-eur` below OR above the quote's `max_cost_micros` (the CLI never bills more than it, so equality is the only binding value and a raised cap is refused), and the launch sends exactly the approved cap. Uncertain outcomes (`launch_outcome_unknown`, malformed launch output, `price_changed`, `allocation_failed`, `job_storage_unavailable`, `key_outcome_unknown`) never retry blindly: verify status/jobs and billing state first; release requires terminal rental status plus `billing_ended_at`.

**Gates and safety.** `/nan-mcp gpu disable` (persisted `gpuTools`, env `NAN_GPU_TOOLS` — legacy alias `NAN_GPU_MCP` — wins over persisted over default on, applies next load/`/reload`) disconnects the GPU tools while media tools and `nan_feedback` stay. `/nan-settings nanGpuShell block` persists `nanGpuShellBlocked` and a `tool_call` hook rejects shell invocations of `nan gpu` — compound commands, env assignments, wrappers (`sudo`, `env`, `timeout`, `watch`, `xargs`, …), paths, quoted `"gpu"`, `{ …; }` groups, `!` negation, backtick substitution and nested `bash -c` payloads (a deterministic parser can never cover every shell grammar; `nan --version` and unrelated commands stay allowed, and the launch approval still gates any spend). The CLI wrapper enforces `nan` ≥0.2.14 and `capabilities --json` (version 1, `managed.available`, exact kind, selected spot/on-demand mode) before managed job quotes/launches; missing binary/version/capabilities fail loudly before upload/quote, and arbitrary Python/Docker/custom workloads always STOP. Resume is allowed only for `train`/`finetune`/`simulation` with `has_checkpoint`, terminal rental state and >3 h remaining; private publication requires a done job with positive artifact bytes, a private `OWNER/NAME` repo, explicit `confirm`, `HF_TOKEN` exported (never read or printed), and `--wait` only when `nan gpu jobs publish --help` proves it. The dedicated chat error classifier maps 503+`Retry-After` to one retry, 409 `endpoint_paused` to a resume instruction (no automatic retry), and 410 to terminal.

### Dedicated endpoints as chat models

Every active Dedicated GPU endpoint also **surfaces as a pi chat model automatically** (issue #120 S10.3 follow-up). At each models refresh the provider also reads `GET /dedicated/v1/models` with the SAME personal key (`NAN_API_KEY` / `/login nan` — NaN support confirmed the personal key authorizes GPU resources): each returned `dedicated/<endpoint_uuid>` becomes a select-able model named after its Hugging Face repository (`base_model`), billed to your GPU balance — no `models.json` entry, no CLI, no extra key. When the account has no endpoints, the key has no active subscription, or the endpoint answers 401/403/empty/transport error, nothing appears and startup never depends on this read.

Chat rides the usual `/v1/chat/completions` URL with `model: "dedicated/<endpoint_uuid>"` — the same URL and key as the shared catalog (the dedicated route keeps its own `POST /dedicated/v1/chat/completions` for dedicated account keys, which this package does not manage). Because the dedicated route rejects function tools, reasoning controls, remote image URLs and `response_format` types beyond `text`/`json_object` (OpenAPI `DedicatedChatRequest`/`DedicatedMessage`, verified 2026-12-21), the provider's sanitizer switches to the **dedicated payload mode** by id prefix: `tools`/`tool_choice` are dropped, `reasoning_effort`/`reasoning` are removed, thinking folds to text (the strict pass already does this; the schema accepts and discards assistant `reasoning_content`), image parts must be base64 `data:image/(jpeg|png);base64,` URLs (max 4 MiB decoded) and remote ones are dropped, and an incompatible `response_format` is removed. Shared-catalog payloads are untouched: the mode keys on the `dedicated/` prefix, and no catalog entry carries it. The dedicated chat error table (400 `ambiguous_model` → send the full id, 404 `model_not_found`, 409 paused/stopping, 410 stopped/failed, 413, 429, 502, 503 + `Retry-After`) is the one `src/gpu/policy.ts` ships for the tools.

## 📊 Credits: `/nan-usage`

Shows your NaN credits balance with a progress bar, per-model breakdown (input / cached / output in millions, credits consumed), billing period, and all-time totals.

### How it works

`/nan-usage` calls NaN's [`GET /v1/usage`](https://nan.builders/docs/api#tag/usage) endpoint with the **same API key you already use for chat** — pi's stored credential (`/login nan`) or `NAN_API_KEY`. No CLI login, no session cookie, no extra setup.

The endpoint returns your usage (rows per date and model) plus totals covering the requested window — at most 90 inclusive days. The command reads those totals and displays them in a credits-first layout: the main progress bar reflects credits consumed vs. your plan's allowance, and each model row shows tokens (in / cached / out) and the credits it cost.

Rate limit: 30 requests per minute for `/usage`, separate from the model endpoints.

**Dedicated GPU section ([#120](https://github.com/gtrabanco/pi-nan-provider/issues/120)).** `fetchUsageReport` also reads `GET /dedicated/v1/models` with the SAME personal key and timeout; when it answers 200 with a non-empty list, `/nan-usage` prints the active dedicated endpoints (id, base_model, date); 401/403, an empty list or a transport error adds nothing. If the user configures `nan` 0.2.14+, the command additionally shows `available_micros` and active jobs from `nan gpu status --json` with a short timeout, degrading silently on any failure — the CLI is never required for `/nan-usage`.

### Usage

```
/nan-usage        # current UTC month (matches the billing period)
/nan-usage 7      # rolling 7-day window (1-90)
/nan-usage 30     # rolling 30-day window
/nan-usage help   # show the usage line
```

### Setup

1. **Authenticate the `nan` provider in pi** with your `sk-...` key:
   ```
   /login nan
   ```
   or export it instead:
   ```bash
   export NAN_API_KEY=sk-...
   ```
2. **Use in pi**:
   ```
   /nan-usage
   ```

> [!TIP]
> No API key resolves? The command falls back to the static quota table from the docs and tells you how to authenticate.

### What you see

**With an API key** (real usage):

```
💳 Credits
  [████████░░░░░░░░░░░░] 13.4% used · 936.7 / 7000 (6063.3 remaining)
  Period: 2026-11-02 → 2026-12-02 UTC

⏱️  Next billing reset: 2026-12-02 UTC (20d 16h 0m 0s)

⚡ Usage
  deepseek-v4-flash · 2701.1M in / 450.9M cached / 8.8M out · 189.7 (cr)
  glm5.3-flash · 1619.6M in / 20.9M cached / 7.2M out · 621.4 (cr)
  qwen3.6 · 1123.9M in / 37.1M cached / 3.3M out · 0 (cr)
  mimo-v2.6-flash · 368.4M in / 67.4M cached / 3.3M out · 104.3 (cr)
  qwen3.8-flash · 286.4M in / 0.0M cached / 1.3M out · 21.3 (cr)
  qwen3-embedding · 4.6M in / 0.0M cached / 0.0M out · 0 (cr)
  gemma4 · 1.0M in / 0.0M cached / 0.0M out · 0 (cr)

Total credits consumed: 936.7 (cr)

All time: 30.9B tokens · 125,915 requests (as of 2026-11-12)
💡 Source: GET /v1/usage
```

- **💳 Credits**: progress bar showing `% used · used / allowance (remaining)`, billing period dates, pack credits with expiration if applicable, frozen-account warning.
- **⚡ Usage**: models sorted by credits consumed (primary billing metric), each row: `model · X.XM in / YM cached / Z.ZM out · W (cr)`.
- **All time**: lifetime totals with the last cache timestamp.

**Without an API key** (static limits only):

```
📊 NaN Quota Status (static limits)

⏱️  Next billing reset: 2026-09-30 UTC (2d 14h 30m 0s)

Model                        Monthly Cap
─────────────────────────────────────────────────
DeepSeek V4 Flash            3.0B
MiMo V2.5                    1.0B
MiMo V2.6 Flash              1.0B
Qwen 3.6                     uncapped
Gemma 4                      uncapped
Qwen 3.8 Flash               500.0M
GLM 5.3 Flash                2.0B
GLM 5.3                      3.0B (rolling 400.0M/4h)

💡 Set NAN_API_KEY or run `/login nan` to see real usage (GET /v1/usage).
```

Failures stay actionable: `401` → run `/login nan` or fix `NAN_API_KEY`, `404` → the account has no usage identity to report, `429` → retry after the `Retry-After` seconds.

---

## 🧾 Cache anomaly evidence: `/nan-debug`

NaN disabled the proxy response cache on 2026-11-17 (support confirmation): two
identical requests now return two real completions, each with its own usage. The
old cache could replay the same completion `id` and `created` timestamp for
back-to-back requests (the issue #17 signature). The capture stays as a relapse
tripwire; NaN asked for the `model` and the `cf-ray` of a couple of calls when it
recurs, and pi transcripts do
not keep response headers, so the provider captures them itself.

When two streams for the same model return the same `id` + `created`, one JSON
line is appended to `<agentDir>/nan-cache-anomalies.jsonl` —
`model`, the `id`/`created` pair, both `cf-ray` values, ISO timestamps and a
SHA-256 of the request payload. It is **local-only**: no prompt or response
content, no credentials, no paths, no upload. A write failure never breaks a
stream.

Independently of any anomaly, every response's `cf-ray` is kept in
`<agentDir>/nan-response-rays.jsonl` — `response_id`, `cf_ray`, `model`,
`observed_at`, newest 50,000 lines, local-only (issue #35 S11) — and the
report joins it into `turns.jsonl` as `cf_ray`, so support gets the rays of
any pair of calls without waiting for a recurrence.

Every HTTP **attempt** — including the retries pi-ai hides and the 429s that never
produce a gateway id — is kept in `<agentDir>/nan-http-attempts.jsonl`
(issue [#49](https://github.com/gtrabanco/pi-nan-provider/issues/49)): status,
the whitelisted response headers (`cf-ray`, `x-request-id`, `Retry-After`,
`x-should-retry`, `rate-limit-*`), millisecond start/end plus `latency_ms`,
`attempt_n`, `payload_bytes`, the request parameters (`reasoning_effort`,
`max_tokens`, the field actually sent, `stream`), the gateway
`error_type`/`error_code` of a non-2xx body and the process-scoped inflight/60 s
counters. `time_to_header_ms` is start → headers (the early-rejection signal,
e.g. the 237 ms median); the full request duration, token `usage` and raw
`finish_reason` ride the per-request `response` row. The report embeds the
window-filtered rows as `http_attempts.jsonl`, so one zip answers _which attempt
failed, with which status and headers, after how many retries_.

`/nan-debug` turns those files plus your session transcripts into a redacted,
reproducible evidence package for NaN:

```text
/nan-debug                          # last 7 days; writes <agentDir>/nan-debug-report-<emission timestamp>/
/nan-debug cache --window 2         # topic label + a 2-day window
/nan-debug --window 2 --emit        # also writes <agentDir>/nan-debug-report-<emission timestamp>.zip
/nan-debug cache --include-prompts --emit   # embed raw transcripts (tool calls stripped)
/nan-debug --all --emit             # transcripts + tool calls + usage_window.json (the pre-#49 dump)
/nan-debug cache --out ~/evidence --emit
/nan-debug --interval 5min          # relative spans: 5min, 2h, 3d, 1mes
/nan-debug --interval "2026-11-10 - 2026-11-11 17:30"  # ranges, open ends, single points too
/nan-debug --report last            # newest failed turn: print the feedback draft, then POST /v1/feedback on your yes
/nan-debug --report <turn-id> --type model_quality   # report a turn you pick from turns.jsonl
```

- The default directory and zip names carry the **emission** timestamp in UTC
  (`nan-debug-report-YYYY-MM-DDTHH:mm:ss`; the zip uses `-` instead of `:` so the
  name is portable), so consecutive runs never overwrite each other. The
  reported window lives in `metadata.window`. An explicit `--out` is respected
  verbatim.
- `--window N` (1–90 days) also fetches `GET /v1/usage` for the same period with
  your stored key and writes `usage_window.json`; without the flag nothing is
  fetched. That live call counts against your quota's request rate. The usage
  window stays out of the zip unless `--all`: it identifies your account/tier.
- `--interval <desc>` replaces `--window` (using both is an error) and accepts
  relative spans (`5min`, `2h`, `3d`, `1mes`), date/time ranges
  (`2026-11-10 - 2026-11-11 17:30`, `10:30 - 11:00`, cross-midnight
  `23:00 - 01:00`), open ends (`2026-11-10 -`, `- 2026-11-10`), year-months
  (`2026-11 - 2026-12`) and single points (`2026-11-10`,
  `2026-11-10T10:00:00Z`). The span is capped at 90 days and parsing is fully
  deterministic — no LLM calls. The topic, when you use one, goes before the flag.
- Content is opt-in and **off by default**: `--include-prompts` embeds the
  window-filtered transcripts under `sessions/` with tool calls and results
  stripped (their `cwd` header stays MD5-hashed); `--include-tools` keeps them (it implies prompts); `--all` equals
  both plus `usage_window.json`. The preview states what will be shared before
  `--emit` writes anything.
- The default artifact contains `README.md`, `anonymized_usage.jsonl` (per
  date/session/model totals, stop-reason counts, cache-hit rate), `turns.jsonl`
  (per-turn usage, stop reason, error class and additive `error_subtype`,
  response id, `turn_id` and `call_id` for `--report`, `cf_ray`, gateway
  `created`, terminal `status`, `attempt_n` and the request parameters),
  `errors.jsonl` (class, additive `error_subtype`, `status`, `cf_ray`, `attempt_n`, the parsed
  `error_type`/`error_code`/`error_param` (both the raw HTTP envelope and the
  `status: {inner object}` shape pi-ai writes), the gateway's own message capped at
  200 chars and an MD5 hash; a failed request has no response id, so its
  `status`/`cf_ray`/`attempt_n` are correlated by model and the turn's span —
  with concurrent requests to the same model, `http_attempts.jsonl` is the
  authoritative per-attempt record), `http_attempts.jsonl` (one row per attempt plus one
  `response` row per completed request), `anomalies.jsonl` (the `cf-ray` pair) and
  `metadata.json` (package/pi-ai/pi versions, catalog provenance,
  `error_summary`, `error_subtypes`, `topic_hash`, and `attempt_summary` with
  status counts, 429 ratios per model/hour and the longest 429 streak). The new
  `error_subtype` is `responses_stream_without_terminal_event` when
  `/v1/responses` returned HTTP 200 and closed the SSE stream without
  `response.completed`, `response.incomplete` or `response.failed` — a NaN
  server-side silent close kept distinct from proxy timeout and reasoning-only
  cuts, both of which leave it `null` ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)). It carries **no** prompt,
  response or tool content.
- `--report <turn-id|last>` is a separate mode: it reads the same window, finds
  one turn (the `turn_id` printed in `turns.jsonl`, a `response_id`, or `last`
  for the newest failed call), prints the exact anonymous JSON and sends it to
  `POST /v1/feedback` only after your confirmation — no artifact is written. The
  body carries only the model, the classified error (plus its subtype when
  present), the HTTP status, the attempt count, the duration, this package's
  name/version and the gateway call id (`x-litellm-call-id`, else the response
  id); never prompt, completion,
  response body or path. A `403 entitlement_required` reports the paid-
  subscription requirement (token packs without a subscription do not grant
  access) and is never retried; `429`/`503` surface `Retry-After`, and the
  shared client retries `503 busy` once after `Retry-After`; one request is
  allowed in flight and, after five consecutive sends fewer than 10 s apart,
  the next waits until 10 s have passed since the latest send. A
  local counter in `nan-feedback-sends.jsonl` refuses past agent 20/h · 100/day
  (human 10/h · 50/day) before spending a request, and `--report` cannot be
  combined with `--emit`, `--out` or the content flags.
- `/nan-feedback [--yes|--no] [what to report]` is the deterministic wrapper
  around the same transport: it hands the LLM only a compact local turn index
  (id, model, timestamp, error, status, finish reason — never prompt/completion)
  and makes one `ctx.modelRegistry.complete` call to pick the turn and draft
  `type` + `message`; `request_id`, `model`, `client` and `reporter` come from
  evidence/code, and secret-like text (`sk-`, Bearer tokens) is rejected before
  sending. `--yes` sends directly, `--no` prints only the draft, no flag asks
  with `ctx.ui.confirm`, and a missing argument prompts with `ctx.ui.input`.
  Agents call the deferred `nan_feedback` tool instead of composing `curl` or a
  payload (the published thin `nan-feedback` skill only routes to the tool), and
  `/nan-settings feedbackModel <catalog-id|inherit>` persists the drafting model
  in `nan-provider.json` (default `qwen4-35b-a3b`; `inherit` uses `ctx.model`; an
  unavailable/unauthenticated model fails loudly) ([#119](https://github.com/gtrabanco/pi-nan-provider/issues/119)).
- The zip is written **only** with `--emit`; the default run writes the local
  report and prints the preview.
- `--out <path>` writes the report anywhere you name it (and, with `--emit`,
  `<path>.zip`); a leading `~/` expands to your home directory, so the examples
  above write where they say. A flag token is never accepted as the path.
- A `topic` is hashed in the artifact (`topic_hash`, MD5[:16]); the console
  preview is local only. Session and worktree labels are MD5 truncated to 16
  characters (no per-report salt, so the same session links across reports).
  `errors.jsonl` never stores transport or pi-side exception text, a surviving
  server message has your home directory scrubbed to `~`, and credentials plus
  every non-whitelisted header are never collected.
- `inflight_process_at_start` and `starts_last_60s_process*` are scoped to this
  pi process: they are **not** your key's concurrency/RPM when other clients
  share the key. Merge every client's log for key-wide numbers.
- **Not public.** The artifact is for NaN support: `cf-ray`, `response_id` and
  millisecond timestamps are deliberately not anonymized, and `anomalies.jsonl`
  fingerprints the request payload with SHA-256. Identical inputs still produce
  byte-identical zip bytes.

## 🧭 Model facts: `NAN_MODEL_FACTS`

Most of what this package knows about the fleet used to live in this README and
in inline comments. Issue [#47](https://github.com/gtrabanco/pi-nan-provider/issues/47)
promotes it to data: one frozen, typed record, exported from the package entry
point, so your own scripts can plan context, caching and spend without parsing
prose or reaching into `scripts/`.

```ts
import { NAN_MODEL_FACTS, NAN_ENDPOINT_FACTS, NAN_MODEL_FACTS_META } from "@gtrabanco/pi-nan-provider";

const facts = NAN_MODEL_FACTS["deepseek-v4-flash"];
facts.contextWindow; // 1048576
facts.maxTokens; // 393216
facts.cost; // { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
facts.input; // ["text", "image"]
facts.toolCalling; // "openai-tools" | "xml"
facts.maxTokensSemantics; // "bounds-total" | "bounds-visible-answer"
facts.thinkingBudget; // "honoured" | "ignored" | "unmeasured"
facts.cacheMode; // "automatic" | "opt-in" | "unsupported" | "unmeasured"
facts.billingClass; // "quota-only" | "credit-standard" | "credit-larger" | "decision"
facts.parallelToolCalls; // true | false | "unmeasured"
facts.structuredOutput; // true | false | "unmeasured"

facts.provenance.toolCalling; // "docs"
NAN_MODEL_FACTS_META.sources["docs"]; // URL + check date
```

- **Facts, not policy.** The record says what a model _is_. How you use it —
  phases per context, a routing ladder, a cache-warming strategy — stays yours.
- **One entry per billed chat model plus the decision classifier** (26 today:
  the 21 chat models, the four `-responses` twins of issue
  [#110](https://github.com/gtrabanco/pi-nan-provider/issues/110), and the
  non-chat `qwen4-35b-a3b-decide` classifier row of
  [#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)), keyed by
  model id. Other non-chat endpoints (embedding, rerank, TTS, STT, image,
  video) are not chat models and are not exported.
- **Provenance per cell.** Every cell names a source id; `NAN_MODEL_FACTS_META.sources`
  resolves it to a URL with its check date or to a dated measurement recorded in
  this repo. The `override`, `compat` and `catalog-cost` ids point at the
  entry's own `notes`, which already carry those citations; `live-models` cites
  the endpoint's own per-model capability row (`GET /v1/models`, checked 2026-12-14), including `function_calling_endpoints`.
- **`"unmeasured"` means no claim was made**, never "false". Since
  [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) the endpoint
  publishes `supports_parallel_function_calling` and
  `supports_response_schema` / `supports_json_object` per model, so the cells
  follow the wire: `true`/`false` where a row asserts it, `"unmeasured"` where the row is
  silent — a `false` on one flag never becomes a `false` on another, and a
  `null`/absent field never becomes `false` at all. Since the 2026-12-14
  addendum that also means a measured wire `false` wins over a manual value:
  `gpt-6.1-terra` is `openai-tools-reasoning-only` (its chat tools work
  exactly at `reasoning_effort: none`, issue [#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)), the four
  `-responses` twins are `openai-responses`, and the Claude trio records
  `structuredOutput: false` (the wire publishes no response schema).
- **Decision classifier row.** `NAN_MODEL_FACTS["qwen4-35b-a3b-decide"]`
  (issue [#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)) is the
  one non-chat row: `billingClass: "decision"`, cost 12/0/1.2/0, context
  262,144, input text+image, and its provenance note names `/v1/decisions` +
  `/v1/systemone` and the 2026-12-29 check. The other 25 entries are the billed
  chat models above.
- **Cold-prompt ceiling.** `coldCeilingTokens` is `"unmeasured"` on every entry:
  the only measurement is endpoint-wide, so it ships separately as
  `NAN_ENDPOINT_FACTS.coldCacheCeilingTokens` (200,000 tokens, measured
  2026-10-01) with a `coldCeilingScope` stating it is Cloudflare's 120 s
  proxy-read limit, not a model capability. Size a first cold request under it.
- **Offline and frozen.** The record is derived from the shipped generated
  catalog plus the build-time facts layer, so reading it performs no network
  call, and it is deep-frozen: one consumer cannot change what the next one
  reads. It never feeds provider registration — the read-time overlay
  ([#19](https://github.com/gtrabanco/pi-nan-provider/issues/19)) still decides
  the models a session sees.

## 📊 Models

Baseline catalog (verified against [NaN docs](https://nan.builders/docs/models) and [OpenAPI](https://nan.builders/openapi.json)).

Chat models:

| Model                     | Context   | Max Output | Input       | Reasoning |
| :------------------------ | :-------- | :--------- | :---------- | :-------: |
| `qwen4-35b-a3b`           | 262,144   | 65,536     | text, image |    ✅     |
| `qwen3.6`                 | 262,144   | 65,536     | text, image |    ✅     |
| `gemma4`                  | 262,144   | 32,768     | text, image |    ✅     |
| `glm5.4`                  | 1,048,576 | 131,072    | text, image |    ✅     |
| `glm5.4-responses`        | 1,048,576 | 131,072    | text, image |    ✅     |
| `gpt-6.1-terra`           | 1,050,000 | 128,000    | text, image |    ✅     |
| `gpt-6.1-terra-responses` | 1,050,000 | 128,000    | text, image |    ✅     |
| `gpt-6.1-sol`             | 1,050,000 | 128,000    | text, image |    ✅     |
| `gpt-6.1-sol-responses`   | 1,050,000 | 128,000    | text, image |    ✅     |
| `gpt-6-astra`             | 1,050,000 | 128,000    | text, image |    ✅     |
| `gpt-6-astra-responses`   | 1,050,000 | 128,000    | text, image |    ✅     |
| `claude-haiku-5-5`        | 1,000,000 | 128,000    | text, image |    ✅     |
| `claude-sonnet-5-5`       | 1,000,000 | 128,000    | text, image |    ✅     |
| `claude-opus-5-5`         | 1,000,000 | 128,000    | text, image |    ✅     |
| `deepseek-v4-flash`       | 1,048,576 | 393,216*   | text, image |    ✅     |
| `mimo-v2.6-flash`         | 1,048,576 | 131,072    | text, image |    ✅     |
| `glm5.3-flash`            | 1,048,576 | 131,072    | text, image |    ✅     |
| `qwen3.8-flash`           | 1,000,000 | 131,072    | text, image |    ✅     |
| `glm5.3`                  | 1,048,576 | 131,072    | text        |    ✅     |
| `hy4-flash`               | 1,000,000 | 64,000     | text, image |    ✅     |
| `hy4`                     | 1,000,000 | 64,000     | text, image |    ✅     |
| `kimi-k3.1-pro`           | 1,048,576 | 1,048,576  | text, image |    ✅     |
| `qwen3.8-max`             | 1,000,000 | 131,072    | text, image |    ✅     |
| `qwen4-max`               | 1,000,000 | 131,000    | text, image |    ✅     |
| `deepseek-v4-pro`         | 1,048,576 | 393,216    | text        |    ✅     |

> [!NOTE]
> The **context window and max output above are the effective values**, and they are NaN's own: `GET /v1/models` publishes `max_input_tokens` / `max_output_tokens`, those numbers win over everything at runtime, and the shipped snapshot records the same values so an offline start does not disagree with the gateway (`hy4`, `hy4-flash` and `qwen3.8-flash` at 1,000,000 context; `hy4`/`hy4-flash` at 64,000 and `qwen4-max` at 131,000 max output — the docs round those to 1M/64K/131K = 1,048,576/65,536/131,072). NaN changes them without notice — `glm5.3` went 512K → 1M — which is why nothing in the package is allowed to second-guess the endpoint. `scripts/manual-overrides.ts` still carries the documented value with its citation for the models the endpoint does not describe at all (`qwen3.6`, `gemma4`, `mimo-v2.6-flash`).
>
> **One measured exception:** `mimo-v2.6-flash` advertises `context_window: 1,050,000` but enforces 2^20 = 1,048,576 — four boundary probes (2026-12-11) all answered `200` with `prompt_tokens: 1,048,570` and a truncated tail, so the shipping value is the measured clamp (`MEASURED_PINS` in `src/fetch-models.ts`). A measurement beats the endpoint; the advertised number would otherwise let pi build a request the gateway silently cuts ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)).
>
> `glm5.3` was premium-only and live-only until NaN removed tier-exclusive models on 2026-11-10; it now ships in the static catalog, **text only** (an image, audio, video or file part — or an earlier turn carrying one — answers `400`, so start a new session or switch models).
>
> `qwen4-35b-a3b` is the Qwen 4 **small** MoE (35B total, 3B active) NaN added in December 2026. It is **not** a larger model: the card bills it like `gemma4` (included in the membership, no counter; only credit-pack accounts draw credits). Its limits come from the live endpoint, so even without a catalog entry it would not fall back to the 128K/4K placeholder.
>
> **December 2026 additions** ([#99](https://github.com/gtrabanco/pi-nan-provider/issues/99)): `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`, all served by an external provider with ZDR. Their limits are the cards' and the endpoint's own numbers (`1,048,576`/`131,072` for `glm5.4`, `1,050,000`/`128,000` for the three GPT, `1,000,000`/`128,000` for the three Claude). `claude-haiku-5-5` is billed at **flash-model credits**, so it is a standard model; the other six are `credits · larger model`.
>
> **The closed GPT trio and `glm5.4` get their tools through the `/v1/responses` twins.** pi drives `/v1/chat/completions` with client-side tools. On that route `gpt-6.1-sol` and `gpt-6-astra` answer **400** to any request carrying function tools, and `gpt-6.1-terra` accepts them **only with `reasoning_effort: none`** (its 2026-12-15 live probes — the 2026-12-11 card's own condition, which the 2026-12-14 wire-only reading had superseded). So the provider keeps the unconditional drop for sol/astra and uncatalogued responses-only ids, keeps terra's `tools` when the outgoing payload's effort is `none` and drops them at every other level, and ships four `-responses` twin entries (`gpt-6.1-terra-responses`, `gpt-6.1-sol-responses`, `gpt-6-astra-responses`, `glm5.4-responses`) riding pi-ai's native `openai-responses` api — the route a real-session workaround proved against the same base URL and key ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110)). A pi session picks the transport by model id: `nan/gpt-6.1-terra` is plain chat at reasoning on (tools with `thinking: off`), while the twin runs tools with reasoning on. `NAN_MODEL_FACTS[id].toolCalling` states each case: `openai-tools-reasoning-only` on terra, `responses-only` on sol/astra, `openai-responses` on the four twins, `openai-tools` on glm5.4. One replay rule is measured and sanitized: NaN emits `status: "completed"` on `reasoning` items and rejects that field when the item is resent, so the sanitizer strips `status` from `type: "reasoning"` `input` items while preserving `encrypted_content` ([#112](https://github.com/gtrabanco/pi-nan-provider/issues/112)). The `/v1/responses` route was measured live on 2026-12-15: mid-conversation system messages are accepted in place with the prefix cache kept, usage/`cached_tokens` is reported, `prompt_cache_key`/`prompt_cache_retention`/`prompt_cache_options` are accepted, error bodies use NaN's JSON envelope, and the reasoning-only cut arrives as `response.incomplete` with `response.nan_truncation.reason: "reasoning_only_stream"` — the guard now reads that nested marker too. The reporter's real sessions remain the end-to-end evidence for tools + reasoning on all four twins ([#114](https://github.com/gtrabanco/pi-nan-provider/pull/114)).
>
> **Credit rates refreshed 2026-12-28.** NaN's Credit packs dashboard (HTML supplied 2026-12-28) moved the cache rates on nine families — `claude-haiku-5-5` 1.25 · 15.63, `claude-sonnet-5-5` 12.5 · 312.5, `claude-opus-5-5` 25 · 625, `glm5.3` 10.47, `glm5.3-flash` 1.31, `glm5.4` 14.95, `gpt-6.1-terra` 6.25 · 125, `gpt-6.1-sol` 12.5 · 125, `gpt-6-astra` 125 · 625 (cached input · cache write, credits per 1M tokens) — and the catalog pins those figures in each entry's `cost.cacheRead`/`cost.cacheWrite` and provenance note: pi-ai's cache-warming economics can weigh a refresh against a cold prompt again. Unchanged: `deepseek-v4-flash` 0.21, `deepseek-v4-pro` 2.87, `mimo-v2.6-flash` 0.14, `qwen3.8-flash` 1.08 · 10, `qwen3.8-max` 15, `qwen4-max` 3.55, `kimi-k3.1-pro` 10 · 100, `hy4` 2.1, `hy4-flash` 0.21. The membership-included trio (`gemma4`, `qwen3.6`, `qwen4-35b-a3b`) is absent from the dashboard, so its rates stay 0. The 25-id roster did not change.
>
> **NaN now publishes per-token credit rates**, and the catalog keeps them in each entry's provenance note and below rather than in `cost` (which stays `0`, see the cost note): `glm5.4` 70 · 13 · 220; `gpt-6.1-terra` 50 · 2.5 · 250; `gpt-6.1-sol` 100 · 5 · 500; `gpt-6-astra` 500 · 50 · 2,500; `claude-haiku-5-5` 5 · 0.5 · 25 (+6.25 per 1M cache write); `claude-sonnet-5-5` 100 · 5 · 500 (+125); `claude-opus-5-5` 200 · 10 · 1,000 (+250) — credits per 1M **input · cached input · output** (· cache write). A prompt over 272,000 tokens bills the whole request at the long-prompt rate on the three GPTs (2×, and 2× input / 1.5× output on `sol`/`astra`); `claude-haiku-5-5` bills 5× over 100,000 tokens. Sonnet and Opus have no long-prompt rate. The GPT prefixes cache on their own, while the Claude models cache explicitly through `cache_control` blocks — and that cache **write** is billed on its own rate.
>
> The **larger models** — `kimi-k3.1-pro`, `qwen3.8-max`, `qwen4-max`, `deepseek-v4-pro`, `hy4`, `hy4-flash`, plus `glm5.4`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `claude-sonnet-5-5` and `claude-opus-5-5` — are the ones NaN bills as "larger model" (they use credits faster). Each declares its own documented "Max answer" and reasoning behaviour. Maximum output is a ceiling, not a request: pi-ai clamps the outgoing budget to the room left in the context window (`clampMaxTokensToContext`), so a 1M-token ceiling on `kimi-k3.1-pro` never turns into an over-context `max_tokens`.
>
> `qwen3.8-max` sends the classic `max_tokens`: it carried `max_completion_tokens` from 2026-11-17 because its docs said `max_tokens` bounds only the visible answer, but a 32/32 probe (2026-12-11) showed reasoning cut at the ceiling and NaN answered on 2026-12-14 that the `visible_answer` value for this model was not measured by them and that it must be treated as `total` until they re-measure — so the override retired ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101) addendum, S16). `qwen3.8-flash` used the same interim field after NaN confirmed the behaviour on 2026-11-11 ([#34](https://github.com/gtrabanco/pi-nan-provider/issues/34)); NaN support reported the gateway fix deployed and validated on 2026-11-17, so [#36](https://github.com/gtrabanco/pi-nan-provider/issues/36) removed that override and it sends the classic `max_tokens` again (the docs page still carries the old sentence; the support-confirmed gateway behaviour wins).
>
> Every catalog model reports **cost 0**: NaN bills a credit pool (1 credit ≈ 0.026 €), not per-token USD, and `GET /v1/usage` reports credits consumed per model, not a unit price, so pi's cost estimate has nothing to report. Use `/nan-usage` for the real consumption. The per-token **credit** rates NaN publishes are recorded per model in the December 2026 note above and in each entry's provenance note instead — a prompt-length tier (the GPTs' 272,000 tokens, `claude-haiku-5-5`'s 100,000) has no field in pi's cost type, which is a second reason not to fold them into `cost`.
>
> `*` `deepseek-v4-flash` max output is **393,216, the endpoint's own number**. History: on 2026-10-02 the gateway answered `403 permission_error` for `max_tokens` above ~256k (256,000 → 200; 262,143 → 403), so the catalog pinned 32,768 ([#20](https://github.com/gtrabanco/pi-nan-provider/issues/20)). Re-measured on 2026-12-04, `max_tokens: 393216` answers HTTP 200 (`finish_reason: "stop"`), so the pin was withdrawn — it was capping the model at a fraction of what it accepts. This is exactly why the live `/v1/models` values win over the snapshot: NaN changes them without notice (the same happened to `glm5.3`, 512K → 1M). `gemma4` keeps 32,768 because the endpoint publishes no output limit for it, and the docs' 65,536 in the pi/OpenCode blocks is described there as "a client-side budget rather than a server cap".
>
> `mimo-v2.6-flash` is served by NaN; its limits and modalities come from the NaN docs (checked 2026-09-25, quotas re-checked 2026-09-29) and its note stays attached to the generated entry.
>
> `mimo-v2.5` was removed by NaN: it no longer appears in the [NaN docs](https://nan.builders/docs/models) nor in the [OpenAPI model list](https://nan.builders/openapi.json) (checked 2026-09-29), so it is out of the catalog — `mimo-v2.6-flash` replaces it (same 1,048,576 / 131,072 limits, 1.0B monthly quota). Historical `/nan-usage` consumption for `mimo-v2.5` still shows under the undocumented-models section.

---

**Decision classifier (not a chat model):** `qwen4-35b-a3b-decide` is served through pi-ai's classifier surface (`getAllModels()` / `findOfType("classifier", "nan", "qwen4-35b-a3b-decide")`), never through the chat model list. It answers structured decision questions over `POST /v1/systemone` (`{ model, state, questions }`, text plus up to 8 inline base64 images, `contextWindow: 262144`, `output_tokens: 0`) and `POST /v1/decisions` (text-only `{ model, input, questions }`); its billing is 12 credits/M input, 1.2 credits/M cached input on the decisions route and 0 output. It is not in the chat table above and never appears in `/model` ([#139](https://github.com/gtrabanco/pi-nan-provider/issues/139)).

## 🧠 Reasoning controls

**Reasoning-only and responses silent-close circuit breaker threshold.** The issue #63 breaker stops retrying deterministic reasoning-only cuts after a consecutive count, and the issue #116 extension applies the same threshold to `/v1/responses` streams that return HTTP 200 and close without a terminal event (see the note below the effort table). Tune both with the `NAN_REASONING_BREAKER_THRESHOLD` env var or its persisted counterpart in `nan-provider.json`:

| Setting                                                                                                             | Value                                     | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| :------------------------------------------------------------------------------------------------------------------ | :---------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NAN_REASONING_BREAKER_THRESHOLD` (env) · `reasoningBreakerThreshold` (persisted in `<agentDir>/nan-provider.json`) | `2` (default) · integer ≥ 1 · `0` / `off` | Consecutive cuts of one model before the turn becomes non-retryable (separate counter per failure class: reasoning-only marker vs `/v1/responses` silent close). `0` / `off` disables both breakers entirely, so every cut stays retryable. An invalid value falls back to 2. Precedence: explicit env → persisted → default. The guard applies to models registered by this provider; the `nan_truncation` marker is NaN-gateway-specific and the `/v1/responses` silent-close error is pi-ai's responses transport, so another provider's terminal messages are never rewritten. |

NaN's `reasoning_effort` parameter controls how much the model thinks before answering — but the degree of control varies by model:

| Model                                                      | Reasoning effort                                                             | How it works                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| :--------------------------------------------------------- | :--------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `glm5.3`, `glm5.3-flash`                                   | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | GLM cannot stop reasoning: the docs apply `none` as `minimal`, its shortest reasoning (a few tokens), so `thinking: "off"` sends `minimal` via the catalog's `thinkingLevelMap`. Higher values reason longer before answering. `glm5.3-flash` was measured at ~38 reasoning tokens for `minimal` (issue #16, 2026-09-27); `none` does not suppress it — it is accepted and applied as `minimal` (probed 2026-12-11). `glm5.3-flash` declares the full acceptance ladder because the endpoint publishes it with `supports_none_reasoning_effort: false` ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)); `glm5.3` stays on `minimal`..`max`                    |
| `qwen3.6`, `gemma4`                                        | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | `none`/`minimal` skip reasoning entirely; the others cap the reasoning phase at 2K / 8K / 16K / 32K tokens. `thinking: "off"` sends `reasoning_effort: "none"` automatically via the catalog's `thinkingLevelMap` — the NaN docs state — and `minimal` turns reasoning off too — so the map sends `none` for both (`minimal: "none"`, 2026-12-11 fold). The docs state that with no parameter these models reason by default (16,384-token budget), so off must be explicit                                                                                                                                                                                                     |
| `deepseek-v4-flash`                                        | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | `none` disables reasoning (0 reasoning tokens, a full answer); every other value only steers it — measured 57 reasoning tokens for `low`, 63 for omitting the parameter, 109 for `minimal` (issue #16, re-probed live 2026-10-14). `thinking: "off"` sends `reasoning_effort: "none"` via the catalog's `thinkingLevelMap` — without it the model runs away to `finish_reason: "length"` with no answer                                                                                                                                                                                                                                                                         |
| `qwen3.8-flash`                                            | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | Reasoning is on by default (`none` turns it off, the rest steer its depth). `thinking: "off"` sends `reasoning_effort: "none"`; its budget is capped with `max_tokens`, which NaN's gateway now honours (issue #36), and a hard reasoning cap is available through `thinking_budget`                                                                                                                                                                                                                                                                                                                                                                                            |
| `qwen4-max`                                                | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | `none` turns reasoning off, `minimal` to `max` steer it, and `max_tokens` bounds reasoning **plus** answer. The docs advise setting a budget: an open-ended answer can run for many minutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `mimo-v2.6-flash`                                          | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | `none` turns reasoning off; `minimal` is applied as `low` and `xhigh` as `max`, so the map sends the applied value for those two. The full ladder is declared because the endpoint publishes it ([#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)). Reasoning counts inside `max_tokens`. Measured live 2026-10-14: `none` gives 0 reasoning tokens with a full answer. Its context window is pinned at 1,048,576 rather than the endpoint's advertised 1,050,000: four boundary probes (2026-12-11) all stopped at `prompt_tokens: 1,048,570`, so the gateway clamps input at 2^20 and the advertised figure would let pi build a request the gateway truncates |
| `qwen3.8-max`                                              | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | `none` turns reasoning off. `max_tokens` bounds reasoning plus answer (NaN's 2026-12-14 answer: treat this model as `total` until they re-measure), so the catalog sends the classic field. A reasoning budget (`thinking_budget`) is not honoured on this model                                                                                                                                                                                                                                                                                                                                                                                                                |
| `qwen4-35b-a3b`                                            | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | Reasons by default; `reasoning_effort: "none"` (or `enable_thinking: false`) turns it off, so `thinking: "off"` sends `none` via the catalog's `thinkingLevelMap`, and `minimal` sends `none` too (same "turns it off" contract as qwen3.6/gemma4, 2026-12-11 fold). The docs kept it out of the effort table, but the endpoint publishes the full ladder with `supports_none_reasoning_effort: true` (checked 2026-12-11, [#101](https://github.com/gtrabanco/pi-nan-provider/issues/101)), so every level is declared. `max_tokens` caps the answer at 65,536 tokens, reasoning included                                                                                      |
| `hy4`                                                      | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | Reasons by default — the gateway applies `low` when the request names no level, and your own value always wins. `none` turns it off; `minimal` is forwarded to `low` (the only application the card documents, 2026-12-11 fold). `max_tokens` bounds reasoning plus answer                                                                                                                                                                                                                                                                                                                                                                                                      |
| `hy4-flash`                                                | `none` · `minimal` · `low` · `medium` · `high` · `xhigh` · `max`             | Reasons by default with no default level; `reasoning_effort: "none"` turns it off (it ignores `enable_thinking`). The card documents no application for `minimal`, so the alias reaches the gateway verbatim. `max_tokens` bounds reasoning plus answer, so a small one can come back empty                                                                                                                                                                                                                                                                                                                                                                                     |
| `kimi-k3.1-pro`, `deepseek-v4-pro`                         | `minimal` · `low` · `medium` · `high` · `xhigh` · `max` _(no `off` mapping)_ | The docs keep these two out of the reasoning contract and state that the `none` aliases are **not mapped** on them, so the catalog declares the steering ladder but maps no `off`: `thinking: "off"` sends no parameter and the model decides                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `glm5.4`                                                   | `low` · `high` · `max`                                                       | Reasoning cannot be turned off. The card declares exactly those three values and applies `none`/`minimal` as `low` and `medium` as `high`, so `thinking: "off"` sends `low` — the level the gateway would apply anyway — rather than a value it translates. `xhigh` is accepted and applied as `max`                                                                                                                                                                                                                                                                                                                                                                            |
| `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` | `none` · `low` · `medium` · `high` · `max`                                   | `none` turns reasoning off, which is what `thinking: "off"` sends. `minimal` is applied as `low` and `xhigh` as `max`, so `xhigh` reaches the gateway as `max`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `gpt-6.1-terra`                                            | `none` · `low` · `medium` · `high` · `xhigh`                                 | `none` turns reasoning off. `minimal` is applied as `low` and `max` as `xhigh`, so a request for `max` reaches the gateway as `xhigh`. Chat function tools are accepted **exactly at `reasoning_effort: none`** (the 2026-12-15 live probes), so they ride at `thinking: off` and drop at every other level; use `gpt-6.1-terra-responses` for tools with reasoning on ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110))                                                                                                                                                                                                                                        |
| `gpt-6.1-sol`, `gpt-6-astra`                               | `low` · `medium` · `high` · `xhigh`                                          | Reasoning cannot be turned off (`none` is applied as `low`), so `thinking: "off"` sends `low`. `max` is applied as `xhigh`. Function tools answer 400 on `/v1/chat/completions` in every mode, so in pi use the `gpt-6.1-sol-responses` / `gpt-6-astra-responses` twins for tools with reasoning ([#110](https://github.com/gtrabanco/pi-nan-provider/issues/110))                                                                                                                                                                                                                                                                                                              |

> [!NOTE]
> **Every catalog model exposes the whole ladder.** pi-ai only offers `xhigh` and `max` when a model's `thinkingLevelMap` declares them (`getSupportedThinkingLevels`; a request for either one is otherwise silently clamped to `high`), so the catalog carries map entries on all twenty-five entries (21 chat models and their four `-responses` twins) and they stay selectable. The gateway ignores a level it does not implement, so declaring one costs nothing — whereas a missing entry makes it unreachable in pi. On a model whose card says the gateway applies one level as another, the map sends the **applied** value (`glm5.4` and the two always-reasoning GPTs send `low` for `off`; the Claude trio sends `max` for `xhigh`; the GPTs send `xhigh` for `max`; all seven December models also send `low` for `minimal`, which their cards apply there), so pi never requests a translation. `kimi-k3.1-pro` and `deepseek-v4-pro` expose the ladder without an `off` mapping, because their docs state the `none` alias is not mapped on them.
> [!NOTE]  
> `maxTokens` can stop before the visible answer on some models. The measured case is `deepseek-v4-flash`: `max_tokens=512` still consumed 13,376 completion tokens, all reasoning (26x the ceiling, issue #16, 2026-09-27). `qwen3.8-max` was the other candidate — its docs say `max_tokens` bounds only the visible answer — but the 32/32 probe and NaN's 2026-12-14 answer make it `total`, so it sends the classic `max_tokens` again (issue #101 addendum). `qwen3.8-flash` was the #34 case (NaN confirmed the same behaviour on 2026-11-11); NaN support reported the gateway fix deployed and validated on 2026-11-17, so package 1.5.7 removed the interim override and it sends the classic `max_tokens` again (issue #36). Per the 2026-11-17 docs, `max_tokens` does bound reasoning plus answer on `qwen4-max` (up to 131,000), `hy4`/`hy4-flash` (up to 64,000) and `mimo-v2.6-flash`; the 2026-12-04 card says the same for `qwen4-35b-a3b` (capped at 65,536 tokens, reasoning included). Reasoning alone can still consume the whole budget and end the turn with empty content; that closure carries NaN's `reasoning_only_stream` marker; pi-ai retries it, and from the configured consecutive cut of the same model the guard stops asking for a retry and fails the turn with the fix guidance instead of spending the whole retry budget ([#21](https://github.com/gtrabanco/pi-nan-provider/issues/21), [#63](https://github.com/gtrabanco/pi-nan-provider/issues/63), [#73](https://github.com/gtrabanco/pi-nan-provider/issues/73)). The threshold defaults to 2 and is configurable via `NAN_REASONING_BREAKER_THRESHOLD` or `reasoningBreakerThreshold` in `<agentDir>/nan-provider.json` (env wins; `0`/`off` disables the breaker). The guard applies to models registered by this provider only; the `nan_truncation` marker is NaN-gateway-specific. Separately, when NaN's `/v1/responses` route answers HTTP 200 and closes the SSE stream with no `response.completed`, `response.incomplete` or `response.failed` event, pi-ai throws `OpenAI Responses stream ended before a terminal response event`; the guard keeps that error retryable for the configured consecutive count and then fails the turn non-retryable with a message naming the NaN gateway, keeping pi-ai's text intact and carrying `cf-ray`, `attempt_n`, `duration_ms` and the captured `request_id`/call id ([#116](https://github.com/gtrabanco/pi-nan-provider/issues/116)).

---

## 🚀 Development

```bash
bun install
bun run generate-models   # Regenerate fallback catalog
bun test                  # Run all tests
bun run typecheck         # Typecheck (bun check --incremental)
bun run fmt               # Format the tree (bun fmt); fmt:check only verifies
bun bench/issue-69-sanitizer-single-pass/bench.ts   # Benchmarks and differentials (see `bench/`)
```

Every measurement harness lives in `bench/<unit>/` — one directory per unit, the
same layout the issue ledgers use. They are ordinary TypeScript, so `bun run
typecheck` covers them, and none of them ships: `docs/` is documentation and
holds no runnable file.

The local pre-push gate (`.githooks/pre-push`, activated per clone with
`git config core.hooksPath .githooks`) runs the catalog regeneration, `bun test`
and `bun run typecheck` before a push and blocks it when any of them fails — a
push whose changed paths are all session-log paths skips the gate, and every
other path keeps it (issue #77). `bun test` must stay inside the ≤ 5 s suite
budget recorded in `AGENTS.md`.

Every code change must bump `package.json` in the same PR; every capability value belongs in
`scripts/manual-overrides.ts` with a provenance note — there is no other source — and
`bun run generate-models` (offline) emits the catalog from it. Never hand-edit the generated file.

_Releases follow strict semver. CI publishes automatically on merge to `main`. After an update, pi
shows this package's `CHANGELOG.md` (`pi.changelogPath`, pi 1.5.0+)._

## 🙏 Credits

The in-process admission layer ([#123](https://github.com/gtrabanco/pi-nan-provider/issues/123)) is inspired by [`Javi3Code/jai-inference`](https://github.com/Javi3Code/jai-inference) (rate-limiter-adapter R2/R5/R6/R10 + nan-proxy). Thank you for publishing the design.
