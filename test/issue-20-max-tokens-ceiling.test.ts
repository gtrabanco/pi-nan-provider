/**
 * ACCEPTANCE TESTS — issue #20
 * "deepseek-v4-flash maxTokens must be 32,768, not 384,000"
 *
 * https://github.com/gtrabanco/pi-nan-provider/issues/20
 *
 * HISTORY (2026-10-02): NaN's gateway rejected `deepseek-v4-flash` requests
 * with `max_tokens` above ~256k with HTTP 403 `permission_error` (measured:
 * 256,000 → 200; 262,143 → 403), while the catalog declared the 384,000 the
 * mirror reported — so every pi request that hit the ceiling failed. The fix
 * pinned 32,768, the value https://nan.builders/docs/pi publishes for pi.
 *
 * RE-MEASURED (2026-12-04): the ceiling was lifted. Sending
 * `max_tokens: 393216` with a one-line prompt answers **HTTP 200**
 * (`finish_reason: "stop"`, 11 total tokens), and the endpoint itself
 * advertises 393,216 via `max_output_tokens`, matching the OpenAPI
 * description of that field. The pin therefore only capped the model's output
 * at a fraction of what it accepts, and it is gone: the live `/v1/models`
 * value always wins over the snapshot (maintainer decision, 2026-12-04 — NaN
 * changes these numbers without notice, as glm5.3 did going 512K → 1M).
 *
 * This file stays as the record of both measurements: if the 403 ever comes
 * back, the numbers that reproduced it are here.
 */

import { describe, expect, test } from "bun:test";
import { MANUAL_OVERRIDES } from "../scripts/manual-overrides.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { nanBaselineModels, nanMergeLiveWithGenerated, nanToModel } from "../src/fetch-models.ts";

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));

describe("issue #20 — deepseek-v4-flash max output ceiling", () => {
	test("the catalog carries the gateway's current ceiling, 393,216", () => {
		const entry = byId.get("deepseek-v4-flash");
		expect(entry, "generated catalog must contain deepseek-v4-flash").toBeDefined();
		expect(entry!.maxTokens).toBe(393_216);
		expect(entry!.contextWindow).toBe(1_048_576);
	});

	test("no measured pin survives: the endpoint always owns the limit", () => {
		// The 2026-10-02 pin was withdrawn on 2026-12-04 after the gateway
		// accepted max_tokens 393,216 (HTTP 200). A stale flag here would silently
		// cap the model again.
		expect("maxTokensPinned" in byId.get("deepseek-v4-flash")!).toBe(false);
	});

	test("a live 393,216 overrides the snapshot instead of being refused", () => {
		const merged = nanMergeLiveWithGenerated(["deepseek-v4-flash"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "deepseek-v4-flash", mode: "chat", contextWindow: 1_048_576, maxTokens: 393_216 },
		]);
		const model = merged.models[0]!;
		expect(model.maxTokens).toBe(393_216);
		expect(model.contextWindow).toBe(1_048_576);
	});

	test("baseline and nanToModel expose the same ceiling", () => {
		const model = nanBaselineModels(SOURCE).find((m) => m.id === "deepseek-v4-flash");
		expect(model!.maxTokens).toBe(393_216);
		expect(nanToModel(byId.get("deepseek-v4-flash")!, SOURCE).maxTokens).toBe(393_216);
	});

	test("the provenance note keeps both measurements", () => {
		const note = MANUAL_OVERRIDES["deepseek-v4-flash"]!.note;
		// Current value and its source.
		expect(note).toContain("393,216");
		expect(note).toContain("2026-12-04");
		// The withdrawn ceiling and how it was measured, so a relapse is traceable.
		expect(note).toContain("#20");
		expect(note).toContain("2026-10-02");
		expect(note).toContain("403");
		expect(note).toContain("LIFTED");
	});

	test("the 384,000 the old mirror reported never comes back", () => {
		expect(byId.get("deepseek-v4-flash")!.maxTokens).not.toBe(384_000);
	});
});
