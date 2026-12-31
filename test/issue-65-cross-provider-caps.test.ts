/**
 * ACCEPTANCE TESTS — issue #65 correction batch (EXTERNAL VERIFY 2026-12-08,
 * advisory 2): base parity for a provider created while endpoint live-caps
 * already exist.
 *
 * The read path's fast path (issue #65) serves a marked-current baseline
 * untouched. When `liveCapabilities` is already populated at provider-creation
 * time, that baseline was built WITHOUT the endpoint's numbers, so the first
 * reads served the snapshot where the pre-change chain (`ccc0793`) served
 * `applyLiveCapabilities(entry.chat)` — the endpoint's numbers. This corpus
 * pins the base behaviour: the reproducer from the verification receipt,
 * derived independently of the shipped acceptance suite.
 *
 * Both sides of the expectation are checked on purpose:
 * - `glm5.3` (described by the endpoint) must serve the endpoint's limits;
 * - `deepseek-v4-flash` (not described by this caps set) must keep the
 *   snapshot — the window is per-id, not a wholesale override.
 *
 * No network: the provider is created but never refreshed; `bunfig.toml`
 * preloads the network guard for the suite.
 */

import { afterEach, describe, expect, test } from "bun:test";
import type { Model } from "@earendil-works/pi-ai";
import { configureProviderAttribution } from "pi-provider-core";
import { nanBaselineModels, resetLiveCapabilities, setLiveCapabilities } from "../src/fetch-models.ts";
import { MID_CONVO_SYSTEM_ENV } from "../src/mid-convo-system.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

afterEach(() => {
	resetLiveCapabilities();
	configureProviderAttribution(() => true);
	delete process.env[MID_CONVO_SYSTEM_ENV];
});

describe("issue #65 correction — a provider built after a caps fetch serves those caps", () => {
	test("first reads carry the endpoint's limits for the ids it described (base parity)", async () => {
		configureProviderAttribution(() => true);
		setLiveCapabilities([{ id: "glm5.3", contextWindow: 300_000, maxTokens: 111_000 }]);

		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const models = provider.getModels();

		const glm = models.find((model) => model.id === "glm5.3") as Model<"openai-completions">;
		expect(glm).toBeDefined();
		expect(glm.contextWindow).toBe(300_000);
		expect(glm.maxTokens).toBe(111_000);

		// The caps set describes glm5.3 only: every other id keeps the snapshot,
		// on this tree and on the base tree alike.
		const deepseek = models.find((model) => model.id === "deepseek-v4-flash") as Model<"openai-completions">;
		const snapshot = nanBaselineModels(SOURCE).find((model) => model.id === "deepseek-v4-flash")!;
		expect(deepseek.contextWindow).toBe(snapshot.contextWindow);
		expect(deepseek.maxTokens).toBe(snapshot.maxTokens);
	});
});
