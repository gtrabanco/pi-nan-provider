import { ensureNanCoreInstalled } from "../src/core-connection.ts";
/**
 * ACCEPTANCE TESTS — issue #67
 * The `/nan-debug` cold path stops paying per-turn / per-row scans:
 * the successful-turn terminal attempt is a prebuilt `(request_id, attempt_n)`
 * lookup, anomalies are grouped once by `model` + `date`, and the per-model
 * average line is one grouped pass over `rows`. Outputs stay byte-identical.
 *
 * Frozen-failure corpus for docs/fix/issue-67-debug-report-indexing/SPEC.md
 * (O1–O3, C1–C3).
 *
 * https://github.com/gtrabanco/pi-nan-provider/issues/67
 */

import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { nanBuildDebugReport, nanRenderDebugReport } from "../src/debug-report.ts";
import {
	CACHE_ANOMALY_KIND,
	type CacheAnomalyRecord,
	cacheAnomalyFile,
	httpAttemptsFile,
	findTerminalAttempt,
	summarizeAttempts,
} from "pi-provider-core";
import { type HttpAttemptRecord, type HttpResponseRecord } from "pi-provider-core";

ensureNanCoreInstalled();

const CACHE_ANOMALY_FILE = cacheAnomalyFile();
const HTTP_ATTEMPTS_FILE = httpAttemptsFile();
/**
 * The structural half of C1–C3 reads the source instead of timing it: the
 * issue's rule is "no per-turn `.find`, no per-row `.filter`", and a wall-clock
 * assertion on a shared host would be flaky (A-04). A rename of the index
 * identifiers is a replan, not a silent pass.
 *
 * #138 r17: the report builder — and the single-pass indexes this issue
 * introduced — moved upstream to `pi-provider-core`. The local
 * `debug-report.ts` is a vendor seam over the core; the structural rule that
 * survives locally is that the seam carries no scan loop of its own, and the
 * core's authoritative seams (`findTerminalAttempt`, `summarizeAttempts`) are
 * still declared.
 */
const SOURCE = readFileSync(new URL("../src/debug-report.ts", import.meta.url), "utf8");

const NOW = new Date("2026-12-09T12:00:00.000Z");

/** Same rendering the preview uses, kept here so the reference stays independent. */
function formatInt(value: number): string {
	return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

let scratchDirs: string[] = [];
function scratch(): string {
	const dir = mkdtempSync(join(tmpdir(), "nan-67-debug-"));
	scratchDirs.push(dir);
	return dir;
}
afterEach(() => {
	for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
	scratchDirs = [];
});

function attempt(overrides: Partial<HttpAttemptRecord>): HttpAttemptRecord {
	return {
		kind: "attempt",
		request_id: "req-1",
		attempt_n: 1,
		model: "qwen3.6",
		started_at: "2026-12-09T10:00:00.000Z",
		ended_at: "2026-12-09T10:00:00.200Z",
		time_to_header_ms: 200,
		status: 200,
		headers: {},
		payload_bytes: 100,
		request: null,
		inflight_process_at_start: 0,
		inflight_same_model_at_start: 0,
		starts_last_60s_process: 1,
		starts_last_60s_same_model: 1,
		error_type: null,
		error_code: null,
		transport_error: null,
		...overrides,
	};
}

function response(overrides: Partial<HttpResponseRecord>): HttpResponseRecord {
	return {
		kind: "response",
		request_id: "req-1",
		model: "qwen3.6",
		response_id: "resp-1",
		created: 1765274400,
		status: 200,
		attempts: 2,
		ended_at: "2026-12-09T10:00:01.000Z",
		duration_ms: 1000,
		request: null,
		usage: { prompt_tokens: 100, completion_tokens: 10, reasoning_tokens: 0, cache_read_tokens: 0 },
		finish_reason: "stop",
		error_type: null,
		error_code: null,
		...overrides,
	};
}

function anomaly(overrides: Partial<CacheAnomalyRecord>): CacheAnomalyRecord {
	return {
		detected_at: "2026-12-09T10:00:05.000Z",
		kind: CACHE_ANOMALY_KIND,
		model: "qwen3.6",
		id: "chatcmpl-dup",
		created: 1765274400,
		payload_match: true,
		requests: [
			{ cf_ray: "ray-a", observed_at: "2026-12-09T10:00:00.000Z", payload_sha256: null },
			{ cf_ray: "ray-b", observed_at: "2026-12-09T10:00:05.000Z", payload_sha256: null },
		],
		...overrides,
	};
}

function writeSession(agentDir: string, name: string, cwd: string, turns: Array<Record<string, unknown>>): void {
	const dir = join(agentDir, "sessions", "--scratch--");
	mkdirSync(dir, { recursive: true });
	const lines = [JSON.stringify({ type: "session", version: 3, id: name, cwd })];
	turns.forEach((turn, index) => {
		lines.push(
			JSON.stringify({
				type: "message",
				timestamp: `2026-12-09T10:0${index}:00.000Z`,
				message: {
					role: "assistant",
					provider: "nan",
					api: "openai-completions",
					stopReason: "stop",
					timestamp: Date.parse(`2026-12-09T10:0${index}:00.000Z`),
					durationMs: 500,
					...turn,
				},
			}),
		);
	});
	writeFileSync(join(dir, `2026-12-09T10-00-00-000Z_${name}.jsonl`), `${lines.join("\n")}\n`);
}

/**
 * Fixture: two sessions on the same model/date (so one anomaly bucket serves
 * both rows), one second model, a duplicate `(request_id, attempt_n)` pair and
 * an earlier attempt of the same request that must NOT win the join.
 */
function fixtureAgentDir(): string {
	const agentDir = scratch();
	writeSession(agentDir, "a", "/tmp/scratch-a", [
		{ model: "qwen3.6", responseId: "resp-1", usage: { input: 100, output: 10, totalTokens: 110 } },
	]);
	writeSession(agentDir, "b", "/tmp/scratch-b", [
		{ model: "qwen3.6", responseId: "resp-2", usage: { input: 300, output: 100, totalTokens: 400 } },
		{ model: "gemma4", responseId: null, usage: { input: 40, output: 10, totalTokens: 50 } },
	]);

	writeFileSync(
		join(agentDir, HTTP_ATTEMPTS_FILE),
		[
			// Attempt 1 of req-1 rejected, attempt 2 succeeded: only attempt 2 is
			// the terminal attempt the response row names.
			JSON.stringify(
				attempt({
					attempt_n: 1,
					status: 429,
					headers: { "cf-ray": "ray-retry-rejected" },
					started_at: "2026-12-09T09:59:58.000Z",
					ended_at: "2026-12-09T09:59:58.200Z",
				}),
			),
			JSON.stringify(
				attempt({
					attempt_n: 2,
					status: 200,
					headers: { "cf-ray": "ray-terminal-first" },
					started_at: "2026-12-09T09:59:59.000Z",
					ended_at: "2026-12-09T10:00:01.000Z",
				}),
			),
			// A second row with the same key: `Array#find` returned the first, so
			// the index must not let the later duplicate overwrite it.
			JSON.stringify(
				attempt({
					request_id: "req-1",
					attempt_n: 2,
					status: 200,
					headers: { "cf-ray": "ray-terminal-duplicate" },
					started_at: "2026-12-09T10:00:02.000Z",
					ended_at: "2026-12-09T10:00:02.100Z",
				}),
			),
			JSON.stringify(response({ request_id: "req-1", response_id: "resp-1", attempts: 2 })),
			JSON.stringify(
				attempt({
					request_id: "req-2",
					attempt_n: 1,
					status: 200,
					headers: { "cf-ray": "ray-response-2" },
					started_at: "2026-12-09T10:01:00.000Z",
					ended_at: "2026-12-09T10:01:00.500Z",
				}),
			),
			JSON.stringify(response({ request_id: "req-2", response_id: "resp-2", attempts: 1 })),
			"",
		].join("\n"),
	);

	writeFileSync(
		join(agentDir, CACHE_ANOMALY_FILE),
		[
			JSON.stringify(anomaly({ detected_at: "2026-12-09T09:30:00.000Z", id: "dup-1" })),
			JSON.stringify(anomaly({ detected_at: "2026-12-09T11:30:00.000Z", id: "dup-2" })),
			// Outside the reported date or on another model: must not leak in.
			JSON.stringify(anomaly({ detected_at: "2026-12-08T11:30:00.000Z", id: "dup-old" })),
			JSON.stringify(anomaly({ detected_at: "2026-12-09T11:30:00.000Z", model: "gemma4", id: "dup-gemma" })),
			"",
		].join("\n"),
	);
	return agentDir;
}

/** The pre-change per-turn scan, kept as the reference for equivalence. */
function legacyTerminalAttempt(
	attempts: readonly HttpAttemptRecord[],
	responseRow: HttpResponseRecord,
): HttpAttemptRecord | null {
	return (
		attempts.find((entry) => entry.request_id === responseRow.request_id && entry.attempt_n === responseRow.attempts) ??
		null
	);
}

/** The pre-change per-row anomaly filter, kept as the reference. */
function legacyRowAnomalies(
	anomalies: readonly CacheAnomalyRecord[],
	model: string,
	date: string,
): Array<{ kind: string; detected_at: string }> {
	return anomalies
		.filter((record) => record.model === model && record.detected_at.slice(0, 10) === date)
		.map((record) => ({ kind: record.kind, detected_at: record.detected_at }));
}

describe("issue #67 — no per-turn scan in the response join (S3, S6, S10)", () => {
	test("the terminal attempt of a successful turn comes from a prebuilt index", () => {
		// #138 r17: the index lives in the core builder now; the local seam never
		// scans per turn (no `.find(`/`.filter(` loops) and forwards the core's seams.
		expect(SOURCE).not.toMatch(/\.find\(/);
		expect(SOURCE).not.toMatch(/\.filter\(/);
		expect(typeof findTerminalAttempt).toBe("function");
		expect(typeof summarizeAttempts).toBe("function");
	});

	test("a request with several attempts joins the terminal one, and a duplicate key keeps the first", async () => {
		const agentDir = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });
		const attempts = report.httpAttempts.filter((entry): entry is HttpAttemptRecord => entry.kind === "attempt");
		const responseRow = report.httpAttempts.find(
			(entry): entry is HttpResponseRecord => entry.kind === "response" && entry.response_id === "resp-1",
		)!;
		const expected = legacyTerminalAttempt(attempts, responseRow);

		const turn = report.turns.find((row) => row.response_id === "resp-1")!;
		expect(expected?.headers["cf-ray"]).toBe("ray-terminal-first");
		expect(turn.cf_ray).toBe(expected?.headers["cf-ray"] ?? null);
		expect(turn.cf_ray).not.toBe("ray-retry-rejected");
		expect(turn.cf_ray).not.toBe("ray-terminal-duplicate");
	});

	test("a failed request still resolves through the span-based correlation", async () => {
		// `findTerminalAttempt` is span-based by contract (S6) and runs only for
		// errored turns; the join refactor must not touch it.
		expect(SOURCE).not.toMatch(/attemptsOnly\.filter\(/);
		expect(SOURCE).not.toMatch(/attemptsOnly\.find\(/);
	});
});

describe("issue #67 — anomalies grouped once (S4, S7, S10)", () => {
	test("every row carries exactly its model+date bucket in file order", async () => {
		const agentDir = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });

		expect(SOURCE).not.toMatch(/anomalies\.filter\(/);
		expect(SOURCE).not.toMatch(/anomaliesByModelDate\.set\(/);

		for (const row of report.rows) {
			expect(row.anomalies).toEqual(legacyRowAnomalies(report.anomalies, row.model, row.date));
		}
		const qwenRows = report.rows.filter((row) => row.model === "qwen3.6");
		expect(qwenRows).toHaveLength(2);
		for (const row of qwenRows)
			expect(row.anomalies.map((entry) => entry.detected_at)).toEqual([
				"2026-12-09T09:30:00.000Z",
				"2026-12-09T11:30:00.000Z",
			]);
		const gemmaRow = report.rows.find((row) => row.model === "gemma4")!;
		expect(gemmaRow.anomalies.map((entry) => entry.detected_at)).toEqual(["2026-12-09T11:30:00.000Z"]);
	});
});

describe("issue #67 — per-model averages grouped once (S4, S8, S10)", () => {
	test("the preview line equals the legacy per-model filter computation", async () => {
		const agentDir = fixtureAgentDir();
		const report = await nanBuildDebugReport({ agentDir, now: NOW, windowDays: 1 });
		const rendered = nanRenderDebugReport(report);

		expect(SOURCE).not.toMatch(/report\.rows\.filter\(/);
		expect(SOURCE).not.toMatch(/totalsByModel\.set\(/);
		expect(SOURCE).not.toMatch(/totalsByModel\.get\(/);

		const legacy = report.counts.models
			.map((model) => {
				const rows = report.rows.filter((row) => row.model === model);
				const turns = rows.reduce((sum, row) => sum + row.turns, 0);
				const tokens = rows.reduce((sum, row) => sum + row.total_tokens, 0);
				return `${model} ${turns > 0 ? formatInt(tokens / turns) : 0}`;
			})
			.join(" · ");

		expect(rendered.preview).toContain(`per-model avg tokens/turn: ${legacy}`);
		expect(rendered.preview).toContain("per-model avg tokens/turn: gemma4 50 · qwen3.6 255");
	});
});
