/**
 * NaN's model-catalog data and the vendor seam over `pi-provider-core`'s
 * catalog engine (issue #138, retirement row 15).
 *
 * What stays here is the NaN data only:
 *
 *   - the generated snapshot re-export (`NAN_GENERATED_MODELS`), produced
 *     offline from `scripts/manual-overrides.ts` and installed through the
 *     catalog access seam at boot (`core-connection.ts`);
 *   - the non-chat endpoint table with its provenance reasons
 *     (`NON_CHAT_MODEL_IDS`, issue #15) — MCP-bridge territory (embedding /
 *     rerank / TTS / STT / image or video generation), never chat models;
 *   - the measured pins that beat the wire (`MEASURED_PINS`, issue #101 S6),
 *     one cell with its citation: `mimo-v2.6-flash` clamps input at 2^20;
 *   - the NaN-only tool policy the catalog pins encode
 *     (`toolsRequireEffortNone` / `toolsNeverOnChat` / `twinBaseId` →
 *     `catalogToolPolicyPins`, `catalogToolPolicyNeverOnChatPins`,
 *     `chatCompletionsToolPolicyFor`, `responsesTwinBaseId`, issues #110/#114);
 *   - the dedicated-route marker (`isDedicatedModelId`, issue #120).
 *
 * The engine — live `/models` fetch and capability parsing, the
 * live-capability overlay (`setLiveCapabilities` / `resetLiveCapabilities` /
 * `applyLiveCapabilities`), `toModel`, `baselineModels`,
 * `mergeLiveWithGenerated`, `resolveCatalog`, `fetchOpenAICompatibleModels`, the
 * stale-catalog overlay (`buildOverlayMap`, `applyOverlay`,
 * `overlayGeneratedCapabilities`, `buildGeneratedCatalogMap`,
 * `generatedCatalogMap`) — is `pi-provider-core@1.12.2`'s (issue #140; the
 * 1.12.1 barrel omitted the 19 declared `fetch-models` exports, #43). Every
 * engine function re-exports from the core; `core-connection.ts` installs the
 * NaN data and adapter answers as the catalog access.
 *
 * The core stamps every model with its own attribution value (the core's
 * package version); the published contract is this package's version
 * (`gtrabanco/pi-nan-provider@<this package's version>`), so the wrappers
 * re-apply the vendor header after the core builds a model. The header is
 * rewritten in place — the core's `markCatalogBuilt` tag rides on the object
 * identity, and the #65 read path relies on it.
 *
 * Style note (per repo conventions): only type-only imports from the bare
 * root "@earendil-works/pi-ai". No subpath imports — pi's extension loader
 * aliases subpaths and the whole extension fails to load.
 */

import type { ClassifierApi, ClassifierModel, ImageModel, Model } from "@earendil-works/pi-ai";
import {
	DEDICATED_MODEL_PREFIX,
	DEFAULT_MODELS_TIMEOUT_MS,
	OPENAI_COMPAT_API,
	NON_CHAT_MODES,
	UNKNOWN_MODEL_LIMITS,
	applyLiveCapabilities,
	applyOverlay,
	baselineClassifierModels as coreBaselineClassifierModels,
	baselineModels as coreBaselineModels,
	buildGeneratedCatalogMap,
	buildOverlayMap as coreBuildOverlayMap,
	chatCompletionsToolsFor,
	fetchOpenAICompatibleModels as coreFetchOpenAICompatibleModels,
	generatedCatalogMap,
	generatedCatalogMeta,
	isCatalogCurrent,
	listLiveModelIds,
	listLiveModels,
	mergeLiveWithGenerated as coreMergeLiveWithGenerated,
	measuredPinFor,
	overlayGeneratedCapabilities as coreOverlayGeneratedCapabilities,
	resetLiveCapabilities,
	resolveCatalog as coreResolveCatalog,
	setLiveCapabilities,
	toModel as coreToModel,
	type CatalogSource,
	type ChatCompletionsToolPolicy,
	type FetchModelsOptions,
	type GeneratedModelEntry,
	type LiveModelCapabilities,
	type LiveModelListOptions,
	type MergedCatalog,
	type OpenAIChatApi,
	type OverlayEntry,
	type ResolvedCatalog,
} from "pi-provider-core";
import { NAN_CLASSIFIER_MODELS, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { ensureNanCoreInstalled } from "./core-connection.ts";
import {
	PROVIDER_ATTRIBUTION_HEADER,
	providerAttributionEnabled,
	providerAttributionHeaderValue,
} from "./nan-attribution.ts";

export { NAN_CLASSIFIER_MODELS, NAN_GENERATED_MODELS };
export {
	DEDICATED_MODEL_PREFIX,
	DEFAULT_MODELS_TIMEOUT_MS,
	OPENAI_COMPAT_API,
	NON_CHAT_MODES,
	UNKNOWN_MODEL_LIMITS,
	applyLiveCapabilities,
	applyOverlay,
	buildGeneratedCatalogMap,
	chatCompletionsToolsFor,
	generatedCatalogMap,
	generatedCatalogMeta,
	isCatalogCurrent,
	listLiveModelIds,
	listLiveModels,
	measuredPinFor,
	resetLiveCapabilities,
	setLiveCapabilities,
};
export type { Model };
export type {
	CatalogSource,
	ChatCompletionsToolPolicy,
	FetchModelsOptions,
	GeneratedModelEntry,
	LiveModelCapabilities,
	LiveModelListOptions,
	MergedCatalog,
	OpenAIChatApi,
	OverlayEntry,
	ResolvedCatalog,
};

// ── NaN vendor data ───────────────────────────────────────────────────────

/**
 * Live endpoint IDs classified as non-chat and excluded from the registered
 * model set. Keys are model ids; values are provenance reasons citing the
 * source that designated the endpoint as non-chat.
 *
 * Source: https://nan.builders/docs/models (checked 2026-10-01), plus
 * qwen-image-2.1: https://models.dev API `limit.output: 0` (checked 2026-09-29),
 * and minimax-h3: live `GET /v1/models` + models.dev output modality video
 * (checked 2026-11-10).
 * These are MCP-bridge territory (embedding / rerank / TTS / STT / image or
 * video generation), not chat catalog models — see AGENTS.md classification notes
 * and issue #15.
 */
export const NON_CHAT_MODEL_IDS: Readonly<Record<string, string>> = {
	"qwen3-embedding": "embedding endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	rerank: "rerank endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	kokoro: "text-to-speech (TTS) endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	whisper: "speech-to-text (STT) endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	"flux-2-klein": "image generation endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	"qwen-image-2.1":
		"image-generation model (text→image; output modality image) documented in https://nan.builders/docs/models and https://nan.builders/openapi.json (checked 2026-09-29) — not a chat model, out of the static chat catalog (models.dev reports limit.output 0)",
	"minimax-h3":
		'video-generation model (output modality video): listed by the live GET https://api.nan.builders/v1/models with owned_by "nan" (checked 2026-11-10) next to flux-2-klein and qwen-image-2.1, and models.dev (vercel/minimax/minimax-h3, "MiniMax H3", https://models.dev/api.json, checked 2026-11-10) reports output video — not a chat model',
	"qwen4-35b-a3b-decide":
		'decision model: live GET https://api.nan.builders/v1/models row { id: "qwen4-35b-a3b-decide", mode: "decision", owned_by: "nan" } (checked 2026-12-29) and https://nan.builders/docs/api (checked 2026-12-29) — structured decisions via /v1/decisions and /v1/systemone, never a chat model (issue #139)',
} as const;

/**
 * Measured pins that beat the wire, keyed by model id (issue #101 S6).
 *
 * The endpoint is the authority for limits (a live measurement always wins over
 * a document), but the endpoint can advertise a boundary it does not enforce.
 * `mimo-v2.6-flash` is that case: `/v1/models` reports `context_window:
 * 1,050,000` while four boundary probes (issue #73, second comment, 2026-12-11)
 * all answered HTTP 200 with `prompt_tokens: 1,048,570` and a truncated tail —
 * the gateway clamps input at 2^20 = 1,048,576. Serving the advertised number
 * would let pi build a request the gateway silently cuts.
 *
 * One cell, one model, with its citation: this is not a policy for second-
 * guessing the endpoint.
 */
export const MEASURED_PINS: Readonly<Record<string, { contextWindow?: number; maxTokens?: number }>> = {
	"mimo-v2.6-flash": { contextWindow: 1_048_576 },
};

// ── NaN vendor policy ─────────────────────────────────────────────────────

/** Whether a pi-ai model id names a dedicated GPU endpoint. */
export function isDedicatedModelId(id: string): boolean {
	return id.startsWith(DEDICATED_MODEL_PREFIX) && id.length > DEDICATED_MODEL_PREFIX.length;
}

/**
 * Catalog ids whose chat function tools are accepted only at effort `none`
 * (`toolsRequireEffortNone` on the generated entry — the manual pin lives in
 * the id's MANUAL_OVERRIDES block; issue #110).
 */
export function catalogToolPolicyPins(): ReadonlySet<string> {
	const ids = new Set<string>();
	for (const entry of NAN_GENERATED_MODELS) {
		if (entry.toolsRequireEffortNone === true) ids.add(entry.id);
	}
	return ids;
}

/** Catalog ids whose chat function tools are rejected at every effort (issue #110). */
export function catalogToolPolicyNeverOnChatPins(): ReadonlySet<string> {
	const ids = new Set<string>();
	for (const entry of NAN_GENERATED_MODELS) {
		if (entry.toolsNeverOnChat === true) ids.add(entry.id);
	}
	return ids;
}

/**
 * Policy when no live `/v1/models` row is loaded for the model (the session
 * serves the catalog from the persisted store cache, issue #114): the catalog
 * pins still answer for the models NaN measured, everything else keeps the
 * unmeasured `keep` of the #101 fallback.
 */
function catalogFallbackToolPolicy(modelId: string): ChatCompletionsToolPolicy {
	if (catalogToolPolicyPins().has(modelId)) return "drop-unless-effort-none";
	if (catalogToolPolicyNeverOnChatPins().has(modelId)) return "drop";
	return "keep";
}

/**
 * Base chat id of a `-responses` twin (issue #114): `undefined` for anything
 * else, so the caller only rewrites the ids that carry a `twinBaseId` pin.
 */
export function responsesTwinBaseId(modelId: string): string | undefined {
	if (!modelId.endsWith("-responses")) return undefined;
	const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === modelId);
	return entry?.twinBaseId;
}

/**
 * Chat tool policy derived from the live row plus the catalog pins (issues
 * #110 and #114).
 *
 * - `keep` — the row lists `/v1/chat/completions`, or the wire publishes no
 *   endpoint list (and no row is loaded) for a model with no catalog pin:
 *   tools go out untouched (the #101 fallback).
 * - `drop` — the row omits `/v1/chat/completions`, or the wire publishes no
 *   endpoint list and the model carries the `toolsNeverOnChat` pin
 *   (`gpt-6.1-sol`, `gpt-6-astra`, uncatalogued responses-only rows).
 * - `drop-unless-effort-none` — the row omits the chat endpoint, or publishes
 *   no endpoint list, and the model carries the `toolsRequireEffortNone` pin
 *   (`gpt-6.1-terra`, whose 2026-12-11 card says so and whose live probes of
 *   2026-12-15 re-measured it — issue #110). The payload's own
 *   `reasoning_effort` decides at sanitize time.
 */
export function chatCompletionsToolPolicyFor(modelId: string): ChatCompletionsToolPolicy {
	const acceptsChatTools = chatCompletionsToolsFor(modelId);
	if (acceptsChatTools === undefined) return catalogFallbackToolPolicy(modelId);
	if (acceptsChatTools) return "keep";
	return catalogToolPolicyPins().has(modelId) ? "drop-unless-effort-none" : "drop";
}

// ── Vendor attribution over the core-built models ─────────────────────────

/**
 * Re-apply the published attribution header on a model the core built.
 *
 * The core stamps its own attribution value (its package version); the
 * published contract is `gtrabanco/pi-nan-provider@<this package's version>`.
 * The header is rewritten in place: the core's `markCatalogBuilt` tag lives on
 * the object identity, and the #65 read path (`isCatalogCurrent`) depends on
 * it, so a spread copy would turn every served model into a rebuild.
 */
function withVendorAttribution<T extends { headers?: Record<string, string> }>(model: T): T {
	if (!providerAttributionEnabled()) return model;
	const value = providerAttributionHeaderValue();
	if (!value || model.headers?.[PROVIDER_ATTRIBUTION_HEADER] === value) return model;
	model.headers = { ...(model.headers ?? {}), [PROVIDER_ATTRIBUTION_HEADER]: value };
	return model;
}

// ── Engine seams (pi-provider-core) ───────────────────────────────────────

/**
 * The vendor wrappers around the core's model-producing engine functions: the
 * core builds the model and stamps its own attribution value, the wrapper
 * re-applies the published NaN header (D-138-12). Name prefix `nan` keeps the
 * core's engine seams unambiguous.
 */

/** Convert a generated catalog entry into a pi-ai Model for the given provider. */
export function nanToModel(entry: GeneratedModelEntry, source: CatalogSource): Model<"openai-completions"> {
	ensureNanCoreInstalled();
	return withVendorAttribution(coreToModel(entry, source));
}

/** The generated fallback catalog as pi-ai Models for the given provider. */
export function nanBaselineModels(source: CatalogSource): Model<"openai-completions">[] {
	ensureNanCoreInstalled();
	return coreBaselineModels(source).map((model) => withVendorAttribution(model));
}

/**
 * The generated classifier rows as pi-ai ClassifierModels through the core's
 * classifier catalog contract (issue #139): `baselineClassifierModels` owns
 * the generated entry -> ClassifierModel conversion (api `typesafe-system-one`,
 * `compat: { imageInput: "images", sendImageOptInHeader: false }`, inputLimits
 * forwarded) and this vendor wrapper re-applies the published attribution
 * header after the core builds each model.
 */
export function nanBaselineClassifierModels(
	source: CatalogSource,
	generated?: readonly GeneratedModelEntry[],
): ClassifierModel<ClassifierApi>[] {
	ensureNanCoreInstalled();
	return coreBaselineClassifierModels(source, generated).map((model) => withVendorAttribution(model));
}

export function nanMergeLiveWithGenerated(
	liveIds: readonly string[],
	source: CatalogSource,
	generated: readonly GeneratedModelEntry[] = NAN_GENERATED_MODELS,
	liveCaps: readonly LiveModelCapabilities[] = [],
	dedicated?: readonly { id: string; base_model?: string }[],
): MergedCatalog {
	ensureNanCoreInstalled();
	const merged = coreMergeLiveWithGenerated(liveIds, source, generated, liveCaps, dedicated);
	return { ...merged, models: merged.models.map((model) => withVendorAttribution(model)) };
}

export async function nanResolveCatalog(
	source: CatalogSource,
	options: FetchModelsOptions = {},
): Promise<ResolvedCatalog> {
	ensureNanCoreInstalled();
	const resolved = await coreResolveCatalog(source, options);
	return { ...resolved, models: resolved.models.map((model) => withVendorAttribution(model)) };
}

export async function nanFetchOpenAICompatibleModels(
	source: CatalogSource,
	options: FetchModelsOptions = {},
): Promise<readonly Model<"openai-completions">[]> {
	ensureNanCoreInstalled();
	return (await coreFetchOpenAICompatibleModels(source, options)).map((model) => withVendorAttribution(model));
}

export function nanOverlayGeneratedCapabilities(
	model: Model<string> | ImageModel<string>,
	generatedOrPrebuilt?: readonly GeneratedModelEntry[] | Map<string, GeneratedModelEntry>,
): Model<string> | ImageModel<string> {
	ensureNanCoreInstalled();
	const overlaid = coreOverlayGeneratedCapabilities(model, generatedOrPrebuilt);
	return "headers" in overlaid ? withVendorAttribution(overlaid) : overlaid;
}

export function nanBuildOverlayMap(
	source: CatalogSource,
	generated: readonly GeneratedModelEntry[] = NAN_GENERATED_MODELS,
	imageModels?: ImageModel<string>[],
): Map<string, OverlayEntry> {
	ensureNanCoreInstalled();
	const overlay = coreBuildOverlayMap(source, generated, imageModels);
	for (const entry of overlay.values()) {
		if (entry.chat) withVendorAttribution(entry.chat);
	}
	return overlay;
}
