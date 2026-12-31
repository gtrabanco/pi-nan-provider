/**
 * ISSUE #101 — consume the capability rows of `GET /v1/models` (phase A of #73).
 *
 * What fails before the change: the live row now publishes `display_name`,
 * `context_window`, `reasoning_effort_levels`, `max_tokens_semantics` and every
 * `supports_*` flag, but `parseLiveRow` reads only `mode` and the two token
 * limits — so an uncatalogued model still reaches a session as `reasoning:
 * false`, text-only, with no effort ladder, and the snapshot's three divergeable
 * ladders keep the pre-wire values.
 *
 * The wire is a committed fixture (captured 2026-12-11, HTTP 200, 28 rows):
 * `bunfig.toml` preloads the network guard, so no test may touch the endpoint.
 * Corpus for issue #101; the issue text names this file after #73 because the
 * work was cut there first (see the unit doc's assumption A1).
 *
 * Tri-state is the load-bearing rule: `true` is a measurement, `false` is a
 * measurement, and `null`/absent is *unmeasured* — never `false`. The measured
 * counterexample is `kimi-k3.1-pro`, whose wire `null` sits next to an
 * upstream-verified `true`.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { Model } from "@earendil-works/pi-ai";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { NAN_MODEL_FACTS, NAN_FACT_SOURCES } from "../src/model-facts.ts";
import {
	applyLiveCapabilities,
	NON_CHAT_MODES,
	resetLiveCapabilities,
	listLiveModels,
	nanMergeLiveWithGenerated,
	nanResolveCatalog,
	setLiveCapabilities,
	type LiveModelCapabilities,
} from "../src/fetch-models.ts";

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

/** `GET /v1/models`, captured 2026-12-11 with an `sk-` key. */
const WIRE = JSON.parse(
	readFileSync(new URL("./fixtures/nan-models-wire-2026-12-11.json", import.meta.url), "utf8"),
) as { object: string; data: Record<string, unknown>[] };

const WIRE_ROWS = WIRE.data;
const WIRE_BY_ID = new Map(WIRE_ROWS.map((row) => [row.id as string, row]));

/**
 * The 2026-12-14 capture, read by the cases whose subject is what the wire says
 * *now*. The dated 2026-12-11 payload above stays the phase-A record (D-101-16);
 * the addendum's own corpus is `test/issue-101-tool-endpoints-precedence.test.ts`.
 */
const LATEST_WIRE = JSON.parse(
	readFileSync(new URL("./fixtures/nan-models-wire-2026-12-14.json", import.meta.url), "utf8"),
) as { object: string; data: Record<string, unknown>[] };
const LATEST_BY_ID = new Map(LATEST_WIRE.data.map((row) => [row.id as string, row]));

function jsonFetch(body: unknown, status = 200): typeof fetch {
	return (async () =>
		new Response(JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		})) as unknown as typeof fetch;
}

function wireFetch(): typeof fetch {
	return jsonFetch(WIRE);
}

/** The 14 catalogued chat ids as of the 2026-12-11 wire. */
const CATALOGUED_CHAT_IDS = NAN_GENERATED_MODELS.map((entry) => entry.id);

/** The non-chat rows the wire reports, with their mode. */
const WIRE_NON_CHAT = WIRE_ROWS.filter((row) => row.mode !== "chat").map((row) => ({
	id: row.id as string,
	mode: row.mode as string,
}));

afterEach(() => {
	resetLiveCapabilities();
});

// ── Parse: tri-state, never `false` out of nothing ──────────────────────────

describe("issue #101 — parseLiveRow reads the full capability row", () => {
	test("every published field of a full row is parsed", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		expect(models).toBeDefined();
		const byId = new Map(models!.map((model) => [model.id, model]));
		// qwen4-35b-a3b carries every field the endpoint publishes.
		expect(byId.get("qwen4-35b-a3b")).toEqual({
			id: "qwen4-35b-a3b",
			mode: "chat",
			displayName: "Qwen 4 35B A3B",
			contextWindow: 262_144,
			maxTokens: 65_536,
			maxTokensSemantics: "total",
			reasoningEffortLevels: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
			supportsVision: true,
			supportsReasoning: true,
			supportsNoneReasoningEffort: true,
			supportsMidConversationSystem: true,
			supportsToolChoice: true,
			supportsFunctionCalling: true,
			supportsParallelFunctionCalling: true,
			supportsResponseSchema: true,
			supportsJsonObject: true,
			supportsAudioInput: false,
		});
	});

	test("`context_window` fills the window when `max_input_tokens` is absent", async () => {
		// The endpoint publishes both, and three chat rows carry only
		// `context_window` (`mimo-v2.6-flash`, `qwen3.6`, `gemma4`) — ignoring it
		// would drop a real field of the row (S1) and send a brand-new model to the
		// 128K placeholder.
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		const byId = new Map(models!.map((model) => [model.id, model]));
		const mimo = WIRE_BY_ID.get("mimo-v2.6-flash")!;
		expect(mimo.max_input_tokens).toBeUndefined();
		expect(mimo.context_window).toBe(1_050_000);
		expect(byId.get("mimo-v2.6-flash")!.contextWindow).toBe(1_050_000);
		// `max_input_tokens` still wins when both are present.
		expect(WIRE_BY_ID.get("deepseek-v4-flash")!.max_input_tokens).toBe(1_048_576);
		expect(byId.get("deepseek-v4-flash")!.contextWindow).toBe(1_048_576);
	});

	test("the measured pin engages on the real wire row, not only on a synthetic caps object", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		const mimo = resolved.models.find((model) => model.id === "mimo-v2.6-flash")!;
		// The row advertises 1,050,000 through `context_window`; the measurement
		// clamps at 2^20, so the served window is the measured one (S6).
		expect(mimo.contextWindow).toBe(1_048_576);
	});

	test("a row that publishes no capability flags carries no capability key", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		const terra = new Map(models!.map((model) => [model.id, model]))!.get("gpt-6.1-terra")!;
		// The row publishes only id/mode/limits: nothing else may appear, and
		// nothing may appear as `false`.
		expect(terra).toEqual({
			id: "gpt-6.1-terra",
			mode: "chat",
			contextWindow: 1_050_000,
			maxTokens: 128_000,
			maxTokensSemantics: undefined,
			reasoningEffortLevels: undefined,
			supportsVision: undefined,
			supportsReasoning: undefined,
			supportsNoneReasoningEffort: undefined,
			supportsMidConversationSystem: undefined,
			supportsToolChoice: undefined,
			supportsFunctionCalling: undefined,
			supportsParallelFunctionCalling: undefined,
			supportsResponseSchema: undefined,
			supportsJsonObject: undefined,
			supportsAudioInput: undefined,
		});
		const raw = Object.fromEntries(Object.entries(terra).filter(([, value]) => value !== undefined));
		// The strict shape: only the keys the payload actually carried.
		expect(raw).toEqual({
			id: "gpt-6.1-terra",
			mode: "chat",
			contextWindow: 1_050_000,
			maxTokens: 128_000,
		});
	});

	test("an explicit `false` on the wire survives as `false`", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		const byId = new Map(models!.map((model) => [model.id, model]));
		// Both GLM models assert `supports_none_reasoning_effort: false` (GLM
		// cannot stop reasoning, issue #16), while qwen3.6 asserts `true`. A
		// `false` is a measurement and must survive; it is not the same shape as
		// the absent key a silent row gets (D-101-07).
		expect(byId.get("glm5.3")!.supportsNoneReasoningEffort).toBe(false);
		expect(byId.get("glm5.3-flash")!.supportsNoneReasoningEffort).toBe(false);
		expect(byId.get("qwen3.6")!.supportsNoneReasoningEffort).toBe(true);
		// deepseek-v4-pro is text-only on the wire, not merely undocumented.
		expect(byId.get("deepseek-v4-pro")!.supportsVision).toBe(false);
		expect(byId.get("deepseek-v4-flash")!.supportsVision).toBe(true);
	});

	test("null and absent are the same thing: unmeasured, with no key", async () => {
		const models = await listLiveModels({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({
				data: [
					{
						id: "nulled",
						mode: "chat",
						supports_vision: null,
						supports_reasoning: null,
						supports_parallel_function_calling: null,
						reasoning_effort_levels: null,
						display_name: null,
					},
					{ id: "absent", mode: "chat" },
					{
						id: "wrong-types",
						mode: "chat",
						supports_vision: "true",
						reasoning_effort_levels: "none",
						display_name: 42,
						max_tokens_semantics: 7,
					},
				],
			}),
		});
		expect(models).toEqual([
			{ id: "nulled", mode: "chat" },
			{ id: "absent", mode: "chat" },
			{ id: "wrong-types", mode: "chat" },
		]);
	});

	test("an empty effort ladder is not a ladder", async () => {
		const models = await listLiveModels({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({ data: [{ id: "empty", mode: "chat", reasoning_effort_levels: [] }] }),
		});
		expect(models).toEqual([{ id: "empty", mode: "chat" }]);
	});

	test("a non-string level is dropped from the ladder, never coerced", async () => {
		const models = await listLiveModels({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({
				data: [{ id: "mixed", mode: "chat", reasoning_effort_levels: ["none", null, 3, "high"] }],
			}),
		});
		expect(models![0]!.reasoningEffortLevels).toEqual(["none", "high"]);
	});
});

// ── Placeholders: a new model needs no release ─────────────────────────────

/** A chat row for an id no catalog knows, with the wire's own capability shape. */
function uncataloguedRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: "future-model",
		mode: "chat",
		display_name: "Future Model",
		context_window: 2_097_152,
		max_input_tokens: 2_097_152,
		max_output_tokens: 262_144,
		max_tokens_semantics: "total",
		reasoning_effort_levels: ["none", "low", "medium", "high", "xhigh", "max"],
		supports_vision: true,
		supports_reasoning: true,
		supports_none_reasoning_effort: true,
		supports_function_calling: true,
		...overrides,
	};
}

describe("issue #101 — an uncatalogued live id carries the wire's capabilities", () => {
	test("reasoning, input, effort ladder and the derived off map come from the row", async () => {
		const resolved = await nanResolveCatalog(SOURCE, {
			fetchImpl: jsonFetch({ data: [uncataloguedRow()] }),
		});
		const model = resolved.models[0]!;
		expect(model.name).toBe("Future Model");
		expect(model.contextWindow).toBe(2_097_152);
		expect(model.maxTokens).toBe(262_144);
		expect(model.reasoning).toBe(true);
		expect(model.input).toEqual(["text", "image"]);
		expect(model.thinkingLevelMap).toEqual({ off: "none", xhigh: "xhigh", max: "max" });
		expect(resolved.unknownIds).toEqual(["future-model"]);
	});

	test("a text-only model gets text input and stays swappable", async () => {
		const merged = nanMergeLiveWithGenerated(["text-only-model"], SOURCE, NAN_GENERATED_MODELS, [
			{
				id: "text-only-model",
				mode: "chat",
				supportsVision: false,
				supportsReasoning: true,
				supportsNoneReasoningEffort: false,
				reasoningEffortLevels: ["none", "minimal", "low", "high"],
			},
		]);
		const model = merged.models[0]!;
		expect(model.input).toEqual(["text"]);
		expect(model.reasoning).toBe(true);
		// GLM shape: the gateway never stops reasoning, so `off` sends `minimal`.
		expect(model.thinkingLevelMap).toEqual({ off: "minimal" });
	});

	test("a row that claims nothing keeps the conservative placeholder", () => {
		const merged = nanMergeLiveWithGenerated(["bare-model"], SOURCE, NAN_GENERATED_MODELS, [{ id: "bare-model" }]);
		const model = merged.models[0]!;
		expect(model.reasoning).toBe(false);
		expect(model.input).toEqual(["text"]);
		expect(model.thinkingLevelMap).toBeUndefined();
		expect(model.name).toBe("bare-model");
	});
});

describe("issue #101 — the thinkingLevelMap rule is the cited one", () => {
	const levels = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];

	function placeholderFor(caps: Partial<LiveModelCapabilities>): Model<"openai-completions"> {
		const merged = nanMergeLiveWithGenerated(["probe-model"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "probe-model", mode: "chat", reasoningEffortLevels: [...levels], supportsReasoning: true, ...caps },
		]);
		return merged.models[0]!;
	}

	test("supports_none_reasoning_effort: true → off sends `none`", () => {
		expect(placeholderFor({ supportsNoneReasoningEffort: true }).thinkingLevelMap).toEqual({
			off: "none",
			xhigh: "xhigh",
			max: "max",
		});
	});

	test("supports_none_reasoning_effort: false → off sends `minimal` (measured on GLM)", () => {
		expect(placeholderFor({ supportsNoneReasoningEffort: false }).thinkingLevelMap).toEqual({
			off: "minimal",
			xhigh: "xhigh",
			max: "max",
		});
	});

	test("no none-flag at all → no map, so nothing is sent when reasoning is off", () => {
		// kimi-k3.1-pro / deepseek-v4-pro shape: the docs keep them outside the
		// contract and their `none` aliases are not mapped.
		expect(placeholderFor({}).thinkingLevelMap).toBeUndefined();
	});

	test("no effort ladder → no map, whatever the flags say", () => {
		const merged = nanMergeLiveWithGenerated(["no-ladder"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "no-ladder", mode: "chat", supportsReasoning: true, supportsNoneReasoningEffort: true },
		]);
		expect(merged.models[0]!.thinkingLevelMap).toBeUndefined();
	});

	test("an identity entry is added only for an opt-in level the wire declares", () => {
		// pi-ai lists `xhigh`/`max` only when the map names them, so a wire that
		// declares them costs nothing to expose and a wire that does not must not
		// invent them.
		const merged = nanMergeLiveWithGenerated(["short-ladder"], SOURCE, NAN_GENERATED_MODELS, [
			{
				id: "short-ladder",
				mode: "chat",
				supportsReasoning: true,
				supportsNoneReasoningEffort: true,
				reasoningEffortLevels: ["none", "low", "high"],
			},
		]);
		expect(merged.models[0]!.thinkingLevelMap).toEqual({ off: "none" });
	});
});

// ── Non-chat: the mode set covers every observed mode ──────────────────────

describe("issue #101 — NON_CHAT_MODES covers the six observed non-chat modes", () => {
	test("the set carries every mode the wire uses for a non-chat row", () => {
		const observed = new Set(WIRE_NON_CHAT.map((row) => row.mode));
		expect([...observed].sort()).toEqual([
			"audio_speech",
			"audio_transcription",
			"embedding",
			"image_generation",
			"rerank",
			"video_generation",
		]);
		for (const mode of observed) {
			expect(NON_CHAT_MODES.has(mode), `NON_CHAT_MODES must cover "${mode}"`).toBe(true);
		}
	});

	test("every non-chat row of the wire lands in nonChat, never in models", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		expect(resolved.nonChatIds.sort()).toEqual(WIRE_NON_CHAT.map((row) => row.id).sort());
		const served = new Set(resolved.models.map((model) => model.id));
		for (const row of WIRE_NON_CHAT) expect(served.has(row.id), row.id).toBe(false);
	});

	test("a generation model with no NON_CHAT_MODEL_IDS entry cannot escape as chat", () => {
		// The escape the issue names: `flux-2-klein` and `qwen-image-2.1` happen to
		// be listed, so a NEW image model is the real test.
		const merged = nanMergeLiveWithGenerated(
			["future-image", "future-video", "future-voice"],
			SOURCE,
			NAN_GENERATED_MODELS,
			[
				{ id: "future-image", mode: "image_generation", contextWindow: 4_096 },
				{ id: "future-video", mode: "video_generation" },
				{ id: "future-voice", mode: "audio_speech" },
			],
		);
		expect(merged.models).toEqual([]);
		expect(merged.unknown).toEqual([]);
		expect(merged.nonChat).toEqual(["future-image", "future-video", "future-voice"]);
	});
});

// ── The measured pin: the measurement beats the wire, once ────────────────

describe("issue #101 — mimo-v2.6-flash keeps the measured 2^20 ceiling", () => {
	const WIRE_CONTEXT = WIRE_BY_ID.get("mimo-v2.6-flash")!.context_window as number;
	const MEASURED = 1_048_576;

	test("the wire really does advertise a larger window than the gate enforces", () => {
		expect(WIRE_CONTEXT).toBe(1_050_000);
		expect(WIRE_CONTEXT).toBeGreaterThan(MEASURED);
	});

	test("the merge serves the measured window, not the wire's", () => {
		const merged = nanMergeLiveWithGenerated(["mimo-v2.6-flash"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "mimo-v2.6-flash", mode: "chat", contextWindow: WIRE_CONTEXT, maxTokens: 131_072 },
		]);
		expect(merged.models[0]!.contextWindow).toBe(MEASURED);
		// The pin is one cell: the output ceiling is the wire's own number.
		expect(merged.models[0]!.maxTokens).toBe(131_072);
	});

	test("the pin survives the read-time capability overlay", () => {
		setLiveCapabilities([{ id: "mimo-v2.6-flash", mode: "chat", contextWindow: WIRE_CONTEXT }]);
		const model = applyLiveCapabilities({
			id: "mimo-v2.6-flash",
			api: "openai-completions",
			contextWindow: 1,
			maxTokens: 131_072,
		} as never) as unknown as { contextWindow: number };
		expect(model.contextWindow).toBe(MEASURED);
	});

	test("a live refresh of the whole wire keeps the pin", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		const mimo = resolved.models.find((model) => model.id === "mimo-v2.6-flash")!;
		expect(mimo.contextWindow).toBe(MEASURED);
	});

	test("no other model is pinned", () => {
		// The pin is a measurement, not a policy: every other row keeps the wire.
		const merged = nanMergeLiveWithGenerated(["glm5.3-flash"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "glm5.3-flash", mode: "chat", contextWindow: 1_048_576 },
		]);
		expect(merged.models[0]!.contextWindow).toBe(1_048_576);
	});
});

// ── The snapshot: dated 2026-12-11 ladders ─────────────────────────────────

describe("issue #101 — the snapshot records the wire's acceptance ladders", () => {
	const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));
	const FULL = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];

	test("glm5.3-flash declares the full ladder, `none` included", () => {
		// Measured 2026-12-11: `none` is accepted (HTTP 200, 3 reasoning tokens)
		// and applied as `minimal` — the documented behaviour, now on the wire.
		const entry = byId.get("glm5.3-flash")!;
		expect(entry.reasoningEffortValues).toEqual(FULL);
		// The off switch does not move: the gateway never stops reasoning here.
		expect(entry.thinkingLevelMap?.off).toBe("minimal");
		expect((byId.get("glm5.3-flash")!.notes ?? []).join(" ")).toContain("2026-12-11");
	});

	test("mimo-v2.6-flash declares the full ladder and keeps off→none", () => {
		const entry = byId.get("mimo-v2.6-flash")!;
		expect(entry.reasoningEffortValues).toEqual(FULL);
		expect(entry.thinkingLevelMap?.off).toBe("none");
		// The measured window is the snapshot's value too, so an offline start
		// agrees with the enforced boundary.
		expect(entry.contextWindow).toBe(1_048_576);
		expect((entry.notes ?? []).join(" ")).toContain("2026-12-11");
	});

	test("qwen4-35b-a3b already agrees with the wire and is pinned as such", () => {
		const entry = byId.get("qwen4-35b-a3b")!;
		expect(entry.reasoningEffortValues).toEqual(FULL);
		expect(WIRE_BY_ID.get("qwen4-35b-a3b")!.reasoning_effort_levels).toEqual(FULL);
	});

	test("every catalogued chat id keeps the wire's limits", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		const served = new Map(resolved.models.map((model) => [model.id, model]));
		for (const id of CATALOGUED_CHAT_IDS) {
			// Issue #110: a `-responses` twin has no /models row of its own — the
			// base id carries the wire numbers (the twin keeps its catalog limits).
			if (!WIRE_BY_ID.has(id)) continue;
			const row = WIRE_BY_ID.get(id);
			const model = served.get(id);
			expect(model, `${id} must be served`).toBeDefined();
			const wireContext = (row!.max_input_tokens ?? row!.context_window) as number | undefined;
			if (wireContext !== undefined) {
				const expected = id === "mimo-v2.6-flash" ? 1_048_576 : wireContext;
				expect(model!.contextWindow, `${id}.contextWindow`).toBe(expected);
			}
			const wireOutput = row!.max_output_tokens as number | undefined;
			if (wireOutput !== undefined) expect(model!.maxTokens, `${id}.maxTokens`).toBe(wireOutput);
		}
	});

	test("a catalogued model keeps its catalog modalities over an absent flag", () => {
		// gpt-6.1-terra's wire row claims nothing; the catalog's text+image stands.
		const merged = nanMergeLiveWithGenerated(["gpt-6.1-terra"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "gpt-6.1-terra", mode: "chat", contextWindow: 1_050_000, maxTokens: 128_000 },
		]);
		const model = merged.models[0]!;
		expect(model.input).toEqual(["text", "image"]);
		expect(model.reasoning).toBe(true);
		// …and its catalog ladder is not replaced by the wire's silence.
		const entry = byId.get("gpt-6.1-terra")!;
		expect(model.thinkingLevelMap).toEqual(entry.thinkingLevelMap as never);
	});

	test("a catalogued model takes the wire's assertion when it has one", () => {
		const merged = nanMergeLiveWithGenerated(["deepseek-v4-pro"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "deepseek-v4-pro", mode: "chat", supportsVision: false },
		]);
		// The catalog already says text-only; the wire agrees rather than flipping.
		expect(merged.models[0]!.input).toEqual(["text"]);
	});
});

// ── Facts: the cells the wire measures ────────────────────────────────────

describe("issue #101 — NAN_MODEL_FACTS takes the wire's measurements", () => {
	test("the new provenance id resolves to the endpoint and its date", () => {
		expect(NAN_FACT_SOURCES["live-models"]).toContain("2026-12-11");
		expect(NAN_FACT_SOURCES["live-models"]).toContain("/v1/models");
	});

	test("parallel tool calls become measured where the wire asserts them", () => {
		// Wire `supports_parallel_function_calling: true` on these six.
		for (const id of [
			"qwen4-35b-a3b",
			"deepseek-v4-flash",
			"glm5.3-flash",
			"mimo-v2.6-flash",
			"qwen3.6",
			"qwen3.8-flash",
		]) {
			expect(WIRE_BY_ID.get(id)!.supports_parallel_function_calling, id).toBe(true);
			expect(NAN_MODEL_FACTS[id]!.parallelToolCalls, id).toBe(true);
			expect(NAN_MODEL_FACTS[id]!.provenance.parallelToolCalls, id).toBe("live-models");
		}
	});

	test("a model the wire says nothing about keeps `unmeasured`, not `false`", () => {
		// The 2026-12-14 capture populated the seven December ids, so the silence
		// set is the ids it still omits. The rule is unchanged: no assertion, no
		// value (and no `false`).
		for (const id of ["qwen4-max", "hy4-flash", "deepseek-v4-pro", "glm5.3", "kimi-k3.1-pro", "hy4"]) {
			expect(LATEST_BY_ID.get(id)!.supports_parallel_function_calling, id).toBeUndefined();
			expect(NAN_MODEL_FACTS[id]!.parallelToolCalls, id).toBe("unmeasured");
			expect(NAN_MODEL_FACTS[id]!.provenance.parallelToolCalls, id).toBe("none");
		}
	});

	test("structured output becomes measured where the wire asserts a schema or JSON mode", () => {
		for (const id of ["qwen4-35b-a3b", "deepseek-v4-flash", "glm5.3-flash", "mimo-v2.6-flash", "qwen3.8-flash"]) {
			const row = WIRE_BY_ID.get(id)!;
			expect(row.supports_response_schema === true || row.supports_json_object === true, `${id} wire claim`).toBe(true);
			expect(NAN_MODEL_FACTS[id]!.structuredOutput, id).toBe(true);
			expect(NAN_MODEL_FACTS[id]!.provenance.structuredOutput, id).toBe("live-models");
		}
	});

	test("a half-negative wire claim is not a `false`", () => {
		// deepseek-v4-pro: `supports_response_schema: false`, `supports_json_object`
		// absent. One negative does not prove the other, so the cell stays open.
		const row = WIRE_BY_ID.get("deepseek-v4-pro")!;
		expect(row.supports_response_schema).toBe(false);
		expect(row.supports_json_object).toBeUndefined();
		expect(NAN_MODEL_FACTS["deepseek-v4-pro"]!.structuredOutput).toBe("unmeasured");
	});

	test("no cell claims a measurement from the wrong source", () => {
		for (const [id, facts] of Object.entries(NAN_MODEL_FACTS)) {
			for (const cell of ["parallelToolCalls", "structuredOutput"] as const) {
				const value = facts[cell];
				const source = facts.provenance[cell];
				if (value === "unmeasured") {
					expect(source, `${id}.${cell}`).toBe("none");
				} else {
					// `catalog` covers the issue-#110 twins, whose cells are copied
					// from their base entries at generation time (D-110-03).
					expect(
						source === "live-models" ||
							source === "docs" ||
							source === "docs-99" ||
							source === "docs-cross-model" ||
							source === "catalog",
						`${id}.${cell} → ${source}`,
					).toBe(true);
				}
			}
		}
	});
});

// ── Out of scope, frozen: nothing else may move ────────────────────────────

describe("issue #101 — the frozen out-of-scope surface did not move", () => {
	test("qwen3.8-max leaves the max_completion_tokens override (S10 met by S16)", () => {
		// S10 froze the override "hasta respuesta"; the answer arrived on
		// 2026-12-14 (issue #73 item 4: treat it as `total`), so the classic field
		// is the correct one and the addendum retires the override (O21).
		const entry = NAN_GENERATED_MODELS.find((model) => model.id === "qwen3.8-max")!;
		expect(entry.compat?.maxTokensField).toBe("max_tokens");
	});

	test("the five wire-null mid-convo models keep their current value (S11)", () => {
		// hy4, hy4-flash, deepseek-v4-pro, qwen3.8-max, qwen4-max report `null`.
		for (const id of ["hy4", "hy4-flash", "deepseek-v4-pro", "qwen3.8-max", "qwen4-max"]) {
			expect(WIRE_BY_ID.get(id)!.supports_mid_conversation_system, id).toBeUndefined();
		}
		// S11 ("sin cambios hasta medición propia o dato NaN") has its own escape
		// clause: the 2026-12-11 probe is that measurement, so these two moved to the
		// ON set instead of waiting for the endpoint. The other three keep their value.
		expect(NAN_GENERATED_MODELS.find((model) => model.id === "hy4")!.compat?.supportsMidConvoSystemMessages).toBe(true);
		expect(NAN_GENERATED_MODELS.find((model) => model.id === "hy4-flash")!.compat?.supportsMidConvoSystemMessages).toBe(
			true,
		);
		expect(
			NAN_GENERATED_MODELS.find((model) => model.id === "deepseek-v4-pro")!.compat?.supportsMidConvoSystemMessages,
		).toBe(false);
		expect(
			NAN_GENERATED_MODELS.find((model) => model.id === "qwen3.8-max")!.compat?.supportsMidConvoSystemMessages,
		).toBe(true);
		expect(NAN_GENERATED_MODELS.find((model) => model.id === "qwen4-max")!.compat?.supportsMidConvoSystemMessages).toBe(
			true,
		);
	});

	test("qwen3.6 and gemma4 keep their documented limits while the wire omits max_input_tokens (S12)", () => {
		const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));
		expect(WIRE_BY_ID.get("qwen3.6")!.max_input_tokens).toBeUndefined();
		expect(byId.get("qwen3.6")!.contextWindow).toBe(262_144);
		expect(byId.get("gemma4")!.contextWindow).toBe(262_144);
	});

	test("the catalog still serves exactly its own ids plus the wire's chat rows", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		const served = resolved.models.map((model) => model.id).sort();
		expect(served).toEqual([...CATALOGUED_CHAT_IDS].sort());
		expect(resolved.unknownIds).toEqual([]);
	});
});

/**
 * External-verify advisory 1 (2026-12-11), folded: the read-time capability
 * overlay used to require BOTH limits to be numbers before it applied either,
 * so a model that declared only one of them received none of the endpoint's
 * numbers — and, worse, the measured `mimo-v2.6-flash` pin never engaged
 * through that path. Each limit is now applied on its own: the endpoint's
 * value lands where the model carries the field, and a field the model never
 * declared is never invented onto it.
 */
describe("issue #101 advisory 1 — the overlay applies each limit on its own", () => {
	test("a model that declares only its context window still receives the live window", () => {
		setLiveCapabilities([{ id: "partial-window-model", mode: "chat", contextWindow: 2_000_000, maxTokens: 99_999 }]);
		const model = applyLiveCapabilities({
			id: "partial-window-model",
			api: "openai-completions",
			contextWindow: 128_000,
		} as never) as unknown as { contextWindow?: number; maxTokens?: number };
		expect(model.contextWindow).toBe(2_000_000);
		// The endpoint's output ceiling is not invented onto a model that never declared one.
		expect(model.maxTokens).toBeUndefined();
	});

	test("a model that declares only its output ceiling still receives the live ceiling", () => {
		setLiveCapabilities([{ id: "partial-max-model", mode: "chat", contextWindow: 2_000_000, maxTokens: 99_999 }]);
		const model = applyLiveCapabilities({
			id: "partial-max-model",
			api: "openai-completions",
			maxTokens: 4_096,
		} as never) as unknown as { contextWindow?: number; maxTokens?: number };
		expect(model.maxTokens).toBe(99_999);
		expect(model.contextWindow).toBeUndefined();
	});

	test("the measured pin engages through a partially declared model too", () => {
		setLiveCapabilities([{ id: "mimo-v2.6-flash", mode: "chat", contextWindow: 1_050_000 }]);
		const model = applyLiveCapabilities({
			id: "mimo-v2.6-flash",
			api: "openai-completions",
			contextWindow: 1_050_000,
		} as never) as unknown as { contextWindow: number };
		expect(model.contextWindow).toBe(1_048_576);
	});

	test("a non-chat wire row never lends its numbers to a chat model", () => {
		// The guard's real subject is "this row is not a chat model", and the wire
		// says so with `mode`; a numeric-field check would let an embedding row
		// with a window overwrite a chat model that happens to share its id.
		setLiveCapabilities([{ id: "shared-id-model", mode: "embedding", contextWindow: 8_192, maxTokens: 1 }]);
		const model = { id: "shared-id-model", api: "openai-completions", contextWindow: 128_000, maxTokens: 4_096 };
		expect(applyLiveCapabilities(model as never)).toBe(model as never);
	});

	test("a model with neither limit stays the same object (no allocation on the healthy path)", () => {
		setLiveCapabilities([{ id: "limits-less-model", mode: "chat", contextWindow: 2_000_000, maxTokens: 99_999 }]);
		const model = { id: "limits-less-model", api: "openai-completions" };
		expect(applyLiveCapabilities(model as never)).toBe(model as never);
	});

	test("non-chat api models still pass through untouched", () => {
		setLiveCapabilities([{ id: "image-model", mode: "chat", contextWindow: 2_000_000, maxTokens: 99_999 }]);
		const model = { id: "image-model", api: "nan-images", contextWindow: 1_024, maxTokens: 1_024 };
		expect(applyLiveCapabilities(model as never)).toBe(model as never);
	});
});

/**
 * External-verify advisory 3 (2026-12-11), folded: `supports_mid_conversation_system`
 * was parsed into `LiveModelCapabilities` and then dropped — nothing ever read it,
 * so the endpoint's own capability assertion could not reach a model. The flag is a
 * vendor measurement of exactly the thing the issue #58 battery probes for, so a
 * `true` on the row is adopted: a model NaN launches keeps its mid-conversation
 * system messages in place instead of silently collapsing them. A `false` or an
 * absent key adds nothing (it can never overturn a probe-backed value), which keeps
 * the tri-state rule intact.
 */
describe("issue #101 advisory 3 — the wire's mid-conversation claim reaches the model", () => {
	test("an uncatalogued row that asserts it gets the compat flag", () => {
		const merged = nanMergeLiveWithGenerated(["future-mid-convo-model"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "future-mid-convo-model", mode: "chat", contextWindow: 200_000, supportsMidConversationSystem: true },
		]);
		const model = merged.models[0]!;
		expect(model.compat?.supportsMidConvoSystemMessages).toBe(true);
	});

	test("a silent row claims nothing (unmeasured is not false, and not true)", () => {
		const merged = nanMergeLiveWithGenerated(["future-silent-model"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "future-silent-model", mode: "chat", contextWindow: 200_000 },
		]);
		expect(merged.models[0]!.compat?.supportsMidConvoSystemMessages).toBeUndefined();
	});

	test("a catalogue entry keeps its recorded value when the row says nothing", async () => {
		// deepseek-v4-pro publishes no `supports_mid_conversation_system`; its recorded
		// `false` (upstream #12658 collapses it on purpose) must survive the merge.
		const merged = nanMergeLiveWithGenerated(["deepseek-v4-pro"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "deepseek-v4-pro", mode: "chat", contextWindow: 1_048_576 },
		]);
		expect(merged.models[0]!.compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("the wire's `true` reaches a catalogue entry through the merge", () => {
		// The current wire asserts it for `qwen3.6`; the catalog agrees, so the value
		// is unchanged — this pins the wiring, not a new claim.
		const merged = nanMergeLiveWithGenerated(["qwen3.6"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "qwen3.6", mode: "chat", contextWindow: 262_144, supportsMidConversationSystem: true },
		]);
		expect(merged.models[0]!.compat?.supportsMidConvoSystemMessages).toBe(true);
	});

	test("a measured wire `false` now wins over a probe-backed `true` (S15, D-101-13)", () => {
		// Superseded rule: advisory 3 kept the probe-backed value against a wire
		// `false`. The owner's 2026-12-14 contract retires that exception — no
		// manual pin survives a measured wire value — so the false is adopted.
		const merged = nanMergeLiveWithGenerated(["qwen4-35b-a3b"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "qwen4-35b-a3b", mode: "chat", contextWindow: 262_144, supportsMidConversationSystem: false },
		]);
		expect(merged.models[0]!.compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("an absent mid-conversation cell still keeps the probe-backed `true`", () => {
		const merged = nanMergeLiveWithGenerated(["qwen4-35b-a3b"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "qwen4-35b-a3b", mode: "chat", contextWindow: 262_144 },
		]);
		expect(merged.models[0]!.compat?.supportsMidConvoSystemMessages).toBe(true);
	});
});
