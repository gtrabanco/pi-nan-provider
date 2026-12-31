import { ensureNanCoreInstalled } from "../src/core-connection.ts";
/**
 * ACCEPTANCE TESTS — issue #73 (2026-12-17 addendum + scope correction)
 * "configurable reasoning-only circuit breaker threshold" and
 * "the breaker only ever applies to models this package's provider registers".
 *
 * Frozen corpus for docs/fix/issue-73-configurable-reasoning-breaker/SPEC.md.
 * Written before implementation: on the base tree the new config helpers do not
 * exist and the guard has no threshold option or provider scope.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { normalizeContext } from "@earendil-works/pi-ai";
import type {
	AssistantMessage,
	AssistantMessageEventStream,
	ProviderStreams,
	StreamOptions,
} from "@earendil-works/pi-ai";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

import { reasoningBreakerThresholdEnv, resolveReasoningBreakerThreshold, writeState } from "pi-provider-core";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import {
	REASONING_ONLY_BREAKER_THRESHOLD,
	resetReasoningOnlyStreamBreaker,
	withReasoningOnlyStreamGuard,
} from "pi-provider-core";

ensureNanCoreInstalled();

const NAN_REASONING_BREAKER_THRESHOLD_ENV = reasoningBreakerThresholdEnv();
const MODEL_A = "mimo-v2.6-flash";
const MODEL_B = "qwen3.6";
const THRESHOLD_ENV = "NAN_REASONING_BREAKER_THRESHOLD";

let agentDir: string;
let previousAgentDir: string | undefined;
let previousThresholdEnv: string | undefined;

beforeEach(() => {
	resetReasoningOnlyStreamBreaker();
	agentDir = mkdtempSync(join(tmpdir(), "nan73-agent-"));
	previousAgentDir = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = agentDir;
	previousThresholdEnv = process.env[THRESHOLD_ENV];
	delete process.env[THRESHOLD_ENV];
});

afterEach(() => {
	resetReasoningOnlyStreamBreaker();
	if (previousThresholdEnv === undefined) delete process.env[THRESHOLD_ENV];
	else process.env[THRESHOLD_ENV] = previousThresholdEnv;
	if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
	else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
	rmSync(agentDir, { recursive: true, force: true });
});

// ── Helpers ───────────────────────────────────────────────────────────────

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
	modelId?: string;
	/** `null` omits the field from the synthetic model object. */
	modelProvider?: string | null;
	messageProvider?: string;
	via?: "stream" | "streamSimple";
	marker?: boolean;
	stopReason?: AssistantMessage["stopReason"];
	text?: string;
	options?: { threshold?: number; providerId?: string };
	onProviderStreamEvent?: StreamOptions["onProviderStreamEvent"];
}

function makeStream(
	message: AssistantMessage,
	spec: AttemptSpec,
	options: StreamOptions | undefined,
): AssistantMessageEventStream {
	const emit = options?.onProviderStreamEvent as ((chunk: unknown, model?: unknown) => unknown) | undefined;
	if (emit && spec.marker) {
		void emit({ nan_truncation: { reason: "reasoning_only_stream" } }, undefined);
	}
	if (emit && !spec.marker) {
		void emit(
			{
				choices: [{ delta: { content: spec.text ?? "" }, finish_reason: null }],
			},
			undefined,
		);
	}
	return {
		[Symbol.asyncIterator]: async function* () {
			yield { type: "done" as const, reason: message.stopReason, message };
		},
		result: async () => message,
	} as unknown as AssistantMessageEventStream;
}

async function attempt(spec: AttemptSpec = {}): Promise<AssistantMessage> {
	const modelId = spec.modelId ?? MODEL_A;
	const messageProvider = spec.messageProvider ?? spec.modelProvider ?? "nan";
	const message = makeMessage({
		provider: messageProvider,
		model: modelId,
		stopReason: spec.stopReason ?? "length",
		content: spec.text ? [{ type: "text", text: spec.text }] : [],
	});
	const fakeApi: ProviderStreams = {
		stream: (_model, _context, options) => makeStream(message, spec, options),
		streamSimple: (_model, _context, options) => makeStream(message, spec, options),
	};
	const wrapped = spec.options
		? withReasoningOnlyStreamGuard(fakeApi, spec.options)
		: withReasoningOnlyStreamGuard(fakeApi);
	const model =
		spec.modelProvider === null
			? { id: modelId, name: modelId }
			: { id: modelId, name: modelId, provider: spec.modelProvider ?? "nan" };
	const context = { messages: [], systemPrompt: "", tools: [] };
	const stream = await (spec.via === "streamSimple" ? wrapped.streamSimple : wrapped.stream)(
		model as never,
		context as never,
		{ onProviderStreamEvent: spec.onProviderStreamEvent } as never,
	);
	return (await stream.result()) as AssistantMessage;
}

async function attemptSequence(count: number, spec: AttemptSpec = {}): Promise<AssistantMessage[]> {
	const out: AssistantMessage[] = [];
	for (let i = 0; i < count; i += 1) out.push(await attempt(spec));
	return out;
}

function errorMessageOf(message: AssistantMessage): string {
	return message.errorMessage ?? "";
}

// ── C1: config resolution (default, env override, invalid, 0/off) ────────

describe("issue #73 — config resolution (S3a, S3c-1)", () => {
	test("default threshold is 2 when neither env nor persisted config exists", async () => {
		expect(REASONING_ONLY_BREAKER_THRESHOLD).toBe(2);
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(2);
	});

	test("the env var sets a positive integer threshold (with whitespace tolerated)", async () => {
		process.env[THRESHOLD_ENV] = "5";
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(5);
		process.env[THRESHOLD_ENV] = " 1 ";
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(1);
	});

	test("invalid env values fall back to the default 2", async () => {
		for (const value of ["abc", "2.5", "-1", "0.5", "1e2", "2x", "NaN"]) {
			process.env[THRESHOLD_ENV] = value;
			expect({
				value,
				resolved: await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD),
			}).toEqual({
				value,
				resolved: 2,
			});
		}
	});

	test("0 and off (case-insensitive) disable the breaker", async () => {
		for (const value of ["0", "off", "OFF", " off "]) {
			process.env[THRESHOLD_ENV] = value;
			expect({
				value,
				resolved: await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD),
			}).toEqual({
				value,
				resolved: 0,
			});
		}
	});

	test("exports the env name it reads", async () => {
		expect(NAN_REASONING_BREAKER_THRESHOLD_ENV).toBe(THRESHOLD_ENV);
	});
});

// ── C2: persisted config + precedence ────────────────────────────────────

describe("issue #73 — persisted config resolution (S3a, S3c-1)", () => {
	test("uses reasoningBreakerThreshold from nan-provider.json when env is unset", async () => {
		await writeState({ reasoningBreakerThreshold: 4 });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(4);
	});

	test("persisted 0 disables the breaker", async () => {
		await writeState({ reasoningBreakerThreshold: 0 });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(0);
	});

	test("env wins over persisted config (including 0/off)", async () => {
		await writeState({ reasoningBreakerThreshold: 4 });
		process.env[THRESHOLD_ENV] = "6";
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(6);
		process.env[THRESHOLD_ENV] = "off";
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(0);
	});

	test("an explicitly invalid env value falls back to 2, not to the persisted value", async () => {
		await writeState({ reasoningBreakerThreshold: 4 });
		process.env[THRESHOLD_ENV] = "nonsense";
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(2);
	});

	test("invalid persisted values fall back to 2", async () => {
		await writeState({ reasoningBreakerThreshold: -3 });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(2);
		await writeState({ reasoningBreakerThreshold: 2.5 });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(2);
	});

	test("persisted string 'off' / numeric strings are parsed with the same rules", async () => {
		await writeState({ reasoningBreakerThreshold: "off" as never });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(0);
		await writeState({ reasoningBreakerThreshold: "7" as never });
		expect(await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD)).toBe(7);
	});
});

// ── C3: guard threshold ──────────────────────────────────────────────────

describe("issue #73 — guard threshold (S3a, S3c-2, S3c-5)", () => {
	test("threshold 1: attempt 1 retryable, attempt 2 non-retryable", async () => {
		const first = await attempt({ marker: true, options: { threshold: 1 } });
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(errorMessageOf(first)).toContain("attempt 1 of 1");

		const second = await attempt({ marker: true, options: { threshold: 1 } });
		expect(second.stopReason).toBe("error");
		expect(isRetryableAssistantError(second)).toBe(false);
		expect(errorMessageOf(second)).toContain(`repeated at least 2 times`);
		expect(errorMessageOf(second)).toContain(MODEL_A);
		expect(errorMessageOf(second)).toContain("deterministic");
		expect(errorMessageOf(second)).toContain("Reduce the context");
	});

	test("threshold 5: attempts 1..5 retryable, attempt 6 trips", async () => {
		for (let i = 1; i <= 5; i += 1) {
			const message = await attempt({
				marker: true,
				options: { threshold: 5 },
			});
			expect(isRetryableAssistantError(message)).toBe(true);
			expect(errorMessageOf(message)).toContain(`attempt ${i} of 5`);
		}
		const sixth = await attempt({ marker: true, options: { threshold: 5 } });
		expect(isRetryableAssistantError(sixth)).toBe(false);
		expect(errorMessageOf(sixth)).toContain("repeated at least 6 times");
		expect(errorMessageOf(sixth)).toContain(MODEL_A);
	});

	test("the default option keeps the issue #63 threshold 2", async () => {
		const first = await attempt({ marker: true });
		const second = await attempt({ marker: true });
		const third = await attempt({ marker: true });
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(isRetryableAssistantError(second)).toBe(true);
		expect(isRetryableAssistantError(third)).toBe(false);
	});

	test("a threshold whose bound collides with pi-ai status codes stays non-retryable", async () => {
		// threshold 499 would print bound 500 (a retryable status code in pi-ai).
		const messages = await attemptSequence(499, {
			marker: true,
			options: { threshold: 499 },
		});
		expect(isRetryableAssistantError(messages[498]!)).toBe(true);

		const trip = await attempt({ marker: true, options: { threshold: 499 } });
		expect(trip.stopReason).toBe("error");
		expect(isRetryableAssistantError(trip)).toBe(false);
		expect(errorMessageOf(trip)).toContain(MODEL_A);
	});

	test("stream and streamSimple share the configured threshold counter", async () => {
		const first = await attempt({
			marker: true,
			via: "stream",
			options: { threshold: 2 },
		});
		const second = await attempt({
			marker: true,
			via: "streamSimple",
			options: { threshold: 2 },
		});
		const third = await attempt({
			marker: true,
			via: "stream",
			options: { threshold: 2 },
		});
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(isRetryableAssistantError(second)).toBe(true);
		expect(isRetryableAssistantError(third)).toBe(false);
	});
});

// ── C3-c: threshold 0 disables the breaker ───────────────────────────────

describe("issue #73 — threshold 0 disables the breaker (S3a, S3c-3)", () => {
	test("every marker cut stays retryable when threshold is 0", async () => {
		const messages = await attemptSequence(10, {
			marker: true,
			options: { threshold: 0 },
		});
		for (const message of messages) {
			expect(message.stopReason).toBe("error");
			expect(isRetryableAssistantError(message)).toBe(true);
			expect(errorMessageOf(message)).toContain("reasoning-only stream guard");
			expect(errorMessageOf(message)).not.toContain("repeated at least");
		}
	});

	test("env 'off' disables through the resolved threshold", async () => {
		process.env[THRESHOLD_ENV] = "off";
		const threshold = await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD);
		const messages = await attemptSequence(6, {
			marker: true,
			options: { threshold },
		});
		expect(messages.every((message) => isRetryableAssistantError(message))).toBe(true);
	});

	test("persisted 0 disables through the resolved threshold", async () => {
		await writeState({ reasoningBreakerThreshold: 0 });
		const threshold = await resolveReasoningBreakerThreshold(REASONING_ONLY_BREAKER_THRESHOLD);
		const messages = await attemptSequence(6, {
			marker: true,
			options: { threshold },
		});
		expect(messages.every((message) => isRetryableAssistantError(message))).toBe(true);
	});
});

// ── C4: reset rules unchanged ────────────────────────────────────────────

describe("issue #73 — reset unchanged (S3b, S3c-5)", () => {
	test("a clean stream resets the counter for a configured threshold", async () => {
		await attemptSequence(6, { marker: true, options: { threshold: 5 } });
		const clean = await attempt({
			marker: false,
			stopReason: "stop",
			text: "ok",
		});
		expect(clean.stopReason).toBe("stop");

		const next = await attempt({ marker: true, options: { threshold: 5 } });
		expect(isRetryableAssistantError(next)).toBe(true);
		expect(errorMessageOf(next)).toContain("attempt 1 of 5");
	});

	test("a marker-less length cut resets the counter and stays length", async () => {
		await attemptSequence(6, { marker: true, options: { threshold: 5 } });
		const runaway = await attempt({
			marker: false,
			stopReason: "length",
			options: { threshold: 5 },
		});
		expect(runaway.stopReason).toBe("length");
		expect(runaway.errorMessage).toBeUndefined();

		const next = await attempt({ marker: true, options: { threshold: 5 } });
		expect(isRetryableAssistantError(next)).toBe(true);
		expect(errorMessageOf(next)).toContain("attempt 1 of 5");
	});

	test("a model change resets the configured breaker", async () => {
		await attemptSequence(4, {
			modelId: MODEL_A,
			marker: true,
			options: { threshold: 3 },
		});
		const other = await attempt({
			modelId: MODEL_B,
			marker: true,
			options: { threshold: 3 },
		});
		expect(isRetryableAssistantError(other)).toBe(true);
		expect(errorMessageOf(other)).toContain("attempt 1 of 3");

		const back = await attempt({
			modelId: MODEL_A,
			marker: true,
			options: { threshold: 3 },
		});
		expect(isRetryableAssistantError(back)).toBe(true);
		expect(errorMessageOf(back)).toContain("attempt 1 of 3");
	});
});

// ── C5: provider factory resolves the threshold once and wires both apis ──

function markerSseResponse(): Response {
	const encoder = new TextEncoder();
	const chunks = [
		'data: {"id":"chatcmpl-73","object":"chat.completion.chunk","created":1,"model":"qwen3.6","choices":[{"index":0,"delta":{},"finish_reason":"length"}],"usage":{"prompt_tokens":10,"completion_tokens":0,"total_tokens":10},"nan_truncation":{"reason":"reasoning_only_stream"}}\n\n',
		"data: [DONE]\n\n",
	];
	return new Response(
		new ReadableStream({
			start(controller) {
				for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
				controller.close();
			},
		}),
		{ status: 200, headers: { "content-type": "text/event-stream" } },
	);
}

async function runProviderStream(
	provider: Awaited<ReturnType<typeof createNanCompatibleProvider>>,
	model: Parameters<typeof provider.stream>[0],
	fetchImpl: typeof fetch,
): Promise<AssistantMessage> {
	const stream = provider.stream(
		model,
		normalizeContext({
			systemPrompt: "helper",
			messages: [{ role: "user", content: "hi" }] as never,
			tools: [],
		}),
		{ apiKey: "sk-test", fetch: fetchImpl },
	);
	for await (const _event of stream) {
		// consume to terminal
	}
	return (await stream.result()) as AssistantMessage;
}

describe("issue #73 — provider build wiring (S3c-2)", () => {
	test("env threshold 1 is resolved and applied through the real provider", async () => {
		process.env[THRESHOLD_ENV] = "1";
		const fetchImpl = (async () => markerSseResponse()) as unknown as typeof fetch;
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
			fetchImpl,
		});
		const model = provider.getModels().find((candidate) => candidate.id === MODEL_B)!;
		resetReasoningOnlyStreamBreaker();

		const first = await runProviderStream(provider, model, fetchImpl);
		expect(first.stopReason).toBe("error");
		expect(isRetryableAssistantError(first)).toBe(true);
		expect(errorMessageOf(first)).toContain("attempt 1 of 1");

		const second = await runProviderStream(provider, model, fetchImpl);
		expect(second.stopReason).toBe("error");
		expect(isRetryableAssistantError(second)).toBe(false);
		expect(errorMessageOf(second)).toContain(MODEL_B);
	});

	test("a foreign provider's model is never rewritten through the factory", async () => {
		const fetchImpl = (async () => markerSseResponse()) as unknown as typeof fetch;
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
			fetchImpl,
		});
		const model = provider.getModels().find((candidate) => candidate.id === MODEL_B)!;
		const foreign = { ...model, provider: "pi-qdiv0-unlimited" };
		resetReasoningOnlyStreamBreaker();

		const message = await runProviderStream(provider, foreign as never, fetchImpl);
		expect(message.stopReason).toBe("length");
		expect(message.errorMessage).toBeUndefined();
	});
});

// ── C6: provider scope + no new public export ────────────────────────────

describe("issue #73 — provider scope (S4a, S4b)", () => {
	test("a model served by another provider is never rewritten and never counted", async () => {
		const foreign = await attemptSequence(5, {
			modelId: MODEL_A,
			modelProvider: "pi-qdiv0-unlimited",
			messageProvider: "pi-qdiv0-unlimited",
			marker: true,
			options: { threshold: 2, providerId: "nan" },
		});
		for (const message of foreign) {
			expect(message.stopReason).toBe("length");
			expect(message.errorMessage).toBeUndefined();
		}

		// The foreign attempts must not have advanced this provider's breaker.
		const own = await attempt({
			modelId: MODEL_A,
			marker: true,
			options: { threshold: 2, providerId: "nan" },
		});
		expect(isRetryableAssistantError(own)).toBe(true);
		expect(errorMessageOf(own)).toContain("attempt 1 of 2");
	});

	test("a mismatched terminal message provider is not rewritten", async () => {
		const message = await attempt({
			modelId: MODEL_A,
			modelProvider: null,
			messageProvider: "some-other-provider",
			marker: true,
			options: { threshold: 2, providerId: "nan" },
		});
		expect(message.stopReason).toBe("length");
		expect(message.errorMessage).toBeUndefined();
	});

	test("the configured provider id is the scope, not a hard-coded nan string", async () => {
		const own = await attempt({
			modelId: MODEL_A,
			modelProvider: "helmcode",
			messageProvider: "helmcode",
			marker: true,
			options: { threshold: 1, providerId: "helmcode" },
		});
		expect(own.stopReason).toBe("error");
		expect(isRetryableAssistantError(own)).toBe(true);

		const nan = await attempt({
			modelId: MODEL_A,
			modelProvider: "nan",
			messageProvider: "nan",
			marker: true,
			options: { threshold: 1, providerId: "helmcode" },
		});
		expect(nan.stopReason).toBe("length");
		expect(nan.errorMessage).toBeUndefined();
	});
});

describe("issue #73 — no new public export surface (S4c)", () => {
	test("src/index.ts exports no breaker threshold/config symbol", async () => {
		const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
		expect(indexSource).not.toContain("withReasoningOnlyStreamGuard");
		expect(indexSource).not.toContain("resolveReasoningBreakerThreshold");
		expect(indexSource).not.toContain("NAN_REASONING_BREAKER_THRESHOLD");
	});
});
