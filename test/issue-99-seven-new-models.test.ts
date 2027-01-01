/**
 * ISSUE #99 — the seven new NaN chat models (`glm5.4`, the three GPT 6.x, the
 * three Claude 5.5) and the explicit per-token credit rates.
 *
 * What fails before the change: the seven ids are absent from the generated
 * catalog, so a session reaches them through the uncatalogued-live path (no
 * reasoning, text-only, no effort ladder) — the values the docs and the live
 * `GET /v1/models` both publish never reach the provider.
 *
 * Sources, all checked 2026-12-11:
 * - https://nan.builders/docs/models — one card per model: limits, modalities,
 *   the effort ladders with their alias applications, the tool surface, the
 *   structured-output support and the credit rates per 1M tokens.
 * - `GET https://api.nan.builders/v1/models` — `mode: "chat"` for all seven and
 *   the same deltas/answer ceilings the cards state (token-free call).
 *
 * No network: the live payload below is that snapshot and every fetch is
 * injected.
 */

import { describe, expect, test } from "bun:test";
import { getSupportedThinkingLevels, normalizeContext, type Model } from "@earendil-works/pi-ai";
import { nanMergeLiveWithGenerated, nanToModel } from "../src/fetch-models.ts";
import { NAN_MODEL_FACTS } from "../src/model-facts.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

type Json = Record<string, unknown>;

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

const NEW_MODEL_IDS = [
	"glm5.4",
	"gpt-6.1-terra",
	"gpt-6.1-sol",
	"gpt-6-astra",
	"claude-haiku-5-5",
	"claude-sonnet-5-5",
	"claude-opus-5-5",
] as const;

/** `GET /v1/models`, 2026-12-11: the seven rows, as the gateway reports them. */
const LIVE_ROWS: ReadonlyArray<{ id: string; mode: string; max_input_tokens?: number; max_output_tokens?: number }> = [
	{ id: "glm5.4", mode: "chat", max_input_tokens: 1_048_576, max_output_tokens: 131_072 },
	{ id: "gpt-6.1-terra", mode: "chat", max_input_tokens: 1_050_000, max_output_tokens: 128_000 },
	{ id: "gpt-6.1-sol", mode: "chat", max_input_tokens: 1_050_000, max_output_tokens: 128_000 },
	{ id: "gpt-6-astra", mode: "chat", max_input_tokens: 1_050_000, max_output_tokens: 128_000 },
	{ id: "claude-haiku-5-5", mode: "chat", max_input_tokens: 1_000_000, max_output_tokens: 128_000 },
	{ id: "claude-sonnet-5-5", mode: "chat", max_input_tokens: 1_000_000, max_output_tokens: 128_000 },
	{ id: "claude-opus-5-5", mode: "chat", max_input_tokens: 1_000_000, max_output_tokens: 128_000 },
];

const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));

function entryFor(id: string) {
	const entry = byId.get(id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return entry;
}

function modelFor(id: string): Model<"openai-completions"> {
	return nanToModel(entryFor(id), SOURCE);
}

/** Mock NaN gateway: captures the request body, replays a plain answer. */
function capturingGateway() {
	let body: Json = {};
	const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
		body = JSON.parse(init!.body as string) as Json;
		const chunks = [
			'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
			'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
			"data: [DONE]\n\n",
		];
		return new Response(
			new ReadableStream({
				start(controller) {
					const encoder = new TextEncoder();
					for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
					controller.close();
				},
			}),
			{ status: 200, headers: { "content-type": "text/event-stream" } },
		);
	}) as unknown as typeof fetch;
	return { fetchImpl, lastBody: () => body };
}

/** One turn through the real provider + sanitizer. `reasoning` defaults to off. */
async function runTurn(
	model: Model<"openai-completions">,
	gateway: { fetchImpl: typeof fetch },
	options: { reasoning?: "minimal" | "low" | "medium" | "high" | "xhigh" | "max" } = {},
): Promise<unknown> {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const stream = provider.streamSimple(
		model,
		normalizeContext({
			systemPrompt: "You are a helper",
			messages: [{ role: "user", content: "hi" }] as never,
			tools: [],
		}),
		{
			apiKey: "sk-test",
			fetch: gateway.fetchImpl,
			...(options.reasoning !== undefined ? { reasoning: options.reasoning } : {}),
		},
	);
	for await (const _event of stream) {
		// consume to completion
	}
	return await stream.result();
}

describe("issue #99 — the seven ids reach the catalog with their documented values (S1/S12)", () => {
	const EXPECTED = [
		{
			id: "glm5.4",
			name: "GLM 5.4",
			contextWindow: 1_048_576,
			maxTokens: 131_072,
			input: ["text", "image"],
			efforts: ["low", "high", "max"],
			off: "low",
			desc: "GLM 5.4 (full): the newest open-weights GLM, the successor of glm5.3",
		},
		{
			id: "gpt-6.1-terra",
			name: "GPT 6.1 Terra",
			contextWindow: 1_050_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["none", "low", "medium", "high", "xhigh"],
			off: "none",
			desc: "the lightest of OpenAI's GPT 6.1 models",
		},
		{
			id: "gpt-6.1-sol",
			name: "GPT 6.1 Sol",
			contextWindow: 1_050_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["low", "medium", "high", "xhigh"],
			off: "low",
			desc: "OpenAI's GPT 6.1 for hard reasoning, agents and coding",
		},
		{
			id: "gpt-6-astra",
			name: "GPT 6 Astra",
			contextWindow: 1_050_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["low", "medium", "high", "xhigh"],
			off: "low",
			desc: "OpenAI's largest GPT 6 model",
		},
		{
			id: "claude-haiku-5-5",
			name: "Claude Haiku 5.5",
			contextWindow: 1_000_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["none", "low", "medium", "high", "max"],
			off: "none",
			desc: "Anthropic's fast Claude model",
		},
		{
			id: "claude-sonnet-5-5",
			name: "Claude Sonnet 5.5",
			contextWindow: 1_000_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["none", "low", "medium", "high", "max"],
			off: "none",
			desc: "Anthropic's Claude model for agents and coding",
		},
		{
			id: "claude-opus-5-5",
			name: "Claude Opus 5.5",
			contextWindow: 1_000_000,
			maxTokens: 128_000,
			input: ["text", "image"],
			efforts: ["none", "low", "medium", "high", "max"],
			off: "none",
			desc: "Anthropic's most capable Claude model",
		},
	] as const;

	test("each of the seven ships its documented capabilities", () => {
		for (const expected of EXPECTED) {
			const entry = entryFor(expected.id);
			expect(entry.name, expected.id).toBe(expected.name);
			expect(entry.contextWindow, expected.id).toBe(expected.contextWindow);
			expect(entry.maxTokens, expected.id).toBe(expected.maxTokens);
			expect(entry.input, expected.id).toEqual([...expected.input]);
			expect(entry.reasoning, expected.id).toBe(true);
			expect(entry.reasoningEffortValues, expected.id).toEqual([...expected.efforts]);
			expect(entry.thinkingLevelMap?.off, expected.id).toBe(expected.off);
			// Every model keeps the classic max_tokens field: only qwen3.8-flash /
			// qwen3.8-max send max_completion_tokens (S12, the issue's cross notes).
			expect(entry.compat?.maxTokensField, expected.id).toBe("max_tokens");
			expect(entry.compat?.supportsReasoningEffort, expected.id).toBe(true);
		}
	});

	test("each of the seven carries docs + live-endpoint provenance (2026-12-11)", () => {
		for (const expected of EXPECTED) {
			const note = (entryFor(expected.id).notes ?? []).join(" ");
			expect(note, expected.id).toContain("https://nan.builders/docs/models");
			expect(note, expected.id).toContain("2026-12-11");
			expect(note, expected.id).toContain(expected.id);
			expect(note, expected.id).toContain("https://api.nan.builders/v1/models");
			expect(note, expected.id).toContain(expected.desc);
		}
	});

	test("each of the seven carries the probed mid-conversation flag (issue #59, 2026-12-11)", () => {
		// Issue #59 closed the "unmeasured" state on 2026-12-11: every one of the seven
		// accepted the IN-PLACE shape, so the flag is a measurement now, not a default.
		for (const expected of EXPECTED) {
			expect(entryFor(expected.id).compat?.supportsMidConvoSystemMessages, expected.id).toBe(true);
			expect((entryFor(expected.id).notes ?? []).join(" "), expected.id).toMatch(/not probed|never probed|unmeasured/i);
		}
	});

	test("no entry declares supportsMidConvoToolAdditions (not adopted, issue #58 S3)", () => {
		for (const id of NEW_MODEL_IDS) {
			expect(entryFor(id).compat ?? {}).not.toHaveProperty("supportsMidConvoToolAdditions");
		}
	});
});

describe("issue #99 — the snapshot agrees with the live endpoint (S12)", () => {
	test("every live row resolves to a catalogued model and keeps the same limits", () => {
		const merged = nanMergeLiveWithGenerated(
			LIVE_ROWS.map((row) => row.id),
			SOURCE,
			NAN_GENERATED_MODELS,
			LIVE_ROWS.map((row) => ({
				id: row.id,
				mode: row.mode,
				contextWindow: row.max_input_tokens,
				maxTokens: row.max_output_tokens,
			})),
		);

		expect(merged.unknown).toEqual([]);
		expect(merged.nonChat).toEqual([]);
		// Issue #110: the merge appends each live base id's `-responses` twin.
		expect(merged.matched.sort()).toEqual(
			[
				...NEW_MODEL_IDS,
				"gpt-6.1-terra-responses",
				"gpt-6.1-sol-responses",
				"gpt-6-astra-responses",
				"glm5.4-responses",
			].sort(),
		);

		for (const row of LIVE_ROWS) {
			const model = merged.models.find((candidate) => candidate.id === row.id)!;
			expect(model.contextWindow, `${row.id} contextWindow`).toBe(row.max_input_tokens!);
			expect(model.maxTokens, `${row.id} maxTokens`).toBe(row.max_output_tokens!);
			// The docs-only capabilities must survive the merge.
			expect(model.reasoning, `${row.id} reasoning`).toBe(true);
			expect(model.input, `${row.id} input`).toEqual(["text", "image"]);
		}
	});
});

describe("issue #99 — reasoning control reaches the wire (S11/S12)", () => {
	// `glm5.4` cannot stop reasoning: the card applies `none` and `minimal` as
	// `low`, so `off` must send `low` and never `none`.
	test("glm5.4 with reasoning off sends reasoning_effort: low", async () => {
		const gateway = capturingGateway();
		await runTurn(modelFor("glm5.4"), gateway);
		expect(gateway.lastBody().reasoning_effort).toBe("low");
	});

	test("glm5.4 exposes off…max and forwards the documented levels verbatim", async () => {
		const model = modelFor("glm5.4");
		expect(getSupportedThinkingLevels(model)).toEqual(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);

		for (const level of ["low", "high", "max"] as const) {
			const gateway = capturingGateway();
			await runTurn(model, gateway, { reasoning: level });
			expect(gateway.lastBody().reasoning_effort, `glm5.4@${level}`).toBe(level);
		}
	});

	test("the Claude trio turns reasoning off with none and sends max for xhigh", async () => {
		for (const id of ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]) {
			const off = capturingGateway();
			await runTurn(modelFor(id), off);
			expect(off.lastBody().reasoning_effort, `${id} off`).toBe("none");

			const deep = capturingGateway();
			await runTurn(modelFor(id), deep, { reasoning: "xhigh" });
			expect(deep.lastBody().reasoning_effort, `${id} xhigh`).toBe("max");
		}
	});

	test("gpt-6.1-terra turns reasoning off with none and applies max as xhigh", async () => {
		const off = capturingGateway();
		await runTurn(modelFor("gpt-6.1-terra"), off);
		expect(off.lastBody().reasoning_effort).toBe("none");

		// The card: "max as xhigh" — the map sends the value the gateway applies.
		const deep = capturingGateway();
		await runTurn(modelFor("gpt-6.1-terra"), deep, { reasoning: "max" });
		expect(deep.lastBody().reasoning_effort).toBe("xhigh");
	});

	// `gpt-6.1-sol` and `gpt-6-astra` always reason: `none` is applied as `low`.
	test("the always-reasoning GPTs send low when reasoning is off", async () => {
		for (const id of ["gpt-6.1-sol", "gpt-6-astra"]) {
			const gateway = capturingGateway();
			await runTurn(modelFor(id), gateway);
			expect(gateway.lastBody().reasoning_effort, `${id} off`).toBe("low");

			const max = capturingGateway();
			await runTurn(modelFor(id), max, { reasoning: "max" });
			expect(max.lastBody().reasoning_effort, `${id} max`).toBe("xhigh");
		}
	});
});

describe("issue #99 — cost stays 0 while the credit rates live in the notes (S9)", () => {
	test("every new model keeps the zero USD cost (cacheRead/cacheWrite now carry credit rates)", () => {
		// 2026-12-22: the maintainer's dashboard credit rates relocated into
		// cost.cacheRead/cacheWrite (pi-ai's warming economics read them); the
		// USD slots (input/output) stay 0 under the credit-pool policy.
		for (const id of NEW_MODEL_IDS) {
			const cost = entryFor(id).cost;
			expect(cost.input, id).toBe(0);
			expect(cost.output, id).toBe(0);
		}
	});

	test("the notes record the documented credit rates", () => {
		// input · cached · output per 1M tokens, from the model cards.
		const RATES: Record<string, string> = {
			"glm5.4": "70 credits per 1M input tokens, 13 per 1M cached input, 220 per 1M output",
			"gpt-6.1-terra": "50 credits per 1M input tokens, 2.5 per 1M cached input, 250 per 1M output",
			"gpt-6.1-sol": "100 credits per 1M input tokens, 5 per 1M cached input, 500 per 1M output",
			"gpt-6-astra": "500 credits per 1M input tokens, 50 per 1M cached input, 2,500 per 1M output",
			"claude-haiku-5-5": "5 credits per 1M input tokens, 0.5 per 1M cache reads, 25 per 1M output",
			"claude-sonnet-5-5": "100 credits per 1M input tokens, 5 per 1M cache reads, 500 per 1M output",
			"claude-opus-5-5": "200 credits per 1M input tokens, 10 per 1M cache reads, 1,000 per 1M output",
		};
		for (const [id, rates] of Object.entries(RATES)) {
			expect((entryFor(id).notes ?? []).join(" "), `${id} rates`).toContain(rates);
		}
	});

	test("the long-prompt multipliers are recorded where the card documents them", () => {
		expect((entryFor("gpt-6.1-terra").notes ?? []).join(" ")).toContain("272,000");
		expect((entryFor("gpt-6.1-sol").notes ?? []).join(" ")).toContain("272,000");
		expect((entryFor("gpt-6-astra").notes ?? []).join(" ")).toContain("272,000");
		expect((entryFor("claude-haiku-5-5").notes ?? []).join(" ")).toContain("100,000");
		// Sonnet and Opus document no long-prompt rate.
		for (const id of ["claude-sonnet-5-5", "claude-opus-5-5"]) {
			expect((entryFor(id).notes ?? []).join(" ")).toContain("No long-prompt rate");
		}
	});

	test("the Claude cache-write rate is recorded (the field the catalog never carried)", () => {
		expect((entryFor("claude-haiku-5-5").notes ?? []).join(" ")).toContain("6.25 credits per 1M written");
		expect((entryFor("claude-sonnet-5-5").notes ?? []).join(" ")).toContain("125 credits per 1M written");
		expect((entryFor("claude-opus-5-5").notes ?? []).join(" ")).toContain("250 credits per 1M written");
	});
});

describe("issue #99 — model facts describe the seven (S2)", () => {
	const factsById = NAN_MODEL_FACTS as Readonly<Record<string, (typeof NAN_MODEL_FACTS)[string]>>;

	test("every new id has a facts declaration", () => {
		for (const id of NEW_MODEL_IDS) {
			expect(factsById[id], `${id} facts`).toBeDefined();
		}
	});

	test("billing follows the cards: haiku is standard credits, the other six are larger", () => {
		for (const id of NEW_MODEL_IDS) {
			const expected = id === "claude-haiku-5-5" ? "credit-standard" : "credit-larger";
			expect(factsById[id]!.billingClass, `${id} billing`).toBe(expected);
		}
	});

	test("the GPT tool surface is expressible in data", () => {
		// Issue #110 (2026-12-15) re-measured the terra card's claim: chat function
		// tools work exactly at reasoning_effort none (`openai-tools-reasoning-only`)
		// — superseding the 2026-12-14 wire-only reading D-101-15 recorded. sol and
		// astra stay 400 in every mode (`responses-only`); every twin is
		// `openai-responses`.
		expect(factsById["gpt-6.1-terra"]!.toolCalling, "gpt-6.1-terra tools").toBe("openai-tools-reasoning-only");
		for (const id of ["gpt-6.1-sol", "gpt-6-astra"]) {
			expect(factsById[id]!.toolCalling, `${id} tools`).toBe("responses-only");
		}
		for (const id of [
			"gpt-6.1-terra-responses",
			"gpt-6.1-sol-responses",
			"gpt-6-astra-responses",
			"glm5.4-responses",
		]) {
			expect(factsById[id]!.toolCalling, `${id} tools`).toBe("openai-responses");
		}
		for (const id of ["glm5.4", "claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]) {
			expect(factsById[id]!.toolCalling, `${id} tools`).toBe("openai-tools");
		}
	});

	test("structured output follows the wire", () => {
		// glm5.4 and the GPTs publish `supports_response_schema` / `supports_json_object`;
		// the Claude trio publishes both false on the 2026-12-14 wire, which supersedes
		// the card's json_schema claim (issue #101 addendum, D-101-15).
		for (const id of ["glm5.4", "gpt-6.1-terra", "gpt-6.1-sol", "gpt-6-astra"]) {
			expect(factsById[id]!.structuredOutput, `${id} structured`).toBe(true);
		}
		for (const id of ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]) {
			expect(factsById[id]!.structuredOutput, `${id} structured`).toBe(false);
		}
	});

	test("maxTokens bounds reasoning plus answer on all seven (classic max_tokens)", () => {
		for (const id of NEW_MODEL_IDS) {
			expect(factsById[id]!.maxTokensSemantics, `${id} max tokens`).toBe("bounds-total");
		}
	});

	test("thinking budget is outside the contract on every new model", () => {
		for (const id of NEW_MODEL_IDS) {
			expect(factsById[id]!.thinkingBudget, `${id} thinking budget`).toBe("unmeasured");
		}
	});

	test("cache mode follows the card: GPT prefixes are automatic, Claude is opt-in via cache_control", () => {
		for (const id of ["gpt-6.1-terra", "gpt-6.1-sol", "gpt-6-astra"]) {
			expect(factsById[id]!.cacheMode, `${id} cache`).toBe("automatic");
		}
		for (const id of ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]) {
			expect(factsById[id]!.cacheMode, `${id} cache`).toBe("opt-in");
		}
		// glm5.4 publishes no cache sentence on its card beyond the rate.
		expect(factsById["glm5.4"]!.cacheMode).toBe("automatic");
	});
});

describe("issue #99 — the catalog did not lose or move anything (S3)", () => {
	test("the pre-existing fourteen ids keep byte-identical catalog fields", () => {
		// The 14 ids present at c2b4b30 with their provider-consumed values.
		const FROZEN: Record<string, [number, number, ("text" | "image")[]]> = {
			"deepseek-v4-flash": [1_048_576, 393_216, ["text", "image"]],
			"deepseek-v4-pro": [1_048_576, 393_216, ["text"]],
			gemma4: [262_144, 32_768, ["text", "image"]],
			"glm5.3": [1_048_576, 131_072, ["text"]],
			"glm5.3-flash": [1_048_576, 131_072, ["text", "image"]],
			hy4: [1_000_000, 64_000, ["text", "image"]],
			"hy4-flash": [1_000_000, 64_000, ["text", "image"]],
			"kimi-k3.1-pro": [1_048_576, 1_048_576, ["text", "image"]],
			"mimo-v2.6-flash": [1_048_576, 131_072, ["text", "image"]],
			"qwen3.6": [262_144, 65_536, ["text", "image"]],
			"qwen3.8-flash": [1_000_000, 131_072, ["text", "image"]],
			"qwen3.8-max": [1_000_000, 131_072, ["text", "image"]],
			"qwen4-35b-a3b": [262_144, 65_536, ["text", "image"]],
			"qwen4-max": [1_000_000, 131_000, ["text", "image"]],
		};
		for (const [id, [contextWindow, maxTokens, input]] of Object.entries(FROZEN)) {
			const entry = entryFor(id);
			expect(entry.contextWindow, `${id} contextWindow`).toBe(contextWindow);
			expect(entry.maxTokens, `${id} maxTokens`).toBe(maxTokens);
			expect(entry.input, `${id} input`).toEqual(input);
			// 2026-12-22: cacheRead/cacheWrite carry dashboard credit rates now;
			// the provider-consumed USD slots are the frozen part.
			expect(entry.cost.input, `${id} cost.input`).toBe(0);
			expect(entry.cost.output, `${id} cost.output`).toBe(0);
		}
	});

	test("the catalog ships exactly 21 chat models plus the four issue-#110 twins", () => {
		expect(NAN_GENERATED_MODELS).toHaveLength(25);
	});
});
