/**
 * The NaN provider factory on the core engine.
 *
 * `pi-provider-core` owns the provider engine: profile/env families, sidecar
 * names, settings file, catalog registry, sanitizer, stream guards, admission,
 * evidence taps and the host-anchored pi-ai loader (issue #8/#90 semantics).
 * The streaming chain below composes the core's layers in the documented order
 * with two vendor-owned pieces in their slots:
 *
 * - the mid-conversation guard: the core's 1.12.x lazy bridge returns a stream
 *   object without `result()`, and the core's own classifier calls `result()`
 *   synchronously at stream creation — any catalog model pinned
 *   `supportsMidConvoSystemMessages: true` (20 ids in the NaN catalog) throws
 *   before the wire is touched. The vendor guard is the proven implementation
 *   (a real `AssistantMessageEventStream`); the slotted core classifier works
 *   with it unchanged.
 * - the read-time served-set composer: the core's composer reaches the catalog
 *   registry on every compose, so it cannot serve consumers (or the injected
 *   suites) that run without a catalog install; the vendor composer is pure.
 * - the default evidence sinks: the core's file sinks resolve their path
 *   asynchronously, so a turn's rows could land after the turn returns; the
 *   vendor writer (`src/jsonl-sink.ts`) appends synchronously, which the #77
 *   child-process contract ("the row exists when the turn exits") relies on.
 *
 * Everything else — sanitizer, reasoning-only guard, overflow classifier,
 * admission, cache-anomaly/rays, http-attempts, the pi-ai image API and the
 * resolveCatalog motor — is the core's.
 *
 * `createNanCompatibleProvider` installs the NaN profile + catalog seams first
 * when called directly (tests and consumers may skip the pi entrypoint): the
 * core throws when env, a sidecar or the catalog is read before
 * `activateProfile`/`setCatalogAccess`.
 */

import {
	createAdmissionShadowFileSink,
	createCacheAnomalyFileSink,
	createHttpAttemptFileSink,
	createResponseRayFileSink,
	createServedSetComposer,
	DECIDER_API,
	resolveOpenAICompletionsApi,
	resolveOpenAIResponsesApi,
	resolveReasoningBreakerThreshold,
	resolveTypesafeSystemOneApi,
	REASONING_ONLY_BREAKER_THRESHOLD,
	withAdmissionLayer,
	withCacheAnomalyCapture,
	withContextOverflowClassification,
	withHttpAttemptCapture,
	withReasoningOnlyStreamGuard,
	wrapApiForStrictSanitization,
	type OpenAICompatibleProviderOptions,
	type OpenAICompatibleProviderConfig,
} from "pi-provider-core";
import type { ProviderClassifier, ProviderStreams } from "@earendil-works/pi-ai";
import { createProvider, envApiKeyAuth, type Provider } from "@earendil-works/pi-ai";
import { isObject } from "pi-provider-core";
import { ensureNanCoreInstalled } from "./core-connection.ts";
import { withMidConvoSystemGuard } from "./mid-convo-system.ts";
import { NAN_IMAGE_API, nanBaselineImageModels, createProviderImagesApi } from "./images.ts";
import {
	nanBaselineClassifierModels,
	nanBaselineModels,
	nanBuildOverlayMap,
	DEFAULT_MODELS_TIMEOUT_MS,
	isDedicatedModelId,
	NAN_GENERATED_MODELS,
	nanResolveCatalog,
	type CatalogSource,
} from "./fetch-models.ts";
import { createMidConvoCollapseFileSink } from "./mid-convo-system.ts";

export type { OpenAICompatibleProviderOptions, OpenAICompatibleProviderConfig } from "pi-provider-core";
export { modelToolDropOptions, wrapApiForStrictSanitization } from "pi-provider-core";
export { createServedSetComposer, type ServedSetDeps } from "pi-provider-core";

/** The streaming chain for one chat api: core layers, vendor mid-convo slot. */
async function composeNanChain(
	loadApi: () => Promise<() => ProviderStreams>,
	config: OpenAICompatibleProviderConfig,
	options: OpenAICompatibleProviderOptions | undefined,
) {
	const apiFactory = await loadApi();
	// A non-object options value means "no options" — the sink lookups below
	// then fall back to the profile's agent-dir sidecars.
	const opts = isObject(options) ? (options satisfies OpenAICompatibleProviderOptions) : undefined;
	const sinks = (opts ?? {}) as Partial<OpenAICompatibleProviderOptions>;
	const sanitized = wrapApiForStrictSanitization(apiFactory());
	// Issue #73: resolve the breaker threshold once per provider build
	// (env → persisted → default) and scope the guard to this provider id.
	const threshold = await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD);
	const guarded = withReasoningOnlyStreamGuard(sanitized, { threshold, providerId: config.id });
	const repaired = withMidConvoSystemGuard(guarded, {
		sink: sinks.midConvoSink ?? createMidConvoCollapseFileSink(),
	});
	const classified = withContextOverflowClassification(repaired);
	const admitted = withAdmissionLayer(classified, {
		providerId: config.id,
		sink: sinks.admissionShadowSink ?? createAdmissionShadowFileSink(),
		...(sinks.admissionConfig ? { config: sinks.admissionConfig } : {}),
	});
	const anomaly = withCacheAnomalyCapture(admitted, {
		sink: sinks.cacheAnomalySink ?? createCacheAnomalyFileSink(),
		raySink: sinks.responseRaySink ?? createResponseRayFileSink(),
	});
	return withHttpAttemptCapture(anomaly, {
		sink: sinks.httpAttemptSink ?? createHttpAttemptFileSink(),
	});
}

/** Build the NaN provider: the core engine with the NaN catalog seams installed. */
export async function createNanCompatibleProvider(
	config: OpenAICompatibleProviderConfig,
	options: OpenAICompatibleProviderOptions = {},
): Promise<Provider<"openai-completions">> {
	ensureNanCoreInstalled();

	const source: CatalogSource = { providerId: config.id, baseUrl: config.baseUrl };

	const completionsChain = await composeNanChain(resolveOpenAICompletionsApi, config, options);
	const responsesChain = await composeNanChain(resolveOpenAIResponsesApi, config, options);

	const imageModels = nanBaselineImageModels(source);
	const overlayMap = nanBuildOverlayMap(source, NAN_GENERATED_MODELS, imageModels);
	// Issue #139: the classifier rows are converted by pi-provider-core's
	// classifier catalog contract (`baselineClassifierModels`, DECIDER_API =
	// "typesafe-system-one", compat imageInput images) and wired through the
	// same classifier map the core factory uses. The resolver is the core's
	// soft host-anchored loader; a build without the classifier factory keeps
	// the models listed and simply has no classify implementation.
	const classifierModels = nanBaselineClassifierModels(source);
	let classifierApi: ProviderClassifier | undefined;
	if (classifierModels.length > 0) {
		try {
			const factory = await resolveTypesafeSystemOneApi();
			classifierApi = factory?.() as ProviderClassifier | undefined;
		} catch {
			classifierApi = undefined;
		}
	}

	// Last successful live /models result, shared between fetchModels (writes)
	// and filterModels (reads). When set it is authoritative for what your key
	// can use (NaN lists exactly the models your key can call); NaN removed
	// tier-exclusive models on 2026-11-10, so the filter stays as a guard.
	let liveIds: Set<string> | undefined;

	// Issue #110: a `-responses` twin is available exactly when its base chat
	// model is a live id — the /models row describes the upstream model. Issue
	// #120: a `dedicated/<uuid>` id is authorized by its own list and always
	// survives the filter.
	const isResponsesTwinOfLiveId = (id: string, current: Set<string>): boolean => {
		if (!id.endsWith("-responses")) return false;
		const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
		return entry?.api === "openai-responses" && current.has(id.slice(0, -"-responses".length));
	};

	const provider = createProvider<"openai-completions" | "openai-responses">({
		id: config.id,
		name: config.name,
		baseUrl: config.baseUrl,
		auth: { apiKey: envApiKeyAuth(`${config.name} API key`, [...config.envVars]) },
		models: [...nanBaselineModels(source), ...classifierModels, ...imageModels],
		...(classifierApi ? { classifiers: { [DECIDER_API]: classifierApi } } : {}),
		images: {
			[NAN_IMAGE_API]: createProviderImagesApi({ fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs }),
		},
		fetchModels: async (context) => {
			const credential = context.credential;
			const resolved = await nanResolveCatalog(source, {
				apiKey: credential?.type === "api_key" ? credential.key : undefined,
				timeoutMs: options.timeoutMs ?? DEFAULT_MODELS_TIMEOUT_MS,
				fetchImpl: options.fetchImpl,
				// The dedicated list rides the SAME personal credential
				// (2026-12-21 correction, NaN support); no separate GPU key.
			});
			liveIds = resolved.liveIds;
			return resolved.models;
		},
		filterModels: (models) => {
			// Snapshot: TS can't prove `liveIds` unchanged across the closure boundary.
			const current = liveIds;
			if (!current) return models;
			return models.filter(
				(model) => current.has(model.id) || isResponsesTwinOfLiveId(model.id, current) || isDedicatedModelId(model.id),
			);
		},
		// Issue #110: the api is a MAP keyed by pi-ai's api ids — the `-responses`
		// twins stream through pi-ai's Responses API behind the SAME chain.
		api: {
			"openai-completions": completionsChain,
			"openai-responses": responsesChain,
		},
	});

	// Read-time served set (issue #19/#65/#32): overlay → kill-switch →
	// attribution, one pass per read. The assignments replace the accessors, so
	// bind the originals first.
	const composer = createServedSetComposer(overlayMap);
	const baseGetModels = provider.getModels.bind(provider);
	provider.getModels = () => composer(baseGetModels());
	const baseGetAllModels = provider.getAllModels?.bind(provider);
	if (baseGetAllModels) {
		provider.getAllModels = () => composer(baseGetAllModels());
	}

	// The declared type stays the completions provider: the whole catalog layer
	// (MergedCatalog, the store overlay and every frozen test pin) is typed on
	// it. A twin carries runtime api "openai-responses" (issue #110) — pi-ai
	// dispatches on that field — but pi-ai's types parameterise compat by api,
	// so the cast is the seam (the same one `src/fetch-models.ts` documents).
	return provider as unknown as Provider<"openai-completions">;
}
