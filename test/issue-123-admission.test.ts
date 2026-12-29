/**
 * ACCEPTANCE TESTS — issue #123
 * In-process admission layer: exact sliding window per API-key fingerprint,
 * bounded FIFO wait queue for per-minute throttle bursts, shadow + enforce,
 * throttle/quota classification from headers and text, explicit off switch,
 * fail-loud configuration, NaN-only scope and `admission_wait_ms` evidence in
 * the issue #49 attempt record.
 *
 * Frozen-failure corpus written before implementation.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	AssistantMessage,
	AssistantMessageEventStream,
	ProviderStreams,
	StreamOptions,
} from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";

import {
	DEFAULT_ADMISSION_MAX_QUEUED,
	DEFAULT_ADMISSION_MAX_WAIT_MS,
	DEFAULT_ADMISSION_MODE,
	DEFAULT_ADMISSION_RPM,
	AdmissionWaitError,
	admissionShadowFile,
	classifyAdmission429,
	fingerprintApiKey,
	readAdmissionShadow,
	resetAdmissionState,
	resolveAdmissionConfig,
	withAdmissionLayer,
	type AdmissionConfig,
	type AdmissionShadowRecord,
	type AdmissionSink,
	httpAttemptsFile,
	stateFile,
} from "pi-provider-core";
import { createAdmissionShadowFileSink } from "../src/nan-sidecar.ts";
const ADMISSION_SHADOW_FILE = admissionShadowFile();
import { readHttpAttempts, withHttpAttemptCapture, type HttpAttemptRecord } from "pi-provider-core";
import { createHttpAttemptFileSink } from "../src/nan-sidecar.ts";
const HTTP_ATTEMPTS_FILE = httpAttemptsFile();
import { readAdmissionModeSetting } from "pi-provider-core";
const NAN_STATE_FILE = stateFile();
import { registerNanSettingsCommand } from "../src/feedback-command.ts";
import { nanBuildDebugReport, nanRenderDebugReport } from "../src/debug-report.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

const MODEL = { id: "deepseek-v4-flash", provider: "nan", api: "openai-completions" };
const NOW = new Date("2026-12-20T12:00:00.000Z");

let scratchDirs: string[] = [];
function scratch(): string {
	const dir = mkdtempSync(join(tmpdir(), "nan123-"));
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
	resetAdmissionState();
	savedEnv.clear();
});

afterEach(() => {
	resetAdmissionState();
	for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
	scratchDirs = [];
	for (const [key, value] of savedEnv) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

// ── fake pi-ai api + scripted fetch ───────────────────────────────────────

interface FetchStep {
	status?: number;
	headers?: Record<string, string>;
	body?: string;
}

function scriptedFetch(steps: FetchStep[]): { fetchImpl: typeof fetch; calls: () => number } {
	let index = 0;
	const fetchImpl = (async () => {
		const step = steps[Math.min(index, steps.length - 1)]!;
		index += 1;
		return new Response(step.body ?? null, { status: step.status ?? 200, headers: step.headers });
	}) as unknown as typeof fetch;
	return { fetchImpl, calls: () => index };
}

function okMessage(model: { id: string; provider?: string }): AssistantMessage {
	return {
		role: "assistant",
		provider: model.provider ?? "nan",
		api: "openai-completions",
		model: model.id,
		content: [{ type: "text", text: "ok" }],
		usage: {
			input: 1,
			output: 1,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 2,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: NOW.getTime(),
	} as AssistantMessage;
}

function errorMessage(model: { id: string; provider?: string }, text: string): AssistantMessage {
	return {
		...okMessage(model),
		stopReason: "error",
		errorMessage: text,
		content: [],
	} as AssistantMessage;
}

/**
 * Minimal pi-ai-shaped provider api: runs onPayload, then one fetch per stream
 * and maps fetch rejections to a pi-ai-style error message.
 */
function fakeApi(model: typeof MODEL = MODEL): ProviderStreams {
	const call = (targetModel: typeof MODEL, context: unknown, streamOptions: StreamOptions | undefined) => {
		const result = (async () => {
			const opts = streamOptions as Record<string, unknown> | undefined;
			const onPayload = opts?.onPayload as ((payload: unknown, m: unknown) => unknown) | undefined;
			if (onPayload) await onPayload({ model: targetModel.id, messages: [], stream: true }, targetModel);
			const fetchImpl = (opts?.fetch as typeof fetch | undefined) ?? globalThis.fetch;
			try {
				const response = await fetchImpl("https://api.nan.builders/v1/chat/completions", {
					method: "POST",
					body: "{}",
				});
				if (response.status >= 400) {
					return errorMessage(targetModel, `HTTP ${response.status}`);
				}
				return okMessage(targetModel);
			} catch (error) {
				return errorMessage(targetModel, error instanceof Error ? error.message : String(error));
			}
		})();
		return {
			[Symbol.asyncIterator]: async function* () {
				yield { type: "done" as const, reason: "stop", message: await result };
			},
			result: () => result,
		} as unknown as AssistantMessageEventStream;
	};
	return {
		stream: (targetModel: unknown, context: unknown, options: StreamOptions | undefined) =>
			call(targetModel as typeof MODEL, context, options),
		streamSimple: (targetModel: unknown, context: unknown, options: StreamOptions | undefined) =>
			call(targetModel as typeof MODEL, context, options),
	} as unknown as ProviderStreams;
}

function memorySink(): { rows: AdmissionShadowRecord[]; sink: AdmissionSink } {
	const rows: AdmissionShadowRecord[] = [];
	return { rows, sink: { record: (row) => rows.push(row) } };
}

function config(overrides: Partial<AdmissionConfig> = {}): AdmissionConfig {
	return {
		mode: "shadow",
		rpm: 60,
		maxWaitMs: 30_000,
		maxQueued: 32,
		...overrides,
	};
}

async function run(
	api: ProviderStreams,
	fetchImpl: typeof fetch,
	apiKey = "sk-test-key-a",
	model: Record<string, unknown> = MODEL,
): Promise<AssistantMessage> {
	const stream = api.stream(
		model as never,
		{ messages: [], systemPrompt: "", tools: [] } as never,
		{ fetch: fetchImpl, apiKey } as never,
	);
	return (await stream.result()) as AssistantMessage;
}

// ── configuration + fingerprint + classification ──────────────────────────

describe("issue #123 — configuration and fingerprint", () => {
	test("defaults and env/persisted precedence", async () => {
		expect(DEFAULT_ADMISSION_MODE).toBe("shadow");
		expect(DEFAULT_ADMISSION_RPM).toBe(60);
		expect(DEFAULT_ADMISSION_MAX_WAIT_MS).toBe(30_000);
		expect(DEFAULT_ADMISSION_MAX_QUEUED).toBe(32);

		expect(await resolveAdmissionConfig({}, undefined)).toEqual({
			mode: DEFAULT_ADMISSION_MODE,
			rpm: DEFAULT_ADMISSION_RPM,
			maxWaitMs: DEFAULT_ADMISSION_MAX_WAIT_MS,
			maxQueued: DEFAULT_ADMISSION_MAX_QUEUED,
		});
		expect((await resolveAdmissionConfig({}, "enforce")).mode).toBe("enforce");
		expect(
			await resolveAdmissionConfig(
				{
					NAN_ADMISSION_MODE: "off",
					NAN_ADMISSION_RPM: "70",
					NAN_ADMISSION_MAX_WAIT_MS: "5000",
					NAN_ADMISSION_MAX_QUEUED: "8",
				},
				"enforce",
			),
		).toEqual({ mode: "off", rpm: 70, maxWaitMs: 5000, maxQueued: 8 });
	});

	test("invalid env values fail loudly, naming the variable and value", async () => {
		await expect(resolveAdmissionConfig({ NAN_ADMISSION_MODE: "wait" }, undefined)).rejects.toThrow(
			/NAN_ADMISSION_MODE.*wait/,
		);
		await expect(resolveAdmissionConfig({ NAN_ADMISSION_RPM: "0" }, undefined)).rejects.toThrow(/NAN_ADMISSION_RPM.*0/);
		await expect(resolveAdmissionConfig({ NAN_ADMISSION_RPM: "abc" }, undefined)).rejects.toThrow(
			/NAN_ADMISSION_RPM.*abc/,
		);
		await expect(resolveAdmissionConfig({ NAN_ADMISSION_MAX_WAIT_MS: "-1" }, undefined)).rejects.toThrow(
			/NAN_ADMISSION_MAX_WAIT_MS/,
		);
		await expect(resolveAdmissionConfig({ NAN_ADMISSION_MAX_QUEUED: "0" }, undefined)).rejects.toThrow(
			/NAN_ADMISSION_MAX_QUEUED/,
		);
	});

	test("fingerprint is deterministic, hashed and never exposes the key", () => {
		const a = fingerprintApiKey("sk-secret-key-a");
		const b = fingerprintApiKey("sk-secret-key-a");
		const c = fingerprintApiKey("sk-secret-key-b");
		expect(a).toBe(b);
		expect(a).not.toBe(c);
		expect(a).not.toContain("sk-secret");
		expect(fingerprintApiKey(undefined)).toBe("unkeyed");
	});

	test("classifies throttle vs quota from headers and text; unknown defaults to throttle", () => {
		const quota = classifyAdmission429({
			bodyText: JSON.stringify({ error: { message: "Monthly quota exceeded", type: "insufficient_quota" } }),
		});
		expect(quota.classification).toBe("quota");
		expect(quota.uncertain).toBe(false);

		const throttle = classifyAdmission429({
			headers: { "retry-after": "3", "x-should-retry": "true" },
			bodyText: JSON.stringify({ error: { message: "Rate limit reached. Please retry shortly." } }),
		});
		expect(throttle.classification).toBe("throttle");
		expect(throttle.uncertain).toBe(false);
		expect(throttle.retryAfterSeconds).toBe(3);
		expect(throttle.xShouldRetry).toBe("true");

		const ietf = classifyAdmission429({
			headers: { "ratelimit-remaining": "0", "ratelimit-reset": "1" },
			bodyText: "{}",
		});
		expect(ietf.classification).toBe("throttle");

		const longReset = classifyAdmission429({
			headers: { "retry-after": "86400" },
			bodyText: "{}",
		});
		expect(longReset.classification).toBe("quota");

		const unknown = classifyAdmission429({ headers: {}, bodyText: "weird gateway body" });
		expect(unknown.classification).toBe("throttle");
		expect(unknown.uncertain).toBe(true);
	});
});

// ── shadow phase ──────────────────────────────────────────────────────────

describe("issue #123 — shadow mode stops nothing and records would-wait", () => {
	test("every POST joins the exact 60 s window per key fingerprint; over-limit is recorded, never waited", async () => {
		const { rows, sink } = memorySink();
		let clock = 0;
		let sleeps = 0;
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "shadow", rpm: 2 }),
			sink,
			now: () => clock,
			sleep: async (ms) => {
				sleeps += 1;
				clock += ms;
			},
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }, { status: 200 }, { status: 200 }]);

		await run(api, fetchImpl, "sk-key-a");
		clock = 10_000;
		await run(api, fetchImpl, "sk-key-a");
		clock = 20_000;
		const third = await run(api, fetchImpl, "sk-key-a");
		expect(third.stopReason).toBe("stop");
		// Different fingerprint has its own window.
		await run(api, fetchImpl, "sk-key-b");

		expect(calls()).toBe(4);
		expect(sleeps).toBe(0);
		const posts = rows.filter((row) => row.kind === "post");
		expect(posts).toHaveLength(4);
		expect(posts[0]!.would_wait_ms).toBe(0);
		expect(posts[1]!.would_wait_ms).toBe(0);
		expect(posts[2]!.decision).toBe("would_wait");
		expect(posts[2]!.would_wait_ms).toBe(40_000);
		expect(posts[2]!.waited_ms).toBe(0);
		expect(posts[3]!.key_fingerprint).not.toBe(posts[2]!.key_fingerprint);
		expect(posts[3]!.would_wait_ms).toBe(0);
		expect(JSON.stringify(rows)).not.toContain("sk-key-a");
	});

	test("a real 429 is classified and the no-wait decision is recorded; response stays intact", async () => {
		const { rows, sink } = memorySink();
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "shadow", rpm: 60 }),
			sink,
			now: () => 0,
		});
		const body = JSON.stringify({ error: { message: "Monthly quota exceeded", type: "insufficient_quota" } });
		const { fetchImpl } = scriptedFetch([{ status: 429, headers: { "retry-after": "60" }, body }]);
		const result = await run(api, fetchImpl, "sk-key-q");
		expect(result.stopReason).toBe("error");
		const rate = rows.find((row) => row.kind === "rate_limit")!;
		expect(rate.classification).toBe("quota");
		expect(rate.no_wait_correct).toBe(true);
		expect(rate.message).toContain("Monthly quota exceeded");
	});

	test("off mode is an explicit off switch: no sink rows and no wait", async () => {
		const { rows, sink } = memorySink();
		let sleeps = 0;
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "off", rpm: 1 }),
			sink,
			now: () => 0,
			sleep: async () => {
				sleeps += 1;
			},
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }]);
		await run(api, fetchImpl, "sk-a");
		await run(api, fetchImpl, "sk-a");
		expect(calls()).toBe(2);
		expect(sleeps).toBe(0);
		expect(rows).toEqual([]);
	});

	test("invalid env config throws before any request is spent", async () => {
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }]);
		const api = withAdmissionLayer(fakeApi(), { providerId: "nan" });
		setEnv("NAN_ADMISSION_MODE", "bogus");
		const result = await run(api, fetchImpl, "sk-a");
		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toContain("NAN_ADMISSION_MODE");
		expect(calls()).toBe(0);
	});
});

// ── enforce phase ─────────────────────────────────────────────────────────

describe("issue #123 — enforce mode waits FIFO and bounds the queue", () => {
	test("over-limit request waits until the oldest POST leaves the window and records admission_wait_ms", async () => {
		const { rows, sink } = memorySink();
		let clock = 0;
		const sleeps: number[] = [];
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 1, maxWaitMs: 70_000 }),
			sink,
			now: () => clock,
			sleep: async (ms) => {
				sleeps.push(ms);
				clock += ms;
			},
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }]);
		await run(api, fetchImpl, "sk-a");
		clock = 1_000;
		const second = await run(api, fetchImpl, "sk-a");
		expect(second.stopReason).toBe("stop");
		expect(calls()).toBe(2);
		expect(sleeps).toEqual([59_000]);
		const posts = rows.filter((row) => row.kind === "post");
		expect(posts[1]!.decision).toBe("waited");
		expect(posts[1]!.waited_ms).toBe(59_000);
		expect(posts[1]!.would_wait_ms).toBe(59_000);
	});

	test("a wait that would exceed maxWaitMs fails BEFORE spending the request with admission_wait_exceeded", async () => {
		const { rows, sink } = memorySink();
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 1, maxWaitMs: 1_000 }),
			sink,
			now: () => 0,
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }]);
		await run(api, fetchImpl, "sk-a");
		const second = await run(api, fetchImpl, "sk-a");
		expect(second.stopReason).toBe("error");
		expect(second.errorMessage).toContain("admission_wait_exceeded");
		expect(calls()).toBe(1);
		const timeout = rows.find((row) => row.kind === "post" && row.decision === "wait_exceeded") as Extract<
			AdmissionShadowRecord,
			{ kind: "post" }
		>;
		expect(timeout.error).toBe("admission_wait_exceeded");
		expect(timeout.waited_ms).toBe(0);
	});

	test("queue bound refuses an extra waiter with admission_queue_full", async () => {
		const { rows, sink } = memorySink();
		let clock = 0;
		let releaseSleep: (() => void) | undefined;
		let sleepStarted: (() => void) | undefined;
		const started = new Promise<void>((resolve) => {
			sleepStarted = resolve;
		});
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 1, maxWaitMs: 120_000, maxQueued: 1 }),
			sink,
			now: () => clock,
			sleep: (ms) =>
				new Promise<void>((resolve) => {
					sleepStarted?.();
					releaseSleep = () => {
						clock += ms;
						resolve();
					};
				}),
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }, { status: 200 }]);
		await run(api, fetchImpl, "sk-a");
		const queued = run(api, fetchImpl, "sk-a");
		await started;
		const third = await run(api, fetchImpl, "sk-a");
		expect(third.stopReason).toBe("error");
		expect(third.errorMessage).toContain("admission_queue_full");
		expect(calls()).toBe(1);
		const full = rows.find((row) => row.kind === "post" && row.decision === "queue_full") as Extract<
			AdmissionShadowRecord,
			{ kind: "post" }
		>;
		expect(full.error).toBe("admission_queue_full");
		releaseSleep?.();
		const second = await queued;
		expect(second.stopReason).toBe("stop");
		expect(calls()).toBe(2);
	});

	test("a throttle 429 re-attributes its Retry-After to the window; a quota 429 does not", async () => {
		const { sink } = memorySink();
		let clock = 0;
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 60, maxWaitMs: 30_000 }),
			sink,
			now: () => clock,
			sleep: async (ms) => {
				clock += ms;
			},
		});
		const throttle = scriptedFetch([
			{
				status: 429,
				headers: { "retry-after": "5" },
				body: JSON.stringify({ error: { message: "Rate limit reached. Please retry shortly." } }),
			},
			{ status: 200 },
		]);
		await run(api, throttle.fetchImpl, "sk-throttle");
		const next = await run(api, throttle.fetchImpl, "sk-throttle");
		expect(next.stopReason).toBe("stop");
		expect(clock).toBe(5_000);

		resetAdmissionState();
		let quotaClock = 0;
		const quotaApi = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 60, maxWaitMs: 30_000 }),
			sink: memorySink().sink,
			now: () => quotaClock,
			sleep: async (ms) => {
				quotaClock += ms;
			},
		});
		const quota = scriptedFetch([
			{
				status: 429,
				headers: { "retry-after": "86400" },
				body: JSON.stringify({ error: { message: "Monthly quota exceeded", type: "insufficient_quota" } }),
			},
			{ status: 200 },
		]);
		await run(quotaApi, quota.fetchImpl, "sk-quota");
		await run(quotaApi, quota.fetchImpl, "sk-quota");
		expect(quotaClock).toBe(0);
	});

	test("only-NaN scope: a foreign provider model bypasses admission entirely", async () => {
		const { rows, sink } = memorySink();
		let sleeps = 0;
		const api = withAdmissionLayer(fakeApi(), {
			providerId: "nan",
			config: config({ mode: "enforce", rpm: 1, maxWaitMs: 1_000 }),
			sink,
			now: () => 0,
			sleep: async () => {
				sleeps += 1;
			},
		});
		const { fetchImpl, calls } = scriptedFetch([{ status: 200 }, { status: 200 }]);
		const foreign = { id: "other-model", provider: "other", api: "openai-completions" };
		await run(api, fetchImpl, "sk-a", foreign);
		await run(api, fetchImpl, "sk-a", foreign);
		expect(calls()).toBe(2);
		expect(sleeps).toBe(0);
		expect(rows).toEqual([]);
	});
});

// ── interaction with the #49 attempt tap ──────────────────────────────────

describe("issue #123 — #49 attempt evidence carries admission_wait_ms", () => {
	test("shadow: admission_wait_ms is 0; enforce: it records the real wait; 429 stays a complete attempt", async () => {
		const dir = scratch();
		const attemptsFile = join(dir, HTTP_ATTEMPTS_FILE);
		const attemptSink = createHttpAttemptFileSink(attemptsFile);
		let clock = 0;
		const { sink: admissionSink } = memorySink();
		const shadow = withHttpAttemptCapture(
			withAdmissionLayer(fakeApi(), {
				providerId: "nan",
				config: config({ mode: "shadow", rpm: 1 }),
				sink: admissionSink,
				now: () => clock,
			}),
			{ sink: attemptSink, now: () => new Date(clock), requestId: () => "req-shadow" },
		);
		const first = scriptedFetch([{ status: 200 }, { status: 200 }]);
		await run(shadow, first.fetchImpl, "sk-a");
		clock = 1_000;
		await run(shadow, first.fetchImpl, "sk-a");
		let attempts = (await readHttpAttempts(attemptsFile)).filter(
			(entry): entry is HttpAttemptRecord => entry.kind === "attempt",
		);
		expect(attempts).toHaveLength(2);
		expect(attempts.every((entry) => entry.admission_wait_ms === 0)).toBe(true);

		resetAdmissionState();
		clock = 0;
		const enforceFile = join(dir, "enforce.jsonl");
		const enforce = withHttpAttemptCapture(
			withAdmissionLayer(fakeApi(), {
				providerId: "nan",
				config: config({ mode: "enforce", rpm: 1, maxWaitMs: 70_000 }),
				sink: admissionSink,
				now: () => clock,
				sleep: async (ms) => {
					clock += ms;
				},
			}),
			{ sink: createHttpAttemptFileSink(enforceFile), now: () => new Date(clock), requestId: () => "req-enforce" },
		);
		const enforceFetch = scriptedFetch([{ status: 200 }, { status: 429, headers: { "retry-after": "2" } }]);
		await run(enforce, enforceFetch.fetchImpl, "sk-b");
		await run(enforce, enforceFetch.fetchImpl, "sk-b");
		attempts = (await readHttpAttempts(enforceFile)).filter(
			(entry): entry is HttpAttemptRecord => entry.kind === "attempt",
		);
		expect(attempts).toHaveLength(2);
		expect(attempts[1]!.admission_wait_ms).toBe(60_000);
		expect(attempts[1]!.status).toBe(429);
		expect(attempts[1]!.headers["retry-after"]).toBe("2");
	});
});

// ── settings + /nan-debug ─────────────────────────────────────────────────

describe("issue #123 — /nan-settings admission and /nan-debug visibility", () => {
	test("/nan-settings admission validates and persists the mode", async () => {
		const dir = scratch();
		writeFileSync(join(dir, "unused.json"), "{}");
		// Isolate the agent dir used by nan-state.
		setEnv("PI_CODING_AGENT_DIR", dir);
		const notifications: Array<{ message: string; type: string }> = [];
		const commands = new Map<string, (args: string, ctx: unknown) => Promise<void>>();
		const pi = {
			registerCommand: (name: string, definition: { handler: (args: string, ctx: unknown) => Promise<void> }) => {
				commands.set(name, definition.handler);
			},
		} as unknown as ExtensionAPI;
		registerNanSettingsCommand(pi);
		const ctx = {
			ui: { notify: (message: string, type: string) => notifications.push({ message, type }) },
		} as unknown as ExtensionCommandContext;
		const handler = commands.get("nan-settings")!;

		await handler("admission bogus", ctx);
		expect(await readAdmissionModeSetting()).toBeUndefined();
		expect(notifications.at(-1)!.type).toBe("warning");

		await handler("admission enforce", ctx);
		expect(await readAdmissionModeSetting()).toBe("enforce");
		const state = JSON.parse(readFileSync(join(dir, NAN_STATE_FILE), "utf8"));
		expect(state.admissionMode).toBe("enforce");

		await handler("status", ctx);
		expect(notifications.at(-1)!.message).toContain("admission: enforce");
	});

	test("/nan-debug exposes admission_wait_exceeded subtype and admission_wait_ms", async () => {
		const dir = scratch();
		const sessions = join(dir, "sessions", "--x--");
		mkdirSync(sessions, { recursive: true });
		writeFileSync(
			join(sessions, "2026-12-20T11-00-00-000Z_a.jsonl"),
			[
				JSON.stringify({ type: "session", cwd: "/tmp" }),
				JSON.stringify({
					type: "message",
					message: {
						role: "assistant",
						provider: "nan",
						model: "qwen3.6",
						stopReason: "error",
						errorMessage: "admission_wait_exceeded: the request was not sent",
						usage: { input: 0, output: 0, totalTokens: 0 },
						timestamp: Date.parse("2026-12-20T11:30:00.000Z"),
					},
				}),
				"",
			].join("\n"),
		);
		writeFileSync(
			join(dir, HTTP_ATTEMPTS_FILE),
			`${JSON.stringify({
				kind: "attempt",
				request_id: "req-1",
				attempt_n: 1,
				model: "qwen3.6",
				started_at: "2026-12-20T11:30:00.000Z",
				ended_at: "2026-12-20T11:30:00.100Z",
				time_to_header_ms: 100,
				status: 200,
				headers: {},
				payload_bytes: 10,
				request: null,
				inflight_process_at_start: 0,
				inflight_same_model_at_start: 0,
				starts_last_60s_process: 1,
				starts_last_60s_same_model: 1,
				admission_wait_ms: 5_000,
				error_type: null,
				error_code: null,
				transport_error: null,
			})}\n`,
		);
		const report = await nanBuildDebugReport({ agentDir: dir, now: NOW, windowDays: 1 });
		const turn = report.turns[0]!;
		expect(turn.error_subtype).toBe("admission_wait_exceeded");
		const attemptRow = report.httpAttempts.find((entry): entry is HttpAttemptRecord => entry.kind === "attempt");
		expect(attemptRow?.admission_wait_ms).toBe(5_000);
		const rendered = nanRenderDebugReport(report);
		expect(rendered.files["http_attempts.jsonl"]).toContain('"admission_wait_ms":5000');
		expect(rendered.files["turns.jsonl"]).toContain('"admission_wait_exceeded"');
	});
});
