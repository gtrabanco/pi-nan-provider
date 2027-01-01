import { ensureNanCoreInstalled } from "../src/core-connection.ts";
/**
 * ACCEPTANCE TESTS — issue #119
 * `/nan-feedback`: deterministic flow over `POST /v1/feedback` (burst + 503
 * busy in the contract, command + tool + thin published skill, configurable
 * feedback model in `/nan-settings`).
 *
 * Frozen-failure corpus for docs/fix/issue-119-nan-feedback-flow/SPEC.md
 * (O1–O12). Every network/LLM surface is injected; the preloaded
 * test/network-guard.ts keeps accidental live calls loud.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext, ToolDefinition } from "@earendil-works/pi-coding-agent";

import {
	NAN_FEEDBACK_FILE,
	formatFeedbackResult,
	feedbackRateLimit,
	readFeedbackSends,
	sendFeedback,
	type FeedbackRequestBody,
	type FeedbackSendRecord,
} from "../src/nan-feedback.ts";
import { nanBuildDebugReport, type DebugTurn } from "../src/debug-report.ts";
import { type HttpAttemptRecord, type HttpResponseRecord, httpAttemptsFile } from "pi-provider-core";
import {
	DEFAULT_FEEDBACK_MODEL,
	FEEDBACK_MODEL_INHERIT,
	buildFeedbackTurnIndex,
	checkFeedbackSendLimit,
	containsFeedbackSecret,
	parseFeedbackCommandArgs,
	prepareFeedbackDraft,
	resolveFeedbackModel,
	runFeedbackFlow,
	type FeedbackCompleteFn,
	type FeedbackContextLike,
	type FeedbackModelRegistryLike,
} from "../src/feedback-flow.ts";
import { registerNanFeedbackCommand, registerNanSettingsCommand } from "../src/feedback-command.ts";
import { nanFeedbackTool } from "../src/nan-tool-defs.ts";
import { readFeedbackModelSetting, readState, stateFile, writeFeedbackModelSetting } from "pi-provider-core";
import { nanMediaTools } from "../src/nan-tool-defs.ts";

ensureNanCoreInstalled();

const HTTP_ATTEMPTS_FILE = httpAttemptsFile();
const NAN_STATE_FILE = stateFile();
const NOW = new Date("2026-12-18T12:00:00.000Z");
const PROMPT_LITERAL = "PROMPT-SECRET-119";
const RESPONSE_LITERAL = "COMPLETION-SECRET-119";
const CWD_SECRET = "/home/agent/projects/client-secret-119";

let scratchDirs: string[] = [];
function scratch(prefix = "nan119-"): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	scratchDirs.push(dir);
	return dir;
}

const savedEnv = new Map<string, string | undefined>();
function setEnv(key: string, value: string | undefined): void {
	if (!savedEnv.has(key)) savedEnv.set(key, process.env[key]);
	if (value === undefined) delete process.env[key];
	else process.env[key] = value;
}

beforeEach(() => {
	savedEnv.clear();
});

afterEach(() => {
	for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
	scratchDirs = [];
	for (const [key, value] of savedEnv) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

// ── debug fixture ─────────────────────────────────────────────────────────

function attempt(overrides: Partial<HttpAttemptRecord>): HttpAttemptRecord {
	return {
		kind: "attempt",
		request_id: "req-1",
		attempt_n: 1,
		model: "qwen3.6",
		started_at: "2026-12-18T10:00:00.000Z",
		ended_at: "2026-12-18T10:00:00.900Z",
		time_to_header_ms: 900,
		status: 400,
		headers: {},
		payload_bytes: 100,
		request: null,
		inflight_process_at_start: 0,
		inflight_same_model_at_start: 0,
		starts_last_60s_process: 1,
		starts_last_60s_same_model: 1,
		error_type: "invalid_request_error",
		error_code: "invalid_request",
		transport_error: null,
		...overrides,
	};
}

function response(overrides: Partial<HttpResponseRecord>): HttpResponseRecord {
	return {
		kind: "response",
		request_id: "req-ok",
		model: "glm5.3-flash",
		response_id: "chatcmpl-ok",
		created: 1765450000,
		status: 200,
		attempts: 1,
		ended_at: "2026-12-18T10:10:00.000Z",
		duration_ms: 900,
		request: null,
		usage: null,
		finish_reason: "stop",
		error_type: null,
		error_code: null,
		...overrides,
	};
}

function sessionFixture(agentDir: string): void {
	const sessions = join(agentDir, "sessions", "--home-agent-projects-client-secret--");
	mkdirSync(sessions, { recursive: true });
	const sessionFile = join(sessions, "2026-12-18T09-00-00-000Z_a.jsonl");
	const turn = (message: Record<string, unknown>, timestamp: string) =>
		JSON.stringify({ type: "message", timestamp, message });

	writeFileSync(
		sessionFile,
		[
			JSON.stringify({ type: "session", version: 3, id: "a", cwd: CWD_SECRET, timestamp: "2026-12-18T09:00:00.000Z" }),
			JSON.stringify({ type: "message", message: { role: "user", content: PROMPT_LITERAL } }),
			turn(
				{
					role: "assistant",
					provider: "nan",
					api: "openai-completions",
					model: "qwen3.6",
					usage: { input: 400, output: 0, totalTokens: 400 },
					stopReason: "error",
					errorMessage:
						'400 {"error":{"message":"Invalid request. Check your request parameters.","type":"invalid_request_error","code":"invalid_request"}}',
					timestamp: Date.parse("2026-12-18T10:00:00.000Z"),
					durationMs: 7000,
					content: [{ type: "text", text: RESPONSE_LITERAL }],
				},
				"2026-12-18T10:00:00.000Z",
			),
			turn(
				{
					role: "assistant",
					provider: "nan",
					api: "openai-completions",
					model: "gemma4",
					usage: { input: 200, output: 0, totalTokens: 200 },
					stopReason: "error",
					errorMessage: "stream ended without finish_reason",
					timestamp: Date.parse("2026-12-18T10:05:00.000Z"),
					durationMs: 1000,
					content: [{ type: "text", text: RESPONSE_LITERAL }],
				},
				"2026-12-18T10:05:00.000Z",
			),
			turn(
				{
					role: "assistant",
					provider: "nan",
					api: "openai-completions",
					model: "glm5.3-flash",
					responseId: "chatcmpl-ok",
					usage: { input: 100, output: 10, totalTokens: 110 },
					stopReason: "stop",
					timestamp: Date.parse("2026-12-18T10:10:00.000Z"),
					durationMs: 900,
					content: [{ type: "text", text: RESPONSE_LITERAL }],
				},
				"2026-12-18T10:10:00.000Z",
			),
			"",
		].join("\n"),
	);

	writeFileSync(
		join(agentDir, HTTP_ATTEMPTS_FILE),
		[
			JSON.stringify(
				attempt({
					request_id: "req-fail",
					model: "qwen3.6",
					headers: { "x-litellm-call-id": "litellm-119", "cf-ray": "ray-119" },
					started_at: "2026-12-18T10:00:00.000Z",
					ended_at: "2026-12-18T10:00:00.890Z",
				}),
			),
			JSON.stringify(
				attempt({
					request_id: "req-ok",
					model: "glm5.3-flash",
					status: 200,
					headers: { "x-litellm-call-id": "litellm-ok" },
					started_at: "2026-12-18T10:10:00.000Z",
					ended_at: "2026-12-18T10:10:00.900Z",
				}),
			),
			JSON.stringify(response({})),
			"",
		].join("\n"),
	);
}

async function fixtureTurns(agentDir: string): Promise<DebugTurn[]> {
	sessionFixture(agentDir);
	const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });
	return report.turns;
}

// ── fake LLM / registry ───────────────────────────────────────────────────

function assistantText(text: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
		api: "openai-completions",
		provider: "nan",
		model: DEFAULT_FEEDBACK_MODEL(),
		usage: {
			input: 1,
			output: 1,
			cacheRead: 0,
			cacheWrite: 0,
			reasoning: 0,
			totalTokens: 2,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: Date.now(),
		...overrides,
	};
}

interface FakeRegistryOptions {
	authOk?: boolean;
	models?: Record<string, { id: string; provider: string }>;
	complete?: FeedbackCompleteFn;
	getApiKeyAndHeaders?: () => Promise<{ ok: boolean; error?: string }>;
}

function fakeRegistry(options: FakeRegistryOptions = {}) {
	const calls: Array<{ model: { id: string; provider: string }; context: unknown }> = [];
	const models = options.models ?? {
		"qwen4-35b-a3b": { id: "qwen4-35b-a3b", provider: "nan" },
		"qwen3.6": { id: "qwen3.6", provider: "nan" },
		"qwen3.8-flash": { id: "qwen3.8-flash", provider: "nan" },
	};
	const registry: FeedbackModelRegistryLike = {
		find(provider: string, id: string) {
			const model = models[id];
			return model !== undefined && model.provider === provider ? model : undefined;
		},
		getAll() {
			return Object.values(models);
		},
		hasConfiguredAuth() {
			return options.authOk ?? true;
		},
		getApiKeyAndHeaders:
			options.getApiKeyAndHeaders ??
			(async () => (options.authOk === false ? { ok: false, error: "No API key found" } : { ok: true })),
		complete: async (model: { id: string; provider: string }, context: FeedbackContextLike) => {
			calls.push({ model, context });
			if (options.complete) return options.complete(model, context);
			return assistantText(JSON.stringify({ turn_id: "unused", type: "bug", message: "unused" }));
		},
	} as FeedbackModelRegistryLike;
	return { registry, calls };
}

function llmCompleteReturning(
	payload: unknown,
	options: { calls?: Array<{ model: unknown; context: unknown }>; stopReason?: string } = {},
): FeedbackCompleteFn {
	return async (model, context) => {
		options.calls?.push({ model, context });
		const text = typeof payload === "string" ? payload : JSON.stringify(payload);
		return assistantText(text, options.stopReason ? { stopReason: options.stopReason } : {});
	};
}

function requestBodyOf(init: RequestInit): FeedbackRequestBody {
	return JSON.parse(String(init.body)) as FeedbackRequestBody;
}

function fetchSequence(responses: Array<{ status: number; body?: unknown; headers?: Record<string, string> }>) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	let index = 0;
	const impl = (async (url: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(url), init: init ?? {} });
		const next = responses[Math.min(index, responses.length - 1)]!;
		index += 1;
		return new Response(JSON.stringify(next.body ?? {}), {
			status: next.status,
			headers: { "content-type": "application/json", ...(next.headers ?? {}) },
		});
	}) as unknown as typeof fetch;
	return { impl, calls };
}

function okFeedbackFetch(id = "fb_01jf3k8x2q9w7m4n6p5r0t1v8z") {
	return fetchSequence([{ status: 201, body: { id, message: "Thanks for your feedback!" } }]);
}

function record(sentAt: Date, reporter: "agent" | "human" = "agent"): FeedbackSendRecord {
	return {
		sent_at: sentAt.toISOString(),
		reporter,
		type: "bug",
		model: "qwen3.6",
		status: 201,
		ok: true,
	};
}

// ── fake pi/ctx ───────────────────────────────────────────────────────────

function fakePi() {
	const commands: Array<{ name: string; handler: (args: string, ctx: unknown) => Promise<void> }> = [];
	const pi = {
		registerCommand: (name: string, definition: { handler: (args: string, ctx: unknown) => Promise<void> }) => {
			commands.push({ name, ...definition });
		},
	} as unknown as ExtensionAPI;
	return { pi, commands };
}

function fakeCtx(
	options: { confirmed?: boolean; input?: string | undefined; modelRegistry?: unknown; model?: unknown } = {},
) {
	const notifications: Array<{ message: string; level: string }> = [];
	const confirmations: Array<{ title: string; message: string }> = [];
	const inputs: Array<{ title: string; placeholder?: string }> = [];
	const order: string[] = [];
	const ctx = {
		ui: {
			notify: (message: string, level: string) => {
				notifications.push({ message, level });
				if (message.includes("Feedback draft")) order.push("draft");
			},
			confirm: async (title: string, message: string) => {
				confirmations.push({ title, message });
				order.push("confirm");
				return options.confirmed ?? true;
			},
			input: async (title: string, placeholder?: string) => {
				inputs.push({ title, placeholder });
				order.push("input");
				return options.input;
			},
		},
		modelRegistry: options.modelRegistry ?? fakeRegistry().registry,
		model: options.model,
	} as unknown as ExtensionCommandContext;
	return { ctx, notifications, confirmations, inputs, order };
}

// ── contract: burst / in-flight / 503 / 403 ───────────────────────────────

describe("issue #119 — shared feedback contract (S3, S9-C3)", () => {
	test("five sends are allowed immediately; the sixth waits 10 s; a 10 s gap refills the burst slot", async () => {
		for (let count = 0; count < 5; count += 1) {
			const records = Array.from({ length: count }, () => record(NOW));
			const limit = feedbackRateLimit(records, "agent", NOW);
			expect(limit.allowed, `${count} sends`).toBe(true);
			expect(limit.burstWaitMs, `${count} sends`).toBe(0);
		}
		const five = Array.from({ length: 5 }, () => record(NOW));
		const sixth = feedbackRateLimit(five, "agent", NOW);
		expect(sixth.allowed).toBe(false);
		expect(sixth.burstWaitMs).toBeGreaterThan(0);
		expect(sixth.burstWaitMs).toBeLessThanOrEqual(10_000);

		const afterTenSeconds = feedbackRateLimit(five, "agent", new Date(NOW.getTime() + 10_000));
		expect(afterTenSeconds.allowed).toBe(true);
		expect(afterTenSeconds.burstWaitMs).toBe(0);

		// A slow history never consumes the burst budget.
		const spaced = Array.from({ length: 8 }, (_, index) => record(new Date(NOW.getTime() - (8 - index) * 60_000)));
		const slow = feedbackRateLimit(spaced, "agent", NOW);
		expect(slow.allowed).toBe(true);
		expect(slow.burstWaitMs).toBe(0);
	});

	test("a second request while one is in flight is refused before any fetch", async () => {
		let release!: (value: Response) => void;
		let calls = 0;
		const pending = new Promise<Response>((resolvePromise) => {
			release = resolvePromise;
		});
		const fetchImpl = (async () => {
			calls += 1;
			return pending;
		}) as unknown as typeof fetch;
		const body: FeedbackRequestBody = {
			type: "bug",
			message: "hello",
			reporter: "agent",
			client: { name: "pi-nan-provider", version: "1.10.7" },
			model: "qwen3.6",
		};

		const first = sendFeedback({ apiKey: "sk-test", body, fetchImpl });
		const second = await sendFeedback({ apiKey: "sk-test", body, fetchImpl });
		expect(second.ok).toBe(false);
		if (!second.ok) expect(second.code).toBe("in_flight");
		expect(calls).toBe(1);
		expect(formatFeedbackResult(second)).toContain("in flight");

		release(new Response(JSON.stringify({ id: "fb_x", message: "ok" }), { status: 201 }));
		const firstResult = await first;
		expect(firstResult.ok).toBe(true);
		calls = 0;
		const after = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: okFeedbackFetch().impl });
		expect(after.ok).toBe(true);
	});

	test("503 busy is retried once after Retry-After; 403, 429 and attachments_unavailable are not retried", async () => {
		const body: FeedbackRequestBody = {
			type: "bug",
			message: "hello",
			reporter: "agent",
			client: { name: "pi-nan-provider", version: "1.10.7" },
			model: "qwen3.6",
		};

		const sleeps: number[] = [];
		const sequence = fetchSequence([
			{ status: 503, body: { error: { code: "busy", message: "busy" } }, headers: { "retry-after": "7" } },
			{ status: 201, body: { id: "fb_retry", message: "accepted" } },
		]);
		const retried = await sendFeedback({
			apiKey: "sk-test",
			body,
			fetchImpl: sequence.impl,
			sleep: async (ms) => {
				sleeps.push(ms);
			},
		});
		expect(retried.ok).toBe(true);
		expect(sequence.calls).toHaveLength(2);
		expect(sleeps).toEqual([7_000]);

		const defaultWaitSleeps: number[] = [];
		const defaultWait = fetchSequence([
			{ status: 503, body: { error: { code: "busy" } } },
			{ status: 201, body: { id: "fb_retry2", message: "accepted" } },
		]);
		const defaultRetry = await sendFeedback({
			apiKey: "sk-test",
			body,
			fetchImpl: defaultWait.impl,
			sleep: async (ms) => {
				defaultWaitSleeps.push(ms);
			},
		});
		expect(defaultRetry.ok).toBe(true);
		expect(defaultWaitSleeps).toEqual([5_000]);

		const twice = fetchSequence([
			{ status: 503, body: { error: { code: "busy" } }, headers: { "retry-after": "1" } },
			{ status: 503, body: { error: { code: "busy" } }, headers: { "retry-after": "1" } },
		]);
		const stillBusy = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: twice.impl, sleep: async () => {} });
		expect(stillBusy.ok).toBe(false);
		expect(twice.calls).toHaveLength(2);

		for (const noRetry of [
			{
				label: "403 entitlement_required",
				response: { status: 403, body: { error: { code: "entitlement_required", message: "no plan" } } },
			},
			{
				label: "429 rate_limited",
				response: {
					status: 429,
					body: { error: { code: "rate_limited", message: "slow" } },
					headers: { "retry-after": "10" },
				},
			},
			{
				label: "503 attachments_unavailable",
				response: {
					status: 503,
					body: { error: { code: "attachments_unavailable", message: "no attachments" } },
					headers: { "retry-after": "5" },
				},
			},
			{
				label: "503 server_error",
				response: {
					status: 503,
					body: { error: { code: "server_error", message: "not busy" } },
					headers: { "retry-after": "5" },
				},
			},
		]) {
			const sequenceOne = fetchSequence([noRetry.response]);
			const sleepsOne: number[] = [];
			const result = await sendFeedback({
				apiKey: "sk-test",
				body,
				fetchImpl: sequenceOne.impl,
				sleep: async (ms) => {
					sleepsOne.push(ms);
				},
			});
			expect(result.ok, noRetry.label).toBe(false);
			expect(sequenceOne.calls, noRetry.label).toHaveLength(1);
			expect(sleepsOne, noRetry.label).toEqual([]);
		}

		const forbidden = fetchSequence([
			{ status: 403, body: { error: { code: "entitlement_required", message: "no plan" } } },
		]);
		const denied = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: forbidden.impl });
		expect(denied.ok).toBe(false);
		const message = formatFeedbackResult(denied);
		expect(message).toContain("paid subscription");
		expect(message.toLowerCase()).toContain("token pack");
		expect(message).toContain("not retried");
	});
});

// ── core: compact index, one LLM call, validation, evidence fields ────────

describe("issue #119 — deterministic core (S4, S8, S9-C2)", () => {
	test("the compact index never carries prompt/completion content and the LLM is called exactly once", async () => {
		const agentDir = scratch();
		const llmCalls: Array<{ model: unknown; context: unknown }> = [];
		const { registry } = fakeRegistry();
		// First discover the turn id the fixture produces, then answer with it.
		const turns = await fixtureTurns(agentDir);
		const failed = turns.find((turn) => turn.model === "qwen3.6")!;
		const completeWithId: FeedbackCompleteFn = async (model, context) => {
			llmCalls.push({ model, context });
			return assistantText(
				JSON.stringify({
					turn_id: failed.turn_id,
					type: "model_quality",
					message: "The model returned a broken tool call.",
				}),
			);
		};

		const prepared = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "the tool call arguments came back cut in half",
			reporter: "agent",
			clientVersion: "1.10.7",
			modelRegistry: registry,
			complete: completeWithId,
		});
		expect(prepared.ok).toBe(true);
		if (!prepared.ok) return;
		expect(llmCalls).toHaveLength(1);
		expect(llmCalls[0]!.model).toEqual({ id: DEFAULT_FEEDBACK_MODEL(), provider: "nan" });
		const serializedContext = JSON.stringify(llmCalls[0]!.context);
		expect(serializedContext).toContain(failed.turn_id);
		expect(serializedContext).toContain("qwen3.6");
		expect(serializedContext).toContain(failed.timestamp);
		expect(serializedContext).toContain("error");
		expect(serializedContext).toContain("status");
		expect(serializedContext).toContain("finish_reason");
		expect(serializedContext).not.toContain(PROMPT_LITERAL);
		expect(serializedContext).not.toContain(RESPONSE_LITERAL);
		expect(serializedContext).not.toContain(CWD_SECRET);
		expect(prepared.draft.body).toEqual({
			type: "model_quality",
			message: "The model returned a broken tool call.",
			reporter: "agent",
			client: { name: "pi-nan-provider", version: "1.10.7" },
			model: "qwen3.6",
			request_id: "litellm-119",
		});
	});

	test("LLM attempts to set request_id/model/client/reporter are ignored; an uncaptured call id omits request_id", async () => {
		const agentDir = scratch();
		const turns = await fixtureTurns(agentDir);
		const noCallId = turns.find((turn) => turn.model === "gemma4")!;
		expect(noCallId.call_id).toBeNull();
		const { registry } = fakeRegistry();
		const prepared = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "report the newest transport cut",
			reporter: "agent",
			clientVersion: "1.10.7",
			modelRegistry: registry,
			complete: llmCompleteReturning({
				turn_id: noCallId.turn_id,
				type: "bug",
				message: "Transport stream ended without a finish reason.",
				request_id: "llm-forged-request-id",
				model: "evil-model",
				reporter: "human",
				client: { name: "evil", version: "9.9.9" },
			}),
		});
		expect(prepared.ok).toBe(true);
		if (!prepared.ok) return;
		const body = prepared.draft.body;
		expect(body.request_id).toBeUndefined();
		expect("request_id" in body).toBe(false);
		expect(body.model).toBe("gemma4");
		expect(body.reporter).toBe("agent");
		expect(body.client).toEqual({ name: "pi-nan-provider", version: "1.10.7" });
		expect(JSON.stringify(body)).not.toContain("llm-forged");
		expect(JSON.stringify(body)).not.toContain("evil");
	});

	test("strict validation rejects unknown turns, invalid types, bad lengths, secrets and LLM errors", async () => {
		const agentDir = scratch();
		const turns = await fixtureTurns(agentDir);
		const turnId = turns[0]!.turn_id;
		const { registry } = fakeRegistry();

		const cases: Array<{ payload: unknown; overrides?: Record<string, unknown>; expected: string }> = [
			{ payload: { turn_id: "no-such-turn", type: "bug", message: "valid" }, expected: "turn_id" },
			{ payload: { turn_id: turnId, type: "nope", message: "valid" }, expected: "type" },
			{ payload: { turn_id: turnId, type: "bug", message: "" }, expected: "message" },
			{ payload: { turn_id: turnId, type: "bug", message: "x".repeat(4001) }, expected: "message" },
			{ payload: { turn_id: turnId, type: "bug", message: "my key is sk-live-secret123" }, expected: "secret" },
			{ payload: { turn_id: turnId, type: "bug", message: "header Bearer abcdef1234567890" }, expected: "secret" },
			{ payload: "not json", expected: "json" },
		];
		for (const item of cases) {
			const result = await prepareFeedbackDraft({
				agentDir,
				now: NOW,
				description: "report a problem",
				modelRegistry: registry,
				complete: llmCompleteReturning(item.payload, item.overrides),
			});
			const label = JSON.stringify(item.payload);
			expect(result.ok, label).toBe(false);
			if (!result.ok) expect(result.message.toLowerCase(), label).toContain(item.expected);
		}

		const errored = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "report a problem",
			modelRegistry: registry,
			complete: llmCompleteReturning({ turn_id: turnId, type: "bug", message: "valid" }, { stopReason: "error" }),
		});
		expect(errored.ok).toBe(false);
		if (!errored.ok) expect(errored.code).toBe("llm_error");

		const noTurnsDir = scratch();
		sessionFixture(noTurnsDir);
		const noTurns = await prepareFeedbackDraft({
			agentDir: noTurnsDir,
			now: new Date("2026-12-30T12:00:00.000Z"),
			description: "nothing in window",
			modelRegistry: registry,
			complete: llmCompleteReturning({ turn_id: turnId, type: "bug", message: "valid" }),
		});
		expect(noTurns.ok).toBe(false);
		if (!noTurns.ok) expect(noTurns.code).toBe("no_turns");

		expect(containsFeedbackSecret("key sk-abc")).toBe(true);
		expect(containsFeedbackSecret("a normal bug report")).toBe(false);
	});

	test("the turn index carries only the compact evidence fields", async () => {
		const agentDir = scratch();
		const turns = await fixtureTurns(agentDir);
		const index = buildFeedbackTurnIndex(turns);
		expect(index).toHaveLength(turns.length);
		for (const entry of index) {
			expect(Object.keys(entry).sort(), entry.turn_id).toEqual([
				"error",
				"error_subtype",
				"finish_reason",
				"model",
				"status",
				"timestamp",
				"turn_id",
			]);
			expect(JSON.stringify(entry), entry.turn_id).not.toContain(PROMPT_LITERAL);
			expect(JSON.stringify(entry), entry.turn_id).not.toContain(RESPONSE_LITERAL);
		}
	});
});

// ── model resolution and /nan-settings ────────────────────────────────────

describe("issue #119 — feedback model + /nan-settings (S7, S8, S9-C4)", () => {
	test("default is qwen4-35b-a3b; persisted override and inherit resolve, missing/no-auth fail loudly", async () => {
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		expect(await readFeedbackModelSetting()).toBe("qwen4-35b-a3b");
		expect(DEFAULT_FEEDBACK_MODEL()).toBe("qwen4-35b-a3b");

		const { registry } = fakeRegistry();
		const defaultResolved = await resolveFeedbackModel({ modelRegistry: registry });
		expect(defaultResolved.modelId).toBe("qwen4-35b-a3b");

		await writeFeedbackModelSetting("qwen3.6");
		expect(await readFeedbackModelSetting()).toBe("qwen3.6");
		const override = await resolveFeedbackModel({ modelRegistry: registry });
		expect(override.modelId).toBe("qwen3.6");

		await writeFeedbackModelSetting(FEEDBACK_MODEL_INHERIT);
		const inherit = await resolveFeedbackModel({
			modelRegistry: registry,
			sessionModel: { id: "session-model-x", provider: "nan" },
		});
		expect(inherit.modelId).toBe("session-model-x");

		await expect(resolveFeedbackModel({ modelRegistry: registry, sessionModel: undefined })).rejects.toThrow(
			/inherit/i,
		);

		await writeFeedbackModelSetting("not-a-catalog-model");
		await expect(resolveFeedbackModel({ modelRegistry: registry })).rejects.toThrow(/not-a-catalog-model/);

		await writeFeedbackModelSetting(DEFAULT_FEEDBACK_MODEL());
		const noModelRegistry = { ...fakeRegistry().registry, find: () => undefined } as FeedbackModelRegistryLike;
		await expect(resolveFeedbackModel({ modelRegistry: noModelRegistry })).rejects.toThrow(/qwen4-35b-a3b/);

		const noAuthRegistry = fakeRegistry({ authOk: false }).registry;
		await expect(resolveFeedbackModel({ modelRegistry: noAuthRegistry })).rejects.toThrow(/auth/i);
		expect((await readState()).feedbackModel).toBe(DEFAULT_FEEDBACK_MODEL());
	});

	test("the LLM call uses the persisted override or the session model for inherit", async () => {
		const agentDir = scratch();
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		sessionFixture(agentDir);
		const turns = await fixtureTurns(agentDir);
		const turnId = turns[0]!.turn_id;

		await writeFeedbackModelSetting("qwen3.6");
		const calls: Array<{ model: { id: string; provider: string }; context: unknown }> = [];
		const { registry } = fakeRegistry();
		const override = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "report it",
			modelRegistry: registry,
			complete: llmCompleteReturning({ turn_id: turnId, type: "bug", message: "valid" }, { calls }),
		});
		expect(override.ok).toBe(true);
		expect(calls[0]!.model.id).toBe("qwen3.6");

		await writeFeedbackModelSetting(FEEDBACK_MODEL_INHERIT);
		const inheritCalls: Array<{ model: { id: string; provider: string }; context: unknown }> = [];
		const inherit = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "report it",
			modelRegistry: registry,
			sessionModel: { id: "session-model-y", provider: "nan" },
			complete: llmCompleteReturning({ turn_id: turnId, type: "bug", message: "valid" }, { calls: inheritCalls }),
		});
		expect(inherit.ok).toBe(true);
		expect(inheritCalls[0]!.model.id).toBe("session-model-y");

		await writeFeedbackModelSetting("qwen3.8-flash");
		const missing = await prepareFeedbackDraft({
			agentDir,
			now: NOW,
			description: "report it",
			modelRegistry: { ...registry, find: () => undefined } as FeedbackModelRegistryLike,
			complete: llmCompleteReturning({ turn_id: turnId, type: "bug", message: "valid" }),
		});
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.message).toContain("qwen3.8-flash");
	});

	test("/nan-settings shows, validates and persists feedbackModel", async () => {
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		const { pi, commands } = fakePi();
		registerNanSettingsCommand(pi);
		const settings = commands.find((command) => command.name === "nan-settings")!;
		const { ctx, notifications } = fakeCtx();

		await settings.handler("", ctx);
		expect(notifications.at(-1)!.message).toContain("qwen4-35b-a3b");
		expect(notifications.at(-1)!.message).toContain("default");

		await settings.handler("feedbackModel qwen3.6", ctx);
		expect(await readFeedbackModelSetting()).toBe("qwen3.6");
		expect(existsSync(join(stateDir, NAN_STATE_FILE))).toBe(true);
		expect((await readState()).feedbackModel).toBe("qwen3.6");
		expect(notifications.at(-1)!.message).toContain("qwen3.6");

		await settings.handler("feedbackModel inherit", ctx);
		expect(await readFeedbackModelSetting()).toBe(FEEDBACK_MODEL_INHERIT);

		await settings.handler("feedbackModel not-a-catalog-model", ctx);
		expect(await readFeedbackModelSetting()).toBe(FEEDBACK_MODEL_INHERIT);
		expect(notifications.at(-1)!.level).toBe("warning");
		expect(notifications.at(-1)!.message).toContain("not-a-catalog-model");
	});
});

// ── command flow ──────────────────────────────────────────────────────────

describe("issue #119 — /nan-feedback command (S5, S9-C1)", () => {
	async function setup(options: { confirmed?: boolean; input?: string } = {}) {
		const agentDir = scratch();
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		const turns = await fixtureTurns(agentDir);
		const failed = turns.find((turn) => turn.model === "qwen3.6")!;
		const { pi, commands } = fakePi();
		const { registry } = fakeRegistry();
		const network = okFeedbackFetch();
		registerNanFeedbackCommand(pi, {
			agentDir,
			now: () => NOW,
			modelRegistry: registry,
			complete: llmCompleteReturning({
				turn_id: failed.turn_id,
				type: "model_quality",
				message: "Broken tool call arguments.",
			}),
			fetchFeedback: network.impl,
			resolveApiKey: async () => "sk-test",
		});
		const command = commands.find((entry) => entry.name === "nan-feedback")!;
		const fake = fakeCtx({ confirmed: options.confirmed, input: options.input, modelRegistry: registry });
		return { agentDir, failed, command, network, ...fake };
	}

	test("--yes sends without confirm; --no prints draft only; no flag confirms; ui.input fallback works", async () => {
		// --yes
		{
			const state = await setup();
			const res = fakeCtx({ confirmed: true });
			await state.command.handler("--yes the tool call arguments were cut", res.ctx);
			expect(state.network.calls).toHaveLength(1);
			expect(res.confirmations).toHaveLength(0);
			expect(res.order).not.toContain("confirm");
			expect(res.notifications.some((entry) => entry.message.includes("Feedback draft"))).toBe(true);
			expect(requestBodyOf(state.network.calls[0]!.init).request_id).toBe("litellm-119");
			expect(readFeedbackSends(join(state.agentDir, NAN_FEEDBACK_FILE))).toHaveLength(1);
		}

		// --no
		{
			const state = await setup();
			const res = fakeCtx({ confirmed: true });
			await state.command.handler("--no the tool call arguments were cut", res.ctx);
			expect(state.network.calls).toHaveLength(0);
			expect(res.confirmations).toHaveLength(0);
			expect(res.order).not.toContain("confirm");
			expect(
				res.notifications.some((entry) => entry.message.includes('"message": "Broken tool call arguments."')),
			).toBe(true);
			expect(readFeedbackSends(join(state.agentDir, NAN_FEEDBACK_FILE))).toHaveLength(0);
		}

		// ask -> confirm -> send
		{
			const state = await setup({ confirmed: true });
			const res = fakeCtx({ confirmed: true });
			await state.command.handler("the tool call arguments were cut", res.ctx);
			expect(res.confirmations).toHaveLength(1);
			expect(res.order).toEqual(["draft", "confirm"]);
			expect(state.network.calls).toHaveLength(1);
		}

		// reject -> no send
		{
			const state = await setup({ confirmed: false });
			const res = fakeCtx({ confirmed: false });
			await state.command.handler("the tool call arguments were cut", res.ctx);
			expect(res.confirmations).toHaveLength(1);
			expect(state.network.calls).toHaveLength(0);
			expect(res.notifications.some((entry) => entry.message.includes("nothing sent"))).toBe(true);
		}

		// missing argument -> ui.input
		{
			const state = await setup({ input: "the tool call arguments were cut" });
			const res = fakeCtx({ confirmed: true, input: "the tool call arguments were cut" });
			await state.command.handler("--yes", res.ctx);
			expect(res.inputs).toHaveLength(1);
			expect(state.network.calls).toHaveLength(1);
		}

		// cancelled input -> nothing
		{
			const state = await setup({ input: undefined });
			const res = fakeCtx({ input: undefined });
			await state.command.handler("", res.ctx);
			expect(res.inputs).toHaveLength(1);
			expect(state.network.calls).toHaveLength(0);
			expect(res.notifications.some((entry) => entry.message.includes("nothing sent"))).toBe(true);
		}
	});

	test("arguments parse --yes/--no and keep the free description", async () => {
		expect(parseFeedbackCommandArgs("--yes the call failed")).toEqual({
			ok: true,
			args: { mode: "yes", description: "the call failed" },
		});
		expect(parseFeedbackCommandArgs("the call failed --no")).toEqual({
			ok: true,
			args: { mode: "no", description: "the call failed" },
		});
		expect(parseFeedbackCommandArgs("free text only")).toEqual({
			ok: true,
			args: { mode: "ask", description: "free text only" },
		});
		expect(parseFeedbackCommandArgs("").ok).toBe(true);
		expect(parseFeedbackCommandArgs("--yes --no both").ok).toBe(false);
	});

	test("the local send limit refuses before the LLM call and before any send", async () => {
		const state = await setup();
		const records = Array.from({ length: 5 }, (_, index) => record(new Date(NOW.getTime() - index * 1000)));
		writeFileSync(
			join(state.agentDir, NAN_FEEDBACK_FILE),
			`${records.map((entry) => JSON.stringify(entry)).join("\n")}\n`,
		);
		let llmCalls = 0;
		const { pi, commands } = fakePi();
		const { registry } = fakeRegistry();
		registerNanFeedbackCommand(pi, {
			agentDir: state.agentDir,
			now: () => NOW,
			modelRegistry: registry,
			complete: async () => {
				llmCalls += 1;
				return assistantText("{}");
			},
			fetchFeedback: state.network.impl,
			resolveApiKey: async () => "sk-test",
		});
		const command = commands.find((entry) => entry.name === "nan-feedback")!;
		const res = fakeCtx({ modelRegistry: registry });
		await command.handler("--yes report it", res.ctx);
		expect(llmCalls).toBe(0);
		expect(state.network.calls).toHaveLength(0);
		expect(
			res.notifications.some(
				(entry) => entry.message.toLowerCase().includes("burst") || entry.message.includes("local send limit"),
			),
		).toBe(true);

		const check = checkFeedbackSendLimit({
			feedbackFile: join(state.agentDir, NAN_FEEDBACK_FILE),
			reporter: "agent",
			now: NOW,
		});
		expect(check.allowed).toBe(false);
	});
});

// ── tool + skill + packaging ──────────────────────────────────────────────

describe("issue #119 — nan_feedback tool + published skill (S6, S9-C5)", () => {
	test("nan_feedback is deferred, uses the same core, and sends the evidence body", async () => {
		const agentDir = scratch();
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		const turns = await fixtureTurns(agentDir);
		const failed = turns.find((turn) => turn.model === "qwen3.6")!;
		const network = okFeedbackFetch();
		const { registry } = fakeRegistry();
		const toolDeps = {
			agentDir,
			now: () => NOW,
			modelRegistry: registry,
			complete: llmCompleteReturning({ turn_id: failed.turn_id, type: "bug", message: "Malformed tool call." }),
			fetchFeedback: network.impl,
			resolveApiKey: async () => "sk-test",
		};
		const tool = nanFeedbackTool(toolDeps);
		expect(tool.name).toBe("nan_feedback");
		expect(tool.exposure).toBe("deferred");
		expect(tool.parameters).toBeDefined();
		const ctx = {
			modelRegistry: registry,
			model: undefined,
			ui: { notify: () => {} },
		} as never;
		const result = await tool.execute("call-1", { description: "the arguments were cut" }, undefined, undefined, ctx);
		const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("");
		expect(text).toContain("Feedback sent");
		expect(network.calls).toHaveLength(1);
		const body = requestBodyOf(network.calls[0]!.init);
		expect(body.request_id).toBe("litellm-119");
		expect(body.model).toBe("qwen3.6");
		expect(body.reporter).toBe("agent");
		expect(JSON.stringify(body)).not.toContain(PROMPT_LITERAL);
		expect(JSON.stringify(body)).not.toContain(RESPONSE_LITERAL);
	});

	test("the package publishes only the thin nan-feedback skill; .pi skills stay local", async () => {
		const root = resolve(import.meta.dir, "..");
		const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
			files?: string[];
			pi?: { skills?: string[]; extensions?: string[] };
		};
		expect(pkg.files ?? []).toContain("skills/");
		expect(pkg.files ?? []).not.toContain(".pi/");
		expect(pkg.pi?.skills).toBeDefined();
		expect(pkg.pi!.skills!.length).toBeGreaterThan(0);
		for (const declared of pkg.pi!.skills!) {
			expect(existsSync(resolve(root, declared)), declared).toBe(true);
		}
		expect(existsSync(join(root, "skills", "nan-feedback", "SKILL.md"))).toBe(true);
		const skill = readFileSync(join(root, "skills", "nan-feedback", "SKILL.md"), "utf8");
		expect(skill).toMatch(/^---\n[\s\S]*name:\s*nan-feedback/m);
		expect(skill).toMatch(/description:/);
		expect(skill).toContain("nan_feedback");
		expect(skill.toLowerCase()).toContain("curl");
		expect(skill).not.toMatch(/curl\s+-/);
		expect(skill).not.toContain("qwen4-35b-a3b");

		const mediaNames = nanMediaTools()
			.map((tool) => tool.name)
			.sort();
		expect(mediaNames).toEqual(["nan_embed", "nan_rerank", "nan_stt", "nan_tts", "nan_voices"]);

		const agents = readFileSync(join(root, "AGENTS.md"), "utf8");
		expect(agents).toContain("nan-feedback");
		expect(agents).toContain("/nan-settings");
		const readme = readFileSync(join(root, "README.md"), "utf8");
		const readmeEs = readFileSync(join(root, "README.es.md"), "utf8");
		for (const text of [readme, readmeEs]) {
			expect(text).toContain("/nan-feedback");
			expect(text).toContain("nan_feedback");
			expect(text).toContain("/nan-settings");
		}
	});
});

// ── runFeedbackFlow convenience (used by the tool) ────────────────────────

describe("issue #119 — shared runFeedbackFlow outcome", () => {
	test("returns a sent outcome with formatted result and records one send", async () => {
		const agentDir = scratch();
		const stateDir = scratch();
		setEnv("PI_CODING_AGENT_DIR", stateDir);
		const turns = await fixtureTurns(agentDir);
		const failed = turns.find((turn) => turn.model === "qwen3.6")!;
		const network = okFeedbackFetch();
		const { registry } = fakeRegistry();
		const outcome = await runFeedbackFlow({
			agentDir,
			now: NOW,
			description: "broken tool call",
			modelRegistry: registry,
			complete: llmCompleteReturning({ turn_id: failed.turn_id, type: "bug", message: "Malformed tool call." }),
			fetchFeedback: network.impl,
			resolveApiKey: async () => "sk-test",
		});
		expect(outcome.status).toBe("sent");
		if (outcome.status !== "sent") return;
		expect(outcome.formatted).toContain("Feedback sent");
		expect(network.calls).toHaveLength(1);
		expect(readFeedbackSends(join(agentDir, NAN_FEEDBACK_FILE))).toHaveLength(1);
	});
});
