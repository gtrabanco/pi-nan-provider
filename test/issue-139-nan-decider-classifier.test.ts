/**
 * Issue #139 — NaN's decision model (`qwen4-35b-a3b-decide`) registered as a
 * pi-provider-core catalog classifier (`type: "classifier"`), never a chat
 * model, with the core decider hooks, facts, config docs and `/nan-settings`
 * visibility.
 *
 * Every wire call injects `fetch`; the preloaded network guard stays active
 * and no test reads a real API key.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { ClassifierContext, ClassifierModel, Provider } from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai";
import {
	clearDeciderCache,
	DECIDER_API,
	parseProfileConfig,
	resolveDecider,
	resolveRouterConfig,
} from "pi-provider-core";
import { GENERATED_CATALOG_META, NAN_CLASSIFIER_MODELS, NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { nanMergeLiveWithGenerated, nanBuildOverlayMap, NON_CHAT_MODEL_IDS } from "../src/fetch-models.ts";
import { registerNanSettingsCommand } from "../src/feedback-command.ts";
import extension from "../src/index.ts";
import { NAN_MODEL_FACTS } from "../src/model-facts.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { nanBaselineImageModels } from "../src/images.ts";

const ROOT = join(import.meta.dir, "..");
const DECIDE_ID = "qwen4-35b-a3b-decide";
const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" };

const cleanup: string[] = [];
afterEach(() => {
	for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function scratch(prefix: string): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	cleanup.push(dir);
	return dir;
}

function jsonFetch(body: unknown, status = 200): typeof fetch {
	return (async () =>
		new Response(JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		})) as unknown as typeof fetch;
}

type Captured = { url: string; headers: Record<string, string>; body: unknown };

function recordingFetch(responseBody: unknown): { fetchImpl: typeof fetch; calls: Captured[] } {
	const calls: Captured[] = [];
	const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
		const headers: Record<string, string> = {};
		if (init?.headers && typeof init.headers === "object" && !Array.isArray(init.headers)) {
			for (const [key, value] of Object.entries(init.headers as Record<string, string>))
				headers[key.toLowerCase()] = value;
		}
		calls.push({ url, headers, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body });
		return new Response(JSON.stringify(responseBody), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	}) as unknown as typeof fetch;
	return { fetchImpl, calls };
}

const CN_TEXT: ClassifierContext = {
	state: { question: "Which approach fits?", options: { a: "first", b: "second" } },
	questions: {
		choice: {
			type: "choice",
			instructions: "Pick the better approach for `question`.",
			criteria: { a: "the first approach fits", b: "the second approach fits" },
		},
		flag: {
			type: "bool",
			instructions: "Is this risky?",
			criteria: { true: "it is risky", false: "it is not risky" },
		},
	},
};

const CN_ANSWER = {
	answers: {
		choice: { type: "choice", choice: "a", probabilities: { a: 0.9, b: 0.1 }, confidence: 0.9 },
		flag: { type: "noul", noul: 0.2 },
	},
	usage: { input_tokens: 120, output_tokens: 0, input_tokens_details: { cached_tokens: 20 } },
};

async function provider(): Promise<Provider<"openai-completions">> {
	return createNanCompatibleProvider(NAN_PROVIDER, { fetchImpl: jsonFetch({ data: [] }) });
}

function classifierOf(provider: Provider<"openai-completions">): ClassifierModel<"typesafe-system-one"> {
	const found = provider
		.getAllModels?.()
		.find((model) => (model as { type?: string }).type === "classifier" && model.id === DECIDE_ID);
	expect(found, "classifier model is registered on the provider").toBeDefined();
	return found as unknown as ClassifierModel<"typesafe-system-one">;
}

describe("issue #139 — NaN classifier through pi-provider-core", () => {
	test("catalog carries the classifier row separately and never as a chat row", () => {
		expect(NAN_GENERATED_MODELS.some((entry) => entry.id === DECIDE_ID)).toBe(false);
		const classifier = NAN_CLASSIFIER_MODELS.find((entry) => entry.id === DECIDE_ID);
		expect(classifier).toBeDefined();
		expect(classifier!.type).toBe("classifier");
		expect(classifier!.contextWindow).toBe(262_144);
		expect(classifier!.input).toEqual(["text", "image"]);
		expect(classifier!.inputLimits?.images?.maxPerRequest).toBe(8);
		expect(classifier!.cost).toEqual({ input: 12, output: 0, cacheRead: 1.2, cacheWrite: 0 });
		expect(GENERATED_CATALOG_META.models).toContain(DECIDE_ID);
		expect(Number(GENERATED_CATALOG_META.modelCount)).toBe(NAN_GENERATED_MODELS.length + NAN_CLASSIFIER_MODELS.length);
	});

	test("the model resolves through the core classifier contract with the NaN identity and limits", async () => {
		const p = await provider();
		const model = classifierOf(p);
		expect(model.type).toBe("classifier");
		expect(model.api).toBe(DECIDER_API);
		expect(model.provider).toBe("nan");
		expect(model.baseUrl).toBe("https://api.nan.builders/v1");
		expect(model.contextWindow).toBe(262_144);
		expect(model.input).toEqual(["text", "image"]);
		expect(model.inputLimits?.images?.maxPerRequest).toBe(8);
		expect(model.cost).toEqual({ input: 12, output: 0, cacheRead: 1.2, cacheWrite: 0 });
		expect((model as { compat?: unknown }).compat).toEqual({ imageInput: "images", sendImageOptInHeader: false });

		// pi-ai's registry view: findOfType/getModelsOfType see one classifier, and
		// the chat model list never contains it.
		const models = createModels();
		models.setProvider(p);
		expect(models.getModelOfType("classifier", "nan", DECIDE_ID)).toBeDefined();
		expect(models.getModelsOfType("classifier", "nan").filter((candidate) => candidate.id === DECIDE_ID)).toHaveLength(
			1,
		);
		expect(models.getModelOfType("classifier", "other", DECIDE_ID)).toBeUndefined();
		expect(p.getModels().some((chat) => chat.id === DECIDE_ID)).toBe(false);
	});

	test("provider.classify POSTs the System One wire shape to /systemone with the model id and parses answers", async () => {
		const p = await provider();
		const model = classifierOf(p);
		expect(typeof p.classify).toBe("function");
		const { fetchImpl, calls } = recordingFetch(CN_ANSWER);

		const result = await p.classify!(model, CN_TEXT, { apiKey: "sk-test", fetch: fetchImpl });
		expect(result.stopReason).toBe("stop");
		expect(result.answers.choice).toMatchObject({ type: "choice", choice: "a", confidence: 0.9 });
		expect(result.answers.flag).toMatchObject({ type: "bool", probability: 0.2 });

		expect(calls).toHaveLength(1);
		expect(calls[0]!.url).toBe("https://api.nan.builders/v1/systemone");
		expect(calls[0]!.headers.authorization).toBe("Bearer sk-test");
		const body = calls[0]!.body as {
			model: string;
			state: unknown;
			questions: Record<string, { type: string }>;
		};
		expect(body.model).toBe(DECIDE_ID);
		expect(body.state).toEqual(CN_TEXT.state);
		expect(body.questions.choice!.type).toBe("choice");
		expect(body.questions.flag!.type).toBe("noul");
	});

	test("image decisions send data URLs on /systemone and enforce the 8-image cap before any request", async () => {
		const p = await provider();
		const model = classifierOf(p);
		const oneImage = [{ type: "image" as const, data: "AAAA", mimeType: "image/png" }];
		const ok = recordingFetch(CN_ANSWER);
		const result = await p.classify!(
			model,
			{ ...CN_TEXT, images: oneImage },
			{ apiKey: "sk-test", fetch: ok.fetchImpl },
		);
		expect(result.stopReason).toBe("stop");
		expect(ok.calls).toHaveLength(1);
		const body = ok.calls[0]!.body as { images?: string[]; model: string };
		expect(body.images).toEqual(["data:image/png;base64,AAAA"]);
		expect(body.model).toBe(DECIDE_ID);

		const nine = Array.from({ length: 9 }, (_, index) => ({
			type: "image" as const,
			data: `AAAA${index}`,
			mimeType: "image/png",
		}));
		const capped = recordingFetch(CN_ANSWER);
		const refused = await p.classify!(
			model,
			{ ...CN_TEXT, images: nine },
			{ apiKey: "sk-test", fetch: capped.fetchImpl },
		);
		expect(refused.stopReason).toBe("error");
		expect(refused.errorMessage ?? "").toContain("at most 8 images");
		expect(capped.calls).toHaveLength(0);
	});

	test("the decider id is excluded from every chat surface (NON_CHAT_MODEL_IDS, live mode decision, overlay, snapshot)", async () => {
		expect(NON_CHAT_MODEL_IDS[DECIDE_ID]).toContain("https://nan.builders/docs/api");
		expect(NON_CHAT_MODEL_IDS[DECIDE_ID]).toContain("2026-12-29");
		expect(NON_CHAT_MODEL_IDS[DECIDE_ID]).toContain("decision");

		// Live row with mode decision is excluded and reported in nonChat.
		const merged = nanMergeLiveWithGenerated(
			[DECIDE_ID, "qwen3.6"],
			SOURCE,
			[...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS],
			[
				{ id: DECIDE_ID, mode: "decision", displayName: "Qwen4 35B A3B Decide" },
				{ id: "qwen3.6", mode: "chat" },
			],
		);
		expect(merged.models.some((model) => model.id === DECIDE_ID)).toBe(false);
		expect(merged.models.some((model) => model.id === "qwen3.6")).toBe(true);
		expect(merged.nonChat).toContain(DECIDE_ID);

		// Snapshot-only (no live capabilities) still excludes via NON_CHAT_MODEL_IDS.
		const snapshot = nanMergeLiveWithGenerated([DECIDE_ID], SOURCE, [
			...NAN_GENERATED_MODELS,
			...NAN_CLASSIFIER_MODELS,
		]);
		expect(snapshot.models).toEqual([]);
		expect(snapshot.nonChat).toContain(DECIDE_ID);

		// The source has no classifier row and the catalog is chat-only for the
		// registered models; a live refresh cannot resurrect it.
		expect(NAN_GENERATED_MODELS.some((entry) => entry.id === DECIDE_ID)).toBe(false);
		expect(NAN_MODEL_FACTS[DECIDE_ID]).toBeDefined();

		const p = await createNanCompatibleProvider(NAN_PROVIDER, {
			fetchImpl: jsonFetch({
				data: [
					{ id: DECIDE_ID, mode: "decision", owned_by: "nan" },
					{ id: "qwen3.6", mode: "chat", max_input_tokens: 262_144 },
				],
			}),
		});
		await p.refreshModels!({
			allowNetwork: true,
			signal: new AbortController().signal,
			credential: { type: "api_key", key: "sk-test" },
			publish: async (publication: { update?: () => void }) => {
				publication.update?.();
				return true;
			},
		} as never);
		expect(p.getModels().some((chat) => chat.id === DECIDE_ID)).toBe(false);
		expect(p.getModels().some((chat) => chat.id === "qwen3.6")).toBe(true);

		// Overlay map never carries the classifier as a chat entry.
		const overlay = nanBuildOverlayMap(
			SOURCE,
			[...NAN_GENERATED_MODELS, ...NAN_CLASSIFIER_MODELS],
			nanBaselineImageModels(SOURCE),
		);
		expect(overlay.has(DECIDE_ID)).toBe(false);
	});

	test("core decider resolution uses the NaN classifier by default and honours the config pin / kill-switch vocabulary", async () => {
		const p = await provider();
		const models = createModels();
		models.setProvider(p);
		clearDeciderCache(models);

		const byDefault = resolveDecider(models as never);
		expect(byDefault?.id).toBe(DECIDE_ID);
		expect(byDefault?.provider).toBe("nan");
		expect(byDefault?.api).toBe(DECIDER_API);

		clearDeciderCache(models);
		const pinned = resolveDecider(models as never, {
			config: { router: { decider: { provider: "nan", model: DECIDE_ID } } },
		});
		expect(pinned?.id).toBe(DECIDE_ID);

		clearDeciderCache(models);
		const foreign = resolveDecider(models as never, {
			config: { router: { decider: { provider: "qdiv0", model: "clef-2" } } },
		});
		expect(foreign).toBeUndefined();

		const enabled = parseProfileConfig(
			JSON.stringify({
				defaultModel: "auto",
				router: { policy: "default", decider: { provider: "nan", model: DECIDE_ID } },
			}),
		);
		expect(resolveRouterConfig(enabled).deciderProvider).toBe("nan");
		expect(resolveRouterConfig(enabled).deciderModel).toBe(DECIDE_ID);
		expect(resolveRouterConfig(enabled).policy).toBe("default");

		const off = parseProfileConfig(JSON.stringify({ defaultModel: "off", router: { policy: "never" } }));
		expect(off?.defaultModel).toBe("off");
		expect(resolveRouterConfig(off).policy).toBe("never");
	});

	test("extension registers the core decider hooks alongside the GPU shell guard", async () => {
		const events: string[] = [];
		const fakePi = {
			registerProvider: () => {},
			registerTool: () => {},
			registerCommand: () => {},
			getSettings: () => ({}),
			on: (event: string) => {
				events.push(event);
				return () => {};
			},
		} as unknown as ExtensionAPI;
		await extension(fakePi);
		expect(events).toContain("tool_call");
		expect(events).toContain("session_before_compact");
	});

	test("/nan-settings surfaces the effective decider configuration from pi-nan-config.json", async () => {
		const workspace = scratch("pi-nan-config-");
		const agentDir = scratch("pi-nan-agent-");
		const config = {
			defaultModel: "off",
			router: { policy: "never", decider: { provider: "nan", model: DECIDE_ID } },
		};
		writeFileSync(join(workspace, "pi-nan-config.json"), JSON.stringify(config, null, 2));

		const commands = new Map<string, { handler: (args: string, ctx: unknown) => Promise<void> }>();
		const pi = {
			registerCommand: (name: string, definition: { handler: (args: string, ctx: unknown) => Promise<void> }) => {
				commands.set(name, definition);
			},
		} as unknown as ExtensionAPI;
		registerNanSettingsCommand(pi, { workspaceRoot: workspace, agentDir });
		const notifications: Array<{ message: string }> = [];
		const ctx = { ui: { notify: (message: string) => notifications.push({ message }) } };
		await commands.get("nan-settings")!.handler("status", ctx);
		const status = notifications.at(-1)!.message;
		expect(status).toContain("decider");
		expect(status).toContain("nan/qwen4-35b-a3b-decide");
		expect(status).toContain("never");
		expect(status).toContain("off");
		expect(status).toContain("pi-nan-config.json");
	});

	test("facts record covers the decision model with billing class decision, pricing and endpoints", () => {
		const facts = NAN_MODEL_FACTS[DECIDE_ID];
		expect(facts).toBeDefined();
		if (!facts) throw new Error("classifier facts row is missing");
		expect(facts.billingClass).toBe("decision");
		expect(facts.contextWindow).toBe(262_144);
		expect(facts.input).toEqual(["text", "image"]);
		expect(facts.cost).toEqual({ input: 12, output: 0, cacheRead: 1.2, cacheWrite: 0 });
		const notes = facts.notes.join("\n");
		expect(notes).toContain("/v1/decisions");
		expect(notes).toContain("/v1/systemone");
		expect(notes).toContain("2026-12-29");
		for (const cell of Object.keys(facts.provenance)) {
			expect(facts.provenance[cell as keyof typeof facts.provenance]).toBeTruthy();
		}
	});

	test("docs, fact topic and changeset ship with the change (README EN/ES config section included)", () => {
		const factDoc = readFileSync(join(ROOT, "docs/api-facts/decision-classifier.md"), "utf8");
		expect(factDoc).toContain(DECIDE_ID);
		expect(factDoc).toContain("/v1/decisions");
		expect(factDoc).toContain("/v1/systemone");
		expect(factDoc).toContain("2026-12-29");
		expect(readFileSync(join(ROOT, "AGENTS.md"), "utf8")).toContain("decision-classifier.md");

		for (const file of ["README.md", "README.es.md"]) {
			const readme = readFileSync(join(ROOT, file), "utf8");
			expect(readme, `${file} names the classifier`).toContain(DECIDE_ID);
			expect(readme, `${file} documents pi-nan-config.json`).toContain("pi-nan-config.json");
			expect(readme, `${file} documents router.policy`).toContain("router.policy");
			expect(readme, `${file} documents defaultModel`).toContain("defaultModel");
		}

		const changesetsDir = join(ROOT, ".changesets");
		expect(existsSync(changesetsDir)).toBe(true);
		const fragments = readdirSync(changesetsDir)
			.filter((name) => name.endsWith(".md") && name !== "README.md")
			.map((name) => readFileSync(join(changesetsDir, name), "utf8"));
		expect(fragments.some((text) => /^issue: 139$/m.test(text) && /^type: feature$/m.test(text))).toBe(true);
	});
});
