/**
 * Issue #112 — `/v1/responses` reasoning items lose `status` before replay.
 *
 * NaN emits `type: "reasoning"` items with `status: "completed"` and rejects
 * that field when a client replays the item inside `input`
 * (`400 Unknown parameter: 'input[N].status'`). pi-ai stores the item in the
 * thinking block's signature and resends it verbatim, so every multi-turn
 * session on a `-responses` twin with reasoning on wedges on the second turn.
 *
 * The reproducer is the issue's isolation table (2026-12-15):
 * - full item (status + encrypted_content) → 400;
 * - without status (with encrypted_content) → 200;
 * - without encrypted_content (with status) → 400;
 * - without either → 200;
 * - `status: "completed"` on `message` / `function_call` → 200.
 *
 * No network: the suite runs under bunfig's network guard and the payloads are
 * the exact shapes pi-ai's `openai-responses` emits/replays.
 */

import { describe, expect, test } from "bun:test";
import { sanitizeOpenAICompatPayload } from "pi-provider-core";
import { wrapApiForStrictSanitization } from "../src/provider-factory.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

type Json = Record<string, unknown>;

const SUMMARY = [{ type: "summary_text", text: "checking the request shape" }];

function reasoningItem(extra: Json = {}): Json {
	return {
		type: "reasoning",
		id: "rs_pi_1",
		status: "completed",
		encrypted_content: "gAAAAAB-reasoning-ciphertext",
		summary: SUMMARY,
		...extra,
	};
}

function inputItemMessage(): Json {
	return {
		type: "message",
		role: "assistant",
		content: [{ type: "output_text", text: "done", annotations: [] }],
		status: "completed",
		id: "msg_pi_0",
	};
}

function inputItemFunctionCall(): Json {
	return {
		type: "function_call",
		id: "fc_pi_0",
		call_id: "call_read_1",
		name: "read",
		arguments: '{"path":"README.md"}',
		status: "completed",
	};
}

function responsesPayload(input: unknown[]): Json {
	return {
		model: "gpt-6.1-sol-responses",
		input,
		stream: true,
		store: false,
		tools: [{ type: "function", name: "read", parameters: { type: "object" } }],
		reasoning: { effort: "medium", summary: "auto" },
		include: ["reasoning.encrypted_content"],
	};
}

describe("issue #112 — responses reasoning item status is stripped before replay", () => {
	test("sanitizer removes status from a reasoning input item and keeps every other field", () => {
		const originalInput = [reasoningItem(), inputItemMessage(), inputItemFunctionCall()];
		const payload = responsesPayload(originalInput);

		const out = sanitizeOpenAICompatPayload(payload) as Json;
		const outInput = out.input as Json[];
		const reasoning = outInput[0]!;

		expect(outInput).toHaveLength(3);
		expect("status" in reasoning).toBe(false);
		expect(reasoning).toEqual({
			type: "reasoning",
			id: "rs_pi_1",
			encrypted_content: "gAAAAAB-reasoning-ciphertext",
			summary: SUMMARY,
		});
		// Top-level responses fields and the other item types stay byte-identical.
		expect(out.model).toBe("gpt-6.1-sol-responses");
		expect(out.store).toBe(false);
		expect(out.tools).toEqual(payload.tools);
		expect(out.reasoning).toEqual(payload.reasoning);
		expect(outInput[1]).toEqual(inputItemMessage());
		expect(outInput[2]).toEqual(inputItemFunctionCall());
		// The caller's payload is not mutated in place.
		expect((originalInput[0] as Json).status).toBe("completed");
		expect((payload.input as Json[])[0]!.status).toBe("completed");
	});

	test("strips every reasoning item with status, leaves a status-less reasoning item unchanged", () => {
		const withoutStatus: Json = {
			type: "reasoning",
			id: "rs_pi_2",
			encrypted_content: "gAAAAAB-other",
			summary: SUMMARY,
		};
		const payload = {
			model: "gpt-6.1-terra-responses",
			input: [
				reasoningItem({ status: "completed" }),
				withoutStatus,
				reasoningItem({ id: "rs_pi_3", status: "incomplete" }),
			],
		};

		const out = sanitizeOpenAICompatPayload(payload) as Json;
		const items = out.input as Json[];
		expect("status" in items[0]!).toBe(false);
		expect(items[1]).toEqual(withoutStatus);
		expect("status" in items[2]!).toBe(false);
		expect(items[2]!.id).toBe("rs_pi_3");
		expect(items[2]!.encrypted_content).toBe("gAAAAAB-reasoning-ciphertext");
	});

	test("does not remove status from message or function_call input items", () => {
		const payload = responsesPayload([inputItemMessage(), inputItemFunctionCall()]);
		const out = sanitizeOpenAICompatPayload(payload) as Json;

		expect(out).toBe(payload);
		const items = out.input as Json[];
		expect(items[0]!.status).toBe("completed");
		expect(items[1]!.status).toBe("completed");
	});

	test("returns responses payloads without a strip target unchanged (no input, non-array input, odd items)", () => {
		const noInput = { model: "glm5.4-responses", store: false };
		expect(sanitizeOpenAICompatPayload(noInput)).toBe(noInput);

		const stringInput = { model: "glm5.4-responses", input: "plain text" };
		expect(sanitizeOpenAICompatPayload(stringInput)).toBe(stringInput);

		const oddItems = { model: "glm5.4-responses", input: [null, "text", 1, { type: "reasoning" }] };
		const out = sanitizeOpenAICompatPayload(oddItems) as Json;
		expect(out).toBe(oddItems);
		expect(out.input).toEqual([null, "text", 1, { type: "reasoning" }]);
	});

	test("the wrapped responses api strips status before the caller's onPayload sees it", async () => {
		const original = responsesPayload([reasoningItem(), inputItemMessage()]);
		let seenByUser: Json | undefined;
		const userOnPayload = async (payload: unknown): Promise<undefined> => {
			seenByUser = payload as Json;
			return undefined;
		};
		const api = {
			stream: async (
				_m: unknown,
				_c: unknown,
				options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> },
			) => {
				await options.onPayload?.(original, { id: "gpt-6.1-sol-responses", api: "openai-responses" });
				return undefined;
			},
			streamSimple: async () => {
				throw new Error("not used");
			},
		} as never;

		await wrapApiForStrictSanitization(api).stream(
			{ id: "gpt-6.1-sol-responses", api: "openai-responses" } as never,
			{} as never,
			{ onPayload: userOnPayload } as never,
		);

		expect(seenByUser).toBeDefined();
		const items = seenByUser!.input as Json[];
		expect("status" in items[0]!).toBe(false);
		expect(items[0]!.encrypted_content).toBe("gAAAAAB-reasoning-ciphertext");
		expect(items[1]!.status).toBe("completed");
	});

	test("the chat-completions messages path keeps its previous behavior", () => {
		const payload: Json = {
			model: "qwen3.6",
			store: false,
			stream_options: { include_usage: true },
			max_completion_tokens: 123,
			messages: [{ role: "user", content: "hi" }],
		};
		const out = sanitizeOpenAICompatPayload(payload) as Json;
		expect("store" in out).toBe(false);
		expect("stream_options" in out).toBe(false);
		expect("max_completion_tokens" in out).toBe(false);
		expect(out.max_tokens).toBe(123);
		expect(out.messages).toEqual([{ role: "user", content: "hi" }]);
	});
});
