import { describe, expect, test } from "bun:test";
import { GENERATED_CATALOG_META, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

/**
 * Catalog refresh folded into issue #56 as its F2 disposition (owner order,
 * 2026-12-03): models.dev drifted since the catalog's 2026-11-17 fetch, and
 * the regeneration must move ONLY the provenance mirror — every field the
 * provider consumes stays identical (D-56-06's measurement, D-56-07's action).
 *
 * The provenance pins below were RED against the 2026-11-17 fetch (hy4
 * `open_weights: false`, `limit.input: 983010`) and pin the refreshed mirror.
 * The capability pins are the invariance guard: if a future regeneration
 * changes any of them, the refresh touched provider-consumed data and must
 * not ship as a mirror-only change.
 */

const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));

describe("catalog refresh 2026-12-03 (issue #56 F2)", () => {
	test("the chat catalog exposes the 1.8.0 baseline plus qwen4-35b-a3b", () => {
		// Issue #99 extended this set with the seven December 2026 models; the
		// 2026-11-17/2026-12-04 baseline below is unchanged and still in order.
		// Issue #110 added the four `/v1/responses` twins (owner decision
		// duplicate_four, S5): sorted beside their base entries.
		expect(NAN_GENERATED_MODELS.map((m) => m.id)).toEqual([
			"claude-haiku-5-5",
			"claude-opus-5-5",
			"claude-sonnet-5-5",
			"deepseek-v4-flash",
			"deepseek-v4-pro",
			"gemma4",
			"glm5.3",
			"glm5.3-flash",
			"glm5.4",
			"glm5.4-responses",
			"gpt-6-astra",
			"gpt-6-astra-responses",
			"gpt-6.1-sol",
			"gpt-6.1-sol-responses",
			"gpt-6.1-terra",
			"gpt-6.1-terra-responses",
			"hy4",
			"hy4-flash",
			"kimi-k3.1-pro",
			"mimo-v2.6-flash",
			"qwen3.6",
			"qwen3.8-flash",
			"qwen3.8-max",
			"qwen4-35b-a3b",
			"qwen4-max",
		]);
	});

	test("the catalog no longer carries a models.dev mirror: MANUAL_OVERRIDES is the only source", () => {
		// 2026-12-04: models.dev was dropped from the build chain. A stale mirror
		// would be a second, contradictory capability record.
		for (const entry of NAN_GENERATED_MODELS) {
			expect(entry.extras, `${entry.id} extras`).toBeUndefined();
		}
	});

	test("hy4's provider-consumed capability fields are unchanged by the refresh", () => {
		const hy4 = byId.get("hy4");
		expect(hy4).toBeDefined();
		expect(hy4?.contextWindow).toBe(1_000_000);
		expect(hy4?.maxTokens).toBe(64_000);
		expect(hy4?.reasoning).toBe(true);
		expect(hy4?.input).toEqual(["text", "image"]);
		// 2026-12-22: cacheRead 2.1 carries the dashboard credit rate; USD slots 0.
		expect(hy4?.cost).toEqual({ input: 0, output: 0, cacheRead: 2.1, cacheWrite: 0 });
	});

	test("every entry's USD cost stays pinned to 0 across the refresh (credit rates fill the cache slots)", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			expect(entry.cost.input, entry.id).toBe(0);
			expect(entry.cost.output, entry.id).toBe(0);
		}
	});

	test("the catalog meta still records the pinned cost decision and the refresh date", () => {
		const notes = JSON.stringify(GENERATED_CATALOG_META.notes);
		expect(notes).toContain("NAN_CATALOG_COST");
		expect(GENERATED_CATALOG_META.fetchedAt >= "2026-12-03").toBe(true);
	});
});
