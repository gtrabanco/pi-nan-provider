/**
 * Issue #110 — terra keeps function tools exactly at effective `reasoning_effort`
 * `none`, and the closed GPT trio plus `glm5.4` gain `/v1/responses` twins.
 *
 * Covers:
 * - the tool policy derived from the live `function_calling_endpoints` row plus
 *   terra's `toolsRequireEffortNone` pin (stream + non-stream payload shapes);
 * - the unchanged unconditional drop for `gpt-6.1-sol`, `gpt-6-astra`, uncatalogued
 *   responses-only placeholders, and the keep for `glm5.4` / every chat-tools id;
 * - the four `-responses` catalog twins (api `openai-responses`, base model's
 *   limits/thinkingLevelMap/input, generator idempotence);
 * - per-api dispatch through the provider factory (chat → wrapped completions,
 *   twins → openai-responses, both behind the same wrapper chain);
 * - twin availability in `filterModels` (live id present/absent);
 * - the facts cells (`openai-tools-reasoning-only`, `openai-responses`).
 *
 * No network: the wire rows come from the committed #101 fixture (the network
 * guard in bunfig.toml forbids live calls).
 */

import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test } from "bun:test";
import type { GeneratedModelEntry } from "../src/fetch-models.ts";
import {
	OPENAI_COMPAT_API,
	applyLiveCapabilities,
	applyOverlay,
	nanBaselineModels,
	nanBuildOverlayMap,
} from "../src/fetch-models.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { sanitizeOpenAICompatPayload } from "pi-provider-core";
import { wrapApiForStrictSanitization } from "../src/provider-factory.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";
import {
	chatCompletionsToolPolicyFor,
	listLiveModels,
	nanMergeLiveWithGenerated,
	resetLiveCapabilities,
	setLiveCapabilities,
	type CatalogSource,
} from "../src/fetch-models.ts";
import { NAN_MODEL_FACTS } from "../src/model-facts.ts";
import { NAN_TOOL_CALLING_VALUES } from "../src/model-facts-core.ts";

ensureNanCoreInstalled();

const SOURCE: CatalogSource = {
	providerId: "nan",
	baseUrl: "https://api.nan.builders/v1",
};

const WIRE = new URL("./fixtures/nan-models-wire-2026-12-14.json", import.meta.url).pathname;

const WIRE_DATA: { data: Record<string, unknown>[] } = JSON.parse(readFileSync(WIRE, "utf8")) as {
	data: Record<string, unknown>[];
};

function wireData(): { data: Record<string, unknown>[] } {
	return WIRE_DATA;
}

function jsonFetch(body: unknown): typeof fetch {
	return (async () =>
		new Response(JSON.stringify(body), {
			status: 200,
			headers: { "content-type": "application/json" },
		})) as unknown as typeof fetch;
}

function wireRows(): Record<string, unknown>[] {
	return wireData().data;
}

/** Parsed live caps, the shape `setLiveCapabilities` consumes (issue #101). */
async function strikeWire(): Promise<void> {
	const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch(wireData()) });
	if (!models) throw new Error("fixture parse failed");
	setLiveCapabilities(models);
}

/** Strike the wire with one extra row patched over the fixture (hypotheticals). */
async function strikeWireWithRow(row: Record<string, unknown>): Promise<void> {
	const models = await listLiveModels({
		baseUrl: SOURCE.baseUrl,
		fetchImpl: jsonFetch({ data: [...wireRows(), row] }),
	});
	if (!models) throw new Error("fixture parse failed");
	setLiveCapabilities(models);
}

/** A payload shaped like the one pi-ai hands the sanitizer for a chat tool turn. */
function chatToolPayload(effort?: string): Record<string, unknown> {
	return {
		model: "gpt-6.1-terra",
		messages: [{ role: "user", content: "hi" }],
		tools: [{ type: "function", function: { name: "read", parameters: { type: "object" } } }],
		tool_choice: "auto",
		...(effort !== undefined ? { reasoning_effort: effort } : {}),
	};
}

/** Run one chat stream through the wrapper and return the payload it sends. */
async function payloadThroughWrapper(
	model: Record<string, unknown>,
	payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
	let seen: Record<string, unknown> | undefined;
	const api = {
		stream: async (_m: unknown, _c: unknown, options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> }) => {
			seen = (await options.onPayload?.(payload, model)) as Record<string, unknown>;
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

// ── S1: terra's tools follow the effective effort ───────────────────────────

describe("issue #110 — terra keeps function tools exactly at effort none", () => {
	test("policy: the wire's responses-only row plus the pin answers conditional for terra", async () => {
		await strikeWire();
		expect(chatCompletionsToolPolicyFor("gpt-6.1-terra")).toBe("drop-unless-effort-none");
	});

	test("chat payload keeps tools when the effective reasoning_effort is none (sanitizer, non-stream shape)", async () => {
		const kept = sanitizeOpenAICompatPayload(chatToolPayload("none"), {
			dropToolsUnlessEffortNone: true,
		}) as Record<string, unknown>;
		expect(Array.isArray(kept.tools)).toBe(true);
		expect(kept.tool_choice).toBe("auto");
	});

	test("chat payload keeps tools through the full wrapper when pi-ai resolves off → none", async () => {
		await strikeWire();
		const kept = await payloadThroughWrapper({ id: "gpt-6.1-terra", api: OPENAI_COMPAT_API }, chatToolPayload("none"));
		expect(Array.isArray(kept.tools)).toBe(true);
		expect(kept.tool_choice).toBe("auto");
	});

	test("chat payload drops tools at low / medium / high / xhigh — the gateway's 400 levels", async () => {
		await strikeWire();
		for (const effort of ["low", "medium", "high", "xhigh"]) {
			const dropped = await payloadThroughWrapper(
				{ id: "gpt-6.1-terra", api: OPENAI_COMPAT_API },
				chatToolPayload(effort),
			);
			expect("tools" in dropped).toBe(false);
			expect("tool_choice" in dropped).toBe(false);
		}
	});

	test("chat payload drops tools when the payload carries no reasoning_effort (conservative)", async () => {
		await strikeWire();
		const dropped = await payloadThroughWrapper({ id: "gpt-6.1-terra", api: OPENAI_COMPAT_API }, chatToolPayload());
		expect("tools" in dropped).toBe(false);
	});
});

// ── S2: every other chat surface is unchanged ───────────────────────────────

describe("issue #110 — the unconditional drop and keep surfaces are unchanged", () => {
	test("sol / astra drop tools under every effort value including none", async () => {
		await strikeWire();
		expect(chatCompletionsToolPolicyFor("gpt-6.1-sol")).toBe("drop");
		expect(chatCompletionsToolPolicyFor("gpt-6-astra")).toBe("drop");
		for (const id of ["gpt-6.1-sol", "gpt-6-astra"]) {
			for (const effort of ["none", "low", undefined]) {
				const dropped = await payloadThroughWrapper(
					{ id, api: OPENAI_COMPAT_API },
					{ ...chatToolPayload(effort), model: id },
				);
				expect("tools" in dropped).toBe(false);
			}
		}
	});

	test("glm5.4 chat keeps tools and a chat-tools id keeps tools", async () => {
		await strikeWire();
		expect(chatCompletionsToolPolicyFor("glm5.4")).toBe("keep");
		const kept = await payloadThroughWrapper(
			{ id: "glm5.4", api: OPENAI_COMPAT_API },
			{ ...chatToolPayload("none"), model: "glm5.4" },
		);
		expect(Array.isArray(kept.tools)).toBe(true);
		const veteran = await payloadThroughWrapper(
			{ id: "deepseek-v4-flash", api: OPENAI_COMPAT_API },
			{ ...chatToolPayload("none"), model: "deepseek-v4-flash" },
		);
		expect(Array.isArray(veteran.tools)).toBe(true);
	});

	test("an uncatalogued placeholder with a responses-only row keeps the unconditional drop", async () => {
		setLiveCapabilities([{ id: "brand-new-model", mode: "chat", functionCallingEndpoints: ["/v1/responses"] }]);
		expect(chatCompletionsToolPolicyFor("brand-new-model")).toBe("drop");
		const dropped = await payloadThroughWrapper(
			{ id: "brand-new-model", api: OPENAI_COMPAT_API },
			chatToolPayload("none"),
		);
		expect("tools" in dropped).toBe(false);
	});

	test("a stale cache without a row keeps tools for unmeasured ids (exact #101 semantics)", async () => {
		resetLiveCapabilities();
		expect(chatCompletionsToolPolicyFor("deepseek-v4-flash")).toBe("keep");
		expect(chatCompletionsToolPolicyFor("glm5.4")).toBe("keep");
	});

	test("a cached catalog without a wire row still applies the catalog pins (issue #114)", async () => {
		resetLiveCapabilities();
		expect(chatCompletionsToolPolicyFor("gpt-6.1-terra")).toBe("drop-unless-effort-none");
		expect(chatCompletionsToolPolicyFor("gpt-6.1-sol")).toBe("drop");
		expect(chatCompletionsToolPolicyFor("gpt-6-astra")).toBe("drop");
		for (const id of ["gpt-6.1-sol", "gpt-6-astra"]) {
			const dropped = await payloadThroughWrapper(
				{ id, api: OPENAI_COMPAT_API },
				{ ...chatToolPayload("none"), model: id },
			);
			expect("tools" in dropped).toBe(false);
		}
	});

	test("a silent live row falls back to the catalog pins for pinned ids (issue #114)", async () => {
		// A row that publishes no `function_calling_endpoints` is unmeasured by the
		// wire, so the catalog pin answers where one exists (precedence: an absent
		// wire cell never competes); unmeasured ids still keep tools.
		setLiveCapabilities([
			{ id: "gpt-6.1-terra", mode: "chat" },
			{ id: "gpt-6.1-sol", mode: "chat" },
			{ id: "gpt-6-astra", mode: "chat" },
			{ id: "glm5.4", mode: "chat" },
			{ id: "deepseek-v4-flash", mode: "chat" },
			{ id: "brand-new-model", mode: "chat" },
		]);
		expect(chatCompletionsToolPolicyFor("gpt-6.1-terra")).toBe("drop-unless-effort-none");
		expect(chatCompletionsToolPolicyFor("gpt-6.1-sol")).toBe("drop");
		expect(chatCompletionsToolPolicyFor("gpt-6-astra")).toBe("drop");
		expect(chatCompletionsToolPolicyFor("glm5.4")).toBe("keep");
		expect(chatCompletionsToolPolicyFor("deepseek-v4-flash")).toBe("keep");
		expect(chatCompletionsToolPolicyFor("brand-new-model")).toBe("keep");
		const kept = await payloadThroughWrapper(
			{ id: "gpt-6.1-terra", api: OPENAI_COMPAT_API },
			{ ...chatToolPayload("none"), model: "gpt-6.1-terra" },
		);
		expect(Array.isArray(kept.tools)).toBe(true);
		const dropped = await payloadThroughWrapper(
			{ id: "gpt-6.1-terra", api: OPENAI_COMPAT_API },
			{ ...chatToolPayload("high"), model: "gpt-6.1-terra" },
		);
		expect("tools" in dropped).toBe(false);
	});
});

// ── S2/S5: the four twins ────────────────────────────────────────────────────

describe("issue #110 — the four /v1/responses twins", () => {
	const TWINS = [
		{ twin: "gpt-6.1-terra-responses", base: "gpt-6.1-terra" },
		{ twin: "gpt-6.1-sol-responses", base: "gpt-6.1-sol" },
		{ twin: "gpt-6-astra-responses", base: "gpt-6-astra" },
		{ twin: "glm5.4-responses", base: "glm5.4" },
	];

	test("a twin request rewrites payload.model to its base id (issue #114)", async () => {
		for (const { twin, base } of TWINS) {
			const seen = await payloadThroughWrapper(
				{ id: twin, api: "openai-responses" },
				{ model: twin, input: [], stream: true },
			);
			expect(seen.model).toBe(base);
		}
		// A non-twin responses payload keeps its own model id untouched.
		const untouched = await payloadThroughWrapper(
			{ id: "gpt-6.1-sol", api: "openai-responses" },
			{ model: "gpt-6.1-sol", input: [], stream: true },
		);
		expect(untouched.model).toBe("gpt-6.1-sol");
	});

	test("a responses api model never takes the chat tools policy, even with a live row and a wire patch (issue #114 follow-up)", async () => {
		// The hypothetical that would produce a #114-like report: NaN lists a
		// `*-responses` id whose row omits `/v1/chat/completions` from its
		// `function_calling_endpoints`. The chat policy would answer `drop` — but
		// this payload travels by `/v1/responses`, where tools are legal.
		await strikeWireWithRow({
			id: "gpt-6.1-terra-responses",
			mode: "chat",
			function_calling_endpoints: ["/v1/responses"],
		});
		// The model object carries api openai-responses, like the catalog twin entry.
		const seen = await payloadThroughWrapper(
			{ id: "gpt-6.1-terra-responses", api: "openai-responses" },
			{
				model: "gpt-6.1-terra-responses",
				input: [],
				stream: true,
				tools: [{ type: "function", name: "read", parameters: { type: "object" } }],
			},
		);
		expect(Array.isArray(seen.tools)).toBe(true);
		// The rewrite still applies: the alias goes out as the base id.
		expect(seen.model).toBe("gpt-6.1-terra");
	});

	test("the generated catalog carries exactly the four twins with api openai-responses", () => {
		const twinIds = TWINS.map((t) => t.twin);
		const ids = NAN_GENERATED_MODELS.map((entry) => entry.id);
		for (const twin of twinIds) expect(ids).toContain(twin);
		for (const entry of NAN_GENERATED_MODELS) {
			const twin = TWINS.find((t) => t.twin === entry.id);
			if (!twin) {
				expect(entry.api ?? OPENAI_COMPAT_API).toBe(OPENAI_COMPAT_API);
				continue;
			}
			expect(entry.api).toBe("openai-responses");
		}
	});

	test("twins carry the base model's limits, thinking map, input and reasoning", () => {
		for (const { twin, base } of TWINS) {
			const twinEntry = NAN_GENERATED_MODELS.find((entry) => entry.id === twin) as GeneratedModelEntry;
			const baseEntry = NAN_GENERATED_MODELS.find((entry) => entry.id === base) as GeneratedModelEntry;
			expect(twinEntry.contextWindow).toBe(baseEntry.contextWindow);
			expect(twinEntry.maxTokens).toBe(baseEntry.maxTokens);
			expect(twinEntry.input).toEqual(baseEntry.input);
			expect(twinEntry.reasoning).toBe(baseEntry.reasoning);
			expect(twinEntry.thinkingLevelMap).toEqual(baseEntry.thinkingLevelMap);
			expect(twinEntry.cost).toEqual(baseEntry.cost);
		}
	});

	test("baseline models materialise the twins as Model objects with the responses api", () => {
		const models = nanBaselineModels(SOURCE);
		for (const { twin } of TWINS) {
			const model = models.find((m) => m.id === twin);
			expect(model).toBeDefined();
			// The runtime api field is the dispatch key (pi-ai reads it verbatim);
			// the catalog layer's declared type stays the completions model (the
			// seam documented on nanToModel).
			expect((model as unknown as { api: string }).api).toBe("openai-responses");
			expect(model!.provider).toBe("nan");
		}
		// Non-chat ids still never surface (the #15 invariant survives twins).
		for (const model of models) {
			const api = (model as unknown as { api: string }).api;
			expect(api === "openai-responses" || api === OPENAI_COMPAT_API).toBe(true);
		}
	});

	test("the merge keeps a twin alive exactly while its base is a live id", async () => {
		const caps = (await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch(wireData()) }))!;
		const rows = caps as unknown as { id: string }[];
		const merged = nanMergeLiveWithGenerated(
			rows.map((row) => row.id),
			SOURCE,
			NAN_GENERATED_MODELS,
			rows as never,
		);
		for (const { twin } of TWINS) expect(merged.models.some((m) => m.id === twin)).toBe(true);
		const withoutTerra = nanMergeLiveWithGenerated(
			rows.map((row) => row.id).filter((id) => id !== "gpt-6.1-terra"),
			SOURCE,
			NAN_GENERATED_MODELS,
			rows as never,
		);
		expect(withoutTerra.models.some((m) => m.id === "gpt-6.1-terra-responses")).toBe(false);
		expect(withoutTerra.matched).not.toContain("gpt-6.1-terra");
	});

	test("twins inherit their base id's live capabilities", async () => {
		await strikeWire();
		const chat = applyLiveCapabilities({
			id: "gpt-6.1-terra",
			api: OPENAI_COMPAT_API,
			contextWindow: 1,
			maxTokens: 1,
		});
		expect(chat.contextWindow).not.toBe(1);
		const twin = applyLiveCapabilities({
			id: "gpt-6.1-terra-responses",
			api: "openai-responses",
			contextWindow: 1,
			maxTokens: 1,
		});
		// The twin has no /models row of its own: its base id's row answers for the
		// shared upstream model (issue #110/#114 correction).
		expect(twin.contextWindow).toBe(chat.contextWindow);
		expect(twin.maxTokens).toBe(chat.maxTokens);
	});

	test("twins inherit the base row's live capabilities through the merge", () => {
		const merged = nanMergeLiveWithGenerated(["gpt-6.1-terra"], SOURCE, NAN_GENERATED_MODELS, [
			{
				id: "gpt-6.1-terra",
				mode: "chat",
				contextWindow: 2_000_000,
				maxTokens: 64_000,
				supportsReasoning: true,
				supportsVision: true,
				supportsMidConversationSystem: false,
			},
		]);
		const twin = merged.models.find((model) => model.id === "gpt-6.1-terra-responses");
		expect(twin).toBeDefined();
		expect(twin!.contextWindow).toBe(2_000_000);
		expect(twin!.maxTokens).toBe(64_000);
		expect(twin!.input).toEqual(["text", "image"]);
		expect(twin!.compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("a stale persisted twin is overlaid from the generated catalog", () => {
		const overlay = nanBuildOverlayMap(SOURCE);
		const staleTwin = {
			id: "gpt-6.1-terra-responses",
			name: "old",
			api: "openai-responses",
			provider: "nan",
			baseUrl: SOURCE.baseUrl,
			reasoning: false,
			input: ["text"],
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
			contextWindow: 1,
			maxTokens: 1,
		};
		const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === "gpt-6.1-terra-responses")!;
		const overlaid = applyOverlay(staleTwin as never, overlay) as unknown as Record<string, unknown>;
		expect(overlaid).not.toBe(staleTwin);
		expect(overlaid.api).toBe("openai-responses");
		expect(overlaid.contextWindow).toBe(entry.contextWindow);
		expect(overlaid.maxTokens).toBe(entry.maxTokens);
		expect(overlaid.thinkingLevelMap).toEqual(entry.thinkingLevelMap);
	});
});

// ── S2: per-api dispatch ─────────────────────────────────────────────────────

describe("issue #110 — the provider streams chat and responses apis through one wrapper chain", () => {
	test("the openai-responses factory resolves from the same (dev) pi-ai instance as the chat one", async () => {
		const { resolveOpenAIResponsesApi, resolveOpenAICompletionsApi } = await import("pi-provider-core");
		const [responsesFactory, completionsFactory] = await Promise.all([
			resolveOpenAIResponsesApi(),
			resolveOpenAICompletionsApi(),
		]);
		// Both resolutions answer a FACTORY (the provider invokes it), exactly like
		// the completions loader has always done.
		expect(typeof responsesFactory).toBe("function");
		expect(typeof completionsFactory).toBe("function");
		const responses = (responsesFactory as () => { stream?: unknown })();
		const completions = (completionsFactory as () => { stream?: unknown })();
		expect(typeof responses.stream).toBe("function");
		expect(typeof (responses as { streamSimple?: unknown }).streamSimple).toBe("function");
		expect(typeof completions.stream).toBe("function");
	});

	test("the wrapped responses api hands its payload to the sanitizer chain and rewrites the twin id to its base (issue #114)", async () => {
		const { resolveOpenAIResponsesApi } = await import("pi-provider-core");
		const inner = await resolveOpenAIResponsesApi();
		let seen: unknown;
		const responsesPayload = {
			model: "gpt-6.1-terra-responses",
			input: [{ role: "user", content: [{ type: "input_text", text: "hi" }] }],
			tools: [{ type: "function", name: "read", parameters: { type: "object" } }],
			store: false,
		};
		const wrapped = wrapApiForStrictSanitization({
			stream: async (
				_m: unknown,
				_c: unknown,
				options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> },
			) => {
				seen = await options.onPayload?.(responsesPayload, {});
				return seen;
			},
			streamSimple: async () => {
				throw new Error("not used");
			},
		} as never);
		// Drive the onPayload directly: the wrapper composes over any api shape.
		await wrapped.stream({} as never, {} as never, {} as never);
		expect(seen).toBeDefined();
		// Issue #114: `gpt-6.1-terra-responses` is a local alias — the gateway only
		// knows the base id, so the outgoing `model` is rewritten and every other
		// field stays byte-identical.
		expect(seen).toEqual({ ...responsesPayload, model: "gpt-6.1-terra" });
		void inner;
	});
});

// ── S3: facts ───────────────────────────────────────────────────────────────

describe("issue #110 — facts record terra's reasoning-mode condition", () => {
	test("chat terra's toolCalling is openai-tools-reasoning-only", () => {
		expect(NAN_MODEL_FACTS["gpt-6.1-terra"]?.toolCalling).toBe("openai-tools-reasoning-only");
	});

	test("the four twins carry toolCalling openai-responses", () => {
		for (const twin of [
			"gpt-6.1-terra-responses",
			"gpt-6.1-sol-responses",
			"gpt-6-astra-responses",
			"glm5.4-responses",
		]) {
			expect(NAN_MODEL_FACTS[twin]?.toolCalling).toBe("openai-responses");
		}
	});

	test("the union is closed and the new value is documented in it", () => {
		expect(NAN_TOOL_CALLING_VALUES).toContain("openai-responses");
		expect(NAN_TOOL_CALLING_VALUES).toContain("openai-tools-reasoning-only");
	});

	test("sol / astra chat keep responses-only; glm5.4 keeps openai-tools", () => {
		expect(NAN_MODEL_FACTS["gpt-6.1-sol"]?.toolCalling).toBe("responses-only");
		expect(NAN_MODEL_FACTS["gpt-6-astra"]?.toolCalling).toBe("responses-only");
		expect(NAN_MODEL_FACTS["glm5.4"]?.toolCalling).toBe("openai-tools");
	});
});
