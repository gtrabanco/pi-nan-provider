/**
 * Issue #89 — minted tool-call ids must not collide with gateway-planted ids.
 *
 * `fallbackToolCallId` derives `call_<name>_<messageIndex>_<callIndex>`, and
 * that algorithm is public in the repo. A gateway can therefore plant a real
 * id in the history that equals the future mint of a later empty-id call;
 * `reconcileToolCalls` only tracked ids of the current message, so the
 * duplicate passed silently (schema-valid, ambiguous result↔call binding).
 *
 * Corpus written BEFORE the implementation (audit run-1 / issue #89 §Tareas).
 * The issue's frozen reproducer: planted id in messages[2], empty `read` call
 * in messages[6]. Every transport is offline: this module is pure, no fetch.
 */

import { describe, expect, test } from "bun:test";
import { sanitizeOpenAICompatPayload } from "../src/openai-compat-sanitizer.ts";

/** #52's wire invariant, mirrored here so the collision transcript satisfies it too. */
function assertNoEmptyToolIds(messages: unknown[]): void {
	const callIds: string[] = [];
	const resultIds: string[] = [];
	for (const message of messages) {
		if (typeof message !== "object" || message === null) continue;
		const m = message as Record<string, unknown>;
		if (Array.isArray(m.tool_calls)) {
			for (const tc of m.tool_calls as Array<Record<string, unknown>>) {
				if (typeof tc.id === "string") callIds.push(tc.id);
			}
		}
		if (m.role === "tool" && typeof m.tool_call_id === "string") resultIds.push(m.tool_call_id);
	}
	for (const id of callIds) expect(id.length).toBeGreaterThan(0);
	for (const id of resultIds) {
		expect(id.length).toBeGreaterThan(0);
		expect(callIds).toContain(id);
	}
	expect(new Set(callIds).size).toBe(callIds.length);
}

/**
 * The issue's frozen reproducer: a planted real id at messages[2] (two calls so
 * its results align positionally) and an empty-id `read` call at messages[6],
 * whose mint would be `call_read_6_0` — the planted id.
 */
function plantedCollisionTranscript(): Array<Record<string, unknown>> {
	return [
		{ role: "system", content: "s" },
		{ role: "user", content: "u1" },
		{
			role: "assistant",
			content: null,
			tool_calls: [
				{ id: "call_read_6_0", type: "function", function: { name: "read", arguments: "{}" } },
				{ id: "call_ping_9", type: "function", function: { name: "ping", arguments: "{}" } },
			],
		},
		{ role: "tool", tool_call_id: "call_read_6_0", content: "planted result" },
		{ role: "tool", tool_call_id: "call_ping_9", content: "planted result 2" },
		{ role: "user", content: "u2" },
		{
			role: "assistant",
			content: [{ type: "toolCall", id: "", name: "read", arguments: "{}" }],
		},
		{ role: "tool", tool_call_id: "", content: "the phantom's real result" },
	];
}

function callIdsOf(messages: unknown[]): string[] {
	return messages.flatMap((m) => {
		const msg = m as Record<string, unknown>;
		return Array.isArray(msg.tool_calls)
			? (msg.tool_calls as Array<Record<string, unknown>>).map((tc) => String(tc.id))
			: [];
	});
}

function resultIdsOf(messages: unknown[]): string[] {
	return messages
		.filter((m) => (m as Record<string, unknown>).role === "tool")
		.map((m) => String((m as Record<string, unknown>).tool_call_id));
}

describe("issue #89 — planted-id collision in the sanitizer", () => {
	test("the planted-collision transcript yields distinct wire ids with every result bound", () => {
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages: plantedCollisionTranscript() }) as {
			messages: Array<Record<string, unknown>>;
		};
		const messages = out.messages;
		const callIds = callIdsOf(messages);

		expect(callIds.length).toBe(3);
		expect(new Set(callIds).size).toBe(callIds.length); // the defect: this is 2 today
		assertNoEmptyToolIds(messages);
		// every result still names a call that exists on the wire
		for (const resultId of resultIdsOf(messages)) expect(callIds).toContain(resultId);
	});

	test("the disambiguated call keeps ITS OWN result, not the planted call's", () => {
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages: plantedCollisionTranscript() }) as {
			messages: Array<Record<string, unknown>>;
		};
		const messages = out.messages;
		const phantomCall = callIdsOf(messages).at(-1)!;
		const answering = messages
			.filter((m) => m.role === "tool")
			.find((m) => m.tool_call_id === phantomCall) as Record<string, unknown> | undefined;

		expect(answering).toBeDefined();
		expect(String(answering!.content)).toBe("the phantom's real result");
	});

	test("the disambiguator is deterministic and append-stable across replays", () => {
		const run = () =>
			JSON.stringify(
				sanitizeOpenAICompatPayload({ model: "qwen3.6", messages: plantedCollisionTranscript() }),
			);
		const first = run();
		for (let i = 0; i < 5; i++) expect(run()).toBe(first);
	});

	test("a mint colliding with a LATER planted id also resolves (order-free collection)", () => {
		const messages = [
			{ role: "user", content: "u1" },
			// empty-id call at index 1 → mint call_read_1_0
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "read", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "", content: "r1" },
			// planted id equal to that mint, later in the history
			{ role: "assistant", content: null, tool_calls: [{ id: "call_read_1_0", type: "function", function: { name: "read", arguments: "{}" } }] },
			{ role: "tool", tool_call_id: "call_read_1_0", content: "planted" },
		];
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }) as {
			messages: Array<Record<string, unknown>>;
		};
		const callIds = callIdsOf(out.messages);
		expect(new Set(callIds).size).toBe(callIds.length);
		assertNoEmptyToolIds(out.messages);
		// the planted id itself is untouched (real ids are never rewritten, #52)
		expect(callIds).toContain("call_read_1_0");
	});

	test("two phantoms of the same shape get distinct mints and each keeps its result", () => {
		const messages = [
			{ role: "user", content: "u1" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "read", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "", content: "first" },
			{ role: "user", content: "u2" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "read", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "", content: "second" },
		];
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }) as {
			messages: Array<Record<string, unknown>>;
		};
		const messages2 = out.messages;
		const ids = callIdsOf(messages2);
		expect(new Set(ids).size).toBe(ids.length);
		const results = resultIdsOf(messages2);
		expect(new Set(results).size).toBe(results.length);
		for (const id of results) expect(ids).toContain(id);
		const contents = results.map(
			(id) => String(messages2.find((m) => m.role === "tool" && m.tool_call_id === id)!.content),
		);
		expect(contents.sort()).toEqual(["first", "second"]);
	});

	test("a clean transcript is untouched by the collector (no collision, no rename)", () => {
		const messages = [
			{ role: "user", content: "u1" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "read", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "", content: "ok" },
		];
		const before = JSON.stringify(sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }));
		// sanity: the clean mint is still the position-derived id
		const out = JSON.parse(before) as { messages: Array<Record<string, unknown>> };
		expect(callIdsOf(out.messages)).toEqual(["call_read_1_0"]);
	});
});

// Issue #89 receipt advisory 1 (owner S9 "2", 2026-12-10): the gateway answers
// the phantom call with a REAL id another call already announced — the empty-id
// call adopts it and the wire carries a duplicate. The repair is call-side only:
// the real tool_call_id is never rewritten (the #52 frozen contract).
describe("issue #89 — result-echoed real id on the phantom's result", () => {
	/** The receipt's reproducer: the echo lands on a phantom at message index 3. */
	const echoTranscript = () => [
		{ role: "user", content: "u1" },
		{
			role: "assistant",
			content: null,
			tool_calls: [{ id: "call_read_1_0", type: "function", function: { name: "read", arguments: "{}" } }],
		},
		{ role: "tool", tool_call_id: "call_read_1_0", content: "announced call's result" },
		{ role: "assistant", content: [{ type: "toolCall", id: "", name: "write", arguments: "{}" }] },
		{ role: "tool", tool_call_id: "call_read_1_0", content: "echoed-real" },
	];

	test("the adopted id folds to the smallest free suffix; the result id is never rewritten", () => {
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages: echoTranscript() }) as {
			messages: Array<Record<string, unknown>>;
		};
		const messages = out.messages;
		const callIds = callIdsOf(messages);
		// the phantom (message 3) folds instead of adopting the announced id:
		// the ladder derives from the ADOPTED id, not the position mint
		expect(callIds).toEqual(["call_read_1_0", "call_read_1_0-2"]);
		// the real tool_call_id survives verbatim (the #52 frozen contract)…
		expect(resultIdsOf(messages)).toEqual(["call_read_1_0", "call_read_1_0"]);
		assertNoEmptyToolIds(messages);
		// …and now names the announced call that owns it on the wire
		expect(callIds).toContain("call_read_1_0");
	});

	test("replay stays byte-identical (derived from the id alone)", () => {
		const run = () => JSON.stringify(sanitizeOpenAICompatPayload({ model: "qwen3.6", messages: echoTranscript() }));
		const first = run();
		for (let i = 0; i < 5; i++) expect(run()).toBe(first);
	});

	test("an adopted id colliding with an EARLIER MINT also folds (shared ladder)", () => {
		// the echo is call_ping_1_0, an id the mint at index 1 already took; the
		// adopting call at index 4 folds with the same ladder a mint would
		const messages = [
			{ role: "user", content: "u1" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "ping", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "", content: "mint's result" }, // mints call_ping_1_0
			{ role: "user", content: "u2" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "ping", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "call_ping_1_0", content: "echoed-real" }, // echoes the MINT
		];
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }) as {
			messages: Array<Record<string, unknown>>;
		};
		const callIds = callIdsOf(out.messages);
		// the transcript-wide seed already carries the echo result id, so the
		// MINT folds to -2 and the adoption keeps the echoed id (walk order)
		expect(callIds).toEqual(["call_ping_1_0-2", "call_ping_1_0"]);
		assertNoEmptyToolIds(out.messages);
	});

	test("an id first announced AFTER the call does not block adoption (walk-order scoping)", () => {
		const messages = [
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "write", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "call_read_9_0", content: "echoed" },
			// the same id is announced as a REAL call only afterwards
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "call_read_9_0", type: "function", function: { name: "read", arguments: "{}" } }],
			},
			{ role: "tool", tool_call_id: "call_read_9_0", content: "announced later" },
		];
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }) as {
			messages: Array<Record<string, unknown>>;
		};
		const callIds = callIdsOf(out.messages);
		// adoption keeps the echoed id: at walk time nothing had announced it
		expect(callIds).toEqual(["call_read_9_0", "call_read_9_0"]);
		// …and the results still name a call that exists on the wire
		for (const resultId of resultIdsOf(out.messages)) expect(callIds).toContain(resultId);
	});

	test("two echoes of the same announced id fold to distinct rungs (-2, -3)", () => {
		const messages = [
			{ role: "user", content: "u1" },
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "call_read_1_0", type: "function", function: { name: "read", arguments: "{}" } }],
			},
			{ role: "tool", tool_call_id: "call_read_1_0", content: "announced" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "write", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "call_read_1_0", content: "first echo" },
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "write", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "call_read_1_0", content: "second echo" },
		];
		const out = sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }) as {
			messages: Array<Record<string, unknown>>;
		};
		const callIds = callIdsOf(out.messages);
		expect(callIds).toEqual(["call_read_1_0", "call_read_1_0-2", "call_read_1_0-3"]);
		assertNoEmptyToolIds(out.messages);
	});

	test("a self-consistent echo (no earlier announcement) stays byte-identical", () => {
		// the gateway echoes an id nobody announced: the pair is consistent, adoption
		// must not rename anything (this is the #52 result-derived branch, unchanged)
		const messages = [
			{ role: "assistant", content: [{ type: "toolCall", id: "", name: "write", arguments: "{}" }] },
			{ role: "tool", tool_call_id: "call_echo_9", content: "echoed" },
		];
		const before = JSON.stringify(sanitizeOpenAICompatPayload({ model: "qwen3.6", messages }));
		const out = JSON.parse(before) as { messages: Array<Record<string, unknown>> };
		expect(callIdsOf(out.messages)).toEqual(["call_echo_9"]);
		expect(resultIdsOf(out.messages)).toEqual(["call_echo_9"]);
	});
});
