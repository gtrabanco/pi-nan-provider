/**
 * ACCEPTANCE TESTS — issue #116
 * `/v1/responses` SSE closed with HTTP 200 and no terminal event:
 * - the #63/#73 circuit breaker is extended to this class (retryable for the
 *   first N consecutive cuts, non-retryable afterwards with the NaN gateway
 *   attributed, pi-ai's original text intact and cf-ray/attempt_n/duration/
 *   request_id-call_id when captured);
 * - `/nan-debug` keeps `error=transport` + `status=200` and adds the distinct
 *   `responses_stream_without_terminal_event` error subtype, separate from
 *   proxy timeout and reasoning-only;
 * - `/nan-debug --report` includes the subtype when present.
 *
 * Frozen-failure corpus for docs/fix/issue-116-responses-stream-terminal-event/SPEC.md.
 * Written before implementation.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { normalizeContext } from "@earendil-works/pi-ai";
import type {
	AssistantMessage,
	AssistantMessageEventStream,
	ProviderStreams,
	StreamOptions,
} from "@earendil-works/pi-ai";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

import { nanBuildDebugReport, nanRenderDebugReport } from "../src/debug-report.ts";
import { composeFeedbackDraft } from "../src/nan-feedback.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { resetReasoningOnlyStreamBreaker, withReasoningOnlyStreamGuard } from "pi-provider-core";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const MODEL_A = "gpt-6.1-sol-responses";
const MODEL_B = "gpt-6.1-terra-responses";
const ORIGINAL_PI_AI_ERROR = "OpenAI Responses stream ended before a terminal response event";
const NOW = new Date("2026-12-17T20:00:00.000Z");

let scratchDirs: string[] = [];
function scratch(): string {
	const dir = mkdtempSync(join(tmpdir(), "nan116-"));
	scratchDirs.push(dir);
	return dir;
}

beforeEach(() => {
	resetReasoningOnlyStreamBreaker();
});

afterEach(() => {
	resetReasoningOnlyStreamBreaker();
	for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
	scratchDirs = [];
});

// ── Guard helpers ────────────────────────────────────────────────────────

interface GuardAttemptSpec {
	modelId?: string;
	modelProvider?: string | null;
	messageProvider?: string;
	via?: "stream" | "streamSimple";
	/** Overrides the terminal error message (defaults to pi-ai's responses error). */
	errorMessage?: string | null;
	/** Non-null stop reason to exercise clean/reset streams. */
	stopReason?: AssistantMessage["stopReason"];
	text?: string;
	options?: { threshold?: number; providerId?: string };
	durationMs?: number;
	httpAttempts?: number;
	status?: number;
	headers?: Record<string, string>;
	/** Skip the fetch call and only invoke onResponse (hook-only fake). */
	noFetch?: boolean;
	responseId?: string;
	onProviderStreamEvent?: StreamOptions["onProviderStreamEvent"];
}

function makeMessage(overrides: Partial<AssistantMessage> = {}): AssistantMessage {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-responses",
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
		stopReason: "error",
		errorMessage: ORIGINAL_PI_AI_ERROR,
		timestamp: 1,
		...overrides,
	} as AssistantMessage;
}

function clockFor(durationMs: number): () => number {
	const times = [1_000, 1_000 + durationMs];
	let calls = 0;
	return () => times[Math.min(calls++, times.length - 1)]!;
}

async function attempt(spec: GuardAttemptSpec = {}): Promise<AssistantMessage> {
	const modelId = spec.modelId ?? MODEL_A;
	const modelProvider = spec.modelProvider === null ? undefined : (spec.modelProvider ?? "nan");
	const messageError = spec.errorMessage === null ? undefined : (spec.errorMessage ?? ORIGINAL_PI_AI_ERROR);
	const message = makeMessage({
		provider: spec.messageProvider ?? modelProvider ?? "nan",
		model: modelId,
		stopReason: spec.stopReason ?? "error",
		errorMessage: messageError,
		responseId: spec.responseId,
		content: spec.text ? [{ type: "text", text: spec.text }] : [],
	});

	const status = spec.status ?? 200;
	const headers = spec.headers ?? { "cf-ray": "ray-116", "x-litellm-call-id": "call-116" };
	const attempts = spec.httpAttempts ?? 1;

	const makeStream = (streamOptions: StreamOptions | undefined): AssistantMessageEventStream => {
		let prepared: Promise<void> | undefined;
		const prepare = async () => {
			if (prepared) return prepared;
			prepared = (async () => {
				const fetchImpl = streamOptions?.fetch as typeof fetch | undefined;
				if (!spec.noFetch && typeof fetchImpl === "function") {
					for (let i = 0; i < attempts; i += 1) {
						await fetchImpl("https://api.nan.builders/v1/responses", { method: "POST" });
					}
				}
				if (typeof streamOptions?.onResponse === "function") {
					for (let i = 0; i < attempts; i += 1) {
						await streamOptions.onResponse({ status, headers }, { id: modelId } as never);
					}
				}
				if (spec.responseId && typeof streamOptions?.onProviderStreamEvent === "function") {
					await streamOptions.onProviderStreamEvent({ type: "response.created", response: { id: spec.responseId } }, {
						id: modelId,
					} as never);
				}
			})();
			return prepared;
		};
		return {
			[Symbol.asyncIterator]: async function* () {
				await prepare();
				if (message.stopReason === "error") {
					yield { type: "error" as const, reason: "error", error: message };
				} else {
					yield { type: "done" as const, reason: message.stopReason, message };
				}
			},
			result: async () => {
				await prepare();
				return message;
			},
		} as unknown as AssistantMessageEventStream;
	};

	const fakeApi: ProviderStreams = {
		stream: (_model, _context, options) => makeStream(options),
		streamSimple: (_model, _context, options) => makeStream(options),
	};
	const guardOptions = {
		...(spec.options ?? {}),
		now: clockFor(spec.durationMs ?? 14_151),
	};
	const wrapped = withReasoningOnlyStreamGuard(fakeApi, guardOptions as never);
	const model =
		modelProvider === undefined
			? { id: modelId, name: modelId }
			: { id: modelId, name: modelId, provider: modelProvider };
	const context = { messages: [], systemPrompt: "", tools: [] };

	const fetchImpl = (async () => new Response(null, { status, headers })) as unknown as typeof fetch;

	const stream = await (spec.via === "streamSimple" ? wrapped.streamSimple : wrapped.stream)(
		model as never,
		context as never,
		{
			fetch: fetchImpl,
			onProviderStreamEvent: spec.onProviderStreamEvent,
		} as never,
	);
	return (await stream.result()) as AssistantMessage;
}

async function failures(count: number, spec: GuardAttemptSpec = {}): Promise<AssistantMessage[]> {
	const out: AssistantMessage[] = [];
	for (let i = 0; i < count; i += 1) out.push(await attempt(spec));
	return out;
}

// ── C1/O1: threshold, original text and attributed breaker message ────────

describe("issue #116 — breaker threshold (S4)", () => {
	test("default threshold 2: attempts 1-2 keep the original pi-ai error retryable; attempt 3 trips non-retryable", async () => {
		const first = await attempt();
		const second = await attempt();
		const third = await attempt();

		for (const message of [first, second]) {
			expect(message.stopReason).toBe("error");
			expect(message.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
			expect(isRetryableAssistantError(message)).toBe(true);
		}

		expect(third.stopReason).toBe("error");
		expect(isRetryableAssistantError(third)).toBe(false);
		const text = third.errorMessage ?? "";
		expect(text).toContain("NaN gateway");
		expect(text).toContain("HTTP 200");
		expect(text).toContain("/v1/responses");
		expect(text).toContain(ORIGINAL_PI_AI_ERROR);
		expect(text).toContain(MODEL_A);
		expect(text).toContain("cf-ray=ray-116");
		expect(text).toContain("attempt_n=1");
		expect(text).toMatch(/duration_ms=\d+/);
		expect(text).toContain("call-116");
	});

	test("configured threshold 1 trips on the second consecutive cut", async () => {
		const first = await attempt({ options: { threshold: 1 } });
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(first.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);

		const second = await attempt({ options: { threshold: 1 } });
		expect(isRetryableAssistantError(second)).toBe(false);
		expect(second.errorMessage).toContain("NaN gateway");
		expect(second.errorMessage).toContain(ORIGINAL_PI_AI_ERROR);
	});

	test("threshold 0 disables the breaker: every cut stays retryable with the original text", async () => {
		const messages = await failures(10, { options: { threshold: 0 } });
		for (const message of messages) {
			expect(message.stopReason).toBe("error");
			expect(message.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
			expect(isRetryableAssistantError(message)).toBe(true);
		}
	});

	test("the breaker message carries captured cf-ray, attempt_n, duration_ms and request_id/call_id", async () => {
		await failures(2, {
			durationMs: 14_151,
			httpAttempts: 2,
			headers: { "cf-ray": "a63f-116", "x-litellm-call-id": "resp_g3F-116" },
		});
		const trip = await attempt({
			durationMs: 14_151,
			httpAttempts: 2,
			headers: { "cf-ray": "a63f-116", "x-litellm-call-id": "resp_g3F-116" },
		});
		const text = trip.errorMessage ?? "";
		expect(text).toContain("cf-ray=a63f-116");
		expect(text).toContain("attempt_n=2");
		expect(text).toContain("duration_ms=14151");
		expect(text).toContain("resp_g3F-116");
	});

	test("captured metadata falls back to the response id when no call-id header exists", async () => {
		const headers = { "cf-ray": "ray-only" };
		await failures(2, { headers, responseId: "resp_only_116" });
		const trip = await attempt({ headers, responseId: "resp_only_116" });
		expect(trip.errorMessage).toContain("resp_only_116");
	});

	test("hook-only metadata (onResponse without fetch) still counts attempts and reads headers", async () => {
		await attempt({ noFetch: true, headers: { "cf-ray": "hook-ray", "x-litellm-call-id": "hook-call" } });
		await attempt({ noFetch: true, headers: { "cf-ray": "hook-ray", "x-litellm-call-id": "hook-call" } });
		const trip = await attempt({ noFetch: true, headers: { "cf-ray": "hook-ray", "x-litellm-call-id": "hook-call" } });
		const text = trip.errorMessage ?? "";
		expect(text).toContain("cf-ray=hook-ray");
		expect(text).toContain("attempt_n=1");
		expect(text).toContain("hook-call");
	});
});

// ── C3/O3: non-retryable safety ─────────────────────────────────────────

describe("issue #116 — non-retryable safety (S4)", () => {
	test("colliding metadata/model/duration never re-arms pi-ai's retry loop and never reads as overflow", async () => {
		const spec: GuardAttemptSpec = {
			headers: { "cf-ray": "500", "x-litellm-call-id": "429" },
			durationMs: 524,
			httpAttempts: 1,
		};
		await failures(2, spec);
		const trip = await attempt(spec);
		const text = trip.errorMessage ?? "";

		expect(text).toContain(ORIGINAL_PI_AI_ERROR);
		expect(isRetryableAssistantError(trip)).toBe(false);
		expect(isContextOverflow(trip, 1_048_576)).toBe(false);
	});
});

// ── C2/O2: reset, scope, shared counter ─────────────────────────────────

describe("issue #116 — reset, scope and shared counter (S4, #63/#73 contract)", () => {
	test("a clean stream resets the silent-close counter", async () => {
		await failures(3);
		const clean = await attempt({ stopReason: "stop", errorMessage: null, text: "ok" });
		expect(clean.stopReason).toBe("stop");

		const next = await attempt();
		expect(next.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
		expect(isRetryableAssistantError(next)).toBe(true);
	});

	test("a different error resets the silent-close counter", async () => {
		await failures(3);
		const other = await attempt({ errorMessage: "Invalid request. Check your request parameters." });
		expect(other.errorMessage).toBe("Invalid request. Check your request parameters.");

		const next = await attempt();
		expect(next.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
		expect(isRetryableAssistantError(next)).toBe(true);
	});

	test("a model change resets the silent-close breaker", async () => {
		await failures(3, { modelId: MODEL_A });
		const other = await attempt({ modelId: MODEL_B });
		expect(isRetryableAssistantError(other)).toBe(true);
		expect(other.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);

		const back = await attempt({ modelId: MODEL_A });
		expect(isRetryableAssistantError(back)).toBe(true);
		expect(back.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
	});

	test("stream and streamSimple share the configured counter", async () => {
		const first = await attempt({ via: "stream" });
		const second = await attempt({ via: "streamSimple" });
		const third = await attempt({ via: "stream" });
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(isRetryableAssistantError(second)).toBe(true);
		expect(isRetryableAssistantError(third)).toBe(false);
	});

	test("a foreign provider model is never rewritten or counted", async () => {
		for (let i = 0; i < 5; i += 1) {
			const foreign = await attempt({ modelProvider: "pi-qdiv0-unlimited" });
			expect(foreign.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
		}
		const firstNan = await attempt();
		const secondNan = await attempt();
		expect(isRetryableAssistantError(firstNan)).toBe(true);
		expect(isRetryableAssistantError(secondNan)).toBe(true);
		expect(firstNan.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
	});

	test("reasoning-only marker counting is independent of silent-close counting", async () => {
		await failures(3);
		const markerChunk = { nan_truncation: { reason: "reasoning_only_stream" } };
		const markerMessage = makeMessage({
			api: "openai-completions",
			model: MODEL_A,
			stopReason: "length",
			errorMessage: undefined,
		});
		const fakeApi: ProviderStreams = {
			stream: (_model, _context, options) => {
				const emit = options?.onProviderStreamEvent as ((chunk: unknown) => unknown) | undefined;
				void emit?.(markerChunk);
				return {
					[Symbol.asyncIterator]: async function* () {
						yield { type: "done" as const, reason: "length", message: markerMessage };
					},
					result: async () => markerMessage,
				} as unknown as AssistantMessageEventStream;
			},
			streamSimple: () => {
				throw new Error("unused");
			},
		};
		const wrapped = withReasoningOnlyStreamGuard(fakeApi);
		const stream = await wrapped.stream(
			{ id: MODEL_A, provider: "nan", api: "openai-completions" } as never,
			{ messages: [], systemPrompt: "", tools: [] } as never,
			{} as never,
		);
		const rewritten = (await stream.result()) as AssistantMessage;
		expect(rewritten.stopReason).toBe("error");
		expect(rewritten.errorMessage).toContain("attempt 1 of 2");
		expect(isRetryableAssistantError(rewritten)).toBe(true);
	});
});

// ── C4/O4: /nan-debug subtype ───────────────────────────────────────────

function makeSessionFixture(breakerError: string): string {
	const agentDir = scratch();
	const dir = join(agentDir, "sessions", "2026-12-17");
	mkdirSync(dir, { recursive: true });
	const assistant = (timestamp: string, extra: Record<string, unknown>) =>
		JSON.stringify({
			type: "message",
			timestamp,
			message: {
				role: "assistant",
				provider: "nan",
				api: "openai-responses",
				model: MODEL_A,
				content: [],
				usage: { input: 18254, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, totalTokens: 18254 },
				stopReason: "error",
				timestamp: Date.parse(timestamp),
				...extra,
			},
		});
	const lines = [
		JSON.stringify({
			type: "session",
			version: 3,
			id: "s116",
			cwd: "/home/agent/project",
			timestamp: "2026-12-17T19:30:00.000Z",
		}),
		assistant("2026-12-17T19:37:46.375Z", {
			errorMessage: ORIGINAL_PI_AI_ERROR,
			responseId: "resp_raw_116",
			durationMs: 14_151,
		}),
		assistant("2026-12-17T19:45:00.000Z", {
			errorMessage: breakerError,
			durationMs: 14_151,
		}),
		assistant("2026-12-17T19:46:00.000Z", {
			api: "openai-completions",
			errorMessage:
				"NaN timed out the stream before any answer content (reasoning-only stream guard: attempt 1 of 2; NaN's reasoning-only cap closed the turn and it was not billed). Original finish_reason: length.",
		}),
		assistant("2026-12-17T19:47:00.000Z", {
			errorMessage: "fetch failed: ETIMEDOUT waiting 120s for proxy headers",
		}),
	];
	writeFileSync(join(dir, "2026-12-17T19-30-00-000Z_a.jsonl"), `${lines.join("\n")}\n`);

	const attempt = {
		kind: "attempt",
		request_id: "req-116",
		attempt_n: 1,
		model: MODEL_A,
		started_at: "2026-12-17T19:37:32.224Z",
		ended_at: "2026-12-17T19:37:46.375Z",
		time_to_header_ms: 14_151,
		status: 200,
		headers: { "cf-ray": "ray-116-raw", "x-litellm-call-id": "resp_g3F-116" },
		payload_bytes: 1_000,
		request: { reasoning_effort: "high", max_tokens: null, max_tokens_field: null, stream: true },
		inflight_process_at_start: 0,
		inflight_same_model_at_start: 0,
		starts_last_60s_process: 1,
		starts_last_60s_same_model: 1,
		error_type: null,
		error_code: null,
		transport_error: null,
	};
	const responseRow = {
		kind: "response",
		request_id: "req-116",
		model: MODEL_A,
		response_id: "resp_raw_116",
		created: null,
		status: 200,
		attempts: 1,
		ended_at: "2026-12-17T19:37:46.375Z",
		duration_ms: 14_151,
		request: { reasoning_effort: "high", max_tokens: null, max_tokens_field: null, stream: true },
		usage: null,
		finish_reason: null,
		error_type: null,
		error_code: null,
	};
	writeFileSync(
		join(agentDir, "nan-http-attempts.jsonl"),
		`${JSON.stringify(attempt)}\n${JSON.stringify(responseRow)}\n`,
	);
	return agentDir;
}

async function breakerErrorFromGuard(): Promise<string> {
	await failures(2);
	return (await attempt()).errorMessage ?? "";
}

describe("issue #116 — /nan-debug subtype (S4)", () => {
	test("classifies both raw pi-ai and breaker messages as transport with the new subtype, keeping status 200 and metadata counts", async () => {
		const breakerError = await breakerErrorFromGuard();
		const agentDir = makeSessionFixture(breakerError);
		const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });

		const rawTurn = report.turns.find((turn) => turn.response_id === "resp_raw_116")!;
		expect(rawTurn.error).toBe("transport");
		expect(rawTurn.error_subtype).toBe("responses_stream_without_terminal_event");
		expect(rawTurn.status).toBe(200);
		expect(rawTurn.cf_ray).toBe("ray-116-raw");
		expect(rawTurn.attempt_n).toBe(1);
		expect(rawTurn.call_id).toBe("resp_g3F-116");

		const breakerTurn = report.turns.find((turn) => turn.timestamp === "2026-12-17T19:45:00.000Z")!;
		expect(breakerTurn.error).toBe("transport");
		expect(breakerTurn.error_subtype).toBe("responses_stream_without_terminal_event");

		const reasoningOnlyTurn = report.turns.find((turn) => turn.timestamp === "2026-12-17T19:46:00.000Z")!;
		expect(reasoningOnlyTurn.error).toBe("transport");
		expect(reasoningOnlyTurn.error_subtype).toBeNull();

		const proxyTimeoutTurn = report.turns.find((turn) => turn.timestamp === "2026-12-17T19:47:00.000Z")!;
		expect(proxyTimeoutTurn.error).toBe("transport");
		expect(proxyTimeoutTurn.error_subtype).toBeNull();

		const rawErrorRow = report.errors.find((row) => row.response_id === "resp_raw_116")!;
		expect(rawErrorRow.error).toBe("transport");
		expect(rawErrorRow.error_subtype).toBe("responses_stream_without_terminal_event");
		expect(rawErrorRow.status).toBe(200);

		const metadata = report.metadata as Record<string, any>;
		expect(metadata.error_subtypes).toEqual({ responses_stream_without_terminal_event: 2 });
		expect(metadata.error_summary).toEqual({
			total: 4,
			byClass: { overflow: 0, rate_limited: 0, invalid_request: 0, transport: 4, other: 0 },
		});

		const rendered = nanRenderDebugReport(report);
		const turnsJsonl = rendered.files["turns.jsonl"]!;
		const errorsJsonl = rendered.files["errors.jsonl"]!;
		expect(turnsJsonl).toContain('"error_subtype":"responses_stream_without_terminal_event"');
		expect(errorsJsonl).toContain('"error_subtype":"responses_stream_without_terminal_event"');
		expect(rendered.files["README.md"]).toContain("responses_stream_without_terminal_event");
		expect(rendered.preview).toContain("responses_stream_without_terminal_event");
	});
});

// ── C5/O5: feedback draft subtype ───────────────────────────────────────

describe("issue #116 — feedback draft subtype (S4)", () => {
	test("includes subtype when present and stays unchanged without one", async () => {
		const breakerError = await breakerErrorFromGuard();
		const agentDir = makeSessionFixture(breakerError);
		const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });

		const rawTurn = report.turns.find((turn) => turn.response_id === "resp_raw_116")!;
		const withSubtype = composeFeedbackDraft(rawTurn, { type: "bug", clientVersion: "1.10.6" });
		expect(withSubtype.body.message).toContain("subtype=responses_stream_without_terminal_event");
		expect(withSubtype.body.message).toContain("error=transport");
		expect(withSubtype.body.message).toContain("status=200");

		const plainTurn = {
			...rawTurn,
			error_subtype: null,
			model: "qwen3.6",
			error: "invalid_request" as const,
			status: 400,
		};
		const withoutSubtype = composeFeedbackDraft(plainTurn, { type: "bug", clientVersion: "1.10.6" });
		expect(withoutSubtype.body.message).not.toContain("subtype=");
		expect(withoutSubtype.body.message).toContain("Outcome: error=invalid_request · status=400");
	});
});

// ── End-to-end provider wiring through the real pi-ai responses api ──────

function terminalEventlessSseResponse(): Response {
	const encoder = new TextEncoder();
	const event = {
		type: "response.created",
		response: {
			id: "resp_http_116",
			object: "response",
			created_at: 1,
			status: "in_progress",
			model: MODEL_A,
			output: [],
		},
	};
	return new Response(
		new ReadableStream({
			start(controller) {
				controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
				controller.close();
			},
		}),
		{
			status: 200,
			headers: {
				"content-type": "text/event-stream",
				"cf-ray": "ray-http-116",
				"x-litellm-call-id": "call-http-116",
			},
		},
	);
}

describe("issue #116 — provider wiring (S4)", () => {
	test("a responses twin runs the breaker through the real pi-ai transport and captures response headers", async () => {
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
			cacheAnomalySink: { record: () => undefined },
			responseRaySink: { record: () => undefined },
			httpAttemptSink: { record: () => undefined },
			midConvoSink: { record: () => undefined },
		});
		const model = provider.getModels().find((candidate) => candidate.id === MODEL_A)!;
		expect(String(model.api)).toBe("openai-responses");

		const call = async (): Promise<AssistantMessage> => {
			const stream = provider.streamSimple(
				model,
				normalizeContext({
					systemPrompt: "helper",
					messages: [{ role: "user", content: "hi" }] as never,
					tools: [],
				}),
				{
					apiKey: "sk-test",
					fetch: (async () => terminalEventlessSseResponse()) as unknown as typeof fetch,
				},
			);
			return (await stream.result()) as AssistantMessage;
		};

		const first = await call();
		const second = await call();
		const third = await call();

		for (const message of [first, second]) {
			expect(message.stopReason).toBe("error");
			expect(message.errorMessage).toBe(ORIGINAL_PI_AI_ERROR);
			expect(isRetryableAssistantError(message)).toBe(true);
		}
		expect(third.stopReason).toBe("error");
		expect(isRetryableAssistantError(third)).toBe(false);
		const text = third.errorMessage ?? "";
		expect(text).toContain("NaN gateway");
		expect(text).toContain("HTTP 200");
		expect(text).toContain(ORIGINAL_PI_AI_ERROR);
		expect(text).toContain("cf-ray=ray-http-116");
		expect(text).toContain("attempt_n=1");
		expect(text).toContain("call-http-116");
		expect(text).toMatch(/duration_ms=\d+/);
	});
});
