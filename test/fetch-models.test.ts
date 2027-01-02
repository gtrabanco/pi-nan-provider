import { describe, expect, test } from "bun:test";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import {
	nanBaselineModels,
	nanFetchOpenAICompatibleModels,
	listLiveModelIds,
	nanMergeLiveWithGenerated,
	UNKNOWN_MODEL_LIMITS,
} from "../src/fetch-models.ts";

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

/** Minimal fetch stub returning a fixed JSON body with the given status. */
function jsonFetch(body: unknown, status = 200): typeof fetch {
	return (async () =>
		new Response(typeof body === "string" ? body : JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		})) as unknown as typeof fetch;
}

/** Fetch stub that hangs until aborted — simulates a slow endpoint. */
function hangingFetch(): typeof fetch {
	return ((_input: unknown, init?: RequestInit) =>
		new Promise<Response>((_resolve, reject) => {
			init?.signal?.addEventListener("abort", () => reject(new Error("Aborted")));
		})) as unknown as typeof fetch;
}

/** Fetch stub capturing the request for assertions, then delegating. */
function capturingFetch(delegate: typeof fetch): {
	fetch: typeof fetch;
	calls: Array<{ url: string; init: RequestInit }>;
} {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const stub = (async (input: unknown, init?: RequestInit) => {
		calls.push({ url: String(input), init: init ?? {} });
		return delegate(input as Parameters<typeof fetch>[0], init);
	}) as unknown as typeof fetch;
	return { fetch: stub, calls };
}

describe("listLiveModelIds", () => {
	test("returns trimmed, de-duplicated live ids in order", async () => {
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({ data: [{ id: " qwen3.6 " }, { id: "qwen3.6" }, { id: "glm5.3-flash" }, { id: "" }, {}] }),
		});
		expect(ids).toEqual(["qwen3.6", "glm5.3-flash"]);
	});

	test("sends Authorization bearer header when an api key is given", async () => {
		const { fetch: stub, calls } = capturingFetch(jsonFetch({ data: [{ id: "qwen3.6" }] }));
		await listLiveModelIds({ baseUrl: SOURCE.baseUrl, apiKey: "sk-test", fetchImpl: stub });
		expect(calls.length).toBe(1);
		expect(calls[0]!.url).toBe(`${SOURCE.baseUrl}/models`);
		const headers = calls[0]!.init.headers as Record<string, string>;
		expect(headers.Authorization).toBe("Bearer sk-test");
	});

	test("sends no Authorization header without an api key", async () => {
		const { fetch: stub, calls } = capturingFetch(jsonFetch({ data: [{ id: "qwen3.6" }] }));
		await listLiveModelIds({ baseUrl: SOURCE.baseUrl, fetchImpl: stub });
		const headers = calls[0]!.init.headers as Record<string, string>;
		expect(headers.Authorization).toBeUndefined();
	});

	test("non-OK status yields undefined", async () => {
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({ error: { message: "No api key passed in." } }, 401),
		});
		expect(ids).toBeUndefined();
	});

	test("timeout aborts and yields undefined", async () => {
		const start = Date.now();
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			timeoutMs: 25,
			fetchImpl: hangingFetch(),
		});
		expect(ids).toBeUndefined();
		expect(Date.now() - start).toBeLessThan(2000);
	});

	test("malformed JSON yields undefined", async () => {
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch("<html>gateway error</html>"),
		});
		expect(ids).toBeUndefined();
	});

	test("non-array data yields undefined", async () => {
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({ models: [{ id: "qwen3.6" }] }),
		});
		expect(ids).toBeUndefined();
	});

	test("empty data array yields undefined", async () => {
		const ids = await listLiveModelIds({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({ data: [] }),
		});
		expect(ids).toBeUndefined();
	});
});

describe("nanMergeLiveWithGenerated", () => {
	test("live ids with generated matches keep the generated capabilities", () => {
		const merged = nanMergeLiveWithGenerated(["deepseek-v4-flash"], SOURCE);
		expect(merged.matched).toEqual(["deepseek-v4-flash"]);
		expect(merged.unknown).toEqual([]);
		const model = merged.models[0]!;
		// From the NaN docs (authoritative): context 1M = 1,048,576 tokens.
		expect(model.contextWindow).toBe(1_048_576);
		expect(model.maxTokens).toBe(393_216);
		expect(model.reasoning).toBe(true);
		expect(model.api).toBe("openai-completions");
		expect(model.provider).toBe("nan");
		expect(model.baseUrl).toBe(SOURCE.baseUrl);
	});

	test("all live ids surface; uncatalogued ones get unknown capabilities", () => {
		// qwen3-embedding is a non-chat endpoint (text embedding) — issue #15
		// requires it to be excluded from the chat catalog, so it no longer
		// surfaces here.  Only chat-style uncatalogued ids exercise the
		// unknown-path placeholder logic.
		const merged = nanMergeLiveWithGenerated(["brand-new-model", "another-new-model"], SOURCE);
		expect(merged.unknown).toEqual(["brand-new-model", "another-new-model"]);
		expect(merged.matched).toEqual([]);
		expect(merged.models.map((model) => model.id).sort()).toEqual(["another-new-model", "brand-new-model"]);
		const model = merged.models[0]!;
		expect(model.contextWindow).toBe(UNKNOWN_MODEL_LIMITS.contextWindow);
		expect(model.maxTokens).toBe(UNKNOWN_MODEL_LIMITS.maxTokens);
		expect(model.reasoning).toBe(false);
		expect(model.input).toEqual(["text"]);
		expect(model.cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
		expect(model.name).toBe(model.id);
	});

	test("mixed catalog keeps generated and uncatalogued live entries side by side", () => {
		const merged = nanMergeLiveWithGenerated(["glm5.3-flash", "brand-new-model"], SOURCE);
		expect(merged.models.length).toBe(2);
		expect(merged.matched).toEqual(["glm5.3-flash"]);
		expect(merged.unknown).toEqual(["brand-new-model"]);
	});

	test("glm5.3 resolves to its catalog capabilities, not the unknown placeholder", () => {
		// NaN removed tier-exclusive models on 2026-11-10: glm5.3 is a general
		// catalog model, so a live id match returns the generated entry instead of
		// the blind 128K/4K placeholder. docs/models (2026-11-17) declares it
		// text-only and maps `off` to `minimal` (GLM cannot stop reasoning).
		const merged = nanMergeLiveWithGenerated(["glm5.3"], SOURCE);
		expect(merged.matched).toEqual(["glm5.3"]);
		expect(merged.unknown).toEqual([]);
		const model = merged.models[0]!;
		expect(model.contextWindow).toBe(1_048_576);
		expect(model.maxTokens).toBe(131_072);
		expect(model.reasoning).toBe(true);
		expect(model.input).toEqual(["text"]);
		expect(model.thinkingLevelMap?.off).toBe("minimal");
		expect(model.compat?.supportsFinishReason).toBe(true);
	});

	test("the larger models resolve to catalog capabilities, not the 128K placeholder", () => {
		// Without catalog entries the merge hands them UNKNOWN_MODEL_LIMITS and pi
		// would compact around 100K of a 1M window. Limits are the endpoint's
		// published numbers (checked 2026-12-04), which win over the snapshot.
		const expected = new Map([
			["kimi-k3.1-pro", 1_048_576],
			["qwen3.8-max", 131_072],
			["qwen4-max", 131_000],
			["deepseek-v4-pro", 393_216],
			["hy4", 64_000],
			["hy4-flash", 64_000],
		]);
		const ids = [...expected.keys()];
		const merged = nanMergeLiveWithGenerated(ids, SOURCE);
		expect(merged.matched).toEqual(ids);
		expect(merged.unknown).toEqual([]);
		for (const model of merged.models) {
			expect(model.contextWindow, model.id).toBeGreaterThanOrEqual(1_000_000);
			expect(model.maxTokens, model.id).toBe(expected.get(model.id)!);
			expect(model.reasoning, model.id).toBe(true);
		}
	});

	test("mimo-v2.6-flash resolves to catalog capabilities, not the 128K placeholder (2026-09-25)", () => {
		// NaN serves this model but models.dev provider nan does not list it, so
		// without the manual-only catalog entry the live merge handed it
		// UNKNOWN_MODEL_LIMITS and pi showed a 128K context for a 1M-token model.
		const merged = nanMergeLiveWithGenerated(["mimo-v2.6-flash"], SOURCE);
		expect(merged.matched).toEqual(["mimo-v2.6-flash"]);
		expect(merged.unknown).toEqual([]);
		const model = merged.models[0]!;
		expect(model.contextWindow).toBe(1_048_576);
		expect(model.maxTokens).toBe(131_072);
		expect(model.reasoning).toBe(true);
		expect(model.input).toEqual(["text", "image"]);
	});
});

describe("finish-reason compat (retryable truncation)", () => {
	test("baseline models propagate supportsFinishReason: true so truncation is a retryable error", () => {
		for (const model of nanBaselineModels(SOURCE)) {
			expect(model.compat?.supportsFinishReason, model.id).toBe(true);
		}
	});

	test("uncatalogued live ids also carry supportsFinishReason: true", () => {
		// A model the catalog does not know yet must not silently stall either.
		const merged = nanMergeLiveWithGenerated(["brand-new-model"], SOURCE);
		expect(merged.models[0]!.compat?.supportsFinishReason).toBe(true);
	});
});

describe("nanBaselineModels", () => {
	test("returns the full generated catalog as pi-ai models", () => {
		const models = nanBaselineModels(SOURCE);
		expect(models.length).toBe(NAN_GENERATED_MODELS.length);
		for (const model of models) {
			// Issue #110: the four `-responses` twins ride pi-ai's openai-responses
			// api; every other entry stays on the classic completions route.
			const api = (model as unknown as { api: string }).api;
			expect(api).toBe(model.id.endsWith("-responses") ? "openai-responses" : "openai-completions");
			expect(model.provider).toBe("nan");
			expect(model.baseUrl).toBe(SOURCE.baseUrl);
		}
	});

	test("covers the founding community models with models.dev-sourced limits", () => {
		const byId = new Map(nanBaselineModels(SOURCE).map((model) => [model.id, model]));
		// Values pinned from models.dev provider "nan" (api.json): 2026-09-04 for
		// qwen3.6 / gemma4 / deepseek-v4-flash; mimo-v2.6-flash joined models.dev
		// on 2026-09-29 with exactly the limits the docs state.
		expect(byId.get("qwen3.6")).toMatchObject({
			contextWindow: 262_144,
			maxTokens: 65_536,
			reasoning: true,
			input: ["text", "image"],
		});
		expect(byId.get("gemma4")).toMatchObject({
			contextWindow: 262_144,
			maxTokens: 32_768,
			reasoning: true,
			input: ["text", "image"],
		});
		expect(byId.get("deepseek-v4-flash")).toMatchObject({
			contextWindow: 1_048_576,
			maxTokens: 393_216,
			reasoning: true,
			input: ["text", "image"],
		});
		expect(byId.get("mimo-v2.6-flash")).toMatchObject({
			contextWindow: 1_048_576,
			maxTokens: 131_072,
			reasoning: true,
			input: ["text", "image"],
		});
		// mimo-v2.5 was removed by NaN (absent from the docs and openapi model
		// list, checked 2026-09-29) — the baseline must not advertise it anymore.
		expect(byId.has("mimo-v2.5")).toBe(false);
	});

	test("deepseek-v4-flash image input carries its provenance note", () => {
		const entry = NAN_GENERATED_MODELS.find((model) => model.id === "deepseek-v4-flash");
		expect(entry?.notes?.join(" ")).toContain("nan.builders/docs/models");
	});
});

describe("nanFetchOpenAICompatibleModels", () => {
	test("success merges live ids with generated capabilities (partial catalog)", async () => {
		const models = await nanFetchOpenAICompatibleModels(SOURCE, {
			fetchImpl: jsonFetch({ data: [{ id: "qwen3.6" }, { id: "glm5.3" }] }),
		});
		expect(models.length).toBe(2);
		const qwen = models.find((model) => model.id === "qwen3.6")!;
		expect(qwen.contextWindow).toBe(262_144); // generated data wins
		const premium = models.find((model) => model.id === "glm5.3")!;
		// Catalogued id: generated capabilities, not the blind placeholder.
		expect(premium.contextWindow).toBe(1_048_576);
		expect(premium.maxTokens).toBe(131_072);
	});

	test("timeout falls back entirely to the generated catalog", async () => {
		const models = await nanFetchOpenAICompatibleModels(SOURCE, {
			timeoutMs: 25,
			fetchImpl: hangingFetch(),
		});
		expect(models.length).toBe(NAN_GENERATED_MODELS.length);
	});

	test("auth error (401) falls back to the generated catalog", async () => {
		const models = await nanFetchOpenAICompatibleModels(SOURCE, {
			fetchImpl: jsonFetch({ error: { message: "Authentication Error" } }, 401),
		});
		expect(models.length).toBe(NAN_GENERATED_MODELS.length);
	});

	test("empty live catalog falls back to the generated catalog", async () => {
		const models = await nanFetchOpenAICompatibleModels(SOURCE, {
			fetchImpl: jsonFetch({ data: [] }),
		});
		expect(models.length).toBe(NAN_GENERATED_MODELS.length);
	});
});
