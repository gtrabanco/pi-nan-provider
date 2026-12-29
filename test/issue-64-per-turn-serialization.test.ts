/**
 * ACCEPTANCE TESTS — issue #64
 * "perf(stream): remove the per-turn serialization tax — lazy payload
 * fingerprint, one shared serialization, lazy token estimate, capture-hook
 * early exit".
 *
 * https://github.com/gtrabanco/pi-nan-provider/issues/64
 *
 * Frozen-failure corpus for docs/fix/issue-64-per-turn-serialization/SPEC.md
 * (O1–O6). Every case below reproduces RED on the base commit:
 *   - cache-anomaly serialized + hashed the payload on every logical request,
 *   - `readRequestParams` allocated a `TextEncoder` per turn,
 *   - the issue #3 classifier serialized the context on every stream call and
 *     the mid-convo guard serialized it a second time on the error path,
 *   - the attempt tap and the anomaly capture re-read every chunk even after
 *     the fields they record were complete.
 *
 * The reasoning-only guard must keep scanning every chunk (S13): the last group
 * pins a marker that arrives long after the fields the other two taps capture.
 */

import { describe, expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { isContextOverflow } from "@earendil-works/pi-ai";
import type { AssistantMessage, AssistantMessageEventStream, ProviderStreams } from "@earendil-works/pi-ai";

import {
	CACHE_ANOMALY_KIND,
	withCacheAnomalyCapture,
	type CacheAnomalyRecord,
	type CacheAnomalySink,
} from "pi-provider-core";
import { withHttpAttemptCapture, type HttpAttemptEntry, type HttpAttemptSink } from "pi-provider-core";
import { estimateRequestTokens, genericBadRequest, withContextOverflowClassification } from "pi-provider-core";
import {
	withMidConvoSystemGuard,
	type MidConvoCollapseRecord,
	type MidConvoCollapseSink,
} from "../src/mid-convo-system.ts";
import { withReasoningOnlyStreamGuard } from "pi-provider-core";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const GENERIC_BAD_REQUEST = genericBadRequest() as string;
const NOW = new Date("2026-12-07T10:00:00.000Z");
const WINDOW = 262_144;
const GENERIC_400 = `400: {"message":"${GENERIC_BAD_REQUEST}","type":"invalid_request_error"}`;

function message(overrides: Partial<AssistantMessage> = {}): AssistantMessage {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: "qwen3.6",
		responseId: "chatcmpl-1",
		content: [{ type: "text", text: "answer" }],
		usage: {
			input: 10,
			output: 2,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 12,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: NOW.getTime(),
		...overrides,
	} as AssistantMessage;
}

function eventStream(message: AssistantMessage): AssistantMessageEventStream {
	return {
		[Symbol.asyncIterator]: async function* () {
			yield { type: "done" as const, reason: message.stopReason, message };
		},
		result: async () => message,
	} as unknown as AssistantMessageEventStream;
}

function errorStream(message: AssistantMessage): AssistantMessageEventStream {
	return {
		[Symbol.asyncIterator]: async function* () {
			yield { type: "error" as const, reason: "error" as const, error: message };
		},
		result: async () => message,
	} as unknown as AssistantMessageEventStream;
}

async function drain(stream: AssistantMessageEventStream): Promise<void> {
	for await (const _event of stream) {
		// consume
	}
}

/** Read counter for a chunk property: the taps must stop reading after capture. */
interface ChunkReads {
	id: number;
	created: number;
	choices: number;
	error: number;
}

function countedChunk(
	fields: { id?: string; created?: number; finishReason?: string; error?: unknown },
	reads: ChunkReads,
): Record<string, unknown> {
	return {
		get id() {
			reads.id += 1;
			return fields.id;
		},
		get created() {
			reads.created += 1;
			return fields.created;
		},
		get choices() {
			reads.choices += 1;
			return fields.finishReason === undefined ? [] : [{ finish_reason: fields.finishReason }];
		},
		get error() {
			reads.error += 1;
			return fields.error;
		},
	};
}

function freshReads(): ChunkReads {
	return { id: 0, created: 0, choices: 0, error: 0 };
}

const sha = (value: unknown): string =>
	createHash("sha256")
		.update(JSON.stringify(value) ?? "")
		.digest("hex");

// ── 1. cache-anomaly: lazy payload fingerprint (S4, S10) ──────────────────

describe("issue #64 — cache-anomaly hashes only on the duplicate signature (O1)", () => {
	/**
	 * Payload whose serialization is observable: every `JSON.stringify` of the
	 * request walks into `toJSON`, so a counter proves the module never
	 * stringified it.
	 */
	function countedPayload(serializations: { count: number }, body: Record<string, unknown> = {}) {
		return {
			model: "qwen3.6",
			messages: [{ role: "user", content: "hello" }],
			...body,
			toJSON() {
				serializations.count += 1;
				return { model: "qwen3.6", messages: [{ role: "user", content: "hello" }], ...body };
			},
		};
	}

	interface ScriptedTurn {
		id: string;
		created: number;
		cfRay: string;
		payload: unknown;
	}

	function scriptedApi(turns: ScriptedTurn[]): ProviderStreams {
		let index = 0;
		const run = (options: Record<string, unknown> | undefined) => {
			const turn = turns[index++]!;
			const onResponse = options?.onResponse as ((r: unknown, m: unknown) => unknown) | undefined;
			const onPayload = options?.onPayload as ((p: unknown, m: unknown) => unknown) | undefined;
			const onEvent = options?.onProviderStreamEvent as ((c: unknown, m: unknown) => unknown) | undefined;
			onPayload?.(turn.payload, { id: "qwen3.6" });
			onResponse?.({ status: 200, headers: { "cf-ray": turn.cfRay } }, { id: "qwen3.6" });
			onEvent?.({ id: turn.id, created: turn.created, choices: [{ delta: {} }] }, { id: "qwen3.6" });
			return eventStream(message({ responseId: turn.id }));
		};
		return {
			stream: (_model: unknown, _context: unknown, options: unknown) =>
				run(options as Record<string, unknown> | undefined),
			streamSimple: (_model: unknown, _context: unknown, options: unknown) =>
				run(options as Record<string, unknown> | undefined),
		} as unknown as ProviderStreams;
	}

	function memorySink(): { sink: CacheAnomalySink; records: CacheAnomalyRecord[] } {
		const records: CacheAnomalyRecord[] = [];
		return { sink: { record: (record) => records.push(record) }, records };
	}

	test("a clean turn never serializes or hashes the payload", async () => {
		const serializations = { count: 0 };
		const fingerprints: unknown[] = [];
		const { sink, records } = memorySink();
		const api = withCacheAnomalyCapture(
			scriptedApi([
				{ id: "chatcmpl-a", created: 10, cfRay: "ray-a", payload: countedPayload(serializations, { turn: 1 }) },
				{ id: "chatcmpl-b", created: 11, cfRay: "ray-b", payload: countedPayload(serializations, { turn: 2 }) },
			]),
			{
				sink,
				now: () => NOW,
				fingerprint: (payload: unknown) => {
					fingerprints.push(payload);
					return sha(payload);
				},
			},
		);

		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));

		expect(records).toHaveLength(0);
		expect(fingerprints).toHaveLength(0);
		expect(serializations.count).toBe(0);
	});

	test("the duplicate signature still produces the same record, hashing both sides once", async () => {
		const serializations = { count: 0 };
		const fingerprints: unknown[] = [];
		const { sink, records } = memorySink();
		const first = countedPayload(serializations, { turn: 1 });
		const second = countedPayload(serializations, { turn: 1 });
		const api = withCacheAnomalyCapture(
			scriptedApi([
				{ id: "chatcmpl-same", created: 1762778096, cfRay: "ray-1", payload: first },
				{ id: "chatcmpl-same", created: 1762778096, cfRay: "ray-2", payload: second },
			]),
			{
				sink,
				now: () => NOW,
				fingerprint: (payload: unknown) => {
					fingerprints.push(payload);
					return sha(payload);
				},
			},
		);

		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));

		expect(records).toHaveLength(1);
		const record = records[0]!;
		expect(record.kind).toBe(CACHE_ANOMALY_KIND);
		expect(record.model).toBe("qwen3.6");
		expect(record.id).toBe("chatcmpl-same");
		expect(record.created).toBe(1762778096);
		expect(record.detected_at).toBe(NOW.toISOString());
		expect(record.requests.map((request) => request.cf_ray)).toEqual(["ray-1", "ray-2"]);
		expect(record.requests.every((request) => request.observed_at === NOW.toISOString())).toBe(true);
		expect(record.payload_match).toBe(true);
		expect(record.requests.map((request) => request.payload_sha256)).toEqual([sha(first), sha(second)]);
		// Exactly one fingerprint per side, computed at detection time.
		expect(fingerprints).toHaveLength(2);
	});

	test("the duplicate of a different payload keeps payload_match=false", async () => {
		const { sink, records } = memorySink();
		const fingerprints: unknown[] = [];
		const api = withCacheAnomalyCapture(
			scriptedApi([
				{ id: "chatcmpl-x", created: 10, cfRay: "r1", payload: { prompt: "one" } },
				{ id: "chatcmpl-x", created: 10, cfRay: "r2", payload: { prompt: "two" } },
			]),
			{
				sink,
				now: () => NOW,
				fingerprint: (payload: unknown) => {
					fingerprints.push(payload);
					return sha(payload);
				},
			},
		);
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));
		expect(records).toHaveLength(1);
		expect(records[0]!.payload_match).toBe(false);
		expect(records[0]!.requests[0]!.payload_sha256).not.toBe(records[0]!.requests[1]!.payload_sha256);
		expect(fingerprints).toHaveLength(2);
	});
});

describe("issue #64 — anomaly capture stops reading chunk fields once captured (O2)", () => {
	test("id/created are read until the pair is captured, then never again", async () => {
		const reads = [freshReads(), freshReads(), freshReads(), freshReads()];
		const chunks = reads.map((chunkReads, index) =>
			countedChunk({ id: "chatcmpl-a", created: index === 0 ? 10 : undefined }, chunkReads),
		);
		const seen: number[] = [];
		let index = 0;
		const inner = {
			stream: (_model: unknown, _context: unknown, options: unknown) => {
				const opts = options as { onProviderStreamEvent?: (chunk: unknown, model: unknown) => Promise<unknown> };
				const stream = {
					[Symbol.asyncIterator]: async function* () {
						for (const chunk of chunks) {
							await opts.onProviderStreamEvent?.(chunk, { id: "qwen3.6" });
							seen.push(index++);
						}
						yield { type: "done" as const, reason: "stop", message: message() };
					},
					result: async () => message(),
				} as unknown as AssistantMessageEventStream;
				return stream;
			},
			streamSimple: (_model: unknown, _context: unknown, options: unknown) =>
				(inner as unknown as ProviderStreams).stream(_model as never, _context as never, options as never),
		} as unknown as ProviderStreams;
		const { sink } = { sink: { record: () => undefined } as CacheAnomalySink };
		const api = withCacheAnomalyCapture(inner, { sink, now: () => NOW });
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {}));

		// The first chunk already carries the pair; the other three must not be read.
		expect(reads[0]!.id).toBeGreaterThan(0);
		for (const later of reads.slice(1)) {
			expect(later.id).toBe(0);
			expect(later.created).toBe(0);
		}
		expect(seen).toHaveLength(4);
	});
});

// ── 2. http-attempts: native byte length (S5, S11) ────────────────────────

describe("issue #64 — payload_bytes measured with Buffer.byteLength (O3)", () => {
	test("records the utf8 byte length with no TextEncoder allocation", async () => {
		const payload = { model: "qwen3.6", stream: true, messages: [{ role: "user", content: "ñandú 😀" }] };
		const entries: HttpAttemptEntry[] = [];
		const sink: HttpAttemptSink = { record: (entry) => entries.push(entry) };

		const Encoder = globalThis.TextEncoder;
		let constructors = 0;
		class CountingEncoder extends Encoder {
			constructor() {
				super();
				constructors += 1;
			}
		}
		const original = Object.getOwnPropertyDescriptor(globalThis, "TextEncoder");
		Object.defineProperty(globalThis, "TextEncoder", {
			configurable: true,
			writable: true,
			value: CountingEncoder,
		});
		try {
			const api = withHttpAttemptCapture(
				{
					stream: (_model: unknown, _context: unknown, options: unknown) => {
						const opts = options as {
							onPayload?: (payload: unknown, model: unknown) => Promise<unknown>;
							onProviderStreamEvent?: (chunk: unknown, model: unknown) => Promise<unknown>;
							fetch?: typeof fetch;
						};
						const result = (async () => {
							await opts.onPayload?.(payload, { id: "qwen3.6" });
							await opts.fetch?.("https://api.nan.builders/v1/chat/completions", { method: "POST", body: "{}" });
							await opts.onProviderStreamEvent?.({ id: "chatcmpl-1", created: 1, choices: [] }, { id: "qwen3.6" });
							return message();
						})();
						return {
							[Symbol.asyncIterator]: async function* () {
								yield { type: "done" as const, reason: "stop", message: await result };
							},
							result: () => result,
						} as unknown as AssistantMessageEventStream;
					},
					streamSimple: () => ({}) as AssistantMessageEventStream,
				} as unknown as ProviderStreams,
				{ sink, now: () => NOW, requestId: () => "req-1" },
			);
			await drain(
				api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {
					fetch: (async () => new Response(null, { status: 200 })) as unknown as typeof fetch,
				}),
			);
		} finally {
			if (original) Object.defineProperty(globalThis, "TextEncoder", original);
			else delete (globalThis as { TextEncoder?: unknown }).TextEncoder;
		}

		const attempt = entries.find((entry) => entry.kind === "attempt");
		expect(attempt?.kind).toBe("attempt");
		expect((attempt as { payload_bytes: number }).payload_bytes).toBe(
			Buffer.byteLength(JSON.stringify(payload), "utf8"),
		);
		// Multi-byte characters count as bytes, not code units.
		expect((attempt as { payload_bytes: number }).payload_bytes).toBeGreaterThan(JSON.stringify(payload).length);
		expect(constructors).toBe(0);
	});
});

// ── 3. token estimate: lazy + memoized (S6, S12) ──────────────────────────

interface SerializationCounter {
	count: number;
}

/**
 * Context whose messages carry a `toJSON` marker: every `JSON.stringify` of the
 * transcript (the estimator's work) increments `counter.count`.
 */
function countedContext(counter: SerializationCounter, contentSize: number): Record<string, unknown> {
	return {
		messages: [
			{ role: "system", content: "system prompt" },
			{
				role: "user",
				content: {
					toJSON: () => {
						counter.count += 1;
						return "m".repeat(contentSize);
					},
				},
			},
			{ role: "assistant", content: [{ type: "text", text: "ok" }] },
		],
	};
}

function midConvoContext(counter: SerializationCounter, contentSize: number): Record<string, unknown> {
	return {
		messages: [
			{ role: "system", content: "system prompt" },
			{
				role: "user",
				content: {
					toJSON: () => {
						counter.count += 1;
						return "m".repeat(contentSize);
					},
				},
			},
			{ role: "assistant", content: [{ type: "text", text: "ok" }] },
			{ role: "system", content: "tool definitions changed" },
			{ role: "user", content: "continue" },
		],
	};
}

const FLAG_ON_MODEL = { id: "qwen3.6", contextWindow: WINDOW, compat: { supportsMidConvoSystemMessages: true } };

function successApi(): ProviderStreams {
	return {
		stream: () => eventStream(message()),
		streamSimple: () => eventStream(message()),
	} as unknown as ProviderStreams;
}

describe("issue #64 — token estimate only on terminal rewrite branches (O6)", () => {
	test("a successful turn never serializes the transcript", async () => {
		const counter: SerializationCounter = { count: 0 };
		const api = withContextOverflowClassification(successApi());
		await drain(
			api.stream({ id: "qwen3.6", contextWindow: WINDOW } as never, countedContext(counter, 10) as never, {}),
		);
		expect(counter.count).toBe(0);
	});

	test("a non-classifiable error never serializes the transcript", async () => {
		const counter: SerializationCounter = { count: 0 };
		const failing = {
			stream: () => errorStream(message({ stopReason: "error", errorMessage: "500: upstream exploded" })),
			streamSimple: () => errorStream(message({ stopReason: "error", errorMessage: "500: upstream exploded" })),
		} as unknown as ProviderStreams;
		const api = withContextOverflowClassification(failing);
		await drain(
			api.stream({ id: "qwen3.6", contextWindow: WINDOW } as never, countedContext(counter, 10) as never, {}),
		);
		expect(counter.count).toBe(0);
	});

	test("the classifier and the mid-convo guard share one serialization per request", async () => {
		const counter: SerializationCounter = { count: 0 };
		// Over-window generic 400 with a mid-conversation system message: the guard
		// stands aside (the size is over the window) and the classifier rewrites.
		const context = midConvoContext(counter, 1_000_000);
		const overWindow = message({ stopReason: "error", errorMessage: GENERIC_400 });
		const inner = {
			stream: () => errorStream({ ...overWindow }),
			streamSimple: () => errorStream({ ...overWindow }),
		} as unknown as ProviderStreams;
		const repairs: MidConvoCollapseRecord[] = [];
		const sink: MidConvoCollapseSink = { record: (record) => repairs.push(record) };
		const api = withContextOverflowClassification(withMidConvoSystemGuard(inner, { sink, now: () => NOW }));

		const stream = api.stream(FLAG_ON_MODEL as never, context as never, {});
		await drain(stream);
		const final = await stream.result();

		expect(repairs).toHaveLength(0);
		expect(isContextOverflow(final, WINDOW)).toBe(true);
		// One serialization for both layers (guard + classifier), not two.
		expect(counter.count).toBe(1);
	});

	test("a repaired turn keeps the classifier's estimate on the memoized value", async () => {
		const counter: SerializationCounter = { count: 0 };
		const context = midConvoContext(counter, 10);
		let calls = 0;
		const inner = {
			stream: () => {
				calls += 1;
				return calls === 1
					? errorStream(message({ stopReason: "error", errorMessage: GENERIC_400 }))
					: eventStream(message());
			},
			streamSimple: () => eventStream(message()),
		} as unknown as ProviderStreams;
		const repairs: MidConvoCollapseRecord[] = [];
		const api = withContextOverflowClassification(
			withMidConvoSystemGuard(inner, { sink: { record: (record) => repairs.push(record) }, now: () => NOW }),
		);

		const stream = api.stream(FLAG_ON_MODEL as never, context as never, {});
		await drain(stream);
		const final = await stream.result();

		expect(calls).toBe(2);
		expect(repairs).toHaveLength(1);
		expect(final.stopReason).toBe("stop");
		expect(counter.count).toBe(1);
	});
});

// ── 4. capture-hook early exit + the guard's every-chunk contract (S7, S13) ─

/** One fake openai-completions run: hands the hooks a fixed chunk list. */
function chunkApi(
	chunks: unknown[],
	options: { calls?: number; response?: AssistantMessage } = {},
): { api: ProviderStreams; hookCalls: number[]; streamCalls: () => number } {
	const hookCalls: number[] = [];
	let calls = 0;
	const run = (streamOptions: Record<string, unknown> | undefined) => {
		calls += 1;
		const onEvent = streamOptions?.onProviderStreamEvent as
			((chunk: unknown, model: unknown) => Promise<unknown>) | undefined;
		const onPayload = streamOptions?.onPayload as ((p: unknown, m: unknown) => Promise<unknown>) | undefined;
		const fetchImpl = streamOptions?.fetch as typeof fetch | undefined;
		const result = (async () => {
			await onPayload?.({ model: "qwen3.6", messages: [], stream: true }, { id: "qwen3.6" });
			await fetchImpl?.("https://api.nan.builders/v1/chat/completions", { method: "POST", body: "{}" });
			for (const chunk of chunks) {
				await onEvent?.(chunk, { id: "qwen3.6" });
				hookCalls.push(hookCalls.length);
			}
			return options.response ?? message();
		})();
		return {
			[Symbol.asyncIterator]: async function* () {
				yield { type: "done" as const, reason: "stop", message: await result };
			},
			result: () => result,
		} as unknown as AssistantMessageEventStream;
	};
	return {
		api: {
			stream: (_model: unknown, _context: unknown, streamOptions: unknown) =>
				run(streamOptions as Record<string, unknown> | undefined),
			streamSimple: (_model: unknown, _context: unknown, streamOptions: unknown) =>
				run(streamOptions as Record<string, unknown> | undefined),
		} as unknown as ProviderStreams,
		hookCalls,
		streamCalls: () => calls,
	};
}

const okFetch = (async () => new Response(null, { status: 200 })) as unknown as typeof fetch;

describe("issue #64 — attempt tap early exit (O4)", () => {
	test("stops reading id/created/choices once the recorded fields are complete", async () => {
		const reads = [freshReads(), freshReads(), freshReads(), freshReads()];
		const chunks = reads.map((chunkReads, index) =>
			countedChunk(
				index === 0 ? { id: "chatcmpl-1", created: 7, finishReason: "stop" } : { id: "chatcmpl-1", created: 7 },
				chunkReads,
			),
		);
		const fake = chunkApi(chunks);
		const entries: HttpAttemptEntry[] = [];
		const api = withHttpAttemptCapture(fake.api, {
			sink: { record: (entry) => entries.push(entry) },
			now: () => NOW,
			requestId: () => "req-1",
		});

		await drain(
			api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {
				fetch: okFetch,
				onProviderStreamEvent: async () => {
					// caller hook: must still see every chunk
				},
			}),
		);

		// Chunk 1 supplies every recorded field; chunks 2-4 must not be read again.
		expect(reads[0]!.id).toBeGreaterThan(0);
		expect(reads[0]!.choices).toBeGreaterThan(0);
		for (const later of reads.slice(1)) {
			expect(later.id).toBe(0);
			expect(later.created).toBe(0);
			expect(later.choices).toBe(0);
		}
		expect(fake.hookCalls).toHaveLength(4);

		const attempt = entries.find((entry) => entry.kind === "attempt");
		expect(attempt?.kind === "attempt" && attempt.status).toBe(200);
		const response = entries.find((entry) => entry.kind === "response");
		expect(response).toMatchObject({
			kind: "response",
			response_id: "chatcmpl-1",
			created: 7,
			finish_reason: "stop",
			status: 200,
		});
	});

	test("captures a gateway error chunk that arrives without a finish reason", async () => {
		const reads = [freshReads(), freshReads(), freshReads()];
		const chunks = [
			countedChunk({ id: "chatcmpl-2", created: 8 }, reads[0]!),
			countedChunk({ error: { type: "rate_limit_error", code: "rate_limit_exceeded" } }, reads[1]!),
			countedChunk({ id: "chatcmpl-2", created: 8 }, reads[2]!),
		];
		const entries: HttpAttemptEntry[] = [];
		const api = withHttpAttemptCapture(chunkApi(chunks).api, {
			sink: { record: (entry) => entries.push(entry) },
			now: () => NOW,
			requestId: () => "req-2",
		});
		await drain(api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, { fetch: okFetch }));
		const response = entries.find((entry) => entry.kind === "response");
		expect(response).toMatchObject({
			error_type: "rate_limit_error",
			error_code: "rate_limit_exceeded",
		});
	});
});

describe("issue #64 — the reasoning-only guard keeps scanning every chunk (O5)", () => {
	const marker = { nan_truncation: { reason: "reasoning_only_stream" } };

	test("a marker on the very last chunk is still rewritten", async () => {
		const chunks = [
			{ id: "chatcmpl-1", created: 7, choices: [{ finish_reason: null }] },
			{ id: "chatcmpl-1", created: 7, choices: [{ delta: { content: "" } }] },
			marker,
		];
		const fake = chunkApi(chunks, {
			response: message({ stopReason: "length" as AssistantMessage["stopReason"], content: [] }),
		});
		const api = withReasoningOnlyStreamGuard(fake.api);
		const stream = api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, {
			onProviderStreamEvent: async () => undefined,
		});
		await drain(stream);
		const final = await stream.result();
		expect(final.stopReason).toBe("error");
		expect(final.errorMessage).toContain("timed out");
	});

	test("the marker survives both early-exiting taps above it in the chain", async () => {
		const reads = [freshReads(), freshReads(), freshReads()];
		const chunks = [
			countedChunk({ id: "chatcmpl-1", created: 7, finishReason: "length" }, reads[0]!),
			countedChunk({ id: "chatcmpl-1", created: 7 }, reads[1]!),
			countedChunk({ id: "chatcmpl-1", created: 7 }, reads[2]!),
			marker,
		];
		const fake = chunkApi(chunks, {
			response: message({ stopReason: "length" as AssistantMessage["stopReason"], content: [] }),
		});
		const entries: HttpAttemptEntry[] = [];
		const api = withHttpAttemptCapture(
			withCacheAnomalyCapture(withReasoningOnlyStreamGuard(fake.api), {
				sink: { record: () => undefined },
				now: () => NOW,
			}),
			{ sink: { record: (entry) => entries.push(entry) }, now: () => NOW, requestId: () => "req-3" },
		);
		const stream = api.stream({ id: "qwen3.6" } as never, { messages: [] } as never, { fetch: okFetch });
		await drain(stream);
		const final = await stream.result();
		expect(final.stopReason).toBe("error");
		expect(entries.some((entry) => entry.kind === "response")).toBe(true);
		// The first chunk carries the captured fields; the next two are not read.
		expect(reads[0]!.id).toBeGreaterThan(0);
		for (const later of reads.slice(1)) {
			expect(later.id).toBe(0);
			expect(later.created).toBe(0);
			expect(later.choices).toBe(0);
		}
	});
});
