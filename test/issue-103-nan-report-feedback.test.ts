import { ensureNanCoreInstalled } from "../src/core-connection.ts";
/**
 * ACCEPTANCE TESTS — issue #103
 * `/nan-debug --report <turn-id|last>`: compose a content-free feedback report
 * from a local turn and send it to `POST /v1/feedback` only after a human
 * confirms the printed draft.
 *
 * Frozen-failure corpus for docs/fix/issue-103-nan-debug-feedback-report/SPEC.md
 * (O1–O12).
 *
 * https://github.com/gtrabanco/pi-nan-provider/issues/103
 */

import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { debugReportDirName, nanBuildDebugReport, parseDebugArgs, type DebugTurn } from "../src/debug-report.ts";
import {
	pickResponseHeaders,
	type HttpAttemptRecord,
	type HttpResponseRecord,
	httpAttemptsFile,
} from "pi-provider-core";
import { nanRegisterDebugCommand } from "../src/debug-command.ts";
import {
	NAN_FEEDBACK_FILE,
	composeFeedbackDraft,
	feedbackRateLimit,
	findFeedbackTurn,
	formatFeedbackResult,
	readFeedbackSends,
	sendFeedback,
} from "../src/nan-feedback.ts";

ensureNanCoreInstalled();

const HTTP_ATTEMPTS_FILE = httpAttemptsFile();
const NOW = new Date("2026-12-11T12:00:00.000Z");
const PROMPT_LITERAL = "PROMPT-SECRET-LITERAL";
const CWD_SECRET = "/home/agent/projects/client-acme";
const RESPONSE_LITERAL = "COMPLETION-SECRET-LITERAL";

let scratchDirs: string[] = [];
function scratch(): string {
	const dir = mkdtempSync(join(tmpdir(), "nan-103-"));
	scratchDirs.push(dir);
	return dir;
}
afterEach(() => {
	for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
	scratchDirs = [];
});

function md5Short(value: string): string {
	return createHash("md5").update(value).digest("hex").slice(0, 16);
}

function attempt(overrides: Partial<HttpAttemptRecord>): HttpAttemptRecord {
	return {
		kind: "attempt",
		request_id: "req-1",
		attempt_n: 1,
		model: "qwen3.6",
		started_at: "2026-12-11T09:59:59.000Z",
		ended_at: "2026-12-11T09:59:59.900Z",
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
		ended_at: "2026-12-11T10:10:00.000Z",
		duration_ms: 900,
		request: null,
		usage: null,
		finish_reason: "stop",
		error_type: null,
		error_code: null,
		...overrides,
	};
}

interface Fixture {
	agentDir: string;
	sessionFile: string;
	sessionId: string;
	failedTurnId: string;
	noCallIdTurnId: string;
}

function fixtureAgentDir(): Fixture {
	const agentDir = scratch();
	const sessions = join(agentDir, "sessions", "--home-agent-projects-client-acme--");
	mkdirSync(sessions, { recursive: true });
	const sessionFile = join(sessions, "2026-12-11T09-59-00-000Z_a.jsonl");
	const turn = (message: Record<string, unknown>, timestamp: string) =>
		JSON.stringify({ type: "message", timestamp, message });

	writeFileSync(
		sessionFile,
		[
			JSON.stringify({ type: "session", version: 3, id: "a", cwd: CWD_SECRET, timestamp: "2026-12-11T09:59:00.000Z" }),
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
					timestamp: Date.parse("2026-12-11T10:00:00.000Z"),
					durationMs: 7000,
					content: [{ type: "text", text: RESPONSE_LITERAL }],
				},
				"2026-12-11T10:00:00.000Z",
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
					timestamp: Date.parse("2026-12-11T10:05:00.000Z"),
					durationMs: 1000,
				},
				"2026-12-11T10:05:00.000Z",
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
					timestamp: Date.parse("2026-12-11T10:10:00.000Z"),
					durationMs: 900,
					content: [{ type: "text", text: RESPONSE_LITERAL }],
				},
				"2026-12-11T10:10:00.000Z",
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
					headers: { "x-litellm-call-id": "litellm-400", "cf-ray": "ray-400" },
					started_at: "2026-12-11T10:00:00.000Z",
					ended_at: "2026-12-11T10:00:00.890Z",
				}),
			),
			JSON.stringify(
				attempt({
					request_id: "req-ok",
					model: "glm5.3-flash",
					status: 200,
					headers: { "x-litellm-call-id": "litellm-200" },
					started_at: "2026-12-11T10:10:00.000Z",
					ended_at: "2026-12-11T10:10:00.900Z",
				}),
			),
			JSON.stringify(response({})),
			"",
		].join("\n"),
	);

	return {
		agentDir,
		sessionFile,
		sessionId: md5Short(sessionFile),
		failedTurnId: `${md5Short(sessionFile)}:1`,
		noCallIdTurnId: `${md5Short(sessionFile)}:2`,
	};
}

function fakePi() {
	const commands: Array<{ name: string; handler: (args: string, ctx: unknown) => Promise<void> }> = [];
	const pi = {
		registerCommand: (name: string, definition: { handler: (args: string, ctx: unknown) => Promise<void> }) => {
			commands.push({ name, ...definition });
		},
	} as never;
	return { pi, commands };
}

function fakeCtx(options: { confirmed?: boolean; log?: string[] } = {}) {
	const notifications: Array<{ message: string; level: string }> = [];
	const confirmations: Array<{ title: string; message: string }> = [];
	const order: string[] = options.log ?? [];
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
		},
		modelRegistry: { getApiKeyForProvider: async () => "sk-test" },
	};
	return { ctx, notifications, confirmations, order };
}

function okFetch(id = "fb_01jf3k8x2q9w7m4n6p5r0t1v8z", log?: string[]) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const order: string[] = log ?? [];
	const fetchFeedback = (async (url: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(url), init: init ?? {} });
		order.push("fetch");
		return new Response(JSON.stringify({ id, message: "Thanks for your feedback!" }), {
			status: 201,
			headers: { "content-type": "application/json" },
		});
	}) as unknown as typeof fetch;
	return { calls, order, fetchFeedback };
}

describe("issue #103 — arguments (C1, C7)", () => {
	test("--report takes a turn id and the two optional selectors", () => {
		const parsed = parseDebugArgs("--report 0123456789abcdef:3 --type model_quality --reporter human");
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.args.report).toBe("0123456789abcdef:3");
			expect(parsed.args.feedbackType).toBe("model_quality");
			expect(parsed.args.reporter).toBe("human");
		}
		const last = parseDebugArgs("--report last");
		expect(last.ok && last.args.report).toBe("last");
	});

	test("--report without a value, an unknown type and a selector without --report are refused", () => {
		const missing = parseDebugArgs("--report");
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.error).toContain("--report");

		const type = parseDebugArgs("--report last --type nope");
		expect(type.ok).toBe(false);

		const reporter = parseDebugArgs("--report last --reporter robot");
		expect(reporter.ok).toBe(false);

		const orphan = parseDebugArgs("--type bug");
		expect(orphan.ok).toBe(false);
		if (!orphan.ok) expect(orphan.error).toContain("--report");
	});

	test("--report cannot be combined with the artifact-writing flags", () => {
		for (const flags of ["--emit", "--out ~/x", "--include-prompts", "--include-tools", "--all"]) {
			const parsed = parseDebugArgs(`--report last ${flags}`);
			expect(parsed.ok, flags).toBe(false);
			if (!parsed.ok) expect(parsed.error, flags).toContain("--report");
		}
	});
});

describe("issue #103 — draft composition (C1, C2, C3)", () => {
	test("the body carries only the schema keys, the gateway call id and no content", async () => {
		const fixture = fixtureAgentDir();
		const report = await nanBuildDebugReport({
			agentDir: fixture.agentDir,
			now: NOW,
			windowDays: 1,
			attemptsFile: join(fixture.agentDir, HTTP_ATTEMPTS_FILE),
		});
		const turn = findFeedbackTurn(report.turns, fixture.failedTurnId)!;
		expect(turn).not.toBeNull();

		const draft = composeFeedbackDraft(turn, { type: "bug", clientVersion: "1.9.5" });
		const body = draft.body;
		expect(Object.keys(body).sort()).toEqual(["client", "message", "model", "reporter", "request_id", "type"]);
		expect(body.type).toBe("bug");
		expect(body.reporter).toBe("agent");
		expect(body.model).toBe("qwen3.6");
		expect(body.request_id).toBe("litellm-400");
		expect(body.client).toEqual({ name: "pi-nan-provider", version: "1.9.5" });
		expect(body.message.length).toBeGreaterThan(0);
		expect(body.message.length).toBeLessThanOrEqual(4000);
		expect(body.message).toContain("qwen3.6");
		expect(body.message).toContain("invalid_request");
		expect(body.message).toContain("400");

		const serialized = `${draft.summary}\n${JSON.stringify(body)}`;
		expect(serialized).not.toContain(PROMPT_LITERAL);
		expect(serialized).not.toContain(RESPONSE_LITERAL);
		expect(serialized).not.toContain(CWD_SECRET);
		expect(serialized).not.toContain(fixture.agentDir);
		expect(serialized).not.toContain("/home/agent");
	});

	test("no gateway call id omits request_id instead of inventing one", async () => {
		const fixture = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir: fixture.agentDir, now: NOW, windowDays: 1 });
		const turn = findFeedbackTurn(report.turns, fixture.noCallIdTurnId)!;
		expect(turn.call_id).toBeNull();

		const draft = composeFeedbackDraft(turn, { type: "bug", clientVersion: "1.9.5" });
		expect("request_id" in draft.body).toBe(false);
		expect(Object.keys(draft.body).sort()).toEqual(["client", "message", "model", "reporter", "type"]);
	});

	test("the selector accepts a turn_id, a response_id and last", async () => {
		const fixture = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir: fixture.agentDir, now: NOW, windowDays: 1 });

		expect(findFeedbackTurn(report.turns, fixture.failedTurnId)?.model).toBe("qwen3.6");
		expect(findFeedbackTurn(report.turns, "chatcmpl-ok")?.model).toBe("glm5.3-flash");
		expect(findFeedbackTurn(report.turns, "last")?.model).toBe("gemma4");
		expect(findFeedbackTurn(report.turns, "does-not-exist")).toBeNull();
	});

	test("turns expose turn_id and call_id for both a failed and a successful call", async () => {
		const fixture = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir: fixture.agentDir, now: NOW, windowDays: 1 });
		const failed = report.turns.find((turn) => turn.model === "qwen3.6")!;
		const succeeded = report.turns.find((turn) => turn.response_id === "chatcmpl-ok")!;

		expect(failed.turn_id).toBe(fixture.failedTurnId);
		expect(failed.call_id).toBe("litellm-400");
		expect(succeeded.turn_id).toBe(`${fixture.sessionId}:3`);
		expect(succeeded.call_id).toBe("litellm-200");
	});
});

describe("issue #103 — transport and error mapping (C1, C3, C4)", () => {
	test("a 201 is parsed and the failure modes are reported without retrying", async () => {
		const body = composeFeedbackDraft(turnFixture(), { type: "bug", clientVersion: "1.9.5" }).body;

		const created = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: okFetch().fetchFeedback });
		expect(created.ok).toBe(true);
		expect(formatFeedbackResult(created)).toContain("Thanks for your feedback!");
		expect(formatFeedbackResult(created)).toContain("fb_01jf3k8x2q9w7m4n6p5r0t1v8z");

		let calls = 0;
		const forbidden = (async () => {
			calls += 1;
			return new Response(JSON.stringify({ error: { code: "entitlement_required", message: "no plan" } }), {
				status: 403,
			});
		}) as unknown as typeof fetch;
		const denied = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: forbidden });
		expect(denied.ok).toBe(false);
		if (!denied.ok) expect(denied.entitlementRequired).toBe(true);
		expect(calls).toBe(1);
		expect(formatFeedbackResult(denied)).toContain("paid subscription");
		expect(formatFeedbackResult(denied)).toContain("not retried");

		const limited = (async () =>
			new Response(JSON.stringify({ error: { code: "rate_limited", message: "slow down" } }), {
				status: 429,
				headers: { "retry-after": "10" },
			})) as unknown as typeof fetch;
		const throttled = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: limited });
		expect(throttled.ok).toBe(false);
		expect(formatFeedbackResult(throttled)).toContain("429");
		expect(formatFeedbackResult(throttled)).toContain("10");

		const rejection = (async () => {
			throw new TypeError("fetch failed");
		}) as unknown as typeof fetch;
		const failed = await sendFeedback({ apiKey: "sk-test", body, fetchImpl: rejection });
		expect(failed.ok).toBe(false);
		expect(formatFeedbackResult(failed)).toContain("fetch failed");
	});

	test("the local limit counts the documented windows per reporter", () => {
		const records = Array.from({ length: 20 }, (_, i) => ({
			sent_at: new Date(NOW.getTime() - i * 60_000).toISOString(),
			reporter: "agent" as const,
			type: "bug" as const,
			model: "qwen3.6",
			status: 201,
			ok: true,
		}));
		const agent = feedbackRateLimit(records, "agent", NOW);
		expect(agent.allowed).toBe(false);
		expect(agent.usedHour).toBe(20);
		expect(agent.limitHour).toBe(20);
		expect(agent.resetHourMs).toBeGreaterThan(0);

		const human = feedbackRateLimit(records, "human", NOW);
		expect(human.allowed).toBe(true);
		expect(human.usedHour).toBe(0);
	});
});

describe("issue #103 — command flow (C1, C5)", () => {
	test("the draft is printed, then confirmed, then POSTed to /feedback", async () => {
		const fixture = fixtureAgentDir();
		const { pi, commands } = fakePi();
		const log: string[] = [];
		const network = okFetch(undefined, log);
		nanRegisterDebugCommand(pi, {
			agentDir: fixture.agentDir,
			now: () => NOW,
			fetchFeedback: network.fetchFeedback,
		});
		const { ctx, notifications, confirmations, order } = fakeCtx({ log });

		await commands[0]!.handler(`--report ${fixture.failedTurnId}`, ctx);

		expect(network.calls).toHaveLength(1);
		expect(network.calls[0]!.url).toBe("https://api.nan.builders/v1/feedback");
		expect(network.calls[0]!.init.method).toBe("POST");
		const headers = network.calls[0]!.init.headers as Record<string, string>;
		expect(headers.Authorization).toBe("Bearer sk-test");
		expect(headers["Content-Type"]).toBe("application/json");

		const sentBody = JSON.parse(String(network.calls[0]!.init.body));
		expect(sentBody.request_id).toBe("litellm-400");
		expect(sentBody.model).toBe("qwen3.6");
		expect(JSON.stringify(sentBody)).not.toContain(PROMPT_LITERAL);
		expect(JSON.stringify(sentBody)).not.toContain(RESPONSE_LITERAL);

		const draftNotice = notifications.find((entry) => entry.message.includes("Feedback draft"))!;
		expect(draftNotice.message).toContain('"request_id": "litellm-400"');
		expect(confirmations).toHaveLength(1);
		expect(confirmations[0]!.message).toContain('"request_id": "litellm-400"');
		expect(order).toEqual(["draft", "confirm", "fetch"]);

		const sent = readFeedbackSends(join(fixture.agentDir, NAN_FEEDBACK_FILE));
		expect(sent).toHaveLength(1);
		expect(sent[0]!.reporter).toBe("agent");
		expect(sent[0]!.status).toBe(201);
		expect(JSON.stringify(sent)).not.toContain(PROMPT_LITERAL);
	});

	test("a rejected confirmation sends nothing and writes no record", async () => {
		const fixture = fixtureAgentDir();
		const { pi, commands } = fakePi();
		const network = okFetch();
		nanRegisterDebugCommand(pi, { agentDir: fixture.agentDir, now: () => NOW, fetchFeedback: network.fetchFeedback });
		const { ctx, notifications } = fakeCtx({ confirmed: false });

		await commands[0]!.handler(`--report last`, ctx);

		expect(network.calls).toHaveLength(0);
		expect(notifications.some((entry) => entry.message.includes("nothing sent"))).toBe(true);
		expect(existsSync(join(fixture.agentDir, NAN_FEEDBACK_FILE))).toBe(false);
	});

	test("an unknown turn is reported and no request is made", async () => {
		const fixture = fixtureAgentDir();
		const { pi, commands } = fakePi();
		const network = okFetch();
		nanRegisterDebugCommand(pi, { agentDir: fixture.agentDir, now: () => NOW, fetchFeedback: network.fetchFeedback });
		const { ctx, notifications } = fakeCtx();

		await commands[0]!.handler("--report nope", ctx);

		expect(network.calls).toHaveLength(0);
		expect(notifications.some((entry) => entry.message.includes("nope"))).toBe(true);
	});

	test("the local limit refuses before the POST", async () => {
		const fixture = fixtureAgentDir();
		const rows = Array.from({ length: 20 }, (_, i) =>
			JSON.stringify({
				sent_at: new Date(NOW.getTime() - i * 60_000).toISOString(),
				reporter: "agent",
				type: "bug" as const,
				model: "qwen3.6",
				status: 201,
				ok: true,
			}),
		).join("\n");
		writeFileSync(join(fixture.agentDir, NAN_FEEDBACK_FILE), `${rows}\n`);

		const { pi, commands } = fakePi();
		const network = okFetch();
		nanRegisterDebugCommand(pi, { agentDir: fixture.agentDir, now: () => NOW, fetchFeedback: network.fetchFeedback });
		const { ctx, notifications } = fakeCtx();

		await commands[0]!.handler(`--report ${fixture.failedTurnId}`, ctx);

		expect(network.calls).toHaveLength(0);
		expect(notifications.some((entry) => entry.message.includes("local send limit"))).toBe(true);
	});

	test("without --report the command still writes the local artifact and never fetches", async () => {
		const fixture = fixtureAgentDir();
		const { pi, commands } = fakePi();
		let calls = 0;
		nanRegisterDebugCommand(pi, {
			agentDir: fixture.agentDir,
			now: () => NOW,
			fetchFeedback: (async () => {
				calls += 1;
				throw new Error("must not fetch");
			}) as unknown as typeof fetch,
		});
		const { ctx, notifications } = fakeCtx();

		await commands[0]!.handler("--window 1", ctx);

		expect(calls).toBe(0);
		expect(existsSync(join(fixture.agentDir, debugReportDirName(NOW), "metadata.json"))).toBe(true);
		expect(notifications[0]!.message).toContain("shared by default");
	});
});

describe("issue #103 — header capture (C7)", () => {
	test("x-litellm-call-id survives the whitelist while non-whitelisted headers do not", () => {
		const headers = new Headers({
			"x-litellm-call-id": "litellm-1",
			"cf-ray": "ray",
			"set-cookie": "session=secret",
			"content-type": "application/json",
		});
		expect(pickResponseHeaders(headers)).toEqual({ "cf-ray": "ray", "x-litellm-call-id": "litellm-1" });
	});
});

function turnFixture(): DebugTurn {
	return {
		date: "2026-12-11",
		session_id: "0123456789abcdef",
		worktree_label: "fedcba9876543210",
		turn: 1,
		turn_id: "0123456789abcdef:1",
		timestamp: "2026-12-11T10:00:00.000Z",
		model: "qwen3.6",
		stop_reason: "error",
		error: "invalid_request",
		response_id: null,
		call_id: "litellm-400",
		cf_ray: "ray-400",
		created: null,
		status: 400,
		attempt_n: 1,
		request: null,
		input: 400,
		output: 0,
		cache_read: 0,
		cache_write: 0,
		reasoning: 0,
		total: 400,
		model_ms: 7000,
	};
}
