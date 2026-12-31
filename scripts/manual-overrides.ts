/**
 * MANUAL_OVERRIDES — the catalog's single source of capability data.
 *
 * `scripts/generate-models.ts` reads this table and emits
 * `scripts/models.generated.ts`; nothing else describes a NaN chat model at
 * build time. models.dev is no longer consulted (maintainer decision
 * 2026-12-04): it is updated by hand, lags days behind a NaN launch, and was
 * unavailable exactly when a new model had to ship.
 *
 * The runtime layer adds what only the live gateway can say: `GET /v1/models`
 * reports `mode`, `max_input_tokens` and `max_output_tokens`, and
 * `src/fetch-models.ts` applies them over this snapshot — so a model NaN
 * launches today gets its real limits before any package update. Everything
 * `/v1/models` does not report (modalities, reasoning, the effort ladder, the
 * max-tokens field, mid-conversation system messages) lives here.
 *
 * Provenance rules (mirrors AGENTS.md):
 * - `note` is REQUIRED and must state where the value was confirmed (URL
 *   and/or who confirmed it, plus the date) — and, when the value contradicts
 *   a public source, that source and its value, so the entry can be
 *   re-verified later.
 * - Never guess a number. There is no upstream mirror to fall back to: the
 *   generator fails when a field is missing instead of inventing one.
 *
 * An entry may also act as a pin — a value a public source already agrees
 * with, kept so an upstream change cannot silently drop a confirmed
 * capability. A pin's note must say it is a pin; never present it as a
 * divergence.
 */

export interface ManualModelOverride {
	/** Catalog model type. Omitted/`"chat"` is an ordinary chat model; `"classifier"` is a decision model excluded from every chat surface and converted by pi-provider-core's `baselineClassifierModels`. */
	type?: "chat" | "classifier";
	/** Provider input limits forwarded verbatim to the generated entry (pi-ai classifier contract). */
	inputLimits?: { images?: { maxPerRequest?: number } };
	/** Display name. */
	name?: string;
	/** Whether the model reasons (pi shows thinking levels). */
	reasoning?: boolean;
	/** pi-representable input modalities. */
	input?: ("text" | "image")[];
	/** Per-token cost (USD/Mtok; NaN is membership-quota based, so 0 unless confirmed otherwise). */
	cost?: { input: number; output: number; cacheRead: number; cacheWrite: number };
	/** Context window (tokens). */
	contextWindow?: number;
	/** Max output tokens. */
	maxTokens?: number;
	/** Reasoning effort values as declared by NaN docs. An empty array means the parameter is accepted but depth is model-managed (not adjustable by the user). */
	reasoningEffortValues?: string[];
	/**
	 * Mapping from pi-ai's user-facing thinking levels to model-specific effort
	 * strings. Only the "off" key is needed to suppress runaway reasoning.
	 * When `reasoning: "off"` maps to undefined in pi-ai, thinkingLevelMap.off
	 * supplies the effort value that NaN understands (e.g. "none" or "minimal").
	 */
	thinkingLevelMap?: Partial<Record<string, string | null>>;
	/**
	 * Compat max-tokens request field override, applied over NAN_COMPAT.
	 * The default for every NaN model is the classic `max_tokens` field
	 * (LiteLLM-confirmed); a model where `max_tokens` does not bound the
	 * reasoning phase sends `max_completion_tokens` instead. The strict-schema
	 * sanitizer renames `max_completion_tokens` back to `max_tokens` by default
	 * (NaN's published OpenAPI schema only documents `max_tokens`), so a model
	 * carrying `"max_completion_tokens"` here is also exempted from that rename
	 * at request time (SanitizerOptions.preserveMaxCompletionTokens, wired from
	 * the model's effective compat in src/provider-factory.ts).
	 */
	maxTokensField?: "max_tokens" | "max_completion_tokens";
	/**
	 * Override the streaming api the generated entry carries. Default
	 * (undefined) stays `openai-completions`; `"openai-responses"` enters the
	 * request through pi-ai's OpenAI Responses API (issue #110): the closed
	 * GPT trio and `glm5.4` only take function tools with reasoning on that
	 * route, and the `-responses` twin entries are how a pi session picks it.
	 */
	api?: "openai-completions" | "openai-responses";
	/**
	 * The model's chat function tools are accepted on `/v1/chat/completions`
	 * ONLY at `reasoning_effort: "none"` (`gpt-6.1-terra`, issue #110): the
	 * provider then drops `tools` unless the outgoing payload's own (already
	 * thinkingLevelMap-resolved) field is exactly `"none"`, instead of dropping
	 * them for every request (#101 addendum semantics stay for every other id).
	 */
	toolsRequireEffortNone?: boolean;
	/**
	 * Chat function tools are rejected by the gateway on `/v1/chat/completions`
	 * for EVERY effort (`gpt-6.1-sol`, `gpt-6-astra`, measured 2026-12-15 in
	 * issue #110): the provider drops `tools` unconditionally, and the pin keeps
	 * that drop alive when the session serves the catalog from cache and no live
	 * `/v1/models` row is loaded (issue #114).
	 */
	toolsNeverOnChat?: boolean;
	/**
	 * Base chat id of a `-responses` twin: the outgoing `/v1/responses` payload's
	 * `model` is rewritten to this id before the request leaves (issue #114).
	 * NaN's upstream only knows the base id; sending the suffixed twin id answers
	 * HTTP 403 `This API key does not have access to the requested model`.
	 */
	twinBaseId?: string;
	/**
	 * Per-model `compat.supportsMidConvoSystemMessages` pin, applied over
	 * NAN_COMPAT (issue #58). The catalog default is `true` — a mid-conversation
	 * system message is sent in place instead of being folded into the leading
	 * prompt, which is what keeps NaN's prompt cache alive — so only a model that
	 * must NOT carry the flag declares it here: `false` follows upstream (pi-ai
	 * keeps `deepseek-v4-pro` collapsed on purpose, #12658) or records a model
	 * that was never probed (no measurement, no claim).
	 */
	midConvoSystemMessages?: boolean;
	/**
	 * Join `midConvoSystemMessages` (issue #58) with its tools half (#58-bis):
	 * pi-ai only keeps tool definitions/replays in place mid-conversation when
	 * BOTH flags are true. Measured live 2026-12-22 (owner-approved battery):
	 * a transcript where tools first appear after tool-free turns answered 200
	 * with the model emitting tool_calls, and the tool_call+tool-result replay
	 * kept its prefix cache (deepseek-v4-flash 1024, qwen4-35b-a3b 1280 cached
	 * tokens). Absent stays OFF (unmeasured), same policy as the system flag.
	 */
	midConvoToolAdditions?: boolean;
	/**
	 * Per-model addition to the shared NAN_COMPAT (the cache family):
	 * `cacheControlFormat`, `supportsLongCacheRetention`, `promptCacheKeyMode`.
	 * Only the Claude 5.5 trio carries it — their rows document `cache_control`
	 * caching on /chat/completions (verified live 2026-12-22: the gateway
	 * accepts the block on system/user/tool and reports cached_tokens).
	 */
	cacheCompat?: {
		cacheControlFormat?: "anthropic";
		supportsLongCacheRetention?: boolean;
		promptCacheKeyMode?: "auto" | "disabled" | "enabled";
	};
	/**
	 * Prompt-cache lifetimes per retention tier in seconds, emitted to the
	 * generated entry verbatim (`GeneratedModelEntry.promptCache`). Only for
	 * models whose cache behavior the catalog documents (see that field's doc).
	 */
	promptCache?: { short: number; long?: number };
	/** Required provenance note; emitted verbatim onto the generated entry. */
	note: string;
}

/**
 * Reasoning effort values are NOT a separate table: every model declares its own
 * `reasoningEffortValues` (and `thinkingLevelMap`) inside MANUAL_OVERRIDES below,
 * next to the provenance note that justifies the list. models.dev exposes no
 * `reasoning_effort_values` field — only `reasoning_options` — so these lists
 * are hand-maintained from https://nan.builders/docs/models#controlling-reasoning.
 *
 * One source only: `scripts/generate-models.ts` reads them from the override and
 * has no fallback map of its own.
 *
 * A model with `reasoningEffortValues: []` accepts the parameter but manages its
 * own reasoning depth — it is never an error to send a value. `thinkingLevelMap.off`
 * is the load-bearing field: pi maps `reasoning: "off"` to `reasoningEffort:
 * undefined`, and pi-ai only emits `reasoning_effort` when that map supplies a
 * value. The effort list itself is catalog documentation (pi and pi-ai do not
 * read it; checked against pi-ai/pi 1.5.1).
 *
 * `xhigh` and `max` need an entry of their own. pi-ai treats both as OPT-IN:
 * `getSupportedThinkingLevels()` only lists them when the map carries a non-null
 * entry (pi-ai 1.5.1 `dist/models.js`, and its README: "`xhigh` and `max` are
 * opt-in and require a non-null map entry"). Without it pi clamps a requested
 * `max` down to `high` and the gateway never sees it, even though NaN accepts it.
 * So every model whose docs declare a ladder up to `max` carries the identity
 * entries `{ xhigh: "xhigh", max: "max" }`: the strings are what pi-ai would
 * send anyway, so the map only widens what pi offers. Models whose docs document
 * nothing but `none` plus a default (`hy4`, `hy4-flash`, `qwen3.8-max`) and the
 * two outside the reasoning contract (`kimi-k3.1-pro`, `deepseek-v4-pro`) keep
 * `off` alone and stay at `off`…`high`.
 *
 * The December 2026 entries add a third shape: a model whose gateway APPLIES one
 * level as another maps the requested level to the applied value instead of the
 * identity. `glm5.4` and the two always-reasoning GPTs map `off` to the level
 * the gateway substitutes for `none` (`low`), the Claude trio maps `xhigh` to
 * `max`, and terra maps `max` to `xhigh`. The same rule covers `minimal` on
 * every one of them: their cards say it is applied as `low`, so the map sends
 * `low`. The map stays a projection of the model's real behaviour, so pi never
 * sends a value the card says is translated.
 */

/**
 * Provenance for the manual-only mimo-v2.6-flash entry, shared by
 * MODEL_DETAIL_NOTES (generator) and DETAILED_MODELS (tests) so both
 * sides assert the exact same string.
 */
const MIMO_DETAIL_NOTE =
	"omnimodal model (text, image, audio input) served by NaN; limits and modalities from https://nan.builders/docs/models#mimo-v2-6-flash (checked 2026-09-25, quotas re-checked 2026-09-29): 1,048,576 context / 131,072 max output / 1.0B monthly quota per member. Tool calling: yes. Streaming: yes. Input modalities (pi-representable): text, image (audio not representable in pi's Model type).";

/**
 * Reasoning defaults.
 *
 * NaN documents one ladder (https://nan.builders/docs/models#controlling-reasoning)
 * and every chat model inside the contract accepts it, so the catalog declares
 * the whole ladder instead of a per-model subset: a level the gateway ignores
 * costs nothing, while a level missing from `thinkingLevelMap` cannot be
 * selected in pi at all (`xhigh`/`max` are opt-in through the map).
 *
 * `off` stays per model because it is the one level with a measured failure
 * mode: GLM cannot stop reasoning (`none` yields MORE reasoning tokens than
 * `minimal`, issue #16), and the two models the docs keep outside the contract
 * do not map `none` at all.
 */
/**
 * Provenance sentence for the limits the gateway reports about itself.
 * The live `/v1/models` numbers win at runtime, so the snapshot records them
 * too: an offline start must not disagree with what the gateway enforces.
 */
const LIVE_LIMITS_NOTE =
	" The live GET https://api.nan.builders/v1/models (checked 2026-12-04) reports the gateway's own numbers, and the catalog keeps them so the offline snapshot matches the gateway exactly:";

const FULL_EFFORT_LADDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
const FULL_THINKING_MAP = { off: "none", xhigh: "xhigh", max: "max" };
const STEERING_EFFORT_LADDER = ["minimal", "low", "medium", "high", "xhigh", "max"];
const STEERING_THINKING_MAP = { xhigh: "xhigh", max: "max" };

/**
 * The issue #59 closure record: every id this catalog serves was probed live on
 * 2026-12-11 with the issue #58 §2 battery (reduced size, then the growth §3
 * requires when a backend reports no cache at ~470 tokens). Cited on the ids
 * that were already ON before that run, so their provenance names all three
 * sources — the #58 probe, this one and upstream.
 */
const MID_CONVO_PROBE_2026_12_11 =
	"supportsMidConvoSystemMessages true: re-verified live on 2026-12-11 (issue #59, the issue #58 §2 battery; reduced size, with the growth §3 requires where the backend reported no cache at ~470 tokens) — the IN-PLACE shape answered 200 and was never worse than the collapsed form on this model, which is the acceptance criterion for a kept ON value.";

/**
 * NaN's larger models (the NaN docs' own label). Four of them entered the
 * catalog on 2026-11-10 as "external, undocumented" — ZDR models served
 * through external providers — and `qwen4-max`/`hy4-flash` are newer still.
 *
 * https://nan.builders/docs/models now documents every one of them (checked
 * 2026-11-17): context, "Max answer", input modalities and reasoning behaviour.
 * models.dev provider `nan` lists the four from 2026-11-10 but neither
 * `qwen4-max` nor `hy4-flash`, so the whole block keeps its entries: they are
 * what makes these values survive a models.dev refresh, and the manual-only
 * detail keeps the two undocumented ids in the catalog even though models.dev
 * has no row for them at all.
 *
 * Values and their sources (docs win; models.dev first-party vendor entries
 * only break ties the docs leave open — the 1M = 1,048,576 vs 1,000,000 one):
 * - qwen4-max: 1M context (vendor 1,000,000), "Max answer 131K", text+image,
 *   `reasoning_effort` none…max with `none` off, `max_tokens` bounds the total.
 * - hy4-flash: 1M context, "Max answer 64K", text+image, reasons by default with
 *   no default level, `none` turns it off, `max_tokens` bounds the total.
 * - hy4: 1M context, "Max answer 64K", text+image, default level `low`,
 *   aliases mapped.
 * - qwen3.8-max: 1M context (vendor 1,000,000), "Max answer 131K", text+image,
 *   `none` off, and `max_completion_tokens` caps the total while `max_tokens`
 *   bounds only the visible answer (issue #34's quota failure mode).
 * - kimi-k3.1-pro: 1M context, "Max answer 1M", text+image, reasoning model
 *   with no documented level contract and aliases NOT mapped.
 * - deepseek-v4-pro: 1M context, "Max answer 393K", text only, same caveat.
 * - cost 0: maintainer decision (NaN bills credits, not per-token USD).
 */
const LARGER_MODEL_NOTE_SUFFIX = " Cost 0 per maintainer decision (NaN bills credits, not per-token USD).";

const LARGER_MODELS: Record<string, ManualModelOverride> = {
	"qwen4-max": {
		name: "Qwen4 Max",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 3.55, cacheWrite: 0 },
		contextWindow: 1_000_000,
		maxTokens: 131_000,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { ...FULL_THINKING_MAP },
		midConvoToolAdditions: true,
		note:
			"Qwen4 Max, Alibaba's Qwen 4 flagship, documented in https://nan.builders/docs/models (checked 2026-11-17) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-11-17); models.dev provider nan does not list it." +
			LIVE_LIMITS_NOTE +
			" 1,000,000 context / 131,000 max output, which is what the gateway enforces (the card's '131K' is that same ceiling, written rounded). contextWindow 1,000,000: the card says '1M token context' and both first-party vendor entries on models.dev (vercel/alibaba/qwen4-max and openrouter/qwen/qwen4-max) say 1,000,000 — the smaller of that and NaN's 1M = 1,048,576 convention (https://nan.builders/docs/pi), the same rule qwen3.8-max follows. maxTokens 131,000: the card says 'Max answer 131K tokens' and the reasoning section says 'max_tokens bounds the total, reasoning plus answer, up to 131,000' — the gateway's own number, which the live endpoint reports, so no rounding is applied in either direction. input text+image and reasoning true per the card. Reasoning: the card says 'reasoning_effort: none turns it off · minimal to max', and the reasoning section repeats that none turns it off on this model, so reasoningEffortValues declares the documented ladder and thinkingLevelMap { off: 'none' } supplies the off switch when pi maps reasoning:'off' to undefined." +
			" credit rates (cached input 3.55/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-qwen4-max row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			" supportsMidConvoToolAdditions true (#58-bis, owner-approved live probe 2026-12-22): with a tool-free opening turn answered 200, the follow-up turn carrying first tool definitions answered 200 and the model emitted tool_calls, and the earlier tool_call+tool-result replay kept its prefix cache (deepseek-v4-flash 1024/1359 cached, qwen4-35b-a3b 1280/1631) — pi-ai keeps tool additions in place mid-conversation when BOTH supportsMidConvoSystemMessages and this flag are true." +
			LARGER_MODEL_NOTE_SUFFIX +
			MID_CONVO_PROBE_2026_12_11,
	},
	"hy4-flash": {
		name: "Hy4 Flash",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 0.21, cacheWrite: 0 },
		contextWindow: 1_000_000,
		maxTokens: 64_000,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { ...FULL_THINKING_MAP },
		midConvoSystemMessages: true,
		note:
			"Hy4 Flash, Tencent's fast Hunyuan 4, documented in https://nan.builders/docs/models (checked 2026-11-17) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-11-17); models.dev provider nan does not list it." +
			LIVE_LIMITS_NOTE +
			" 1,000,000 context / 64,000 max output; the card's '1M / 64K' rounds up to 1,048,576 / 65,536, which is what the docs state. contextWindow 1,048,576: the card says '1M token context' and NaN's 1M convention is 1,048,576 (https://nan.builders/docs/pi), which the first-party models.dev entry openrouter/tencent/hy4-flash also reports. maxTokens 65,536: the card says 'Max answer 64K tokens' (64K = 65,536), and its reasoning section says 'max_tokens bounds reasoning plus answer, up to 64,000', so the classic max_tokens field stays. input text+image and reasoning true per the card ('Tool calling and reasoning'). Reasoning: the docs describe this model as 'reasons by default, with no default level applied ... To turn reasoning off send reasoning_effort: none; the model ignores enable_thinking on its own'. The catalog declares the full documented ladder and `off` maps to 'none'; a level the gateway ignores is harmless, while a missing map entry would make it unselectable in pi. supportsMidConvoSystemMessages true: probed live on 2026-12-11 with the issue #58 §2 battery (4 calls, ~1,150–1,510 prompt tokens, max_tokens 16, deterministic ~170-word system head): warm1 and warm2 answered 200, and the IN-PLACE shape (system B kept mid-conversation) answered 200 with 1,024 cached prompt tokens on a 1,507-token prompt against COLLAPSE's 0 — accepted, and never worse than the collapsed form, so the catalog keeps the ON default instead of the pre-adoption collapse." +
			" credit rates (cached input 0.21/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-hy4-flash row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			LARGER_MODEL_NOTE_SUFFIX,
	},
	"kimi-k3.1-pro": {
		name: "Kimi K3.1 Pro",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 10, cacheWrite: 100 },
		contextWindow: 1_048_576,
		maxTokens: 1_048_576,
		reasoningEffortValues: [...STEERING_EFFORT_LADDER],
		thinkingLevelMap: { ...STEERING_THINKING_MAP },
		note:
			"Kimi K3.1 Pro, documented in https://nan.builders/docs/models (checked 2026-11-17; models.dev provider nan lists it since 2026-11-10). contextWindow 1,048,576 ('1M token context') and maxTokens 1,048,576 ('Max answer 1M tokens', which models.dev nan reports as limit.output) — pi-ai clamps the outgoing budget with clampMaxTokensToContext, so declaring the documented maximum never sends an over-context max_tokens. input text+image per the card. Reasoning: the card only says 'Reasoning model', and the docs keep this model out of the effort contract while stating that the `none` aliases are NOT mapped on it, so the catalog declares the steering ladder (minimal..max) so pi can select a level, but no `off` entry: `thinking: off` sends no reasoning_effort and the model's own behaviour decides, which is what its docs describe." +
			" credit rates (cached input 10/Mtok, cache write 100/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-kimi-k3.1-pro row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			LARGER_MODEL_NOTE_SUFFIX +
			MID_CONVO_PROBE_2026_12_11,
	},
	"qwen3.8-max": {
		name: "Qwen3.8 Max",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 15, cacheWrite: 0 },
		contextWindow: 1_000_000,
		maxTokens: 131_072,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { ...FULL_THINKING_MAP },
		note:
			"Qwen3.8 Max, documented in https://nan.builders/docs/models (checked 2026-11-17; models.dev provider nan lists it since 2026-11-10). contextWindow 1,000,000: the card says '1M token context' and the first-party vendor value on models.dev provider alibaba (qwen3.8-max) is 1,000,000 — the smaller of that and NaN's 1M = 1,048,576 convention (https://nan.builders/docs/pi). maxTokens 131,072: the card says 'Max answer 131K tokens'. maxTokensField: the classic max_tokens field, no override. This entry carried max_completion_tokens from 2026-11-17 on the card's 'max_tokens only bounds the visible answer' sentence; a 32/32 probe (2026-12-11) showed reasoning cut at the ceiling, and NaN support confirmed on 2026-12-14 that their visible_answer value for this model was NOT measured by them and that it should be treated as total until they re-measure (issue #73, item 4; issue #101 S16). The sanitizer's per-model exemption remains for a models.json opt-in, but no catalog entry uses it. input text+image per the card. Reasoning: the docs say 'none turns it off' for this model, so reasoningEffortValues declares 'none' and thinkingLevelMap { off: 'none' } sends it when pi maps reasoning:'off' to undefined." +
			" credit rates (cached input 15/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-qwen3.8-max row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			LARGER_MODEL_NOTE_SUFFIX +
			MID_CONVO_PROBE_2026_12_11,
	},
	"deepseek-v4-pro": {
		name: "DeepSeek V4-Pro (0813 version)",
		input: ["text"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 2.87, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 393_216,
		reasoningEffortValues: [...STEERING_EFFORT_LADDER],
		thinkingLevelMap: { ...STEERING_THINKING_MAP },
		note:
			"DeepSeek V4-Pro (0813 version), documented in https://nan.builders/docs/models (checked 2026-11-17; models.dev provider nan lists it since 2026-11-10). contextWindow 1,048,576 ('1M token context'). maxTokens 393,216: the card says 'Max answer 393K tokens', the same 393,216 the docs clamp deepseek-v4-flash to; models.dev nan reports 384,000, so the docs value wins (maintainer instruction: docs are the source of truth). input text only per the card ('text generation & chat · reasoning'). Reasoning: the card only says 'Reasoning model', and the docs state the `none` aliases are NOT mapped on this model, so the steering ladder is declared (minimal..max) but no `off` entry: `thinking: off` sends no reasoning_effort and the model decides. supportsMidConvoSystemMessages false: upstream pi-ai 1.8.0 keeps `chat:deepseek-v4-pro` out of the flag on purpose while its sibling `chat:deepseek-flash` declares it true (#12658, 'gets one merged leading prompt'), so this model follows upstream instead of the catalog default (issue #58)." +
			" credit rates (cached input 2.87/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-deepseek-v4-pro row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			LARGER_MODEL_NOTE_SUFFIX,
		midConvoSystemMessages: false,
	},
	hy4: {
		name: "Hy4",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 2.1, cacheWrite: 0 },
		contextWindow: 1_000_000,
		maxTokens: 64_000,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "xhigh", max: "max" },
		midConvoSystemMessages: true,
		note:
			"Hy4, Tencent's Hunyuan 4, documented in https://nan.builders/docs/models (checked 2026-11-17; models.dev provider nan lists it since 2026-11-10)." +
			LIVE_LIMITS_NOTE +
			" 1,000,000 context / 64,000 max output; the card's '1M / 64K' rounds up to 1,048,576 / 65,536. contextWindow 1,048,576 ('1M token context'). maxTokens 65,536: the card says 'Max answer 64K tokens' and models.dev provider nan reports the same 65,536, so it is no longer the flat 32,768 default. input text+image, reasoning true. Reasoning: the card says 'Reasons by default; if you send no reasoning_effort (nor an alias) we apply low, and your own value always wins', and the aliases ARE mapped on this model, so `off` maps to 'none' ('To turn reasoning off, send none ... it works on every model except GLM') and the full ladder is declared. The `minimal` entry forwards to the card's documented application `low` — the level the gateway applies when nothing (nor an alias) is sent — per the resolution rule pi reads every level through (issue #99 advisory A1; the #99 receipt records the same reading). supportsMidConvoSystemMessages true: probed live on 2026-12-11 with the issue #58 §2 battery (4 calls, max_tokens 16, deterministic ~170-word system head): warm1 and warm2 answered 200, and the IN-PLACE shape answered 200 with 1,408 cached prompt tokens on a 1,507-token prompt — identical to COLLAPSE's 1,408 — so it is accepted and never worse than the collapsed form. The `off` map is measured too: with `reasoning_effort: none` the same short prompt returned 0 reasoning tokens (completion 2) against 45 for `minimal` and 48 with the parameter omitted (probed 2026-12-11, ~130 tokens), so the endpoint's absent `supports_none_reasoning_effort` is silence, not a negative — `none` really turns reasoning off on this model." +
			" credit rates (cached input 2.1/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-hy4 row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			LARGER_MODEL_NOTE_SUFFIX,
	},
};

const LARGER_MODEL_DETAIL =
	"NaN larger model documented in https://nan.builders/docs/models (checked 2026-11-17) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-11-17), but absent from models.dev provider nan";

/**
 * qwen4-35b-a3b — the Qwen 4 small MoE, the model NaN added in December 2026.
 * It is NOT one of the "larger models": the docs bill it like gemma4 (included
 * in the membership; only credit-pack accounts draw credits), so it gets its
 * own entry instead of joining LARGER_MODELS. models.dev provider nan does not
 * list it, so it needs a manual-only entry until it does.
 */
const QWEN4_35B_A3B_DETAIL =
	"NaN chat model documented in https://nan.builders/docs/models#qwen4-35b-a3b (checked 2026-12-04) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-12-04), but absent from models.dev provider nan";

const QWEN4_35B_A3B: ManualModelOverride = {
	name: "Qwen4 35B A3B",
	input: ["text", "image"],
	reasoning: true,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 262_144,
	maxTokens: 65_536,
	reasoningEffortValues: [...FULL_EFFORT_LADDER],
	thinkingLevelMap: { off: "none", minimal: "none", xhigh: "xhigh", max: "max" },
	midConvoToolAdditions: true,
	note:
		"Qwen4 35B A3B (the Qwen 4 small MoE: 35B total, 3B active per token), documented in https://nan.builders/docs/models#qwen4-35b-a3b (checked 2026-12-04) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-12-04); models.dev provider nan does not list it, so it enters as a manual-only entry. " +
		"contextWindow 262,144: the card's Context row says '262K tokens' and its modalities row repeats '262K token context'; the third-party models.dev row nano-gpt qwen/qwen4-35b-a3b reports 262,144 for the same open-weight model, while the vercel/kilo rows claiming 1M describe other deployments and are not used. " +
		"maxTokens 65,536: the card says 'Max answer 65,536 tokens', the reasoning section says 'The answer is capped at 65,536 tokens, reasoning included', and the output-budget section adds that a budget above the maximum is lowered to 65536 on this model — so the classic max_tokens field bounds the total and no max_completion_tokens override is needed. " +
		"input text+image per the card ('Vision (image input)'). reasoning true and thinkingLevelMap { off: 'none', minimal: 'none' }: the card says 'Reasons by default (reasoning_effort: none turns it off)' and the reasoning section repeats 'To turn reasoning off, send reasoning_effort: none (or enable_thinking: false)', so `thinking: off` reaches the gateway as reasoning_effort 'none'. The `minimal` entry follows the qwen3.6/gemma4 contract row ('minimal turns it off too') — the same Qwen 4 reasoning family — carried into the map pi reads for every level (issue #99 advisory A1's resolution rule), so a `minimal` request reaches the gateway as `none` instead of the literal alias. reasoningEffortValues declares the full ladder because the live GET https://api.nan.builders/v1/models (checked 2026-12-11) publishes exactly it for this model (none, minimal, low, medium, high, xhigh, max) with `supports_none_reasoning_effort: true`; the card's 'not in the table below yet' note only means the docs had not caught up. " +
		"Billing: the card's Billing row reads 'no counter · credits on packs only' and it is 'included in your membership like gemma4', so it is billed like the standard models, not as a larger model. " +
		"supportsMidConvoSystemMessages stays on the catalog default true: probed live on 2026-12-04 with the issue #58 §2 battery (4 calls on a ~3k-char head and 4 on a ~90k-char head) — the IN-PLACE shape answered 200 with cached prompt tokens 512/624 (small) and 17,152/17,318 (large) against COLLAPSE's 256/624 and 17,152/17,318, so it is accepted and never worse than the collapsed form." +
		" supportsMidConvoToolAdditions true (#58-bis, owner-approved live probe 2026-12-22): with a tool-free opening turn answered 200, the follow-up turn carrying first tool definitions answered 200 and the model emitted tool_calls, and the earlier tool_call+tool-result replay kept its prefix cache (deepseek-v4-flash 1024/1359 cached, qwen4-35b-a3b 1280/1631) — pi-ai keeps tool additions in place mid-conversation when BOTH supportsMidConvoSystemMessages and this flag are true." +
		LARGER_MODEL_NOTE_SUFFIX,
};

/**
 * The seven models NaN published in December 2026 — `glm5.4`, the three GPT 6.x
 * and the three Claude 5.5 — served through an external provider with ZDR.
 *
 * They are not "larger models" as a block: the cards bill `claude-haiku-5-5` at
 * flash-model credits (like `hy4-flash`) while the other six are
 * `credits · larger model`, so they get their own block and keep that split in
 * `scripts/model-facts.ts`. models.dev provider `nan` lists none of them, so
 * every one needs a manual-only entry.
 *
 * Two behaviours are encoded here that the older entries never had to express:
 * - A model that cannot stop reasoning maps `off` to the level the gateway
 *   applies (`glm5.4` → `low`, `gpt-6.1-sol`/`gpt-6-astra` → `low`), the GLM
 *   precedent `glm5.3` set with `off: "minimal"`.
 * - A model whose gateway applies one level as another maps that level to the
 *   applied value (`xhigh` → `max` on the Claude trio; `max` → `xhigh` on the
 *   GPTs), so pi never sends a value the card says is translated.
 */
const SEVEN_NEW_MODEL_NOTE_PREFIX =
	"listed by the live GET https://api.nan.builders/v1/models (checked 2026-12-11) with mode chat and its own context/output ceilings, and documented in https://nan.builders/docs/models (checked 2026-12-11); models.dev provider nan does not list it, so it enters as a manual-only entry. ";

/**
 * The three GPT models share their reasoning contract (`none`/`minimal` → low,
 * `max` → `xhigh`) and the 272,000-token long-prompt boundary; only the ability
 * to turn reasoning off and the tool surface differ.
 */
const GPT_LONG_PROMPT_NOTE = " A prompt over 272,000 tokens bills the whole request at the long-prompt rate";

const SEVEN_NEW_MODELS: Record<string, ManualModelOverride> = {
	"glm5.4": {
		name: "GLM 5.4",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 14.95, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 131_072,
		reasoningEffortValues: ["low", "high", "max"],
		thinkingLevelMap: { off: "low", minimal: "low", xhigh: "xhigh", max: "max" },
		midConvoSystemMessages: true,
		note:
			"GLM 5.4 (full): the newest open-weights GLM, the successor of glm5.3, for coding agents and long-horizon tasks; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,048,576 and maxTokens 131,072: the card says '1M token context (1,048,576 tokens), answers up to 131,072 tokens', and the endpoint reports the same pair. " +
			"input text+image per the card ('Vision (image input)'). " +
			"Reasoning: the card says 'Always reasons (reasoning_effort: low, high, max; none and minimal are applied as low, medium as high, xhigh as max)', so reasoningEffortValues declares exactly those three documented values and thinkingLevelMap maps `off` to 'low' — the level the gateway applies instead of refusing the request — with identity entries for xhigh and max so pi offers them (pi-ai only lists a level a non-null map entry names). `minimal` is mapped to 'low' for the same reason `off` is: the card applies it there. " +
			"Structured output: json_object and json_schema per the card. Tool calling: function calling with the client's own tools. " +
			"Billing: the card's Billing row reads 'credits · larger model' and prices it at 70 credits per 1M input tokens, 13 per 1M cached input, 220 per 1M output. cost stays 0 per the 2026-11-17 credit-pool decision (NaN bills credits, not per-token USD); read the rates from this note. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~460-token (the scale retry was not needed) scale §3 requires when a backend reports no cache at ~470 tokens: COLLAPSE answered 200 with 0 cached prompt tokens on a 459-token prompt against IN-PLACE's 448 — a clean gain. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 14.95/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-glm5.4 row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"gpt-6.1-terra": {
		name: "GPT 6.1 Terra",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 6.25, cacheWrite: 62.5 },
		contextWindow: 1_050_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["none", "low", "medium", "high", "xhigh"],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "xhigh", max: "xhigh" },
		midConvoSystemMessages: true,
		toolsRequireEffortNone: true,
		note:
			"GPT 6.1 Terra, the lightest of OpenAI's GPT 6.1 models, for agents and coding; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,050,000 and maxTokens 128,000: the card says '1M token context (1,050,000 tokens), answers up to 128,000 tokens', and the endpoint reports the same pair. " +
			"input text+image per the card ('Vision (image input)'). " +
			"Reasoning: 'Reasoning control (reasoning_effort: none turns it off · low to xhigh; minimal is applied as low, max as xhigh)', so reasoningEffortValues declares none/low/medium/high/xhigh and thinkingLevelMap maps `off` to 'none' — this model really can stop reasoning — `minimal` to 'low' (the card's own application of it), and `max` to 'xhigh', the value the card says the gateway applies. " +
			"Tools: the card says function tools work on /v1/chat/completions ONLY with reasoning_effort none ('with reasoning on, call tools on /v1/responses'), and the reporter's 2026-12-15 live probes re-measured exactly that — 200 with finish_reason tool_calls at none (streaming included), HTTP 400 at low/medium/high/xhigh (issue #110). The 2026-12-14 wire row lists only /v1/responses in function_calling_endpoints, which the #101 addenda turned into an unconditional drop; toolsRequireEffortNone restores the card's condition: tools ride when the payload's resolved effort is none, drop otherwise. With reasoning on use the gpt-6.1-terra-responses twin. Recorded as toolCalling 'openai-tools-reasoning-only' in scripts/model-facts.ts. " +
			"Structured output: json_schema, and json_object when the prompt mentions JSON. " +
			"Billing: 'credits · larger model', 50 credits per 1M input tokens, 2.5 per 1M cached input, 250 per 1M output." +
			GPT_LONG_PROMPT_NOTE +
			" (2x: 100 / 5 / 500). Cost stays 0 per the 2026-11-17 credit-pool decision: NaN bills credits, not per-token USD, and this per-model prompt-length tier is not expressible in pi's flat cost. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~5.6k scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens both arms reported 0, and at ~5.6k COLLAPSE reported 0 against IN-PLACE's 5,619 cached prompt tokens — a large gain, the deepseek-v4-flash pattern. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 6.25/Mtok, cache write 62.5/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-gpt-6.1-terra row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"gpt-6.1-sol": {
		name: "GPT 6.1 Sol",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 12.5, cacheWrite: 125 },
		contextWindow: 1_050_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["low", "medium", "high", "xhigh"],
		thinkingLevelMap: { off: "low", minimal: "low", xhigh: "xhigh", max: "xhigh" },
		midConvoSystemMessages: true,
		toolsNeverOnChat: true,
		note:
			"GPT 6.1 Sol, OpenAI's GPT 6.1 for hard reasoning, agents and coding; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,050,000 and maxTokens 128,000, the pair the card and the endpoint both state. " +
			"input text+image per the card. " +
			"Reasoning: 'Always reasons (reasoning_effort: low to xhigh; none and minimal are applied as low, max as xhigh)', so reasoningEffortValues declares low/medium/high/xhigh — no 'none', because the gateway never stops reasoning — and thinkingLevelMap maps `off` to 'low' (the level the gateway applies instead of refusing), `minimal` to 'low' (the same application) and `max` to 'xhigh'. " +
			"Tools: 'Function and custom tools, on /v1/responses only: on /v1/chat/completions a request with function tools answers 400' — pi only speaks /v1/chat/completions, so this model is a plain-chat model in pi (start it with --no-tools); recorded as toolCalling 'responses-only' in scripts/model-facts.ts. " +
			"Structured output: json_schema, and json_object when the prompt mentions JSON. " +
			"Billing: 'credits · larger model', 100 credits per 1M input tokens, 5 per 1M cached input, 500 per 1M output." +
			GPT_LONG_PROMPT_NOTE +
			" (200 / 10 / 750). Cost stays 0 per the 2026-11-17 credit-pool decision. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~5.6k scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens both arms reported 0, and at ~5.6k COLLAPSE reported 0 against IN-PLACE's 5,619 cached prompt tokens — a large gain. Only the mid-conversation system leg applies: this model answers 400 to client function tools on /v1/chat/completions. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 12.5/Mtok, cache write 125/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-gpt-6.1-sol row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"gpt-6-astra": {
		name: "GPT 6 Astra",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 125, cacheWrite: 625 },
		contextWindow: 1_050_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["low", "medium", "high", "xhigh"],
		thinkingLevelMap: { off: "low", minimal: "low", xhigh: "xhigh", max: "xhigh" },
		midConvoSystemMessages: true,
		toolsNeverOnChat: true,
		note:
			"GPT 6 Astra, OpenAI's largest GPT 6 model, for the hardest reasoning tasks and the model that draws the most credits per token of any on NaN; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,050,000 and maxTokens 128,000, the pair the card and the endpoint both state. " +
			"input text+image per the card. " +
			"Reasoning: identical to gpt-6.1-sol — 'Always reasons (reasoning_effort: low to xhigh; none and minimal are applied as low, max as xhigh)' — so the ladder is low/medium/high/xhigh and thinkingLevelMap maps `off` and `minimal` to 'low' and `max` to 'xhigh'. " +
			"Tools: identical restriction to gpt-6.1-sol — function tools only on /v1/responses, and on /v1/chat/completions a request with function tools answers 400 — so it is a plain-chat model in pi (--no-tools); recorded as toolCalling 'responses-only'. " +
			"Structured output: json_schema, and json_object when the prompt mentions JSON. " +
			"Billing: 500 credits per 1M input tokens, 50 per 1M cached input, 2,500 per 1M output, and the card labels it 'credits · larger model'." +
			GPT_LONG_PROMPT_NOTE +
			" (1,000 / 100 / 3,750). Cost stays 0 per the 2026-11-17 credit-pool decision. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~5.6k scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens and at ~5.6k every arm reported 0 cached prompt tokens, warm-up included, so this model's route does not report the cache metric at either size: acceptance is measured (IN-PLACE 200), the cache delta is unmeasured rather than neutral. Only the mid-conversation system leg applies: this model answers 400 to client function tools on /v1/chat/completions. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 125/Mtok, cache write 625/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-gpt-6-astra row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"claude-haiku-5-5": {
		name: "Claude Haiku 5.5",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 1.25, cacheWrite: 15.63 },
		contextWindow: 1_000_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["none", "low", "medium", "high", "max"],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "max", max: "max" },
		midConvoSystemMessages: true,
		cacheCompat: {
			cacheControlFormat: "anthropic",
			supportsLongCacheRetention: true,
			promptCacheKeyMode: "enabled",
		},
		promptCache: { short: 300, long: 3600 },
		note:
			"Claude Haiku 5.5, Anthropic's fast Claude model; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,000,000 and maxTokens 128,000: the card says '1M token context, answers up to 128,000 tokens', and the endpoint reports the same pair. Unlike the six larger models in this block, its Billing row reads 'credits' and it is billed 'at flash-model credits', so scripts/model-facts.ts records billingClass credit-standard. " +
			"input text+image per the card. " +
			"Reasoning: 'Reasoning control (reasoning_effort: none turns it off · low, medium, high, max; minimal is applied as low, xhigh as max)', so reasoningEffortValues declares none/low/medium/high/max and thinkingLevelMap maps `off` to 'none', `minimal` to 'low' (the card's own application of it), `xhigh` to 'max' (the value the card says the gateway applies) and `max` to 'max'. " +
			"Tools: 'Tool calling with your own (client-side) tools. Server tools (web_fetch, code_execution, MCP and the like) answer 400', which is exactly pi's model. " +
			"Structured output: the 2026-12-11 card said json_schema with json_object unenforced, but the 2026-12-14 wire publishes `supports_response_schema: false` and `supports_json_object: false` for the trio, so the minimal output is text (issue #101 addendum, D-101-15). " +
			"Caching: 'Prompt caching with cache_control content blocks (5-minute default, or ttl 1h)', and the write is billed on its own rate — the cacheWrite field pi's cost type carries but this catalog never filled. " +
			"Billing: 5 credits per 1M input tokens, 0.5 per 1M cache reads, 25 per 1M output, 6.25 credits per 1M written to the 5-minute cache (10 for the 1-hour cache). A prompt over 100,000 tokens (cached and cache-write tokens included) bills the whole request at 5x those rates: 25 / 2.5 / 125, cache writes 31.25 (50 for 1 hour). Cost stays 0 per the 2026-11-17 credit-pool decision; read the rates from this note. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~7.3k with explicit `cache_control` scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens both arms reported 0, and at ~7.3k COLLAPSE reported 0 against IN-PLACE's 6,932 cached prompt tokens — a large gain. The prompt carried an explicit `cache_control` block, which this model's caching requires. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 1.25/Mtok, cache write 15.63/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-claude-haiku-5-5 row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			" prompt cache (Claude-only typing): the model's docs/models card and its live OpenAPI description name `cache_control` caching on /chat/completions (not /responses), so the entry carries pi-ai's Anthropic cache compat — cacheControlFormat anthropic (pi-ai injects the {type:ephemeral} block on the system text part, the last conversation text part and the last tool), supportsLongCacheRetention with promptCacheKeyMode enabled (prompt_cache_key rides whenever caching is active; measured 2026-12-22: the gateway accepted it on deepseek-v4-flash and qwen4-35b-a3b with cached_tokens reported) — and promptCache {short:300, long:3600} (the tiers anthropic.json documents for the same backend models): pi-coding-agent's cache-warmer then schedules the max_tokens:1 refresh at 90% of the TTL, gated on the expected-savings threshold.",
	},
	"claude-sonnet-5-5": {
		name: "Claude Sonnet 5.5",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 12.5, cacheWrite: 312.5 },
		contextWindow: 1_000_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["none", "low", "medium", "high", "max"],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "max", max: "max" },
		midConvoSystemMessages: true,
		cacheCompat: {
			cacheControlFormat: "anthropic",
			supportsLongCacheRetention: true,
			promptCacheKeyMode: "enabled",
		},
		promptCache: { short: 300, long: 3600 },
		note:
			"Claude Sonnet 5.5, Anthropic's Claude model for agents and coding; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,000,000 and maxTokens 128,000, the pair the card and the endpoint both state. " +
			"input text+image per the card. " +
			"Reasoning: the same contract as the rest of the trio — 'reasoning_effort: none turns it off · low, medium, high, max; minimal is applied as low, xhigh as max' — so the ladder is none/low/medium/high/max and thinkingLevelMap maps `off` to 'none', `minimal` to 'low' and `xhigh`/`max` to 'max'. " +
			"Tools: client-side tools only; server tools (web_fetch, code_execution, MCP and the like) answer 400, and the 2026-12-14 wire confirms `/v1/chat/completions` in its `function_calling_endpoints`. Structured output: the same wire publishes `supports_response_schema: false` and `supports_json_object: false`, so text is the only output (issue #101 addendum, D-101-15). " +
			"Caching: cache_control content blocks, 5-minute default or ttl 1h, written to its own billed rate. " +
			"Billing: 'credits · larger model', 100 credits per 1M input tokens, 5 per 1M cache reads, 500 per 1M output, 125 credits per 1M written to the 5-minute cache (200 for the 1-hour cache). No long-prompt rate. Cost stays 0 per the 2026-11-17 credit-pool decision. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~7.2k with explicit `cache_control` scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens both arms reported 0, and at ~7.2k the warm-up reported 6,895 cached tokens (the metric works on this route) while both COLLAPSE and IN-PLACE reported 0 — so the delta is neutral: no cache on either shape, and the in-place form is never worse. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 12.5/Mtok, cache write 312.5/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-claude-sonnet-5-5 row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			" prompt cache (Claude-only typing): the model's docs/models card and its live OpenAPI description name `cache_control` caching on /chat/completions (not /responses), so the entry carries pi-ai's Anthropic cache compat — cacheControlFormat anthropic (pi-ai injects the {type:ephemeral} block on the system text part, the last conversation text part and the last tool), supportsLongCacheRetention with promptCacheKeyMode enabled (prompt_cache_key rides whenever caching is active; measured 2026-12-22: the gateway accepted it on deepseek-v4-flash and qwen4-35b-a3b with cached_tokens reported) — and promptCache {short:300, long:3600} (the tiers anthropic.json documents for the same backend models): pi-coding-agent's cache-warmer then schedules the max_tokens:1 refresh at 90% of the TTL, gated on the expected-savings threshold.",
	},
	"claude-opus-5-5": {
		name: "Claude Opus 5.5",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 25, cacheWrite: 625 },
		contextWindow: 1_000_000,
		maxTokens: 128_000,
		reasoningEffortValues: ["none", "low", "medium", "high", "max"],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "max", max: "max" },
		midConvoSystemMessages: true,
		cacheCompat: {
			cacheControlFormat: "anthropic",
			supportsLongCacheRetention: true,
			promptCacheKeyMode: "enabled",
		},
		promptCache: { short: 300, long: 3600 },
		note:
			"Claude Opus 5.5, Anthropic's most capable Claude model; a NaN chat model " +
			SEVEN_NEW_MODEL_NOTE_PREFIX +
			"contextWindow 1,000,000 and maxTokens 128,000, the pair the card and the endpoint both state. " +
			"input text+image per the card. " +
			"Reasoning: the same contract as the rest of the trio — 'reasoning_effort: none turns it off · low, medium, high, max; minimal is applied as low, xhigh as max' — so thinkingLevelMap maps `off` to 'none', `minimal` to 'low' and `xhigh`/`max` to 'max'. " +
			"Tools: client-side tools only; server tools (web_fetch, code_execution, MCP and the like) answer 400, and the 2026-12-14 wire confirms `/v1/chat/completions` in its `function_calling_endpoints`. Structured output: the same wire publishes `supports_response_schema: false` and `supports_json_object: false`, so text is the only output (issue #101 addendum, D-101-15). " +
			"Caching: cache_control content blocks, 5-minute default or ttl 1h, written to its own billed rate. " +
			"Billing: 'credits · larger model', 200 credits per 1M input tokens, 10 per 1M cache reads, 1,000 per 1M output, 250 credits per 1M written to the 5-minute cache (400 for the 1-hour cache). No long-prompt rate. Cost stays 0 per the 2026-11-17 credit-pool decision. " +
			"supportsMidConvoSystemMessages true: probed live on 2026-12-11 (issue #59, the issue #58 §2 battery) at the reduced size then re-run at the ~7.2k with explicit `cache_control` scale §3 requires when a backend reports no cache at ~470 tokens: at ~470 tokens both arms reported 0, and at ~7.2k the warm-up reported 6,895 cached tokens (the metric works on this route) while both COLLAPSE and IN-PLACE reported 0 — so the delta is neutral: no cache on either shape, and the in-place form is never worse. The IN-PLACE shape is accepted, so the model keeps system messages in place instead of collapsing them (the 2026-12-14 wire publishes `supports_mid_conversation_system: true` for it, so the catalog and the endpoint now agree)." +
			" credit rates (cached input 25/Mtok, cache write 625/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-claude-opus-5-5 row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			" prompt cache (Claude-only typing): the model's docs/models card and its live OpenAPI description name `cache_control` caching on /chat/completions (not /responses), so the entry carries pi-ai's Anthropic cache compat — cacheControlFormat anthropic (pi-ai injects the {type:ephemeral} block on the system text part, the last conversation text part and the last tool), supportsLongCacheRetention with promptCacheKeyMode enabled (prompt_cache_key rides whenever caching is active; measured 2026-12-22: the gateway accepted it on deepseek-v4-flash and qwen4-35b-a3b with cached_tokens reported) — and promptCache {short:300, long:3600} (the tiers anthropic.json documents for the same backend models): pi-coding-agent's cache-warmer then schedules the max_tokens:1 refresh at 90% of the TTL, gated on the expected-savings threshold.",
	},
};

const SEVEN_NEW_MODEL_DETAIL =
	"NaN chat model documented in https://nan.builders/docs/models (checked 2026-12-11) and listed by the live GET https://api.nan.builders/v1/models (checked 2026-12-11), but absent from models.dev provider nan";

/**
 * The four `/v1/responses` twins (issue #110, owner decision "duplicate four").
 *
 * pi-ai's `openai-responses` api is the transport the NaN docs point the closed
 * GPT trio (and glm5.4's parity twin) at for tools + reasoning. A pi session
 * picks a transport by model id, so each twin duplicates its base entry with
 * `api: "openai-responses"` and the SAME limits/ladder/input — every value is
 * copied from the base entry at generation time, and the note says so instead
 * of restating the cards. The base chat entries are untouched.
 *
 * Measured on the NaN gateway's /v1/responses route (live probe 2026-12-15,
 * PE-007, owner-approved) and recorded per twin: mid-conversation system
 * messages are accepted in place with the prefix cache kept, usage/cached
 * tokens are reported, prompt_cache_key/retention/options are accepted, error
 * bodies use NaN's JSON envelope, and the reasoning-only cut arrives as
 * response.incomplete with response.nan_truncation.reason = reasoning_only_stream
 * (the guard reads the nested marker). The reporter's real-session workaround
 * (issuecomment-7746331303, 2026-12-15) remains the end-to-end tools+reasoning
 * evidence on all four twins.
 */
const RESPONSES_TWINS: Record<string, ManualModelOverride> = {
	"gpt-6.1-terra-responses": {
		name: "GPT 6.1 Terra (Responses)",
		api: "openai-responses",
		note: "The /v1/responses twin of gpt-6.1-terra (issue #110): every capability value is copied from the base entry's block — limits, input, reasoning ladder and thinkingLevelMap — because the upstream model is the same and its card/resource rows do not differ by endpoint. Transport only: streams through pi-ai's openai-responses api so function tools work WITH reasoning on (the base chat entry keeps them at effort none only). End-to-end evidence: the reporter's real-session workaround (issue #110 comment issuecomment-7746331303, 2026-12-15) ran this model through pi-ai's responses shape with tools and thinking high against the same base URL and NAN_API_KEY. Measured live on /v1/responses (2026-12-15, PE-007): mid-conversation system accepted in place with the prefix cache kept; usage/cached_tokens reported; prompt_cache_key/retention/options accepted; error bodies use NaN's JSON envelope; the reasoning-only cut is response.incomplete with response.nan_truncation.reason=reasoning_only_stream (guard reads the nested marker). The live /models row describes the base id, so the twin keeps its catalog limits and disappears with it if NaN retires the base.",
	},
	"gpt-6.1-sol-responses": {
		name: "GPT 6.1 Sol (Responses)",
		api: "openai-responses",
		note: "The /v1/responses twin of gpt-6.1-sol (issue #110): every capability value is copied from the base entry's block. Transport only: the base chat entry answers 400 to any request carrying function tools on /v1/chat/completions (card + the reporter's 2026-12-15 probes), so this twin is the ONLY tool path for the model — end-to-end evidence: the reporter's real-session workaround (issue #110 comment issuecomment-7746331303, 2026-12-15) ran it with tools and thinking medium through pi-ai's responses shape against the same base URL and NAN_API_KEY. Measured live on /v1/responses (2026-12-15, PE-007): mid-conversation system accepted in place with the prefix cache kept; usage/cached_tokens reported; prompt_cache_key/retention/options accepted; error bodies use NaN's JSON envelope; the reasoning-only cut is response.incomplete with response.nan_truncation.reason=reasoning_only_stream (guard reads the nested marker). The live /models row describes the base id, so the twin keeps its catalog limits and disappears with it if NaN retires the base.",
	},
	"gpt-6-astra-responses": {
		name: "GPT 6 Astra (Responses)",
		api: "openai-responses",
		note: "The /v1/responses twin of gpt-6-astra (issue #110): every capability value is copied from the base entry's block. Transport only: the base chat entry answers 400 to any request carrying function tools on /v1/chat/completions (card + the reporter's 2026-12-15 probes), so this twin is the ONLY tool path for the model — end-to-end evidence: the reporter's real-session workaround (issue #110 comment issuecomment-7746331303, 2026-12-15) ran it with tools and thinking medium through pi-ai's responses shape against the same base URL and NAN_API_KEY. Measured live on /v1/responses (2026-12-15, PE-007): mid-conversation system accepted in place with the prefix cache kept; usage/cached_tokens reported; prompt_cache_key/retention/options accepted; error bodies use NaN's JSON envelope; the reasoning-only cut is response.incomplete with response.nan_truncation.reason=reasoning_only_stream (guard reads the nested marker). The live /models row describes the base id, so the twin keeps its catalog limits and disappears with it if NaN retires the base.",
	},
	"glm5.4-responses": {
		name: "GLM 5.4 (Responses)",
		api: "openai-responses",
		note: "The /v1/responses twin of glm5.4 (issue #110, requested explicitly for parity with the reporter's workaround): every capability value is copied from the base entry's block. The base chat entry ALREADY carries function tools (its wire row lists both endpoints), so this twin is a transport choice, not a repair — end-to-end evidence: the reporter's real-session workaround (issue #110 comment issuecomment-7746331303, 2026-12-15) ran it with tools and thinking medium through pi-ai's responses shape against the same base URL and NAN_API_KEY. Measured live on /v1/responses (2026-12-15, PE-007): mid-conversation system accepted in place with the prefix cache kept; usage/cached_tokens reported; prompt_cache_key/retention/options accepted; error bodies use NaN's JSON envelope; the reasoning-only cut is response.incomplete with response.nan_truncation.reason=reasoning_only_stream (guard reads the nested marker). The live /models row describes the base id, so the twin keeps its catalog limits and disappears with it if NaN retires the base.",
	},
};

/**
 * Twin values are derived, never restated: each `-responses` override copies
 * the base entry's capability fields at TABLE-BUILD time, so a base value can
 * only move together with its twin (D-110-03; the generator's
 * every-field-declared guard then sees a complete entry).
 */
const TWIN_BASES: Record<string, string> = {
	"gpt-6.1-terra-responses": "gpt-6.1-terra",
	"gpt-6.1-sol-responses": "gpt-6.1-sol",
	"gpt-6-astra-responses": "gpt-6-astra",
	"glm5.4-responses": "glm5.4",
};

for (const [twinId, baseId] of Object.entries(TWIN_BASES)) {
	const base = SEVEN_NEW_MODELS[baseId];
	if (!base) throw new Error(`responses twin "${twinId}" names unknown base "${baseId}"`);
	const twin = RESPONSES_TWINS[twinId];
	if (!twin) throw new Error(`responses twin "${twinId}" has no override block`);
	twin.twinBaseId = baseId;
	twin.reasoning = base.reasoning;
	twin.input = base.input ? [...base.input] : undefined;
	twin.cost = base.cost ? { ...base.cost } : undefined;
	twin.contextWindow = base.contextWindow;
	twin.maxTokens = base.maxTokens;
	twin.reasoningEffortValues = base.reasoningEffortValues ? [...base.reasoningEffortValues] : undefined;
	twin.thinkingLevelMap = base.thinkingLevelMap ? { ...base.thinkingLevelMap } : undefined;
	twin.midConvoSystemMessages = base.midConvoSystemMessages;
}

/**
 * Models NaN serves that models.dev provider nan may not list. Mirrors the
 * generator's MODEL_DETAIL_NOTES: one extra provenance paragraph per model that
 * needs it (the NaN card URL and the date it was checked). The generator
 * prefixes it with `detail: "<id>"` so the record is never dropped.
 */
export const MODEL_DETAIL_NOTES: Record<string, string> = {
	"mimo-v2.6-flash": MIMO_DETAIL_NOTE,
	"qwen4-35b-a3b": QWEN4_35B_A3B_DETAIL,
	...Object.fromEntries(Object.keys(LARGER_MODELS).map((id) => [id, LARGER_MODEL_DETAIL])),
	...Object.fromEntries(Object.keys(SEVEN_NEW_MODELS).map((id) => [id, SEVEN_NEW_MODEL_DETAIL])),
};

/**
 * Manual overrides keyed by model id. Fields override the models.dev-derived
 * entry one-for-one. Every override carries a provenance note.
 *
 * Every model declares its own `reasoningEffortValues` here (models.dev has no
 * such field), and the ones pi must be able to switch off also declare
 * `thinkingLevelMap.off`: pi maps `reasoning: "off"` to `reasoningEffort:
 * undefined` and pi-ai only emits `reasoning_effort` when that map supplies a
 * value, so the map is what makes `thinking: off` reach the gateway.
 *
 * Per-model contract (https://nan.builders/docs/models#controlling-reasoning,
 * checked 2026-11-17), with the 2026-09-27/2026-10-14 measurements recorded on
 * the entries they still govern:
 * - qwen3.6, gemma4: `none`/`minimal` skip reasoning, the rest cap the phase
 *   (2,048 / 8,192 / 16,384 / 32,768 tokens).
 * - deepseek-v4-flash: `none` disables reasoning (measured: 0 reasoning
 *   tokens with a full answer), the rest only steer it (measured 57 / 63 / 109
 *   reasoning tokens for low / omitted / minimal).
 * - mimo-v2.6-flash: `none` off; `minimal` is applied as `low`, `xhigh` as
 *   `max` (both carried in the map).
 * - glm5.3, glm5.3-flash: cannot stop reasoning; `none` is applied as
 *   `minimal`, which is what `off` maps to; a `minimal` request forwards to
 *   `low`, the floor above (issue #99 advisory A1's resolution rule).
 * - qwen3.8-flash, qwen4-max: `none` off (fully), `minimal`…`max` steer
 *   (identity — distinct documented levels).
 * - hy4: reasons by default, the gateway applies `low` when no level is sent;
 *   `none` off; a `minimal` request forwards to `low` the same way.
 * - hy4-flash: `none` off; the card documents no application for `minimal`, so
 *   it stays unmapped and the alias reaches the wire verbatim.
 * - qwen3.6, gemma4, qwen4-35b-a3b: `none` off and `minimal` turns reasoning
 *   off too (the qwen3.6/gemma4 contract row), so both map to `none`.
 * - hy4-flash: reasons by default with no default level; `none` off.
 * - qwen3.8-max: `none` off.
 * - qwen4-35b-a3b: reasons by default, `none` off; the docs keep it out of the
 *   effort table ('not in the table below yet'), so `none` is the only declared
 *   value.
 * - kimi-k3.1-pro, deepseek-v4-pro: the docs keep them out of the contract and
 *   the `none` aliases are not mapped on them, so nothing is declared and
 *   nothing is sent.
 * - glm5.4 (December 2026): cannot stop reasoning; the card's ladder is exactly
 *   `low`/`high`/`max` with `none`/`minimal` applied as `low` and `medium` as
 *   `high`, so `off` maps to `low` and the two opt-in levels carry identity
 *   entries.
 * - the three Claude 5.5 models: `none` off, then `low`/`medium`/`high`/`max`
 *   with `minimal` applied as `low` and `xhigh` as `max`.
 * - gpt-6.1-terra: `none` off, `low`…`xhigh`, `minimal` as `low` and `max` as
 *   `xhigh`.
 * - gpt-6.1-sol, gpt-6-astra: cannot stop reasoning (`none` is applied as
 *   `low`), same `max` → `xhigh` application.
 */
/**
 * NaN's structured decision model (issue #139): registered through
 * pi-provider-core's classifier catalog contract, never as a chat model.
 * Every value below traces to the issue's 2026-12-29 verification of
 * https://nan.builders/openapi.json and the live GET /v1/models row
 * (`mode: "decision"`, owned_by nan); docs https://nan.builders/docs/api
 * checked 2026-12-29.
 */
const QWEN4_35B_A3B_DECIDE: ManualModelOverride = {
	type: "classifier",
	name: "Qwen4 35B A3B Decide",
	input: ["text", "image"],
	reasoning: false,
	cost: { input: 12, output: 0, cacheRead: 1.2, cacheWrite: 0 },
	contextWindow: 262_144,
	maxTokens: 0,
	inputLimits: { images: { maxPerRequest: 8 } },
	note:
		"qwen4-35b-a3b-decide is NaN's structured decision model, not a chat model: the live GET https://api.nan.builders/v1/models row publishes mode 'decision', owned_by 'nan' (checked 2026-12-29), and https://nan.builders/openapi.json defines DecisionRequest/SystemOneRequest (checked 2026-12-29; docs https://nan.builders/docs/api checked 2026-12-29); issue #139. " +
		'Endpoints: POST /v1/decisions (OpenAI-Decisions-compatible { model, input, questions }, text-only input, 12 credits/M uncached input, 1.2 credits/M cached input, output 0, reports usage.input_tokens_details.cached_tokens) and POST /v1/systemone (Clef-compatible { model, state, questions }, model mandatory, up to 8 inline base64 images as images: ["data:image/...;base64,..."]); /v1/systemone usage has no input_tokens_details so all input tokens bill at 12 credits/M. ' +
		"contextWindow 262,144 tokens (262K context); output_tokens is always 0, so maxTokens is 0 and output cost is 0. inputLimits.images.maxPerRequest is 8 (the /v1/systemone image cap). " +
		"Registered through pi-provider-core@1.12.2's classifier catalog contract (GeneratedModelEntry type 'classifier' -> api typesafe-system-one against /v1/systemone with compat imageInput 'images' and inputLimits.images.maxPerRequest 8); never a chat model (NON_CHAT_MODEL_IDS row cites https://nan.builders/docs/api, checked 2026-12-29).",
};

export const MANUAL_OVERRIDES: Record<string, ManualModelOverride> = {
	"qwen4-35b-a3b": QWEN4_35B_A3B,
	"qwen4-35b-a3b-decide": QWEN4_35B_A3B_DECIDE,
	...SEVEN_NEW_MODELS,
	...RESPONSES_TWINS,
	...LARGER_MODELS,
	"glm5.3": {
		name: "GLM 5.3",
		input: ["text"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 10.47, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 131_072,
		reasoningEffortValues: ["minimal", "low", "medium", "high", "xhigh", "max"],
		thinkingLevelMap: { off: "minimal", xhigh: "xhigh", max: "max" },
		note:
			"general catalog model since 2026-11-10: NaN announced it no longer has tier-exclusive models ('a partir de ahora ya NO habrá modelos exclusivos por tier'), and the live GET https://api.nan.builders/v1/models lists glm5.3 for a non-premium key (checked 2026-11-10). " +
			"input text only: the model card says 'Text only: text in, text out, with no image, audio, video or file input; a request carrying one answers 400, earlier turns of the conversation included', and https://nan.builders/docs/pi declares the same 'input': ['text'] (https://nan.builders/docs/models, checked 2026-11-17). The earlier override declared text+image from the 2026-10-14 card; models.dev also lists it text-only now, so this is a correction of a stale value, not a divergence. " +
			"contextWindow 1,048,576 ('1M token context'). maxTokens 131,072: models.dev's documented maximum; the docs' own pi/OpenCode blocks publish 32,768 and describe that field as 'a client-side budget rather than a server cap' (https://nan.builders/docs/opencode), so the larger model maximum stays. " +
			"reasoningEffortValues minimal..max and thinkingLevelMap { off: 'minimal' }: the card says 'reasoning_effort: minimal to max; always reasons, none is applied as minimal' (checked 2026-11-17), so `thinking: off` sends the shortest reasoning the gateway honours. The previous map sent 'low' because the stale docs listed low as the floor. name 'GLM 5.3' per the docs (models.dev says 'GLM-5.3')." +
			" credit rates (cached input 10.47/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-glm5.3 row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			MID_CONVO_PROBE_2026_12_11,
	},
	"qwen3.8-flash": {
		name: "Qwen3.8 Flash",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 1.08, cacheWrite: 10 },
		contextWindow: 1_000_000,
		maxTokens: 131_072,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { ...FULL_THINKING_MAP },
		note:
			"contextWindow 1,000,000: the live GET https://api.nan.builders/v1/models reports 1,000,000 max input (checked 2026-12-04) and the catalog keeps the gateway's number so the offline snapshot matches it; the NaN docs state '1M token context (1,048,576 tokens)' and 'Max answer 131K tokens' (https://nan.builders/docs/models, checked 2026-11-17) — models.dev still lists 262,144. The earlier override was withdrawn 2026-09-07 when the docs read '262K token context, the model's native window'; the docs now state 1M and they are the source of truth (maintainer instruction: docs win over models.dev, which a user updates later). maxTokens stays 131,072, which models.dev already matches and the docs confirm as the 131K max answer. " +
			"maxTokensField: intermediate history only, no override today. Issue #34 (NaN maintainer confirmation 2026-11-11) reported that max_tokens did NOT bound the reasoning phase on this model and that the excess billed against the quota; package 1.5.3 sent max_completion_tokens as the interim bound. NaN support reported the gateway fix deployed and validated (max_tokens honours 1024, received 2026-11-17), so issue #36 removed the override in package 1.5.7 and the generated entry is back on the classic max_tokens field. qwen3.8-max keeps its own maxTokensField override on separate docs evidence (2026-11-17), not on the #34 interim. " +
			"reasoningEffortValues none..max and thinkingLevelMap { off: 'none' }: the card says 'Reasoning on by default (reasoning_effort: none turns it off · minimal to max)' and the contract table says 'Off. No reasoning tokens' for `none` (https://nan.builders/docs/models, checked 2026-11-17), so `thinking: off` now actually disables reasoning. The earlier note said the parameter was 'accepted, depth not adjustable' with no map, which was true of the 2026-10-14 docs; the model card and the contract table now state the opposite and the docs win." +
			" credit rates (cached input 1.08/Mtok, cache write 10/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-qwen3.8-flash row prices cached input and the cache-write premium per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			MID_CONVO_PROBE_2026_12_11,
	},
	"deepseek-v4-flash": {
		name: "DeepSeek V4-Flash",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 0.21, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 393_216,
		reasoningEffortValues: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
		thinkingLevelMap: { off: "none", xhigh: "xhigh", max: "max" },
		midConvoToolAdditions: true,
		note:
			"contextWindow 1,048,576: NaN docs state '1M token context' for this model (https://nan.builders/docs/models, checked 2026-11-17). models.dev lists 1,000,000, a rounded form of the same window; the docs value is authoritative (maintainer instruction: docs win over models.dev, which a user updates later). " +
			"input includes image: NaN serves the Vision-Exp variant ('takes images as input', https://nan.builders/docs/models; the image_url content-parts in https://nan.builders/openapi.json list deepseek-v4-flash among the vision models). models.dev provider nan also lists text+image, so this stays a pin for the vision capability rather than a divergence. " +
			"maxTokens 393,216 per the live GET https://api.nan.builders/v1/models (checked 2026-12-04) and the NaN OpenAPI description of max_output_tokens ('lowered to ... 393216 on deepseek-v4-flash'). History: issue #20 pinned 32,768 on 2026-10-02 because the gateway answered 403 permission_error above ~256k (256,000 → 200; 262,143 → 403). That ceiling was LIFTED: re-measured 2026-12-04 with max_tokens 393,216 and a one-line prompt, the gateway answered HTTP 200 (11 total tokens, finish_reason stop), so the old pin only capped the model's output at a fraction of what it now accepts. The live endpoint wins at runtime anyway; this value keeps the offline snapshot in line with it. " +
			"reasoningEffortValues: the docs say 'none turns it off · minimal to max' and the contract table says the other values 'steer how much it reasons. They are hints the model follows, not hard caps' (https://nan.builders/docs/models#controlling-reasoning, checked 2026-11-17), so the documented ladder is declared. The measurement behind issue #16 stays the load-bearing fact and is unchanged: only \"none\" suppresses reasoning (0 reasoning tokens with a full answer; `low` 57, omitted 63, `minimal` 109 — re-probed live 2026-10-14), which is why thinkingLevelMap.off is \"none\". " +
			'thinkingLevelMap { off: "none" } (issue #16, measured 2026-09-27): when pi maps reasoning:"off" to reasoningEffort:undefined, the thinkingLevelMap.off="none" supplies the effort so the gateway receives reasoning_effort:"none" and does NOT enter runaway reasoning mode.' +
			" credit rates (cached input 0.21/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-deepseek-v4-flash row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth)." +
			" supportsMidConvoToolAdditions true (#58-bis, owner-approved live probe 2026-12-22): with a tool-free opening turn answered 200, the follow-up turn carrying first tool definitions answered 200 and the model emitted tool_calls, and the earlier tool_call+tool-result replay kept its prefix cache (deepseek-v4-flash 1024/1359 cached, qwen4-35b-a3b 1280/1631) — pi-ai keeps tool additions in place mid-conversation when BOTH supportsMidConvoSystemMessages and this flag are true.",
	},
	"glm5.3-flash": {
		name: "GLM 5.3 Flash",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 1.31, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 131_072,
		reasoningEffortValues: ["none", ...STEERING_EFFORT_LADDER],
		thinkingLevelMap: { off: "minimal", minimal: "low", xhigh: "xhigh", max: "max" },
		note:
			"contextWindow 1,048,576 ('1M token context') and maxTokens 131,072: the docs state that an output budget above this model's maximum is lowered to 131072, so 131,072 is its documented ceiling (https://nan.builders/docs/models, checked 2026-11-17); models.dev lists the rounded 1,000,000 window. " +
			"reasoningEffortValues none..max: the card's ladder is minimal..max and the live GET https://api.nan.builders/v1/models (checked 2026-12-11) publishes the full acceptance list including `none`, which is what pi should be able to select; `none` is accepted and applied as `minimal` (probed 2026-12-11: HTTP 200, 3 reasoning tokens, against `minimal`'s 0 on the same tiny prompt), so the catalog declares every level the gateway accepts while the map below keeps the applied value. " +
			"thinkingLevelMap { off: \"minimal\", minimal: \"low\" }: the card says 'reasoning_effort: minimal to max; always reasons, none is applied as minimal' — the gateway never stops reasoning on this model, and the endpoint's own `supports_none_reasoning_effort: false` (2026-12-11) says the same. The `minimal` entry is an alias forwarding, not a capability claim: pi also reads `minimal` through the same map as every other level (issue #99 advisory A1's resolution rule, `params.reasoning_effort = model.thinkingLevelMap?.[level] ?? level`), so an unmapped alias reaches the gateway literally. GLM's shortest reasoning IS `minimal` (issue #16: ~38 tokens), and `low` is where GLM's ladder starts above it, so a `minimal` request forwards to the documented floor `low` the same way `off` forwards to `minimal`. issue #16 measured the effect on 2026-09-27: 'minimal' yields ~38 reasoning tokens with an answer, while 'none' does not suppress it (13,382 tokens)." +
			" credit rates (cached input 1.31/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-glm5.3-flash row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"mimo-v2.6-flash": {
		name: "MiMo-V2.6-Flash",
		input: ["text", "image"],
		reasoning: true,
		cost: { input: 0, output: 0, cacheRead: 0.14, cacheWrite: 0 },
		contextWindow: 1_048_576,
		maxTokens: 131_072,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { off: "none", minimal: "low", xhigh: "xhigh", max: "max" },
		note:
			"reasoningEffortValues none..max: the 2026-10-14 card said 'none turns it off · low to max' with 'minimal applied as low and xhigh as max', and the live GET https://api.nan.builders/v1/models (checked 2026-12-11) publishes the full acceptance list — none, minimal, low, medium, high, xhigh, max — so the catalog declares every level the gateway accepts and lets the map below record what each one is applied as. " +
			"contextWindow 1,048,576, not the endpoint's 1,050,000: the wire advertises that window but does not enforce it — four boundary probes on 2026-12-11 (issue #73, second comment) all answered HTTP 200 with `prompt_tokens: 1,048,570` and a truncated tail, so the gateway clamps input at 2^20 = 1,048,576. The measurement wins over the endpoint for this one cell, and src/fetch-models.ts carries the same number as MEASURED_PINS so the runtime cannot serve the advertised figure. " +
			"thinkingLevelMap { off: \"none\", minimal: \"low\" } (live re-probe 2026-10-14): the docs at the time called the parameter 'accepted, depth not adjustable', but the gateway makes it effective at the off end — `none` gave 0 reasoning tokens / a full answer, while `low` gave 22 reasoning tokens and omitting the parameter gave 17. Measured behavior wins over the docs, so `thinking: off` sends reasoning_effort:\"none\" and actually disables reasoning. The `minimal` entry carries the card's own application ('minimal is applied as low') into the map pi reads for every level (issue #99 advisory A1's resolution rule), so a `minimal` request reaches the gateway as `low` instead of the literal alias. Billing is membership-included (credit-standard), and its limits are pinned rather than mirrored because a truncated tail is worse than a compacted context." +
			" credit rates (cached input 0.14/Mtok): the maintainer's Credit packs dashboard (HTML supplied 2026-12-28, its data-testid=rate-model-mimo-v2.6-flash row prices cached input per 1M tokens) — cost.cacheRead/cacheWrite carry those credit figures so pi-ai's cache-warming economics can evaluate refreshes on this model, while input/output stay 0 under the NAN_CATALOG_COST credit-pool policy (pi's USD estimator remains inapplicable; /v1/usage remains the billing truth).",
	},
	"qwen3.6": {
		name: "Qwen3.6 35B-A3B",
		input: ["text", "image"],
		reasoning: true,
		contextWindow: 262_144,
		maxTokens: 65_536,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { off: "none", minimal: "none", xhigh: "xhigh", max: "max" },
		note:
			'thinkingLevelMap { off: "none", minimal: "none" } (issue #16): NaN docs state that with no reasoning_effort parameter every model uses its own default and that default is reasoning ON for qwen3.6 (16,384-token budget), while `none` and `minimal` skip the reasoning phase entirely (https://nan.builders/docs/models#controlling-reasoning, checked 2026-11-17; the contract row repeats it: \'minimal turns it off too\'). pi maps reasoning:"off" to reasoningEffort:undefined, so without this map `thinking: off` sent no parameter and the model reasoned anyway; the map sends reasoning_effort:"none" and actually disables reasoning. The `minimal` entry carries \'minimal turns it off too\' into the map pi reads for every level (issue #99 advisory A1\'s resolution rule), so a `minimal` request reaches the gateway as `none` — the same skip — instead of the literal alias. ' +
			"reasoningEffortValues: the contract table documents the whole ladder (low 2,048, medium 8,192, high 16,384, xhigh and max 32,768 reasoning tokens on Chat Completions).",
	},
	gemma4: {
		name: "Gemma 4 26B A4B IT",
		input: ["text", "image"],
		reasoning: true,
		contextWindow: 262_144,
		maxTokens: 32_768,
		reasoningEffortValues: [...FULL_EFFORT_LADDER],
		thinkingLevelMap: { off: "none", minimal: "none", xhigh: "xhigh", max: "max" },
		note:
			'thinkingLevelMap { off: "none", minimal: "none" } (issue #16): NaN docs state that with no reasoning_effort parameter gemma4 defaults to reasoning ON (16,384-token budget), while `none`/`minimal` skip reasoning entirely (https://nan.builders/docs/models#controlling-reasoning, checked 2026-11-17; the contract row repeats it: \'minimal turns it off too\'). pi maps reasoning:"off" to reasoningEffort:undefined, so without this map `thinking: off` sent no parameter and the model reasoned anyway; the map sends reasoning_effort:"none" and actually disables reasoning. The `minimal` entry carries \'minimal turns it off too\' into the map pi reads for every level (issue #99 advisory A1\'s resolution rule), so a `minimal` request reaches the gateway as `none` — the same skip — instead of the literal alias. ' +
			"reasoningEffortValues: the contract table documents the whole ladder (low 2,048, medium 8,192, high 16,384, xhigh and max 32,768 reasoning tokens on Chat Completions).",
	},
};

/**
 * The models that carry a per-model detail note, as full override views.
 * Derived from MANUAL_OVERRIDES so the generator and the tests read the same
 * values — one source, no parallel table to drift.
 */
export const DETAILED_MODELS: Record<string, ManualModelOverride> = Object.fromEntries(
	Object.keys(MODEL_DETAIL_NOTES).map((id) => [id, MANUAL_OVERRIDES[id]!]),
);
