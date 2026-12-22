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
import type {
  ThinkingLevelMap,
  OpenAICompletionsCompat,
} from "@earendil-works/pi-ai";
import { withProviderAttribution } from "./attribution.ts";
import {
  DEDICATED_MODELS_TIMEOUT_MS,
  fetchDedicatedEndpoints,
} from "./gpu/dedicated.ts";
import {
  GENERATED_CATALOG_META,
  NAN_GENERATED_MODELS,
} from "../scripts/models.generated.ts";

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
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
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
  /**
   * pi-ai streaming API this model's requests ride. Default (undefined) is
   * the classic `openai-completions` route; `"openai-responses"` (issue #110)
   * streams through pi-ai's Responses API so the closed GPT trio and
   * `glm5.4` can carry tools with reasoning on. Only these two values are
   * emitted; anything else fails generation.
   */
  api?: "openai-completions" | "openai-responses";
  /**
   * The model's chat function tools are accepted on `/v1/chat/completions`
   * ONLY when the request's effective `reasoning_effort` is `none`
   * (`gpt-6.1-terra`, issue #110). The provider then reads the outgoing
   * payload's own field instead of dropping `tools` unconditionally.
   */
  toolsRequireEffortNone?: boolean;
  /** Chat function tools are rejected on `/v1/chat/completions` for every effort (issue #110 pin). */
  toolsNeverOnChat?: boolean;
  /** Base chat id of a `-responses` twin; the outgoing payload's `model` is rewritten to it (issue #114). */
  twinBaseId?: string;
  /**
   * Prompt-cache lifetimes per retention tier in seconds (pi-ai `ModelPromptCache`).
   * The provider cache-warmer (pi-coding-agent `core/cache-warmer.js`) reads this
   * to schedule refreshes: without a lifetime, `getPromptCacheTtlMs` returns
   * undefined and the warmer reports "cache lifetime unavailable". Recorded only
   * where the gateway's caching behavior was measured (the Claude 5.5 trio, whose
   * rows document `cache_control` caching on /chat/completions; auto-cache
   * replays also measured 2026-12-22 on two other models — the timer tiers are
   * only documented for the Anthropic-native family, so the rest stay unset).
   */
  promptCache?: { short: number; long?: number };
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
export const UNKNOWN_MODEL_LIMITS = {
  contextWindow: 128_000,
  maxTokens: 4_096,
} as const;

/** Timeout for the live /models fetch; matches the pi-synthetic-provider precedent (~3s). */
export const DEFAULT_MODELS_TIMEOUT_MS = 3_000;

/**
 * pi-ai model ids for the account's active Dedicated GPU endpoints start with
 * this prefix (the wire's own stable selector `dedicated/<endpoint_uuid>`;
 * `GET /dedicated/v1/models`, verified 2026-12-21). Chat with them rides the
 * regular `/v1/chat/completions` URL with the personal key, billed to the GPU
 * balance — the sanitizer's dedicated mode keys on this prefix (see
 * `SanitizerOptions.dedicated` in `src/openai-compat-sanitizer.ts`).
 *
 * The prefix is the ROUTE marker, not a compat key: nothing on the shared
 * wire asserts a dedicated id, and the dedicated list rows carry no
 * capability fields at all (OpenAPI `DedicatedModelList.Item`).
 */
export const DEDICATED_MODEL_PREFIX = "dedicated/" as const;

/** Whether a pi-ai model id names a dedicated GPU endpoint. */
export function isDedicatedModelId(id: string): boolean {
  return (
    id.startsWith(DEDICATED_MODEL_PREFIX) &&
    id.length > DEDICATED_MODEL_PREFIX.length
  );
}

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
    'video-generation model (output modality video): listed by the live GET https://api.nan.builders/v1/models with owned_by "nan" (checked 2026-11-10) next to flux-2-klein and qwen-image-2.1, and models.dev (vercel/minimax/minimax-h3, "MiniMax H3", https://models.dev/api.json, checked 2026-11-10) reports output video — not a chat model',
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

/**
 * pi-ai streaming APIs this package serves: the classic completions route and
 * (issue #110) the Responses transport for the closed GPT trio and glm5.4.
 */
export type NanChatApi = "openai-completions" | "openai-responses";

export function toModel(
  entry: GeneratedModelEntry,
  source: CatalogSource,
): Model<"openai-completions"> {
  // The declared type stays the completions model: the whole catalog layer
  // (MergedCatalog, the store overlay, the factory signature and every frozen
  // test pin) is typed on it. A twin carries runtime api "openai-responses"
  // (issue #110) — pi-ai dispatches on that field — but pi-ai's Model type
  // parameterises compat by api, so an honest union here would widen every
  // consumer's compat to a union type. The cast is the seam; the api map in
  // the provider factory is the consumer that needs the runtime value.
  const api = (entry.api ?? NAN_COMPAT_API) as "openai-completions";
  const model = {
    id: entry.id,
    name: entry.name,
    api,
    provider: source.providerId,
    baseUrl: source.baseUrl,
    reasoning: entry.reasoning,
    input: [...entry.input],
    cost: { ...entry.cost },
    contextWindow: entry.contextWindow,
    maxTokens: entry.maxTokens,
    ...(entry.compat ? { compat: { ...entry.compat } } : {}),
    ...(entry.promptCache ? { promptCache: { ...entry.promptCache } } : {}),
    ...(entry.thinkingLevelMap
      ? { thinkingLevelMap: { ...entry.thinkingLevelMap } }
      : {}),
  } as Model<"openai-completions">;
  return markCatalogBuilt(withProviderAttribution(model));
}

/** The generated fallback catalog as pi-ai Models for the given provider. */
export function baselineModels(
  source: CatalogSource,
): Model<"openai-completions">[] {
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
  ).map((entry) =>
    markCatalogBuilt(applyLiveCapabilities(toModel(entry, source))),
  );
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
 * Verified 2026-12-11 against the live endpoint (28 rows): every capability
 * row publishes `display_name`, `context_window`, `max_input_tokens`,
 * `max_output_tokens`, `max_tokens_semantics`, `mode`,
 * `reasoning_effort_levels` and the `supports_*` flags (issue #101). These are
 * the gateway's own numbers and claims, so they describe a model the day it is
 * launched — no package release, no docs parse, no models.dev mirror in the
 * middle.
 *
 * Tri-state, never `boolean | undefined` conflated with `false` (issue #101
 * S3): a `supports_*` value of `true` is recorded, `false` is recorded, and
 * `null`/absent/ill-typed is *unmeasured*. The key is then simply absent, so a
 * consumer cannot read "nobody measured it" as "the gateway said no". The
 * measured counterexample: `kimi-k3.1-pro` publishes `null` while being known
 * to support the capability, and `glm5.3` published `null` for
 * mid-conversation system messages while accepting them in place.
 */
export interface LiveModelCapabilities {
  id: string;
  /** `chat`, `embedding`, `rerank`, `audio_speech`, `audio_transcription`, `image_generation`, `video_generation`, … */
  mode?: string;
  /** The gateway's display name, e.g. "Qwen 4 35B A3B". */
  displayName?: string;
  contextWindow?: number;
  maxTokens?: number;
  /** `total` (bounds reasoning + answer) or `visible_answer` (issue #34 shape). */
  maxTokensSemantics?: string;
  /** The effort ladder the gateway ACCEPTS, applied-as aliases included. */
  reasoningEffortLevels?: string[];
  /**
   * The request routes that accept function tools on this model (addendum
   * 2026-12-14, `function_calling_endpoints`), e.g.
   * `["/v1/chat/completions", "/v1/responses"]` or `["/v1/responses"]`.
   *
   * This distinguishes "the model supports tools" from "this endpoint accepts
   * tools": pi-ai's `openai-completions` speaks `/v1/chat/completions` only, so
   * a chat model whose list omits it has to be served tools-less. Absent means
   * *unmeasured* — the row asserted nothing, so nothing is concluded (the same
   * tri-state rule the `supports_*` flags follow).
   */
  functionCallingEndpoints?: string[];
  supportsVision?: boolean;
  supportsReasoning?: boolean;
  supportsNoneReasoningEffort?: boolean;
  supportsMidConversationSystem?: boolean;
  supportsToolChoice?: boolean;
  supportsFunctionCalling?: boolean;
  supportsParallelFunctionCalling?: boolean;
  supportsResponseSchema?: boolean;
  supportsJsonObject?: boolean;
  /** `true` only on `mimo-v2.6-flash`. pi's `Model.input` cannot express audio. */
  supportsAudioInput?: boolean;
}

/**
 * `mode` values that can never be a chat model. A row with a different
 * non-empty `mode` is excluded the same way; rows without `mode` fall back to
 * `NON_CHAT_MODEL_IDS`.
 *
 * `image_generation` and `video_generation` were missing until issue #101: the
 * endpoint classifies `flux-2-klein`/`qwen-image-2.1` and `minimax-h3` with
 * them, and only their individual `NON_CHAT_MODEL_IDS` rows kept them out — so
 * a new image or video model would have surfaced as a chat model with a
 * 128K/4K placeholder.
 */
export const NON_CHAT_MODES: ReadonlySet<string> = new Set([
  "embedding",
  "rerank",
  "audio_speech",
  "audio_transcription",
  "image_generation",
  "video_generation",
]);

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
export const MEASURED_PINS: Readonly<
  Record<string, { contextWindow?: number; maxTokens?: number }>
> = {
  "mimo-v2.6-flash": { contextWindow: 1_048_576 },
};

/** Apply a measured pin over the wire's numbers for one id. */
function applyMeasuredPin<
  T extends { id: string; contextWindow?: number; maxTokens?: number },
>(model: T, pinId: string = model.id): T {
  const pin = MEASURED_PINS[pinId];
  if (!pin) return model;
  const next = { ...model };
  if (pin.contextWindow !== undefined) next.contextWindow = pin.contextWindow;
  if (pin.maxTokens !== undefined) next.maxTokens = pin.maxTokens;
  return next;
}

function positiveTokenCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/** A `supports_*` cell: `true`/`false` are measurements, anything else is absent. */
function triStateFlag(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

/**
 * A wire string list keeps only its non-empty string members; an empty result
 * is no list (tri-state: absent/ill-typed are *unmeasured*, not `[]`).
 */
function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    )
    .map((item) => item.trim());
  return items.length > 0 ? items : undefined;
}

function parseLiveRow(row: unknown): LiveModelCapabilities | undefined {
  if (typeof row !== "object" || row === null) return undefined;
  const record = row as Record<string, unknown>;
  if (typeof record.id !== "string") return undefined;
  const id = record.id.trim();
  if (id.length === 0) return undefined;
  const mode = nonEmptyString(record.mode);
  const displayName = nonEmptyString(record.display_name);
  // `max_input_tokens` is the per-key input ceiling; `context_window` is the
  // model's own window. The endpoint publishes both, and three chat rows carry
  // only the second (2026-12-11: `mimo-v2.6-flash`, `qwen3.6`, `gemma4`), so the
  // narrower per-key value wins where both exist and the window answers where it
  // does not (issue #101 S1).
  const contextWindow =
    positiveTokenCount(record.max_input_tokens) ??
    positiveTokenCount(record.context_window);
  const maxTokens = positiveTokenCount(record.max_output_tokens);
  const maxTokensSemantics = nonEmptyString(record.max_tokens_semantics);
  const levels = stringList(record.reasoning_effort_levels);
  const endpoints = stringList(record.function_calling_endpoints);
  const vision = triStateFlag(record.supports_vision);
  const reasoning = triStateFlag(record.supports_reasoning);
  const noneEffort = triStateFlag(record.supports_none_reasoning_effort);
  const midConvoSystem = triStateFlag(record.supports_mid_conversation_system);
  const toolChoice = triStateFlag(record.supports_tool_choice);
  const functionCalling = triStateFlag(record.supports_function_calling);
  const parallelFunctionCalling = triStateFlag(
    record.supports_parallel_function_calling,
  );
  const responseSchema = triStateFlag(record.supports_response_schema);
  const jsonObject = triStateFlag(record.supports_json_object);
  const audioInput = triStateFlag(record.supports_audio_input);
  return {
    id,
    ...(mode ? { mode } : {}),
    ...(displayName ? { displayName } : {}),
    ...(contextWindow ? { contextWindow } : {}),
    ...(maxTokens ? { maxTokens } : {}),
    ...(maxTokensSemantics ? { maxTokensSemantics } : {}),
    ...(levels ? { reasoningEffortLevels: levels } : {}),
    ...(endpoints ? { functionCallingEndpoints: endpoints } : {}),
    ...(vision !== undefined ? { supportsVision: vision } : {}),
    ...(reasoning !== undefined ? { supportsReasoning: reasoning } : {}),
    ...(noneEffort !== undefined
      ? { supportsNoneReasoningEffort: noneEffort }
      : {}),
    ...(midConvoSystem !== undefined
      ? { supportsMidConversationSystem: midConvoSystem }
      : {}),
    ...(toolChoice !== undefined ? { supportsToolChoice: toolChoice } : {}),
    ...(functionCalling !== undefined
      ? { supportsFunctionCalling: functionCalling }
      : {}),
    ...(parallelFunctionCalling !== undefined
      ? { supportsParallelFunctionCalling: parallelFunctionCalling }
      : {}),
    ...(responseSchema !== undefined
      ? { supportsResponseSchema: responseSchema }
      : {}),
    ...(jsonObject !== undefined ? { supportsJsonObject: jsonObject } : {}),
    ...(audioInput !== undefined ? { supportsAudioInput: audioInput } : {}),
  };
}

/**
 * Derive the `thinkingLevelMap` a live row implies (issue #101 S4).
 *
 * The rule is cited, not invented: `supports_none_reasoning_effort` is the
 * gateway's own statement about whether `reasoning_effort: none` stops the
 * reasoning phase. `true` → `off` sends `none`. `false` → the gateway applies
 * something else instead of refusing, and the measured application is
 * `minimal` (issue #16 on glm5.3-flash: `none` produced 13,382 reasoning tokens
 * while `minimal` produced 38; re-confirmed 2026-12-11, `none` accepted and
 * applied as `minimal`). No flag and no ladder → no map at all, which leaves
 * `reasoning: off` sending nothing (the kimi-k3.1-pro / deepseek-v4-pro shape,
 * where the aliases are documented as NOT mapped).
 *
 * `xhigh` and `max` get identity entries only when the row declares them: pi-ai
 * lists those two levels only when the map names them, so the entries widen
 * what pi offers without inventing a level the gateway never advertised.
 */
function deriveThinkingLevelMap(
  caps: LiveModelCapabilities,
): ThinkingLevelMap | undefined {
  const levels = caps.reasoningEffortLevels;
  if (!levels || levels.length === 0) return undefined;
  if (caps.supportsNoneReasoningEffort === undefined) return undefined;
  const map: ThinkingLevelMap = {
    off: caps.supportsNoneReasoningEffort ? "none" : "minimal",
  };
  if (levels.includes("xhigh")) map.xhigh = "xhigh";
  if (levels.includes("max")) map.max = "max";
  return map;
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
  const {
    baseUrl,
    apiKey,
    timeoutMs = DEFAULT_MODELS_TIMEOUT_MS,
    fetchImpl = fetch,
  } = options;

  const url = `${baseUrl.replace(/\/+$/, "")}/models`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers,
      signal: controller.signal,
    });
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
export async function listLiveModelIds(
  options: LiveModelListOptions,
): Promise<string[] | undefined> {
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
export function setLiveCapabilities(
  models: readonly LiveModelCapabilities[],
): void {
  liveCapsGeneration += 1;
  liveCapabilities = new Map(models.map((model) => [model.id, model]));
}

/** Drop the discovered capabilities (refresh failed, or a test boundary). */
export function resetLiveCapabilities(): void {
  liveCapsGeneration += 1;
  liveCapabilities = new Map();
}

/**
 * The model fields a present wire value may override (S15's third rung).
 * Everything here is a field `/v1/models` measures; a cell the row omits is
 * *unmeasured* and must leave the catalog value alone.
 */
interface WireCapableModel {
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  input?: readonly ("text" | "image")[];
  thinkingLevelMap?: ThinkingLevelMap;
  compat?: Record<string, unknown>;
}

function sameInput(
  current: readonly string[] | undefined,
  wanted: readonly string[],
): boolean {
  if (!current || current.length !== wanted.length) return false;
  return current.every((value, index) => value === wanted[index]);
}

/**
 * The thinking-level map a live row implies for a model that already has one.
 *
 * The wire's `reasoning_effort_levels` is the list the gateway *accepts*, so it
 * decides which opt-in levels (`xhigh`, `max`) pi can offer — pi-ai lists those
 * two only when the map names them. The applied value a level already carries
 * stays: D-101-08 records that the map encodes meaning (`mimo` `minimal` is
 * applied as `low`) while the wire only says the alias is accepted. The off
 * entry follows `supports_none_reasoning_effort` when the row asserts it.
 */
function wireThinkingLevelMap(
  current: ThinkingLevelMap | undefined,
  live: LiveModelCapabilities,
): ThinkingLevelMap | undefined {
  const levels = live.reasoningEffortLevels;
  if (!levels || levels.length === 0) return current;
  const map: ThinkingLevelMap = { ...(current ?? {}) };
  if (live.supportsNoneReasoningEffort !== undefined) {
    map.off = live.supportsNoneReasoningEffort ? "none" : "minimal";
  }
  for (const level of ["xhigh", "max"] as const) {
    if (levels.includes(level) && map[level] === undefined) map[level] = level;
  }
  return map;
}

function sameLevelMap(
  a: ThinkingLevelMap | undefined,
  b: ThinkingLevelMap | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (
      (a as Record<string, unknown>)[key] !==
      (b as Record<string, unknown>)[key]
    )
      return false;
  }
  return true;
}

/**
 * Apply every value the live row measures over a chat model (issue #101
 * addendum 2026-12-14, the precedence contract).
 *
 * A present, well-typed wire value wins over the catalog: `context_window` /
 * `max_output_tokens`, `supports_reasoning` → `reasoning`, `supports_vision` →
 * `input`, the accepted effort ladder → the opt-in levels the map offers, and
 * `supports_mid_conversation_system` → the compat flag (both directions, so a
 * measured `false` also wins). A `null`/absent cell changes nothing: absence is
 * *unmeasured*, and falling through to the catalog is the only safe reading.
 *
 * The caller's object is returned untouched when nothing differs — the healthy
 * path keeps its identity allocation-free (issue #65).
 */
function applyWireCapabilities<T extends { id: string }>(
  model: T,
  live: LiveModelCapabilities,
): T {
  const current = model as unknown as WireCapableModel;
  let next: WireCapableModel | undefined;
  const writable = (): WireCapableModel => (next ??= { ...current });

  if (
    typeof current.contextWindow === "number" &&
    live.contextWindow !== undefined &&
    current.contextWindow !== live.contextWindow
  ) {
    writable().contextWindow = live.contextWindow;
  }
  if (
    typeof current.maxTokens === "number" &&
    live.maxTokens !== undefined &&
    current.maxTokens !== live.maxTokens
  ) {
    writable().maxTokens = live.maxTokens;
  }
  if (
    live.supportsReasoning !== undefined &&
    current.reasoning !== live.supportsReasoning
  ) {
    writable().reasoning = live.supportsReasoning;
  }
  if (live.supportsVision !== undefined) {
    const wanted: ("text" | "image")[] = live.supportsVision
      ? ["text", "image"]
      : ["text"];
    if (!sameInput(current.input, wanted)) writable().input = wanted;
  }
  if (live.supportsMidConversationSystem !== undefined) {
    const compat = current.compat ?? {};
    if (
      compat.supportsMidConvoSystemMessages !==
      live.supportsMidConversationSystem
    ) {
      writable().compat = {
        ...compat,
        supportsMidConvoSystemMessages: live.supportsMidConversationSystem,
      };
    }
  }
  const map = wireThinkingLevelMap(current.thinkingLevelMap, live);
  if (
    map !== current.thinkingLevelMap &&
    !sameLevelMap(current.thinkingLevelMap, map)
  ) {
    writable().thinkingLevelMap = map;
  }
  return ((next as T | undefined) ?? model) as T;
}

/**
 * Answer whether the live row says `/v1/chat/completions` accepts function
 * tools (issue #101 addendum 2026-12-14).
 *
 * `undefined` means the row published no endpoint list — unmeasured — so the
 * caller must keep its tools. pi-ai's `openai-completions` speaks that route
 * only, which is why a row that lists `/v1/responses` alone has to be served
 * tools-less instead of answering the gateway's 400 `param=tools`.
 */
export function chatCompletionsToolsFor(modelId: string): boolean | undefined {
  const endpoints = liveCapabilities.get(modelId)?.functionCallingEndpoints;
  if (!endpoints) return undefined;
  return endpoints.includes("/v1/chat/completions");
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
export type ChatCompletionsToolPolicy =
  "keep" | "drop" | "drop-unless-effort-none";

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

const effortNoneToolModels = (): ReadonlySet<string> => catalogToolPolicyPins();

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
  if (effortNoneToolModels().has(modelId)) return "drop-unless-effort-none";
  if (catalogToolPolicyNeverOnChatPins().has(modelId)) return "drop";
  return "keep";
}

/**
 * Base chat id of a `-responses` twin (issue #114): `undefined` for anything
 * else, so the caller only rewrites the ids that carry a `twinBaseId` pin.
 */
export function responsesTwinBaseId(modelId: string): string | undefined {
  if (!modelId.endsWith("-responses")) return undefined;
  const entry = NAN_GENERATED_MODELS.find(
    (candidate) => candidate.id === modelId,
  );
  return entry?.twinBaseId;
}

export function chatCompletionsToolPolicyFor(
  modelId: string,
): ChatCompletionsToolPolicy {
  const endpoints = liveCapabilities.get(modelId)?.functionCallingEndpoints;
  if (!endpoints) return catalogFallbackToolPolicy(modelId);
  if (endpoints.includes("/v1/chat/completions")) return "keep";
  return effortNoneToolModels().has(modelId)
    ? "drop-unless-effort-none"
    : "drop";
}

/**
 * Apply the endpoint's measured values to a chat model (the precedence
 * contract, issue #101 addendum 2026-12-14).
 *
 * Order, highest first: user configuration (`models.json`, the mid-convo
 * kill-switch — both compose outside this function), `MEASURED_PINS` (applied
 * last here), the present wire values this function writes, then the catalog
 * the model already carries. A pinned max-tokens ceiling is never raised
 * (issue #20); each limit is applied on its own (issue #101 verify advisory 1),
 * and the non-chat guard is the wire's own `mode`, not the shape of the model —
 * an embedding or image row carries numbers too, and none of them may ever land
 * on a chat model.
 */
export function applyLiveCapabilities<T extends { id: string; api?: string }>(
  model: T,
): T {
  const isResponses = model.api === "openai-responses";
  if (model.api !== undefined && model.api !== NAN_COMPAT_API && !isResponses)
    return model;
  const baseId = isResponses ? responsesTwinBaseId(model.id) : undefined;
  const live =
    liveCapabilities.get(model.id) ??
    (baseId ? liveCapabilities.get(baseId) : undefined);
  if (!live) return model;
  if (live.mode !== undefined && live.mode !== "chat") return model;
  // A measured pin wins over the advertised number, and only for the model it
  // describes (issue #101 S6: mimo-v2.6-flash clamps at 2^20, not 1,050,000).
  return applyMeasuredPin(
    applyWireCapabilities(model, live),
    baseId ?? model.id,
  ) as T;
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
  /**
   * Active Dedicated GPU endpoint ids surfaced as chat models
   * (issue #120 S10.3 follow-up), in dedicated-list order.
   */
  dedicated: string[];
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
  dedicated?: readonly { id: string; base_model?: string }[],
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
      NON_CHAT_MODEL_IDS[id] ??
      (liveMode !== undefined && liveMode !== "chat"
        ? `mode: ${liveMode}`
        : undefined);
    if (nonChatReason) {
      nonChat.push(id);
      continue;
    }
    const entry = byId.get(id);
    const caps = capsById.get(id);
    if (entry) {
      models.push(withLiveCaps(toModel(entry, source), entry, caps));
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
      //
      // Capabilities come from the endpoint too (issue #101 S4): the row now
      // publishes `supports_reasoning`, `supports_vision`, the effort ladder
      // and `supports_none_reasoning_effort`, so a model NaN launches tomorrow
      // is fully usable with no package release. A capability the row does not
      // assert stays unclaimed — `reasoning: false` and text-only input are
      // still the answer for a row that says nothing, because that is the
      // conservative reading of "unmeasured", not a claim about the model.
      const reasoning = caps?.supportsReasoning === true;
      const thinkingLevelMap = caps ? deriveThinkingLevelMap(caps) : undefined;
      const placeholder: Model<"openai-completions"> = {
        id,
        name: caps?.displayName ?? id,
        api: NAN_COMPAT_API,
        provider: source.providerId,
        baseUrl: source.baseUrl,
        reasoning,
        input: caps?.supportsVision === true ? ["text", "image"] : ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow:
          caps?.contextWindow ?? UNKNOWN_MODEL_LIMITS.contextWindow,
        maxTokens: caps?.maxTokens ?? UNKNOWN_MODEL_LIMITS.maxTokens,
        ...(thinkingLevelMap ? { thinkingLevelMap } : {}),
        compat: {
          supportsFinishReason: true,
          supportsUsageInStreaming: true,
          // The endpoint's own assertion (issue #101 advisory 3): a new model that
          // keeps mid-conversation system messages gets that without a release.
          ...(caps?.supportsMidConversationSystem === true
            ? { supportsMidConvoSystemMessages: true }
            : {}),
        },
      };
      models.push(withProviderAttribution(applyMeasuredPin(placeholder)));
      unknown.push(id);
    }
  }

  // Issue #110: a `-responses` twin surfaces exactly while its base chat model
  // is a live id. NaN's /models row describes the upstream model, so the twin
  // never has a row of its own — the catalog decides its capabilities, the
  // base id decides its availability. A twin whose base is not live (retired,
  // or not on this key's membership) disappears with it.
  const liveIdSet = new Set(liveIds);
  const twinSuffix = "-responses";
  for (const entry of generated) {
    if ((entry.api ?? NAN_COMPAT_API) !== "openai-responses") continue;
    if (!entry.id.endsWith(twinSuffix)) continue;
    if (liveIdSet.has(entry.id)) continue; // NaN itself lists it (never seen)
    const baseId = entry.id.slice(0, -twinSuffix.length);
    if (!liveIdSet.has(baseId)) continue;
    // Defensive: never re-push a twin already surfaced through its own row.
    if (models.some((model) => model.id === entry.id)) continue;
    const twin = withLiveCaps(
      toModel(entry, source),
      entry,
      capsById.get(baseId),
    );
    models.push(twin);
    matched.push(entry.id);
  }

  // Dedicated GPU endpoints (issue #120 S10.3 follow-up): each active
  // endpoint surfaces as a chat model with a placeholder envelope. The list
  // row publishes no capability fields (OpenAPI `DedicatedModelList.Item`:
  // id/object/created/owned_by/base_model only), so none are invented — the
  // name comes from `base_model` when present. A duplicated row keeps its
  // first occurrence; a row already surfaced by the shared live list (never
  // observed: dedicated ids stay out of `/v1/models`) is never re-pushed.
  const dedicatedBook: string[] = [];
  if (dedicated && dedicated.length > 0) {
    const surfaced = new Set(models.map((model) => model.id));
    const seenDedicated = new Set<string>();
    for (const row of dedicated) {
      if (
        typeof row?.id !== "string" ||
        !isDedicatedModelId(row.id) ||
        seenDedicated.has(row.id)
      )
        continue;
      seenDedicated.add(row.id);
      if (surfaced.has(row.id)) {
        dedicatedBook.push(row.id);
        continue;
      }
      const placeholder: Model<"openai-completions"> = {
        id: row.id,
        // The selector name the owner asked for ("tu modelo"): the HF
        // repository when the row carries it, the raw selector otherwise.
        name:
          typeof row.base_model === "string" && row.base_model.trim() !== ""
            ? row.base_model
            : row.id,
        api: NAN_COMPAT_API,
        provider: source.providerId,
        baseUrl: source.baseUrl,
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: UNKNOWN_MODEL_LIMITS.contextWindow,
        maxTokens: UNKNOWN_MODEL_LIMITS.maxTokens,
        compat: {
          // Same gateway-behavior flags as every shared placeholder: the
          // LiteLLM gateway cuts SSE streams before finish_reason (#2) and
          // honors stream_options.include_usage (#7).
          supportsFinishReason: true,
          supportsUsageInStreaming: true,
        },
      };
      models.push(withProviderAttribution(placeholder));
      matched.push(row.id);
      dedicatedBook.push(row.id);
    }
  }

  return { models, matched, unknown, nonChat, dedicated: dedicatedBook };
}

export interface FetchModelsOptions {
  /** Bearer key for the live fetch, when one is already resolved. */
  apiKey?: string;
  timeoutMs?: number;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /**
   * Override for the Dedicated GPU list read's bearer key; defaults to
   * `apiKey` — the SAME personal NaN key authorizes both reads
   * (2026-12-21 correction, NaN support). Tests inject it to keep the two
   * reads distinguishable.
   */
  gpuApiKey?: string;
  /**
   * Injectable reader for the Dedicated GPU list (issue #120 S10.3
   * follow-up); defaults to `fetchDedicatedEndpoints`. Tests inject here to
   * keep the suite offline.
   */
  dedicatedReader?: typeof fetchDedicatedEndpoints;
  /** Timeout for the dedicated list read; defaults to the #120 constant (10 s). */
  dedicatedTimeoutMs?: number;
  /** Base URL override for the dedicated list; defaults to the validated inference base URL. */
  dedicatedBaseUrl?: string;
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
  /**
   * Active Dedicated GPU endpoint ids surfaced as chat models
   * (issue #120 S10.3 follow-up). Empty when the dedicated read degraded
   * (401/403/empty/transport) or no key was available.
   */
  dedicatedIds: string[];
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
  // Dedicated GPU endpoints (issue #120 S10.3 follow-up): read the dedicated
  // list, independent of the shared fetch, with the SAME personal key
  // (2026-12-21 correction, NaN support). On any degradation (401/403 no
  // access — e.g. no active subscription, empty list, transport error) the
  // merge is empty: never a startup failure, never a phantom model.
  const dedicatedKey = options.gpuApiKey ?? options.apiKey;
  const dedicatedEndpoints: { id: string; base_model?: string }[] = [];
  if (dedicatedKey) {
    try {
      const dedicated = await (
        options.dedicatedReader ?? fetchDedicatedEndpoints
      )({
        apiKey: dedicatedKey,
        fetchImpl: options.fetchImpl,
        timeoutMs: options.dedicatedTimeoutMs ?? DEDICATED_MODELS_TIMEOUT_MS,
        ...(options.dedicatedBaseUrl !== undefined
          ? { baseUrl: options.dedicatedBaseUrl }
          : {}),
      });
      if (dedicated.ok) dedicatedEndpoints.push(...dedicated.endpoints);
    } catch {
      // Silent degradation: the shared catalog stands alone.
    }
  }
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
      // A degraded shared fetch never blocks the dedicated merge: the
      // dedicated list is still current (it was just read) and is merged
      // over the unmodified baseline.
      if (dedicatedEndpoints.length === 0) {
        return {
          models: baseline,
          liveIds: undefined,
          unknownIds: [],
          nonChatIds: [],
          dedicatedIds: [],
        };
      }
      const merged = mergeLiveWithGenerated(
        [],
        source,
        NAN_GENERATED_MODELS,
        [],
        dedicatedEndpoints,
      );
      return {
        models: merged.models,
        liveIds: undefined,
        unknownIds: [],
        nonChatIds: [],
        dedicatedIds: merged.dedicated,
      };
    }
    setLiveCapabilities(live);
    const liveIds = live.map((model) => model.id);
    const merged = mergeLiveWithGenerated(
      liveIds,
      source,
      NAN_GENERATED_MODELS,
      live,
      dedicatedEndpoints,
    );
    return {
      models: merged.models,
      liveIds: new Set(liveIds),
      unknownIds: merged.unknown,
      nonChatIds: merged.nonChat,
      dedicatedIds: merged.dedicated,
    };
  } catch {
    resetLiveCapabilities();
    if (dedicatedEndpoints.length === 0) {
      return {
        models: baseline,
        liveIds: undefined,
        unknownIds: [],
        nonChatIds: [],
        dedicatedIds: [],
      };
    }
    const merged = mergeLiveWithGenerated(
      [],
      source,
      NAN_GENERATED_MODELS,
      [],
      dedicatedEndpoints,
    );
    return {
      models: merged.models,
      liveIds: undefined,
      unknownIds: [],
      nonChatIds: [],
      dedicatedIds: merged.dedicated,
    };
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
const _generatedCatalogMap: Map<string, GeneratedModelEntry> =
  buildGeneratedCatalogMap();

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
  generatedOrPrebuilt?:
    readonly GeneratedModelEntry[] | Map<string, GeneratedModelEntry>,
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
  // chat apis (openai-completions or the responses twins, issue #110). Image
  // models use a different api and a separate static list — they are not in
  // this catalog.
  if (
    entry &&
    (model.api === NAN_COMPAT_API || model.api === "openai-responses")
  ) {
    return withLiveCaps(
      toModel(entry, { providerId: model.provider, baseUrl: model.baseUrl }),
      entry,
    );
  }
  return model;
}

/**
 * Overlay the endpoint's measured values on a catalog-built model. The
 * endpoint always wins when it publishes a present value: it is the gateway
 * answering for the model it is serving right now, while the snapshot only
 * records what was true the day it was generated (issue #101 addendum, the
 * precedence contract). A cell the row omits keeps the catalog value.
 */
function withLiveCaps(
  model: Model<"openai-completions">,
  entry: GeneratedModelEntry,
  caps?: LiveModelCapabilities,
): Model<"openai-completions"> {
  const baseId = entry.twinBaseId ?? responsesTwinBaseId(model.id);
  const live =
    caps ??
    liveCapabilities.get(model.id) ??
    (baseId ? liveCapabilities.get(baseId) : undefined);
  if (!live) return model;
  return markCatalogBuilt(
    applyMeasuredPin(
      applyWireCapabilities(model, live),
      baseId ?? model.id,
    ) as Model<"openai-completions">,
  );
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
  if (
    entry.chat &&
    (model.api === NAN_COMPAT_API || model.api === "openai-responses")
  ) {
    // Issue #65: a served entry this module already built (and whose live-caps
    // generation is still current) is exactly what the rebuild would produce,
    // so the read path can serve it untouched instead of allocating a copy.
    if (isCatalogCurrent(model)) return model;
    return applyLiveCapabilities((entry.chat as unknown as T) ?? model);
  }
  return model;
}
