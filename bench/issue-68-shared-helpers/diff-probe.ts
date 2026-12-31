/**
 * Issue #68 differential probe (§6): drives every module this change touches on
 * the base archive and on the change, and prints one deterministic JSON blob so
 * `diff` can compare them byte for byte.
 *
 * Never touches the real agent dir: explicit temp paths for the sinks, a seeded
 * scratch agent dir for the debug report, injected fetch where a wire payload is
 * needed.
 *
 * Since the #138 sweep the modules live in `pi-provider-core` 1.12.2 and the
 * NaN vendor seams; the local engine copies are retired, so the probe installs
 * the NaN core seams at setup (`installNanCore()`) before any core call and
 * imports each module through the barrel/vendor seam that now owns it, in the
 * same call order the old `imp("src/<file>.ts")` list kept.
 *
 * Usage, from the repository root — `TREE` defaults to this tree:
 *   TREE=/tmp/nan68-base bun bench/issue-68-shared-helpers/diff-probe.ts > base.json
 *   bun bench/issue-68-shared-helpers/diff-probe.ts > change.json
 *   diff base.json change.json
 */

import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

process.env.PI_CODING_AGENT_DIR = join(tmpdir(), "nan68diff-agent-fixed");

const TREE = process.env.TREE ?? resolve(import.meta.dir, "..", "..");
const { pathToFileURL } = await import("node:url");
const imp = (rel: string) => import(pathToFileURL(join(TREE, rel)).href);

// Issue #138: every core call below reads the active profile/env (sinks,
// sanitizer model policy, debug report engine), so install the NaN seams the
// same way the provider's load path does — before any module import that
// resolves them.
const { installNanCore } = (await imp("src/core-connection.ts")) as any;
installNanCore();

const core = await import("pi-provider-core");
const { formatCount } = (await imp("src/usage.ts")) as any;
const debug = (await imp("src/debug-report.ts")) as any;
const nanBuildDebugReport = debug.nanBuildDebugReport;
const nanRenderDebugReport = debug.nanRenderDebugReport;
const { gatewayPairFromChunk, fingerprintPayload, createCacheAnomalyFileSink } = core;
const { sanitizeOpenAICompatPayload } = core;
const { createResponseRayFileSink } = core;
const { createHttpAttemptFileSink, readHttpAttempts } = core;
const { createMidConvoCollapseFileSink } = (await imp("src/mid-convo-system.ts")) as any;
const { wrapApiForStrictSanitization } = core;

const out: Record<string, unknown> = {};

// ── A. usage: formatCount (trunc + separators) ────────────────────────────
const NUMBERS = [
	0,
	1,
	999,
	1000,
	1234,
	1234.0,
	1234.9,
	999999,
	1000000,
	123456789,
	-1,
	-999,
	-1234,
	-1234.7,
	0.4,
	1e21,
	NaN,
	Infinity,
];
out.formatCount = NUMBERS.map((n) => `${String(n)} => ${formatCount(n)}`);

// ── B. debug report: formatInt column + isObject on metadata/rows ─────────
mkdirSync(process.env.PI_CODING_AGENT_DIR!, { recursive: true });
const sessionsDir = join(process.env.PI_CODING_AGENT_DIR!, "sessions", "--home-agent-projects-client-acme--");
mkdirSync(sessionsDir, { recursive: true });
const turn = (message: Record<string, unknown>, timestamp: string) =>
	JSON.stringify({ type: "message", timestamp, message });
writeFileSync(
	join(sessionsDir, "2026-11-24T09-59-00-000Z_a.jsonl"),
	[
		JSON.stringify({
			type: "session",
			version: 3,
			id: "a",
			cwd: "/home/agent/projects/client/acme",
			timestamp: "2026-11-24T09:59:00.000Z",
		}),
		JSON.stringify({ type: "message", message: { role: "user", content: "probe prompt" } }),
		turn(
			{
				role: "assistant",
				provider: "nan",
				api: "openai-completions",
				model: "qwen3.6",
				responseId: "chatcmpl-1",
				usage: { input: 1234567, output: 10, cacheRead: 0, cacheWrite: 0, reasoning: 0, totalTokens: 1234577 },
				stopReason: "stop",
				timestamp: Date.parse("2026-11-24T10:00:00.000Z"),
				durationMs: 2000,
				content: [{ type: "text", text: "final answer" }],
			},
			"2026-11-24T10:00:00.000Z",
		),
		turn(
			{
				role: "assistant",
				provider: "nan",
				api: "openai-completions",
				model: "glm5.3-flash",
				usage: { input: 400000, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, totalTokens: 400000 },
				stopReason: "error",
				errorMessage: '429: {"message":"Rate limit reached","type":"rate_limit_error","code":"rate_limited"}',
				timestamp: Date.parse("2026-11-24T10:05:00.000Z"),
				durationMs: 8000,
			},
			"2026-11-24T10:05:00.000Z",
		),
		"",
	].join("\n"),
);
const report = await nanBuildDebugReport({
	agentDir: process.env.PI_CODING_AGENT_DIR!,
	now: new Date("2026-11-24T12:00:00.000Z"),
	windowDays: 1,
});
const rendered = nanRenderDebugReport(report);
out.debugReport = Object.fromEntries(
	Object.entries(rendered.files)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, text]) => [name, text]),
);

// ── C. cache-anomaly: isObject on raw chunks ─────────────────────────────
const CHUNKS: unknown[] = [
	null,
	undefined,
	[],
	[1, 2],
	{},
	{ id: "chatcmpl-1", created: 1763990000 },
	{ id: "chatcmpl-1", created: "1763990000" },
	{ id: "", created: "x" },
	{ id: 42, created: 1.5 },
	{ error: { type: "rate_limit_error" } },
	"text",
	7,
];
out.gatewayPair = CHUNKS.map((chunk) => ({
	input: JSON.stringify(chunk) ?? "undefined",
	pair: gatewayPairFromChunk(chunk),
}));
out.fingerprints = CHUNKS.map((chunk) => fingerprintPayload(chunk));

// ── D. sanitizer: isPlainObject still rejects arrays ─────────────────────
const PAYLOADS: unknown[] = [
	null,
	[],
	[{ role: "user", content: "hi" }],
	{},
	{ messages: [] },
	{
		messages: [
			{ role: "system", content: "sys" },
			{ role: "user", content: "hi" },
			{
				role: "assistant",
				content: [
					{ type: "text", text: "calling" },
					{ type: "toolCall", id: "", name: "", arguments: {} },
				],
				store: true,
				reasoning_details: [{ type: "text", text: "why" }],
			},
			{ role: "tool", toolCallId: "", content: "result" },
			{ role: "assistant", content: [{ type: "thinking", thinking: "hmm" }] },
		],
		max_tokens: 512,
		stream: true,
		stream_options: { include_usage: true },
	},
];
out.sanitizer = PAYLOADS.map((payload) => ({
	input: JSON.stringify(payload) ?? "undefined",
	withStreamOptions: JSON.stringify(sanitizeOpenAICompatPayload(payload, { preserveStreamOptions: true })),
	strict: JSON.stringify(sanitizeOpenAICompatPayload(payload)),
	withMaxCompletion: JSON.stringify(sanitizeOpenAICompatPayload(payload, { preserveMaxCompletionTokens: true })),
}));

// ── E. the three bounded sinks: file bytes ──────────────────────────────
const sinkDir = mkdtempSync(join(tmpdir(), "nan68diff-sinks-"));
const RECORDS = Array.from({ length: 5 }, (_, i) => ({ n: i + 1, label: `record ${i + 1}` }));
const sinkFiles = {
	responseRays: { path: join(sinkDir, "rays.jsonl"), records: RECORDS },
	httpAttempts: { path: join(sinkDir, "attempts.jsonl"), records: RECORDS },
	midConvo: { path: join(sinkDir, "mid-convo.jsonl"), records: RECORDS },
	cacheAnomaly: { path: join(sinkDir, "anomalies.jsonl"), records: RECORDS },
} satisfies Record<string, { path: string; records: unknown[] }>;
for (const record of RECORDS) {
	createResponseRayFileSink(sinkFiles.responseRays.path, { maxLines: 50 }).record(record as never);
	createHttpAttemptFileSink(sinkFiles.httpAttempts.path, { maxLines: 50 }).record(record as never);
	createMidConvoCollapseFileSink(sinkFiles.midConvo.path, { maxLines: 50 }).record(record as never);
	createCacheAnomalyFileSink(sinkFiles.cacheAnomaly.path).record(record as never);
}
out.sinkBytes = Object.fromEntries(
	Object.entries(sinkFiles)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, { path }]) => [name, readFileSync(path, "utf8")]),
);
out.sinkReaders = {
	// Core reader: async since the sweep (the retired local reader was sync).
	attempts: (await readHttpAttempts(sinkFiles.httpAttempts.path)).length,
	midConvo: readFileSync(sinkFiles.midConvo.path, "utf8")
		.split("\n")
		.filter((line) => line.length > 0).length,
};

// ── F. provider-factory: the two isObject users on the request path ─────
const captured: string[] = [];
const fakeApi = {
	stream: async (
		_model: unknown,
		_context: unknown,
		options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> },
	) => options.onPayload?.({ messages: [] }, _model),
	streamSimple: async (
		_model: unknown,
		_context: unknown,
		options: { onPayload?: (p: unknown, m: unknown) => Promise<unknown> },
	) => options.onPayload?.({ messages: [] }, _model),
} as never;
const wrapped = wrapApiForStrictSanitization(fakeApi) as unknown as {
	stream(model: unknown, context: unknown, options?: Record<string, unknown>): Promise<unknown>;
	streamSimple(model: unknown, context: unknown, options?: Record<string, unknown>): Promise<unknown>;
};
const MODELS: unknown[] = [
	undefined,
	null,
	[],
	{},
	{ id: "a", compat: null },
	{ id: "a", compat: [] },
	{ id: "a", compat: {} },
	{ id: "a", compat: { supportsUsageInStreaming: true } },
	{ id: "a", compat: { supportsUsageInStreaming: false } },
	{ id: "a", compat: { supportsUsageInStreaming: "yes" } },
	{ id: "a", compat: { maxTokensField: "max_completion_tokens" } },
	{ id: "a", compat: { maxTokensField: "max_tokens" } },
];
const PAYLOAD = {
	messages: [{ role: "user", content: "hi" }],
	max_tokens: 512,
	max_completion_tokens: 512,
	stream: true,
	stream_options: { include_usage: true },
	store: true,
};
for (const model of MODELS) {
	captured.push(JSON.stringify(await wrapped.streamSimple(model, {}, {})));
	captured.push(
		JSON.stringify(
			await wrapped.streamSimple(
				model,
				{},
				{
					onPayload: async (payload: unknown) => ({ ...(payload as object), userTouched: true }),
				},
			),
		),
	);
}
out.providerFactory = captured;
out.providerFactoryOptions = [
	JSON.stringify(await wrapped.stream({ compat: {} }, {}, { onPayload: "not a function" })),
	JSON.stringify(await wrapped.stream({ compat: {} }, {}, undefined)),
];

process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
