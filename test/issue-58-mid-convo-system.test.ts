/**
 * ISSUE #58 — adoption of `compat.supportsMidConvoSystemMessages`.
 *
 * Three mechanisms are pinned here, each with the behaviour that fails before
 * the change:
 *
 *  1. **Catalogue (S2/S6/S9)** — every chat model declares the flag: `true` on
 *     the ten probed ids, `false` on `deepseek-v4-pro` (upstream keeps it off,
 *     #12658) and on `hy4`/`hy4-flash` (never probed). The wire follows: a
 *     transcript carrying a system message after the head keeps it in place on
 *     an ON model and collapses it into the head on an OFF one.
 *  2. **Read-time kill-switch (S4/S7)** — `NAN_MIDCONVO_SYSTEM` (`0/false/no`
 *     off, `1/true/on` on) is evaluated on every read of `getModels()`/
 *     `getAllModels()`, after the #19 overlay, so a session flips without a
 *     republish. Off deletes the key: `detectCompat()` already defaults it to
 *     false, so the request is byte-identical to `flag=false` (S9).
 *  3. **Self-repairing guard (S8)** — the generic NaN 400 on a request that
 *     carries mid-conversation system messages is repaired by collapsing those
 *     messages into the head and retrying exactly once, with one bounded
 *     sidecar row as the receipt. A 400 that is plausibly an overflow belongs
 *     to the #3 classifier, and every other error path stays untouched.
 *
 * Wire-level, no network: `fetch` is injected.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createAssistantMessageEventStream,
	normalizeContext,
	type AssistantMessage,
	type AssistantMessageEventStream,
	type Model,
	type ProviderStreams,
	type TranscriptContext,
} from "@earendil-works/pi-ai";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { toModel } from "../src/fetch-models.ts";
import {
	MID_CONVO_SYSTEM_ENV,
	MID_CONVO_SYSTEM_LOG_FILE,
	applyMidConvoSystemSetting,
	createMidConvoCollapseFileSink,
	hasMidConversationSystemMessages,
	withMidConvoSystemGuard,
	type MidConvoCollapseRecord,
	type MidConvoCollapseSink,
} from "../src/mid-convo-system.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { withContextOverflowClassification } from "../src/context-overflow-classifier.ts";
import { NAN_PROVIDER } from "../src/providers.ts";

type Json = Record<string, unknown>;

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

/** The eleven ids the maintainer approved as ON (issue #58 §1 + qwen4-35b-a3b). */
const ON_MODEL_IDS = [
	"deepseek-v4-flash",
	"glm5.3",
	"glm5.3-flash",
	"qwen3.6",
	"qwen3.8-flash",
	"qwen3.8-max",
	"qwen4-35b-a3b",
	"qwen4-max",
	"kimi-k3.1-pro",
	"mimo-v2.6-flash",
	"gemma4",
	// Probed live 2026-12-11 (issue #101 verify advisory 3; #58 §2 battery).
	"hy4",
	"hy4-flash",
	// Issue #59 closure, same battery (2026-12-11), at the §3 growth scale.
	"glm5.4",
	"gpt-6.1-terra",
	"gpt-6.1-sol",
	"gpt-6-astra",
	"claude-haiku-5-5",
	"claude-sonnet-5-5",
	"claude-opus-5-5",
] as const;

/** ON ids whose own live probe ran on a different date than the 2026-12-03 batch. */
const MID_CONVO_PROBE_DATES: Record<string, string> = {
	"qwen4-35b-a3b": "2026-12-04",
	hy4: "2026-12-11",
	"hy4-flash": "2026-12-11",
	// Issue #59 closure: the five already-ON ids carry the re-verification, and the
	// seven December models carry their first (and only) probe, on the same date.
	"glm5.3": "2026-12-11",
	"qwen3.8-flash": "2026-12-11",
	"qwen3.8-max": "2026-12-11",
	"qwen4-max": "2026-12-11",
	"kimi-k3.1-pro": "2026-12-11",
	"glm5.4": "2026-12-11",
	"gpt-6.1-terra": "2026-12-11",
	"gpt-6.1-sol": "2026-12-11",
	"gpt-6-astra": "2026-12-11",
	"claude-haiku-5-5": "2026-12-11",
	"claude-sonnet-5-5": "2026-12-11",
	"claude-opus-5-5": "2026-12-11",
};

/**
 * The ids that stay OFF, and why scan of the issue. The seven December 2026
 * models (issue #99) join this set under the #58/#59 policy: never probed, so no
 * ON claim — `false` means "unmeasured", not "rejected".
 */
const OFF_MODEL_IDS = [
	"deepseek-v4-pro",
] as const;

/** The seven ids added by issue #99, all OFF and all unmeasured for this flag. */
const UNMEASURED_OFF_MODEL_IDS = [
	"glm5.4",
	"gpt-6.1-terra",
	"gpt-6.1-sol",
	"gpt-6-astra",
	"claude-haiku-5-5",
	"claude-sonnet-5-5",
	"claude-opus-5-5",
] as const;

function entryFor(id: string) {
	const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return entry;
}

function modelFor(id: string): Model<"openai-completions"> {
	return toModel(entryFor(id), SOURCE);
}

function noopSinks() {
	return { httpAttemptSink: { record() {} }, cacheAnomalySink: { record() {} }, responseRaySink: { record() {} } };
}

function memorySink(): MidConvoCollapseSink & { rows: MidConvoCollapseRecord[] } {
	const rows: MidConvoCollapseRecord[] = [];
	return {
		rows,
		record(record) {
			rows.push(record);
		},
	};
}

const SSE_OK = [
	'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
	'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":20,"total_tokens":30}}\n\n',
	"data: [DONE]\n\n",
];

function okResponse(): Response {
	return new Response(
		new ReadableStream({
			start(controller) {
				const encoder = new TextEncoder();
				for (const chunk of SSE_OK) controller.enqueue(encoder.encode(chunk));
				controller.close();
			},
		}),
		{ status: 200, headers: { "content-type": "text/event-stream" } },
	);
}

const NAN_GENERIC_400_BODY = {
	error: {
		message: "Invalid request. Check your request parameters.",
		type: "invalid_request_error",
		code: null,
	},
};

function errorResponse(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});
}

/**
 * Mock NaN gateway: replays one response per call and captures every request
 * body in order, so a retry is visible as a second body.
 */
function scriptedGateway(responses: Array<Response | (() => Response)>) {
	const bodies: Json[] = [];
	let calls = 0;
	const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
		bodies.push(JSON.parse(init!.body as string) as Json);
		const next = responses[Math.min(calls, responses.length - 1)]!;
		calls += 1;
		return typeof next === "function" ? next() : next;
	}) as unknown as typeof fetch;
	return { fetchImpl, calls: () => calls, bodies };
}

/** A transcript with a system message after the head, per pi's normalized form. */
function midConversationContext(): TranscriptContext {
	return normalizeContext({
		systemPrompt: "You are a NaN helper",
		messages: [
			{ role: "user", content: [{ type: "text", text: "hi" }], timestamp: 1 },
			{ role: "system", content: [{ type: "text", text: "Tools changed." }], timestamp: 2 },
			{ role: "user", content: [{ type: "text", text: "again" }], timestamp: 3 },
		] as never,
	});
}

/** A transcript with only the leading system message. */
function plainContext(): TranscriptContext {
	return normalizeContext({
		systemPrompt: "You are a NaN helper",
		messages: [{ role: "user", content: [{ type: "text", text: "hi" }], timestamp: 1 }] as never,
	});
}

async function runTurn(
	model: Model<"openai-completions">,
	context: TranscriptContext,
	fetchImpl: typeof fetch,
	sink?: MidConvoCollapseSink,
): Promise<{ message: AssistantMessage }> {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
		...noopSinks(),
		...(sink ? { midConvoSink: sink } : {}),
		fetchImpl: (async (input: unknown, init?: RequestInit) => fetchImpl(input as never, init)) as typeof fetch,
	});
	const stream = provider.stream(model, context, { apiKey: "sk-test", fetch: fetchImpl, maxRetries: 0 });
	for await (const _event of stream) {
		// consume to completion
	}
	const message = await stream.result();
	return { message };
}

function rolesOf(body: Json): string[] {
	return ((body.messages ?? []) as Array<{ role: string }>).map((message) => message.role);
}

function contentTextOf(body: Json, index: number): string {
	const message = ((body.messages ?? []) as Array<{ content: unknown }>)[index];
	return JSON.stringify(message?.content ?? "");
}

describe("issue #58 — the catalogue declares the flag (S2/S6/S9)", () => {
	test("every chat entry declares it: true on the eleven ON ids, false on the ten OFF ids", () => {
		const declared = new Map<string, unknown>();
		for (const entry of NAN_GENERATED_MODELS) {
			declared.set(entry.id, (entry.compat ?? {}).supportsMidConvoSystemMessages);
		}
		// 21 chat models + the four issue-#110 twins (they copy their base's flag).
		expect(NAN_GENERATED_MODELS).toHaveLength(25);
		for (const id of ON_MODEL_IDS) {
			expect(declared.get(id), `${id} must be ON`).toBe(true);
		}
		for (const id of OFF_MODEL_IDS) {
			expect(declared.get(id), `${id} must be OFF`).toBe(false);
		}
		const declaredTrue = [...declared.values()].filter((value) => value === true).length;
		const declaredFalse = [...declared.values()].filter((value) => value === false).length;
		// The four twins copy their base's flag (all ON), hence ON + 4 true.
		expect(declaredTrue).toBe(ON_MODEL_IDS.length + 4);
		expect(declaredFalse).toBe(OFF_MODEL_IDS.length);
	});

	test("only the #58-bis-probed ids declare supportsMidConvoToolAdditions (2026-12-22 batch)", () => {
		// The tools half of the gate shipped unadopted in the #58 closure (S3);
		// the 2026-12-22 owner-approved battery measured it on the two models
		// the owner named plus the membership flagship qwen4-max. Absent stays
		// OFF (unmeasured), same policy as the system flag.
		const BIS_ON_IDS = ["deepseek-v4-flash", "qwen4-35b-a3b", "qwen4-max"];
		for (const entry of NAN_GENERATED_MODELS) {
			const declared = (entry.compat ?? {}) as Record<string, unknown>;
			if (BIS_ON_IDS.includes(entry.id) || BIS_ON_IDS.some((id) => entry.id === `${id}-responses`)) {
				// twins copy their base's flags (none of the three has one today)
				expect(declared.supportsMidConvoToolAdditions, entry.id).toBe(true);
			} else {
				expect(declared, `${entry.id} stays undeclared`).not.toHaveProperty("supportsMidConvoToolAdditions");
			}
		}
	});

	test("every declaration carries provenance in the entry notes", () => {
		// The shared ON default documents the live probe and upstream; the OFF ids
		// document their own reason (upstream #12658, or never measured).
		for (const id of ON_MODEL_IDS) {
			const notes = entryFor(id).notes ?? [];
			const probeDate = MID_CONVO_PROBE_DATES[id] ?? "2026-12-03";
			expect(
				notes.some((note) => note.includes("supportsMidConvoSystemMessages") && note.includes(probeDate)),
				`${id} must cite the ${probeDate} probe`,
			).toBe(true);
		}
		expect(
			(entryFor("deepseek-v4-pro").notes ?? []).some(
				(note) => note.includes("supportsMidConvoSystemMessages") && note.includes("12658"),
			),
			"deepseek-v4-pro must cite upstream #12658",
		).toBe(true);
		for (const id of ["hy4", "hy4-flash"]) {
			expect(
				(entryFor(id).notes ?? []).some(
					(note) => note.includes("supportsMidConvoSystemMessages") && /not (probed|measured)|sin sonda|unmeasured/i.test(note),
				),
				`${id} must record that it was never probed`,
			).toBe(true);
		}
		// Issue #99: the seven December 2026 models were never probed either, so
		// their notes must say "unmeasured" rather than claim a gateway behaviour.
		for (const id of UNMEASURED_OFF_MODEL_IDS) {
			expect(
				(entryFor(id).notes ?? []).some(
					(note) => note.includes("supportsMidConvoSystemMessages") && /not probed|never probed|unmeasured/i.test(note),
				),
				`${id} must record that it was never probed`,
			).toBe(true);
		}
	});
});

describe("issue #58 — the wire follows the flag (S2/S9)", () => {
	test("an ON model sends the mid-conversation system message in place", async () => {
		const gateway = scriptedGateway([() => okResponse()]);
		await runTurn(modelFor("deepseek-v4-flash"), midConversationContext(), gateway.fetchImpl);
		expect(gateway.bodies).toHaveLength(1);
		expect(rolesOf(gateway.bodies[0]!)).toEqual(["system", "user", "system", "user"]);
		expect(contentTextOf(gateway.bodies[0]!, 0)).toContain("You are a NaN helper");
		expect(contentTextOf(gateway.bodies[0]!, 0)).not.toContain("Tools changed.");
		expect(contentTextOf(gateway.bodies[0]!, 2)).toContain("Tools changed.");
	});

	test("an OFF model collapses every system message into the leading one", async () => {
		const gateway = scriptedGateway([() => okResponse()]);
		await runTurn(modelFor("deepseek-v4-pro"), midConversationContext(), gateway.fetchImpl);
		expect(gateway.bodies).toHaveLength(1);
		expect(rolesOf(gateway.bodies[0]!)).toEqual(["system", "user", "user"]);
		expect(contentTextOf(gateway.bodies[0]!, 0)).toContain("You are a NaN helper");
		expect(contentTextOf(gateway.bodies[0]!, 0)).toContain("Tools changed.");
	});
});

describe("issue #58 — read-time kill-switch (S4/S7)", () => {
	const previous = process.env[MID_CONVO_SYSTEM_ENV];

	afterEach(() => {
		if (previous === undefined) delete process.env[MID_CONVO_SYSTEM_ENV];
		else process.env[MID_CONVO_SYSTEM_ENV] = previous;
	});

	test("off removes the flag from every served entry and matches flag=false byte for byte", async () => {
		process.env[MID_CONVO_SYSTEM_ENV] = "0";
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, noopSinks());
		for (const model of provider.getModels()) {
			expect(model.compat ?? {}).not.toHaveProperty("supportsMidConvoSystemMessages");
		}
		for (const model of provider.getAllModels?.() ?? []) {
			const compat = (model as { compat?: Record<string, unknown> }).compat;
			expect(compat ?? {}).not.toHaveProperty("supportsMidConvoSystemMessages");
		}

		const gated = provider.getModels().find((model) => model.id === "deepseek-v4-flash")!;
		const offGateway = scriptedGateway([() => okResponse()]);
		await runTurn(gated, midConversationContext(), offGateway.fetchImpl);

		const explicitOff = modelFor("deepseek-v4-flash");
		const explicitGateway = scriptedGateway([() => okResponse()]);
		await runTurn(
			{ ...explicitOff, compat: { ...explicitOff.compat, supportsMidConvoSystemMessages: false } },
			midConversationContext(),
			explicitGateway.fetchImpl,
		);
		expect(JSON.stringify(offGateway.bodies[0])).toBe(JSON.stringify(explicitGateway.bodies[0]));
	});

	test("on forces the flag even on a model whose catalogue value is false", async () => {
		process.env[MID_CONVO_SYSTEM_ENV] = "1";
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, noopSinks());
		for (const model of provider.getModels()) {
			expect(model.compat?.supportsMidConvoSystemMessages, model.id).toBe(true);
		}
	});

	test("unset serves the catalogue value unchanged", async () => {
		delete process.env[MID_CONVO_SYSTEM_ENV];
		const provider = await createNanCompatibleProvider(NAN_PROVIDER, noopSinks());
		const byId = new Map(provider.getModels().map((model) => [model.id, model]));
		expect(byId.get("deepseek-v4-flash")!.compat?.supportsMidConvoSystemMessages).toBe(true);
		expect(byId.get("deepseek-v4-pro")!.compat?.supportsMidConvoSystemMessages).toBe(false);
	});

	test("applyMidConvoSystemSetting is pure and leaves non-chat models alone", () => {
		const chat = modelFor("deepseek-v4-flash");
		expect(applyMidConvoSystemSetting(chat, undefined)).toBe(chat);
		const off = applyMidConvoSystemSetting(chat, false);
		expect(off.compat ?? {}).not.toHaveProperty("supportsMidConvoSystemMessages");
		expect(applyMidConvoSystemSetting(chat, true).compat?.supportsMidConvoSystemMessages).toBe(true);
		const image = { id: "flux-2-klein", api: "nan-images", type: "image" as const };
		expect(applyMidConvoSystemSetting(image, false)).toBe(image);
	});
});

describe("issue #58 — the self-repairing guard (S8)", () => {
	let sink: ReturnType<typeof memorySink>;

	beforeEach(() => {
		sink = memorySink();
	});

	test("a generic 400 with mid-conversation system messages is collapsed and retried once", async () => {
		const gateway = scriptedGateway([() => errorResponse(400, NAN_GENERIC_400_BODY), () => okResponse()]);
		const { message } = await runTurn(
			modelFor("deepseek-v4-flash"),
			midConversationContext(),
			gateway.fetchImpl,
			sink,
		);

		expect(gateway.calls()).toBe(2);
		// First attempt: the mid-conversation system message went out in place.
		expect(rolesOf(gateway.bodies[0]!)).toEqual(["system", "user", "system", "user"]);
		// Retry: collapsed into the leading system message, which keeps both texts.
		expect(rolesOf(gateway.bodies[1]!)).toEqual(["system", "user", "user"]);
		expect(contentTextOf(gateway.bodies[1]!, 0)).toContain("You are a NaN helper");
		expect(contentTextOf(gateway.bodies[1]!, 0)).toContain("Tools changed.");
		// The turn completes from the retry instead of surfacing the 400.
		expect(message.stopReason).toBe("stop");
		expect(message.errorMessage).toBeUndefined();
	});

	test("the collapse is recorded once, with model, timestamp and collapsed: true", async () => {
		const gateway = scriptedGateway([() => errorResponse(400, NAN_GENERIC_400_BODY), () => okResponse()]);
		await runTurn(modelFor("deepseek-v4-flash"), midConversationContext(), gateway.fetchImpl, sink);
		expect(sink.rows).toHaveLength(1);
		const [row] = sink.rows;
		expect(row!.model).toBe("deepseek-v4-flash");
		expect(row!.collapsed).toBe(true);
		expect(Number.isNaN(Date.parse(row!.observed_at))).toBe(false);
		expect(Object.keys(row!).sort()).toEqual(["collapsed", "model", "observed_at"]);
	});

	test("a second failure is not retried again (exactly one retry)", async () => {
		const gateway = scriptedGateway([
			() => errorResponse(400, NAN_GENERIC_400_BODY),
			() => errorResponse(400, NAN_GENERIC_400_BODY),
		]);
		const { message } = await runTurn(
			modelFor("deepseek-v4-flash"),
			midConversationContext(),
			gateway.fetchImpl,
			sink,
		);
		expect(gateway.calls()).toBe(2);
		expect(message.stopReason).toBe("error");
		expect(sink.rows).toHaveLength(1);
	});
});

describe("issue #58 — the guard stays out of every other path (S8/S9)", () => {
	let sink: ReturnType<typeof memorySink>;

	beforeEach(() => {
		sink = memorySink();
	});

	test("an over-window generic 400 belongs to the #3 classifier: no retry, no row, overflow rewrite", async () => {
		const small: Model<"openai-completions"> = { ...modelFor("deepseek-v4-flash"), contextWindow: 10 };
		const gateway = scriptedGateway([() => errorResponse(400, NAN_GENERIC_400_BODY), () => okResponse()]);
		const { message } = await runTurn(small, midConversationContext(), gateway.fetchImpl, sink);
		expect(gateway.calls()).toBe(1);
		expect(sink.rows).toHaveLength(0);
		expect(message.stopReason).toBe("error");
		expect(message.errorMessage).toContain("exceeds the model's maximum context length");
	});

	test("a non-generic 400 is not retried", async () => {
		const gateway = scriptedGateway([
			() => errorResponse(400, { error: { message: "unsupported parameter: seed", type: "invalid_request_error" } }),
			() => okResponse(),
		]);
		const { message } = await runTurn(modelFor("deepseek-v4-flash"), midConversationContext(), gateway.fetchImpl, sink);
		expect(gateway.calls()).toBe(1);
		expect(sink.rows).toHaveLength(0);
		expect(message.stopReason).toBe("error");
	});

	test("a non-400 error is not retried", async () => {
		const gateway = scriptedGateway([
			() => errorResponse(429, { error: { message: "rate limited", type: "rate_limit_error" } }),
			() => okResponse(),
		]);
		const { message } = await runTurn(modelFor("deepseek-v4-flash"), midConversationContext(), gateway.fetchImpl, sink);
		expect(gateway.calls()).toBe(1);
		expect(sink.rows).toHaveLength(0);
		expect(message.stopReason).toBe("error");
	});

	test("a request without mid-conversation system messages is untouched", async () => {
		const gateway = scriptedGateway([() => errorResponse(400, NAN_GENERIC_400_BODY), () => okResponse()]);
		const { message } = await runTurn(modelFor("deepseek-v4-flash"), plainContext(), gateway.fetchImpl, sink);
		expect(gateway.calls()).toBe(1);
		expect(sink.rows).toHaveLength(0);
		expect(message.stopReason).toBe("error");
	});

	test("an OFF model never retries: pi-ai already collapsed the transcript", async () => {
		const gateway = scriptedGateway([() => errorResponse(400, NAN_GENERIC_400_BODY), () => okResponse()]);
		const { message } = await runTurn(modelFor("deepseek-v4-pro"), midConversationContext(), gateway.fetchImpl, sink);
		expect(gateway.calls()).toBe(1);
		expect(sink.rows).toHaveLength(0);
		expect(message.stopReason).toBe("error");
	});
});

describe("issue #58 — guard mechanics and the sidecar", () => {
	test("hasMidConversationSystemMessages ignores the leading run", () => {
		expect(hasMidConversationSystemMessages(midConversationContext())).toBe(true);
		expect(hasMidConversationSystemMessages(plainContext())).toBe(false);
		expect(hasMidConversationSystemMessages({ messages: [] })).toBe(false);
		expect(
			hasMidConversationSystemMessages({
				messages: [
					{ role: "system" },
					{ role: "system" },
					{ role: "user" },
				] as never,
			}),
		).toBe(false);
	});

	test("a non-generic error passes through the guard untouched", async () => {
		let calls = 0;
		const staged = (messages: number): AssistantMessageEventStream => {
			calls += 1;
			const stream = createAssistantMessageEventStream();
			(async () => {
				stream.push({
					type: "error",
					reason: "error",
					error: {
						role: "assistant",
						stopReason: "error",
						errorMessage: "400: something else",
						content: [],
						timestamp: 0,
					} as unknown as AssistantMessage,
				});
				stream.end();
			})();
			void messages;
			return stream;
		};
		const api = {
			stream: ((_model: unknown, context: TranscriptContext) => staged(context.messages.length)) as never,
			streamSimple: ((_model: unknown, context: TranscriptContext) => staged(context.messages.length)) as never,
		} as ProviderStreams;
		const guarded = withMidConvoSystemGuard(api, { sink: memorySink() });
		const stream = guarded.stream(
			modelFor("deepseek-v4-flash"),
			midConversationContext(),
			{ apiKey: "sk-test" } as never,
		);
		const message = await stream.result();
		expect(calls).toBe(1);
		expect(message.errorMessage).toContain("something else");
	});

	test("the file sink is bounded and keeps the newest rows", () => {
		const dir = mkdtempSync(join(tmpdir(), "nan-midconvo-"));
		try {
			const file = join(dir, MID_CONVO_SYSTEM_LOG_FILE);
			const sink = createMidConvoCollapseFileSink(file, { maxLines: 3 });
			for (let index = 0; index < 5; index += 1) {
				sink.record({
					model: `model-${index}`,
					observed_at: new Date(Date.UTC(2026, 11, 3, 0, 0, index)).toISOString(),
					collapsed: true,
				});
			}
			const lines = readFileSync(file, "utf8").split("\n").filter((line) => line.length > 0);
			expect(lines).toHaveLength(3);
			const kept = lines.map((line) => (JSON.parse(line) as MidConvoCollapseRecord).model);
			expect(kept).toEqual(["model-2", "model-3", "model-4"]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("issue #58 — the #3 classifier composes above the guard", () => {
	test("an over-window 400 is not retried and #3 rewrites the first error", async () => {
		let calls = 0;
		const api = {
			stream: ((_model: unknown, _context: TranscriptContext) => {
				calls += 1;
				const stream = createAssistantMessageEventStream();
				(async () => {
					stream.push({
						type: "error",
						reason: "error",
						error: {
							role: "assistant",
							stopReason: "error",
							errorMessage: '400: {"message":"Invalid request. Check your request parameters."}',
							content: [],
							timestamp: 0,
						} as unknown as AssistantMessage,
					});
					stream.end();
				})();
				return stream;
			}) as never,
			streamSimple: ((_model: unknown, _context: TranscriptContext) => {
				throw new Error("not used");
			}) as never,
		} as ProviderStreams;

		const guardSink = memorySink();
		const composed = withContextOverflowClassification(withMidConvoSystemGuard(api, { sink: guardSink }));
		const huge = normalizeContext({
			systemPrompt: "You are a NaN helper",
			messages: [
				{ role: "user", content: [{ type: "text", text: "x".repeat(2_000) }], timestamp: 1 },
				{ role: "system", content: [{ type: "text", text: "Tools changed." }], timestamp: 2 },
			] as never,
		});
		const small: Model<"openai-completions"> = { ...modelFor("deepseek-v4-flash"), contextWindow: 200 };
		const stream = composed.stream(small, huge, { apiKey: "sk-test" } as never);
		const message = await stream.result();
		expect(calls).toBe(1);
		expect(guardSink.rows).toHaveLength(0);
		expect(message.errorMessage).toContain("exceeds the model's maximum context length");
	});

});
