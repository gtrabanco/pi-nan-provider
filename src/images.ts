/**
 * NaN's image-model data and the vendor seam over `pi-provider-core`'s image
 * engine (issue #138, retirement row 16).
 *
 * What stays here is the NaN data only: the two image-model definitions
 * (`NAN_IMAGE_MODELS`), the custom image-api id (`NAN_IMAGE_API`), the output
 * size envelope (`NAN_IMAGE_SIZE_RULE`) and the aspect-ratio table
 * (`NAN_ASPECT_RATIO_SIZES`), which `src/core-connection.ts` installs at boot
 * (`setImageModels` / `setAspectRatioSizes`) so the core resolvers run against
 * NaN's envelope.
 *
 * The engine itself — `createProviderImagesApi` (the ProviderImages
 * implementation talking to `POST /v1/images/generations` and
 * `POST /v1/images/edits`), `baselineImageModels`, the size resolvers and the
 * MIME sniffing — is `pi-provider-core`'s. One measured drift makes a blind
 * re-export a behaviour change (D-138-08): the core's `baselineImageModels`
 * applies the core's own attribution header (`@gtrabanco/pi-nan-provider@…`,
 * leading `@` plus the core's version) instead of the published value
 * (`gtrabanco/pi-nan-provider@<this package's version>`). The vendor seam
 * re-applies the published header from `nan-attribution.ts` on the models the
 * core maps, and keeps every other field byte-identical.
 *
 * Style note (per repo conventions): only type-only imports from the bare
 * root "@earendil-works/pi-ai". No subpath imports — pi's extension loader
 * aliases subpaths and the whole extension fails to load.
 */

import type { ImageModel } from "@earendil-works/pi-ai";
import {
	createProviderImagesApi,
	baselineImageModels as coreBaselineImageModels,
	imageSizeForAspectRatio,
	resolveProviderImageSize,
	validateProviderImageSize,
} from "pi-provider-core";
import { withProviderAttribution } from "./nan-attribution.ts";

// ── Custom API id ──────────────────────────────────────────────────────────

/**
 * Custom image-api id for NaN image generation. Kept as a literal (the core's
 * `imageApiId()` reads the active profile, so a module-level call would throw
 * before `activateProfile()` at extension load); the profile-backed id it
 * derives is the same value.
 */
export const NAN_IMAGE_API = "nan-images";

// ── Model definitions ─────────────────────────────────────────────────────

/**
 * Static image-model definition carrying input/output modalities and
 * provenance notes. Kept local (not in the generated chat catalog) because
 * these are image endpoints, not chat models: NON_CHAT_MODEL_IDS still keeps
 * them out of the chat catalog, and this list is the image-side counterpart.
 */
export interface NanImageModelDefinition {
	/** Stable model id, e.g. "flux-2-klein". */
	id: string;
	/** Human-readable model name, e.g. "FLUX 2 Klein". */
	name: string;
	/** Input modalities the model accepts. */
	input: ("text" | "image")[];
	/** Output modalities the model produces. */
	output: ("text" | "image")[];
	/** Provenance notes citing sources for every capability claim. */
	notes: string[];
}

/**
 * All NaN image models known to this provider. Two entries, ordered:
 * flux-2-klein (text+image input), qwen-image-2.1 (text-only). Installed into
 * the core at boot (`setImageModels`) so the core baseline maps NaN's own
 * table.
 */
export const NAN_IMAGE_MODELS: readonly NanImageModelDefinition[] = [
	{
		id: "flux-2-klein",
		name: "FLUX 2 Klein",
		input: ["text", "image"],
		output: ["image"],
		notes: [
			"Image generation endpoint (text-to-image and image-to-image). " +
				"Documented in https://nan.builders/docs/models and " +
				"https://nan.builders/openapi.json (checked 2026-10-01): POST " +
				"/v1/images/generations and POST /v1/images/edits (1-4 reference " +
				"images; mask unsupported). Requires inference-tier membership " +
				"(403 otherwise); image endpoints are rate-limited separately " +
				"from chat (20 req/min, 100 req/month shared with qwen-image-2.1) " +
				"and do not consume the chat token budget. models.dev provider " +
				"nan does not list flux-2-klein (checked 2026-10-01), so this is " +
				"a manual entry; per-token cost is 0 because NaN bills image " +
				"generation by request quota on the same membership model as chat.",
		],
	},
	{
		id: "qwen-image-2.1",
		name: "Qwen-Image-2.1",
		input: ["text"],
		output: ["image"],
		notes: [
			"Image generation endpoint (text-to-image only). Documented in " +
				"https://nan.builders/docs/models and " +
				"https://nan.builders/openapi.json (checked 2026-10-01): POST " +
				"/v1/images/generations. models.dev provider nan lists it " +
				"(checked 2026-10-01) with cost 0/0 and limit.output 0 (it " +
				"returns image bytes, not tokens). Same inference-tier " +
				"requirement and 100 req/month quota shared with " +
				"flux-2-klein; image-to-image (/images/edits) is not documented " +
				"for this model.",
		],
	},
] as const;

// ── Output size ───────────────────────────────────────────────────────────

/**
 * NaN's documented output-size envelope: `WIDTHxHEIGHT`, each side divisible
 * by 16 and between 256 and 1536, aspect ratio between 1:3 and 3:1; `auto`
 * (or omitting the field) yields 1024x1024
 * (https://nan.builders/openapi.json, tag Images, checked 2026-11-28).
 */
export const NAN_IMAGE_SIZE_RULE = "WIDTHxHEIGHT, each side divisible by 16 and 256-1536, ratio 1:3-3:1";

/**
 * pi's provider-neutral `aspectRatio` resolved to the largest exact canvas
 * inside NaN's envelope. NaN has no aspect-ratio parameter, so this table is
 * our mapping; supported keys are exactly the ratios listed here.
 */
export const NAN_ASPECT_RATIO_SIZES: Readonly<Record<string, string>> = {
	"1:1": "1024x1024",
	"16:9": "1536x864",
	"9:16": "864x1536",
	"4:3": "1024x768",
	"3:4": "768x1024",
	"3:2": "1536x1024",
	"2:3": "1024x1536",
};

// ── Engine seams (pi-provider-core) ───────────────────────────────────────

export { createProviderImagesApi, resolveProviderImageSize, validateProviderImageSize };

export type { CreateProviderImagesApiOptions } from "pi-provider-core";

/** Resolve an `aspectRatio` (e.g. "16:9") to a concrete NaN canvas. */
export function nanImageSizeForAspectRatio(value: string): string {
	return imageSizeForAspectRatio(value);
}

/**
 * Map NaN's image-model definitions to pi-ai `ImageModel`s through the core
 * baseline, re-applying the published NaN attribution header.
 *
 * The core maps the installed definitions but stamps its own attribution
 * value (D-138-08: `@gtrabanco/pi-nan-provider@<core version>`). The published
 * contract is `gtrabanco/pi-nan-provider@<this package's version>`; every
 * other field is the core's, untouched.
 */
export function nanBaselineImageModels(source: { providerId: string; baseUrl: string }): ImageModel<string>[] {
	return coreBaselineImageModels(source).map((model) => withProviderAttribution(model));
}
