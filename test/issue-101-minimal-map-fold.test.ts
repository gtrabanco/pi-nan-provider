/**
 * Issue #101 follow-up — the `minimal` gap on the pre-existing entries that the
 * #99 advisory-A1 scope decision left behind (folded on this unit per the
 * maintainer's instruction, 2026-12-11).
 *
 * pi-ai always lists `minimal` on a reasoning model and resolves the wire value
 * through the same map (`params.reasoning_effort = model.thinkingLevelMap?.[level]
 * ?? level`), so an unmapped `minimal` reaches the gateway as the literal alias
 * when the card says the gateway applies it as another value. The card
 * (https://nan.builders/docs/models, re-fetched 2026-12-11) decides per model:
 *
 * - `mimo-v2.6-flash`: "minimal is applied as low and xhigh as max" → `low`;
 * - `hy4`: the only application the card documents is the default it applies
 *   when no level is sent — `low` ("if you send no reasoning_effort we apply
 *   low, and your own value always wins"); the #99 receipt records the same
 *   reading → `low`;
 * - `qwen3.6` · `gemma4`: "minimal turns it off too" → `none`;
 * - `qwen4-35b-a3b`: same contract as qwen3.6/gemma4 per the #99 verify
 *   (off via `none`; `minimal` skips the phase) → `none`.
 *
 * Deliberately NOT mapped here: `hy4-flash` (the card documents only the off
 * switch, no application for `minimal`), `qwen3.8-max` / `qwen4-max`
 * ("minimal to max" — a distinct documented level, identity), and
 * `kimi-k3.1-pro` / `deepseek-v4-pro` (outside the effort contract).
 */

import { describe, expect, test } from "bun:test";
import { getSupportedThinkingLevels, normalizeContext } from "@earendil-works/pi-ai";
import { nanToModel } from "../src/fetch-models.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

type Json = Record<string, unknown>;

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;
const byId = new Map(NAN_GENERATED_MODELS.map((entry) => [entry.id, entry]));

function entryFor(id: string) {
	const entry = byId.get(id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return entry;
}

function modelFor(id: string) {
	return nanToModel(entryFor(id), SOURCE);
}

function capturingGateway() {
	let body: Json = {};
	const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
		body = JSON.parse(init!.body as string) as Json;
		const chunks = [
			'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
			'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
			"data: [DONE]\n\n",
		];
		return new Response(
			new ReadableStream({
				start(controller) {
					const encoder = new TextEncoder();
					for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
					controller.close();
				},
			}),
			{ status: 200, headers: { "content-type": "text/event-stream" } },
		);
	}) as unknown as typeof fetch;
	return { fetchImpl, lastBody: () => body };
}

/** One turn through the real provider; the requested level is `minimal`. */
async function runTurnAtMinimal(model: ReturnType<typeof modelFor>, gateway: { fetchImpl: typeof fetch }) {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const stream = provider.streamSimple(
		model,
		normalizeContext({
			systemPrompt: "You are a helper",
			messages: [{ role: "user", content: "hi" }] as never,
			tools: [],
		}),
		{ apiKey: "sk-test", fetch: gateway.fetchImpl, reasoning: "minimal" },
	);
	for await (const _event of stream) {
		// consume to completion
	}
}

/** `id → the wire value a `minimal` request must carry, per the card. */
const MINIMAL_APPLIED: ReadonlyArray<[string, string]> = [
	// "minimal is applied as low"
	["mimo-v2.6-flash", "low"],
	// the only documented application is the default `low`
	["hy4", "low"],
	// "minimal turns it off too"
	["qwen3.6", "none"],
	["gemma4", "none"],
	// same contract per the #99 verify
	["qwen4-35b-a3b", "none"],
];

describe("issue #101 follow-up — the pre-existing `minimal` gap folds on this unit", () => {
	test("every folded model sends the applied level, never the literal `minimal`", async () => {
		for (const [id, applied] of MINIMAL_APPLIED) {
			expect(getSupportedThinkingLevels(modelFor(id)), `${id} must offer minimal`).toContain("minimal");
			const gateway = capturingGateway();
			await runTurnAtMinimal(modelFor(id), gateway);
			expect(gateway.lastBody().reasoning_effort, `${id}@minimal`).toBe(applied);
		}
	});

	test("the mapping lives in the entry's own thinkingLevelMap (data, not prose)", () => {
		for (const [id, applied] of MINIMAL_APPLIED) {
			expect(entryFor(id).thinkingLevelMap?.minimal, `${id} map.minimal`).toBe(applied);
		}
	});

	test("`off` and the steering opt-ins are untouched by the fold", () => {
		const OFF: Record<string, string> = {
			"mimo-v2.6-flash": "none",
			hy4: "none",
			"qwen3.6": "none",
			gemma4: "none",
			"qwen4-35b-a3b": "none",
		};
		for (const [id, off] of Object.entries(OFF)) {
			expect(entryFor(id).thinkingLevelMap?.off, `${id} map.off`).toBe(off);
		}
		for (const [id] of MINIMAL_APPLIED) {
			const map = entryFor(id).thinkingLevelMap!;
			expect(map.xhigh, `${id} map.xhigh`).toBe("xhigh");
			expect(map.max, `${id} map.max`).toBe("max");
		}
	});

	test("models whose card keeps `minimal` distinct or documents nothing stay unmapped", () => {
		for (const id of [
			"qwen3.8-flash",
			"deepseek-v4-flash",
			"qwen3.8-max",
			"qwen4-max",
			"hy4-flash",
			"kimi-k3.1-pro",
			"deepseek-v4-pro",
		]) {
			expect(entryFor(id).thinkingLevelMap?.minimal, `${id} map.minimal must stay undefined`).toBeUndefined();
		}
	});

	test("no reasoning model loses a selectable level", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			if (!entry.reasoning) continue;
			expect(getSupportedThinkingLevels(nanToModel(entry, SOURCE)), entry.id).toContain("minimal");
		}
	});
});
