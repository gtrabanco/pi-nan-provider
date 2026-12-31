// Receipt harness for issue #63.
// Usage, from the repository root:
//   BASE=<archive of a776e1f in a scratch dir with a node_modules symlink> \
//     bun bench/issue-63-reasoning-only-circuit-breaker/diff-guard.mjs
// Writes /tmp/nan63-{base,change}.json; bench/issue-63-reasoning-only-circuit-breaker/diff-guard-compare.mjs
// diffs them in the two views (structural shape vs retryability classification).
//
// Since the #138 sweep the change tree's guard no longer lives at
// `src/reasoning-only-stream-guard.ts` — `pi-provider-core` owns it. The base
// archive (a776e1f, pre-#138) still carries the local file in `src/`, so the
// tree delta below is deliberate: BASE reads the archived local guard, CHANGE
// reads the core seam under the NaN profile (the sweep's r11 answer, referred
// to here as the differential subject).

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

const CHANGE = process.env.CHANGE ?? fileURLToPath(new URL("../..", import.meta.url));
const BASE = process.env.BASE;
if (!BASE) {
	process.stderr.write(
		"BASE must point at the base tree (git archive <rev> | tar -x -C <dir>, plus a node_modules symlink)\n",
	);
	process.exit(2);
}

const TREES = {
	base: BASE,
	change: CHANGE,
};

const base = {
	role: "assistant",
	provider: "nan",
	api: "openai-completions",
	content: [],
	timestamp: 1,
	usage: {
		input: 421000,
		output: 23612,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 444612,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	},
};

/** Fresh harness bound to one tree's guard module. */
function harness(guard) {
	let pending = {};
	function makeStream(message, opts) {
		const emit = opts?.onProviderStreamEvent;
		if (emit) {
			if (pending.marker) void emit({ nan_truncation: { reason: "reasoning_only_stream" } }, undefined);
			else void emit({ choices: [{ delta: { content: "x" }, finish_reason: null }] }, undefined);
		}
		return {
			[Symbol.asyncIterator]: async function* () {
				yield { type: "done", reason: message.stopReason, message };
			},
			result: async () => message,
		};
	}
	const api = {
		stream: (_m, _c, o) => makeStream(pending.message, o),
		streamSimple: (_m, _c, o) => makeStream(pending.message, o),
	};
	const wrapped = guard.withReasoningOnlyStreamGuard(api);
	return async function attempt({
		modelId = "mimo-v2.6-flash",
		via = "stream",
		marker = false,
		stopReason = "length",
		text,
		onChunk,
	}) {
		const message = {
			...base,
			model: modelId,
			stopReason,
			content: text ? [{ type: "text", text }] : [],
			...(marker ? { responseId: "resp-63" } : {}),
		};
		pending = { marker, message };
		const stream = await wrapped[via](
			{ id: modelId, name: modelId },
			{ messages: [], systemPrompt: "", tools: [] },
			{ onProviderStreamEvent: onChunk },
		);
		await stream.result();
		return {
			stopReason: message.stopReason,
			errorMessage: message.errorMessage ?? null,
			retryable: isRetryableAssistantError(message),
			usage: message.usage,
			responseId: message.responseId ?? null,
			content: message.content,
		};
	};
}

const SCENARIOS = {
	"marker-less length cut": async (a) => [await a({ marker: false, stopReason: "length", text: "partial" })],
	"marker-less successful stop": async (a) => [await a({ marker: false, stopReason: "stop", text: "done" })],
	"marker + stop terminal": async (a) => [await a({ marker: true, stopReason: "stop", text: "done" })],
	"single marker attempt": async (a) => [await a({ marker: true })],
	"two marker attempts": async (a) => [await a({ marker: true }), await a({ marker: true })],
	"13 consecutive markers (production reproducer)": async (a) => {
		const out = [];
		for (let i = 0; i < 13; i++) out.push(await a({ marker: true }));
		return out;
	},
	"model switch A-B-A": async (a) => [
		await a({ modelId: "A", marker: true }),
		await a({ modelId: "A", marker: true }),
		await a({ modelId: "A", marker: true }),
		await a({ modelId: "B", marker: true }),
		await a({ modelId: "A", marker: true }),
	],
	"marker, clean stop, marker again": async (a) => [
		await a({ marker: true }),
		await a({ marker: true }),
		await a({ marker: true }),
		await a({ marker: false, stopReason: "stop", text: "ok" }),
		await a({ marker: true }),
	],
	"streamSimple path": async (a) => [await a({ via: "streamSimple", marker: true })],
	"mixed stream/streamSimple": async (a) => [
		await a({ via: "stream", marker: true }),
		await a({ via: "streamSimple", marker: true }),
		await a({ via: "stream", marker: true }),
	],
	"caller hook receives chunks": async (a) => {
		const chunks = [];
		const [message] = [
			await a({
				marker: true,
				onChunk: (c) => {
					chunks.push(c);
				},
			}),
		];
		return [message, { chunks }];
	},
};

const results = {};
for (const [tree, dir] of Object.entries(TREES)) {
	// Issue #138 (F3 of the R1 review): the change tree's guard moved to
	// `pi-provider-core` (read through the NaN-side profile install, `/core`
	// barrel); the base archive keeps `src/reasoning-only-stream-guard.ts`. A
	// guard object ({ withReasoningOnlyStreamGuard, resetReasoningOnlyStreamBreaker })
	// is assembled from either source so the scenario drive below stays unchanged.
	const guard = await (async () => {
		if (tree === "change") {
			// The core resolves the breaker threshold from the active profile/env;
			// install the NaN seams the way the provider's load path does so the
			// 13-marker terminal scenario keys off the real profile value.
			const { installNanCore } = await import(`${dir}/src/core-connection.ts`);
			installNanCore();
			return await import("pi-provider-core/core");
		}
		return await import(`${dir}/src/reasoning-only-stream-guard.ts`);
	})();
	const a = harness(guard);
	results[tree] = {};
	for (const [name, run] of Object.entries(SCENARIOS)) {
		// Each scenario starts from a clean breaker (the change ships a reset seam;
		// the base has no state at all). Sequences stay inside their scenario.
		guard.resetReasoningOnlyStreamBreaker?.();
		results[tree][name] = await run(a);
	}
	writeFileSync(`/tmp/nan63-${tree}.json`, JSON.stringify(results[tree], null, 2));
}

// Two views: message SHAPE (everything but the rewritten text) and the CLASSIFICATION.
const shapeOf = (m) =>
	Array.isArray(m)
		? m.map(shapeOf)
		: m && typeof m === "object" && "errorMessage" in m
			? { ...m, errorMessage: m.errorMessage === null ? null : "<rewritten>" }
			: m;
const classOf = (m) =>
	Array.isArray(m)
		? m.map(classOf)
		: m && typeof m === "object" && "errorMessage" in m
			? { stopReason: m.stopReason, retryable: m.retryable, errorMessage: m.errorMessage }
			: m;

for (const view of ["shape", "class"]) {
	const pick = view === "shape" ? shapeOf : classOf;
	const b = JSON.stringify(Object.fromEntries(Object.entries(results.base).map(([k, v]) => [k, pick(v)])), null, 2);
	const c = JSON.stringify(Object.fromEntries(Object.entries(results.change).map(([k, v]) => [k, pick(v)])), null, 2);
	writeFileSync(`/tmp/nan63-${view}-base.json`, b);
	writeFileSync(`/tmp/nan63-${view}-change.json`, c);
}
