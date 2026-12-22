/**
 * Strict OpenAI Chat Completions schema conformance for NaN-compatible
 * providers.
 *
 * NaN's gateway returns HTTP 400 `Invalid request. Check your request parameters.`
 * for any request that does not match the schema it publishes at
 * https://nan.builders/openapi.json (checked 2026-09-09). That schema is
 * stricter than the permissive OpenAI shape models like OpenAI/Anthropic
 * tolerate, and it does NOT match what pi-ai's message transformer emits in
 * every case. This module rewrites the outgoing `/chat/completions` payload
 * so it is always schema-valid, no matter which pi-ai version is bundled or
 * how the history was constructed.
 *
 * The violated shapes we correct (each one traced to NaN's schema):
 *
 *  1. An `assistant` message whose `content` ARRAY contains a `toolCall`
 *     block. NaN's `ContentPart` oneOf allows ONLY `{type:"text"}` and
 *     `{type:"image_url"}` parts; a tool call is rejected. Tool calls must
 *     live in the top-level `tool_calls` field:
 *     `{ id, type:"function", function:{ name, arguments } }` with
 *     `arguments` as a JSON-encoded string. (This is the shape reported in
 *     the issue: a replayed assistant message with a `toolCall` block still
 *     inside `content` → 400.)
 *  2. An `assistant` message carrying `reasoning_details`. NaN's `Message`
 *     schema admits `role/content/name/tool_calls/tool_call_id/reasoning_content`
 *     but NOT `reasoning_details` (an OpenAI-specific field pi-ai emits on
 *     same-model replay of encrypted/text reasoning signatures). That field
 *     is stripped; reasoning content is delivered the way NaN understands it
 *     (`reasoning_content`, or as plain text already present in `content`).
 *  3. A `content` array containing an unknown part type (e.g. `thinking`).
 *     NaN only accepts `text` and `image_url`; other types are dropped, and
 *     thinking text is folded into a `text` part so the model's reasoning is
 *     not silently lost.
 *  4. Top-level fields NaN's schema does not list: `store` and
 *     `stream_options`. These are opt-in/usage fields pi-ai sends by default
 *     for a "standard" provider; NaN's published schema does not document
 *     them, so they are removed by default. `stream_options` is the one
 *     exception that can be explicitly opted into: when the model's effective
 *     `compat.supportsUsageInStreaming` is true (the catalog default for chat
 *     models since issue #7 — the live gateway was measured honoring
 *     `include_usage` on 2026-09-16 — or a user `models.json` override), the
 *     gateway reports usage and `stream_options` is preserved — deleting it
 *     unconditionally would silently zero out `message.usage` (issue #4).
 *     A per-model override of `false` keeps the strict payload. `store` is
 *     always removed.
 *  5. An EMPTY `tools` array. Verified against the live gateway (2026-09-09):
 *     NaN rejects `tools: []` with the same 400, while `stream: true`, a
 *     `system` message, string content, and a `tool` role message are all
 *     accepted. pi-ai emits `tools: []` when the conversation has tool-call
 *     history but no active tools; NaN only accepts a real tool list, so the
 *     empty array is dropped and a non-empty list is kept.
 *  6. An announced tool call whose ids never arrived (issue #52): a phantom
 *     call streamed with an empty `id` (and possibly an empty
 *     `function.name`) plus the `tool` message answering it are repaired in
 *     one ordered pass — the id comes from the answering `tool_call_id`
 *     when that is real, else from the deterministic
 *     `call_<name>_<messageIndex>_<callIndex>` fallback; an empty
 *     `function.name` becomes `function`; an empty `tool_call_id` binds to
 *     the call it answers; a result with nothing to bind to is dropped.
 *     Real ids are never rewritten and non-`function` grammar calls are
 *     left untouched.
 * 7. A minted id colliding with an id the gateway planted elsewhere in the
 *    history (issue #89): the fallback algorithm is public in the repo, so a
 *    hostile or unlucky transcript can carry a real id equal to the mint a
 *    later empty-id call would get. `reconcileToolCalls` collects every id
 *    the transcript already carries — real, planted or previously minted —
 *    and the mint yields with a deterministic smallest-free numeric suffix
 *    (`…-2`, `…-3`, …), which the answering result adopts. No counter, no
 *    randomness (a counter would invalidate the prefix cache on every
 *    replay); on a transcript without a planted collision nothing is
 *    renamed, so the output is byte-identical to the pre-#89 sanitizer.
 * 8. A `/v1/responses` payload (`input` array, no `messages`) replaying
 *    `type: "reasoning"` items with `status` (issue #112): NaN emits those
 *    items with `status: "completed"` and rejects that field when the client
 *    resends them (`400 Unknown parameter: 'input[N].status'`), while
 *    `message` and `function_call` items accept `status`. The reasoning
 *    items lose `status` and keep every other field (`encrypted_content`,
 *    `id`, `summary`, …); every other item and top-level field stays
 *    byte-identical.
 *
 * This is applied by wrapping the provider's api `stream`/`streamSimple`
 * with an `onPayload` hook in src/provider-factory.ts, so every provider
 * registered through the shared factory stays schema-valid. A user-supplied
 * `onPayload` (if pi or a consumer passes one) is preserved and chained
 * after sanitization.
 */

interface ContentPart {
	type?: unknown;
	text?: unknown;
	thinking?: unknown;
	[m: string]: unknown;
}

interface ToolCallBlock {
	id?: unknown;
	name?: unknown;
	arguments?: unknown;
	[m: string]: unknown;
}

/**
 * Plain object: a non-null object that is not an array.
 *
 * Deliberately NOT the shared `isObject` (`src/value-utils.ts`): every call site
 * in this file treats a JSON object as a record of fields, and an array is a
 * value here, not a record. Issue #68 left the two predicates apart for exactly
 * that reason — merging them would silently accept arrays.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Monotonic counter for deterministic fallback tool-call ids (pi-ai always supplies ids; this is always pure defense). */
const FALLBACK_TOOL_NAME = "function";

/**
 * Deterministic fallback id for a tool call that reached the payload without one.
 *
 * Derived from the message and call positions, never from a counter: a
 * counter mints a different id on every replay of the same history, which
 * changes the request body and invalidates the gateway's server-side prefix
 * cache. Positions are stable while the history only appends, which is how pi
 * replays a session; a compaction legitimately renumbers them.
 */
function fallbackToolCallId(messageIndex: number, callIndex: number, name: string): string {
	return `call_${name.length > 0 ? name : FALLBACK_TOOL_NAME}_${messageIndex}_${callIndex}`;
}

/** Normalize a `toolCall` content block into NaN's `tool_calls[].{id,type,function}` shape. */
function toToolCall(block: ToolCallBlock): Record<string, unknown> {
	const rawArgs = block.arguments;
	let argumentsJson: string;
	if (typeof rawArgs === "string") {
		argumentsJson = rawArgs;
	} else {
		try {
			argumentsJson = JSON.stringify(rawArgs ?? {});
		} catch {
			argumentsJson = "{}";
		}
	}
	const name = typeof block.name === "string" && block.name.length > 0 ? block.name : FALLBACK_TOOL_NAME;
	return {
		// The id is repaired by `reconcileToolCalls` once the whole message list is
		// visible: an empty id can only be filled from the result it answers, which
		// is the next message, not this block.
		id: typeof block.id === "string" ? block.id : "",
		type: "function",
		function: {
			name,
			arguments: argumentsJson,
		},
	};
}

/** Merge tool calls, de-duplicating by a real id and preferring the pre-existing (pi-ai-built) entries. */
function mergeToolCalls(existing: unknown[], incoming: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
	const merged: Array<Record<string, unknown>> = [];
	const seenIds = new Set<string>();
	const add = (tc: unknown): void => {
		if (!isPlainObject(tc)) return;
		const id = typeof tc.id === "string" ? tc.id : "";
		// An empty id is not an identity: two anonymous calls are two calls, and
		// dropping either would lose a tool call the model actually made.
		if (id.length > 0) {
			if (seenIds.has(id)) return;
			seenIds.add(id);
		}
		merged.push(tc);
	};
	for (const tc of existing) add(tc);
	for (const tc of incoming) add(tc);
	return merged;
}

/**
 * Rebuild an assistant `content` value from an array of sanitized parts.
 * NaN follows the OpenAI convention: a plain string when there is only text,
 * an array of `text`/`image_url` parts when there are images, and `null` when
 * there is no content (valid on an assistant message that returns tool calls).
 */
function normalizeAssistantContent(parts: Array<Record<string, unknown>>): string | Array<unknown> | null {
	if (parts.length === 0) return null;
	const allText = parts.every((part) => part.type === "text");
	if (allText && !parts.some((part) => part.cache_control !== undefined)) {
		// A cache_control label (the Claude trio's injected block) must survive
		// the fold: keep the part array when any part carries one.
		const text = parts.map((part) => (typeof part.text === "string" ? part.text : "")).join("");
		return text.length > 0 ? text : null;
	}
	return parts;
}

/** Permit only NaN's approved content-part types; fold `thinking` into text. */
function sanitizeAssistantContentPart(part: unknown): Record<string, unknown> | undefined {
	if (!isPlainObject(part)) return undefined;
	const type = part.type;
	if (type === "text") {
		const out: Record<string, unknown> = {
			type: "text",
			text: typeof part.text === "string" ? part.text : String(part.text ?? ""),
		};
		// pi-ai's cacheControlFormat injection (the Claude trio's Anthropic cache
		// compat) labels the bound text part with cache_control. Dropping it here
		// would silently kill the prefix cache on every model replay, so the
		// block rides when present; models without the compat never carry one, so
		// the strict shape is unchanged for them.
		if (isPlainObject(part.cache_control)) {
			out.cache_control = part.cache_control;
		}
		return out;
	}
	if (type === "image_url") {
		return { type: "image_url", image_url: part.image_url };
	}
	if (type === "thinking") {
		const thinking = typeof part.thinking === "string" ? part.thinking : "";
		if (thinking.trim().length === 0) return undefined;
		return { type: "text", text: thinking };
	}
	// Anything else (toolCall handled separately, unknown types dropped) — NaN rejects it.
	return undefined;
}

/** Sanitize a single message against NaN's strict schema. */
function sanitizeMessage(message: unknown): unknown {
	if (!isPlainObject(message)) return message;
	if (message.role !== "assistant") return message;

	const out: Record<string, unknown> = { ...message };
	delete out.reasoning_details; // OpenAI-only; absent from NaN's Message schema.
	// NaN understands `reasoning_content` (not the generic `reasoning` field), so
	// carry any reasoning text over to the field NaN accepts rather than dropping it.
	if (out.reasoning !== undefined && out.reasoning_content === undefined) {
		out.reasoning_content = out.reasoning;
	}
	delete out.reasoning;

	const content = message.content;
	if (!Array.isArray(content)) return out; // string / null content is already schema-valid.

	const textParts: Array<Record<string, unknown>> = [];
	const toolCallBlocks: ToolCallBlock[] = [];
	for (const part of content) {
		if (isPlainObject(part) && part.type === "toolCall") {
			toolCallBlocks.push(part as unknown as ToolCallBlock);
			continue;
		}
		const sanitized = sanitizeAssistantContentPart(part);
		if (sanitized) textParts.push(sanitized);
	}

	out.content = normalizeAssistantContent(textParts);

	const existingToolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
	const toolCalls =
		toolCallBlocks.length > 0
			? mergeToolCalls(existingToolCalls, toolCallBlocks.map(toToolCall))
			: [...existingToolCalls];
	if (toolCalls.length > 0) out.tool_calls = toolCalls;
	else delete out.tool_calls;

	return out;
}

/**
 * Fold `id` to the smallest suffix that is free in `blocked` — deterministic and
 * append-stable, never a counter or randomness, which would invalidate the
 * prefix cache on every replay. A genuine trailing `-<digits>` is incremented;
 * otherwise `-2` is appended. Tool names can contain dashes, so the tail must
 * be parsed, not split (issue #89).
 */
function foldToFreeSuffix(id: string, blocked: Set<string>): string {
	while (blocked.has(id)) {
		const numericTail = /^(.*-)(\d+)$/.exec(id);
		id = numericTail ? `${numericTail[1]}${Number(numericTail[2]) + 1}` : `${id}-2`;
	}
	return id;
}

/**
 * Repair one announced tool call against the result it answers.
 *
 * An id can arrive empty for two reasons: a `toolCall` block carried no id
 * (older payloads), or the gateway streamed a phantom call whose `id` and
 * `name` never landed. Either way the id is filled from the answering
 * `tool_call_id` when that is real, and from the deterministic position
 * fallback otherwise.
 */
function repairToolCall(
	raw: unknown,
	messageIndex: number,
	callIndex: number,
	resultIds: unknown[],
	seenIds: Set<string>,
	walkIds: Set<string>,
): unknown {
	if (!isPlainObject(raw)) return raw;
	if (typeof raw.type === "string" && raw.type !== "function") return raw; // grammar tools keep their shape
	const fn = isPlainObject(raw.function) ? { ...raw.function } : {};
	const rawName = typeof fn.name === "string" ? fn.name : "";
	const name = rawName.length > 0 ? rawName : FALLBACK_TOOL_NAME;
	if (fn.arguments !== undefined && typeof fn.arguments !== "string") {
		try {
			fn.arguments = JSON.stringify(fn.arguments);
		} catch {
			fn.arguments = "{}";
		}
	}
	const resultId = resultIds[callIndex];
	const rawId = typeof raw.id === "string" ? raw.id : "";
	const idMinted = rawId.length === 0 && !(typeof resultId === "string" && resultId.length > 0);
	let id =
		rawId.length > 0
			? rawId
			: typeof resultId === "string" && resultId.length > 0
				? resultId
				: fallbackToolCallId(messageIndex, callIndex, name);
	// A minted id must be unique across the WHOLE transcript, not just this
	// message (issue #89): the fallback is derived from public positions, so a
	// gateway can plant a real id equal to it. The disambiguator is the
	// smallest free numeric suffix — deterministic and append-stable, never a
	// counter or randomness, which would invalidate the prefix cache on every
	// replay. Only a MINT collides its way into this branch: a real call id
	// passes through untouched (real ids are never rewritten, #52).
	if (idMinted) {
		id = foldToFreeSuffix(id, seenIds);
	} else if (rawId.length === 0) {
		// An ADOPTED id (issue #89 receipt advisory 1, owner S9 2026-12-10): the
		// gateway answered the phantom with a real id another call already
		// announced. The repair is call-side only — the real `tool_call_id` is
		// never rewritten (the #52 contract) — and the check runs against the
		// walk-order set, NOT the transcript-wide seed: an id first announced
		// AFTER the adopting call must not block adoption, or clean
		// out-of-order transcripts would change bytes nobody asked to change
		// (D-89-04). The folded call's result keeps the echoed id, which now
		// names the announced call that owns it.
		id = foldToFreeSuffix(id, walkIds);
	}
	walkIds.add(id);
	seenIds.add(id);
	return { ...raw, id, type: "function", function: { ...fn, name } };
}

/**
 * Reconcile announced tool calls with the `tool` messages that answer them, in
 * one ordered pass (issue #52).
 *
 * NaN's gateway, like every OpenAI-compatible one, rejects a payload in which an
 * assistant `tool_calls[].id` or a `tool` message's `tool_call_id` is empty: it
 * answers the opaque `400 Invalid request. Check your request parameters.` and
 * the session wedges for as long as that message stays in history. Both ids are
 * therefore guaranteed non-empty and pairwise equal here.
 *
 * Binding is positional because that is how pi emits them: the results follow
 * their assistant message in the order the calls were announced. A result whose
 * `tool_call_id` is real is never rewritten (an unmatched real id is left alone,
 * as before). A result with an empty id and no announced call to bind to cannot
 * be made valid by rewriting, so it is dropped — the only schema-valid outcome.
 */
function reconcileToolCalls(messages: unknown[]): unknown[] {
	const reconciled: unknown[] = [];
	let announced: string[] = [];
	let cursor = 0;

	// Transcript-wide id inventory (issue #89): every id the transcript already
	// carries — real, planted or previously minted — blocks a future mint, and
	// so does a result id (an orphan result can name a call that never
	// existed). Seeded once before the pass: a mint therefore cannot collide
	// with an id from ANY message, and a transcript without a planted collision
	// renames nothing (positions make mints unique among themselves).
	const seenIds = new Set<string>();
	for (const message of messages) {
		if (!isPlainObject(message)) continue;
		if (Array.isArray(message.tool_calls)) {
			for (const call of message.tool_calls) {
				if (isPlainObject(call) && typeof call.id === "string" && call.id.length > 0) seenIds.add(call.id);
			}
		}
		if (message.role === "tool" && typeof message.tool_call_id === "string" && message.tool_call_id.length > 0) {
			seenIds.add(message.tool_call_id);
		}
	}

	// Walk-order outputs (issue #89 D-89-04): ids the repair walk has already
	// emitted, in order. Adoption collisions check THIS set, not the seed —
	// see `repairToolCall`.
	const walkIds = new Set<string>();

	messages.forEach((message, index) => {
		if (!isPlainObject(message)) {
			announced = [];
			cursor = 0;
			reconciled.push(message);
			return;
		}

		if (message.role === "assistant") {
			const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
			if (calls.length === 0) {
				announced = [];
				cursor = 0;
				reconciled.push(message);
				return;
			}
			// The answers immediately follow; their ids are the preferred repair
			// source, because a real id must win over an invented one.
			const resultIds: unknown[] = [];
			for (let j = index + 1; j < messages.length; j++) {
				const next = messages[j];
				if (!isPlainObject(next) || next.role !== "tool") break;
				resultIds.push(next.tool_call_id);
			}
			const normalized = calls.map((raw, callIndex) =>
				repairToolCall(raw, index, callIndex, resultIds, seenIds, walkIds),
			);
			announced = normalized.map((tc) => (isPlainObject(tc) && typeof tc.id === "string" ? tc.id : ""));
			cursor = 0;
			reconciled.push({ ...message, tool_calls: normalized });
			return;
		}

		if (message.role === "tool") {
			const target = announced[cursor];
			cursor += 1;
			const id = message.tool_call_id;
			if (typeof id === "string" && id.length > 0) {
				reconciled.push(message);
				return;
			}
			if (target !== undefined && target.length > 0) {
				reconciled.push({ ...message, tool_call_id: target });
				return;
			}
			// Nothing to bind to: an empty id referencing no call is never valid.
			return;
		}

		announced = [];
		cursor = 0;
		reconciled.push(message);
	});

	return reconciled;
}

export interface SanitizerOptions {
	/**
	 * Keep `stream_options` in the payload. Set only when the model's effective
	 * `compat.supportsUsageInStreaming` is true: pi-ai then asks the gateway for
	 * `stream_options: { include_usage: true }` and expects the terminal usage
	 * chunk. When false/absent, `stream_options` is stripped from the strict
	 * NaN payload as before.
	 */
	preserveStreamOptions?: boolean;
	/**
	 * Keep `max_completion_tokens` in the payload instead of renaming it to
	 * `max_tokens`. Set only when the model's effective `compat.maxTokensField`
	 * is `"max_completion_tokens"` — the per-model mechanism introduced for
	 * issue #34. `qwen3.8-flash` used it until the gateway fix landed (#36);
	 * `qwen3.8-max` still declares it because its `max_tokens` bounds only the
	 * visible answer. When false/absent the documented rename runs — NaN's
	 * published OpenAPI schema only documents `max_tokens`, so hand-built
	 * payloads and non-overridden models stay on the strict shape.
	 */
	preserveMaxCompletionTokens?: boolean;
	/**
	 * Drop `tools` and `tool_choice` from the payload. Set when the model's live
	 * `/v1/models` row lists `function_calling_endpoints` without
	 * `/v1/chat/completions`: the gateway answers 400 `param=tools` on that route
	 * for such a model (issue #101 addendum 2026-12-14), and pi-ai's
	 * `openai-completions` speaks no other. `tool_choice` goes with it because a
	 * choice without a tool list is not a valid request.
	 */
	dropTools?: boolean;
	/**
	 * Drop `tools` and `tool_choice` unless the payload's own
	 * `reasoning_effort` is exactly `"none"` (issue #110, `gpt-6.1-terra`):
	 * the gateway accepts chat function tools on that model only at effort
	 * `none` and answers 400 at every other level. pi-ai resolves the wire
	 * value through `thinkingLevelMap` before this hook sees it, so the payload
	 * field IS the effective effort — `off` maps to `"none"`, an explicit level
	 * maps to its applied value (`api/openai-completions.js:653-663`, pi-ai
	 * 1.10.0). When the field is absent the tools still drop: pi-ai never omits
	 * it for a model whose `thinkingLevelMap` declares `off`, so only a
	 * hand-built payload lands there, and the conservative reading protects it
	 * from the gateway's 400.
	 */
	dropToolsUnlessEffortNone?: boolean;
	/**
	 * Dedicated-GPU payload conformance (issue #120 S10.3 follow-up). The
	 * dedicated chat route (chat with `model: "dedicated/<uuid>"` on the usual
	 * `/v1/chat/completions` URL, personal key; OpenAPI `DedicatedChatRequest`
	 * / `DedicatedMessage`, verified 2026-12-21) rejects: function tools and
	 * `tool_choice` (ride `dropTools`, answered from the id prefix by the
	 * factory), reasoning controls, remote image URLs and `response_format`
	 * types outside `text`/`json_object`. When true the dedicated pass runs on
	 * top of the strict shape: reasoning controls are deleted, image parts
	 * outside the accepted `data:image/(jpeg|png);base64,` URL form are
	 * dropped, and an incompatible `response_format` is removed.
	 */
	dedicated?: boolean;
}

/**
 * Strip `status` from one replayed `/v1/responses` reasoning item (issue #112).
 * NaN rejects `status` on `type: "reasoning"` input items but accepts it on
 * `message`/`function_call`, so only reasoning items are touched; the rest of
 * the item (`encrypted_content`, `id`, `summary`, …) is preserved.
 */
function sanitizeResponsesInputItem(item: unknown): unknown {
	if (!isPlainObject(item) || item.type !== "reasoning" || !("status" in item)) return item;
	const out = { ...item };
	delete out.status;
	return out;
}

/**
 * Sanitize a `/v1/responses` payload: strip `status` from replayed reasoning
 * items inside `input`. Copy-on-change: a payload with no such item is handed
 * back untouched, matching the pre-existing no-op contract the responses
 * wrapper test pins.
 */
function sanitizeResponsesPayload(payload: Record<string, unknown>): unknown {
	if (!Array.isArray(payload.input)) return payload;
	const inputItems = payload.input;
	let sanitizedInput: unknown[] | undefined;
	for (let index = 0; index < inputItems.length; index += 1) {
		const item = inputItems[index];
		const sanitized = sanitizeResponsesInputItem(item);
		if (sanitizedInput) sanitizedInput.push(sanitized);
		else if (sanitized !== item) {
			sanitizedInput = inputItems.slice(0, index);
			sanitizedInput.push(sanitized);
		}
	}
	if (!sanitizedInput) return payload;
	return { ...payload, input: sanitizedInput };
}

/**
 * Dedicated pass (issue #120 S10.3 follow-up): shape a `/chat/completions`
 * payload for the Dedicated GPU route's restrictions (OpenAPI
 * `DedicatedChatRequest`/`DedicatedMessage`: no tools, no reasoning controls,
 * no remote image URLs, `response_format` text/json_object only). Tool drops
 * ride `dropTools`, which the factory answers from the id prefix; this pass
 * covers the fields tool-dropping does not reach.
 *
 * Copy-on-change like the responses branch: a payload with no target field is
 * handed back untouched, so a payload that never carried reasoning controls or
 * remote images keeps its exact shape — the prefix-cache-friendly behavior
 * both strict schemas expect.
 */
const DEDICATED_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|png);base64,/;

function dedicatedImagePart(part: unknown): Record<string, unknown> | undefined {
	if (!isPlainObject(part)) return undefined;
	if (part.type !== "image_url") return part as Record<string, unknown>;
	const url = isPlainObject(part.image_url) ? part.image_url.url : undefined;
	if (typeof url === "string" && DEDICATED_IMAGE_DATA_URL_RE.test(url)) return part;
	// Remote URLs are unsupported on the dedicated route: the part is dropped.
	// The schema bounds images to base64 PNG/JPEG data URLs (max 4 MiB decoded).
	return undefined;
}

function sanitizeDedicatedPayload(payload: Record<string, unknown>): Record<string, unknown> {
	let out = payload;
	const drop = (key: string): void => {
		if (key in out) out = { ...out };
		delete out[key];
	};
	drop("reasoning_effort");
	drop("reasoning");
	if (isPlainObject(out.response_format)) {
		const type = out.response_format.type;
		if (type !== "text" && type !== "json_object") drop("response_format");
	}
	if (Array.isArray(out.messages)) {
		let sanitized: unknown[] | undefined;
		for (let index = 0; index < out.messages.length; index += 1) {
			const message = out.messages[index];
			if (!isPlainObject(message) || !Array.isArray(message.content)) continue;
			const parts = message.content;
			const hasImage = parts.some((part) => isPlainObject(part) && part.type === "image_url");
			if (!hasImage) continue;
			const filtered = parts
				.map(dedicatedImagePart)
				.filter((part): part is Record<string, unknown> => part !== undefined);
			if (filtered.length === parts.length) continue;
			if (!sanitized) sanitized = out.messages.slice(0, index);
			sanitized.push({ ...message, content: filtered });
		}
		if (sanitized) out = { ...out, messages: sanitized };
	}
	return out;
}

/**
 * Rewrite an OpenAI-compatible `/chat/completions` payload so every field
 * conforms to NaN's published schema, or sanitize a `/v1/responses` payload's
 * replayed reasoning items (issue #112). Returns the updated payload; an
 * unrecognized payload (no `messages` and no `input` array) is returned
 * unchanged.
 */
export function sanitizeOpenAICompatPayload(payload: unknown, options: SanitizerOptions = {}): unknown {
	if (!isPlainObject(payload)) return payload;
	if (!Array.isArray(payload.messages)) return sanitizeResponsesPayload(payload);

	const messages = payload.messages.map(sanitizeMessage);
	const out: Record<string, unknown> = { ...payload, messages };

	// Patch function-tools call arguments: NaN wants function-call arguments
	// serialized as a JSON string under `function.arguments`. pi-ai already does
	// this, but a hand-built / older-version payload may not. Normalize each, and
	// reconcile every call with the result that answers it (issue #52): an empty
	// `tool_calls[].id` or `tool_call_id` is an opaque 400 at the gateway.
	if (Array.isArray(out.messages)) {
		out.messages = reconcileToolCalls(out.messages);
	}

	// Top-level fields absent from NaN's schema.
	delete out.store;
	// `stream_options` is preserved only when the model declares that the
	// gateway reports usage in the stream (issue #4). Otherwise it is stripped:
	// pi-ai would not send it for such a model anyway, and a hand-built payload
	// must stay schema-strict.
	if (options.preserveStreamOptions !== true) delete out.stream_options;
	// NaN documents `max_tokens`, not `max_completion_tokens` — unless the
	// model's compat declares `max_completion_tokens` (the #34 mechanism,
	// still used by `qwen3.8-max`): the gateway honors it there to bound the
	// total, so the rename would undo the catalog's maxTokensField override
	// before the payload leaves pi.
	if ("max_completion_tokens" in out && !("max_tokens" in out) && options.preserveMaxCompletionTokens !== true) {
		out.max_tokens = out.max_completion_tokens;
		delete out.max_completion_tokens;
	}
	if (options.dropTools === true) {
		delete out.tools;
		delete out.tool_choice;
	} else if (options.dropToolsUnlessEffortNone === true) {
		// Issue #110: keep the tool list only at the gateway's accepted effort.
		// The exact string comparison is the point: any other value (including an
		// absent field) keeps the #101 drop, because terra answers 400 there.
		if (out.reasoning_effort !== "none") {
			delete out.tools;
			delete out.tool_choice;
		}
	}
	// NaN rejects an EMPTY `tools` array with HTTP 400 `Invalid request. Check
	// your request parameters.` (verified against the live gateway 2026-09-09:
	// everything else in the payload — stream/system/content-as-string/tool role
	// — is accepted, but `tools: []` is not). pi-ai emits `tools: []` whenever
	// the conversation has tool-call history but no active tools; NaN only
	// accepts a real tool list, so drop the empty array. A non-empty `tools`
	// list is preserved unchanged.
	if (Array.isArray(out.tools) && out.tools.length === 0) {
		delete out.tools;
	}

	// Dedicated route conformance (issue #120 S10.3 follow-up): drop the
	// reasoning controls and non-base64 image parts the DedicatedChatRequest
	// schema rejects. Runs after the strict shape so the payload is already
	// NaN-valid; the dedicated constraints ride on top.
	if (options.dedicated === true) {
		return sanitizeDedicatedPayload(out);
	}

	return out;
}
