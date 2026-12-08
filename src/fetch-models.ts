/**
 * Runtime model catalog for NaN-compatible providers.
 *
 * Two layers, composed at every read:
 *
 *  1. Committed snapshot — `scripts/models.generated.ts`, generated offline
 *     from `scripts/manual-overrides.ts` (the single source of every capability
 *     models.dev used to provide). It decides modalities, reasoning, the effort
 *     ladder, the max-tokens field and the compat flags.
 *
 *  2. Runtime fetch of the provider's own `GET /models`. The endpoint reports
 *     more than ids: `mode` (`chat`, `embedding`, `rerank`, `audio_speech`,
 *     `audio_transcription`, …), `max_input_tokens` and `max_output_tokens`
 *     (verified 2026-12-04). Those are the gateway's own numbers, so they
 *     describe a model the day NaN launches it — before any package update and
 *     with no docs parse — and they **win over the committed snapshot**,
 *     because NaN changes them without telling anyone (glm5.3 went 512K → 1M;
 *     deepseek-v4-flash's `max_tokens` ceiling of 32,768 was lifted between
 *     2026-10-02 and 2026-12-04).
 *
 * Merge: live rows × snapshot capability data. `mode` excludes non-chat ids
 * the `NON_CHAT_MODEL_IDS` constant does not know yet; a live id with snapshot
 * data keeps the snapshot's non-limit capabilities and takes the endpoint's
 * limits; an uncatalogued live id takes the endpoint's limits and stays
 * conservative about everything else (text input, no reasoning claim, zero
 * cost) — nothing is fabricated. On fetch failure, timeout, or an unusable
 * response, callers fall back to the snapshot so startup is never blocked.
 *
 * The discovered limits are kept in a module-level map because the read-time
 * overlay (issue #19) rebuilds every catalogued model from the snapshot; without
 * it that rebuild would undo the endpoint's numbers on the next read.
 */

import type { ImageModel, Model } from "@earendil-works/pi-ai";
import type { ThinkingLevelMap, OpenAICompletionsCompat } from "@earendil-works/pi-ai";
import { withProviderAttribution } from "./attribution.ts";
import { GENERATED_CATALOG_META, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

export { NAN_GENERATED_MODELS };

export type { Model };

/**
 * Serializable model definition in the generated fallback catalog
 * (scripts/models.generated.ts). Lives here so the generator (scripts/) and
 * the runtime share one definition without a circular type alias.
 */
export interface GeneratedModelEntry {
	id: string;
	name: string;
	reasoning: boolean;
	input: ("text" | "image")[];
	cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
	contextWindow: number;
	maxTokens: number;
	/**
	 * Reasoning effort values as declared by NaN docs.
	 * An empty array means the parameter is accepted but depth is not
	 * adjustable by the user — the model manages its own reasoning depth.
	 * An undefined array means the field was not set (legacy / uncatalogued).
	 */
	reasoningEffortValues?: string[];
	/**
	 * Mapping from pi-ai's user-facing thinking levels to model-specific effort
	 * strings. When `reasoning: "off"` maps to undefined in pi-ai,
	 * thinkingLevelMap.off supplies the effort value that NaN understands
	 * (e.g. "none" for deepseek-v4-flash, "minimal" for glm5.3-flash).
	 * Without this, no reasoning_effort is sent and NaN does NOT disable
	 * reasoning, causing runaway reasoning (issue #16).
	 */
	thinkingLevelMap?: ThinkingLevelMap;
	/** Compat applied to every NaN-compatible model (LiteLLM-confirmed, see scripts/generate-models.ts). */
	compat?: OpenAICompletionsCompat;
	/** Provenance notes for values overriding models.dev or needing manual confirmation. */
	notes?: string[];
	/**
	 * Raw models.dev model object (provider `nan`) preserved verbatim so every
	 * documented property survives generation — quotas, tiers, release dates,
	 * reasoning options, attachment flags, etc. Informational only.
	 */
	extras?: Record<string, unknown>;
}

/** pi-ai streaming API used for every NaN-compatible provider. */
export const NAN_COMPAT_API = "openai-completions" as const;

/**
 * Conservative limits for live IDs with no generated capability match.
 * Mirrors the `?? 128000` / `?? 4096` defaults in custom-provider.md's
 * dynamic-discovery example: a safe request envelope, not a capability claim.
 */
export const UNKNOWN_MODEL_LIMITS = { contextWindow: 128_000, maxTokens: 4_096 } as const;

/** Timeout for the live /models fetch; matches the pi-synthetic-provider precedent (~3s). */
export const DEFAULT_MODELS_TIMEOUT_MS = 3_000;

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
	"qwen3-embedding":
		"embedding endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	rerank:
		"rerank endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	kokoro:
		"text-to-speech (TTS) endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	whisper:
		"speech-to-text (STT) endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	"flux-2-klein":
		"image generation endpoint (https://nan.builders/docs/models, checked 2026-10-01) — not a chat model",
	"qwen-image-2.1":
		"image-generation model (text→image; output modality image) documented in https://nan.builders/docs/models and https://nan.builders/openapi.json (checked 2026-09-29) — not a chat model, out of the static chat catalog (models.dev reports limit.output 0)",
	"minimax-h3":
		"video-generation model (output modality video): listed by the live GET https://api.nan.builders/v1/models with owned_by \"nan\" (checked 2026-11-10) next to flux-2-klein and qwen-image-2.1, and models.dev (vercel/minimax/minimax-h3, \"MiniMax H3\", https://models.dev/api.json, checked 2026-11-10) reports output video — not a chat model",
} as const;

export interface CatalogSource {
	/** Provider id as registered in pi, e.g. "nan". */
	providerId: string;
	/** OpenAI-compatible base URL including version path, e.g. "https://api.nan.builders/v1". */
	baseUrl: string;
}

/** Convert a generated catalog entry into a pi-ai Model for the given provider. */
// ── Catalog-built marker (issue #65) ────────────────────────────────────────

/**
 * Bumped whenever the discovered capabilities are replaced or dropped. Models
 * built from the catalog are tagged with the generation they were built under
 * (see `markCatalogBuilt`), so a caps change invalidates every one of them and
 * the next read re-applies the endpoint's numbers.
 */
let liveCapsGeneration = 0;

/**
 * Objects this module built from the generated catalog, tagged with the live-caps
 * generation in force at build time. The read path (issue #65) uses this to know
 * that a served model already carries catalog capability data, so rebuilding it
 * would be a no-op — without ever comparing capability fields, which would drift
 * the day `toModel` grows one.
 */
const catalogBuilt = new WeakMap<object, number>();

function markCatalogBuilt<T extends object>(model: T): T {
	catalogBuilt.set(model, liveCapsGeneration);
	return model;
}

/**
 * True when `model` was built by this module under the live-caps generation
 * still in force, i.e. catalog data (and any discovered limits) is already on
 * it. A persisted entry restored by pi is never tagged, so it always takes the
 * read-time overlay — the issue #19 behaviour this enables keeping.
 */
export function isCatalogCurrent(model: object): boolean {
	return catalogBuilt.get(model) === liveCapsGeneration;
}

export function toModel(entry: GeneratedModelEntry, source: CatalogSource): Model<"openai-completions"> {
	const model: Model<"openai-completions"> = {
		id: entry.id,
		name: entry.name,
		api: NAN_COMPAT_API,
		provider: source.providerId,
		baseUrl: source.baseUrl,
		reasoning: entry.reasoning,
		input: [...entry.input],
		cost: { ...entry.cost },
		contextWindow: entry.contextWindow,
		maxTokens: entry.maxTokens,
		...(entry.compat ? { compat: { ...entry.compat } } : {}),
		...(entry.thinkingLevelMap ? { thinkingLevelMap: { ...entry.thinkingLevelMap } } : {}),
	};
	return markCatalogBuilt(withProviderAttribution(model));
}

/** The generated fallback catalog as pi-ai Models for the given provider. */
export function baselineModels(source: CatalogSource): Model<"openai-completions">[] {
	// Defensive: the generated baseline never contains non-chat ids today,
	// but the invariant must hold on every path (issue #15).
	//
	// Issue #65 correction (EXTERNAL VERIFY advisory 2): a baseline built while
	// endpoint live-caps already exist must carry them — the read path serves a
	// marked-current baseline untouched, so an uncapped build would answer with
	// the snapshot where the pre-change chain applied `applyLiveCapabilities` on
	// every read. The capped copy is re-marked because `catalogBuilt` is keyed
	// by object identity. With no caps in force this is a no-op (same objects).
	return NAN_GENERATED_MODELS.filter(
		(entry) => !NON_CHAT_MODEL_IDS[entry.id],
	).map((entry) => markCatalogBuilt(applyLiveCapabilities(toModel(entry, source))));
}

export interface LiveModelListOptions {
	baseUrl: string;
	/** Optional bearer key. NaN's /models returns 401 without one. */
	apiKey?: string;
	timeoutMs?: number;
	/** Injectable for tests; defaults to global fetch. */
	fetchImpl?: typeof fetch;
}

/**
 * One row of NaN's `GET /models` as far as this provider reads it.
 *
 * Verified 2026-12-04 against the live endpoint: rows carry `mode` and, on
 * most chat models, `max_input_tokens` / `max_output_tokens`. These are the
 * gateway's own numbers, so they describe a model the day it is launched — no
 * package release, no docs parse, no models.dev mirror in the middle. Rows
 * without the fields stay capability-less; nothing is inferred.
 */
export interface LiveModelCapabilities {
	id: string;
	/** `chat`, `embedding`, `rerank`, `audio_speech`, `audio_transcription`, … */
	mode?: string;
	contextWindow?: number;
	maxTokens?: number;
}

/**
 * `mode` values that can never be a chat model. A row with a different
 * non-empty `mode` is excluded the same way; rows without `mode` (image and
 * video models today) fall back to `NON_CHAT_MODEL_IDS`.
 */
const NON_CHAT_MODES = new Set(["embedding", "rerank", "audio_speech", "audio_transcription"]);

function positiveTokenCount(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function parseLiveRow(row: unknown): LiveModelCapabilities | undefined {
	if (typeof row !== "object" || row === null) return undefined;
	const record = row as Record<string, unknown>;
	if (typeof record.id !== "string") return undefined;
	const id = record.id.trim();
	if (id.length === 0) return undefined;
	const mode = typeof record.mode === "string" && record.mode.length > 0 ? record.mode : undefined;
	const contextWindow = positiveTokenCount(record.max_input_tokens);
	const maxTokens = positiveTokenCount(record.max_output_tokens);
	return {
		id,
		...(mode ? { mode } : {}),
		...(contextWindow ? { contextWindow } : {}),
		...(maxTokens ? { maxTokens } : {}),
	};
}

/**
 * Fetch `{baseUrl}/models` and keep every capability field the endpoint
 * reports. Rows are de-duplicated by id (first occurrence wins) and keep the
 * server's order.
 *
 * Returns `undefined` on any failure — non-OK status, timeout, malformed or
 * empty body — so callers fall back to the generated catalog instead of
 * failing startup.
 */
export async function listLiveModels(
	options: LiveModelListOptions,
): Promise<LiveModelCapabilities[] | undefined> {
	const { baseUrl, apiKey, timeoutMs = DEFAULT_MODELS_TIMEOUT_MS, fetchImpl = fetch } = options;

	const url = `${baseUrl.replace(/\/+$/, "")}/models`;
	const headers: Record<string, string> = { Accept: "application/json" };
	if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetchImpl(url, { headers, signal: controller.signal });
		if (!response.ok) return undefined;

		const payload = (await response.json()) as { data?: unknown };
		if (!Array.isArray(payload?.data)) return undefined;

		const seen = new Set<string>();
		const models: LiveModelCapabilities[] = [];
		for (const row of payload.data) {
			const parsed = parseLiveRow(row);
			if (!parsed || seen.has(parsed.id)) continue;
			seen.add(parsed.id);
			models.push(parsed);
		}
		// An empty live list is indistinguishable from "endpoint unusable":
		// prefer the generated catalog over an empty registration.
		return models.length > 0 ? models : undefined;
	} catch {
		return undefined;
	} finally {
		clearTimeout(timeoutId);
	}
}

/**
 * Fetch live model IDs from `{baseUrl}/models`.
 *
 * Returns `undefined` on any failure — non-OK status, timeout, malformed or
 * empty body — so callers fall back to the generated catalog instead of
 * failing startup. IDs are trimmed, de-duplicated, and order-preserving.
 */
export async function listLiveModelIds(options: LiveModelListOptions): Promise<string[] | undefined> {
	return (await listLiveModels(options))?.map((model) => model.id);
}

// ── Live capability overlay ────────────────────────────────────────────────

/**
 * Capabilities discovered from the last successful `/models` fetch, keyed by
 * model id. Populated by `resolveCatalog`, read by `applyLiveCapabilities` on
 * every provider read path.
 *
 * The read-time overlay (issue #19) rebuilds every catalogued model from the
 * committed snapshot, which would otherwise undo the endpoint's numbers on
 * the very next read. This map lets the two layers compose: limits come from
 * the endpoint, everything else from the catalog.
 */
let liveCapabilities: Map<string, LiveModelCapabilities> = new Map();

/** Replace the discovered capability map (one wholesale swap per refresh). */
export function setLiveCapabilities(models: readonly LiveModelCapabilities[]): void {
	liveCapsGeneration += 1;
	liveCapabilities = new Map(models.map((model) => [model.id, model]));
}

/** Drop the discovered capabilities (refresh failed, or a test boundary). */
export function resetLiveCapabilities(): void {
	liveCapsGeneration += 1;
	liveCapabilities = new Map();
}

/**
 * Apply the endpoint-reported limits to a chat model. Everything else on the
 * model is left untouched: `reasoning`, `input`, `thinkingLevelMap` and
 * `compat` are capabilities `/models` does not report, so they keep coming
 * from the catalog. A pinned max-tokens ceiling is never raised (issue #20).
 */
export function applyLiveCapabilities<T extends { id: string; api?: string }>(model: T): T {
	if (model.api !== undefined && model.api !== NAN_COMPAT_API) return model;
	const live = liveCapabilities.get(model.id);
	if (!live) return model;
	const chat = model as T & {
		contextWindow?: number;
		maxTokens?: number;
	};
	if (typeof chat.contextWindow !== "number" || typeof chat.maxTokens !== "number") {
		// Only chat models carry a context window; image/classifier models pass by.
		return model;
	}
	const next = { ...chat };
	if (live.contextWindow) next.contextWindow = live.contextWindow;
	if (live.maxTokens) next.maxTokens = live.maxTokens;
	return next as T;
}

export interface MergedCatalog {
	models: Model<"openai-completions">[];
	/** Live IDs resolved against generated capability data. */
	matched: string[];
	/** Allowlisted live IDs kept with unknown capabilities (conservative limits). */
	unknown: string[];
	/**
	 * Live model IDs classified as non-chat and excluded from the registered
	 * model set, in live order. Populated from `NON_CHAT_MODEL_IDS` (issue #15).
	 */
	nonChat: string[];
}

/**
 * Merge live model IDs with the generated capability catalog. Non-chat IDs
 * (from `NON_CHAT_MODEL_IDS`) are excluded and reported in `nonChat`; all
 * other live IDs surface: live IDs with generated data keep their generated
 * capabilities; uncatalogued live IDs get conservative placeholder limits,
 * `reasoning: false`, and zero cost (documented defaults, not invented
 * capabilities).
 */
export function mergeLiveWithGenerated(
	liveIds: readonly string[],
	source: CatalogSource,
	generated: readonly GeneratedModelEntry[] = NAN_GENERATED_MODELS,
	liveCaps: readonly LiveModelCapabilities[] = [],
): MergedCatalog {
	const byId = new Map(generated.map((entry) => [entry.id, entry]));
	const capsById = new Map(liveCaps.map((caps) => [caps.id, caps]));
	const models: Model<"openai-completions">[] = [];
	const matched: string[] = [];
	const unknown: string[] = [];
	const nonChat: string[] = [];

	for (const id of liveIds) {
		// Issue #15: non-chat endpoint ids must never surface as chat models.
		// The endpoint's own `mode` classifies ids the constant does not know yet.
		const liveMode = capsById.get(id)?.mode;
		const nonChatReason =
			NON_CHAT_MODEL_IDS[id] ?? (liveMode !== undefined && liveMode !== "chat" ? `mode: ${liveMode}` : undefined);
		if (nonChatReason) {
			nonChat.push(id);
			continue;
		}
		const entry = byId.get(id);
		if (entry) {
			models.push(withLiveCaps(toModel(entry, source), entry, capsById.get(id)));
			matched.push(id);
		} else {
			// Placeholder for uncatalogued live ids (e.g. new or undocumented):
			// limits are the documented safe envelope and capabilities stay
			// "unknown". The compat keys are the same gateway-behavior flags
			// applied to every catalog model in NAN_COMPAT: the NaN/LiteLLM
			// gateway cuts SSE streams before finish_reason, so supportsFinishReason
			// must stay true (pi-ai then raises the retryable "Stream ended without
			// finish_reason" instead of silently stalling), and
			// supportsUsageInStreaming is true because the live gateway honors
			// `stream_options.include_usage` even though the published schema is
			// silent (issue #7, measured 2026-09-16): the sanitizer forwards the
			// field and pi reports real token counts. A model can still opt out
			// with a models.json override of false.
			// Limits come from the endpoint when it reports them, so a model NaN
			// launches before a catalog update is usable at its real window instead
			// of pi compacting around 128K of a 1M context.
			const caps = capsById.get(id);
			const placeholder: Model<"openai-completions"> = {
				id,
				name: id,
				api: NAN_COMPAT_API,
				provider: source.providerId,
				baseUrl: source.baseUrl,
				reasoning: false,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: caps?.contextWindow ?? UNKNOWN_MODEL_LIMITS.contextWindow,
				maxTokens: caps?.maxTokens ?? UNKNOWN_MODEL_LIMITS.maxTokens,
				compat: { supportsFinishReason: true, supportsUsageInStreaming: true },
			};
			models.push(withProviderAttribution(placeholder));
			unknown.push(id);
		}
	}

	return { models, matched, unknown, nonChat };
}

export interface FetchModelsOptions {
	/** Bearer key for the live fetch, when one is already resolved. */
	apiKey?: string;
	timeoutMs?: number;
	/** Injectable for tests; defaults to global fetch. */
	fetchImpl?: typeof fetch;
}

export interface ResolvedCatalog {
	/** Live IDs × generated capability data; the generated catalog when live fetch fails. */
	models: Model<"openai-completions">[];
	/**
	 * Live model IDs from the provider's /models endpoint when the fetch
	 * succeeded — the authoritative per-key list (what your NaN membership can
	 * actually use, e.g. a model the key's membership cannot call is absent). `undefined`
	 * when the live fetch failed and the generated fallback was used.
	 */
	liveIds: Set<string> | undefined;
	/** Allowlisted live IDs kept with unknown capabilities (present only when liveIds is set). */
	unknownIds: string[];
	/**
	 * Live model IDs classified as non-chat and excluded from the registered
	 * model set (issue #15). Empty when the live fetch failed.
	 */
	nonChatIds: string[];
}

/**
 * Resolve the effective catalog: live `/models` IDs × generated capability
 * data. A successful live fetch is authoritative (tier-aware: it reflects
 * exactly what your NaN key can use); failure degrades to the generated
 * fallback so startup is never blocked. Non-chat IDs are excluded from
 * models and reported in `nonChatIds` (issue #15).
 */
export async function resolveCatalog(
	source: CatalogSource,
	options: FetchModelsOptions = {},
): Promise<ResolvedCatalog> {
	const baseline = baselineModels(source);
	try {
		const live = await listLiveModels({
			baseUrl: source.baseUrl,
			apiKey: options.apiKey,
			timeoutMs: options.timeoutMs,
			fetchImpl: options.fetchImpl,
		});
		if (!live) {
			// A failed refresh must not leave stale limits behind.
			resetLiveCapabilities();
			return { models: baseline, liveIds: undefined, unknownIds: [], nonChatIds: [] };
		}
		setLiveCapabilities(live);
		const liveIds = live.map((model) => model.id);
		const merged = mergeLiveWithGenerated(liveIds, source, NAN_GENERATED_MODELS, live);
		return {
			models: merged.models,
			liveIds: new Set(liveIds),
			unknownIds: merged.unknown,
			nonChatIds: merged.nonChat,
		};
	} catch {
		resetLiveCapabilities();
		return { models: baseline, liveIds: undefined, unknownIds: [], nonChatIds: [] };
	}
}

/**
 * `fetchModels` implementation handed to pi-ai's `createProvider`: live IDs ×
 * generated capability data, falling back to the generated catalog whenever
 * the live endpoint is unreachable, slow, non-OK, malformed, or empty —
 * startup is never blocked by the catalog fetch.
 */
export async function fetchNanCompatibleModels(
	source: CatalogSource,
	options: FetchModelsOptions = {},
): Promise<readonly Model<"openai-completions">[]> {
	return (await resolveCatalog(source, options)).models;
}

/** Metadata of the generated fallback catalog, for diagnostics and docs. */
export function generatedCatalogMeta() {
	return GENERATED_CATALOG_META;
}

// ── Stale catalog overlay (issue #19) ───────────────────────────────────────

/**
 * Build a lookup map from model id to generated catalog entry. Used by
 * `overlayGeneratedCapabilities` so the overlay is a single Map lookup.
 */
export function buildGeneratedCatalogMap(
	generated: readonly GeneratedModelEntry[] = NAN_GENERATED_MODELS,
): Map<string, GeneratedModelEntry> {
	return new Map(generated.map((entry) => [entry.id, entry]));
}

/**
 * Pre-built lookup map for generated chat-catalog entries.
 * Built once at module evaluation time so every read is a true O(1) Map.get.
 * (The doc on `overlayGeneratedCapabilities` previously claimed O(1)
 *  `buildGeneratedCatalogMap` was called on every call — this fixes that.)
 */
const _generatedCatalogMap: Map<string, GeneratedModelEntry> = buildGeneratedCatalogMap();

/**
 * Overlay generated-catalog capability data onto a stored/restored model when
 * the model id exists in the generated catalog (and the model type matches).
 *
 * Returns the generated catalog entry converted to a pi-ai Model via `toModel`
 * when there is an exact id match with the same api (openai-completions).
 * Image models, classifier models, or ids not in the catalog pass through
 * unchanged — the persisted store decides which ids exist, but only the
 * generated catalog decides capability data (issue #19).
 *
 * When `prebuilt` is provided it must be a Map<string, GeneratedModelEntry>
 * keyed by model id for chat entries only. This parameter exists so the
 * provider wrapper can pass a prebuilt map instead of rebuilding it every
 * call (module-level `_generatedCatalogMap` is used when omitted).
 *
 * This function is pure, stateless, and O(1) — a single Map.get lookup.
 * It is called at read time from the provider wrapper so every consumer
 * (pi, the model registry, downstream code) sees the latest capabilities.
 */
export function overlayGeneratedCapabilities(
	model: Model<string> | ImageModel<string>,
	generatedOrPrebuilt?: readonly GeneratedModelEntry[] | Map<string, GeneratedModelEntry>,
): Model<string> | ImageModel<string> {
	if (!("reasoning" in model && "contextWindow" in model)) {
		// ImageModel and ClassifierModel do not have reasoning/contextWindow.
		return model;
	}
	// Resolve the lookup map: prebuilt map > array > module-level singleton.
	const byId: Map<string, GeneratedModelEntry> =
		generatedOrPrebuilt instanceof Map
			? generatedOrPrebuilt
			: Array.isArray(generatedOrPrebuilt)
				? buildGeneratedCatalogMap(generatedOrPrebuilt)
				: _generatedCatalogMap;
	const entry = byId.get(model.id);
	// Only match when the generated catalog has this id AND the api is the
	// chat api (openai-completions). Image models use a different api and
	// a separate static list — they are not in this catalog.
	if (entry && model.api === NAN_COMPAT_API) {
		return withLiveCaps(toModel(entry, { providerId: model.provider, baseUrl: model.baseUrl }), entry);
	}
	return model;
}

/**
 * Overlay the endpoint's limits on a catalog-built model without touching any
 * other capability. The endpoint always wins: it is the gateway answering for
 * the model it is serving right now, while the snapshot only records what was
 * true the day it was generated.
 */
function withLiveCaps(
	model: Model<"openai-completions">,
	entry: GeneratedModelEntry,
	caps?: LiveModelCapabilities,
): Model<"openai-completions"> {
	const live = caps ?? liveCapabilities.get(model.id);
	if (!live) return model;
	const next = { ...model };
	if (live.contextWindow) next.contextWindow = live.contextWindow;
	if (live.maxTokens) next.maxTokens = live.maxTokens;
	return markCatalogBuilt(next);
}

// ── Combined overlay for chat + image models (GAP 1: getAllModels wrapping) ─

/**
 * Internal representation of an overlay entry: either a generated chat entry
 * (GeneratedModelEntry → toModel result) or a baseline image model
 * (ImageModel). Keys are model ids that are unique across chat/image
 * namespaces.
 */
export interface OverlayEntry {
	/** For chat models: the pi-ai Model produced by toModel(entry, source). */
	chat?: Model<string>;
	/** For image models: the ImageModel from baselineImageModels(source). */
	image?: ImageModel<string>;
}

/**
 * Build a combined overlay map keyed by model id. The overlay contains:
 * - For every generated chat model id: the toModel() result (chat entry).
 * - For every baseline image model: the ImageModel itself (image entry).
 *
 * This map is built once at factory time (in withStaleCatalogOverlay) and
 * used by both `getModels` and `getAllModels` wrappers so every read path
 * receives generated-catalog capability data regardless of whether the
 * model is chat or image (issue #19, GAP 1).
 */
export function buildOverlayMap(
	source: CatalogSource,
	generated: readonly GeneratedModelEntry[] = NAN_GENERATED_MODELS,
	imageModels?: ImageModel<string>[],
): Map<string, OverlayEntry> {
	const overlay = new Map<string, OverlayEntry>();
	// Chat models from the generated catalog.
	for (const entry of generated) {
		overlay.set(entry.id, { chat: toModel(entry, source) });
	}
	// Image models from the baseline (these live under a different api id
	// so they cannot coexist as chat entries — ids are unique across types).
	if (imageModels) {
		for (const img of imageModels) {
			overlay.set(img.id, { image: img });
		}
	}
	return overlay;
}

/**
 * Internal model-like shape used by applyOverlay: every model type has id, api,
 * and (for images) a `type` discriminator.
 */
interface _ModelLike {
	id: string;
	api: string;
	type?: string;
}

/**
 * Apply the combined overlay (chat + image) to a single model. Looks up the
 * id in the provided map and returns the overlaid entry when present.
 * Image models (type === "image") receive their ImageModel overlay; chat
 * models receive their generated-catalog entry via `overlayGeneratedCapabilities`.
 * ClassifierModel and other model types pass through unchanged.
 */
export function applyOverlay<T extends _ModelLike>(
	model: T,
	overlay: Map<string, OverlayEntry>,
): T {
	const entry = overlay.get(model.id);
	if (!entry) return model;
	// Image models: return the baseline ImageModel overlay.
	if ((model as _ModelLike).type === "image") {
		return (entry.image ?? model) as T;
	}
	// Chat models: use the standard overlay function (still O(1)), then let the
	// endpoint's own limits win over the committed snapshot — they describe the
	// live gateway, the snapshot only describes the day it was generated.
	if (entry.chat && model.api === NAN_COMPAT_API) {
		// Issue #65: a served entry this module already built (and whose live-caps
		// generation is still current) is exactly what the rebuild would produce,
		// so the read path can serve it untouched instead of allocating a copy.
		if (isCatalogCurrent(model)) return model;
		return applyLiveCapabilities((entry.chat as unknown as T) ?? model);
	}
	return model;
}
