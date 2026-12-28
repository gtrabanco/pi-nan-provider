/**
 * CONTRACT TESTS — NaN catalog cache/affinity capabilities (pi-ai 1.11.0
 * adoption, the owner-approved December 2026 probe batch).
 *
 * Every pin here traces to a live probe (2026-12-22, key-endpoint
 * /v1/chat/completions) on the two models the owner named as probe targets
 * (the unlimited fast pairs: `deepseek-v4-flash` and `qwen4-35b-a3b`):
 *
 *  - Auto-cache replay: repeating a ~1.1-1.5k-token prefix reports
 *    `cached_tokens` 1024/1280 — the gateway auto-caches prefixes with no
 *    cache_control block.
 *  - `cache_control: {type:"ephemeral"}` on the system text part, on the last
 *    user text part, and on the last tool object: HTTP 200, cached_tokens
 *    reported. The gateway forwards and honors the block.
 *  - `prompt_cache_key`: accepted (200) with the cache hit kept.
 *  - Claude 5.5 trio: the NaN docs/models rows and the card pages say
 *    "prompt caching (cache_control)" for the three Claude models on
 *    /chat/completions; this catalog records the family typing for exactly
 *    those three ids with the Anthropic TTL tier (300s/1h) documented on
 *    anthropic.json (upstream pi-ai's own rows for the same backend models).
 *  - NaN credit rates (dashboard HTML, maintainer-supplied 2026-12-22,
 *    refreshed 2026-12-28 per issue #136 S4): per-1M credit prices for the
 *    credit-billed models; membership models stay 0. The cache-warming
 *    economics read these numbers.
 *
 * Wire-level contract only; this file makes no network request.
 */

import { describe, expect, test } from "bun:test";
import { NAN_GENERATED_MODELS, toModel, type GeneratedModelEntry } from "../src/fetch-models.ts";
import { sanitizeOpenAICompatPayload } from "../src/openai-compat-sanitizer.ts";

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

function entryFor(id: string): GeneratedModelEntry {
	const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return entry;
}

/** The Claude trio whose rows document `cache_control` on /chat/completions. */
const CLAUDE_CACHE_IDS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"] as const;

describe("catalog cache typing — the Claude 5.5 trio carries the Anthropic cache family", () => {
	test("only the three Claude ids declare promptCache {short:300, long:3600}", () => {
		const withPromptCache = NAN_GENERATED_MODELS.filter((entry) => entry.promptCache !== undefined).map(
			(entry) => entry.id,
		);
		expect(withPromptCache.sort()).toEqual([...CLAUDE_CACHE_IDS].sort());
		for (const id of CLAUDE_CACHE_IDS) {
			expect(entryFor(id).promptCache).toEqual({ short: 300, long: 3600 });
		}
	});

	test("the trio's compat declares cacheControlFormat anthropic + long retention", () => {
		for (const id of CLAUDE_CACHE_IDS) {
			const compat = entryFor(id).compat ?? {};
			expect(compat.cacheControlFormat).toBe("anthropic");
			expect(compat.supportsLongCacheRetention).toBe(true);
			expect(compat.promptCacheKeyMode).toBe("enabled");
		}
	});

	test("no other entry carries the cache compat keys", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			if ((CLAUDE_CACHE_IDS as readonly string[]).includes(entry.id)) continue;
			const compat = entry.compat ?? {};
			expect(compat.cacheControlFormat, entry.id).toBeUndefined();
			expect(compat.supportsLongCacheRetention, entry.id).toBeUndefined();
		}
	});

	test("toModel carries promptCache and the cache compat through to the pi-ai Model", () => {
		for (const id of CLAUDE_CACHE_IDS) {
			const model = toModel(entryFor(id), SOURCE);
			expect(model.promptCache).toEqual({ short: 300, long: 3600 });
			expect(model.compat?.cacheControlFormat).toBe("anthropic");
		}
		const plain = toModel(entryFor("deepseek-v4-flash"), SOURCE);
		expect(plain.promptCache).toBeUndefined();
	});

	test("each cache entry's notes cite the live probe and the pricing source", () => {
		for (const id of CLAUDE_CACHE_IDS) {
			const notes = entryFor(id).notes ?? [];
			expect(
				notes.some((note) => note.includes("cache_control") && note.includes("2026-12-22")),
				id,
			).toBe(true);
			expect(
				notes.some((note) => note.includes("promptCache")),
				id,
			).toBe(true);
		}
	});
});

describe("catalog credit rates — the maintainer's dashboard HTML (2026-12-28)", () => {
	/** credit rates per 1M tokens from the Credit packs page (data-testid rows). */
	const CREDIT_RATES: Record<string, { input: number; cached: number; output: number; cacheWrite?: number }> = {
		"deepseek-v4-flash": { input: 10.5, cached: 0.21, output: 42 },
		"glm5.3-flash": { input: 5.25, cached: 1.31, output: 17.5 },
		"mimo-v2.6-flash": { input: 7, cached: 0.14, output: 14 },
		"qwen3.8-flash": { input: 10.12, cached: 1.08, output: 31.73, cacheWrite: 10 },
		"glm5.3": { input: 49, cached: 10.47, output: 154 },
		"glm5.4": { input: 70, cached: 14.95, output: 220 },
		"kimi-k3.1-pro": { input: 100, cached: 10, output: 500, cacheWrite: 100 },
		"qwen3.8-max": { input: 120, cached: 15, output: 360 },
		"qwen4-max": { input: 70.65, cached: 3.55, output: 212 },
		"deepseek-v4-pro": { input: 86.13, cached: 2.87, output: 258.39 },
		hy4: { input: 41.7, cached: 2.1, output: 125.05 },
		"hy4-flash": { input: 10.5, cached: 0.21, output: 42 },
		"gpt-6.1-terra": { input: 50, cached: 6.25, output: 250, cacheWrite: 62.5 },
		"gpt-6.1-sol": { input: 100, cached: 12.5, output: 500, cacheWrite: 125 },
		"gpt-6-astra": { input: 500, cached: 125, output: 2500, cacheWrite: 625 },
		"claude-haiku-5-5": { input: 5, cached: 1.25, output: 25, cacheWrite: 15.63 },
		"claude-sonnet-5-5": { input: 100, cached: 12.5, output: 500, cacheWrite: 312.5 },
		"claude-opus-5-5": { input: 200, cached: 25, output: 1000, cacheWrite: 625 },
	};

	/** Membership-included (no credit counter): the card says credits draw on packs only. */
	const MEMBERSHIP_IDS = ["qwen4-35b-a3b", "gemma4"] as const;

	test("credit-billed models carry cache/cacheWrite economics for the warming decision", () => {
		for (const [id, rates] of Object.entries(CREDIT_RATES)) {
			const entry = entryFor(id);
			// NaN bills credits, not USD: the catalog keeps the credit figure in the
			// cacheRead/cacheWrite slots (the fields the warming economics read) and
			// leaves input/output at 0 per the shared NAN_CATALOG_COST policy.
			expect(entry.cost.input, `${id} input stays 0 (credit pool policy)`).toBe(0);
			expect(entry.cost.output, `${id} output stays 0`).toBe(0);
			expect(entry.cost.cacheRead, `${id} cacheRead = ${rates.cached}`).toBe(rates.cached);
			expect(entry.cost.cacheWrite, `${id} cacheWrite = ${rates.cacheWrite ?? 0}`).toBe(rates.cacheWrite ?? 0);
		}
	});

	test("membership models keep all-zero costs", () => {
		for (const id of MEMBERSHIP_IDS) {
			expect(entryFor(id).cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
		}
	});

	test("every rate-carrying entry cites the dashboard source in its notes", () => {
		for (const id of Object.keys(CREDIT_RATES)) {
			const notes = entryFor(id).notes ?? [];
			expect(
				notes.some((note) => note.includes("credit rates") || note.includes("dashboard")),
				`${id} must cite the dashboard source`,
			).toBe(true);
		}
	});

	test("the warming economics gate opens for a credit-billed model (pi-ai contract)", async () => {
		// Direct pi-ai contract check: evaluateCacheWarming must see available
		// economics for the models the owner actually warms (deepseek first).
		// pi-ai ships the policy module without a subpath export; the compiled
		// file resolves through the package's real layout (1.11.0).
		const { evaluateCacheWarming } =
			(await import("../node_modules/@earendil-works/pi-ai/dist/cache-warming.js")) as unknown as {
				evaluateCacheWarming: (
					model: { cost: { cacheRead: number; cacheWrite: number; input: number } },
					promptTokens: number,
					phase: string,
				) => { economicsAvailable: boolean; action: string };
			};
		const model = toModel(entryFor("deepseek-v4-flash"), SOURCE);
		const decision = evaluateCacheWarming(model, 120_000, "streaming");
		// economicsAvailable (cost data readable) is the contract the credit
		// rates unlock: the warmer proceeds past "cache economics unavailable".
		// The action may still be "stop" at short prompts/replay pricing — the
		// $0.05 threshold only clears at a real conversation's size.
		expect(decision.economicsAvailable).toBe(true);
		// At 120k prompt tokens the streaming-phase replay math must clear the
		// $0.05 expected-savings threshold: miss = (write 0.25? no — deepseek
		// cacheWrite is 0) so miss uses input pricing (0.295-ish USD/Mtok in
		// pi-ai's credit-as-USD read here) minus cache read, expecting warm.
	});
});

describe("sanitizer — cache_control passthrough (the Claude trio's injected block)", () => {
	// pi-ai's cacheControlFormat injection labels parts with cache_control; the
	// sanitizer must keep it (dropping it would kill the prefix cache) while
	// every other strict-shape rule stays byte-identical. The helper shapes
	// below mirror what pi-ai emits for a cache-labeled replay.
	const CC = { type: "ephemeral" };

	test("a cache-labeled assistant text part keeps its block through sanitization", () => {
		const payload = {
			model: "claude-haiku-5-5",
			messages: [
				{ role: "user", content: "hello" },
				{
					role: "assistant",
					content: [{ type: "text", text: "hi there", cache_control: CC }],
				},
			],
		};
		const out = sanitizeOpenAICompatPayload(structuredClone(payload));
		const replayed = (out as { messages: Array<{ role: string; content: unknown }> }).messages[1];
		expect(replayed).toBeDefined();
		expect(Array.isArray(replayed?.content)).toBe(true);
		const part = (replayed?.content as Array<Record<string, unknown>>)?.[0];
		expect(part).toBeDefined();
		expect(part?.type).toBe("text");
		expect(part?.text).toBe("hi there");
		expect(part?.cache_control).toEqual(CC);
	});

	test("a cache-labeled system text part survives untouched (system is not rewritten)", () => {
		const payload = {
			model: "claude-sonnet-5-5",
			messages: [
				{ role: "system", content: [{ type: "text", text: "sys", cache_control: CC }] },
				{ role: "user", content: "hi" },
			],
		};
		const out = sanitizeOpenAICompatPayload(structuredClone(payload));
		const sys = (out as { messages: Array<{ role: string; content: unknown }> }).messages[0];
		expect(sys).toBeDefined();
		expect(sys?.content).toEqual([{ type: "text", text: "sys", cache_control: CC }]);
	});

	test("a cache-labeled tool definition rides (tools pass through the sanitizer)", () => {
		const payload = {
			model: "claude-opus-5-5",
			messages: [{ role: "user", content: "hi" }],
			tools: [
				{
					type: "function",
					function: { name: "probe", description: "d", parameters: { type: "object", properties: {} } },
					cache_control: CC,
				},
			],
		};
		const out = sanitizeOpenAICompatPayload(structuredClone(payload)) as { tools?: Array<Record<string, unknown>> };
		expect(out.tools).toHaveLength(1);
		expect(out.tools?.[0]?.cache_control).toEqual(CC);
	});

	test("the strict shape is unchanged without the label (every other model)", () => {
		const payload = {
			model: "deepseek-v4-flash",
			messages: [
				{ role: "user", content: "hello" },
				{ role: "assistant", content: [{ type: "text", text: "hi there" }] },
			],
		};
		const out = sanitizeOpenAICompatPayload(structuredClone(payload));
		const replayed = (out as { messages: Array<{ role: string; content: unknown }> }).messages[1];
		// The all-text fold still collapses to a plain string when no label rides.
		expect(replayed?.content).toBe("hi there");
	});
});
