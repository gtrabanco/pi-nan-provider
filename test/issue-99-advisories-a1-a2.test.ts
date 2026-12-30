/**
 * EXTERNAL VERIFY advisories A1 + A2 of issue #99, folded.
 *
 * A1 — `minimal` was selectable but unmapped. pi-ai always lists `minimal` when
 * a model reasons (`getSupportedThinkingLevels` only filters `xhigh`/`max`), and
 * the request path resolves the wire value with the same map:
 *
 *   params.reasoning_effort = model.thinkingLevelMap?.[level] ?? level
 *
 * so a model whose card says the gateway APPLIES one level as another sent the
 * requested level verbatim, and the gateway translated it. The card is the
 * source of the mapping (https://nan.builders/docs/models, checked 2026-12-11):
 *
 * - `glm5.4`: `none`/`minimal` applied as `low` (always reasons);
 * - `gpt-6.1-terra`: `minimal` applied as `low` (`none` really turns it off);
 * - `gpt-6.1-sol`/`gpt-6-astra`: `none`/`minimal` applied as `low`;
 * - the Claude trio: `minimal` applied as `low`;
 * - `deepseek-v4-flash`, `qwen3.8-flash`: `minimal` is a distinct documented
 *   level ("minimal to max steer how much it reasons"), so it stays identity.
 *
 * The fold is limited to the seven models this unit catalogued. The same gap
 * exists on older entries (`mimo-v2.6-flash`, `hy4`) and on models where the
 * card says `minimal` turns reasoning OFF (`qwen3.6`, `gemma4`,
 * `qwen4-35b-a3b`); those are pre-existing surfaces with their own provenance,
 * so changing them here would exceed this unit and is left to a separate
 * decision.
 *
 * A2 — the `qwen4-max` note said the card's "131K" rounds to 131,072 while the
 * entry (and the gateway) carries 131,000. The note now states the applied
 * value.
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

/** One turn through the real provider; `reasoning` names the requested level. */
async function runTurn(model: ReturnType<typeof modelFor>, gateway: { fetchImpl: typeof fetch }, reasoning: "minimal") {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const stream = provider.streamSimple(
		model,
		normalizeContext({
			systemPrompt: "You are a helper",
			messages: [{ role: "user", content: "hi" }] as never,
			tools: [],
		}),
		{ apiKey: "sk-test", fetch: gateway.fetchImpl, reasoning },
	);
	for await (const _event of stream) {
		// consume to completion
	}
	return await stream.result();
}

/**
 * `minimal` → the level the gateway applies, per each card's reasoning row.
 * A `null` target means the card keeps `minimal` as its own level (identity).
 */
const MINIMAL_APPLIED: ReadonlyArray<[string, string]> = [
	// `none`/`minimal` are applied as `low`; it cannot stop reasoning.
	["glm5.4", "low"],
	// `minimal` applied as `low`; `none` really turns reasoning off.
	["gpt-6.1-terra", "low"],
	// `none`/`minimal` applied as `low`.
	["gpt-6.1-sol", "low"],
	["gpt-6-astra", "low"],
	// `minimal` applied as `low`, `xhigh` as `max`.
	["claude-haiku-5-5", "low"],
	["claude-sonnet-5-5", "low"],
	["claude-opus-5-5", "low"],
];

describe("issue #99 advisory A1 — `minimal` reaches the wire as the level the gateway applies", () => {
	test("every mapped model sends the applied level, never the literal `minimal`", async () => {
		for (const [id, applied] of MINIMAL_APPLIED) {
			expect(getSupportedThinkingLevels(modelFor(id)), `${id} must offer minimal`).toContain("minimal");
			const gateway = capturingGateway();
			await runTurn(modelFor(id), gateway, "minimal");
			expect(gateway.lastBody().reasoning_effort, `${id}@minimal`).toBe(applied);
		}
	});

	test("models whose card keeps `minimal` as a distinct level send it verbatim", async () => {
		for (const id of ["deepseek-v4-flash", "qwen3.8-flash"]) {
			const gateway = capturingGateway();
			await runTurn(modelFor(id), gateway, "minimal");
			expect(gateway.lastBody().reasoning_effort, `${id}@minimal`).toBe("minimal");
		}
	});

	test("the catalog records the mapping in the entry's own map (data, not prose)", () => {
		for (const [id, applied] of MINIMAL_APPLIED) {
			expect(entryFor(id).thinkingLevelMap?.minimal, `${id} map.minimal`).toBe(applied);
		}
		for (const id of ["deepseek-v4-flash", "qwen3.8-flash"]) {
			expect(entryFor(id).thinkingLevelMap?.minimal, `${id} keeps identity`).toBeUndefined();
		}
	});

	test("`off` is unchanged by the fold — the map still resolves the documented off value", () => {
		// Regression guard: adding `minimal` must not move `off`.
		const OFF: Record<string, string> = {
			"glm5.4": "low",
			"gpt-6.1-terra": "none",
			"gpt-6.1-sol": "low",
			"gpt-6-astra": "low",
			"claude-haiku-5-5": "none",
			"claude-sonnet-5-5": "none",
			"claude-opus-5-5": "none",
		};
		for (const [id, off] of Object.entries(OFF)) {
			expect(entryFor(id).thinkingLevelMap?.off, `${id} map.off`).toBe(off);
		}
	});

	test("no model loses a selectable level: every entry still exposes off…max", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			expect(getSupportedThinkingLevels(nanToModel(entry, SOURCE)), entry.id).toEqual([
				"off",
				"minimal",
				"low",
				"medium",
				"high",
				"xhigh",
				"max",
			]);
		}
	});
});

describe("issue #99 advisory A2 — the qwen4-max note states the applied value", () => {
	test("the note agrees with the entry instead of rounding 131,000 up to 131,072", () => {
		const entry = entryFor("qwen4-max");
		expect(entry.maxTokens).toBe(131_000);
		const note = (entry.notes ?? []).join(" ");
		expect(note).toContain("131,000");
		// The old sentence claimed the card's 131K "rounds to 131,072" while the
		// entry itself carries the gateway's 131,000 — the contradiction A2 named.
		expect(note).not.toContain("'131K' rounds to 131,072");
	});
});
