/**
 * NaN reasoning-only stream guard (issue #21).
 *
 * Problem: NaN's gateway closes a streaming turn that produced ONLY reasoning
 * (no content, no tool calls) once it has produced more than 45,000 reasoning
 * characters, or 420 seconds without visible output (600 seconds once the turn
 * has demonstrably exceeded that character count). The reasoning-character
 * budget also scales with prompt size: ~150,000 characters of headroom plus
 * half the prompt's size, capped at 300,000
 * (https://nan.builders/docs/models#reasoning-only-stream-limit,
 * checked 2026-10-14). The cut is:
 * (estimated, unbilled) carrying `nan_truncation: { reason: "reasoning_only_stream" }`.
 * Through pi-ai this maps to `stopReason: "length"` with no text — indistinguishable
 * from a real output-limit cut, never retried, and the turn is silently wasted.
 *
 * Solution: intercept the raw stream chunks via the `onProviderStreamEvent`
 * hook (pi-ai calls `options?.onProviderStreamEvent?.(chunk, model)` for every
 * raw chunk in both transports — the final usage-only chat chunk carries
 * `nan_truncation` at the top level, while the Responses route nests it under
 * `response.nan_truncation` on the terminal `response.incomplete` event) and
 * detect the `nan_truncation.reason === "reasoning_only_stream"` marker. When seen,
 * rewrite the terminal message (both the async-iterator `done`/`error` events and
 * `result()`) to `stopReason: "error"` with an errorMessage pi-ai's
 * `RETRYABLE_PROVIDER_ERROR_PATTERN` classifies as retryable for the first
 * `REASONING_ONLY_BREAKER_THRESHOLD` consecutive cuts of a model — see the
 * circuit breaker below; from the next cut on it is deliberately non-retryable.
 *
 * Circuit breaker (issue #63): a marker-carrying stream is not always transient.
 * One production session hit 13 consecutive reasoning-only cuts of ~600 s each on
 * the same model and context — ~2 h of unbilled turns — because every attempt was
 * classified retryable and the host's `retry.maxRetries` had no idea *why* it was
 * retrying. The guard therefore keeps a consecutive-marker count per model id
 * (`REASONING_ONLY_BREAKER_THRESHOLD`, default 2, configurable since issue #73
 * via `NAN_REASONING_BREAKER_THRESHOLD` or the persisted
 * `reasoningBreakerThreshold` in `nan-provider.json`): attempts up to the
 * threshold keep the retryable rewrite, and from the next one on the terminal
 * message becomes **non-retryable** with an actionable explanation. Threshold 0
 * disables the breaker entirely (every marker cut stays retryable). The count
 * resets on the first stream without the marker and on a model change.
 *
 * Scope (issue #73): the breaker applies only to models served by the provider
 * this package registers. The NaN gateway is the only producer of the
 * `nan_truncation` marker, and the guard skips any model whose `provider`
 * differs from the wrapper's provider id, so another provider's terminal
 * messages and breaker state are never touched.
 *
 * Responses silent-close breaker (issue #116): NaN's `/v1/responses` route can
 * return HTTP 200 and close the SSE stream without any terminal event
 * (`response.completed` / `response.incomplete` / `response.failed`). pi-ai
 * throws `OpenAI Responses stream ended before a terminal response event` and
 * the host retries the whole request several times, each attempt burning
 * minutes of silent reasoning. The same resolved threshold and provider scope
 * apply to this failure class, with its own per-model consecutive counter:
 * attempts up to the threshold keep pi-ai's original retryable message
 * untouched, and from the next one on the terminal message becomes
 * non-retryable while attributing the failure to the NaN gateway, keeping the
 * original pi-ai text intact and carrying captured `cf-ray`, `attempt_n`,
 * `duration_ms` and `request_id`/`call_id` evidence. Threshold 0 leaves every
 * cut retryable; a clean stream or model change resets the counter.
 *
 * The rewrite is **never** applied when the marker was not observed on that stream —
 * a legitimate `length` (real output cut with content) and the issue-#16 runaway
 * `length` (no marker) must pass through untouched. Those streams still *reset* the
 * breaker: the marker is the failure signature, so a clean stream proves the
 * previous spiral is over.
 *
 * Composition: `withReasoningOnlyStreamGuard` is the **innermost** of the three
 * wrapper layers in `src/provider-factory.ts` (inside both the sanitizer and the
 * overflow classifier) so that:
 * 1. The sanitizer still runs first (payload goes out clean).
 * 2. The classifier's error rewrites still apply on top of our rewrite.
 * 3. The guard's marker detection runs on the *raw* chunk.
 *
 * NOTE: the observation hook MUST be `onProviderStreamEvent` (response chunks),
 * NOT `onPayload` — `onPayload` receives the OUTGOING request params
 * (openai-completions.js:188) and would never carry `nan_truncation`.
 *
 * In practice, the composition line is:
 * ```
 * withContextOverflowClassification(
 *   withReasoningOnlyStreamGuard(
 *     wrapApiForStrictSanitization(apiFactory())
 *   )
 * )
 * ```
 */

import type {
	AssistantMessage,
	AssistantMessageEventStream,
	ProviderStreams,
} from "@earendil-works/pi-ai";

/** The JSON key under which NaN attaches the truncation metadata. */
export const NAN_TRUNCATION_MARKER = "nan_truncation";

/** The value of `reason` when NaN closes a reasoning-only stream. */
export const REASONING_ONLY_STREAM_REASON = "reasoning_only_stream";

/** The exact pi-ai error thrown when `/v1/responses` closes without a terminal event. */
export const RESPONSES_STREAM_WITHOUT_TERMINAL_EVENT_MESSAGE =
	"OpenAI Responses stream ended before a terminal response event";

/**
 * Check whether a raw stream chunk carries the reasoning-only stream marker.
 *
 * Pure function — useful for unit tests and for reasoning about chunk shapes
 * without needing the full guard wrapper.
 */
/** Whether a terminal message carries pi-ai's responses stream-without-terminal-event error. */
export function isResponsesStreamWithoutTerminalEventError(message: unknown): boolean {
	if (typeof message !== "string" || message.length === 0) return false;
	return message.includes(RESPONSES_STREAM_WITHOUT_TERMINAL_EVENT_MESSAGE);
}

export function isReasoningOnlyStreamChunk(chunk: unknown): boolean {
	if (typeof chunk !== "object" || chunk === null) return false;
	const obj = chunk as Record<string, unknown>;
	const response = obj.response;
	const candidates = [
		obj[NAN_TRUNCATION_MARKER],
		...(typeof response === "object" && response !== null
			? [(response as Record<string, unknown>)[NAN_TRUNCATION_MARKER]]
			: []),
	];
	return candidates.some(
		(truncation) =>
			typeof truncation === "object" &&
			truncation !== null &&
			(truncation as Record<string, unknown>)?.reason === REASONING_ONLY_STREAM_REASON,
	);
}

/**
 * Consecutive reasoning-only cuts one model may produce before the guard stops
 * asking pi-ai to retry (issue #63).
 *
 * A single cut is plausibly transient: the gateway may have hit its reasoning
 * budget on a prompt shape that the next attempt dodges. From the third
 * consecutive cut on, the same context produced the same reasoning spiral, so a
 * retry is a guaranteed 600 s burn — issue #63's incident burned 13 of them
 * (~2 h) and would have kept going until the operator aborted.
 *
 * Exported so tests assert the shipped default value. Tunable since issue #73
 * through the env var and persisted key resolved in `src/nan-state.ts`; this
 * constant remains the fallback when neither is configured.
 */
export const REASONING_ONLY_BREAKER_THRESHOLD = 2;

/** Bound numbers that pi-ai's retry pattern treats as retryable HTTP statuses. */
const RETRYABLE_STATUS_CODE_TOKENS = new Set([429, 500, 502, 503, 504, 520, 524, 525]);

interface ReasoningOnlyGuardOptions {
	/** Resolved consecutive-cut threshold; 0 disables the breaker. */
	threshold?: number;
	/** Provider id this wrapper serves; models from other providers are skipped. */
	providerId?: string;
	/** Injectable clock (tests); defaults to `Date.now`. */
	now?: () => number;
}

interface ReasoningOnlyBreakerState {
	/** Model id the counters belong to (a model change resets both). */
	modelId: string | undefined;
	/** Consecutive marker-carrying streams recorded for that model. */
	reasoningOnly: number;
	/** Consecutive responses streams closed without a terminal event. */
	responsesWithoutTerminalEvent: number;
}

const breakerState: ReasoningOnlyBreakerState = {
	modelId: undefined,
	reasoningOnly: 0,
	responsesWithoutTerminalEvent: 0,
};

interface ResponsesStreamMetadata {
	httpAttempts: number;
	hookAttempts: number;
	startedAt: number;
	status: number | null;
	cfRay: string | null;
	callId: string | null;
	responseId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function headerValue(headers: unknown, name: string): string | null {
	if (typeof Headers !== "undefined" && headers instanceof Headers) return headers.get(name);
	if (!isRecord(headers)) return null;
	const wanted = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === wanted && typeof value === "string" && value.length > 0) return value;
	}
	return null;
}

function captureResponseMetadata(metadata: ResponsesStreamMetadata, response: unknown): void {
	if (!isRecord(response)) return;
	if (typeof response.status === "number") metadata.status = response.status;
	const cfRay = headerValue(response.headers, "cf-ray");
	if (cfRay) metadata.cfRay = cfRay;
	const callId = headerValue(response.headers, "x-litellm-call-id");
	if (callId) metadata.callId = callId;
}

/**
 * Forget the consecutive count. The state is process-wide on purpose — a retry
 * re-enters the same wrapped api — so tests use this seam instead of relying on
 * module isolation, exactly like `resetLiveCapabilities` in `src/fetch-models.ts`.
 */
export function resetReasoningOnlyStreamBreaker(): void {
	breakerState.modelId = undefined;
	breakerState.reasoningOnly = 0;
	breakerState.responsesWithoutTerminalEvent = 0;
}

interface ReasoningOnlyDecision {
	/** Consecutive reasoning-only cuts for this model, this stream included. */
	consecutive: number;
	/** Terminal message for this stream; `undefined` when it carried no marker. */
	errorMessage: string | undefined;
}

/**
 * The retryable rewrite (attempts 1..threshold). Keeps a word pi-ai's
 * `RETRYABLE_PROVIDER_ERROR_PATTERN` matches — "timed out" — so a one-off cut is
 * still retried, and drops the old static limit summary: the marker names the
 * reason only, never which of NaN's three documented limits fired, so quoting one
 * of them was a claim the payload never made (issue #63 §Related context).
 */
function retryableReasoningOnlyMessage(attempt: number, threshold: number): string {
	const counter = threshold > 0 ? `attempt ${attempt} of ${threshold}` : `attempt ${attempt}`;
	return `NaN timed out the stream before any answer content (reasoning-only stream guard: ${counter}; NaN's reasoning-only cap closed the turn and it was not billed). Original finish_reason: length.`;
}

/**
 * The non-retryable rewrite (attempt threshold+1 and later). Contains no word
 * and no number that `RETRYABLE_PROVIDER_ERROR_PATTERN` matches, so pi records a
 * plain failed turn instead of restarting it.
 *
 * `shownAttempts` is bounded by the caller: printing a raw count that happens to
 * equal 429/500/502/503/504/520/524/525 would match pi-ai's status-code branch
 * and silently re-arm the retry loop this breaker exists to stop.
 */
function breakerReasoningOnlyMessage(modelId: string, shownAttempts: number): string {
	return `Reasoning-only stream repeated at least ${shownAttempts} times for ${modelId}: NaN cut every turn before any answer content. This is deterministic for the current context/model state, not transient. Reduce the context (compact or start a fresh session), lower the thinking level, or switch models.`;
}

/**
 * The truthful lower bound printed in the breaker message, starting at
 * `threshold + 1` and stepping down past any bare status-code token so a
 * configured threshold can never make the non-retryable message retryable.
 */
function printedBreakerBound(threshold: number): number {
	let bound = threshold + 1;
	while (bound > 0 && RETRYABLE_STATUS_CODE_TOKENS.has(bound)) bound -= 1;
	return bound;
}

function normalizeThreshold(threshold: number | undefined): number {
	if (threshold === undefined) return REASONING_ONLY_BREAKER_THRESHOLD;
	if (!Number.isSafeInteger(threshold) || threshold < 0) return REASONING_ONLY_BREAKER_THRESHOLD;
	return threshold;
}

/**
 * Record one finished stream in the breaker and decide the message its terminal
 * rewrite carries (issue #63 S7b: same call shape, two distinct rewrites).
 */
function ensureBreakerModel(modelId: string): void {
	if (breakerState.modelId !== modelId) {
		breakerState.modelId = modelId;
		breakerState.reasoningOnly = 0;
		breakerState.responsesWithoutTerminalEvent = 0;
	}
}

function recordReasoningOnlyStream(
	modelId: string,
	observedMarker: boolean,
	threshold: number,
): ReasoningOnlyDecision {
	ensureBreakerModel(modelId);
	breakerState.reasoningOnly = observedMarker ? breakerState.reasoningOnly + 1 : 0;

	const consecutive = breakerState.reasoningOnly;
	if (consecutive === 0) return { consecutive, errorMessage: undefined };
	if (threshold === 0 || consecutive <= threshold) {
		return { consecutive, errorMessage: retryableReasoningOnlyMessage(consecutive, threshold) };
	}
	return {
		consecutive,
		errorMessage: breakerReasoningOnlyMessage(modelId, printedBreakerBound(threshold)),
	};
}

interface ResponsesStreamDecision {
	consecutive: number;
	/** True only once the configured threshold has tripped (threshold 0 never trips). */
	breaker: boolean;
}

function recordResponsesStreamWithoutTerminalEvent(
	modelId: string,
	observed: boolean,
	threshold: number,
): ResponsesStreamDecision {
	ensureBreakerModel(modelId);
	breakerState.responsesWithoutTerminalEvent = observed
		? breakerState.responsesWithoutTerminalEvent + 1
		: 0;
	const consecutive = breakerState.responsesWithoutTerminalEvent;
	return { consecutive, breaker: observed && threshold > 0 && consecutive > threshold };
}

interface StreamDecision {
	reasoningOnly: ReasoningOnlyDecision;
	responsesWithoutTerminalEvent: ResponsesStreamDecision;
}

type StreamDecisionMemo = (message: AssistantMessage | undefined) => StreamDecision;

function isResponsesTerminalEventFailure(message: AssistantMessage | undefined): boolean {
	return (
		message !== undefined &&
		message.stopReason === "error" &&
		isResponsesStreamWithoutTerminalEventError(message.errorMessage)
	);
}

function breakerResponsesStreamMessage(
	modelId: string,
	threshold: number,
	metadata: ResponsesStreamMetadata,
	durationMs: number,
): string {
	const status = metadata.status ?? 200;
	const attempts = metadata.httpAttempts > 0 ? metadata.httpAttempts : metadata.hookAttempts;
	const details: string[] = [];
	if (metadata.cfRay) details.push(`cf-ray=${metadata.cfRay}`);
	if (attempts > 0) details.push(`attempt_n=${attempts}`);
	details.push(`duration_ms=${Math.max(0, Math.round(durationMs))}`);
	const requestId = metadata.callId ?? metadata.responseId;
	if (requestId) details.push(`request_id/call_id=${requestId}`);
	return (
		`NaN gateway closed the HTTP ${status} stream without a terminal event on /v1/responses ` +
		`(no response.completed, response.incomplete or response.failed). ` +
		`Original pi-ai error: "${RESPONSES_STREAM_WITHOUT_TERMINAL_EVENT_MESSAGE}". ` +
		`This is a NaN server-side defect, not a billing or quota problem; retrying the same conversation will fail again. ` +
		`Model: ${modelId}. Repeated at least ${printedBreakerBound(threshold)} times. ` +
		`${details.join(" · ")}. Escalate to NaN support with these values.`
	);
}

/**
 * Memoize the breaker outcome for ONE stream.
 *
 * `result()` and the async-iterator `"done"`/`"error"` events all reach the same
 * terminal message, so a naive counter would move three times per attempt and
 * trip the breaker on the second one. Recording once per stream also means the
 * count still moves (and resets) when the rewrite does not apply — a marker-less
 * `stop` or a real `length` cut must clear the counter, which is what issue #63
 * S6c calls "the first stream without the marker".
 */
function createDecisionMemo(
	modelId: string,
	observedMarker: () => boolean,
	threshold: number,
): StreamDecisionMemo {
	let decided: StreamDecision | undefined;
	return (message) => {
		if (!decided) {
			const reasoningOnly = recordReasoningOnlyStream(modelId, observedMarker(), threshold);
			const responsesWithoutTerminalEvent = recordResponsesStreamWithoutTerminalEvent(
				modelId,
				isResponsesTerminalEventFailure(message),
				threshold,
			);
			decided = { reasoningOnly, responsesWithoutTerminalEvent };
		}
		return decided;
	};
}

/**
 * Rewrite the terminal assistant message when the reasoning-only stream marker
 * was observed during this stream.  Only rewrites when `stopReason === "length"`
 * AND the marker was set — everything else passes through untouched.
 *
 * Mutates and returns the same message object so that both the async-iterator
 * consumers and `result()`-only consumers see the rewrite (pi-ai yields the
 * same object through the `"done"` event's `message` field and through `result()`).
 */
function rewriteReasoningOnlyMessage(
	message: AssistantMessage | undefined,
	decision: ReasoningOnlyDecision,
): AssistantMessage | undefined {
	if (!message) return message;
	if (message.stopReason !== "length") return message;
	if (!decision.errorMessage) return message;

	// Only rewrite a terminal "length" that came with the nan_truncation marker.
	// Preserve all existing fields: reasoning/thinking blocks, usage, responseId.
	message.stopReason = "error";
	message.errorMessage = decision.errorMessage;
	return message;
}

/**
 * Wrap a stream so its terminal message carries the breaker's rewrite. Uses a
 * Proxy to intercept both the async-iterator `"error"`/`"done"` events and the
 * `result()` call, mirroring the `classifyStreamContextOverflow` technique.
 */
function rewriteStream(
	stream: AssistantMessageEventStream,
	decide: StreamDecisionMemo,
	providerId: string,
	modelId: string,
	threshold: number,
	metadata: ResponsesStreamMetadata,
	now: () => number,
): AssistantMessageEventStream {
	let responsesBreakerMessage: string | undefined;
	const rewrite = (message: AssistantMessage | undefined): AssistantMessage | undefined => {
		if (!message) return message;
		const messageProvider = (message as { provider?: unknown }).provider;
		if (
			typeof messageProvider === "string" &&
			messageProvider.length > 0 &&
			messageProvider !== providerId
		) {
			return message;
		}
		if (metadata.responseId === null && typeof message.responseId === "string" && message.responseId.length > 0) {
			metadata.responseId = message.responseId;
		}
		const decision = decide(message);
		const reasoningRewritten = rewriteReasoningOnlyMessage(message, decision.reasoningOnly);
		if (!isResponsesTerminalEventFailure(message)) return reasoningRewritten;
		if (!decision.responsesWithoutTerminalEvent.breaker) return reasoningRewritten;
		message.stopReason = "error";
		message.errorMessage =
			responsesBreakerMessage ??= breakerResponsesStreamMessage(
				modelId,
				threshold,
				metadata,
				Math.max(0, now() - metadata.startedAt),
			);
		return message;
	};
	const resultPromise = stream.result().then(rewrite);

	return new Proxy(stream, {
		get(target, property, receiver) {
			if (property === "result") return () => resultPromise;
			if (property === Symbol.asyncIterator) {
				return () => {
					const iterator = target[Symbol.asyncIterator]();
					return {
						async next() {
							const step = await iterator.next();
							if (!step.done && step.value?.type === "error") rewrite(step.value.error);
							return step;
						},
						async return(value?: unknown) {
							return iterator.return ? iterator.return(value) : { done: true, value };
						},
						async throw(error?: unknown) {
							if (iterator.throw) return iterator.throw(error);
							throw error;
						},
						[Symbol.asyncIterator]() {
							return this;
						},
					};
				};
			}
			const value = Reflect.get(target, property, receiver);
			return typeof value === "function" ? value.bind(target) : value;
		},
	}) as AssistantMessageEventStream;
}

type GuardedCallArgs = Parameters<ProviderStreams["stream"]>;

/**
 * One wrapper for both entry points (`stream`, `streamSimple`), so they observe
 * the same per-stream marker flag and the same breaker (issue #63 S7a).
 *
 * Any caller-supplied `onProviderStreamEvent` is preserved and chained **after**
 * the guard's marker detection, so the caller always sees the same chunks it
 * would have without the guard — the guard only reads, never mutates the chunk.
 */
function guardedCall(
	call: ProviderStreams["stream"],
	options: ReasoningOnlyGuardOptions,
	...args: GuardedCallArgs
): AssistantMessageEventStream {
	const [model, context, streamOptions] = args;
	const providerId = options.providerId ?? "nan";
	const modelProvider = (model as { provider?: unknown } | undefined)?.provider;
	if (
		typeof modelProvider === "string" &&
		modelProvider.length > 0 &&
		modelProvider !== providerId
	) {
		return call(model, context, streamOptions);
	}

	const threshold = normalizeThreshold(options.threshold);
	const now = options.now ?? (() => Date.now());
	const metadata: ResponsesStreamMetadata = {
		httpAttempts: 0,
		hookAttempts: 0,
		startedAt: now(),
		status: null,
		cfRay: null,
		callId: null,
		responseId: null,
	};
	let observedMarker = false;
	const withGuardedOptions = { ...((streamOptions ?? {}) as Record<string, unknown>) };

	const userOnResponse = withGuardedOptions.onResponse;
	withGuardedOptions.onResponse = async (response: unknown, modelHint: unknown) => {
		metadata.hookAttempts += 1;
		captureResponseMetadata(metadata, response);
		if (typeof userOnResponse === "function") {
			await (userOnResponse as (r: unknown, m: unknown) => unknown)(response, modelHint);
		}
	};

	const userFetch = withGuardedOptions.fetch;
	if (typeof userFetch === "function") {
		withGuardedOptions.fetch = async (input: unknown, init?: unknown) => {
			metadata.httpAttempts += 1;
			const response = await (userFetch as (i: unknown, n?: unknown) => Promise<unknown>)(input, init);
			captureResponseMetadata(metadata, response);
			return response;
		};
	}

	const userOnStreamEvent = withGuardedOptions.onProviderStreamEvent;
	withGuardedOptions.onProviderStreamEvent = async (chunk: unknown, modelHint: unknown) => {
		if (isReasoningOnlyStreamChunk(chunk)) {
			observedMarker = true;
		}
		if (isRecord(chunk) && isRecord(chunk.response) && typeof chunk.response.id === "string") {
			metadata.responseId = chunk.response.id;
		}
		if (typeof userOnStreamEvent === "function") {
			await userOnStreamEvent(chunk, modelHint);
		}
	};

	const stream = call(model, context, withGuardedOptions as typeof streamOptions);
	return rewriteStream(
		stream,
		createDecisionMemo(model.id, () => observedMarker, threshold),
		providerId,
		model.id,
		threshold,
		metadata,
		now,
	);
}

/**
 * Wrap every `stream`/`streamSimple` call so a NaN reasoning-only stream that
 * terminates with `stopReason: "length"` (but carries the
 * `nan_truncation.reason: "reasoning_only_stream"` marker) is surfaced as an
 * error instead of a silent waste: retryable for the first `threshold`
 * consecutive cuts of a model (default 2; 0 disables the breaker), non-retryable
 * from the next one on (issues #21, #63, #73).
 *
 * @see src/provider-factory.ts for composition
 * @see Issue #21 (the marker guard), issue #63 (the circuit breaker) and
 * issue #73 (configurable threshold + provider scope)
 */
export function withReasoningOnlyStreamGuard(
	api: ProviderStreams,
	options: ReasoningOnlyGuardOptions = {},
): ProviderStreams {
	return {
		...api,
		stream: (model, context, streamOptions) =>
			guardedCall(api.stream.bind(api), options, model, context, streamOptions),
		streamSimple: (model, context, streamOptions) =>
			guardedCall(api.streamSimple.bind(api), options, model, context, streamOptions),
	};
}
