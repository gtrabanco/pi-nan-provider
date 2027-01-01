/**
 * Issue #47 — the exported, typed, provenance-carrying model-facts catalog.
 *
 * These tests are the acceptance corpus for the public export: they assert the
 * shipped surface (export path, key set, immutability), that the carried cells
 * are the generated catalog's own values, the documented matrix for the eight
 * new facts (each traced to `https://nan.builders/docs/models`,
 * `https://nan.builders/model-guide`, or a dated measurement already recorded
 * in the repo), and that no cell can be added without a provenance id.
 */

import { describe, expect, test } from "bun:test";
import { NAN_CLASSIFIER_MODELS, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { MANUAL_OVERRIDES } from "../scripts/manual-overrides.ts";
import { MODEL_FACTS } from "../scripts/model-facts.ts";
import { NAN_ENDPOINT_FACTS, NAN_FACT_SOURCES, NAN_MODEL_FACTS, NAN_MODEL_FACTS_META } from "../src/model-facts.ts";
import { buildModelFacts, FACT_CELLS, overrideFieldKeys, type NanModelFacts } from "../src/model-facts-core.ts";
import { NON_CHAT_MODEL_IDS } from "../src/fetch-models.ts";
import * as packageEntry from "../src/index.ts";

/** The exact key set of one entry. Anything added here is new public surface. */
const ENTRY_KEYS = [
	"billingClass",
	"cacheMode",
	"coldCeilingTokens",
	"compat",
	"contextWindow",
	"cost",
	"id",
	"input",
	"maxTokens",
	"maxTokensSemantics",
	"name",
	"notes",
	"parallelToolCalls",
	"provenance",
	"reasoning",
	"reasoningEffortValues",
	"structuredOutput",
	"thinkingBudget",
	"thinkingLevelMap",
	"toolCalling",
].sort();

/** Chat model ids the catalog ships, and only those, are chat facts. */
const CATALOG_IDS = NAN_GENERATED_MODELS.map((entry) => entry.id).sort();
/** Issue #139 adds the one classifier fact row beside the chat catalog. */
const CLASSIFIER_IDS = NAN_CLASSIFIER_MODELS.map((entry) => entry.id).sort();
const ALL_FACT_IDS = [...CATALOG_IDS, ...CLASSIFIER_IDS].sort();

interface ExpectedFacts {
	toolCalling: NanModelFacts["toolCalling"];
	maxTokensSemantics: NanModelFacts["maxTokensSemantics"];
	thinkingBudget: NanModelFacts["thinkingBudget"];
	cacheMode: NanModelFacts["cacheMode"];
	billingClass: NanModelFacts["billingClass"];
	structuredOutput: NanModelFacts["structuredOutput"];
}

/**
 * The documented matrix. Provenance lives in the module source table; each row
 * here is the value a consumer reads.
 *
 * - toolCalling: docs capabilities wording — "Tool calling (XML format)" on
 *   qwen3.8-flash, qwen3.6 and gemma4, "Tool calling (function calling)" on the
 *   other ten (`https://nan.builders/docs/models`, checked 2026-11-23).
 * - maxTokensSemantics: docs say the output budget "is used exactly as you send
 *   it on every model … Reasoning tokens are spent from that same budget";
 *   qwen3.8-max is the documented "max_tokens only bounds the visible answer"
 *   model. qwen3.8-flash is rows-bounded too, measured 2026-11-18 (issue #36:
 *   max_tokens=64 → completion_tokens=64), which beats the stale docs sentence.
 * - thinkingBudget: honoured (hard 1–32768 cap) on qwen3.6/gemma4/qwen3.8-flash,
 *   explicitly not honoured on qwen3.8-max, outside the contract elsewhere.
 * - cacheMode: a per-model cache rate is published in the NaN model guide for
 *   every model except qwen3.6 and gemma4, and no opt-in parameter exists.
 * - billingClass: the docs' "credits · larger model" row.
 * - structuredOutput: documented json_object/json_schema per model; silence is
 *   `unmeasured`.
 */
const EXPECTED: Readonly<Record<string, ExpectedFacts>> = {
	"deepseek-v4-flash": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"deepseek-v4-pro": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: "unmeasured",
	},
	gemma4: {
		toolCalling: "xml",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "honoured",
		cacheMode: "unmeasured",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"glm5.3": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"glm5.3-flash": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	hy4: {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"hy4-flash": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"kimi-k3.1-pro": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"mimo-v2.6-flash": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"qwen3.6": {
		toolCalling: "xml",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "honoured",
		cacheMode: "unmeasured",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"qwen3.8-flash": {
		toolCalling: "xml",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "honoured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"qwen3.8-max": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "ignored",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"qwen4-35b-a3b": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		structuredOutput: true,
	},
	"qwen4-35b-a3b-decide": {
		toolCalling: "none",
		maxTokensSemantics: "unmeasured",
		thinkingBudget: "unmeasured",
		cacheMode: "unmeasured",
		billingClass: "decision",
		structuredOutput: "unmeasured",
	},
	"qwen4-max": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	// ── Issue #99: the seven December 2026 models ──────────────────────────
	// The cards (checked 2026-12-11) document the reasoning ladders, cache mode and
	// prices; the 2026-12-14 wire measures the tool surface and structured output.
	// Issue #110 (2026-12-15) then re-measured terra's tool surface: the card's
	// reasoning-off condition is real, so its cell is `openai-tools-reasoning-only`
	// (the 2026-12-14 wire-only reading `responses-only` is superseded), and the
	// Claude trio publishes no response schema (D-101-15). The issue #110 twins
	// follow as `openai-responses` entries copied from their base models.
	"glm5.4": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6.1-terra": {
		toolCalling: "openai-tools-reasoning-only",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6.1-sol": {
		toolCalling: "responses-only",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6-astra": {
		toolCalling: "responses-only",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"glm5.4-responses": {
		toolCalling: "openai-responses",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6.1-terra-responses": {
		toolCalling: "openai-responses",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6.1-sol-responses": {
		toolCalling: "openai-responses",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"gpt-6-astra-responses": {
		toolCalling: "openai-responses",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-larger",
		structuredOutput: true,
	},
	"claude-haiku-5-5": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "opt-in",
		billingClass: "credit-standard",
		structuredOutput: false,
	},
	"claude-sonnet-5-5": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "opt-in",
		billingClass: "credit-larger",
		structuredOutput: false,
	},
	"claude-opus-5-5": {
		toolCalling: "openai-tools",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "unmeasured",
		cacheMode: "opt-in",
		billingClass: "credit-larger",
		structuredOutput: false,
	},
};

const factsById = NAN_MODEL_FACTS as Readonly<Record<string, NanModelFacts>>;
const catalogById = new Map([...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS].map((entry) => [entry.id, entry]));

/** Run a mutation attempt, tolerating both strict-mode throws and silent no-ops. */
function attempt(mutation: () => void): void {
	try {
		mutation();
	} catch {
		// Strict mode throws TypeError on a frozen target; that is the expected path.
	}
}

describe("public export (S19, S20)", () => {
	test("the package entry point exposes the catalog, its meta and the endpoint facts", () => {
		const entry = packageEntry as unknown as Record<string, unknown>;
		expect(entry.NAN_MODEL_FACTS).toBe(NAN_MODEL_FACTS);
		expect(entry.NAN_MODEL_FACTS_META).toBe(NAN_MODEL_FACTS_META);
		expect(entry.NAN_ENDPOINT_FACTS).toBe(NAN_ENDPOINT_FACTS);
	});

	test("one entry per billed chat model plus the classifier row, keyed by id", () => {
		expect(Object.keys(NAN_MODEL_FACTS).sort()).toEqual(ALL_FACT_IDS);
		expect(CATALOG_IDS).toHaveLength(25); // 21 chat models + the four issue-#110 responses twins
		expect(CLASSIFIER_IDS).toEqual(["qwen4-35b-a3b-decide"]);
		for (const id of CATALOG_IDS) {
			expect(NON_CHAT_MODEL_IDS[id], `${id} must stay out of the chat facts`).toBeUndefined();
			expect(factsById[id]!.id).toBe(id);
		}
		for (const id of CLASSIFIER_IDS) {
			expect(NON_CHAT_MODEL_IDS[id], `${id} is a non-chat classifier`).toBeDefined();
			expect(factsById[id]!.id).toBe(id);
		}
		for (const id of Object.keys(NON_CHAT_MODEL_IDS)) {
			if (CLASSIFIER_IDS.includes(id)) continue;
			expect(factsById[id], `${id} is a non-chat endpoint`).toBeUndefined();
		}
	});

	test("the entry key set is pinned: facts only, no policy and no pi Model plumbing", () => {
		for (const id of ALL_FACT_IDS) {
			expect(Object.keys(factsById[id]!).sort(), `${id} key set`).toEqual(ENTRY_KEYS);
			for (const forbidden of ["api", "baseUrl", "provider", "type", "rateLimit", "concurrency", "price"]) {
				expect(Object.hasOwn(factsById[id]!, forbidden), `${id} must not carry ${forbidden}`).toBe(false);
			}
		}
	});

	test("the catalog is serializable exactly as read (no undefined cells)", () => {
		for (const id of ALL_FACT_IDS) {
			expect(JSON.parse(JSON.stringify(factsById[id]!))).toEqual(factsById[id]);
		}
	});
});

describe("carried cells mirror the generated catalog (S7, S8, S9)", () => {
	test("every fact id carries the catalog's own capability values", () => {
		for (const id of ALL_FACT_IDS) {
			const entry = catalogById.get(id)!;
			const facts = factsById[id]!;
			expect(facts.contextWindow, id).toBe(entry.contextWindow);
			expect(facts.maxTokens, id).toBe(entry.maxTokens);
			expect(facts.cost, id).toEqual(entry.cost);
			expect(facts.input, id).toEqual(entry.input);
			expect(facts.reasoning, id).toBe(entry.reasoning);
			expect(facts.reasoningEffortValues, id).toEqual(entry.reasoningEffortValues ?? []);
			expect(facts.thinkingLevelMap, id).toEqual(entry.thinkingLevelMap ?? {});
			expect(facts.compat, id).toEqual(entry.compat ?? {});
			expect(facts.name, id).toBe(entry.name);
		}
	});
});

describe("documented capability matrix (S10-S17, S21)", () => {
	test("each documented model matches the documented facts", () => {
		for (const [id, expected] of Object.entries(EXPECTED)) {
			const facts = factsById[id]!;
			expect(facts.toolCalling, `${id} toolCalling`).toBe(expected.toolCalling);
			expect(facts.maxTokensSemantics, `${id} maxTokensSemantics`).toBe(expected.maxTokensSemantics);
			expect(facts.thinkingBudget, `${id} thinkingBudget`).toBe(expected.thinkingBudget);
			expect(facts.cacheMode, `${id} cacheMode`).toBe(expected.cacheMode);
			expect(facts.billingClass, `${id} billingClass`).toBe(expected.billingClass);
			expect(facts.structuredOutput, `${id} structuredOutput`).toBe(expected.structuredOutput);
		}
	});

	test("every model ships a documented tool protocol (no unmeasured cell)", () => {
		// Issue #99 added the restricted values: a model whose function tools only
		// work on /v1/responses (`responses-only`) or only with reasoning off
		// (`openai-tools-reasoning-only`) says so, instead of advertising a tool
		// surface /v1/chat/completions rejects.
		// Issue #99 added the restricted values; issue #110 added the twins'
		// transport value `openai-responses`.
		for (const id of CATALOG_IDS) {
			expect(
				["openai-tools", "xml", "openai-tools-reasoning-only", "responses-only", "openai-responses"],
				id,
			).toContain(factsById[id]!.toolCalling);
		}
	});

	test("parallelToolCalls follows the endpoint: measured where the wire asserts it, unmeasured where it is silent", () => {
		// Issue #101 S8 and the 2026-12-14 addendum: `supports_parallel_function_calling`
		// is published per row on `GET /v1/models`. The rows that assert a value are
		// measured facts — `true` or `false` alike, since a measured `false` is a
		// measurement and not a synonym for silence; every other model's row says
		// nothing, so its cell stays `unmeasured`.
		const measured = CATALOG_IDS.filter((id) => factsById[id]!.parallelToolCalls !== "unmeasured");
		expect(measured).toEqual([
			"claude-haiku-5-5",
			"claude-opus-5-5",
			"claude-sonnet-5-5",
			"deepseek-v4-flash",
			"gemma4",
			"glm5.3-flash",
			"glm5.4",
			"glm5.4-responses",
			"gpt-6-astra",
			"gpt-6-astra-responses",
			"gpt-6.1-sol",
			"gpt-6.1-sol-responses",
			"gpt-6.1-terra",
			"gpt-6.1-terra-responses",
			"mimo-v2.6-flash",
			"qwen3.6",
			"qwen3.8-flash",
			"qwen4-35b-a3b",
		]);
		for (const id of ["gpt-6-astra", "gpt-6.1-sol", "gpt-6.1-terra"]) {
			expect(factsById[id]!.parallelToolCalls, id).toBe(false);
			expect(factsById[id]!.provenance.parallelToolCalls, id).toBe("live-models");
		}
		// The twins copy the base model's measured `false` from the generated
		// entry (generation-time copy, D-110-03), so their provenance is the
		// catalog rather than a live row of their own.
		for (const id of [
			"gpt-6-astra-responses",
			"gpt-6.1-sol-responses",
			"gpt-6.1-terra-responses",
			"glm5.4-responses",
		]) {
			expect(factsById[id]!.parallelToolCalls, id).toBe(false);
			expect(factsById[id]!.provenance.parallelToolCalls, id).toBe("catalog");
		}
		for (const id of measured.filter((entry) => !entry.startsWith("gpt-6") && !entry.endsWith("-responses"))) {
			expect(factsById[id]!.parallelToolCalls, id).toBe(true);
			expect(factsById[id]!.provenance.parallelToolCalls, id).toBe("live-models");
		}
		for (const id of CATALOG_IDS.filter((entry) => !measured.includes(entry))) {
			expect(factsById[id]!.parallelToolCalls, id).toBe("unmeasured");
			expect(factsById[id]!.provenance.parallelToolCalls, id).toBe("none");
		}
	});

	test("billingClass covers exactly the larger models the docs label and the decision classifier", () => {
		const larger = CATALOG_IDS.filter((id) => factsById[id]!.billingClass === "credit-larger");
		expect(larger).toEqual(
			[
				"deepseek-v4-pro",
				"glm5.3",
				"glm5.4",
				"glm5.4-responses",
				"gpt-6-astra",
				"gpt-6-astra-responses",
				"gpt-6.1-sol",
				"gpt-6.1-sol-responses",
				"gpt-6.1-terra",
				"gpt-6.1-terra-responses",
				"hy4",
				"kimi-k3.1-pro",
				"claude-opus-5-5",
				"claude-sonnet-5-5",
				"qwen3.8-max",
				"qwen4-max",
			].sort(),
		);
		expect(CATALOG_IDS.filter((id) => factsById[id]!.billingClass === "quota-only")).toEqual([]);
		expect(ALL_FACT_IDS.filter((id) => factsById[id]!.billingClass === "decision")).toEqual(["qwen4-35b-a3b-decide"]);
	});
});

describe("cold-prompt ceiling (S13, S22, owner option A)", () => {
	test("no model claims a per-model cold ceiling", () => {
		for (const id of ALL_FACT_IDS) {
			expect(factsById[id]!.coldCeilingTokens, `${id} coldCeilingTokens`).toBe("unmeasured");
		}
	});

	test("the measured endpoint-wide ceiling ships separately with its date and scope", () => {
		expect(NAN_ENDPOINT_FACTS.coldCacheCeilingTokens).toBe(200_000);
		expect(NAN_ENDPOINT_FACTS.coldCeilingMeasuredAt).toBe("2026-10-01");
		expect(NAN_ENDPOINT_FACTS.coldCeilingScope).toMatch(/not a model capability/i);
		expect(NAN_ENDPOINT_FACTS.coldCeilingSources).toContain("200,000");
		expect(Object.isFrozen(NAN_ENDPOINT_FACTS)).toBe(true);
	});
});

describe("provenance per cell (S5)", () => {
	test("every cell carries a source id from the closed set, and only cells do", () => {
		for (const id of ALL_FACT_IDS) {
			const provenance = factsById[id]!.provenance;
			expect(Object.keys(provenance).sort(), `${id} provenance keys`).toEqual([...FACT_CELLS].sort());
			for (const cell of FACT_CELLS) {
				expect(Object.hasOwn(NAN_FACT_SOURCES, provenance[cell]), `${id}.${cell} source id`).toBe(true);
			}
		}
	});

	test("every source id resolves to a citation a consumer can check", () => {
		// Direct sources name their URL or a dated measurement; the three
		// note-pointing ids (override, compat, catalog-cost) resolve through the
		// entry's own notes, which is where the generated catalog keeps those
		// provenance strings; "none" must say it is no source at all.
		const notePointers = new Set(["override", "compat", "catalog-cost"]);
		for (const [id, citation] of Object.entries(NAN_FACT_SOURCES)) {
			if (notePointers.has(id)) {
				expect(citation, `${id} citation points into the entry notes`).toContain("notes");
			} else if (id === "none") {
				expect(citation, "none citation").toMatch(/^no source:/);
			} else {
				expect(citation, `${id} citation`).toMatch(/https?:\/\/|\d{4}-\d{2}-\d{2}/);
			}
		}
	});

	test('an unmeasured new-fact cell is sourced as "none", never as a document', () => {
		for (const id of ALL_FACT_IDS) {
			const facts = factsById[id]!;
			for (const cell of FACT_CELLS) {
				const value = facts[cell];
				if (value !== "unmeasured" || cell === "coldCeilingTokens") continue;
				expect(facts.provenance[cell], `${id}.${cell}`).toBe("none");
			}
		}
	});

	test("the documented matrix cites the docs and the measurement, not a guess", () => {
		expect(factsById["qwen3.8-flash"]!.provenance.toolCalling).toBe("docs");
		expect(factsById["qwen3.8-flash"]!.provenance.maxTokensSemantics).toBe("measured-36");
		expect(factsById["qwen3.8-max"]!.provenance.maxTokensSemantics).toBe("nan-73-answers");
		expect(factsById["qwen3.8-max"]!.provenance.thinkingBudget).toBe("docs-reasoning");
		expect(factsById["mimo-v2.6-flash"]!.provenance.cacheMode).toBe("model-guide");
		expect(factsById["gemma4"]!.provenance.cacheMode).toBe("none");
		// Issue #101: the endpoint now measures structured output and parallel tool
		// calls per model, so those cells cite the wire instead of a card (or
		// nothing at all).
		expect(factsById["qwen4-max"]!.provenance.structuredOutput).toBe("live-models");
		expect(factsById["qwen4-35b-a3b"]!.provenance.structuredOutput).toBe("live-models");
		expect(factsById["qwen4-35b-a3b"]!.provenance.cacheMode).toBe("docs");
		expect(factsById["glm5.3"]!.provenance.structuredOutput).toBe("docs-cross-model");
		expect(factsById["qwen3.6"]!.provenance.structuredOutput).toBe("live-models");
		expect(factsById["deepseek-v4-pro"]!.provenance.structuredOutput).toBe("none");
		for (const id of CATALOG_IDS) {
			expect(factsById[id]!.provenance.coldCeilingTokens, `${id} cold ceiling source`).toBe("none");
		}
	});

	test("carried cells point at their real origin (override, models.dev or a shared constant)", () => {
		// glm5.3 pins its context window and modalities in MANUAL_OVERRIDES.
		expect(factsById["glm5.3"]!.provenance.contextWindow).toBe("override");
		expect(factsById["glm5.3"]!.provenance.input).toBe("override");
		// gemma4 declares its window in MANUAL_OVERRIDES like every other model.
		expect(factsById["gemma4"]!.provenance.contextWindow).toBe("override");
		// compat is the shared NAN_COMPAT constant unless the model overrides the field.
		expect(factsById["gemma4"]!.provenance.compat).toBe("compat");
		// qwen3.8-max retired its maxTokensField override (issue #101 S16), so its
		// compat is the shared constant again like every other model's.
		expect(factsById["qwen3.8-max"]!.provenance.compat).toBe("compat");
		// cost is the pinned-zero shared decision unless the model overrides it.
		expect(factsById["gemma4"]!.provenance.cost).toBe("catalog-cost");
	});

	test("the meta exposes the citation table a consumer needs to resolve a cell", () => {
		expect(NAN_MODEL_FACTS_META.sources).toBe(NAN_FACT_SOURCES);
		expect(NAN_MODEL_FACTS_META.source).toBe("scripts/manual-overrides.ts");
		expect(NAN_MODEL_FACTS_META.modelCount).toBe(ALL_FACT_IDS.length);
		expect(NAN_MODEL_FACTS_META.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	});

	test("the citation table itself is frozen, so one consumer cannot rewrite what the next resolves", () => {
		expect(Object.isFrozen(NAN_FACT_SOURCES)).toBe(true);
		expect(Object.isFrozen(NAN_MODEL_FACTS_META.sources)).toBe(true);
	});
});

describe("one frozen record (S20)", () => {
	test("the record, every entry and every nested cell are frozen", () => {
		expect(Object.isFrozen(NAN_MODEL_FACTS)).toBe(true);
		expect(Object.isFrozen(NAN_MODEL_FACTS_META)).toBe(true);
		for (const id of ALL_FACT_IDS) {
			const facts = factsById[id]!;
			expect(Object.isFrozen(facts), `${id} entry`).toBe(true);
			for (const nested of [
				facts.cost,
				facts.compat,
				facts.input,
				facts.reasoningEffortValues,
				facts.thinkingLevelMap,
				facts.provenance,
				facts.notes,
			]) {
				expect(Object.isFrozen(nested), `${id} nested cell`).toBe(true);
			}
		}
	});

	test("a consumer mutation cannot change what the next consumer reads", () => {
		const target = factsById["qwen3.8-flash"]!;
		const before = JSON.stringify(target);
		attempt(() => {
			(target as { maxTokens: number }).maxTokens = 1;
		});
		attempt(() => {
			(target.cost as { input: number }).input = 999;
		});
		attempt(() => {
			(target.provenance as Record<string, string>).toolCalling = "openai-tools";
		});
		attempt(() => {
			(NAN_MODEL_FACTS as Record<string, unknown>).ghost = {};
		});
		expect(JSON.stringify(factsById["qwen3.8-flash"])).toBe(before);
		expect(Object.hasOwn(NAN_MODEL_FACTS, "ghost")).toBe(false);
	});
});

describe("build-time guards: no cell without provenance (S5)", () => {
	const fixtureEntry = {
		id: "fixture-model",
		name: "Fixture Model",
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1_000,
		maxTokens: 100,
		reasoningEffortValues: ["none"],
		thinkingLevelMap: { off: "none" },
		compat: { supportsDeveloperRole: false },
		notes: ["fixture note"],
	} as const;
	const validDeclaration = {
		toolCalling: "xml",
		maxTokensSemantics: "bounds-total",
		thinkingBudget: "honoured",
		coldCeilingTokens: "unmeasured",
		cacheMode: "automatic",
		billingClass: "credit-standard",
		parallelToolCalls: "unmeasured",
		structuredOutput: "unmeasured",
		sources: {
			toolCalling: "docs",
			maxTokensSemantics: "docs",
			thinkingBudget: "docs-reasoning",
			coldCeilingTokens: "none",
			cacheMode: "model-guide",
			billingClass: "docs",
			parallelToolCalls: "none",
			structuredOutput: "none",
		},
	} as const;
	const meta = {
		source: NAN_MODEL_FACTS_META.source,
		fetchedAt: NAN_MODEL_FACTS_META.fetchedAt,
		modelCount: 1,
	};

	test("a fully declared model builds and derives its carried sources", () => {
		const built = buildModelFacts([fixtureEntry as never], { "fixture-model": validDeclaration as never }, {}, meta);
		expect(Object.keys(built)).toEqual(["fixture-model"]);
		expect(built["fixture-model"]!.contextWindow).toBe(1_000);
		expect(built["fixture-model"]!.notes).toEqual(["fixture note"]);
	});

	test("a catalog id without a declaration fails the build", () => {
		expect(() => buildModelFacts([fixtureEntry as never], {}, {}, meta)).toThrow(/fixture-model/);
	});

	test("a declaration without a catalog id fails the build", () => {
		expect(() =>
			buildModelFacts(
				[fixtureEntry as never],
				{
					"fixture-model": validDeclaration as never,
					ghost: validDeclaration as never,
				},
				{},
				meta,
			),
		).toThrow(/ghost/);
	});

	test("a value outside its documented union fails the build", () => {
		expect(() =>
			buildModelFacts(
				[fixtureEntry as never],
				{ "fixture-model": { ...validDeclaration, toolCalling: "grpc" } as never },
				{},
				meta,
			),
		).toThrow(/toolCalling/);
	});

	test("a declared fact without a source fails the build", () => {
		const sources = { ...validDeclaration.sources } as Record<string, string>;
		delete sources.thinkingBudget;
		expect(() =>
			buildModelFacts(
				[fixtureEntry as never],
				{ "fixture-model": { ...validDeclaration, sources } as never },
				{},
				meta,
			),
		).toThrow(/thinkingBudget/);
	});

	test("a source id outside the closed set fails the build", () => {
		expect(() =>
			buildModelFacts(
				[fixtureEntry as never],
				{
					"fixture-model": {
						...validDeclaration,
						sources: { ...validDeclaration.sources, cacheMode: "vibes" },
					} as never,
				},
				{},
				meta,
			),
		).toThrow(/cacheMode/);
	});
});

describe("the manual facts layer and the shipped catalog agree (S6)", () => {
	test("every catalog id is declared, and nothing else is", () => {
		expect(Object.keys(MODEL_FACTS).sort()).toEqual(ALL_FACT_IDS);
	});

	test("rebuilding from the shipped catalog is deterministic and needs no fetch", () => {
		const rebuilt = buildModelFacts(
			[...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS],
			MODEL_FACTS,
			overrideFieldKeys(MANUAL_OVERRIDES),
			NAN_MODEL_FACTS_META,
		);
		expect(rebuilt).toEqual(NAN_MODEL_FACTS);
	});

	test("the catalog does not change what the provider registers", () => {
		// Facts are a read-only projection; the registration path still derives
		// its models from the generated catalog alone (issue #19 overlay intact).
		const { nanBaselineModels } = packageEntry as unknown as {
			nanBaselineModels?: unknown;
		};
		expect(nanBaselineModels).toBeUndefined();
		for (const id of CATALOG_IDS) {
			expect(factsById[id]!.id).toBe(catalogById.get(id)!.id);
		}
	});
});
