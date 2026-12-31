/**
 * Issue #69 — the differential probe.
 *
 * Runs the SAME case matrix through two sanitizer modules and compares the
 * output byte for byte: the shipped two-pass module and the fused candidate
 * this unit kept (`single-pass-candidate.ts`). Since the #138 sweep the shipped
 * module is `pi-provider-core`'s `sanitizeOpenAICompatPayload`; the local `src/`
 * copy is retired.
 * only allowed to be faster; every byte of every payload has to be identical,
 * including the messages it drops and the object key order it emits.
 *
 * Usage (from the repository root, arguments optional):
 *   bun bench/issue-69-sanitizer-single-pass/diff-probe.ts [shipped-module.ts] [candidate-module.ts]
 *
 * The defaults are the shipped module and the sibling
 * `single-pass-candidate.ts`.
 *
 * Exit 0 prints `identical`; a mismatch prints the case name, both outputs and
 * exits 1. Apply the candidate only after this prints `identical` AND
 * `bench/issue-69-sanitizer-single-pass/bench.ts` shows a win worth the clarity —
 * that second half is what rejected it in the first place (SPEC.md `## Outcome`).
 */
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HERE = import.meta.dir;
const ROOT = resolve(HERE, "..", "..");
// Issue #138: the shipped sanitizer is `pi-provider-core`'s
// `sanitizeOpenAICompatPayload`, read through the installed dist-bun barrel —
// the src copies (`src/openai-compat-sanitizer.ts`, then the P2 helper
// `src/nan-sanitizer.ts`) are retired, so the default no longer points at a
// src path a sweep can delete out from under this probe.
const DEFAULT_SHIPPED = join(ROOT, "node_modules", "pi-provider-core", "dist-bun", "index.js");
const DEFAULT_CANDIDATE = join(HERE, "single-pass-candidate.ts");

type Json = Record<string, unknown>;
type Sanitizer = (payload: unknown, options?: Json) => unknown;

const OPTION_SETS: Json[] = [
	{},
	{ preserveStreamOptions: true },
	{ preserveMaxCompletionTokens: true },
	{ preserveStreamOptions: true, preserveMaxCompletionTokens: true },
];

/** Payload cases: every shape the two pinned suites exercise, plus the structural edges a fused loop can move. */
export function curatedCases(): Array<{ name: string; payload: unknown }> {
	const cases: Array<{ name: string; payload: unknown }> = [];
	const push = (name: string, payload: unknown): void => {
		cases.push({ name, payload });
	};

	// ── the sanitizer suite's shapes (test/openai-compat-sanitizer.test.ts) ──
	push("no-messages", { model: "qwen3.6" });
	push("null-payload", null);
	push("string-payload", "hi");
	push("non-assistant-untouched", {
		model: "qwen3.6",
		messages: [
			{ role: "system", content: "You are a helper" },
			{ role: "user", content: "hi", custom: "keep" },
			{ role: "tool", content: "ok", tool_call_id: "call_x", name: "bash" },
		],
	});
	push("assistant-string-content", { model: "qwen3.6", messages: [{ role: "assistant", content: "plain text" }] });
	push("toolCall-block-moved", {
		model: "qwen3.6",
		messages: [
			{ role: "user", content: "hi" },
			{
				role: "assistant",
				content: [
					{ type: "text", text: "ok" },
					{ type: "toolCall", id: "call_x", name: "bash", arguments: { command: "echo hi" } },
				],
			},
		],
	});
	push("toolCall-only-block", {
		model: "qwen3.6",
		messages: [
			{ role: "user", content: "hi" },
			{
				role: "assistant",
				content: [{ type: "toolCall", id: "call_x", name: "bash", arguments: { command: "echo hi" } }],
			},
		],
	});
	push("already-standard-tool-calls", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: "ok",
				tool_calls: [
					{ id: "call_x", type: "function", function: { name: "bash", arguments: '{"command":"echo hi"}' } },
				],
			},
		],
	});
	push("dedupe-same-id", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: [
					{ type: "text", text: "ok" },
					{ type: "toolCall", id: "call_x", name: "bash", arguments: { command: "echo hi" } },
				],
				tool_calls: [
					{ id: "call_x", type: "function", function: { name: "bash", arguments: '{"command":"echo hi"}' } },
				],
			},
		],
	});
	push("reasoning-details-stripped", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: "ok",
				reasoning_details: [{ type: "reasoning.encrypted", id: "r_1", format: "base64", index: 0, data: "AAAA" }],
			},
		],
	});
	push("reasoning-content-kept", {
		model: "qwen3.6",
		messages: [{ role: "assistant", content: "ok", reasoning_content: "the reasoning trace" }],
	});
	push("generic-reasoning-mapped", {
		model: "qwen3.6",
		messages: [{ role: "assistant", content: "ok", reasoning: "think harder" }],
	});
	push("thinking-folded", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: [
					{ type: "text", text: "ok" },
					{ type: "thinking", thinking: "I will think" },
				],
			},
		],
	});
	push("empty-thinking-unknown-image", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: [
					{ type: "text", text: "ok" },
					{ type: "thinking", thinking: "   " },
					{ type: "weird", foo: 1 },
					{ type: "image_url", image_url: { url: "data:image/png;base64,AAA" } },
				],
			},
		],
	});
	push("store-and-stream-options", {
		model: "qwen3.6",
		store: false,
		stream_options: { include_usage: true },
		messages: [{ role: "user", content: "hi" }],
	});
	push("empty-tools", { model: "qwen3.6", tools: [], messages: [{ role: "user", content: "hi" }] });
	push("real-tools", {
		model: "qwen3.6",
		tools: [{ type: "function", function: { name: "bash", parameters: { type: "object" } } }],
		messages: [{ role: "user", content: "hi" }],
	});
	push("max-completion-tokens", {
		model: "qwen3.6",
		max_completion_tokens: 123,
		messages: [{ role: "user", content: "hi" }],
	});
	push("arguments-normalized", {
		model: "qwen3.6",
		messages: [
			{
				role: "assistant",
				content: "ok",
				tool_calls: [
					{ id: "call_s", type: "function", function: { name: "read", arguments: '{"path":"/x"}' } },
					{ id: "call_o", type: "function", function: { name: "write", arguments: { path: "/y" } } },
				],
			},
		],
	});
	push("fallback-id-for-idless-block", {
		model: "qwen3.6",
		messages: [{ role: "assistant", content: [{ type: "toolCall", name: "bash", arguments: { command: "echo hi" } }] }],
	});

	// ── the issue #52 shapes (test/issue-52-empty-tool-call-ids.test.ts) ──
	const phantom: Json[] = [
		{ role: "user", content: "keep going" },
		{
			role: "assistant",
			content: "Git reality confirmed.",
			tool_calls: [{ id: "", type: "function", function: { name: "", arguments: "{}" } }],
		},
		{ role: "tool", content: "Tool  not found", tool_call_id: "" },
	];
	push("phantom-turn", { model: "mimo-v2.6-flash", messages: phantom });
	push("phantom-then-more", {
		model: "mimo-v2.6-flash",
		messages: [
			...phantom,
			{ role: "user", content: "again" },
			{
				role: "assistant",
				content: null,
				tool_calls: [
					{ id: "", type: "function", function: { name: "bash", arguments: "{}" } },
					{ id: "call_keep", type: "function", function: { name: "read", arguments: "{}" } },
				],
			},
			{ role: "tool", content: "one", tool_call_id: "" },
			{ role: "tool", content: "two", tool_call_id: "call_keep" },
		],
	});
	push("grammar-call-untouched", {
		model: "mimo-v2.6-flash",
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [
					{ id: "call_named", type: "function", function: { name: "", arguments: "{}" } },
					{ id: "call_grammar", type: "custom", custom: { name: "json", input: "{}" } },
				],
			},
		],
	});
	push("pairwise-empty-ids", {
		model: "mimo-v2.6-flash",
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [
					{ id: "", type: "function", function: { name: "bash", arguments: "{}" } },
					{ id: "", type: "function", function: { name: "read", arguments: "{}" } },
				],
			},
			{ role: "tool", content: "first", tool_call_id: "" },
			{ role: "tool", content: "second", tool_call_id: "" },
		],
	});
	push("orphan-real-id-kept", {
		model: "mimo-v2.6-flash",
		messages: [
			{ role: "user", content: "hi" },
			{ role: "tool", content: "ok", tool_call_id: "call_unknown" },
		],
	});
	push("unbound-empty-dropped", {
		model: "mimo-v2.6-flash",
		messages: [
			{ role: "user", content: "hi" },
			{ role: "tool", content: "Tool  not found", tool_call_id: "" },
		],
	});

	// ── structural edges the fused loop could disturb ──
	push("non-object-messages", { messages: [null, "text", [], 42, { role: "user", content: "hi" }] });
	push("empty-message-list", { messages: [] });
	push("assistant-empty-tool-calls-array", { messages: [{ role: "assistant", content: "ok", tool_calls: [] }] });
	push("assistant-non-array-content", { messages: [{ role: "assistant", content: 7 }] });
	push("tool-non-string-id", {
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "", type: "function", function: { name: "x", arguments: "{}" } }],
			},
			{ role: "tool", content: "r", tool_call_id: 5 },
		],
	});
	push("result-before-call", {
		messages: [
			{ role: "tool", content: "early", tool_call_id: "" },
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "", type: "function", function: { name: "late", arguments: "{}" } }],
			},
			{ role: "tool", content: "late-result", tool_call_id: "" },
		],
	});
	push("window-reset-by-user", {
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "", type: "function", function: { name: "a", arguments: "{}" } }],
			},
			{ role: "user", content: "interrupt" },
			{ role: "tool", content: "after-user", tool_call_id: "" },
		],
	});
	push("more-results-than-calls", {
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: "call_one", type: "function", function: { name: "a", arguments: "{}" } }],
			},
			{ role: "tool", content: "1", tool_call_id: "" },
			{ role: "tool", content: "2", tool_call_id: "" },
		],
	});
	push("grammar-call-then-empty-result", {
		messages: [
			{ role: "assistant", content: null, tool_calls: [{ id: "", type: "custom", custom: { name: "json" } }] },
			{ role: "tool", content: "r", tool_call_id: "" },
		],
	});
	push("tool-calls-with-non-object-entries", {
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [null, "x", { id: "call_a", type: "function", function: { name: "a", arguments: "{}" } }],
			},
		],
	});
	push("extra-assistant-fields-preserved", {
		messages: [
			{
				role: "assistant",
				content: "ok",
				provider: "nan",
				api: "openai-completions",
				model: "qwen3.6",
				reasoning: "r",
				tool_calls: [{ id: "call_a", type: "function", function: { name: "a", arguments: "{}" }, extra: true }],
			},
		],
	});
	push("null-tool-call-id", {
		messages: [
			{
				role: "assistant",
				content: null,
				tool_calls: [{ id: null, type: "function", function: { name: "", arguments: null } }],
			},
			{ role: "tool", content: "r", tool_call_id: null },
		],
	});

	return cases;
}

/** Seeded LCG: both sides must generate the identical fuzz stream. */
function makeRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 0x100000000;
	};
}

const IDS = ["", "call_a", "call_b", "call_c", 0, null, undefined];
const ROLES = ["assistant", "tool", "user", "system", "developer", undefined, 42];
const PART_TYPES = ["text", "thinking", "toolCall", "image_url", "weird", undefined];

/** Random payload generator: mixed roles, empty/real/typed ids, grammar calls, non-object entries, option-bait top-level fields. */
/** A payload case: the curated ones carry no options, the fuzz ones do. */
type ProbeCase = { name: string; payload: unknown; options?: Json };

export function fuzzCases(seed: number, count: number): ProbeCase[] {
	const random = makeRandom(seed);
	const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)] as T;
	const maybe = (probability: number): boolean => random() < probability;

	const cases: ProbeCase[] = [];
	for (let n = 0; n < count; n++) {
		const length = Math.floor(random() * 8);
		const messages: unknown[] = [];
		for (let i = 0; i < length; i++) {
			if (maybe(0.06)) {
				messages.push(pick<unknown>([null, "text", 42, [], true]));
				continue;
			}
			const message: Json = { role: pick(ROLES) };
			if (maybe(0.85)) {
				const contentKind = random();
				if (contentKind < 0.3) message.content = `text ${i}`;
				else if (contentKind < 0.4) message.content = null;
				else if (contentKind < 0.5) message.content = 7;
				else {
					const parts: unknown[] = [];
					const partCount = Math.floor(random() * 3);
					for (let p = 0; p < partCount; p++) {
						const type = pick(PART_TYPES);
						if (type === "text") parts.push({ type, text: `t${p}` });
						else if (type === "thinking") parts.push({ type, thinking: maybe(0.5) ? "think" : "  " });
						else if (type === "image_url") parts.push({ type, image_url: { url: "data:image/png;base64,AAA" } });
						else if (type === "toolCall")
							parts.push({
								type,
								...(maybe(0.5) ? { id: pick(IDS) } : {}),
								...(maybe(0.7) ? { name: pick(["bash", "", "read"]) } : {}),
								arguments: pick<unknown>([{}, "{}", null, 3]),
							});
						else parts.push({ type, foo: 1 });
					}
					message.content = parts;
				}
			}
			if (maybe(0.35)) {
				const calls: unknown[] = [];
				const callCount = Math.floor(random() * 3);
				for (let c = 0; c < callCount; c++) {
					if (maybe(0.05)) {
						calls.push(pick<unknown>([null, "x"]));
						continue;
					}
					const type = maybe(0.15) ? "custom" : "function";
					calls.push({
						...(maybe(0.6) ? { id: pick(IDS) } : {}),
						type,
						...(type === "function"
							? {
									function: {
										...(maybe(0.6) ? { name: pick(["bash", "", "read"]) } : {}),
										arguments: pick<unknown>([{}, "{}", null, 4]),
									},
								}
							: { custom: { name: "json" } }),
					});
				}
				message.tool_calls = calls;
			}
			if (maybe(0.3)) message.tool_call_id = pick(IDS);
			if (maybe(0.1)) message.reasoning = "why";
			if (maybe(0.05)) message.reasoning_details = [{ type: "reasoning.text", text: "x" }];
			if (maybe(0.05)) message.extra = { keep: true };
			messages.push(message);
		}
		const options = pick(OPTION_SETS);
		const payload: Json = {
			model: "qwen3.6",
			messages,
			...(maybe(0.3) ? { store: false } : {}),
			...(maybe(0.3) ? { stream_options: { include_usage: true } } : {}),
		};
		if (maybe(0.15)) payload.tools = [];
		else if (maybe(0.15)) payload.tools = [{ type: "function", function: { name: "bash" } }];
		if (maybe(0.15)) payload.max_completion_tokens = 10;
		if (maybe(0.1)) payload.max_tokens = 10;
		cases.push({ name: `fuzz-${n}`, payload, options });
	}
	return cases;
}

async function loadSanitizer(file: string): Promise<Sanitizer> {
	const module = (await import(pathToFileURL(file).href)) as { sanitizeOpenAICompatPayload: Sanitizer };
	return module.sanitizeOpenAICompatPayload;
}

function dump(value: unknown): string {
	return JSON.stringify(value);
}

function caseMatrix(): Array<{ name: string; payload: unknown; options: Json }> {
	const out: Array<{ name: string; payload: unknown; options: Json }> = [];
	for (const item of curatedCases()) {
		for (const options of OPTION_SETS)
			out.push({ name: `${item.name} ${JSON.stringify(options)}`, payload: item.payload, options });
	}
	for (const item of fuzzCases(0x69_2026, 4000))
		out.push({ name: item.name, payload: item.payload, options: item.options ?? {} });
	return out;
}

async function main(): Promise<void> {
	const [baseFile = DEFAULT_SHIPPED, candidateFile = DEFAULT_CANDIDATE, ...rest] = process.argv.slice(2);
	if (rest.length > 0) {
		process.stderr.write(
			"usage: bun bench/issue-69-sanitizer-single-pass/diff-probe.ts [shipped-module.ts] [candidate-module.ts]\n",
		);
		process.exit(2);
	}

	const base = await loadSanitizer(baseFile);
	const change = await loadSanitizer(candidateFile);
	const matrix = caseMatrix();
	let mismatches = 0;
	for (const item of matrix) {
		const before = dump(base(structuredClone(item.payload), item.options));
		const after = dump(change(structuredClone(item.payload), item.options));
		if (before !== after) {
			mismatches += 1;
			if (mismatches <= 5) {
				process.stderr.write(
					`MISMATCH ${item.name}\n  base:   ${before.slice(0, 600)}\n  change: ${after.slice(0, 600)}\n`,
				);
			}
		}
	}
	if (mismatches > 0) {
		process.stderr.write(`${mismatches} mismatching case(s) of ${matrix.length}\n`);
		process.exit(1);
	}
	process.stdout.write(
		`identical across ${matrix.length} cases (${curatedCases().length} curated × ${OPTION_SETS.length} option sets + ${matrix.length - curatedCases().length * OPTION_SETS.length} fuzz)\n`,
	);
}

if (import.meta.main) await main();
