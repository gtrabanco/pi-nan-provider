/**
 * Shared factory for OpenAI-compatible providers registered from this package.
 *
 * One implementation, N provider configs. A second provider-specific source
 * file is a smell — add a config entry (see src/providers.ts) and, if needed,
 * catalog data, never a parallel implementation.
 *
 * The resulting provider follows pi-ai's built-in provider shape (see
 * `deepseekProvider()` in pi-ai): `createProvider` + `envApiKeyAuth` + the
 * openai-completions streaming API, with a `fetchModels` overlay that merges
 * the live /models listing (ids, mode and token limits) with the committed
 * catalog snapshot (`scripts/manual-overrides.ts`).
 *
 * pi-ai import rule (see test/extension-load.test.ts): extensions must
 * statically import ONLY the bare `@earendil-works/pi-ai` root. pi's
 * extension loader maps that specifier to the compat entrypoint on every
 * supported runtime (bundled CLI, Node-mode aliases, compiled-binary
 * virtualModules; pi 0.83 through 0.87.1 alike), and compat re-exports every
 * lazy API factory. Subpath specifiers (`@earendil-works/pi-ai/api/...`) get the
 * alias applied as a prefix and resolve to `<compat.js>/api/...`, which does
 * not exist — the extension then fails to load entirely.
 *
 * Streaming API resolution: bare root under pi's compat alias is the instance
 * anchor; otherwise a file URL from import.meta.resolve; never a bare subpath
 * (loud failure — issue #8). Full logic in src/pi-ai-loader.ts.
 *
 * The provider also exposes NaN image models (flux-2-klein, qwen-image-2.1)
 * through an image API ("nan-images"): `baselineImageModels` are added to the
 * model set and a `ProviderImages` implementation is wired via
 * `createNanImagesApi`, so pi's model registry can route
 * `generateImages()` calls through it.
 */

import * as piAi from "@earendil-works/pi-ai";
import type {
  Provider,
  ProviderStreams,
  RefreshModelsContext,
} from "@earendil-works/pi-ai";
import {
  providerAttributionEnabled,
  stripProviderAttribution,
} from "./attribution.ts";
import { withContextOverflowClassification } from "./context-overflow-classifier.ts";
import {
  REASONING_ONLY_BREAKER_THRESHOLD,
  withReasoningOnlyStreamGuard,
} from "./reasoning-only-stream-guard.ts";
import { resolveReasoningBreakerThreshold } from "./nan-state.ts";
import { isObject } from "./value-utils.ts";
import { resolveGpuApiKey } from "./api-key.ts";
import { isDedicatedModelId } from "./fetch-models.ts";
import {
  createCacheAnomalyFileSink,
  withCacheAnomalyCapture,
  type CacheAnomalySink,
} from "./cache-anomaly.ts";
import {
  createResponseRayFileSink,
  type ResponseRaySink,
} from "./response-rays.ts";
import {
  createHttpAttemptFileSink,
  withHttpAttemptCapture,
  type HttpAttemptSink,
} from "./http-attempts.ts";
import {
  createAdmissionShadowFileSink,
  withAdmissionLayer,
  type AdmissionConfig,
  type AdmissionSink,
} from "./admission.ts";
import {
  applyMidConvoSystemSetting,
  createMidConvoCollapseFileSink,
  resolveMidConvoSystemSetting,
  withMidConvoSystemGuard,
  type MidConvoCollapseSink,
} from "./mid-convo-system.ts";
import {
  NAN_IMAGE_API,
  baselineImageModels,
  createNanImagesApi,
} from "./images.ts";
import {
  baselineModels,
  DEFAULT_MODELS_TIMEOUT_MS,
  resolveCatalog,
  type CatalogSource,
  type NanChatApi,
  overlayGeneratedCapabilities,
  buildOverlayMap,
  applyOverlay,
  type OverlayEntry,
  NAN_GENERATED_MODELS,
  NON_CHAT_MODEL_IDS,
  chatCompletionsToolPolicyFor,
  responsesTwinBaseId,
} from "./fetch-models.ts";
import {
  resolveOpenAICompletionsApi,
  resolveOpenAIResponsesApi,
} from "./pi-ai-loader.ts";
import { sanitizeOpenAICompatPayload } from "./openai-compat-sanitizer.ts";

export interface OpenAICompatibleProviderConfig {
  /** Provider id as registered in pi, e.g. "nan". */
  id: string;
  /** Display name shown in /login and the model selector, e.g. "NaN". */
  name: string;
  /** OpenAI-compatible base URL including version path, e.g. "https://api.nan.builders/v1". */
  baseUrl: string;
  /** Env vars consulted (in order) when no credential is stored, e.g. ["NAN_API_KEY"]. */
  envVars: readonly string[];
}

export interface NanCompatibleProviderOptions {
  /** Timeout for the live /models fetch. Default: 3000ms. */
  timeoutMs?: number;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Sink for the issue #35 cache-anomaly evidence; defaults to the agent-dir JSONL file. */
  cacheAnomalySink?: CacheAnomalySink;
  /** Sink for the per-response cf-ray sidecar (issue #35 S11); defaults to the agent-dir JSONL file. */
  responseRaySink?: ResponseRaySink;
  /** Sink for the HTTP attempt sidecar (issue #49); defaults to the agent-dir JSONL file. */
  httpAttemptSink?: HttpAttemptSink;
  /** Sink for the mid-conversation system-message repair sidecar (issue #58); defaults to the agent-dir JSONL file. */
  midConvoSink?: MidConvoCollapseSink;
  /** Sink for the admission shadow sidecar (issue #123); defaults to the agent-dir JSONL file. */
  admissionShadowSink?: AdmissionSink;
  /** Explicit admission config (tests); omitted resolves env/persisted per POST. */
  admissionConfig?: AdmissionConfig;
}

/**
 * Wrap an api so every outgoing `/chat/completions` payload is made conformant
 * to the strict OpenAI Chat Completions schema NaN enforces (see
 * ./openai-compat-sanitizer.ts). NaN returns HTTP 400 `Invalid request. Check
 * your request parameters.` for any payload that violates it — including a
 * replayed assistant message with a `toolCall` block inside `content`, a
 * `reasoning_details` field, or the undocumented top-level `store` field.
 * Sanitizing via the `onPayload` hook works regardless of
 * which pi-ai version the runtime bundles, so the fix is not tied to a
 * specific upstream build.
 *
 * `stream_options` is the one field whose removal is conditional: when the
 * model's effective `compat.supportsUsageInStreaming` is true (the catalog
 * default for chat models since issue #7, or a user `models.json` override),
 * pi-ai requested usage and the gateway will return it — stripping the field
 * would silently zero `message.usage` (issue #4). Every other model keeps the
 * strict payload.
 *
 * Any caller-supplied `onPayload` (e.g. pi's own debug/passthrough hook) is
 * preserved and chained AFTER sanitization, so the final payload is always
 * schema-valid.
 *
 * Note (pi-ai ≥ 0.86): this wrapper forwards the `TranscriptContext` parameter
 * unchanged and only rewrites `options.onPayload` — the `TranscriptContext`
 * migration (branded `TranscriptContext = { messages: Message[] }` replacing
 * `Context`) does not affect this function's behavior.
 */
/**
 * Whether the model's effective compat asks pi-ai for streaming usage. pi-ai
 * emits `stream_options: { include_usage: true }` when this is not false, and
 * `models.json` overrides compose above the registered catalog, so this reads
 * the user's confirmed value rather than the generated default.
 */
function modelSupportsUsageInStreaming(model: unknown): boolean {
  if (!isObject(model)) return false;
  const compat = model.compat;
  return isObject(compat) && compat.supportsUsageInStreaming === true;
}

/**
 * Whether the model's effective compat sends the `max_completion_tokens`
 * request field instead of the classic `max_tokens` (the per-model mechanism
 * from issue #34; `qwen3.8-max` is the catalog model that still uses it).
 * The model object here is pi-ai's post-registry view — baseline catalog,
 * live-merge refresh, `models.json` override and the #19 stale-store overlay
 * all flow through `compat`, so this reads the value the user actually runs
 * with.
 */
function modelSendsMaxCompletionTokens(model: unknown): boolean {
  if (!isObject(model)) return false;
  const compat = model.compat;
  return isObject(compat) && compat.maxTokensField === "max_completion_tokens";
}

/**
 * The chat tool policy the model's live `/v1/models` row and catalog pin ask
 * for (issues #101 addendum and #110): pi-ai's `openai-completions` speaks
 * `/v1/chat/completions` only, and a row whose `function_calling_endpoints`
 * omits it answers 400 `param=tools` there — unless the model documents chat
 * tools exactly at `reasoning_effort: "none"` (`gpt-6.1-terra`), in which case
 * the payload's own field decides at sanitize time. When the row publishes no
 * list (or no wire row is loaded), the catalog pins answer for the ids NaN
 * measured and unmeasured ids keep their tools (issue #114). A model that
 * travels by openai-responses never takes the chat policy — tools are legal
 * on that route (issue #114 follow-up: even if a live row for the id omitted
 * the chat endpoint).
 *
 * Dedicated GPU endpoints (issue #120 S10.3 follow-up): the dedicated route
 * publishes no tools support (`DedicatedChatRequest` has no `tools`/
 * `tool_choice`, no custom JSON schemas and no reasoning controls;
 * verified 2026-12-21), so a `dedicated/<uuid>` id always answers the
 * unconditional drop — it needs no wire row, which a dedicated id never has.
 */
const RESPONSES_API = "openai-responses";

export function modelToolDropOptions(model: unknown): {
  dropTools: boolean;
  dropToolsUnlessEffortNone: boolean;
} {
  if (!isObject(model) || typeof model.id !== "string")
    return { dropTools: false, dropToolsUnlessEffortNone: false };
  if (model.api === RESPONSES_API)
    return { dropTools: false, dropToolsUnlessEffortNone: false };
  if (isDedicatedModelId(model.id))
    return { dropTools: true, dropToolsUnlessEffortNone: false };
  const policy = chatCompletionsToolPolicyFor(model.id);
  return {
    dropTools: policy === "drop",
    dropToolsUnlessEffortNone: policy === "drop-unless-effort-none",
  };
}

export function wrapApiForStrictSanitization(
  api: ProviderStreams,
): ProviderStreams {
  const withSanitizer = <TOptions extends object | undefined>(
    options: TOptions,
    model: unknown,
  ): TOptions => {
    const userOnPayload = isObject(options)
      ? (options.onPayload as unknown)
      : undefined;
    return {
      ...((options ?? {}) as Record<string, unknown>),
      onPayload: async (payload: unknown) => {
        // Dedicated GPU endpoints (issue #120 S10.3 follow-up): the dedicated
        // route rejects tools, reasoning controls and remote image URLs; the
        // id prefix selects the mode because a dedicated id never has a
        // shared-catalog compat to read.
        const modelId =
          isObject(model) && typeof model.id === "string" ? model.id : "";
        const dedicated = isDedicatedModelId(modelId);
        let sanitized = sanitizeOpenAICompatPayload(payload, {
          preserveStreamOptions: modelSupportsUsageInStreaming(model),
          preserveMaxCompletionTokens: modelSendsMaxCompletionTokens(model),
          ...modelToolDropOptions(model),
          ...(dedicated ? { dedicated: true } : {}),
        });
        // Issue #114: a `-responses` twin is a local alias — NaN upstream only
        // knows the base id, and answering the suffixed one is HTTP 403. Rewrite
        // the outgoing `model` before the request (and before the caller's
        // onPayload) sees it.
        if (isObject(sanitized) && typeof sanitized.model === "string") {
          const base = responsesTwinBaseId(sanitized.model);
          if (base && base !== sanitized.model) {
            sanitized = { ...sanitized, model: base };
          }
        }
        if (typeof userOnPayload === "function") {
          const userResult = await (
            userOnPayload as (p: unknown, m: unknown) => unknown
          )(sanitized, model);
          return userResult ?? sanitized;
        }
        return sanitized;
      },
    } as TOptions;
  };

  return {
    ...api,
    stream: (model, context, options) =>
      api.stream(model, context, withSanitizer(options, model)),
    streamSimple: (model, context, options) =>
      api.streamSimple(model, context, withSanitizer(options, model)),
  };
}

/**
 * Stale-catalog overlay (issue #19): pi-ai's `createProvider` builds an
 * internal `refreshModels` where phase 1 restores `context.stored.models`
 * verbatim and phase 2 calls the input `fetchModels` + persists. The
 * `dynamicModels` list is a closure variable — external code cannot assign
 * it. When pi restores a persisted store entry written by an older version
 * of this package (e.g. without `thinkingLevelMap`), that stale copy is
 * used as-is and never refreshed (because `checkedAt` is recent).
 *
 * `currentModels()` merges static `input.models` with `dynamicModels` and a
 * dynamic entry REPLACES the baseline entry with the same id+type (the
 * shadowing mechanism). The `ModelsImpl` in pi resolves models exclusively
 * via `getModels()` / `getAllModels()` on the provider object — it never
 * inspects the internal dynamicModels list.
 *
 * The fix: wrap `getModels` and `getAllModels` on the returned provider so
 * every call re-checks the generated catalog and applies capability data
 * when the id exists there. The store decides which ids exist; the
 * generated catalog decides capability data. Read-time overlay is the only
 * provider-side hook that wins over the stale restore.
 *
 * `overlayMap` is prebuilt once at factory time from BOTH the generated
 * chat catalog AND `baselineImageModels(source)`. Both `getModels`
 * and `getAllModels` use `applyOverlay` for O(1) per-model lookup (GAP 2).
 * This also covers image models: pi-ai's image models are only visible
 * through `getAllModels()`, so a stale stored IMAGE entry would otherwise
 * replace the baseline image entry with no overlay (GAP 1).
 *
 * We do NOT override `refreshModels` — the built-in phases stay intact. The
 * overlay only affects read paths.
 *
 * The same read-time position carries the mid-conversation system-message
 * kill-switch (issue #58): `NAN_MIDCONVO_SYSTEM` is re-read on every
 * `getModels()`/`getAllModels()` call and applied AFTER the #19 overlay, so the
 * served entries change without a republish and a `models.json` override still
 * composes on top of them (pi's `mergeCompat` runs later).
 *
 * Issue #65 turned the per-model chain into ONE pass per served set: see
 * `createServedSetComposer` for the composer this wrapper installs.
 */
function withStaleCatalogOverlay(
  provider: Provider<"openai-completions">,
  overlayMap: Map<string, OverlayEntry>,
): Provider<"openai-completions"> {
  const compose = createServedSetComposer(overlayMap);
  return {
    ...provider,
    getModels: () => compose(provider.getModels()),
    getAllModels: () => {
      const all = provider.getAllModels?.();
      if (!all) return [];
      return compose(all);
    },
  };
}

/**
 * Read-time controls the served-set composer resolves once per read. Real
 * implementations are the defaults; they are injectable so a test can count
 * resolutions instead of reading `process.env` (issue #65, C3).
 */
export interface ServedSetDeps {
  /** Attribution privacy gate, evaluated fresh on every read. */
  attributionEnabled(): boolean;
  /** `NAN_MIDCONVO_SYSTEM` kill-switch, evaluated fresh on every read. */
  resolveMidConvoSetting(): boolean | undefined;
}

const DEFAULT_SERVED_SET_DEPS: ServedSetDeps = {
  attributionEnabled: providerAttributionEnabled,
  resolveMidConvoSetting: resolveMidConvoSystemSetting,
};

/** Served entry shape: every model kind (chat, image) carries at least these. */
type ServedModel = { id: string; api: string; type?: string } & {
  headers?: Record<string, string>;
  compat?: unknown;
};

/**
 * Build the read-time composer for one served set (issue #65).
 *
 * The pre-change wrapper ran three independent steps per model: the #19 overlay
 * (which rebuilds every catalogued entry and re-applies the endpoint's limits),
 * the mid-conversation kill-switch, and the attribution strip. The first two
 * also resolved their control per model — `resolveMidConvoSystemSetting()` was a
 * default argument and the gate was called from inside `policy()` — so a
 * 16-model set paid 16 env parses and 16 settings reads, even though the comment
 * above it promised "once per served set".
 *
 * This composer does what that comment claims:
 *
 * 1. both controls are resolved ONCE per read;
 * 2. a set that needs no work is returned as the provider's own array — no
 *    allocation, no rebuild (the healthy-session case);
 * 3. otherwise one pass per model applies the documented precedence — overlay
 *    (which already owns the live capabilities) → kill-switch → attribution
 *    strip, the strip last because it must remove the header a baked or
 *    rebuilt entry carries.
 *
 * A stage that would change nothing returns its input, so a model is copied
 * only when a stage actually acts on it.
 */
export function createServedSetComposer(
  overlayMap: Map<string, OverlayEntry>,
  deps: ServedSetDeps = DEFAULT_SERVED_SET_DEPS,
): <T extends ServedModel>(base: readonly T[]) => T[] {
  // Issue #32: a pre-#15 models-store.json persists non-chat endpoint ids
  // (kokoro, whisper, rerank, …) as CHAT entries. The #19 overlay corrects
  // capabilities but cannot drop ids, so those entries surfaced as chat models
  // and a catalog refresh did not clear them. Drop them on the read paths,
  // keyed on the runtime source of truth (NON_CHAT_MODEL_IDS), but ONLY for
  // chat-type entries: flux-2-klein / qwen-image-2.1 are legitimate baseline
  // IMAGE models (type: "image") and must survive. Healthy paths are already
  // clean (baselineModels and mergeLiveWithGenerated exclude non-chat ids),
  // so this filter is a no-op outside the stale-restore scenario.
  const isStoredNonChatChatEntry = (model: ServedModel): boolean =>
    model.type !== "image" && NON_CHAT_MODEL_IDS[model.id] !== undefined;

  return <T extends ServedModel>(base: readonly T[]): T[] => {
    const attributionEnabled = deps.attributionEnabled();
    const midConvoSetting = deps.resolveMidConvoSetting();

    let out: T[] | undefined;
    for (let index = 0; index < base.length; index += 1) {
      const model = base[index] as T;
      if (isStoredNonChatChatEntry(model)) {
        out ??= base.slice(0, index);
        continue;
      }

      let served: T = model;
      const overlaid = applyOverlay(model as never, overlayMap) as T;
      if (overlaid !== served) served = overlaid;

      const switched = applyMidConvoSystemSetting(served, midConvoSetting) as T;
      if (switched !== served) served = switched;

      if (!attributionEnabled) {
        const stripped = stripProviderAttribution(served) as T;
        if (stripped !== served) served = stripped;
      }

      if (out) out.push(served);
      else if (served !== model) {
        out = base.slice(0, index);
        out.push(served);
      }
    }

    // Nothing changed: hand back the provider's own array (issue #65, C2).
    return out ?? (base as T[]);
  };
}

/**
 * Build a complete pi-ai Provider for an OpenAI-compatible endpoint:
 *
 * - auth: stored credential key wins, then the first set env var resolves;
 *   `/login <id>` prompts for the key (pi's `envApiKeyAuth` semantics — the
 *   same precedence the built-in providers use). No prompt is needed when the
 *   env var is set.
 * - models: the generated chat-model fallback catalog plus NaN image models
 *   (flux-2-klein, qwen-image-2.1) as static baseline, so all models are
 *   available with zero network.
 * - fetchModels: live `/models` IDs × generated capability data; falls back
 *   to the baseline when the endpoint is unreachable. pi's Models runtime
 *   drives refreshes (startup/periodic) and persists the overlay.
 * - images: a `ProviderImages` implementation for NaN's OpenAI-compatible
 *   image endpoints, so `generateImages()` calls are routed through pi's
 *   model registry.
 * - api: the openai-completions streaming implementation resolved via
 *   `resolveOpenAICompletionsApi` (bare root under pi's compat alias as
 *   the instance anchor; otherwise a file URL from import.meta.resolve;
 *   never a bare subpath — loud failure if unresolved). Issue #8.
 */
export async function createNanCompatibleProvider(
  config: OpenAICompatibleProviderConfig,
  options: NanCompatibleProviderOptions = {},
): Promise<Provider<"openai-completions">> {
  const apiFactory = await resolveOpenAICompletionsApi();
  const responsesFactory = await resolveOpenAIResponsesApi();
  const source: CatalogSource = {
    providerId: config.id,
    baseUrl: config.baseUrl,
  };
  // Issue #73: resolve the reasoning-only breaker threshold once per provider
  // build (env → persisted → default) and scope the guard to this provider's id.
  const reasoningGuardOptions = {
    threshold: resolveReasoningBreakerThreshold(
      REASONING_ONLY_BREAKER_THRESHOLD,
    ),
    providerId: config.id,
  };

  // Last successful live /models result, shared between fetchModels (writes)
  // and filterModels (reads). When set it is authoritative for what your key
  // can use: NaN lists exactly the models your key can call, so models
  // absent from the live list are filtered out of `available` (e.g. a
  // catalogued model NaN has retired or not yet enabled for your key).
  // NaN removed tier-exclusive models on 2026-11-10 (credits system); the
  // filter stays as the generic availability guard.
  let liveIds: Set<string> | undefined;

  /**
   * Issue #110: whether `id` is a catalog twin (`<base>-responses`, api
   * `openai-responses`) whose base chat id is in the live set.
   */
  const isResponsesTwinOfLiveId = (
    id: string,
    current: Set<string>,
  ): boolean => {
    if (!id.endsWith("-responses")) return false;
    const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
    return (
      entry?.api === "openai-responses" &&
      current.has(id.slice(0, -"-responses".length))
    );
  };

  const imageModels = baselineImageModels(source);
  const overlayMap = buildOverlayMap(source, NAN_GENERATED_MODELS, imageModels);
  const midConvoSink = options.midConvoSink ?? createMidConvoCollapseFileSink();
  const admissionSink =
    options.admissionShadowSink ?? createAdmissionShadowFileSink();
  const admissionOptions = {
    providerId: config.id,
    sink: admissionSink,
    ...(options.admissionConfig ? { config: options.admissionConfig } : {}),
  };

  return withStaleCatalogOverlay(
    // The cast is the toModel seam in reverse: the runtime Model objects are
    // completions-typed, while the api map legitimately carries both keys
    // (issue #110). withStaleCatalogOverlay only rewraps the read accessors.
    piAi.createProvider<"openai-completions" | "openai-responses">({
      id: config.id,
      name: config.name,
      baseUrl: config.baseUrl,
      auth: {
        apiKey: piAi.envApiKeyAuth(`${config.name} API key`, config.envVars),
      },
      models: [...baselineModels(source), ...imageModels],
      images: {
        [NAN_IMAGE_API]: createNanImagesApi({
          fetchImpl: options.fetchImpl,
          timeoutMs: options.timeoutMs,
        }),
      },
      fetchModels: async (context: RefreshModelsContext) => {
        const credential = context.credential;
        const resolved = await resolveCatalog(source, {
          apiKey: credential?.type === "api_key" ? credential.key : undefined,
          timeoutMs: options.timeoutMs ?? DEFAULT_MODELS_TIMEOUT_MS,
          fetchImpl: options.fetchImpl,
          // The dedicated endpoint list is keyed by NAN_GPU_KEY only
          // (owner decision 2026-12-21): NAN_API_KEY never authenticates
          // a GPU read.
          gpuApiKey: resolveGpuApiKey(),
        });
        liveIds = resolved.liveIds;
        return resolved.models;
      },
      filterModels: (models) => {
        // Snapshot: TS can't prove `liveIds` unchanged across the closure boundary.
        const current = liveIds;
        if (!current) return models;
        // Issue #110: a `-responses` twin is available exactly when its base
        // chat model is a live id — NaN's /models row describes the upstream
        // model, so one switch retires (or enables) both. Chat models keep
        // the exact-match rule.
        // Issue #120 S10.3 follow-up: a `dedicated/<uuid>` id is authorized by
        // its own list, not by the shared live set — it always survives the
        // filter, and its freshness decision belongs to the refresh flow that
        // surfaced it.
        return models.filter(
          (model) =>
            current.has(model.id) ||
            isResponsesTwinOfLiveId(model.id, current) ||
            isDedicatedModelId(model.id),
        );
      },
      // Sanitize the payload for NaN's strict schema, then wrap a guard that
      // detects NaN's reasoning-only stream closure marker and the
      // `/v1/responses` stream closed without a terminal event, rewriting the
      // terminal message: retryable for the first configured number of
      // consecutive cuts of a model (default REASONING_ONLY_BREAKER_THRESHOLD,
      // env/persisted override, 0 disables), non-retryable after; scoped to
      // this provider's models only (issues #21, #63, #73, #116).
      // Finally, classify an opaque generic 400 as a context overflow when
      // the request we just sent was over the model's window (issue #3).
      //
      // Composition order: outermost → classifier (error rewrites),
      // middle → guard (marker detection), innermost → sanitizer (payload).
      // The guard's onProviderStreamEvent hook sees the raw response chunks
      // (NOT onPayload, which only receives the outgoing request params).
      // Outermost: the HTTP attempt tap (issue #49) injects `options.fetch`
      // and observes every attempt, including the retries pi-ai hides and the
      // 429s that never reach `onResponse`. It only adds the fetch wrapper and
      // observation hooks; the stream is untouched.
      // Next: cache-anomaly evidence capture (issue #35), which adds the
      // `cf-ray`/id/created observation and the response-ray sidecar.
      // Then: classifier (error rewrites), mid-conversation repair (issue #58),
      // reasoning-only guard (marker detection), sanitizer (payload) — innermost.
      // The repair sits INSIDE the classifier: it must read the gateway's raw
      // 400 text before the classifier rewrites it, and a retried terminal error
      // still flows out through the classifier and the marker guard above.
      //
      // Issue #110: the api is a MAP keyed by pi-ai's api ids. Chat models
      // stream through openai-completions exactly as before; the `-responses`
      // twins (api `openai-responses`) stream through pi-ai's Responses API,
      // so the closed GPT trio and glm5.4 carry tools with reasoning on. Both
      // entries sit behind the SAME wrapper chain; the shared sanitizer
      // rewrites chat `messages` payloads and strips `status` from replayed
      // `reasoning` items in responses `input` payloads (issue #112).
      // The map literal needs the union key; see the type note on `toModel`.
      api: {
        "openai-completions": withHttpAttemptCapture(
          withCacheAnomalyCapture(
            withAdmissionLayer(
              withContextOverflowClassification(
                withMidConvoSystemGuard(
                  withReasoningOnlyStreamGuard(
                    wrapApiForStrictSanitization(apiFactory()),
                    reasoningGuardOptions,
                  ),
                  { sink: midConvoSink },
                ),
              ),
              admissionOptions,
            ),
            {
              sink: options.cacheAnomalySink ?? createCacheAnomalyFileSink(),
              raySink: options.responseRaySink ?? createResponseRayFileSink(),
            },
          ),
          { sink: options.httpAttemptSink ?? createHttpAttemptFileSink() },
        ),
        "openai-responses": withHttpAttemptCapture(
          withCacheAnomalyCapture(
            withAdmissionLayer(
              withContextOverflowClassification(
                withMidConvoSystemGuard(
                  withReasoningOnlyStreamGuard(
                    wrapApiForStrictSanitization(responsesFactory()),
                    reasoningGuardOptions,
                  ),
                  { sink: midConvoSink },
                ),
              ),
              admissionOptions,
            ),
            {
              sink: options.cacheAnomalySink ?? createCacheAnomalyFileSink(),
              raySink: options.responseRaySink ?? createResponseRayFileSink(),
            },
          ),
          { sink: options.httpAttemptSink ?? createHttpAttemptFileSink() },
        ),
      },
    }) as unknown as Provider<"openai-completions">,
    overlayMap,
  );
}
