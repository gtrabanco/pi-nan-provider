import { describe, expect, test } from "bun:test";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

/** Catalog roster before and after the 2026-12-28 refresh (no roster change). */
const ROSTER = [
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
];

/**
 * Credit-rate refresh of 2026-12-28 (unit 136, S4). The owner supplied the
 * Credit packs dashboard HTML that day; the figures below are the rate table
 * published in issue #136 (PE-002). Only cost.cacheRead / cost.cacheWrite move
 * — input/output stay 0 under the NAN_CATALOG_COST credit-pool policy and the
 * roster is unchanged.
 *
 * RED before the P2 regeneration (the snapshot still carries the 2026-12-22
 * rates), GREEN after `bun run generate-models`.
 */

const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));

/** cacheRead / cacheWrite credit rates per 1M tokens, 2026-12-28 dashboard. */
const RATES_2026_12_28: Record<string, { cacheRead: number; cacheWrite: number }> = {
	"claude-haiku-5-5": { cacheRead: 1.25, cacheWrite: 15.63 },
	"claude-sonnet-5-5": { cacheRead: 12.5, cacheWrite: 312.5 },
	"claude-opus-5-5": { cacheRead: 25, cacheWrite: 625 },
	"glm5.3": { cacheRead: 10.47, cacheWrite: 0 },
	"glm5.3-flash": { cacheRead: 1.31, cacheWrite: 0 },
	"glm5.4": { cacheRead: 14.95, cacheWrite: 0 },
	"glm5.4-responses": { cacheRead: 14.95, cacheWrite: 0 },
	"gpt-6.1-terra": { cacheRead: 6.25, cacheWrite: 62.5 },
	"gpt-6.1-terra-responses": { cacheRead: 6.25, cacheWrite: 62.5 },
	"gpt-6.1-sol": { cacheRead: 12.5, cacheWrite: 125 },
	"gpt-6.1-sol-responses": { cacheRead: 12.5, cacheWrite: 125 },
	"gpt-6-astra": { cacheRead: 125, cacheWrite: 625 },
	"gpt-6-astra-responses": { cacheRead: 125, cacheWrite: 625 },
	// unchanged rows, pinned so a future regeneration cannot drift them silently
	"deepseek-v4-flash": { cacheRead: 0.21, cacheWrite: 0 },
	"deepseek-v4-pro": { cacheRead: 2.87, cacheWrite: 0 },
	"mimo-v2.6-flash": { cacheRead: 0.14, cacheWrite: 0 },
	"qwen3.8-flash": { cacheRead: 1.08, cacheWrite: 10 },
	"qwen3.8-max": { cacheRead: 15, cacheWrite: 0 },
	"qwen4-max": { cacheRead: 3.55, cacheWrite: 0 },
	"kimi-k3.1-pro": { cacheRead: 10, cacheWrite: 100 },
	hy4: { cacheRead: 2.1, cacheWrite: 0 },
	"hy4-flash": { cacheRead: 0.21, cacheWrite: 0 },
	// membership-included: absent from the dashboard, rates stay 0
	gemma4: { cacheRead: 0, cacheWrite: 0 },
	"qwen3.6": { cacheRead: 0, cacheWrite: 0 },
	"qwen4-35b-a3b": { cacheRead: 0, cacheWrite: 0 },
};

describe("credit-rate refresh 2026-12-28 (issue #136 S4)", () => {
	test("every catalog id carries the 2026-12-28 dashboard credit rates", () => {
		for (const [id, rates] of Object.entries(RATES_2026_12_28)) {
			const entry = byId.get(id);
			expect(entry, `${id} present in the catalog`).toBeDefined();
			expect(entry?.cost, id).toEqual({
				input: 0,
				output: 0,
				cacheRead: rates.cacheRead,
				cacheWrite: rates.cacheWrite,
			});
		}
	});

	test("the roster is unchanged by the refresh", () => {
		expect(NAN_GENERATED_MODELS.map((m) => m.id)).toEqual(ROSTER);
	});
});
