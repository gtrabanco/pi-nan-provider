/**
 * CONTRACT TESTS — pi-ai 1.8.0 behavior this package depends on (issue #56,
 * devDependencies 1.7.0 → 1.8.0). The version pins below were superseded by
 * issue #84 (devDependencies 1.8.0 → 1.9.0): the 1.8.0→1.9.0 tarball diff left
 * every runtime file this package consumes byte-identical, so the NaN-facing
 * behavior pins (retry invariants, overflow, mid-conversation transcript) still
 * hold on 1.9.0 and stay here; only the version pins moved to
 * `test/pi-ai-1-9-0-contract.test.ts`.
 *
 * The 1.8.0 type surface moved nothing this package imports: pi-ai's
 * `compat.d.ts`, `api/openai-completions.d.ts` and `index.d.ts` are
 * byte-identical to 1.7.0, `compat.js`/`index.js`/`models.js`/
 * `api/simple-options.js`/`utils/transcript.js` are byte-identical, and the
 * openai-completions wire changed only in how streamed `reasoning_details`
 * deltas are parsed (OpenRouter/Bifrost). What is pinned here is the part that
 * changes what this package observes:
 *
 *  1. ~~The verified baseline really is 1.8.0~~ — superseded by #84: the
 *     version pins now live in `test/pi-ai-1-9-0-contract.test.ts`.
 *  2. NaN's gateway drops become retryable: `upstream_error: upstream SSE
 *     stream failed` (#12605) on LiteLLM, and `provider stopped with:
 *     malformed_response` (#12622). The deterministic NaN 400 stays
 *     non-retryable and issue #2's truncated-stream error stays retryable.
 *     `^throttling error:` is a Bedrock prefix, not a NaN signal.
 *  3. The overflow classifier keeps NaN's behavior: the opaque 400 is not an
 *     overflow, and 1.8.0's new OpenCode Go byte-limit pattern
 *     (`decoded body exceeds N bytes`) does not capture a NaN message.
 *  4. `supportsMidConvoSystemMessages` is now ADOPTED (issue #58 applied on
 *     top of #56 §4, which was gated on the maintainer-approved live probe):
 *     the catalog declares it on every chat entry — `true` for the ten probed
 *     ids, `false` for `deepseek-v4-pro` (upstream #12658) and for
 *     `hy4`/`hy4-flash` (never probed). What is pinned HERE is the pi-ai
 *     contract behind that: with the flag a mid-conversation system message is
 *     kept in place, without it the transcript is collapsed into the head. The
 *     flag itself is not new in 1.8.0; only its value moved, inside pi-ai's own
 *     `providers/data/deepseek.json`. The catalog's declarations, the
 *     read-time kill-switch and the 400 repair guard are pinned by
 *     `test/issue-58-mid-convo-system.test.ts`.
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

/** Lexicographic semver compare on the leading `x.y.z` triple. */
function compare(a: string, b: string): number {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0);
	return 0;
}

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

describe("pi-ai 1.8.0 contract — the pinned runtime was the verified baseline (#84)", () => {
	// Superseded by #84: the version pins moved to
	// `test/pi-ai-1-9-0-contract.test.ts`. The 1.8.0→1.9.0 diff left every
	// runtime file byte-identical, so this suite keeps its NaN-facing pins and
	// the version assertion is the new suite's job.
	test("PI_AI_VERSION is at least 1.9.0 (the 1.8.0 baseline was superseded by #84)", () => {
		expect(compare(PI_AI_VERSION, "1.9.0") >= 0).toBe(true);
	});

	test("pi-coding-agent VERSION is at least 1.9.0", () => {
		expect(compare(PI_CODING_AGENT_VERSION, "1.9.0") >= 0).toBe(true);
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

describe("pi-ai 1.8.0 contract — supportsMidConvoSystemMessages is declared per model (#58 §4)", () => {
	test("every catalog entry declares it, and the OFF set is exactly the three exceptions plus the seven unmeasured December models", () => {
		const off = new Set([
			"deepseek-v4-pro",
			"hy4",
			"hy4-flash",
			// Issue #99: never probed, so they keep the pre-adoption collapse.
			"glm5.4",
			"gpt-6.1-terra",
			"gpt-6.1-sol",
			"gpt-6-astra",
			"claude-haiku-5-5",
			"claude-sonnet-5-5",
			"claude-opus-5-5",
		]);
		for (const entry of NAN_GENERATED_MODELS) {
			const declared = (entry.compat ?? {}).supportsMidConvoSystemMessages;
			expect(typeof declared, entry.id).toBe("boolean");
			expect(declared, entry.id).toBe(!off.has(entry.id));
		}
	});

	test("without the flag a mid-conversation system message is collapsed into the head", async () => {
		const model = modelFor("qwen3.6");
		const unflagged: Model<"openai-completions"> = {
			...model,
			compat: { ...model.compat, supportsMidConvoSystemMessages: false },
		};
		const messages = await runWithMidConversationSystemMessage(unflagged);
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(1);
		expect(messages[0]!.role).toBe("system");
		expect(String(messages[0]!.content)).toContain("You are a NaN helper");
		expect(String(messages[0]!.content)).toContain("Tools changed.");
	});

	test("with the catalog flag the same transcript keeps the system message in place", async () => {
		const messages = await runWithMidConversationSystemMessage(modelFor("qwen3.6"));
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(2);
		expect(String(system[0]!.content)).toContain("You are a NaN helper");
		expect(String(system[0]!.content)).not.toContain("Tools changed.");
		expect(String(system[1]!.content)).toContain("Tools changed.");
	});
});
