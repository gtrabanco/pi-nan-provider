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
		expect(NAN_GENERATED_MODELS.map((m) => m.id)).toEqual([
			"deepseek-v4-flash",
			"deepseek-v4-pro",
			"gemma4",
			"glm5.3",
			"glm5.3-flash",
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

	test("hy4's provenance mirror carries the refreshed models.dev values (open_weights true, limit.input 983040)", () => {
		const extras = byId.get("hy4")?.extras as Record<string, unknown> | undefined;
		expect(extras).toBeDefined();
		expect(extras?.["open_weights"]).toBe(true);
		const limit = extras?.["limit"] as Record<string, unknown> | undefined;
		expect(limit?.["input"]).toBe(983040);
	});

	test("hy4's provider-consumed capability fields are unchanged by the refresh", () => {
		const hy4 = byId.get("hy4");
		expect(hy4).toBeDefined();
		expect(hy4?.contextWindow).toBe(1_048_576);
		expect(hy4?.maxTokens).toBe(65_536);
		expect(hy4?.reasoning).toBe(true);
		expect(hy4?.input).toEqual(["text", "image"]);
		expect(hy4?.cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
	});

	test("every entry's provider-consumed cost stays pinned to 0 across the refresh", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			expect(entry.cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
		}
	});

	test("the catalog meta still records the pinned cost decision and the refresh date", () => {
		const notes = JSON.stringify(GENERATED_CATALOG_META.notes);
		expect(notes).toContain("NAN_CATALOG_COST");
		expect(GENERATED_CATALOG_META.fetchedAt >= "2026-12-03").toBe(true);
	});
});
