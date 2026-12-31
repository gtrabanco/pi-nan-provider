/**
 * MODEL_FACTS — the manual layer of the exported model-facts catalog
 * (issue #47).
 *
 * Same posture as `MANUAL_OVERRIDES`: this is the place a hand-maintained fact
 * enters the build, with provenance, instead of being transcribed from README
 * prose by a consumer. `scripts/generate-models.ts` validates these
 * declarations against the catalog it just generated (every catalog id
 * declared, no ghost ids, every value inside its documented union, every cell
 * sourced), and `src/model-facts.ts` projects them into the frozen public
 * record.
 *
 * The carried capabilities (context window, max tokens, cost, modalities,
 * reasoning map, compat) are NOT repeated here — they are read from the
 * generated catalog entry, which already carries its own provenance notes.
 * Only the eight facts this issue promotes out of prose are declared.
 *
 * Sources (`sources` ids) resolve through `NAN_FACT_SOURCES` in
 * `src/model-facts-core.ts`:
 * - `docs` / `docs-reasoning` / `docs-cross-model`: https://nan.builders/docs/models
 *   (checked 2026-11-23). `docs-cross-model` marks a statement made on the
 *   deepseek-v4-flash card about the GLM models, qwen3.6 and gemma4.
 * - `model-guide`: https://nan.builders/model-guide (the NaN community guide
 *   that publishes a cache rate per model).
 * - `measured-36`: the qwen3.8-flash 2026-11-18 probe recorded in issue #36 —
 *   a measurement beats the docs, which still describe the pre-fix exception.
 * - `none`: no positive claim (the `unmeasured` sentinel, or a field the
 *   catalog does not declare).
 *
 * Per-model evidence, all from the sources above:
 * - Tool protocol: the docs spell it on every card — "Tool calling (XML
 *   format)" on qwen3.8-flash, qwen3.6 and gemma4, "Tool calling (function
 *   calling)" on the other ten.
 * - `max_tokens` semantics: the docs' reasoning section says the output budget
 *   "is used exactly as you send it on every model … Reasoning tokens are spent
 *   from that same budget", and names qwen3.8-max as the model where
 *   "`max_tokens` only bounds the visible answer". qwen3.8-flash is the same
 *   exception on paper, but the 2026-11-18 probe (max_tokens=64 →
 *   completion_tokens=64, all reasoning) measured the fixed behaviour, so that
 *   cell follows the measurement.
 * - Thinking budget: the docs make `thinking_budget`/`thinking_token_budget` a
 *   hard 1–32768 cap on qwen3.6, gemma4 and qwen3.8-flash, state it "is not
 *   honoured on this model" for qwen3.8-max, and keep every other model out of
 *   the contract ("depending on the model it is rejected with a 400 or
 *   ignored") — which is `unmeasured`, not `ignored`.
 * - Cache mode: the model guide publishes a cache rate for eleven models and no
 *   opt-in parameter is documented anywhere, so the cache engages
 *   automatically; qwen3.6 and gemma4 have no published rate and stay
 *   `unmeasured`.
 * - Billing class: the docs' Billing row reads "credits · larger model" on the
 *   six larger models and "credits" on the rest; no chat model is quota-billed.
 * - Structured output: documented per model (json_object and/or json_schema);
 *   silence is `unmeasured`, never a guessed `true`.
 * - Parallel tool calls: nothing documents or measures several tool calls per
 *   assistant turn, so every cell is `unmeasured`.
 * - Cold ceiling: the only measurement is endpoint-wide, so every model carries
 *   `unmeasured` and the number ships as `NAN_ENDPOINT_FACTS`.
 *
 * The seven December 2026 models (issue #99) cite their own card through
 * `docs-99`: it is the same URL, checked a later date, and the only source for
 * the two shapes the older values could not express — a tool surface restricted
 * to one endpoint or to reasoning-off (`gpt-6.1-terra`, `gpt-6.1-sol`,
 * `gpt-6-astra`) and an explicit-opt-in prompt cache (the Claude trio, whose
 * `cache_control` blocks are what pi's cache rate has to describe).
 */

import type {
	ModelFactsDeclaration,
	ModelFactsDeclarations,
	NanFactSource,
	NanNewFactCell,
} from "../src/model-facts-core.ts";

/**
 * Default provenance per cell. A model overrides only the cells whose evidence
 * differs from "documented on its own card, with a published cache rate".
 */
const BASE_SOURCES: Readonly<Record<NanNewFactCell, NanFactSource>> = {
	toolCalling: "docs",
	maxTokensSemantics: "docs",
	thinkingBudget: "none",
	coldCeilingTokens: "none",
	cacheMode: "model-guide",
	billingClass: "docs",
	parallelToolCalls: "none",
	structuredOutput: "none",
};

/** Compact declaration: the eight values, with provenance defaulting to BASE_SOURCES. */
function declaration(
	facts: Omit<ModelFactsDeclaration, "sources">,
	sources: Partial<Record<NanNewFactCell, NanFactSource>> = {},
): ModelFactsDeclaration {
	return { ...facts, sources: { ...BASE_SOURCES, ...sources } };
}

/**
 * Per-model declarations, keyed by catalog id. A model missing here fails the
 * build (`bun run generate-models`) and the test corpus.
 */
export const MODEL_FACTS: ModelFactsDeclarations = {
	"deepseek-v4-flash": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{ structuredOutput: "live-models", parallelToolCalls: "live-models" },
	),
	"deepseek-v4-pro": declaration({
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		coldCeilingTokens: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		// The wire sends `supports_response_schema: false` and says nothing about
		// `supports_json_object`, so one negative does not prove the other: the
		// cell stays open rather than claiming either answer (issue #101 S3).
		parallelToolCalls: "unmeasured",
		structuredOutput: "unmeasured",
	}),
	gemma4: declaration(
		{
			toolCalling: "xml",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "honoured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "unmeasured",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{
			thinkingBudget: "docs-reasoning",
			cacheMode: "none",
			structuredOutput: "live-models",
			parallelToolCalls: "live-models",
		},
	),
	"glm5.3": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		{ structuredOutput: "docs-cross-model" },
	),
	"glm5.3-flash": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{ structuredOutput: "live-models", parallelToolCalls: "live-models" },
	),
	hy4: declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		{ structuredOutput: "live-models" },
	),
	"hy4-flash": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		{ structuredOutput: "live-models" },
	),
	"kimi-k3.1-pro": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		// The wire measures json_schema support but stays silent on
		// parallel function calling and on json_object.
		{ structuredOutput: "live-models" },
	),
	"mimo-v2.6-flash": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		// The one model whose wire row also carries `supports_audio_input: true`;
		// pi's `input` union has no audio member, so that fact stays unprojected
		// (issue #101 PE-101-12).
		{ structuredOutput: "live-models", parallelToolCalls: "live-models" },
	),
	"qwen3.6": declaration(
		{
			toolCalling: "xml",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "honoured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "unmeasured",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{
			thinkingBudget: "docs-reasoning",
			cacheMode: "none",
			structuredOutput: "live-models",
			parallelToolCalls: "live-models",
		},
	),
	"qwen3.8-flash": declaration(
		{
			toolCalling: "xml",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "honoured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{
			thinkingBudget: "docs-reasoning",
			maxTokensSemantics: "measured-36",
			structuredOutput: "live-models",
			parallelToolCalls: "live-models",
		},
	),
	"qwen3.8-max": declaration(
		{
			toolCalling: "openai-tools",
			// NaN's own answer (issue #73, 2026-12-14): their `visible_answer` value
			// for this model was not measured by them, and they direct treating it as
			// `total` until they re-measure — which our 32/32 probe already showed.
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "ignored",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		{ maxTokensSemantics: "nan-73-answers", thinkingBudget: "docs-reasoning", structuredOutput: "live-models" },
	),
	// The December 2026 model: its card prices cached input (0.17 credits per 1M)
	// and documents no opt-in, so the cache engages automatically. The community
	// model guide predates it, hence cacheMode cites the docs instead.
	"qwen4-35b-a3b": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{ cacheMode: "docs", structuredOutput: "live-models", parallelToolCalls: "live-models" },
	),
	"qwen4-max": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: "unmeasured",
			structuredOutput: true,
		},
		{ structuredOutput: "live-models" },
	),
	// ── December 2026: the seven models of issue #99 ──────────────────────────
	// The card citations (`docs-99`, checked 2026-12-11) cover the cells the wire
	// does not define: the reasoning ladders, the prices, the cache mode. The tool
	// surface, `parallelToolCalls` and `structuredOutput` are measured by
	// `GET /v1/models` (2026-12-14) and cite `live-models`; the wire supersedes two
	// card claims there (terra's chat-completions tools, the Claude trio's
	// structured output — D-101-15).
	"glm5.4": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: true,
			structuredOutput: true,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"gpt-6.1-terra": declaration(
		{
			// Issue #110 probes (2026-12-15) re-measured the 2026-12-11 card's
			// condition: chat function tools accepted exactly at reasoning_effort
			// none (SUPERSEDES the 2026-12-14 wire reading D-101-15 recorded). The
			// provider now reads the payload's resolved effort (source: the chat
			// entry's toolsRequireEffortNone pin); tools + reasoning ride the
			// gpt-6.1-terra-responses twin.
			toolCalling: "openai-tools-reasoning-only",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "issue-110",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"gpt-6.1-sol": declaration(
		{
			toolCalling: "responses-only",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"gpt-6-astra": declaration(
		{
			toolCalling: "responses-only",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"claude-haiku-5-5": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "opt-in",
			billingClass: "credit-standard",
			parallelToolCalls: true,
			// 2026-12-14 wire: `supports_response_schema: false` with
			// `supports_json_object: false` on the Claude trio (D-101-15).
			structuredOutput: false,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"claude-sonnet-5-5": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "opt-in",
			billingClass: "credit-larger",
			parallelToolCalls: true,
			structuredOutput: false,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	"claude-opus-5-5": declaration(
		{
			toolCalling: "openai-tools",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "opt-in",
			billingClass: "credit-larger",
			parallelToolCalls: true,
			structuredOutput: false,
		},
		{
			toolCalling: "live-models",
			maxTokensSemantics: "docs-99",
			cacheMode: "docs-99",
			billingClass: "docs-99",
			parallelToolCalls: "live-models",
			structuredOutput: "live-models",
		},
	),
	// The NaN structured decision model (issue #139): classifier, never a chat
	// model; billing is the decision endpoint's credits/M input rate, output 0.
	"qwen4-35b-a3b-decide": {
		toolCalling: "none",
		maxTokensSemantics: "unmeasured",
		thinkingBudget: "unmeasured",
		coldCeilingTokens: "unmeasured",
		cacheMode: "unmeasured",
		billingClass: "decision",
		parallelToolCalls: "unmeasured",
		structuredOutput: "unmeasured",
		sources: {
			toolCalling: "issue-139",
			maxTokensSemantics: "none",
			thinkingBudget: "none",
			coldCeilingTokens: "none",
			cacheMode: "none",
			billingClass: "issue-139",
			parallelToolCalls: "none",
			structuredOutput: "none",
		},
	},
	// The four /v1/responses twins (issue #110). Every carried cell comes from
	// the twin's generated catalog entry — the same values as its base, because
	// generation copies them (D-110-03) — so their provenance id is `catalog`
	// rather than the base model's, and `toolCalling` names the transport.
	"gpt-6.1-terra-responses": declaration(
		{
			toolCalling: "openai-responses",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "issue-110",
			parallelToolCalls: "catalog",
			structuredOutput: "catalog",
			maxTokensSemantics: "catalog",
		},
	),
	"gpt-6.1-sol-responses": declaration(
		{
			toolCalling: "openai-responses",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "issue-110",
			parallelToolCalls: "catalog",
			structuredOutput: "catalog",
			maxTokensSemantics: "catalog",
		},
	),
	"gpt-6-astra-responses": declaration(
		{
			toolCalling: "openai-responses",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "issue-110",
			parallelToolCalls: "catalog",
			structuredOutput: "catalog",
			maxTokensSemantics: "catalog",
		},
	),
	"glm5.4-responses": declaration(
		{
			toolCalling: "openai-responses",
			maxTokensSemantics: "bounds-total",
			thinkingBudget: "unmeasured",
			coldCeilingTokens: "unmeasured",
			cacheMode: "automatic",
			billingClass: "credit-larger",
			parallelToolCalls: false,
			structuredOutput: true,
		},
		{
			toolCalling: "issue-110",
			parallelToolCalls: "catalog",
			structuredOutput: "catalog",
			maxTokensSemantics: "catalog",
		},
	),
};
