/**
 * Issue #69 — the before/after micro-benchmark.
 *
 * Times the same 488k-token / 1200-message payloads through two sanitizer
 * modules: the shipped two-pass module and the fused candidate this unit kept
 * (`single-pass-candidate.ts`). Since the #138 sweep the shipped module is
 * `pi-provider-core`'s `sanitizeOpenAICompatPayload` (its dist-bun barrel);
 * the local `src/` copy is retired.
 *
 *   sanitize            `sanitizeOpenAICompatPayload(payload)` — the step the
 *                       change would rewrite, i.e. what the issue's "~9.2 ms per
 *                       turn" times.
 *   sanitize+stringify  the same plus `JSON.stringify(body)`: what a turn
 *                       actually pays for this step before the payload leaves pi.
 *
 * Three payload shapes, all 1200 messages:
 *
 *   tool-turn    the wire shape pi-ai produces on a tool-heavy session (string
 *                content, serialized arguments): the realistic case.
 *   tool-dense   three announced calls per assistant message, each with its own
 *                result: the most repair work per message.
 *   array-heavy  `content` as `text`/`thinking`/`toolCall` block arrays: not the
 *                wire shape (pi-ai folds those before the sanitizer sees them),
 *                included only to test the issue's premise against the shape that
 *                would make the block-folding path expensive.
 *
 * Both modules run in one process, interleaved round by round with the order
 * flipped on odd rounds, so a load spike hits both sides instead of one. The
 * host is shared and loaded; `min` is printed next to `median` because the
 * least-interrupted run is the cleaner CPU figure.
 *
 * Before timing, the bench proves it is timing real work: the shipped module's
 * output must be a full message list with repaired, bound tool ids, and the
 * candidate's output must be byte-identical to it. A benchmark that silently
 * timed an early return would be worse than no benchmark.
 *
 * Usage (from the repository root, arguments optional):
 *   bun bench/issue-69-sanitizer-single-pass/bench.ts [shipped-module.ts] [candidate-module.ts] [--rounds 40]
 *
 * The defaults are this tree's shipped module and the sibling
 * `single-pass-candidate.ts`, so the no-argument run measures the pair the unit
 * compared.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HERE = import.meta.dir;
const ROOT = resolve(HERE, "..", "..");
// Issue #138: `src/openai-compat-sanitizer.ts` (and the P2 helper
// `src/nan-sanitizer.ts`) is retired — the shipped sanitizer lives in
// `pi-provider-core`, read straight through the installed dist-bun barrel so
// the harness keeps its shipped-vs-candidate shape without importing a
// deleted path (an archived-tree re-run resolves the same barrel through the
// archive's `node_modules` symlink).
const DEFAULT_SHIPPED = join(ROOT, "node_modules", "pi-provider-core", "dist-bun", "index.js");
const DEFAULT_CANDIDATE = join(HERE, "single-pass-candidate.ts");

type Json = Record<string, unknown>;
type Sanitizer = (payload: unknown, options?: Json) => unknown;

/** 488k tokens at the project's 3.47 chars/token estimate (issue #52), in 1200 messages. */
const MESSAGE_COUNT = 1200;
const FILLER_CHARS = 1_600;

/** Deterministic filler: no RNG so both modules see byte-identical text. */
function filler(index: number, chars: number): string {
	const base = `turn ${index} — the assistant keeps its reasoning and the tool output stays in history. `;
	let text = "";
	while (text.length < chars) text += base;
	return text.slice(0, chars);
}

/** The wire shape: string content, arguments already serialized, real result ids. */
function buildToolTurnPayload(): Json {
	const messages: Json[] = [];
	let index = 0;
	while (messages.length < MESSAGE_COUNT) {
		const callId = `call_${index}`;
		messages.push({ role: "user", content: filler(index, FILLER_CHARS) });
		messages.push({
			role: "assistant",
			content: filler(index + 1, FILLER_CHARS),
			reasoning_content: filler(index + 2, 200),
		});
		messages.push({
			role: "assistant",
			content: null,
			tool_calls: [
				{
					id: callId,
					type: "function",
					function: { name: "bash", arguments: JSON.stringify({ command: `echo ${index}` }) },
				},
				{
					id: `${callId}_b`,
					type: "function",
					function: { name: "read", arguments: JSON.stringify({ path: `/tmp/${index}` }) },
				},
			],
		});
		messages.push({ role: "tool", tool_call_id: callId, content: filler(index + 3, FILLER_CHARS) });
		messages.push({ role: "tool", tool_call_id: `${callId}_b`, content: filler(index + 4, FILLER_CHARS) });
		index += 6;
	}
	return {
		model: "qwen3.6",
		messages: messages.slice(0, MESSAGE_COUNT),
		stream_options: { include_usage: true },
		max_completion_tokens: 4096,
	};
}

/** Three announced calls per assistant message, each answered by its own result. */
function buildToolDensePayload(): Json {
	const messages: Json[] = [];
	let index = 0;
	while (messages.length < MESSAGE_COUNT) {
		const callIds = [`call_${index}_a`, `call_${index}_b`, `call_${index}_c`];
		messages.push({ role: "user", content: filler(index, FILLER_CHARS) });
		messages.push({
			role: "assistant",
			content: null,
			tool_calls: callIds.map((id, position) => ({
				id,
				type: "function",
				function: {
					name: position === 0 ? "bash" : position === 1 ? "read" : "grep",
					arguments: JSON.stringify({ index, position }),
				},
			})),
		});
		for (const id of callIds) messages.push({ role: "tool", tool_call_id: id, content: filler(index, FILLER_CHARS) });
		index += 5;
	}
	return {
		model: "qwen3.6",
		messages: messages.slice(0, MESSAGE_COUNT),
		stream_options: { include_usage: true },
		max_completion_tokens: 4096,
	};
}

/** `content` as block arrays: not the wire shape, the most expensive shape for the block-folding path. */
function buildArrayHeavyPayload(): Json {
	const messages: Json[] = [];
	let index = 0;
	while (messages.length < MESSAGE_COUNT) {
		const callId = `call_${index}`;
		messages.push({
			role: "user",
			content: [
				{ type: "text", text: filler(index, FILLER_CHARS) },
				{ type: "text", text: filler(index + 1, 200) },
			],
		});
		messages.push({
			role: "assistant",
			content: [
				{ type: "thinking", thinking: filler(index + 2, 300) },
				{ type: "text", text: filler(index + 3, 200) },
				{ type: "toolCall", id: callId, name: "bash", arguments: { command: `echo ${index}` } },
			],
			reasoning_details: [{ type: "reasoning.text", text: "sig" }],
		});
		messages.push({
			role: "tool",
			tool_call_id: callId,
			content: [{ type: "text", text: filler(index + 4, FILLER_CHARS) }],
		});
		index += 5;
	}
	return { model: "qwen3.6", messages: messages.slice(0, MESSAGE_COUNT), stream_options: { include_usage: true } };
}

function min(values: number[]): number {
	return values.reduce((lowest, value) => (value < lowest ? value : lowest), Number.POSITIVE_INFINITY);
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? (sorted[middle] as number)
		: ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

async function loadSanitizer(file: string): Promise<Sanitizer> {
	const module = (await import(pathToFileURL(file).href)) as { sanitizeOpenAICompatPayload: Sanitizer };
	return module.sanitizeOpenAICompatPayload;
}

function timeSanitize(sanitize: Sanitizer, payload: Json): number {
	const start = performance.now();
	sanitize(payload);
	return performance.now() - start;
}

function timeWire(sanitize: Sanitizer, payload: Json): number {
	const start = performance.now();
	JSON.stringify(sanitize(payload));
	return performance.now() - start;
}

/**
 * The benchmark must time the real path. A payload that hit an early return
 * would make both modules look fast and the comparison meaningless, so every
 * shape is checked before it is timed: the output has a full message list, every
 * announced call and every result carries a non-empty id, and the candidate's
 * bytes equal the shipped module's.
 */
function assertRealWork(shape: string, payload: Json, shipped: Sanitizer, candidate: Sanitizer): void {
	const shippedOut = shipped(payload) as Json;
	const messages = Array.isArray(shippedOut.messages) ? (shippedOut.messages as Json[]) : [];
	if (messages.length !== (payload.messages as Json[]).length) {
		throw new Error(
			`${shape}: the shipped module changed the message count (${messages.length}) — the bench would time a degraded path`,
		);
	}
	const callIds = messages
		.flatMap((message) =>
			message.role === "assistant" && Array.isArray(message.tool_calls) ? (message.tool_calls as Json[]) : [],
		)
		.map((call) => call.id);
	const resultIds = messages.filter((message) => message.role === "tool").map((message) => message.tool_call_id);
	if (callIds.length === 0 || resultIds.length === 0)
		throw new Error(`${shape}: payload has no tool calls/results — wrong shape for this bench`);
	if ([...callIds, ...resultIds].some((id) => typeof id !== "string" || id.length === 0)) {
		throw new Error(`${shape}: a tool id is empty after sanitizing — the repair path did not run`);
	}
	if (JSON.stringify(shippedOut) !== JSON.stringify(candidate(payload))) {
		throw new Error(
			`${shape}: the candidate's output differs from the shipped module — time them only after bench/issue-69-sanitizer-single-pass/diff-probe.ts prints identical`,
		);
	}
}

async function main(): Promise<void> {
	const args = process.argv.slice(2);
	const positional: string[] = [];
	let rounds = 40;
	for (let index = 0; index < args.length; index += 1) {
		const arg = args[index]!;
		if (arg === "--rounds") {
			rounds = Number(args[index + 1]);
			index += 1;
		} else if (arg.startsWith("--")) {
			process.stderr.write(`unknown option: ${arg}\n`);
			process.exit(2);
		} else {
			positional.push(arg);
		}
	}
	const shippedFile = positional[0] ?? DEFAULT_SHIPPED;
	const candidateFile = positional[1] ?? DEFAULT_CANDIDATE;
	if (positional.length > 2) {
		process.stderr.write(
			"usage: bun bench/issue-69-sanitizer-single-pass/bench.ts [shipped-module.ts] [candidate-module.ts] [--rounds 40]\n",
		);
		process.exit(2);
	}
	if (!Number.isInteger(rounds) || rounds < 2) {
		process.stderr.write("--rounds must be an integer >= 2\n");
		process.exit(2);
	}

	const base = await loadSanitizer(shippedFile);
	const change = await loadSanitizer(candidateFile);
	const load = readFileSync("/proc/loadavg", "utf8").trim().split(" ").slice(0, 3).join(" ");
	const round3 = (value: number): string => value.toFixed(3);
	const delta = (before: number, after: number): string => `${(((before - after) / before) * 100).toFixed(1)}% faster`;

	const lines: string[] = [
		`host load (1/5/15 min, ${osCpus()} cores): ${load}`,
		`rounds: ${rounds} warm runs per side, after one warm-up per side`,
	];

	for (const [shape, payload] of [
		["tool-turn", buildToolTurnPayload()],
		["tool-dense", buildToolDensePayload()],
		["array-heavy", buildArrayHeavyPayload()],
	] as const) {
		assertRealWork(shape, payload, base, change);
		const messages = payload.messages as unknown[];
		const bytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
		const tokens = Math.round(JSON.stringify(messages).length / 3.47);

		timeSanitize(base, payload);
		timeSanitize(change, payload);

		const sanitizeBase: number[] = [];
		const sanitizeChange: number[] = [];
		const wireBase: number[] = [];
		const wireChange: number[] = [];

		for (let round = 0; round < rounds; round++) {
			if (round % 2 === 0) {
				sanitizeBase.push(timeSanitize(base, payload));
				wireBase.push(timeWire(base, payload));
				sanitizeChange.push(timeSanitize(change, payload));
				wireChange.push(timeWire(change, payload));
			} else {
				sanitizeChange.push(timeSanitize(change, payload));
				wireChange.push(timeWire(change, payload));
				sanitizeBase.push(timeSanitize(base, payload));
				wireBase.push(timeWire(base, payload));
			}
		}

		const row = (label: string, before: number[], after: number[]): string =>
			`${label.padEnd(22)}${round3(median(before)).padStart(14)}${round3(median(after)).padStart(15)}${round3(min(before)).padStart(12)}${round3(min(after)).padStart(13)}   ${delta(median(before), median(after))}`;

		lines.push(
			``,
			`payload (${shape}): ${messages.length} messages, ${tokens.toLocaleString("en-US")} estimated tokens, ${(bytes / 1024 / 1024).toFixed(2)} MiB JSON`,
			`metric                    base median (ms)   change median   base min   change min   median delta`,
			row("sanitize", sanitizeBase, sanitizeChange),
			row("sanitize + stringify", wireBase, wireChange),
		);
	}

	lines.push(
		"",
		"median: central sample; min: least-interrupted run (the host is shared, so min is the cleaner CPU figure).",
		"",
	);
	process.stdout.write(`${lines.join("\n")}\n`);
}

function osCpus(): number {
	return Number(
		readFileSync("/proc/cpuinfo", "utf8")
			.split("\n")
			.filter((line) => line.startsWith("processor")).length,
	);
}

if (import.meta.main) await main();
