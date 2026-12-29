import { beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	AssistantMessage,
	AssistantMessageEventStream,
	ProviderStreams,
	StreamOptions,
} from "@earendil-works/pi-ai";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

import { nanBuildDebugReport, classifyErrorMessage } from "../src/debug-report.ts";
import {
	REASONING_ONLY_BREAKER_THRESHOLD,
	resetReasoningOnlyStreamBreaker,
	withReasoningOnlyStreamGuard,
} from "pi-provider-core";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

// ── Helpers ───────────────────────────────────────────────────────────────

const MODEL_A = "mimo-v2.6-flash";
const MODEL_B = "qwen3.6";

function makeMessage(overrides: Partial<AssistantMessage> = {}): AssistantMessage {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: MODEL_A,
		content: [],
		usage: {
			input: 1000,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 1000,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "length",
		timestamp: 1,
		...overrides,
	} as AssistantMessage;
}

interface AttemptSpec {
	/** Model id the attempt runs on (the breaker's key). */
	modelId?: string;
	/** Entry point: both must share one counter (S7a). */
	via?: "stream" | "streamSimple";
	/** Emit NaN's `nan_truncation` marker on this attempt. */
	marker?: boolean;
	/** Terminal stop reason the gateway/pi-ai produced before the rewrite. */
	stopReason?: AssistantMessage["stopReason"];
	/** Visible answer content the attempt produced (empty for a reasoning-only cut). */
	text?: string;
	/** Caller-supplied hook, to prove the guard still chains it. */
	onProviderStreamEvent?: StreamOptions["onProviderStreamEvent"];
}

/**
 * Drive one stream through the guard with a fake provider api. The fake emits the
 * marker through the wrapped `onProviderStreamEvent` — exactly the surface the
 * real pi-ai openai-completions calls per raw chunk — and then completes with a
 * terminal `done` event carrying the assistant message.
 */
async function attempt(spec: AttemptSpec = {}): Promise<AssistantMessage> {
	const message = makeMessage({
		model: spec.modelId ?? MODEL_A,
		stopReason: spec.stopReason ?? "length",
		content: spec.text ? [{ type: "text", text: spec.text }] : [],
	});

	const fakeApi: ProviderStreams = {
		stream: (_model, _context, options) => makeStream(message, spec, options),
		streamSimple: (_model, _context, options) => makeStream(message, spec, options),
	};
	const wrapped = withReasoningOnlyStreamGuard(fakeApi);
	const model = { id: spec.modelId ?? MODEL_A, name: spec.modelId ?? MODEL_A };
	const context = { messages: [], systemPrompt: "", tools: [] };

	const stream = await (spec.via === "streamSimple" ? wrapped.streamSimple : wrapped.stream)(
		model as never,
		context as never,
		{ onProviderStreamEvent: spec.onProviderStreamEvent } as never,
	);
	return (await stream.result()) as AssistantMessage;
}

function makeStream(
	message: AssistantMessage,
	spec: AttemptSpec,
	options: StreamOptions | undefined,
): AssistantMessageEventStream {
	const emit = options?.onProviderStreamEvent as ((chunk: unknown, model?: unknown) => unknown) | undefined;
	if (emit && spec.marker) {
		// The guard's chained hook sets its per-stream flag synchronously.
		void emit({ nan_truncation: { reason: "reasoning_only_stream" } }, undefined);
	}
	if (emit && !spec.marker) {
		void emit({ choices: [{ delta: { content: spec.text ?? "" }, finish_reason: null }] }, undefined);
	}
	return {
		[Symbol.asyncIterator]: async function* () {
			yield { type: "done" as const, reason: message.stopReason, message };
		},
		result: async () => message,
	} as unknown as AssistantMessageEventStream;
}

/** Run `count` consecutive marker-carrying attempts and return the messages. */
async function attemptSequence(count: number, modelId = MODEL_A): Promise<AssistantMessage[]> {
	const messages: AssistantMessage[] = [];
	for (let i = 0; i < count; i++) {
		messages.push(await attempt({ modelId, marker: true }));
	}
	return messages;
}

function errorMessageOf(message: AssistantMessage): string {
	return message.errorMessage ?? "";
}

beforeEach(() => {
	resetReasoningOnlyStreamBreaker();
});

// ── The frozen failure: the production reproducer (issue #63 §Production evidence) ──

describe("issue #63 — production reproducer: 13 consecutive reasoning-only cuts", () => {
	test("stops being retryable after the threshold instead of burning every attempt", async () => {
		const messages = await attemptSequence(13);

		// Attempts 1-2 stay retryable (a one-off cut is plausibly transient, S6a).
		for (const message of messages.slice(0, REASONING_ONLY_BREAKER_THRESHOLD)) {
			expect(message.stopReason).toBe("error");
			expect(isRetryableAssistantError(message)).toBe(true);
		}

		// Every later attempt is the same deterministic failure: non-retryable (S6b).
		for (const message of messages.slice(REASONING_ONLY_BREAKER_THRESHOLD)) {
			expect(message.stopReason).toBe("error");
			expect(isRetryableAssistantError(message)).toBe(false);
			expect(errorMessageOf(message)).toContain(MODEL_A);
		}
	});

	test("the documented default threshold is 2 (S6a/S6d)", () => {
		expect(REASONING_ONLY_BREAKER_THRESHOLD).toBe(2);
	});
});

// ── C1: attempts 1-2 stay retryable, with the counter visible ─────────────

describe("issue #63 — retryable attempts (S6a)", () => {
	test("attempt 1 is retryable and names the attempt count", async () => {
		const message = await attempt({ marker: true });

		expect(message.stopReason).toBe("error");
		expect(isRetryableAssistantError(message)).toBe(true);
		expect(errorMessageOf(message)).toContain("reasoning-only stream guard");
		expect(errorMessageOf(message)).toContain(`attempt 1 of ${REASONING_ONLY_BREAKER_THRESHOLD}`);
	});

	test("attempt 2 is retryable and names the attempt count", async () => {
		await attempt({ marker: true });
		const message = await attempt({ marker: true });

		expect(isRetryableAssistantError(message)).toBe(true);
		expect(errorMessageOf(message)).toContain(`attempt 2 of ${REASONING_ONLY_BREAKER_THRESHOLD}`);
	});

	test("both entry points emit the retryable rewrite on the first attempt", async () => {
		const plain = await attempt({ marker: true, via: "stream" });
		resetReasoningOnlyStreamBreaker();
		const simple = await attempt({ marker: true, via: "streamSimple" });

		for (const message of [plain, simple]) {
			expect(message.stopReason).toBe("error");
			expect(isRetryableAssistantError(message)).toBe(true);
		}
	});
});

// ── C2: attempt N+1 is non-retryable and actionable ──────────────────────

describe("issue #63 — the breaker trips (S6b)", () => {
	test("attempt 3 is non-retryable and carries the actionable guidance", async () => {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD);
		const message = await attempt({ marker: true });

		expect(message.stopReason).toBe("error");
		expect(isRetryableAssistantError(message)).toBe(false);

		const text = errorMessageOf(message);
		expect(text).toContain(`repeated at least ${REASONING_ONLY_BREAKER_THRESHOLD + 1} times`);
		expect(text).toContain(MODEL_A);
		expect(text).toContain("deterministic");
		expect(text).toContain("Reduce the context");
		expect(text).toContain("lower the thinking level");
		expect(text).toContain("switch models");
		// S6b: the non-retryable branch must not keep the retryable wording.
		expect(text).not.toContain("timeout");
		expect(text).not.toContain("timed out");
	});

	test("the brake stays on for every later attempt of the same model", async () => {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD);
		for (let i = 0; i < 4; i++) {
			const message = await attempt({ marker: true });
			expect(isRetryableAssistantError(message)).toBe(false);
		}
	});
});

// ── C3: the wording is non-retryable by construction, not by luck ────────

describe("issue #63 — the breaker wording cannot become retryable (S6b, S7c)", () => {
	// pi-ai's RETRYABLE_PROVIDER_ERROR_PATTERN treats a bare HTTP status code as
	// retryable, so a printed count that equals one of these would re-arm the
	// retry loop this breaker exists to stop.
	const COLLIDING_COUNTS = [429, 500, 502, 503, 504, 520, 524, 525];

	test("counts that collide with pi-ai's retryable status codes stay non-retryable", async () => {
		const highest = Math.max(...COLLIDING_COUNTS);
		const seen = new Set<number>();

		// One pass to the highest colliding count: every step is non-retryable
		// once the breaker has tripped, whatever the raw count is.
		for (let i = 1; i <= highest; i++) {
			const message = await attempt({ marker: true });
			if (COLLIDING_COUNTS.includes(i)) {
				seen.add(i);
				expect({ count: i, retryable: isRetryableAssistantError(message) }).toEqual({
					count: i,
					retryable: false,
				});
				expect(isContextOverflow(message, 1_048_576)).toBe(false);
			}
		}

		expect([...seen].sort((a, b) => a - b)).toEqual(COLLIDING_COUNTS);
	});
});

// ── C4: the first stream without the marker clears the counter ───────────

describe("issue #63 — reset on the first stream without the marker (S6c)", () => {
	test("a successful stream resets the counter", async () => {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD + 1);
		await attempt({ marker: false, stopReason: "stop", text: "ok" });

		const message = await attempt({ marker: true });
		expect(isRetryableAssistantError(message)).toBe(true);
		expect(errorMessageOf(message)).toContain(`attempt 1 of ${REASONING_ONLY_BREAKER_THRESHOLD}`);
	});

	test("a marker-less length cut (issue #16 runaway shape) resets the counter", async () => {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD + 1);
		const runaway = await attempt({ marker: false, stopReason: "length" });
		expect(runaway.stopReason).toBe("length");

		const message = await attempt({ marker: true });
		expect(isRetryableAssistantError(message)).toBe(true);
	});
});

// ── C5: a model change clears the counter ───────────────────────────────

describe("issue #63 — a model change resets the breaker (S6c)", () => {
	test("after a tripped model A, model B starts over and A starts over again", async () => {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD + 1, MODEL_A);

		const other = await attempt({ modelId: MODEL_B, marker: true });
		expect(isRetryableAssistantError(other)).toBe(true);
		expect(errorMessageOf(other)).toContain(`attempt 1 of ${REASONING_ONLY_BREAKER_THRESHOLD}`);

		const back = await attempt({ modelId: MODEL_A, marker: true });
		expect(isRetryableAssistantError(back)).toBe(true);
		expect(errorMessageOf(back)).toContain(`attempt 1 of ${REASONING_ONLY_BREAKER_THRESHOLD}`);
	});
});

// ── C6: both wrapped entry points share one counter ─────────────────────

describe("issue #63 — stream and streamSimple share one counter (S7a)", () => {
	test("a marker on stream, one on streamSimple, and one on stream trips the breaker", async () => {
		const first = await attempt({ marker: true, via: "stream" });
		const second = await attempt({ marker: true, via: "streamSimple" });
		const third = await attempt({ marker: true, via: "stream" });

		expect(isRetryableAssistantError(first)).toBe(true);
		expect(isRetryableAssistantError(second)).toBe(true);
		expect(isRetryableAssistantError(third)).toBe(false);
	});
});

// ── C7: no interference with what the issue did not ask to change ───────

describe("issue #63 — no interference (S7d)", () => {
	test("a marker-less length cut keeps stopReason 'length' and no errorMessage", async () => {
		const message = await attempt({ marker: false, stopReason: "length", text: "partial" });

		expect(message.stopReason).toBe("length");
		expect(message.errorMessage).toBeUndefined();
	});

	test("a marker-less successful stream is untouched", async () => {
		const message = await attempt({ marker: false, stopReason: "stop", text: "done" });

		expect(message.stopReason).toBe("stop");
		expect(message.errorMessage).toBeUndefined();
	});

	test("a marker-carrying stream that ended with 'stop' is untouched", async () => {
		const message = await attempt({ marker: true, stopReason: "stop", text: "done" });

		expect(message.stopReason).toBe("stop");
		expect(message.errorMessage).toBeUndefined();
	});

	test("the caller's onProviderStreamEvent still receives every chunk", async () => {
		const chunks: unknown[] = [];
		const message = await attempt({
			marker: true,
			onProviderStreamEvent: (chunk: unknown) => {
				chunks.push(chunk);
			},
		});

		expect(chunks).toHaveLength(1);
		expect(chunks[0]).toEqual({ nan_truncation: { reason: "reasoning_only_stream" } });
		expect(message.stopReason).toBe("error");
	});
});

// ── C8: neither message claims which NaN limit fired (S8) ────────────────

describe("issue #63 — the messages stop quoting numbers the marker does not carry (S8)", () => {
	test("the retryable and the breaker messages both avoid the static figures", async () => {
		const retryable = await attempt({ marker: true });
		await attempt({ marker: true });
		const breaker = await attempt({ marker: true });

		for (const message of [retryable, breaker]) {
			const text = errorMessageOf(message);
			expect(text).not.toContain("420");
			expect(text).not.toContain("45,000");
			expect(text.toLowerCase()).toContain("reasoning-only");
			expect(isContextOverflow(message, 1_048_576)).toBe(false);
		}

		// The retryable branch keeps a word pi-ai classifies as retryable on purpose.
		expect(errorMessageOf(retryable)).toContain("timed out");
	});
});

// ── Correction batch (external-verify receipt 2026-12-08, NEEDS-DECISION 2) ──
// Corpus = the two blocker reproducers; RED before the fix (S1).

describe("external-verify correction: /nan-debug recognizes the breaker message (EXV blocker 2)", () => {
	/** One assistant turn carrying a guard-produced errorMessage, as pi persists it. */
	function assistantLine(errorMessage: string, responseId: string): string {
		return JSON.stringify({
			type: "message",
			timestamp: "2026-12-08T10:00:00.000Z",
			message: {
				role: "assistant",
				provider: "nan",
				api: "openai-completions",
				model: MODEL_A,
				content: [],
				usage: {
					input: 421000,
					output: 0,
					cacheRead: 0,
					cacheWrite: 0,
					reasoning: 23612,
					totalTokens: 444612,
					cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
				},
				stopReason: "error",
				errorMessage,
				responseId,
				timestamp: Date.parse("2026-12-08T10:00:00.000Z"),
				durationMs: 606368,
			},
		});
	}

	/** Produce the real breaker message by driving the guard, never by copying text. */
	async function breakerMessage(): Promise<string> {
		await attemptSequence(REASONING_ONLY_BREAKER_THRESHOLD);
		return errorMessageOf(await attempt({ marker: true }));
	}

	test("classifyErrorMessage maps the breaker message to transport, not other", async () => {
		const text = await breakerMessage();
		expect(classifyErrorMessage(text)).toBe("transport");
	});

	test("a session with a retryable turn and a breaker turn counts both as reasoning-only anomalies", async () => {
		const retryable = errorMessageOf(await attempt({ marker: true }));
		const breaker = await breakerMessage();

		const agentDir = mkdtempSync(join(tmpdir(), "nan63-exv-debug-"));
		try {
			const dir = join(agentDir, "sessions", "2026-12-08");
			mkdirSync(dir, { recursive: true });
			writeFileSync(
				join(dir, "2026-12-08T10-00-00-000Z_a.jsonl"),
				`${[
					JSON.stringify({
						type: "session",
						version: 3,
						id: "a",
						cwd: "/home/agent/p",
						timestamp: "2026-12-08T09:59:00.000Z",
					}),
					assistantLine(retryable, "chatcmpl-retryable"),
					assistantLine(breaker, "chatcmpl-breaker"),
				].join("\n")}\n`,
			);

			const report = await nanBuildDebugReport({
				agentDir,
				now: new Date("2026-12-08T12:00:00.000Z"),
				windowDays: 2,
			});
			expect(report.counts.anomalies.reasoningOnlyStream).toBe(2);
			expect(report.turns.find((t) => t.response_id === "chatcmpl-retryable")?.error).toBe("transport");
			expect(report.turns.find((t) => t.response_id === "chatcmpl-breaker")?.error).toBe("transport");
		} finally {
			rmSync(agentDir, { recursive: true, force: true });
		}
	});
});

describe("external-verify correction: the comments state the conditional contract (EXV blocker 1)", () => {
	test("the provider-factory wiring comment no longer asserts the old always-retryable truth", () => {
		const source = readFileSync(new URL("../src/provider-factory.ts", import.meta.url), "utf8");
		expect(source).not.toContain("so pi-ai retries it as a retryable error");
		expect(source).toContain("REASONING_ONLY_BREAKER_THRESHOLD");
	});

	test("the guard header conditions the retryable rewrite instead of claiming it unconditioned", () => {
		// #138: the guard moved upstream; the conditional contract is documented by
		// the core's own declaration, pinned here through the installed package.
		const source = readFileSync(
			new URL("../node_modules/pi-provider-core/dist/core/reasoning-only-stream-guard.d.ts", import.meta.url),
			"utf8",
		);
		expect(source).toContain("retryable for the first");
		expect(source).not.toContain("classifies as retryable.");
	});
});
