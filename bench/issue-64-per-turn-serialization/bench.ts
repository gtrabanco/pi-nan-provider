/**
 * Issue #64 micro-benchmark: the provider's wrapper chain on one realistic turn.
 *
 * Builds a 562k-token and a ~200k-token turn, drives the same composed chain
 * `src/provider-factory.ts` registers, and reports CPU per turn (median/mean of
 * 8 warm turns) plus the cold first-turn RSS growth (Bun's `heapUsed` cannot
 * see the large string / Uint8Array allocations this issue removes).
 *
 * Usage, from the repository root:
 *   bun bench/issue-64-per-turn-serialization/bench.ts
 *
 * The imports are relative to this file, so the harness runs from this tree. A
 * base-vs-change comparison runs the same file inside a scratch copy of the base
 * (`git archive <base> | tar -x -C /tmp/<dir>` plus a `node_modules` symlink).
 */
import { withHttpAttemptCapture, withCacheAnomalyCapture } from "pi-provider-core";
import { withContextOverflowClassification } from "pi-provider-core";
import { withMidConvoSystemGuard } from "../../src/mid-convo-system.ts";
import { withReasoningOnlyStreamGuard } from "pi-provider-core";
import { installNanCore } from "../../src/core-connection.ts";

// D-138-02 (R1 finding F4): the wrappers below read the active provider
// profile — the core classifier, mid-convo slot and admission lookups key on
// its env family and catalog. Install the NaN seams at bench setup the way
// the migrated suites do, or the first turn throws `no provider profile
// active`.
installNanCore();

/** The only two entry points the wrapped chain is driven through. */
type StreamLike = {
	[Symbol.asyncIterator](): AsyncIterator<unknown>;
	result(): Promise<unknown>;
};
type ApiLike = {
	stream(model: unknown, context: unknown, options: unknown): StreamLike;
	streamSimple(model: unknown, context: unknown, options: unknown): StreamLike;
};

const TURNS = 8;
const CHUNKS = 3000;

/**
 * RSS sampler. Bun's `heapUsed` does not account for the large string /
 * `Uint8Array` allocations this change removes (verified: a 4 MB string moves
 * heapUsed by 16 KB while RSS grows 5 MB), so the allocation figure is the peak
 * RSS growth of one cold first turn — the only measurement that is both real
 * and comparable across the two trees. JIT is included in both.
 */
let baselineRss = 0;
let peakRss = 0;
function sample(): void {
	const used = process.memoryUsage().rss;
	if (used > peakRss) peakRss = used;
}

function buildPayload(targetChars: number) {
	const messages: Array<Record<string, unknown>> = [];
	let chars = 0;
	let index = 0;
	while (chars < targetChars) {
		const body = `message ${index} `.padEnd(1600, "x");
		const message =
			index % 2 === 0
				? { role: "user", content: body }
				: { role: "assistant", content: [{ type: "text", text: body }] };
		messages.push(message);
		chars += body.length;
		index += 1;
	}
	return {
		model: "mimo-v2.6-flash",
		stream: true,
		stream_options: { include_usage: true },
		max_tokens: 65536,
		messages: [{ role: "system", content: "You are a helpful assistant.".padEnd(12000, "s") }, ...messages],
	};
}

const chunks = Array.from({ length: CHUNKS }, (_unused, index) => ({
	id: "chatcmpl-bench",
	created: 1765000000,
	model: "mimo-v2.6-flash",
	choices: index === CHUNKS - 1 ? [{ delta: {}, finish_reason: "stop" }] : [{ delta: { content: "t" } }],
	...(index === CHUNKS - 1 ? { usage: { prompt_tokens: 562000, completion_tokens: 10 } } : {}),
}));

const message = {
	role: "assistant",
	provider: "nan",
	api: "openai-completions",
	model: "mimo-v2.6-flash",
	responseId: "chatcmpl-bench",
	content: [{ type: "text", text: "ok" }],
	usage: {
		input: 562000,
		output: 10,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 562010,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	},
	stopReason: "stop",
	timestamp: 1,
};

let currentPayload: unknown = {};

function baseStream(_model: unknown, _context: unknown, options: unknown) {
	const opts = options as Record<string, unknown>;
	const run = (async () => {
		await (opts.onPayload as ((p: unknown, m: unknown) => unknown) | undefined)?.(
			(opts as { __payload?: unknown }).__payload ?? currentPayload,
			{ id: "mimo-v2.6-flash" },
		);
		await (opts.onResponse as ((r: unknown, m: unknown) => unknown) | undefined)?.(
			{ status: 200, headers: { "cf-ray": "bench-ray" } },
			{ id: "mimo-v2.6-flash" },
		);
		sample();
		for (const [index, chunk] of chunks.entries()) {
			await (opts.onProviderStreamEvent as ((c: unknown, m: unknown) => unknown) | undefined)?.(chunk, {
				id: "mimo-v2.6-flash",
			});
			if (index % 500 === 0) sample();
		}
		return message;
	})();
	return {
		[Symbol.asyncIterator]: async function* () {
			yield { type: "done", reason: "stop", message: await run };
		},
		result: () => run,
	};
}

/** The five wrappers expect a pi-ai provider api; this adapter only needs the two entry points. */
const baseApi = {
	stream: baseStream,
	streamSimple: baseStream,
} as never;

const chain = withHttpAttemptCapture(
	withCacheAnomalyCapture(
		withContextOverflowClassification(
			withMidConvoSystemGuard(withReasoningOnlyStreamGuard(baseApi), {
				sink: { record: () => undefined },
				now: () => new Date(0),
			}),
		),
		{ sink: { record: () => undefined }, now: () => new Date(0) },
	),
	{
		sink: { record: () => undefined },
		now: () => new Date(0),
		requestId: () => "bench",
	},
) as unknown as ApiLike;

const model = { id: "mimo-v2.6-flash", contextWindow: 1_048_576, maxTokens: 65536, compat: {} };

async function turn(payload: unknown) {
	currentPayload = payload;
	const context = { messages: (payload as { messages: unknown[] }).messages };
	const stream = chain.stream(model, context, { fetch: async () => new Response(null, { status: 200 }) });
	for await (const _event of stream) {
		// consume
	}
	await stream.result();
}

function gc() {
	const bun = globalThis as { Bun?: { gc: (full: boolean) => void } };
	bun.Bun?.gc(true);
}

async function bench(label: string, targetChars: number) {
	const payload = buildPayload(targetChars);
	const tokens = Math.round(JSON.stringify(payload).length / 3.47);
	// Cold first turn: RSS growth of the whole turn, JIT included.
	gc();
	baselineRss = process.memoryUsage().rss;
	peakRss = 0;
	await turn(payload);
	const coldPeak = Math.max(0, peakRss - baselineRss);
	// Warm loop: JIT settled, per-turn CPU only.
	const times: number[] = [];
	for (let i = 0; i < TURNS; i += 1) {
		gc();
		const start = performance.now();
		await turn(payload);
		times.push(performance.now() - start);
	}
	times.sort((a, b) => a - b);
	const mean = times.reduce((sum, value) => sum + value, 0) / times.length;
	const median = times[Math.floor(times.length / 2)]!;
	const json = JSON.stringify(payload);
	console.log(
		`${label}: tokens≈${tokens} payload_json_chars=${json.length} ms/turn mean=${mean.toFixed(2)} median=${median.toFixed(2)} min=${times[0]!.toFixed(2)} max=${times.at(-1)!.toFixed(2)} cold_turn_rss_growth≈${(coldPeak / 1_048_576).toFixed(2)}MB`,
	);
}

await bench("562k-token turn", 1_950_000);
await bench("200k-token turn", 694_000);
