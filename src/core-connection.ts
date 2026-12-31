/**
 * The NaN profile + catalog seams and the core engine this package runs on.
 *
 * `pi-provider-core` owns the provider engine: profile/env families, sidecar
 * names, settings file, catalog registry, read-time overlay, defense chain and
 * the pi command adapters. This package owns only the NaN catalog and vendor
 * data — the generated snapshot, the measured pins, the image table, the quota
 * table and the NaN-only policy (feedback, GPU, media tools).
 *
 * The order below is the core's recipe (`README.md` §"The provider recipe for
 * pi"): install the profile, install the catalog access + meta, install the
 * image table and the size rule, then build the provider through the core
 * factory. Every surface that reads env or a sidecar resolves through the
 * profile, so nothing here hard-codes a NaN env name.
 */

import {
	activateProfile,
	setAspectRatioSizes,
	setCatalogAccess,
	setCatalogMeta,
	setImageModels,
	type CoreProfile,
} from "pi-provider-core";
import { GENERATED_CATALOG_META, NAN_CLASSIFIER_MODELS, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { NAN_ASPECT_RATIO_SIZES, NAN_IMAGE_MODELS, NAN_IMAGE_SIZE_RULE } from "./images.ts";
// The catalog access carries THIS package's own policy — the core's exports of
// the same names are the wrappers that delegate back into the catalog access, so
// passing them through the seam makes the core call itself forever (max call
// stack on the first model lookup).
import {
	MEASURED_PINS,
	NON_CHAT_MODEL_IDS,
	chatCompletionsToolPolicyFor,
	isDedicatedModelId,
	responsesTwinBaseId,
} from "./fetch-models.ts";

/**
 * The NaN profile: identity, env namespace, sidecar prefix, settings file and
 * the measured gateway signals the core's classifiers key on.
 *
 * - `envPrefix: "NAN"` keeps every historical `NAN_*` name first; the core
 *   adds `PI_CORE_*` as the generic fallback for free.
 * - `sidecarPrefix: "nan"` keeps the on-disk evidence names
 *   (`nan-http-attempts.jsonl`, `nan-cache-anomalies.jsonl`, …).
 * - `settingsFile: "nan-provider.json"` keeps the persisted toggles.
 * - `signals` are the 2026-12-28 measurements: the gateway's generic 400 body,
 *   the cold-cache ceiling and the truncation marker. An absent signal switches
 *   its classifier off, never inventing a sentinel.
 */
export const NAN_PROFILE: CoreProfile = {
	id: "nan",
	name: "NaN",
	envPrefix: "NAN",
	sidecarPrefix: "nan",
	logTag: "[pi-nan-provider]",
	settingsFile: "nan-provider.json",
	defaultBaseUrl: "https://api.nan.builders/v1",
	packageName: "@gtrabanco/pi-nan-provider",
	signals: {
		genericBadRequest: "Invalid request. Check your request parameters.",
		coldCacheCeilingTokens: 200_000,
		truncationMarker: "nan_truncation",
	},
};

let installed = false;

/**
 * Install everything the core needs from this provider. Idempotent: the pi
 * entrypoint calls it at extension load, and tests that build a provider
 * directly get the same install through `ensureNanCoreInstalled()`.
 */
export function installNanCore(): void {
	if (installed) return;
	installed = true;

	activateProfile(NAN_PROFILE);

	setCatalogAccess({
		// The core reads one installed catalog: chat rows in `baselineModels` /
		// `mergeLiveWithGenerated` / overlays, classifier rows (`type: "classifier"`)
		// in `baselineClassifierModels` (issue #139).
		generatedModels: [...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS],
		nonChatModelIds: () => NON_CHAT_MODEL_IDS,
		isDedicatedModelId,
		responsesTwinBaseId,
		chatCompletionsToolPolicyFor,
		measuredPins: new Map(Object.entries(MEASURED_PINS)),
	});

	setCatalogMeta({
		source: GENERATED_CATALOG_META.source,
		fetchedAt: GENERATED_CATALOG_META.fetchedAt,
		modelCount: GENERATED_CATALOG_META.modelCount,
	});

	// The core ships no provider image table: the NaN image endpoints are the
	// provider's own data, installed at boot so the factory can map them to
	// pi-ai ImageModels and the registry can route generateImages through them.
	setImageModels(NAN_IMAGE_MODELS);
	setAspectRatioSizes(NAN_ASPECT_RATIO_SIZES, NAN_IMAGE_SIZE_RULE);
}

/**
 * Test hook: forget the installed seams so a test can prove the install is
 * what the core reads (`clearCatalogAccess` / `deactivateProfile` are the core
 * equivalents; this wrapper keeps the flag honest).
 */
export function resetNanCoreConnection(): void {
	installed = false;
}

/** Whether the NaN profile + catalog seams are installed in this process. */
export function nanCoreInstalled(): boolean {
	return installed;
}

/**
 * Alias used by the compatibility factory: same install, named for the call
 * site that needs it (a direct factory call from a test or consumer that did
 * not go through the pi entrypoint).
 */
export const ensureNanCoreInstalled = installNanCore;
