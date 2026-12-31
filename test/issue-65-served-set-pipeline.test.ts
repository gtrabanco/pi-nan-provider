/**
 * ACCEPTANCE TESTS — issue #65
 * "one pass per served set — hoist kill-switch/attribution/live-caps out of the
 * per-model loop".
 *
 * https://github.com/gtrabanco/pi-nan-provider/issues/65
 *
 * The read path (`provider.getModels()` / `getAllModels()`) used to run three
 * independent per-model steps: the attribution gate, the `NAN_MIDCONVO_SYSTEM`
 * env parse (as a default argument, so once per model) and the #19 overlay,
 * which rebuilds every catalogued entry. At 16 served models that is 16 closure
 * calls, 16 env parses and 16 rebuilt objects per read, and the module comment
 * already promised "once per served set".
 *
 * This suite pins the restructured pass:
 * - resolution happens once per read (1, not 16);
 * - a set that needs nothing is returned as the provider's own array;
 * - the resulting entries are indistinguishable from the old chain's output;
 * - precedence is overlay → live caps → kill-switch → attribution strip;
 * - mid-session flips and live-caps changes still land on the next read.
 *
 * No network: the composer is pure and every dependency is injected.
 */

import { afterEach, describe, expect, test } from "bun:test";
import type { ImageModel, Model } from "@earendil-works/pi-ai";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import {
	PROVIDER_ATTRIBUTION_HEADER,
	configureProviderAttribution,
	stripProviderAttribution,
	withProviderAttribution,
} from "pi-provider-core";
import {
	NON_CHAT_MODEL_IDS,
	applyLiveCapabilities,
	applyOverlay,
	nanBaselineModels,
	nanBuildOverlayMap,
	resetLiveCapabilities,
	setLiveCapabilities,
	nanToModel,
	type OverlayEntry,
} from "../src/fetch-models.ts";
import { nanBaselineImageModels } from "../src/images.ts";
import { applyMidConvoSystemSetting, MID_CONVO_SYSTEM_ENV } from "../src/mid-convo-system.ts";
import { createNanCompatibleProvider, createServedSetComposer, type ServedSetDeps } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;
const IMAGE_SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

/** Served-model shape the composer touches; both chat and image entries fit. */
type Served = Model<string> | ImageModel<string>;

/** The two per-read controls the composer resolves; the non-chat table is installed. */
type ComposeDeps = Pick<ServedSetDeps, "attributionEnabled" | "resolveMidConvoSetting">;

const imageModels = nanBaselineImageModels(IMAGE_SOURCE);
const overlayMap = nanBuildOverlayMap(SOURCE, NAN_GENERATED_MODELS, imageModels);

/** Pre-change chain, kept verbatim as the reference implementation (S9). */
function legacyCompose(base: readonly Served[], overlay: Map<string, OverlayEntry>, deps: ComposeDeps): Served[] {
	const isStoredNonChatChatEntry = (m: Served): boolean =>
		(m as { type?: string }).type !== "image" && NON_CHAT_MODEL_IDS[m.id] !== undefined;
	const policy = <T extends { headers?: Record<string, string> }>(m: T): T =>
		deps.attributionEnabled() ? m : stripProviderAttribution(m);
	const midConvo = <T extends { compat?: unknown; type?: string }>(m: T): T =>
		applyMidConvoSystemSetting(m, deps.resolveMidConvoSetting());
	return base
		.filter((m) => !isStoredNonChatChatEntry(m))
		.map((m) => midConvo(policy(applyOverlay(m as never, overlay) as never))) as Served[];
}

/** Counts resolutions so "once per read" is observable, not assumed. */
function countingDeps(overrides: Partial<ComposeDeps> = {}): {
	deps: ComposeDeps;
	attributionReads: () => number;
	settingReads: () => number;
} {
	let attribution = 0;
	let setting = 0;
	const deps: ComposeDeps = {
		attributionEnabled: () => {
			attribution += 1;
			return overrides.attributionEnabled?.() ?? true;
		},
		resolveMidConvoSetting: () => {
			setting += 1;
			return overrides.resolveMidConvoSetting?.();
		},
	};
	return { deps, attributionReads: () => attribution, settingReads: () => setting };
}

/**
 * A stale persisted entry: written by an older package version, so it carries
 * old limits and no `compat`/`thinkingLevelMap`. It also carries the persisted
 * attribution header, which is what makes the strip observable.
 */
function staleChatEntry(id: string, overrides: Record<string, unknown> = {}): Served {
	return {
		id,
		name: id,
		api: "openai-completions",
		provider: "nan",
		baseUrl: "https://api.nan.builders/v1",
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 128_000,
		maxTokens: 4_096,
		headers: { [PROVIDER_ATTRIBUTION_HEADER]: "persisted" },
		...overrides,
	} as unknown as Served;
}

function generatedEntry(id: string) {
	const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
	if (!entry) throw new Error(`catalog entry ${id} missing`);
	return entry;
}

/** One entry of every kind the issue names, in a fixed order. */
function mixedSet(): Served[] {
	return [
		nanToModel(generatedEntry("deepseek-v4-flash"), SOURCE), // catalog chat, freshly built
		staleChatEntry("glm5.3"), // stale stored chat, no cap data
		staleChatEntry("deepseek-v4-flash", { contextWindow: 128_000, maxTokens: 4_096 }), // stale, same id as the fresh one
		imageModels[0] as Served, // image entry
		staleChatEntry("kokoro", { type: "chat" }), // non-chat id restored as a chat entry
		staleChatEntry("a-model-launched-today", { reasoning: false }), // uncatalogued live id
	];
}

afterEach(() => {
	resetLiveCapabilities();
});

// ── C3 / O1: resolution happens once per read ───────────────────────────────

describe("issue #65 — resolution is once per read", () => {
	test("the composer resolves the gate and the setting once for a 16-model set", () => {
		const { deps, attributionReads, settingReads } = countingDeps();
		const base = [...nanBaselineModels(SOURCE)] as Served[];
		expect(base.length).toBeGreaterThan(1);

		createServedSetComposer(overlayMap, deps)(base);

		expect(attributionReads()).toBe(1);
		expect(settingReads()).toBe(1);
	});

	test("two reads resolve twice, never more", () => {
		const { deps, attributionReads, settingReads } = countingDeps();
		const compose = createServedSetComposer(overlayMap, deps);
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		compose(base);
		compose(base);

		expect(attributionReads()).toBe(2);
		expect(settingReads()).toBe(2);
	});

	test("the pre-change chain resolved once per model (the regression this fixes)", () => {
		const { deps, attributionReads, settingReads } = countingDeps();
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		legacyCompose(base, overlayMap, deps);

		expect(attributionReads()).toBe(base.length);
		expect(settingReads()).toBe(base.length);
	});
});

// ── C2 / O2: nothing to do → the provider's own array ───────────────────────

describe("issue #65 — a healthy set is returned untouched", () => {
	test("compose returns the exact input array and the same element objects", () => {
		const { deps } = countingDeps();
		const compose = createServedSetComposer(overlayMap, deps);
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		const served = compose(base);

		expect(served).toBe(base);
		for (let index = 0; index < base.length; index += 1) expect(served[index]).toBe(base[index]);
	});

	test("a set that needs work is not returned untouched", () => {
		const { deps } = countingDeps();
		const compose = createServedSetComposer(overlayMap, deps);
		const base = mixedSet();

		expect(compose(base)).not.toBe(base);
	});

	test("a stale stored entry is rebuilt with catalog data", () => {
		const { deps } = countingDeps();
		const compose = createServedSetComposer(overlayMap, deps);
		const base = [staleChatEntry("glm5.3")];

		const [served] = compose(base) as Model<"openai-completions">[];
		const entry = generatedEntry("glm5.3");

		expect(served!.contextWindow).toBe(entry.contextWindow);
		expect(served!.maxTokens).toBe(entry.maxTokens);
	});

	test("a disabled gate or a set env is enough to leave the fast path", () => {
		const off = countingDeps({ attributionEnabled: () => false }).deps;
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		expect(createServedSetComposer(overlayMap, off)(base)).not.toBe(base);

		const withSetting = countingDeps({ resolveMidConvoSetting: () => false }).deps;
		expect(createServedSetComposer(overlayMap, withSetting)(base)).not.toBe(base);
	});
});

// ── C1 / O3: equivalence with the pre-change chain ──────────────────────────

describe("issue #65 — equivalence with the pre-change composition", () => {
	test("both read paths produce identical output over the mixed set", () => {
		const deps = countingDeps().deps;
		const compose = createServedSetComposer(overlayMap, deps);
		const base = mixedSet();

		expect(compose(base)).toStrictEqual(legacyCompose(base, overlayMap, deps));
		// Same composition, same result on a second read (no cross-read state).
		expect(compose(base)).toStrictEqual(legacyCompose(base, overlayMap, deps));
	});

	test("equivalence holds with the gate disabled", () => {
		const deps = countingDeps({ attributionEnabled: () => false }).deps;
		const compose = createServedSetComposer(overlayMap, deps);
		const base = mixedSet();

		expect(compose(base)).toStrictEqual(legacyCompose(base, overlayMap, deps));
	});

	test("equivalence holds with the kill-switch forced on and off", () => {
		const base = mixedSet();
		for (const setting of [true, false, undefined] as const) {
			const deps = countingDeps({ resolveMidConvoSetting: () => setting }).deps;
			const compose = createServedSetComposer(overlayMap, deps);
			expect(compose(base)).toStrictEqual(legacyCompose(base, overlayMap, deps));
		}
	});

	test("equivalence holds with live capabilities applied", () => {
		setLiveCapabilities([
			{ id: "glm5.3", contextWindow: 2_000_000, maxTokens: 65_536 },
			{ id: "a-model-launched-today", contextWindow: 900_000 },
		]);
		const deps = countingDeps().deps;
		const compose = createServedSetComposer(overlayMap, deps);
		const base = mixedSet();

		expect(compose(base)).toStrictEqual(legacyCompose(base, overlayMap, deps));
	});
});

// ── C4 / O4: precedence, strip last ─────────────────────────────────────────

describe("issue #65 — precedence keeps the strip last", () => {
	test("a disabled gate strips the baked header from every served entry", () => {
		const deps = countingDeps({ attributionEnabled: () => false }).deps;
		const compose = createServedSetComposer(overlayMap, deps);
		const base = [...nanBaselineModels(SOURCE)] as Served[];
		expect(base.every((m) => (m as { headers?: Record<string, string> }).headers?.[PROVIDER_ATTRIBUTION_HEADER])).toBe(
			true,
		);

		const served = compose(base) as { headers?: Record<string, string> }[];

		expect(served).toHaveLength(base.length);
		expect(served.every((m) => m.headers?.[PROVIDER_ATTRIBUTION_HEADER] === undefined)).toBe(true);
	});

	test("the kill-switch result survives the strip", () => {
		const base = [...nanBaselineModels(SOURCE)] as Served[];
		const compose = createServedSetComposer(
			overlayMap,
			countingDeps({ attributionEnabled: () => false, resolveMidConvoSetting: () => true }).deps,
		);

		const served = compose(base) as { compat?: Record<string, unknown>; headers?: Record<string, string> }[];

		expect(served.every((m) => m.compat?.supportsMidConvoSystemMessages === true)).toBe(true);
		expect(served.every((m) => m.headers?.[PROVIDER_ATTRIBUTION_HEADER] === undefined)).toBe(true);
	});

	test("an entry rebuilt by the overlay is stripped too, not only untouched ones", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps({ attributionEnabled: () => false }).deps);
		// `glm5.3` is catalogued, so the overlay rebuilds it; the rebuild bakes a
		// header only when the gate is on, which is exactly the case a strip that
		// ran BEFORE the overlay would miss.
		const baked = withProviderAttribution(nanToModel(generatedEntry("glm5.3"), SOURCE)) as Served;

		const served = applyOverlay(baked as never, overlayMap) as { headers?: Record<string, string> };
		expect(served.headers?.[PROVIDER_ATTRIBUTION_HEADER]).toBeDefined();

		const [out] = compose([baked]) as { headers?: Record<string, string> }[];
		expect(out!.headers?.[PROVIDER_ATTRIBUTION_HEADER]).toBeUndefined();
	});
});

// ── C5 / O5, O6: flips land on the next read ────────────────────────────────

describe("issue #65 — mid-session flips reach the next read", () => {
	test("the gate flip applies both ways", () => {
		let enabled = true;
		const compose = createServedSetComposer(overlayMap, {
			attributionEnabled: () => enabled,
			resolveMidConvoSetting: () => undefined,
		});
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		expect(
			(compose(base)[0] as { headers?: Record<string, string> }).headers?.[PROVIDER_ATTRIBUTION_HEADER],
		).toBeDefined();

		enabled = false;
		expect(
			(compose(base)[0] as { headers?: Record<string, string> }).headers?.[PROVIDER_ATTRIBUTION_HEADER],
		).toBeUndefined();

		enabled = true;
		expect(
			(compose(base)[0] as { headers?: Record<string, string> }).headers?.[PROVIDER_ATTRIBUTION_HEADER],
		).toBeDefined();
	});

	test("the kill-switch flip applies both ways", () => {
		let setting: boolean | undefined; // unset
		const compose = createServedSetComposer(overlayMap, {
			attributionEnabled: () => true,
			resolveMidConvoSetting: () => setting,
		});
		const base = [...nanBaselineModels(SOURCE)] as Served[];
		const compatOf = (models: readonly Served[]) => (models[0] as { compat?: Record<string, unknown> }).compat;

		const catalog = compatOf(base);
		expect(compatOf(compose(base))).toStrictEqual(catalog);

		setting = false;
		expect(compatOf(compose(base))).not.toHaveProperty("supportsMidConvoSystemMessages");

		setting = true;
		expect(compatOf(compose(base))).toHaveProperty("supportsMidConvoSystemMessages", true);

		setting = undefined;
		expect(compatOf(compose(base))).toStrictEqual(catalog);
	});

	test("a live-caps change is applied on the next read", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const base = [...nanBaselineModels(SOURCE)] as Served[];
		const catalogWindow = (base.find((m) => m.id === "deepseek-v4-flash") as Model<"openai-completions">).contextWindow;

		setLiveCapabilities([{ id: "deepseek-v4-flash", contextWindow: 2_000_000, maxTokens: 400_000 }]);
		const raised = compose(base).find((m) => m.id === "deepseek-v4-flash") as Model<"openai-completions">;
		expect(raised.contextWindow).toBe(2_000_000);
		expect(raised.maxTokens).toBe(400_000);

		resetLiveCapabilities();
		const restored = compose(base).find((m) => m.id === "deepseek-v4-flash") as Model<"openai-completions">;
		expect(restored.contextWindow).toBe(catalogWindow);
	});

	test("a second read after a caps change serves the same values", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const base = [...nanBaselineModels(SOURCE)] as Served[];

		setLiveCapabilities([{ id: "glm5.3", contextWindow: 2_000_000 }]);
		const first = compose(base);
		const second = compose(base);

		// Object identity is NOT asserted across reads here: this base was built
		// before the caps change, so every read re-applies them to an unmarked
		// entry. A published set (built under the current generation) is marked and
		// takes the identity path — that is the "healthy set" group above.
		expect(second).toStrictEqual(first);
	});
});

// ── O7: read-path edges preserved ───────────────────────────────────────────

describe("issue #65 — read-path edges", () => {
	test("an empty set is returned as the same empty array", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const base: Served[] = [];

		expect(compose(base)).toBe(base);
	});

	test("a non-chat endpoint id restored as a chat entry is dropped", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const served = compose([staleChatEntry("kokoro", { type: "chat" })]);

		expect(served).toHaveLength(0);
	});

	test("a baseline image entry keeps its own object and is never dropped", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const image = imageModels[0]!;
		expect(NON_CHAT_MODEL_IDS[image.id]).toBeDefined();

		const served = compose([image as Served]);

		expect(served).toHaveLength(1);
		expect(served[0]).toBe(image);
	});

	test("a stale stored image entry is replaced by the baseline image entry", () => {
		const compose = createServedSetComposer(overlayMap, countingDeps().deps);
		const stored = {
			id: "flux-2-klein",
			name: "flux-2-klein",
			type: "image",
			api: "nan-images",
			provider: "nan",
			baseUrl: "https://api.nan.builders/v1",
			input: ["text"],
			output: ["image"],
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		} as unknown as Served;

		const [served] = compose([stored]);

		expect(served).toBe(imageModels.find((model) => model.id === "flux-2-klein") as ImageModel<string>);
	});
});

// ── C2 / D-65-04: the real wiring is identity-stable too ────────────────────

describe("issue #65 — the real provider wiring is identity-stable", () => {
	test("getModels and getAllModels return the same array across reads", async () => {
		configureProviderAttribution(() => true);
		delete process.env[MID_CONVO_SYSTEM_ENV];
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);

		const chatFirst = provider.getModels();
		const chatSecond = provider.getModels();
		expect(chatSecond).toBe(chatFirst);

		const allFirst = provider.getAllModels?.() ?? [];
		const allSecond = provider.getAllModels?.() ?? [];
		expect(allSecond).toBe(allFirst);
		expect(allFirst.length).toBeGreaterThan(chatFirst.length); // the two image entries
	});
});

// ── C6: the pass owns live caps through the overlay, not a fourth wrapper ───

describe("issue #65 — live caps stay inside the overlay stage", () => {
	test("applyOverlay + applyLiveCapabilities is what the composer calls, in that order", () => {
		setLiveCapabilities([{ id: "glm5.3", contextWindow: 1_500_000 }]);
		const deps = countingDeps().deps;
		const compose = createServedSetComposer(overlayMap, deps);
		const base = [staleChatEntry("glm5.3")];

		const [served] = compose(base) as Model<"openai-completions">[];
		const viaStages = applyLiveCapabilities(
			applyOverlay(base[0] as never, overlayMap) as never,
		) as Model<"openai-completions">;

		expect(served!.contextWindow).toBe(1_500_000);
		expect(served).toStrictEqual(viaStages);
	});
});
