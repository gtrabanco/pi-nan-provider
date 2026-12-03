/**
 * CONTRACT TESTS — pi-ai 1.8.0 behavior this package depends on (issue #56,
 * devDependencies 1.7.0 → 1.8.0).
 *
 * The 1.8.0 type surface moved nothing this package imports: pi-ai's
 * `compat.d.ts`, `api/openai-completions.d.ts` and `index.d.ts` are
 * byte-identical to 1.7.0, `compat.js`/`index.js`/`models.js`/
 * `api/simple-options.js`/`utils/transcript.js` are byte-identical, and the
 * openai-completions wire changed only in how streamed `reasoning_details`
 * deltas are parsed (OpenRouter/Bifrost). What is pinned here is the part that
 * changes what this package observes:
 *
 *  1. The verified baseline really is 1.8.0 (`PI_AI_VERSION`, and the
 *     pi-coding-agent `VERSION` that carries attribution).
 *  2. NaN's gateway drops become retryable: `upstream_error: upstream SSE
 *     stream failed` (#12605) on LiteLLM, and `provider stopped with:
 *     malformed_response` (#12622). The deterministic NaN 400 stays
 *     non-retryable and issue #2's truncated-stream error stays retryable.
 *     `^throttling error:` is a Bedrock prefix, not a NaN signal.
 *  3. The overflow classifier keeps NaN's behavior: the opaque 400 is not an
 *     overflow, and 1.8.0's new OpenCode Go byte-limit pattern
 *     (`decoded body exceeds N bytes`) does not capture a NaN message.
 *  4. `supportsMidConvoSystemMessages` is NOT adopted (issue #56 §4 is gated on
 *     a live probe the maintainer must approve): no catalog entry declares it,
 *     so a mid-conversation system message is collapsed into the head exactly
 *     as on 1.7.0 — while the same model with the flag set keeps it in place.
 *     The flag itself is not new in 1.8.0; only its value moved, inside pi-ai's
 *     own `providers/data/deepseek.json`.
 *
 * Wire-level, no network: fetch is injected.
 */

import { describe, expect, test } from "bun:test";
import {
	normalizeContext,
	PI_AI_VERSION,
	type AssistantMessage,
	type Model,
} from "@earendil-works/pi-ai";
import { VERSION as PI_CODING_AGENT_VERSION } from "@earendil-works/pi-coding-agent";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";
import { toModel } from "../src/fetch-models.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";

type Json = Record<string, unknown>;

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

function modelFor(id: string): Model<"openai-completions"> {
	const entry = NAN_GENERATED_MODELS.find((e) => e.id === id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return toModel(entry, SOURCE);
}

/** Mock NaN gateway: captures the request body and replays one short answer. */
function capturingGateway() {
	let body: Json = {};
	const chunks = [
		'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
		'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":20,"total_tokens":30}}\n\n',
		"data: [DONE]\n\n",
	];
	const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
		body = JSON.parse(init!.body as string) as Json;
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

interface CapturedMessage {
	role: string;
	content: unknown;
}

/** Drive one turn whose transcript carries a system message after the head. */
async function runWithMidConversationSystemMessage(
	model: Model<"openai-completions">,
): Promise<CapturedMessage[]> {
	const gateway = capturingGateway();
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const context = normalizeContext({
		systemPrompt: "You are a NaN helper",
		messages: [
			{ role: "user", content: [{ type: "text", text: "hi" }], timestamp: 1 },
			{ role: "system", content: [{ type: "text", text: "Tools changed." }], timestamp: 2 },
			{ role: "user", content: [{ type: "text", text: "again" }], timestamp: 3 },
		] as never,
	});
	const stream = provider.stream(model, context, { apiKey: "sk-test", fetch: gateway.fetchImpl });
	for await (const _event of stream) {
		// consume to completion
	}
	await stream.result();
	return gateway.lastBody().messages as CapturedMessage[];
}

function failedAssistant(message: string): Parameters<typeof isRetryableAssistantError>[0] {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: "qwen3.6",
		content: [{ type: "text", text: "" }],
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "error",
		errorMessage: message,
		timestamp: 0,
	} as unknown as Parameters<typeof isRetryableAssistantError>[0];
}

describe("pi-ai 1.8.0 contract — the pinned runtime is the verified baseline", () => {
	test("PI_AI_VERSION is 1.8.0", () => {
		expect(PI_AI_VERSION).toBe("1.8.0");
	});

	test("pi-coding-agent VERSION is 1.8.0", () => {
		expect(PI_CODING_AGENT_VERSION.startsWith("1.8.0")).toBe(true);
	});
});

describe("pi-ai 1.8.0 contract — NaN's gateway drops are retryable (#12605, #12622)", () => {
	const newlyRetryable = [
		"upstream_error: upstream SSE stream failed",
		"provider stopped with: malformed_response",
	];

	for (const message of newlyRetryable) {
		test(`"${message}" is retryable`, () => {
			expect(isRetryableAssistantError(failedAssistant(message))).toBe(true);
		});
	}

	test("^throttling error: stays a Bedrock prefix, not a NaN signal", () => {
		// The pattern is anchored, so only a message that STARTS with it is
		// covered — a NaN error that merely mentions throttling is not.
		expect(isRetryableAssistantError(failedAssistant("throttling error: Rate exceeded"))).toBe(true);
		expect(isRetryableAssistantError(failedAssistant("Invalid request: throttling error: Rate exceeded"))).toBe(false);
	});

	test("the deterministic NaN 400 stays non-retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("NaN's truncated-stream error stays retryable (issue #2)", () => {
		expect(isRetryableAssistantError(failedAssistant("Stream ended without finish_reason"))).toBe(true);
	});
});

describe("pi-ai 1.8.0 contract — the overflow classifier keeps NaN's behavior", () => {
	test("NaN's opaque 400 is not an overflow", () => {
		expect(isContextOverflow(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("OpenCode Go's byte-limit pattern does not capture a NaN message", () => {
		// Pinned so a future upstream pattern cannot silently reclassify NaN's
		// generic 400 as overflow: the message carries no byte-limit wording.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});
});

describe("pi-ai 1.8.0 contract — supportsMidConvoSystemMessages is not adopted (#56 §4)", () => {
	test("no catalog entry declares the flag", () => {
		for (const entry of NAN_GENERATED_MODELS) {
			expect(entry.compat ?? {}).not.toHaveProperty("supportsMidConvoSystemMessages");
		}
	});

	test("without the flag a mid-conversation system message is collapsed into the head", async () => {
		const messages = await runWithMidConversationSystemMessage(modelFor("qwen3.6"));
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(1);
		expect(messages[0]!.role).toBe("system");
		expect(String(messages[0]!.content)).toContain("You are a NaN helper");
		expect(String(messages[0]!.content)).toContain("Tools changed.");
	});

	test("with the flag set the same transcript keeps the system message in place", async () => {
		const model = modelFor("qwen3.6");
		const flagged: Model<"openai-completions"> = {
			...model,
			compat: { ...model.compat, supportsMidConvoSystemMessages: true },
		};
		const messages = await runWithMidConversationSystemMessage(flagged);
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(2);
		expect(String(system[0]!.content)).toContain("You are a NaN helper");
		expect(String(system[0]!.content)).not.toContain("Tools changed.");
		expect(String(system[1]!.content)).toContain("Tools changed.");
	});
});
