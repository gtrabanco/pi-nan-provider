#!/usr/bin/env bun
/**
 * Build-time generation of the NaN fallback model catalog.
 *
 * The catalog has ONE source: `scripts/manual-overrides.ts`. This script reads
 * it, validates it, and emits `scripts/models.generated.ts`, which is committed
 * and bundled into the npm package. It performs no network I/O, so it is
 * deterministic and can run anywhere (CI included) — run `bun run
 * generate-models` after touching the overrides.
 *
 * Why a manual source and not models.dev (maintainer decision, 2026-12-04):
 * models.dev is updated by hand, usually lags days behind a NaN launch, and was
 * unavailable exactly when a new model needed to ship. It is no longer read at
 * build time or at runtime.
 *
 * Why the runtime endpoint is not a source either:
 * - `GET /v1/models` DOES report `mode`, `max_input_tokens` and
 *   `max_output_tokens`, and the runtime merge (`src/fetch-models.ts`) applies
 *   them on top of this catalog — that is what gives a brand-new model its real
 *   window the day it launches. It does not report modalities or reasoning, so
 *   it cannot replace this file.
 * - `GET /api/agents/models` (the JSON the NaN CLI reads) reports
 *   `context_window`, `max_output_tokens`, `supports_vision` and
 *   `supports_reasoning`, but it requires a signed-in session: with an `sk-`
 *   key it answers 401 `session_required` (checked 2026-12-04). Unusable here
 *   until NaN opens it to API keys.
 *
 * Provenance rules (enforced, not decorative):
 * - Every emitted number must come from a `MANUAL_OVERRIDES` entry with a
 *   provenance note recording where it was confirmed. Nothing is invented.
 * - Every field this script needs must be present in the override; a missing
 *   one fails the build instead of falling back to a guess.
 * - The official community chat models (qwen3.6, gemma4, deepseek-v4-flash,
 *   mimo-v2.6-flash) MUST reach the catalog or this script exits non-zero.
 * - Non-chat endpoint ids are excluded via `NON_CHAT_MODEL_IDS`, the same
 *   constant the runtime merge applies.
 */

import type { GeneratedModelEntry } from "../src/fetch-models.ts";
import { NON_CHAT_MODEL_IDS } from "../src/fetch-models.ts";
import { buildModelFacts, overrideFieldKeys } from "../src/model-facts-core.ts";
import type { ManualModelOverride } from "./manual-overrides.ts";
import { MODEL_DETAIL_NOTES, MANUAL_OVERRIDES } from "./manual-overrides.ts";
import { MODEL_FACTS } from "./model-facts.ts";

const CATALOG_SOURCE = "scripts/manual-overrides.ts";

/**
 * Per-entry compat: the LiteLLM-confirmed NAN_COMPAT shared by every NaN
 * model, with any per-model MANUAL_OVERRIDES.maxTokensField applied. The
 * strict-schema sanitizer reads `compat.maxTokensField` at request time to
 * decide whether `max_completion_tokens` survives to the wire (issue #34),
 * so the generated entry is the single place that value can come from.
 */
function buildCompat(override: ManualModelOverride | undefined): typeof NAN_COMPAT {
	const compat = { ...NAN_COMPAT } as typeof NAN_COMPAT & {
		supportsMidConvoToolAdditions?: boolean;
		cacheControlFormat?: "anthropic";
		supportsLongCacheRetention?: boolean;
		promptCacheKeyMode?: "auto" | "disabled" | "enabled";
	};
	if (override?.maxTokensField) compat.maxTokensField = override.maxTokensField;
	if (override?.midConvoSystemMessages !== undefined) {
		compat.supportsMidConvoSystemMessages = override.midConvoSystemMessages;
	}
	// The #58-bis half: ABSENT stays off the wire object (pi-ai treats an unset
	// flag as false; the catalog records only measured claims). The NAN_COMPAT
	// seed's false placeholder is overwritten only when an override settles it.
	if (override?.midConvoToolAdditions !== undefined) {
		compat.supportsMidConvoToolAdditions = override.midConvoToolAdditions;
	} else {
		delete (compat as { supportsMidConvoToolAdditions?: boolean }).supportsMidConvoToolAdditions;
	}
	if (override?.cacheCompat) Object.assign(compat, override.cacheCompat);
	return compat;
}

/**
 * Official community chat models per https://nan.builders/docs/models
 * (checked 2026-09-29). Each MUST reach the catalog or generation fails.
 */
const REQUIRED_MODEL_IDS = ["qwen3.6", "gemma4", "deepseek-v4-flash", "mimo-v2.6-flash"] as const;

/**
 * Models the provider has removed. Excluded at generation time with the
 * recorded reason — a regeneration must never resurrect an entry the gateway
 * no longer serves (this happened with glm5.2, hand-removed 2026-09-05 and
 * re-listed by models.dev by 2026-09-07).
 */
const PROVIDER_REMOVED_MODEL_IDS: Record<string, string> = {
	"glm5.2":
		"removed by NaN (2026-09-05); absent from the official chat model list in https://nan.builders/openapi.json and https://nan.builders/docs/models (checked 2026-09-07) — excluded so regeneration does not resurrect it",
	"mimo-v2.5":
		"removed by NaN (checked 2026-09-29): zero mentions in https://nan.builders/docs/models and in the model param description of https://nan.builders/openapi.json — superseded by mimo-v2.6-flash; excluded so regeneration does not resurrect it",
};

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
	// The tools half of the mid-conversation gate (pi-ai requires BOTH flags for
	// in-place tool additions). Catalog-wide OFF by default: only models whose
	// MANUAL_OVERRIDES entry carries midConvoToolAdditions: true declare it
	// (the #58-bis battery, owner-approved 2026-12-22). Declared here so the
	// shared type admits the key; the default value is overwritten per model in
	// buildCompat only when the override sets it.
	supportsMidConvoToolAdditions: false as boolean,
};

/**
 * Catalog cost for every chat model: zero, by maintainer decision. NaN bills a
 * credit pool (1 credit ≈ 0.026 €) and not per-token USD, so pi's per-token
 * cost estimate has nothing to report here. `/v1/usage` reports credits
 * consumed per model, not a unit price, so there is no number to derive. A
 * model with a confirmed per-token price can still override it through
 * MANUAL_OVERRIDES.cost.
 */
const NAN_CATALOG_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } as const;

const NAN_COST_NOTE =
	"cost: input/output stay 0 — NaN bills a credit pool (1 credit ≈ 0.026 €), not per-token USD, so pi's USD cost estimate does not apply; GET /v1/usage reports credits consumed per model. 2026-12-22 refinement (maintainer's Credit packs dashboard HTML): cost.cacheRead/cacheWrite carry the per-1M CREDIT rates for cached input and its cache-write premium where the dashboard prices them, because pi-ai's cache-warming economics (evaluateCacheWarming) read exactly those two fields to decide whether a refresh pays for itself; membership-included models keep all four at 0. A confirmed per-token price still overrides through MANUAL_OVERRIDES.cost (delete NAN_CATALOG_COST in scripts/generate-models.ts to adopt it).";

const NAN_COMPAT_NOTE =
	"compat matches the maintainer's working ~/.pi/agent/models.json LiteLLM config for api.nan.builders (2026-09-04): supportsDeveloperRole false, supportsReasoningEffort true, maxTokensField max_tokens. NaN's docs example sets only supportsDeveloperRole: true and is not battle-tested. supportsFinishReason true (2026-09-13, issue #2): the LiteLLM gateway intermittently closes SSE streams before emitting finish_reason; with true pi-ai raises 'Stream ended without finish_reason', which matches pi-ai's retryable-provider pattern ('ended without') and is retried automatically, whereas false silently synthesized stop/toolUse and stalled the turn mid-answer. supportsUsageInStreaming true (2026-09-16, issue #7): NaN's published schema is silent about stream_options, but the live gateway honors it — two identical streaming calls per model, differing only in stream_options: { include_usage: true }, returned 0 usage chunks without it and exactly 1 with it (prompt/completion/reasoning/cached token counts) on deepseek-v4-flash, glm5.3-flash, qwen3.6, mimo-v2.5 and gemma4, and a real pi session then recorded token counts where it recorded zeros. pi-ai only sends stream_options when this is not false, and the sanitizer forwards it when the model declares true, so chat models opt in by default and usage is reported (issue #4). A model that does not report streaming usage can still opt out per model with a models.json compat override (supportsUsageInStreaming: false); the sanitizer then strips stream_options and the payload stays strict. supportsMidConvoSystemMessages true (issue #58, maintainer-approved probe 2026-12-03): collapsing a mid-conversation system message into the leading prompt rewrites the request head and costs the prompt cache — measured on deepseek-v4-flash at 0/408 cached tokens collapsed vs 256/408 in place, with an offline corpus of 79,948 turns showing 94.3% of delta turns losing more than five cache-hit points against 6.3% of the control — and pi-ai 1.8.0 already declares the flag true in 13 of its own provider families. The three exceptions pin false through MANUAL_OVERRIDES (deepseek-v4-pro follows upstream #12658; hy4 and hy4-flash were not probed). NAN_MIDCONVO_SYSTEM=0 turns the catalog value off at read time and a per-model models.json compat override wins last.";

function fail(message: string): never {
	console.error(`generate-models: ${message}`);
	process.exit(1);
}

/**
 * Build one catalog entry from its override. Every field the pi-ai Model needs
 * must be declared: there is no upstream mirror to fall back to any more, so a
 * missing value is a build failure rather than a guess.
 */
function buildEntry(modelId: string, override: ManualModelOverride): GeneratedModelEntry {
	const isClassifier = override.type === "classifier";
	const required = (
		isClassifier ? ["name", "input", "contextWindow"] : ["name", "reasoning", "input", "contextWindow", "maxTokens"]
	) as readonly (keyof ManualModelOverride)[];
	const missing = required.filter((key) => override[key] === undefined);
	if (missing.length > 0) {
		fail(
			`MANUAL_OVERRIDES["${modelId}"] is missing ${missing.join(", ")} — the catalog has no other source, ` +
				"so every field must be declared with its provenance note",
		);
	}
	if (!override.note || override.note.trim().length === 0) {
		fail(`MANUAL_OVERRIDES["${modelId}"] has no provenance note`);
	}
	if ((override.contextWindow ?? 0) <= 0) {
		fail(`MANUAL_OVERRIDES["${modelId}"] declares a non-positive contextWindow`);
	}
	if (!isClassifier && (override.maxTokens ?? 0) <= 0) {
		fail(`MANUAL_OVERRIDES["${modelId}"] declares a non-positive maxTokens`);
	}
	const declaredInput = override.input ?? [];
	if (declaredInput.length === 0 || !declaredInput.includes("text")) {
		fail(`MANUAL_OVERRIDES["${modelId}"].input must include "text"`);
	}

	const detail = MODEL_DETAIL_NOTES[modelId];
	const sharedNotes = isClassifier ? [] : [NAN_COMPAT_NOTE, NAN_COST_NOTE];
	return {
		id: modelId,
		...(isClassifier ? { type: "classifier" as const } : {}),
		name: override.name!,
		reasoning: override.reasoning ?? false,
		input: [...(override.input ?? ["text"])],
		cost: override.cost ?? { ...NAN_CATALOG_COST },
		contextWindow: override.contextWindow!,
		maxTokens: override.maxTokens ?? 0,
		...(override.inputLimits?.images !== undefined
			? { inputLimits: { images: { ...override.inputLimits.images } } }
			: {}),
		...(override.reasoningEffortValues !== undefined
			? { reasoningEffortValues: [...override.reasoningEffortValues] }
			: {}),
		...(override.thinkingLevelMap ? { thinkingLevelMap: { ...override.thinkingLevelMap } } : {}),
		...(override.promptCache ? { promptCache: { ...override.promptCache } } : {}),
		...(override.api !== undefined ? { api: override.api } : {}),
		...(override.toolsRequireEffortNone !== undefined
			? { toolsRequireEffortNone: override.toolsRequireEffortNone }
			: {}),
		...(override.toolsNeverOnChat !== undefined ? { toolsNeverOnChat: override.toolsNeverOnChat } : {}),
		...(override.twinBaseId !== undefined ? { twinBaseId: override.twinBaseId } : {}),
		...(isClassifier ? {} : { compat: buildCompat(override) }),
		notes: [...sharedNotes, ...(detail ? [`detail: "${modelId}" — ${detail}`] : []), override.note],
	};
}

async function main(): Promise<void> {
	const entries: GeneratedModelEntry[] = [];
	const skipped: string[] = [];

	for (const [modelId, override] of Object.entries(MANUAL_OVERRIDES)) {
		const removedReason = PROVIDER_REMOVED_MODEL_IDS[modelId];
		if (removedReason) {
			skipped.push(`provider-removed: "${modelId}" excluded from the catalog (${removedReason})`);
			continue;
		}
		const nonChatReason = NON_CHAT_MODEL_IDS[modelId];
		if (nonChatReason && override.type !== "classifier") {
			fail(
				`MANUAL_OVERRIDES["${modelId}"] is classified as non-chat (${nonChatReason}) — a chat catalog entry cannot be an image/video/audio endpoint`,
			);
		}
		entries.push(buildEntry(modelId, override));
	}

	// A manual-only detail note must describe a catalogued model: a note for an
	// id nobody declares is a stale record, not a model.
	for (const modelId of Object.keys(MODEL_DETAIL_NOTES)) {
		if (!MANUAL_OVERRIDES[modelId]) {
			fail(
				`MODEL_DETAIL_NOTES["${modelId}"] has a detail note but no MANUAL_OVERRIDES entry — ` +
					"the note would never reach the catalog",
			);
		}
	}

	entries.sort((a, b) => a.id.localeCompare(b.id));
	const chatEntries = entries.filter((entry) => entry.type !== "classifier");
	const classifierEntries = entries.filter((entry) => entry.type === "classifier");

	const entryIds = new Set(entries.map((entry) => entry.id));
	const missingRequired = REQUIRED_MODEL_IDS.filter((id) => !entryIds.has(id));
	if (missingRequired.length > 0) {
		fail(
			`required models missing from the catalog: ${missingRequired.join(", ")} (official community chat models per ` +
				"https://nan.builders/docs/models) — do NOT invent their data; confirm them in the docs and add them " +
				"to MANUAL_OVERRIDES with a source note.",
		);
	}

	// Validate the manual facts layer against the catalog just built: a missing
	// declaration, a ghost id, a value outside its documented union or a cell
	// without provenance is a build failure, never a silently incomplete export.
	const generatedAt = new Date().toISOString();
	const factsMeta = {
		source: CATALOG_SOURCE,
		fetchedAt: generatedAt,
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
			// Record every exclusion unconditionally so a regeneration can never
			// drop the reason a model is absent from the catalog.
			...Object.entries(PROVIDER_REMOVED_MODEL_IDS).map(
				([id, reason]) => `provider-removed: "${id}" excluded from the catalog (${reason})`,
			),
			...Object.entries(NON_CHAT_MODEL_IDS).map(
				([id, reason]) => `non-chat: "${id}" excluded from the chat catalog (${reason})`,
			),
			...entries.flatMap((entry) => entry.notes ?? []),
		]),
	];

	const generatedFile = `// This file is auto-generated by scripts/generate-models.ts
// Do not edit manually — run \`bun run generate-models\` to update.
//
// Source: ${CATALOG_SOURCE} (no network at build time), generated ${generatedAt}
// Provenance: every contextWindow/maxTokens/input/reasoning value traces to that
// override's note below. Nothing is invented; a model without a complete
// declaration fails the build instead of being guessed.
//
// The runtime merge (src/fetch-models.ts) applies the live GET /v1/models
// numbers (mode, max_input_tokens, max_output_tokens) on top of this snapshot,
// so a model NaN launches before the next regeneration still gets its real
// context window and output ceiling.

import type { GeneratedModelEntry } from "../src/fetch-models.ts";

export const NAN_GENERATED_MODELS: readonly GeneratedModelEntry[] = ${JSON.stringify(chatEntries, null, "\t")};

export const NAN_CLASSIFIER_MODELS: readonly GeneratedModelEntry[] = ${JSON.stringify(classifierEntries, null, "\t")};

export const GENERATED_CATALOG_META = {
	source: "${CATALOG_SOURCE}",
	fetchedAt: "${generatedAt}",
	modelCount: ${entries.length},
	models: ${JSON.stringify(entries.map((entry) => entry.id))},
	notes: ${JSON.stringify(allNotes, null, "\t")},
} as const;
`;

	const outputPath = new URL("./models.generated.ts", import.meta.url).pathname;
	// Emit in the repo's bunfmt style (bunfig [fmt]: tabs, width 120) so the
	// regenerated file is already stable for `bun run fmt` and the pre-push
	// catalog check — otherwise every regen re-diffed against the formatted tree.
	const fmt = Bun.spawn({
		cmd: ["bun", "fmt", "--stdin-filepath=models.generated.ts"],
		stdin: "pipe",
		stdout: "pipe",
		stderr: "inherit",
	});
	fmt.stdin.write(generatedFile);
	fmt.stdin.end();
	const [formatted, exitCode] = await Promise.all([new Response(fmt.stdout).text(), fmt.exited]);
	if (exitCode !== 0 || formatted.length === 0) {
		console.error("generate-models: bun fmt failed; writing the raw file instead.");
		await Bun.write(outputPath, generatedFile);
	} else {
		await Bun.write(outputPath, formatted);
	}
	console.log(
		`Wrote ${outputPath} (${entries.length} models: ${chatEntries.length} chat, ${classifierEntries.length} classifier: ${entries.map((e) => e.id).join(", ")})`,
	);
	if (allNotes.length > 0) {
		console.log("Notes recorded in the generated file:");
		for (const note of allNotes) console.log(`  - ${note}`);
	}
}

await main();
