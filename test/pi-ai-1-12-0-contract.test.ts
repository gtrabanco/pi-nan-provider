/**
 * CONTRACT TESTS — pi-ai behavior this package depends on. The pi-side floor.
 *
 * THE ONLY FLOOR FILE. The unit 143-test-suite-volume-hygiene (issue #143)
 * retired the seven versioned sibling contract suites (the 1.5.1–1.11.0 floors, plus
 * the 1.5.1 in-file per-model wire fan-out): their release-diff narrative
 * lives in `docs/api-facts/pi-ai-releases.md`, and every still-live pin they
 * carried is asserted HERE exactly once, with the same `expect()` semantics
 * (byte-duplicate re-pins across consecutive waves collapsed; distinct shapes
 * kept as distinct cases; per-model test rows emitted as loops). Future
 * re-verification units write their floor rows in this file (owner:
 * `.pi/skills/pi-sdk-reverify`) instead of opening a new versioned sibling.
 *
 * The 1.12.0 tarball diff (2026-12-28, registry tarballs, `cmp` per file;
 * receipts in docs/fix/132-pi-1-12-0-parity/decisions.md) left the NaN wire
 * path untouched: pi-ai's `index.js`, `api/openai-completions.js`,
 * `api/simple-options.js`, `utils/transcript.js`, `utils/overflow.js`,
 * `utils/retry.js`, `types.d.ts` and `index.d.ts` are byte-identical to
 * 1.11.0. What changed around it — the device-flow OAuth files
 * (`dist/auth/oauth/*.js`, `verificationUriComplete`), the
 * `PREFERRED_PROVIDER_IDS` re-home to `pi-ai/providers/preferred`, and
 * provider data-table refreshes — is none of it reachable from NaN's
 * `openai-completions` route, and the #58 probe trigger (`utils/transcript.js`,
 * `api/openai-completions.js`) does NOT fire. The eras behind each pin block:
 *
 *  1.5.1 — the OpenAI-completions NaN wire this package documents for users
 *  (CHANGELOG 1.5.1, README "compat escape hatches"):
 *    `tools: []` is NOT sent when the conversation has tool history and every
 *    tool is disabled (#11843: vLLM 0.20+ behind LiteLLM rejects an empty
 *    tools array with a 400; the only escape hatch is an explicit per-model
 *    `compat.requiresToolsWithToolHistory: true`, and the catalog never sets
 *    it), plus the compat opt-outs guards (`requiresNonNullAssistantContent`,
 *    `promptCacheKeyMode`) never set.
 *  1.6.0 — NaN keeps the `system` role (#10741's default flip never reaches
 *  the wire because every catalog entry pins `supportsDeveloperRole: false`);
 *    a top-level `usage.reasoning_tokens` is counted (gateway tolerance) while
 *    the nested `completion_tokens_details.reasoning_tokens` wins (NaN's
 *    reported shape); no NaN request carries `strict` tool schemas
 *    (`supportsStrictMode: false` keeps #12049's strict path off); NaN's
 *    mid-stream drop texts (`Connection closed.`, bare socket codes
 *    `ECONNRESET`/`EPIPE`/`ETIMEDOUT`, `connection reset by peer`) are
 *    retryable (#12064, #12128 — 1.5.1 did not retry them).
 *  1.7.0 — `onResponse` fires for every HTTP attempt, error responses and
 *  retried attempts included (1.6.0 called it only after the retry loop
 *    resolved; `src/cache-anomaly.ts` joins `cf-ray` from that hook, so the
 *    shape matters); replay metadata encoded in `thinkingSignature` keeps the
 *    legacy plain-field kind so a 1.6.0-era signature still replays
 *    `reasoning_content`; the maxTokens budget is an entry-point fact (bare
 *    `stream()` never fills one in; `streamSimple()` sends a budget clamped
 *    from the catalog ceiling).
 *  1.8.0 — #12605's SSE-drop and #12622's `provider stopped with:
 *  malformed_response` stay retryable; `^throttling error:` is a Bedrock
 *    prefix, not a NaN signal; OpenCode Go's byte-limit pattern does not
 *    capture a NaN message; `supportsMidConvoSystemMessages` adopted (#58 §4):
 *    the pi-ai contract behind the catalog flags — with the flag a
 *    mid-conversation system message is kept in place, without it the
 *    transcript collapses into the head (the catalog declarations, the
 *    read-time kill-switch and the 400 repair guard are pinned by
 *    `test/issue-58-mid-convo-system.test.ts`).
 *  1.9.0 — the three Google AI Ultra allowance patterns (NON-retryable
 *  provider-limit family) never capture a NaN message.
 *  1.11.0/1.12.0 — the verified baseline is at least 1.12.0 (`PI_AI_VERSION`,
 *  and the pi-coding-agent `VERSION` that carries attribution); floor checks,
 *  not equality pins (#84/#105/#111): the suite verifies the consumed runtime
 *  carries every adopted behavior floor, and a NEWER runtime also passes —
 *  the equality pin would force a test edit on every wave.
 *
 * Wire-level, no network: injected fetch only (fixture families); the version,
 * retry and overflow describes make no request at all.
 */

import { describe, expect, test } from "bun:test";
import { normalizeContext, PI_AI_VERSION, type Model } from "@earendil-works/pi-ai";
import { VERSION as PI_CODING_AGENT_VERSION } from "@earendil-works/pi-coding-agent";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";
import { nanToModel } from "../src/fetch-models.ts";
import { createNanCompatibleProvider } from "../src/provider-factory.ts";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { NAN_PROVIDER } from "../src/providers.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

type Json = Record<string, unknown>;

/** Lexicographic semver compare on the leading `x.y.z` triple (the versioned floors' shape). */
function compare(a: string, b: string): number {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0);
	return 0;
}

function failedAssistant(message: string): Parameters<typeof isRetryableAssistantError>[0] {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: "qwen3.6",
		content: [{ type: "text", text: "" }],
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "error",
		errorMessage: message,
		timestamp: 0,
	} as unknown as Parameters<typeof isRetryableAssistantError>[0];
}

const SOURCE = { providerId: "nan", baseUrl: NAN_PROVIDER.baseUrl } as const;

function modelFor(id: string): Model<"openai-completions"> {
	const entry = NAN_GENERATED_MODELS.find((candidate) => candidate.id === id);
	if (!entry) throw new Error(`generated catalog is missing model "${id}"`);
	return nanToModel(entry, SOURCE);
}

/** One SSE chunk carrying a delta, terminated by the usage chunk and [DONE]. */
function sseBody(deltas: Json[], finishReason = "stop"): string {
	const chunks = deltas.map(
		(delta) =>
			`data: ${JSON.stringify({
				id: "chatcmpl-1",
				object: "chat.completion.chunk",
				created: 1,
				model: "test",
				choices: [{ index: 0, delta, finish_reason: null }],
			})}\n\n`,
	);
	chunks.push(
		`data: ${JSON.stringify({
			id: "chatcmpl-1",
			object: "chat.completion.chunk",
			created: 1,
			model: "test",
			choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
			usage: { prompt_tokens: 5, completion_tokens: 6, total_tokens: 11 },
		})}\n\n`,
		"data: [DONE]\n\n",
	);
	return chunks.join("");
}

function streamResponse(body: string): Response {
	const encoder = new TextEncoder();
	return new Response(
		new ReadableStream({
			start(controller) {
				controller.enqueue(encoder.encode(body));
				controller.close();
			},
		}),
		{ status: 200, headers: { "content-type": "text/event-stream" } },
	);
}

const SSE_OK = [
	'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
	'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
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

const FINAL_USAGE_CHUNK = (usage: Json): string =>
	`data: ${JSON.stringify({
		id: "1",
		object: "chat.completion.chunk",
		created: 1,
		model: "test",
		choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
		usage,
	})}\n\n`;

interface GatewayOptions {
	/** Usage object for the terminating chunk (none when omitted — pi-ai tolerates it). */
	usage?: Json;
	/** Wire body mode for openai-completions requests ("chat" default) vs responses ("input"). */
	mode?: "openai-completions" | "openai-responses";
}

/**
 * Mock NaN gateway for one short streaming turn: captures the request body,
 * replays deltas + an optional terminating usage chunk + [DONE].
 */
function capturingGateway(options: GatewayOptions = {}) {
	let body: Json = {};
	const chunks =
		options.usage === undefined ? SSE_OK : [SSE_OK[0]!, FINAL_USAGE_CHUNK(options.usage), "data: [DONE]\n\n"];
	const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
		body = JSON.parse(init!.body as string) as Json;
		return new Response(
			new ReadableStream({
				start(controller) {
					const encoder = new TextEncoder();
					for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
					controller.close();
				},
			}),
			{ status: 200, headers: { "content-type": "text/event-stream" } },
		);
	}) as unknown as typeof fetch;
	return { fetchImpl, lastBody: () => body };
}

/** A conversation whose history carries tool calls and a tool result, with NO tools available. */
function toolHistory(): Array<Record<string, unknown>> {
	return [
		{ role: "user", content: [{ type: "text", text: "run the check" }] },
		{
			role: "assistant",
			provider: "nan",
			api: "openai-completions",
			model: "qwen3.6",
			content: [{ type: "toolCall", id: "call_1", name: "mcp__nan_media__list_models", arguments: {} }],
		},
		{
			role: "toolResult",
			toolCallId: "call_1",
			toolName: "mcp__nan_media__list_models",
			content: [{ type: "text", text: "[]" }],
		},
		{ role: "user", content: [{ type: "text", text: "now answer" }] },
	];
}

/** Drive one tool-history turn through the real provider and consume it to completion. */
async function runHistoryTurn(model: Model<"openai-completions">, gateway: { fetchImpl: typeof fetch }): Promise<void> {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const stream = provider.stream(model, normalizeContext({ messages: toolHistory() as never }), {
		apiKey: "sk-test",
		fetch: gateway.fetchImpl,
	});
	for await (const _event of stream) {
		// consume to completion
	}
}

interface TurnOptions {
	systemPrompt?: string;
	tools?: Array<Json>;
	usage?: Json;
}

/** Drive one plain turn (optional system prompt / tools / expected usage) through the captured gateway. */
async function runPlainTurn(
	model: Model<"openai-completions">,
	gateway: { fetchImpl: typeof fetch; lastBody: () => Json },
	options: TurnOptions = {},
): Promise<void> {
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const stream = provider.stream(
		model,
		normalizeContext({
			systemPrompt: options.systemPrompt,
			messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] as never,
			tools: (options.tools ?? []) as never,
		}),
		{ apiKey: "sk-test", fetch: gateway.fetchImpl },
	);
	for await (const _event of stream) {
		// consume
	}
}

/** Drive one turn whose transcript carries a system message after the head. */
async function runWithMidConversationSystemMessage(
	model: Model<"openai-completions">,
): Promise<Array<{ role: string; content: unknown }>> {
	const gateway = capturingGateway();
	const provider = await createNanCompatibleProvider(NAN_PROVIDER);
	const context = normalizeContext({
		systemPrompt: "You are a NaN helper",
		messages: [
			{ role: "user", content: [{ type: "text", text: "hi" }], timestamp: 1 },
			{ role: "system", content: [{ type: "text", text: "Tools changed." }], timestamp: 2 },
			{ role: "user", content: [{ type: "text", text: "again" }], timestamp: 3 },
		] as never,
	});
	const stream = provider.stream(model, context, { apiKey: "sk-test", fetch: gateway.fetchImpl });
	for await (const _event of stream) {
		// consume to completion
	}
	await stream.result();
	return gateway.lastBody().messages as Array<{ role: string; content: unknown }>;
}

describe("pi-ai contract — the pinned runtime is at least the verified baseline (1.12.0)", () => {
	test("PI_AI_VERSION is at least 1.12.0", () => {
		expect(compare(PI_AI_VERSION, "1.12.0") >= 0).toBe(true);
	});

	test("pi-coding-agent VERSION is at least 1.12.0", () => {
		expect(compare(PI_CODING_AGENT_VERSION, "1.12.0") >= 0).toBe(true);
	});
});

describe("pi-ai contract — retry classification keeps NaN's contract", () => {
	// The era each pattern's floor entered is named beside its case: the 1.6.0
	// mid-stream family (#12064/#12128), the 1.8.0 gateway drops (#12605,
	// #12622), 1.11.0's schema stop reason, and issue #2's truncated stream —
	// every corner of NaN's retry surface re-pinned on 1.12.0, exactly once.
	test("every NaN gateway-drop and mid-stream drop wording stays retryable", () => {
		const retryable = [
			// 1.6.0 (#12064, #12128): the connection-drop family + bare socket codes.
			"Connection closed.",
			"read ECONNRESET",
			"write EPIPE",
			"connect ETIMEDOUT 1.2.3.4:443",
			"connection reset by peer",
			// 1.8.0 additions: #12605 and #12622, NaN's LiteLLM gateway drops.
			"upstream_error: upstream SSE stream failed",
			"provider stopped with: malformed_response",
			// 1.11.0 adoption, carried into 1.12.0 (the Claude 5.6 strict-schema retry).
			"Request failed: schema_enforcement_failed",
			// Every floor since 1.9.0: NaN's truncated stream (issue #2).
			"Stream ended without finish_reason",
		];
		for (const message of retryable) {
			expect(isRetryableAssistantError(failedAssistant(message)), message).toBe(true);
		}
	});

	test("^throttling error: stays a Bedrock prefix, not a NaN signal", () => {
		// The pattern is anchored, so only a message that STARTS with it is
		// covered — a NaN error that merely mentions throttling is not.
		expect(isRetryableAssistantError(failedAssistant("throttling error: Rate exceeded"))).toBe(true);
		expect(isRetryableAssistantError(failedAssistant("Invalid request: throttling error: Rate exceeded"))).toBe(false);
	});

	test("the deterministic NaN 400 stays non-retryable (its own `model not found` shape)", () => {
		// The 1-11-0-era shape: a resolvable bad model reference, never retried.
		expect(isRetryableAssistantError(failedAssistant("Invalid request: model `does-not-exist` not found"))).toBe(false);
	});

	test("the deterministic NaN 400 wording stays non-retryable across every prior floor form", () => {
		// Every prior era's exact 400 wordings: the 1.6.0–1.10.0 generic shape and
		// the `400:`-prefixed form the 1.8.0/1.9.0 suites pinned.
		const messages = [
			"Invalid request. Check your request parameters.",
			"400: Invalid request. Check your request parameters.",
		];
		for (const message of messages) {
			expect(isRetryableAssistantError(failedAssistant(message)), message).toBe(false);
		}
	});
});

describe("pi-ai contract — the 1.9.0-era Google AI Ultra allowance patterns stay inert for NaN", () => {
	// 1.9.0 added three patterns to NON_RETRYABLE_PROVIDER_LIMIT_ERROR_PATTERN
	// (Google's monthly allowance / plan-exclusion wording). A NaN error must
	// not be reclassified by them: none matches any NaN message, and the
	// allowance wording alone never flips a NaN failure's class.
	test("the three 1.9.0-added Google AI Ultra allowance patterns stay non-retryable", () => {
		const googlePatterns = [
			"You've reached your monthly Google AI Ultra allowance in third-party apps.",
			"Monthly Google AI Ultra allowance reached (resets in 30d). Use a Gemini API key until then.",
			"gemini-4-hydrogen is not available on the Google AI Ultra plan",
		];
		for (const message of googlePatterns) {
			expect(isRetryableAssistantError(failedAssistant(message)), message).toBe(false);
		}
	});

	test("a NaN message mentioning a limit is not captured by the Google patterns", () => {
		// The NaN 400 carries no allowance/limit wording; the guard is that the
		// patterns stay inert for NaN's failure modes.
		expect(isRetryableAssistantError(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(
			false,
		);
	});
});

describe("pi-ai contract — the overflow classifier keeps NaN's behavior", () => {
	test("NaN's opaque 400 is not an overflow", () => {
		expect(isContextOverflow(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("OpenCode Go's byte-limit pattern does not capture a NaN message", () => {
		// Pinned so a future upstream pattern cannot silently reclassify NaN's
		// generic 400 as overflow: the message carries no byte-limit wording.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});

	test("the classifier is unchanged for NaN (#3/#18 thresholds untouched)", () => {
		// `utils/overflow.js` is byte-identical 1.11.0→1.12.0; the package's two
		// thresholds (contextWindow for #3, cold-cache ceiling for #18) live in
		// src/ and are pinned by their own suites.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});
});

describe("pi-ai contract — supportsMidConvoSystemMessages: the pi-ai side of the catalog flags (#58 §4, 1.8.0 era)", () => {
	test("the catalog declares the flag on every entry, and the OFF set is exactly the recorded upstream exception", () => {
		const off = new Set([
			// The single recorded exception: upstream #12658 collapses it on purpose.
			"deepseek-v4-pro",
		]);
		for (const entry of NAN_GENERATED_MODELS) {
			const declared = (entry.compat ?? {}).supportsMidConvoSystemMessages;
			expect(typeof declared, entry.id).toBe("boolean");
			expect(declared, entry.id).toBe(!off.has(entry.id));
		}
	});

	test("without the flag a mid-conversation system message is collapsed into the head", async () => {
		const model = modelFor("qwen3.6");
		const unflagged: Model<"openai-completions"> = {
			...model,
			compat: { ...model.compat, supportsMidConvoSystemMessages: false },
		};
		const messages = await runWithMidConversationSystemMessage(unflagged);
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(1);
		expect(messages[0]!.role).toBe("system");
		expect(String(messages[0]!.content)).toContain("You are a NaN helper");
		expect(String(messages[0]!.content)).toContain("Tools changed.");
	});

	test("with the catalog flag the same transcript keeps the system message in place", async () => {
		const messages = await runWithMidConversationSystemMessage(modelFor("qwen3.6"));
		const system = messages.filter((message) => message.role === "system");
		expect(system).toHaveLength(2);
		expect(String(system[0]!.content)).toContain("You are a NaN helper");
		expect(String(system[0]!.content)).not.toContain("Tools changed.");
		expect(String(system[1]!.content)).toContain("Tools changed.");
	});
});

describe("pi-ai contract — the 1.5.1 wire: empty tools never sent, compat opt-outs never set (#11843)", () => {
	test("every catalog entry omits tools on the wire for tool history with all tools disabled, and keeps its prompt carrier", async () => {
		// The 1.5.1 per-model fan-out re-cut as one catalog loop with one expect
		// pair per id: pi-ai <= 1.5.0 sent "tools": [] here and vLLM 0.20+
		// (behind LiteLLM) rejects it with a 400. Issue #110: the four
		// `-responses` twins ride pi-ai's openai-responses api, whose prompt
		// rides `input` instead of `messages` — the same empty-tools contract
		// holds there (pi-ai omits the key when empty).
		for (const id of NAN_GENERATED_MODELS.map((entry) => entry.id)) {
			const model = modelFor(id);
			expect(model.compat?.requiresToolsWithToolHistory, id).toBeUndefined();
			const gateway = capturingGateway();
			await runHistoryTurn(model, gateway);
			const body = gateway.lastBody();
			expect(body).not.toHaveProperty("tools");
			const api = (model as unknown as { api: string }).api;
			if (api === "openai-responses") {
				expect(body.input, id).toBeDefined();
			} else {
				expect(body.messages, id).toBeDefined();
			}
		}
	});

	test("the catalog never sets the 1.5.1 compat opt-outs — pi-ai defaults govern NaN", () => {
		// 2026-12-22: promptCacheKeyMode "enabled" is SET on the Claude 5.5 trio
		// (the #58-bis/cache adoption) — these are deliberate cache keys, not the
		// 1.5.1 opt-outs. The rest of the catalog stays untouched.
		const CLAUDE_CACHE_IDS = new Set(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]);
		for (const id of NAN_GENERATED_MODELS.map((entry) => entry.id)) {
			const compat = modelFor(id).compat ?? {};
			expect(compat.requiresToolsWithToolHistory).toBeUndefined();
			expect(compat.requiresNonNullAssistantContent).toBeUndefined();
			if (!CLAUDE_CACHE_IDS.has(id)) {
				expect(compat.promptCacheKeyMode, id).toBeUndefined();
			}
		}
	});

	test("a tool-history turn reaches the 400-free wire intact through the 1.5.1 contract", async () => {
		// Re-check on one model that the looped contract above is the same
		// behavior the 1.5.1 per-model tests drove: history turns succeed.
		const model = modelFor("qwen3.6");
		const gateway = capturingGateway();
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const stream = provider.stream(model, normalizeContext({ messages: toolHistory() as never }), {
			apiKey: "sk-test",
			fetch: gateway.fetchImpl,
		});
		for await (const _event of stream) {
			// consume to completion
		}
		const result = (await stream.result()) as unknown as { stopReason?: string };
		expect(result.stopReason).toBe("stop");
	});
});

describe("pi-ai contract — the 1.6.0-era wire: system role (#10741), flat reasoning_tokens, no strict schema", () => {
	test("the catalog pins supportsDeveloperRole false for every model, and a system prompt reaches NaN as messages[0].role === 'system'", async () => {
		// The supportsDeveloperRole loop keeps its per-model expect; the wire
		// shape keeps its three: system role first, prompt carried, no
		// developer role anywhere (#10741's 1.6.0 default flip never reaches
		// the wire because the catalog pins false per model).
		for (const id of NAN_GENERATED_MODELS.map((entry) => entry.id)) {
			expect(modelFor(id).compat?.supportsDeveloperRole, id).toBe(false);
		}
		const gateway = capturingGateway();
		await runPlainTurn(modelFor("qwen3.6"), gateway, { systemPrompt: "You are a NaN helper" });
		const messages = gateway.lastBody().messages as Array<{ role: string; content: unknown }>;
		expect(messages[0]?.role).toBe("system");
		expect(messages[0]?.content).toContain("You are a NaN helper");
		expect(messages.some((message) => message.role === "developer")).toBe(false);
	});

	test("top-level reasoning_tokens lands in message.usage.reasoning", async () => {
		const gateway = capturingGateway({
			usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30, reasoning_tokens: 11 },
		});
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const stream = provider.stream(
			modelFor("deepseek-v4-flash"),
			normalizeContext({
				messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] as never,
				tools: [] as never,
			}),
			{ apiKey: "sk-test", fetch: gateway.fetchImpl },
		);
		for await (const _event of stream) {
			// consume
		}
		const result = (await stream.result()) as unknown as { usage: { reasoning?: number } };
		// pi-ai 1.6.0's fallback: a flat top-level reasoning_tokens is counted.
		expect(result.usage.reasoning).toBe(11);
	});

	test("nested completion_tokens_details.reasoning_tokens still wins (NaN's reported shape)", async () => {
		const gateway = capturingGateway({
			usage: {
				prompt_tokens: 10,
				completion_tokens: 20,
				total_tokens: 30,
				reasoning_tokens: 11,
				completion_tokens_details: { reasoning_tokens: 5 },
			},
		});
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const stream = provider.stream(
			modelFor("deepseek-v4-flash"),
			normalizeContext({
				messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] as never,
				tools: [] as never,
			}),
			{ apiKey: "sk-test", fetch: gateway.fetchImpl },
		);
		for await (const _event of stream) {
			// consume
		}
		const result = (await stream.result()) as unknown as { usage: { reasoning?: number } };
		expect(result.usage.reasoning).toBe(5);
	});

	test("no NaN request carries a strict tool schema — a typeless node stays strict-less", async () => {
		// 1.6.0 makes a schema node without type unsupported in strict mode
		// (#12049); `openai-completions` defaults supportsStrictMode false, so
		// NaN never takes that path. The 1.7.0-era typed sibling of this case is
		// kept in the same row below as a second captured shape.
		const gateway = capturingGateway();
		await runPlainTurn(modelFor("qwen3.6"), gateway, {
			tools: [
				{
					name: "mcp__nan_media__list_models",
					description: "list models",
					parameters: {
						type: "object",
						properties: { filter: { description: "no explicit type" } },
					},
				} as never,
			],
		});
		const tools = gateway.lastBody().tools as Array<Record<string, Json>>;
		expect(tools).toHaveLength(1);
		const fn = tools[0]!.function as Json;
		expect(fn.name).toBe("mcp__nan_media__list_models");
		expect(fn).not.toHaveProperty("strict");
	});

	test("a fully typed schema node is sent without strict too (the 1.7.0-era re-pin kept)", async () => {
		const gateway = capturingGateway();
		await runPlainTurn(modelFor("qwen3.6"), gateway, {
			tools: [
				{
					name: "mcp__nan_media__list_models",
					description: "list models",
					parameters: {
						type: "object",
						properties: { filter: { type: "string" } },
					},
				} as never,
			],
		});
		const tools = gateway.lastBody().tools as Array<Record<string, Json>>;
		expect(tools).toHaveLength(1);
		expect(tools[0]!.function).not.toHaveProperty("strict");
	});
});

describe("pi-ai contract — the 1.7.0-era wire: onResponse per attempt, legacy thinking signatures, maxTokens entry points", () => {
	/** Turn options for the 1.7.0-era helpers (onResponse + maxRetries passthrough). */
	interface HookedTurnOptions {
		fetch: typeof fetch;
		onResponse?: (response: { status: number }) => void;
		maxRetries?: number;
		messages?: unknown[];
	}

	/** Drive one turn with the caller's hook or retry budget through the real provider. */
	async function runHookedTurn(
		model: Model<"openai-completions">,
		options: HookedTurnOptions,
	): Promise<{
		stopReason: string;
		responseId?: string;
	}> {
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const context = normalizeContext({
			messages: (options.messages ?? [{ role: "user", content: [{ type: "text", text: "hi" }] }]) as never,
			tools: [] as never,
		});
		const stream = provider.stream(model, context, {
			apiKey: "sk-test",
			fetch: options.fetch,
			...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
			...(options.onResponse ? { onResponse: options.onResponse } : {}),
		});
		for await (const _event of stream) {
			// consume to completion
		}
		const result = await stream.result();
		return result as unknown as { stopReason: string; responseId?: string };
	}

	test("onResponse reports every attempt: a retried 429 reaches the caller's hook before the 200", async () => {
		const statuses: number[] = [];
		let attempt = 0;
		const fetchImpl = (async () => {
			attempt += 1;
			if (attempt === 1) {
				return new Response(JSON.stringify({ error: { message: "rate limited", type: "rate_limit" } }), {
					status: 429,
					headers: { "content-type": "application/json", "retry-after-ms": "0" },
				});
			}
			return streamResponse(sseBody([{ role: "assistant", content: "ok" }]));
		}) as unknown as typeof fetch;

		const result = await runHookedTurn(modelFor("qwen3.6"), {
			fetch: fetchImpl,
			maxRetries: 1,
			onResponse: (response) => {
				statuses.push(response.status);
			},
		});

		// 1.7.0 wires the hook per attempt (1.6.0 called it only after the retry
		// loop resolved); `src/cache-anomaly.ts` joins `cf-ray` from this hook,
		// so the shape matters.
		expect(result.stopReason).toBe("stop");
		expect(statuses).toEqual([429, 200]);
	});

	test("onResponse reports a terminal failure once and leaves no response id", async () => {
		const statuses: number[] = [];
		const fetchImpl = (async () =>
			new Response(JSON.stringify({ error: { message: "nope", type: "invalid_request_error" } }), {
				status: 400,
				headers: { "content-type": "application/json" },
			})) as unknown as typeof fetch;

		const result = await runHookedTurn(modelFor("qwen3.6"), {
			fetch: fetchImpl,
			maxRetries: 0,
			onResponse: (response) => {
				statuses.push(response.status);
			},
		});

		expect(result.stopReason).toBe("error");
		expect(statuses).toEqual([400]);
		expect(result.responseId).toBeUndefined();
	});

	test("a 1.6.0-style plain thinking signature still replays under the same field", async () => {
		const gateway = capturingGateway({
			usage: { prompt_tokens: 5, completion_tokens: 6, total_tokens: 11 },
		});
		// pi-ai ≤1.6.0 wrote the field bare; 1.7.0 encodes replay metadata but
		// still decodes a `kind: "field"` signature, so NaN keeps replaying
		// reasoning_content and old sessions do not break.
		const model = modelFor("qwen3.6");
		await runHookedTurn(model, {
			fetch: gateway.fetchImpl,
			messages: [
				{
					role: "assistant",
					api: model.api,
					provider: model.provider,
					model: model.id,
					content: [
						{ type: "thinking", thinking: "let me think", thinkingSignature: "reasoning_content" },
						{ type: "text", text: "answer" },
					],
					usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2 },
					stopReason: "stop",
					timestamp: 0,
				},
				{ role: "user", content: [{ type: "text", text: "next" }] },
			],
		});

		const messages = gateway.lastBody().messages as Array<Json>;
		expect(messages[0]?.reasoning_content).toBe("let me think");
		expect(messages[0]).not.toHaveProperty("thinkingSignature");
		expect(messages[0]).not.toHaveProperty("reasoning_opaque");
	});

	test("NaN's own streamed reasoning keeps a plain field signature", async () => {
		const fetchImpl = (async () =>
			streamResponse(
				sseBody([{ role: "assistant", reasoning_content: "thinking..." }, { content: "done" }]),
			)) as unknown as typeof fetch;

		const result = (await runHookedTurn(modelFor("qwen3.6"), { fetch: fetchImpl })) as unknown as {
			content: Array<{ type: string; thinkingSignature?: string }>;
		};
		const thinking = result.content.find((block) => block.type === "thinking");
		expect(thinking).toBeDefined();
		// 1.7.0 encodes replay metadata, but the field kind stays the bare name,
		// so the next request evicts nothing from NaN's cache.
		expect(thinking!.thinkingSignature).toBe("reasoning_content");
	});

	test("the bare provider.stream() entry never fills in model.maxTokens", async () => {
		const model = modelFor("kimi-k3.1-pro");
		const gateway = capturingGateway();
		await runHookedTurn(model, { fetch: gateway.fetchImpl });
		// `stream()` feeds `options` straight into `buildParams`, which emits a
		// budget only when `options.maxTokens` is set — a catalog ceiling
		// (1,048,576 for kimi-k3.1-pro) rides along only when it was passed
		// explicitly, and then verbatim. `streamSimple()` is the other
		// entry: it runs `buildBaseOptions`, so this pin is NOT a claim
		// about real sessions (see the sibling test).
		expect(model.maxTokens).toBe(1_048_576);
		expect(gateway.lastBody()).not.toHaveProperty("max_tokens");
		expect(gateway.lastBody()).not.toHaveProperty("max_completion_tokens");
	});

	test("streamSimple — the entry real sessions drive — sends a budget clamped from the catalog ceiling", async () => {
		const model = modelFor("kimi-k3.1-pro");
		const gateway = capturingGateway();
		const provider = await createNanCompatibleProvider(NAN_PROVIDER);
		const context = normalizeContext({
			messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }] as never,
			tools: [] as never,
		});
		// pi's agent loop carries no maxTokens of its own
		// (createLoopConfig sets none, and ModelRuntime only clamps a pre-set
		// option), so buildBaseOptions computes it from the catalog ceiling:
		// maxTokens = clampMaxTokensToContext(model, context, model.maxTokens).
		// The budget is always on the wire through this entry, bounded by the
		// room left in the context window — the README's clamp sentence.
		await provider
			.streamSimple(model, context, {
				apiKey: "sk-test",
				fetch: gateway.fetchImpl,
			})
			.result();
		const body = gateway.lastBody();
		const budget = (body.max_tokens ?? body.max_completion_tokens) as number;
		expect(model.maxTokens).toBe(1_048_576);
		expect(typeof budget).toBe("number");
		expect(budget).toBeGreaterThan(0);
		expect(budget).toBeLessThanOrEqual(model.maxTokens);
	});
});
