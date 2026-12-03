#!/usr/bin/env bun
/**
 * Build-time generation of the NaN-compatible fallback model catalog.
 *
 * Pulls base capability data (context window, max output tokens, modalities,
 * reasoning support, cost) from models.dev for the provider "nan" and emits
 * `scripts/models.generated.ts`, which is committed and bundled into the npm
 * package. Run before publishing (`bun run generate-models`, wired into
 * `prepublishOnly`).
 *
 * Sources of truth (maintainer instruction, reaffirmed 2026-09-29):
 * - https://nan.builders/docs/models decides WHICH models exist — which ids
 *   belong in the chat catalog, which were removed by the provider, which
 *   are not chat models at all. Every exclusion cites it. (Models NaN
 *   launches before the docs catch up — e.g. the 2026-11-10 external
 *   models — enter through MANUAL_ONLY_MODEL_IDS with their own provenance.)
 * - models.dev (provider "nan") supplies the numeric limits for the ids it
 *   documents; a divergence from the docs is recorded in MANUAL_OVERRIDES
 *   with a source note.
 *
 * Provenance rules (enforced, not decorative):
 * - Every emitted number must come from models.dev or an explicit
 *   MANUAL_OVERRIDES note recording where it was confirmed. Nothing invented.
 * - The official community chat models (qwen3.6, gemma4, deepseek-v4-flash,
 *   mimo-v2.6-flash) MUST reach the catalog — from models.dev or from a
 *   MANUAL_ONLY entry — or this script exits non-zero.
 * - Any other models.dev entry missing `limit.context`/`limit.output` is
 *   skipped and flagged "needs manual verification" — never guessed. Entries
 *   that are not chat models are excluded via NON_CHAT_MODEL_IDS instead
 *   (defined in `src/fetch-models.ts` and also enforced at runtime).
 * - models.dev modalities are intersected with pi's supported input set
 *   ("text" | "image"); e.g. mimo-v2.6-flash's audio input is not
 *   representable in pi's Model type and is dropped from `input` (noted on
 *   the entry).
 */

import type { GeneratedModelEntry } from "../src/fetch-models.ts";
import { NON_CHAT_MODEL_IDS } from "../src/fetch-models.ts";
import { buildModelFacts, overrideFieldKeys } from "../src/model-facts-core.ts";
import type { ManualModelOverride } from "./manual-overrides.ts";
import { MANUAL_OVERRIDES, MANUAL_ONLY_MODEL_IDS } from "./manual-overrides.ts";
import { MODEL_FACTS } from "./model-facts.ts";

const MODELS_DEV_API_URL = "https://models.dev/api.json";
const SOURCE_PROVIDER_ID = "nan";
const FETCH_TIMEOUT_MS = 15_000;

/**
 * Per-entry compat: the LiteLLM-confirmed NAN_COMPAT shared by every NaN
 * model, with any per-model MANUAL_OVERRIDES.maxTokensField applied. The
 * strict-schema sanitizer reads `compat.maxTokensField` at request time to
 * decide whether `max_completion_tokens` survives to the wire (issue #34),
 * so the generated entry is the single place that value can come from.
 */
function buildCompat(override: ManualModelOverride | undefined): typeof NAN_COMPAT {
	const compat: typeof NAN_COMPAT = { ...NAN_COMPAT };
	if (override?.maxTokensField) compat.maxTokensField = override.maxTokensField;
	if (override?.midConvoSystemMessages !== undefined) {
		compat.supportsMidConvoSystemMessages = override.midConvoSystemMessages;
	}
	return compat;
}

/**
 * Official community chat models per https://nan.builders/docs/models
 * (checked 2026-09-29). Each MUST reach the catalog — from models.dev or from a MANUAL_ONLY entry —
 * or generation fails. The docs decide this set, not models.dev: models.dev
 * dropped mimo-v2.5 together with the docs in 2026-09.
 */
const REQUIRED_MODEL_IDS = ["qwen3.6", "gemma4", "deepseek-v4-flash", "mimo-v2.6-flash"] as const;

/** pi's Model.input only supports these values. */
const PI_SUPPORTED_INPUT = new Set(["text", "image"]);

/**
 * Manual corrections over models.dev live in scripts/manual-overrides.ts
 * (shared with test/generated-catalog.test.ts, which pins that every
 * override lands on the generated entry with its provenance note).
 * Capability divergences from models.dev are recorded there, never here.
 * MANUAL_NOTES adds provenance-only notes to otherwise-untouched entries
 * (currently empty; per-model corrections live in MANUAL_OVERRIDES).
 */
const MANUAL_NOTES: Record<string, string> = {};

/**
 * Models the provider has removed but that models.dev may still list.
 * Excluded at generation time with the recorded reason — a regeneration must
 * never resurrect an entry the gateway no longer serves (this happened with
 * glm5.2: hand-removed 2026-09-05, models.dev re-listed it by 2026-09-07).
 */
const PROVIDER_REMOVED_MODEL_IDS: Record<string, string> = {
	"glm5.2":
		"removed by NaN (2026-09-05); absent from the official chat model list in https://nan.builders/openapi.json and https://nan.builders/docs/models (checked 2026-09-07) while models.dev provider nan still listed it — excluded so regeneration does not resurrect it",
	"mimo-v2.5":
		"removed by NaN (checked 2026-09-29): zero mentions in https://nan.builders/docs/models and in the model param description of https://nan.builders/openapi.json, and models.dev provider nan dropped it as well — superseded by mimo-v2.6-flash; excluded so regeneration does not resurrect it",
};

// NON_CHAT_MODEL_IDS (six non-chat endpoint ids) is imported from its single
// source of truth, `src/fetch-models.ts`, where the runtime live merge applies
// the same classification. Here it feeds convertModel's exclusion and the
// exclusion-note list in GENERATED_CATALOG_META.notes.

/**
 * LiteLLM compat confirmed against the live api.nan.builders gateway by the
 * maintainer's working ~/.pi/agent/models.json config (2026-09-04) — the
 * config this package replaces. NaN's docs example instead sets only
 * `supportsDeveloperRole: true`, but the battle-tested config uses `false`
 * ("system" role; these open models sit behind vLLM/SGLang via LiteLLM, not
 * OpenAI's developer role), plus reasoning_effort forwarding, the classic
 * `max_tokens` field, and usage in streaming.
 */
const NAN_COMPAT = {
	supportsDeveloperRole: false,
	supportsReasoningEffort: true,
	// NaN's published schema is silent about `stream_options`, but the live
	// gateway honors it (issue #7, measured 2026-09-16 on five chat models:
	// 0 usage chunks without the flag, exactly 1 with it). pi-ai only sends
	// `stream_options: { include_usage: true }` when this is not false, and the
	// sanitizer forwards it when the model declares true, so chat models opt in
	// by default and pi reports real token counts instead of zeros (issue #4).
	// A model that does not report streaming usage can still opt out per model
	// with a models.json compat override (`supportsUsageInStreaming: false`);
	// the sanitizer then strips `stream_options` and the payload stays strict.
	supportsUsageInStreaming: true,
	// The NaN/LiteLLM gateway intermittently closes SSE streams before emitting
	// `finish_reason`. With true, pi-ai raises "Stream ended without
	// finish_reason", which its retryable-provider pattern ("ended without")
	// matches, so the turn is retried automatically. With false, pi-ai
	// silently synthesizes stop/toolUse and the turn stalls mid-answer
	// (observed 2026-09-13 on glm5.3-flash; issue #2).
	supportsFinishReason: true,
	// The request field is the classic `max_tokens` for every model by default.
	// Typed as the `"max_tokens" | "max_completion_tokens"` union so a per-model
	// MANUAL_OVERRIDES entry (issue #34: qwen3.8-flash sends
	// `max_completion_tokens`) can override it without widening the value away
	// from the confirmed string.
	maxTokensField: "max_tokens" as "max_tokens" | "max_completion_tokens",
	// Mid-conversation system messages are sent IN PLACE instead of being folded
	// into the leading prompt (issue #58, maintainer decision C on 2026-12-03).
	// Collapsing rewrites the request head, which is the prefix a prompt cache
	// keys on: the approved live probe measured `deepseek-v4-flash` at 0/408
	// cached prompt tokens collapsed against 256/408 in place, and the offline
	// corpus of 79,948 turns showed 94.3 % of consecutive-turn pairs with a
	// mid-conversation system message losing more than five points of cache hit
	// against 6.3 % of the control. It also follows pi-ai 1.8.0, whose own
	// provider data declares the flag true in 13 families (121 entries). The
	// three exceptions pin `false` through MANUAL_OVERRIDES: `deepseek-v4-pro`
	// follows upstream (#12658) and `hy4`/`hy4-flash` were never probed.
	supportsMidConvoSystemMessages: true,
};

/**
 * Catalog cost for every chat model: zero, by maintainer decision. NaN bills a
 * credit pool (1 credit ≈ 0.026 €) and not per-token USD, so pi's per-token
 * cost estimate has nothing to report here. models.dev provider "nan" started
 * publishing a DERIVED USD conversion on 2026-11-17 (deepseek-v4-flash
 * 0.29484 / 1.17936, glm5.3 1.37592 / 4.32432, …) which is not a price NaN
 * charges; adopting it would make pi display an estimate as real money for a
 * credit-based gateway. A model with a confirmed per-token price can still
 * override it through MANUAL_OVERRIDES.cost; to adopt models.dev's numbers for
 * everything, delete this constant and read `m.cost` in convertModel.
 */
const NAN_CATALOG_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } as const;

const NAN_COST_NOTE =
	"cost 0 on every model: NaN bills a credit pool (1 credit ≈ 0.026 €) rather than per-token USD, so pi's per-token cost estimate does not apply. models.dev provider nan started publishing a derived USD conversion on 2026-11-17; it is not a price NaN charges, so it is not adopted (delete NAN_CATALOG_COST in scripts/generate-models.ts to adopt it).";

const NAN_COMPAT_NOTE =
	"compat matches the maintainer's working ~/.pi/agent/models.json LiteLLM config for api.nan.builders (2026-09-04): supportsDeveloperRole false, supportsReasoningEffort true, maxTokensField max_tokens. NaN's docs example sets only supportsDeveloperRole: true and is not battle-tested. supportsFinishReason true (2026-09-13, issue #2): the LiteLLM gateway intermittently closes SSE streams before emitting finish_reason; with true pi-ai raises 'Stream ended without finish_reason', which matches pi-ai's retryable-provider pattern ('ended without') and is retried automatically, whereas false silently synthesized stop/toolUse and stalled the turn mid-answer. supportsUsageInStreaming true (2026-09-16, issue #7): NaN's published schema is silent about stream_options, but the live gateway honors it — two identical streaming calls per model, differing only in stream_options: { include_usage: true }, returned 0 usage chunks without it and exactly 1 with it (prompt/completion/reasoning/cached token counts) on deepseek-v4-flash, glm5.3-flash, qwen3.6, mimo-v2.5 and gemma4, and a real pi session then recorded token counts where it recorded zeros. pi-ai only sends stream_options when this is not false, and the sanitizer forwards it when the model declares true, so chat models opt in by default and usage is reported (issue #4). A model that does not report streaming usage can still opt out per model with a models.json compat override (supportsUsageInStreaming: false); the sanitizer then strips stream_options and the payload stays strict. supportsMidConvoSystemMessages true (issue #58, maintainer-approved probe 2026-12-03): collapsing a mid-conversation system message into the leading prompt rewrites the request head and costs the prompt cache — measured on deepseek-v4-flash at 0/408 cached tokens collapsed vs 256/408 in place, with an offline corpus of 79,948 turns showing 94.3% of delta turns losing more than five cache-hit points against 6.3% of the control — and pi-ai 1.8.0 already declares the flag true in 13 of its own provider families. The three exceptions pin false through MANUAL_OVERRIDES (deepseek-v4-pro follows upstream #12658; hy4 and hy4-flash were not probed). NAN_MIDCONVO_SYSTEM=0 turns the catalog value off at read time and a per-model models.json compat override wins last.";

interface ModelsDevModel {
	id?: string;
	name?: string;
	reasoning?: boolean;
	modalities?: { input?: string[]; output?: string[] };
	limit?: { context?: number; output?: number };
	cost?: { input?: number; output?: number; cache_read?: number; cache_write?: number };
}

interface ModelsDevProvider {
	models?: Record<string, ModelsDevModel>;
}

type ModelsDevCatalog = Record<string, ModelsDevProvider>;

interface GeneratedModel {
	entry: GeneratedModelEntry;
}

function fail(message: string): never {
	console.error(`generate-models: ${message}`);
	process.exit(1);
}

async function fetchModelsDevCatalog(): Promise<ModelsDevCatalog> {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(MODELS_DEV_API_URL, {
			headers: { Accept: "application/json" },
			signal: controller.signal,
		});
		if (!response.ok) fail(`models.dev returned ${response.status} ${response.statusText}`);
		return (await response.json()) as ModelsDevCatalog;
	} catch (error) {
		fail(
			`failed to fetch ${MODELS_DEV_API_URL}: ${error instanceof Error ? error.message : String(error)}`,
		);
	} finally {
		clearTimeout(timeoutId);
	}
}

function normalizeInput(modalitiesInput: string[] | undefined, modelId: string): ("text" | "image")[] {
	const input = (modalitiesInput ?? ["text"]).filter((value): value is "text" | "image" =>
		PI_SUPPORTED_INPUT.has(value),
	);
	if (!input.includes("text")) input.unshift("text");
	if (input.length === 0) fail(`model ${modelId}: modalities.input has no pi-representable values`);
	return input;
}

/**
 * Build a GeneratedModelEntry for a model that is not yet on models.dev
 * (MANUAL_ONLY_MODEL_IDS). Uses conservative but accurate defaults from the
 * NaN docs so that the live /models refresh does not hand them
 * UNKNOWN_MODEL_LIMITS.
 */
function buildManualOnlyModelEntry(
	modelId: string,
	detail: string,
	override: ManualModelOverride | undefined,
): GeneratedModel {
	const reasoningEffortValues = override?.reasoningEffortValues ?? undefined;

	return {
		entry: {
			id: modelId,
			name: override?.name ?? modelId,
			reasoning: override?.reasoning ?? true,
			input: override?.input ?? ["text", "image"],
			cost: override?.cost ?? { ...NAN_CATALOG_COST },
			contextWindow: override?.contextWindow ?? 1_048_576,
			maxTokens: override?.maxTokens ?? 131_072,
			reasoningEffortValues,
			...(override?.thinkingLevelMap ? { thinkingLevelMap: { ...override.thinkingLevelMap } } : {}),
			compat: buildCompat(override),
			notes: [
				NAN_COMPAT_NOTE,
				NAN_COST_NOTE,
				`manual-only: "${modelId}" not yet on models.dev provider nan (${detail}).`,
				...(override ? [override.note] : []),
			],
			extras: {},
		},
	};
}

function convertModel(modelId: string, m: ModelsDevModel): GeneratedModel | { skip: string } {
	const removedReason = PROVIDER_REMOVED_MODEL_IDS[modelId];
	if (removedReason) {
		return { skip: `provider-removed: "${modelId}" excluded from the catalog (${removedReason})` };
	}
	const nonChatReason = NON_CHAT_MODEL_IDS[modelId];
	if (nonChatReason) {
		return { skip: `non-chat: "${modelId}" excluded from the chat catalog (${nonChatReason})` };
	}
	const contextWindow = m.limit?.context;
	const maxTokens = m.limit?.output;
	if (typeof contextWindow !== "number" || contextWindow <= 0) {
		return { skip: `needs manual verification: models.dev has no limit.context for "${modelId}"` };
	}
	if (typeof maxTokens !== "number" || maxTokens <= 0) {
		return { skip: `needs manual verification: models.dev has no limit.output for "${modelId}"` };
	}

	const override = MANUAL_OVERRIDES[modelId];
	const input = override?.input ?? normalizeInput(m.modalities?.input, modelId);

	if (override) {
		const overridden = Object.keys(override).filter((key) => key !== "note");
		console.log(`generate-models: manual override for "${modelId}" (${overridden.join(", ")})`);
	}

	// Reasoning effort values sourced from the NaN docs (models.dev does not
	// expose them — only reasoning_options: [{type:"toggle"}] or []). They live
	// on MANUAL_OVERRIDES next to their provenance note: one source, no fallback
	// map in this generator. An empty array means the parameter is accepted but
	// depth is not adjustable by the user; the model manages its own reasoning.
	const reasoningEffortValues = override?.reasoningEffortValues ?? undefined;

	return {
		entry: {
			id: modelId,
			name: override?.name ?? m.name ?? modelId,
			reasoning: override?.reasoning ?? m.reasoning === true,
			input,
			cost: override?.cost ?? { ...NAN_CATALOG_COST },
			contextWindow: override?.contextWindow ?? contextWindow,
			maxTokens: override?.maxTokens ?? maxTokens,
			reasoningEffortValues,
			...(override?.thinkingLevelMap ? { thinkingLevelMap: { ...override.thinkingLevelMap } } : {}),
			compat: buildCompat(override),
			notes: [
				NAN_COMPAT_NOTE,
				NAN_COST_NOTE,
				...(override ? [override.note] : []),
				...(MANUAL_NOTES[modelId] ? [MANUAL_NOTES[modelId]!] : []),
			],
			// Preserve every property models.dev documents for this model verbatim
			// (tier, quotas, release dates, reasoning options, attachments...).
			// Extras keep the UN-overridden models.dev data: they are the provenance
			// record of what models.dev says, not a capability claim.
			extras: m as unknown as Record<string, unknown>,
		},
	};
}

async function main(): Promise<void> {
	console.log(`Fetching models from ${MODELS_DEV_API_URL}...`);
	const catalog = await fetchModelsDevCatalog();
	const sourceProvider = catalog[SOURCE_PROVIDER_ID];
	if (!sourceProvider?.models) {
		fail(`models.dev has no provider "${SOURCE_PROVIDER_ID}" — cannot generate the catalog`);
	}

	const rawModels = Object.entries(sourceProvider.models);
	const entries: GeneratedModelEntry[] = [];
	const skipped: string[] = [];

	for (const [modelId, m] of rawModels) {
		const result = convertModel(modelId, m);
		if ("skip" in result) {
			skipped.push(result.skip);
			console.warn(`generate-models: skipped ${result.skip}`);
		} else {
			entries.push(result.entry);
		}
	}

	// Add manual-only models (models.dev provider "nan" does not list them).
	// When models.dev starts listing one, the manual entry is NOT emitted —
	// otherwise the id would reach the catalog twice — and the reason plus the
	// original manual provenance are attached to the models.dev-derived entry,
	// so the manual data never disappears silently.
	const entryById = new Map(entries.map((entry) => [entry.id, entry]));
	for (const [modelId, detail] of Object.entries(MANUAL_ONLY_MODEL_IDS)) {
		// Guard: a MANUAL_ONLY_MODEL_IDS entry must not be a non-chat id.
		// (REQUIRED_MODEL_IDS can't land here: if a required id were non-chat,
		// convertModel skips it and the existing missing-required fail already
		// fires — but this guard is explicit for MANUAL_ONLY.)
		const nonChatReason = NON_CHAT_MODEL_IDS[modelId];
		if (nonChatReason) {
			fail(`MANUAL_ONLY_MODEL_IDS id "${modelId}" is classified as non-chat (${nonChatReason}) — this is a contradictory repo configuration`);
		}
		const existing = entryById.get(modelId);
		if (existing) {
			const note = `manual-only: "${modelId}" skipped: models.dev provider "${SOURCE_PROVIDER_ID}" now lists it, so the manual-only entry is not emitted and the models.dev values are used (${detail})`;
			existing.notes = [...(existing.notes ?? []), note];
			console.warn(`generate-models: skipped ${note}`);
			continue;
		}
		const override = MANUAL_OVERRIDES[modelId];
		if (override) {
			console.log(`generate-models: manual override for "${modelId}" (${Object.keys(override).filter((k) => k !== "note").join(", ")})`);
		}
		const result = buildManualOnlyModelEntry(modelId, detail, MANUAL_OVERRIDES[modelId]);
		entries.push(result.entry);
		console.log(`generate-models: added manual-only model "${modelId}"`);
	}

	entries.sort((a, b) => a.id.localeCompare(b.id));

	const entryIds = new Set(entries.map((entry) => entry.id));
	const missingRequired = REQUIRED_MODEL_IDS.filter((id) => !entryIds.has(id));
	if (missingRequired.length > 0) {
		fail(
			`required models missing from the catalog: ${missingRequired.join(", ")} (official community chat models per ` +
				"https://nan.builders/docs/models) — do NOT invent their data; confirm them in the docs and add them " +
				"via MANUAL_OVERRIDES (models.dev lists them) or MANUAL_ONLY_MODEL_IDS (models.dev does not), with a source note.",
		);
	}

	// Validate the manual facts layer against the catalog just built: a missing
	// declaration, a ghost id, a value outside its documented union or a cell
	// without provenance is a build failure, never a silently incomplete export.
	const fetchedAt = new Date().toISOString();
	const factsMeta = {
		source: MODELS_DEV_API_URL,
		modelsDevProvider: SOURCE_PROVIDER_ID,
		fetchedAt,
		modelCount: entries.length,
	};
	try {
		buildModelFacts(entries, MODEL_FACTS, overrideFieldKeys(MANUAL_OVERRIDES), factsMeta);
	} catch (error) {
		fail(error instanceof Error ? error.message : String(error));
	}
	console.log(`generate-models: model-facts catalog validated (${entries.length} models)`);
	const allNotes = [
		...new Set([
			...skipped,
			// Record every exclusion unconditionally (not only when models.dev
			// still lists the id) so a regeneration can never drop the reason a
			// model is absent from the catalog.
			...Object.entries(PROVIDER_REMOVED_MODEL_IDS).map(
				([id, reason]) => `provider-removed: "${id}" excluded from the catalog (${reason})`,
			),
			...Object.entries(NON_CHAT_MODEL_IDS).map(
				([id, reason]) => `non-chat: "${id}" excluded from the chat catalog (${reason})`,
			),
			...entries.flatMap((entry) => entry.notes ?? []),
		]),
	];

	const generated = `// This file is auto-generated by scripts/generate-models.ts
// Do not edit manually — run \`bun run generate-models\` to update.
//
// Source: ${MODELS_DEV_API_URL} (provider "${SOURCE_PROVIDER_ID}"), fetched ${fetchedAt}
// Provenance: every contextWindow/maxTokens/input/cost value traces to
// models.dev or to the per-entry notes below. Nothing is invented; entries
// models.dev documents incompletely are omitted and flagged instead.
//
// NaN serves these via LiteLLM behind an OpenAI-compatible API; pricing is
// membership-quota based, which models.dev reports as zero per-token cost.

import type { GeneratedModelEntry } from "../src/fetch-models.ts";

export const NAN_GENERATED_MODELS: readonly GeneratedModelEntry[] = ${JSON.stringify(entries, null, "\t")};

export const GENERATED_CATALOG_META = {
	source: "${MODELS_DEV_API_URL}",
	modelsDevProvider: "${SOURCE_PROVIDER_ID}",
	fetchedAt: "${fetchedAt}",
	modelCount: ${entries.length},
	models: ${JSON.stringify(entries.map((entry) => entry.id))},
	notes: ${JSON.stringify(allNotes, null, "\t")},
} as const;
`;

	const outputPath = new URL("./models.generated.ts", import.meta.url).pathname;
	await Bun.write(outputPath, generated);
	console.log(`Wrote ${outputPath} (${entries.length} models: ${entries.map((e) => e.id).join(", ")})`);
	if (allNotes.length > 0) {
		console.log("Notes recorded in the generated file:");
		for (const note of allNotes) console.log(`  - ${note}`);
	}
}

await main();
