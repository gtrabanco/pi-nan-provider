/**
 * ISSUE #101 (addendum 2026-12-14) — `function_calling_endpoints` and the
 * precedence contract.
 *
 * What fails before the change: the wire now publishes
 * `function_calling_endpoints` on 21 of its 28 rows, and three chat ids
 * (`gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.1-terra`) list only `/v1/responses`.
 * pi-ai's `openai-completions` speaks `/v1/chat/completions` exclusively, so a
 * request carrying client-side tools to those models answers 400 `param=tools`.
 * The parser ignores the field, so the payload still carries tools.
 *
 * Second subject: the owner's precedence contract (issue #101, 2026-12-14) ranks
 * user configuration, then measured pins, then present wire values, then
 * `MANUAL_OVERRIDES`/the snapshot. A `null`/absent wire cell never competes;
 * a present `true` or `false` always does — including a wire `false` over a
 * probe-backed `true`, which reverses the earlier advisory-3 rule.
 *
 * The wire is a committed fixture (captured 2026-12-14, HTTP 200, 28 rows, 21
 * with the new field): `bunfig.toml` preloads the network guard, so no test may
 * touch the endpoint. The 2026-12-11 capture stays untouched as the phase-A
 * record (D-101-16).
 */

import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { Model } from "@earendil-works/pi-ai";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { NAN_MODEL_FACTS } from "../src/model-facts.ts";
import {
	applyLiveCapabilities,
	chatCompletionsToolsFor,
	listLiveModels,
	nanMergeLiveWithGenerated,
	resetLiveCapabilities,
	nanResolveCatalog,
	setLiveCapabilities,
	type LiveModelCapabilities,
} from "../src/fetch-models.ts";
import { sanitizeOpenAICompatPayload } from "pi-provider-core";
import { wrapApiForStrictSanitization } from "../src/provider-factory.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

/** `GET /v1/models`, captured 2026-12-14 with an `sk-` key (token-free read). */
const WIRE = JSON.parse(
	readFileSync(new URL("./fixtures/nan-models-wire-2026-12-14.json", import.meta.url), "utf8"),
) as { object: string; data: Record<string, unknown>[] };

const WIRE_ROWS = WIRE.data;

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

function liveRow(overrides: Record<string, unknown> = {}): Record<string, unknown>[] {
	return [{ created: 1, id: "probe-model", mode: "chat", object: "model", owned_by: "nan", ...overrides }];
}

async function parseOne(overrides: Record<string, unknown> = {}): Promise<LiveModelCapabilities> {
	const models = await listLiveModels({
		baseUrl: SOURCE.baseUrl,
		fetchImpl: jsonFetch({ object: "list", data: liveRow(overrides) }),
	});
	expect(models).toBeDefined();
	expect(models).toHaveLength(1);
	return models![0]!;
}

/** A payload shaped like the one pi-ai hands the sanitizer for a tool turn. */
function toolPayload(): Record<string, unknown> {
	return {
		model: "probe-model",
		messages: [{ role: "user", content: "hi" }],
		tools: [{ type: "function", function: { name: "read", parameters: { type: "object" } } }],
		tool_choice: "auto",
	};
}

/** Run one stream through the wrapper and return the payload it finally sends. */
async function payloadThroughWrapper(
	model: unknown,
	payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
	let seen: Record<string, unknown> | undefined;
	const api = {
		stream: async (
			_model: unknown,
			_context: unknown,
			options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> },
		) => {
			const result = await options.onPayload?.(payload, model);
			seen = result as Record<string, unknown>;
			return seen;
		},
		streamSimple: async () => {
			throw new Error("not used");
		},
	} as never;
	await wrapApiForStrictSanitization(api).stream(model as never, {} as never, {} as never);
	expect(seen).toBeDefined();
	return seen!;
}

afterEach(() => {
	resetLiveCapabilities();
});

// ── S14: the field is parsed with tri-state tolerance ───────────────────────

describe("issue #101 addendum — `function_calling_endpoints` is parsed tri-state", () => {
	test("the captured wire carries the field on 21 chat rows", () => {
		const withEndpoints = WIRE_ROWS.filter((row) => Array.isArray(row.function_calling_endpoints));
		expect(WIRE_ROWS).toHaveLength(28);
		expect(withEndpoints).toHaveLength(21);
	});

	test("a full row keeps the endpoint list verbatim", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		const byId = new Map(models!.map((model) => [model.id, model]));
		expect(byId.get("gpt-6-astra")!.functionCallingEndpoints).toEqual(["/v1/responses"]);
		expect(byId.get("gpt-6.1-sol")!.functionCallingEndpoints).toEqual(["/v1/responses"]);
		expect(byId.get("gpt-6.1-terra")!.functionCallingEndpoints).toEqual(["/v1/responses"]);
		expect(byId.get("claude-haiku-5-5")!.functionCallingEndpoints).toEqual(["/v1/chat/completions", "/v1/messages"]);
		expect(byId.get("deepseek-v4-flash")!.functionCallingEndpoints).toEqual(["/v1/chat/completions", "/v1/responses"]);
	});

	test("absent, empty and ill-typed values carry no key", async () => {
		const absent = await parseOne();
		expect("functionCallingEndpoints" in absent).toBe(false);
		const empty = await parseOne({ function_calling_endpoints: [] });
		expect("functionCallingEndpoints" in empty).toBe(false);
		const notAnArray = await parseOne({ function_calling_endpoints: "/v1/chat/completions" });
		expect("functionCallingEndpoints" in notAnArray).toBe(false);
		const noStrings = await parseOne({ function_calling_endpoints: [1, null, "", "  "] });
		expect("functionCallingEndpoints" in noStrings).toBe(false);
	});

	test("a mixed list keeps its string members", async () => {
		const mixed = await parseOne({ function_calling_endpoints: ["/v1/chat/completions", 7, null] });
		expect(mixed.functionCallingEndpoints).toEqual(["/v1/chat/completions"]);
	});
});

// ── S14: a row without the chat route is served tools-less ──────────────────

describe("issue #101 addendum — a chat model without `/v1/chat/completions` is served tools-less", () => {
	test("the live lookup answers per row, and says nothing when the row is silent", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		setLiveCapabilities(models!);
		expect(chatCompletionsToolsFor("gpt-6-astra")).toBe(false);
		expect(chatCompletionsToolsFor("gpt-6.1-sol")).toBe(false);
		expect(chatCompletionsToolsFor("gpt-6.1-terra")).toBe(false);
		expect(chatCompletionsToolsFor("claude-haiku-5-5")).toBe(true);
		expect(chatCompletionsToolsFor("deepseek-v4-flash")).toBe(true);
		expect(chatCompletionsToolsFor("mimo-v2.6-flash")).toBe(true);
		expect(chatCompletionsToolsFor("not-on-the-wire")).toBeUndefined();
	});

	test("the sanitizer drops `tools` and `tool_choice` only when asked", () => {
		const kept = sanitizeOpenAICompatPayload(toolPayload()) as Record<string, unknown>;
		expect(Array.isArray(kept.tools)).toBe(true);
		expect(kept.tool_choice).toBe("auto");
		const dropped = sanitizeOpenAICompatPayload(toolPayload(), { dropTools: true }) as Record<string, unknown>;
		expect("tools" in dropped).toBe(false);
		expect("tool_choice" in dropped).toBe(false);
	});

	test("the wrapper drops the tools for a responses-only id and keeps them elsewhere", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		setLiveCapabilities(models!);
		const gpt = await payloadThroughWrapper({ id: "gpt-6.1-terra" }, toolPayload());
		expect("tools" in gpt).toBe(false);
		expect("tool_choice" in gpt).toBe(false);
		const veteran = await payloadThroughWrapper({ id: "deepseek-v4-flash" }, toolPayload());
		expect(Array.isArray(veteran.tools)).toBe(true);
		expect(veteran.tool_choice).toBe("auto");
	});

	test("a stale cache without a row keeps tools, and a placeholder id follows its own row", async () => {
		resetLiveCapabilities();
		// Unpinned id: with no wire row the #101 fallback still keeps tools (the
		// catalog pins of issue #114 only answer for the ids NaN measured).
		const noCaps = await payloadThroughWrapper({ id: "deepseek-v4-flash" }, toolPayload());
		expect(Array.isArray(noCaps.tools)).toBe(true);

		// An uncatalogued id still gets the tool decision from its own row, which is
		// what "placeholders can carry it" means at serve time.
		setLiveCapabilities([
			{ id: "brand-new-model", mode: "chat", functionCallingEndpoints: ["/v1/responses"] },
			{ id: "brand-new-chat-tools", mode: "chat", functionCallingEndpoints: ["/v1/chat/completions"] },
		]);
		const placeholder = await payloadThroughWrapper({ id: "brand-new-model" }, toolPayload());
		expect("tools" in placeholder).toBe(false);
		const chatTools = await payloadThroughWrapper({ id: "brand-new-chat-tools" }, toolPayload());
		expect(Array.isArray(chatTools.tools)).toBe(true);
	});

	test("both the merge and the read-time overlay agree with the wire", async () => {
		const merged = nanMergeLiveWithGenerated(
			["gpt-6.1-terra", "deepseek-v4-pro"],
			SOURCE,
			NAN_GENERATED_MODELS,
			(await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() }))!,
		);
		// Issue #110: the merge appends the twins of the live chat ids, so
		// gpt-6.1-terra's twin rides along even though it has no /models row.
		expect(merged.matched).toEqual(["gpt-6.1-terra", "deepseek-v4-pro", "gpt-6.1-terra-responses"]);
		setLiveCapabilities((await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() }))!);
		expect(chatCompletionsToolsFor("gpt-6.1-terra")).toBe(false);
	});
});

// ── S15: the precedence ladder ──────────────────────────────────────────────

describe("issue #101 addendum — a present wire value beats the catalog; a null never competes", () => {
	const catalogModel = (id = "deepseek-v4-flash") => {
		const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
		expect(entry).toBeDefined();
		return {
			entry: entry!,
			model: {
				id,
				api: "openai-completions",
				provider: "nan",
				baseUrl: SOURCE.baseUrl,
				reasoning: entry!.reasoning,
				input: entry!.input,
				contextWindow: entry!.contextWindow,
				maxTokens: entry!.maxTokens,
				...(entry!.thinkingLevelMap ? { thinkingLevelMap: { ...entry!.thinkingLevelMap } } : {}),
				compat: { ...(entry!.compat ?? {}) },
			} as unknown as Model<"openai-completions">,
		};
	};

	test("a null/absent cell leaves the catalog value untouched", () => {
		const { model } = catalogModel();
		setLiveCapabilities([{ id: "deepseek-v4-flash", mode: "chat" }]);
		expect(applyLiveCapabilities(model)).toBe(model);
	});

	test("a wire `false` wins over the catalog's `true` (limits, reasoning, vision, mid-convo)", () => {
		const { model } = catalogModel();
		setLiveCapabilities([
			{
				id: "deepseek-v4-flash",
				mode: "chat",
				supportsReasoning: false,
				supportsVision: false,
				supportsMidConversationSystem: false,
			},
		]);
		const served = applyLiveCapabilities(model);
		expect(served.reasoning).toBe(false);
		expect(served.input).toEqual(["text"]);
		expect(served.compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("a wire `true` wins over the catalog's `false`", () => {
		const { model } = catalogModel("glm5.3");
		expect(model.input).toEqual(["text"]);
		setLiveCapabilities([{ id: "glm5.3", mode: "chat", supportsVision: true, supportsReasoning: true }]);
		const served = applyLiveCapabilities(model);
		expect(served.input).toEqual(["text", "image"]);
		expect(served.reasoning).toBe(true);
	});

	test("a wire `false` overrides a probe-backed mid-convo `true` (D-101-13)", () => {
		const { model } = catalogModel("hy4");
		expect(model.compat?.supportsMidConvoSystemMessages).toBe(true);
		setLiveCapabilities([{ id: "hy4", mode: "chat", supportsMidConversationSystem: false }]);
		expect(applyLiveCapabilities(model).compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("the wire widens the offered ladder without replacing a level's applied value", () => {
		const { model } = catalogModel("mimo-v2.6-flash");
		// The catalog maps `minimal` to `low` (the gateway applies it that way).
		expect(model.thinkingLevelMap?.minimal).toBe("low");
		setLiveCapabilities([
			{
				id: "mimo-v2.6-flash",
				mode: "chat",
				reasoningEffortLevels: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
				supportsNoneReasoningEffort: true,
			},
		]);
		const served = applyLiveCapabilities(model);
		expect(served.thinkingLevelMap?.minimal).toBe("low");
		expect(served.thinkingLevelMap?.xhigh).toBe("xhigh");
		expect(served.thinkingLevelMap?.max).toBe("max");
		expect(served.thinkingLevelMap?.off).toBe("none");
	});

	test("the measured pin still beats the wire (S15 item 2)", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		setLiveCapabilities(models!);
		const { model } = catalogModel("mimo-v2.6-flash");
		expect(applyLiveCapabilities(model).contextWindow).toBe(1_048_576);
	});

	test("the merge path applies the same precedence as the read path", async () => {
		const caps = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: wireFetch() });
		const row = caps!.find((model) => model.id === "glm5.3")!;
		const overridden: LiveModelCapabilities = { ...row, supportsVision: true };
		const merged = nanMergeLiveWithGenerated(["glm5.3"], SOURCE, NAN_GENERATED_MODELS, [overridden]);
		const served = merged.models[0]!;
		expect(served.input).toEqual(["text", "image"]);
		expect(served.thinkingLevelMap?.xhigh).toBe(
			NAN_GENERATED_MODELS.find((e) => e.id === "glm5.3")!.thinkingLevelMap?.xhigh,
		);
	});
});

// ── S14/S15/S16: the facts record the wire's measurements ───────────────────

describe("issue #101 addendum — the facts carry the wire's measured cells", () => {
	test("the three GPT ids carry the measured tool surface (terra re-measured by issue #110)", () => {
		// Issue #110 (2026-12-15) re-measured terra: the 2026-12-11 card's
		// reasoning-off condition is real, so its cell is
		// `openai-tools-reasoning-only` and the citation is the issue.
		expect(NAN_MODEL_FACTS["gpt-6.1-terra"]!.toolCalling).toBe("openai-tools-reasoning-only");
		expect(NAN_MODEL_FACTS["gpt-6.1-terra"]!.provenance.toolCalling).toBe("issue-110");
		for (const id of ["gpt-6-astra", "gpt-6.1-sol"]) {
			expect(NAN_MODEL_FACTS[id]!.toolCalling).toBe("responses-only");
			expect(NAN_MODEL_FACTS[id]!.provenance.toolCalling).toBe("live-models");
		}
	});

	test("the seven December ids carry measured parallel tool calls", () => {
		expect(NAN_MODEL_FACTS["gpt-6.1-terra"]!.parallelToolCalls).toBe(false);
		expect(NAN_MODEL_FACTS["gpt-6-astra"]!.parallelToolCalls).toBe(false);
		expect(NAN_MODEL_FACTS["glm5.4"]!.parallelToolCalls).toBe(true);
		expect(NAN_MODEL_FACTS["claude-haiku-5-5"]!.parallelToolCalls).toBe(true);
		expect(NAN_MODEL_FACTS["glm5.4"]!.provenance.parallelToolCalls).toBe("live-models");
	});

	test("the Claude trio records no structured output; the GPT trio and glm5.4 do", () => {
		for (const id of ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]) {
			expect(NAN_MODEL_FACTS[id]!.structuredOutput).toBe(false);
			expect(NAN_MODEL_FACTS[id]!.provenance.structuredOutput).toBe("live-models");
		}
		for (const id of ["gpt-6-astra", "gpt-6.1-sol", "gpt-6.1-terra", "glm5.4"]) {
			expect(NAN_MODEL_FACTS[id]!.structuredOutput).toBe(true);
		}
	});

	test("qwen3.8-max is `total` and no catalog entry opts out of `max_tokens` (S16)", () => {
		expect(NAN_MODEL_FACTS["qwen3.8-max"]!.maxTokensSemantics).toBe("bounds-total");
		expect(NAN_MODEL_FACTS["qwen3.8-max"]!.provenance.maxTokensSemantics).toBe("nan-73-answers");
		for (const entry of NAN_GENERATED_MODELS) {
			expect(entry.compat?.maxTokensField ?? "max_tokens").not.toBe("max_completion_tokens");
		}
	});

	test("the resolved catalog serves the 21 chat ids, the four issue-#110 twins, and no non-chat row", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: wireFetch() });
		// 21 wire chat rows + the four twins whose base ids are live (issue #110).
		expect(resolved.models).toHaveLength(25);
		expect(resolved.nonChatIds).toHaveLength(7);
	});
});
