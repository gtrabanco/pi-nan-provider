/**
 * `POST /v1/feedback` client for `/nan-debug --report` (issue #103).
 *
 * NaN's public feedback API answers what the debug collector already captured:
 * given the gateway call id of a failed call, their team looks up its status
 * and latency and never reads the prompt or the completion (their own schema
 * and privacy note, https://nan.builders/openapi.json checked 2026-12-11).
 *
 * Contract:
 *   - the body carries only the schema's keys, never content: no prompt, no
 *     completion, no response body, no session path, no tool output;
 *   - `request_id` is the gateway call id the schema names
 *     (`x-litellm-call-id`, else the response `id`); the HTTP attempt tap's
 *     client-minted UUID is never sent, and an uncaptured id is omitted;
 *   - the caller decides whether the report is sent: this module composes and
 *     transports, the command asks the human first;
 *   - a local, bounded send counter refuses past the documented per-reporter
 *     limits before spending a request;
 *   - the endpoint is the shared, validated `NAN_BASE_URL` (https-only), and
 *     failures come back as data — never a thrown exception;
 *   - one request is in flight per local process; after five consecutive
 *     sends (fewer than 10 s apart) the next send waits until 10 s have passed
 *     since the latest send, and `503 busy` gets one retry after `Retry-After`
 *     (never on 403/429, issue #119).
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { providerAttributionEnabled, providerAttributionHeaderValue, resolveValidatedBaseUrl } from "pi-provider-core";
import { createBoundedJsonlSink } from "./nan-sidecar.ts";
import { PROVIDER_ATTRIBUTION_HEADER } from "./nan-attribution.ts";
import type { DebugTurn, DebugFeedbackReporter, DebugFeedbackType } from "./debug-report.ts";

/** Path on the inference base (`NAN_BASE_URL`, default `https://api.nan.builders/v1`). */
export const NAN_FEEDBACK_PATH = "/feedback";

/** Default file name of the local send counter inside pi's agent dir. */
export const NAN_FEEDBACK_FILE = "nan-feedback-sends.jsonl";

/** Lines kept by the bounded counter. */
export const NAN_FEEDBACK_MAX_LINES = 5_000;

/** Request timeout: the endpoint answers a stored report, never a stream. */
export const FEEDBACK_TIMEOUT_MS = 15_000;

/** What this client names itself as in the feedback `client` object. */
export const FEEDBACK_CLIENT_NAME = "pi-nan-provider";

/** Documented per-reporter limits (OpenAPI `post /feedback` description). */
export const FEEDBACK_LIMITS: Record<DebugFeedbackReporter, { perHour: number; perDay: number }> = {
	human: { perHour: 10, perDay: 50 },
	agent: { perHour: 20, perDay: 100 },
};

/** Documented burst contract (community report-feedback skill, issue #119). */
export const FEEDBACK_BURST_CAPACITY = 5;
export const FEEDBACK_BURST_INTERVAL_MS = 10_000;
/** Fallback wait when a `503 busy` carries no Retry-After header. */
export const FEEDBACK_BUSY_DEFAULT_DELAY_SECONDS = 5;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** Process-wide in-flight lock: one feedback POST at a time (issue #119). */
let feedbackRequestInFlight = false;

export function isFeedbackSendInFlight(): boolean {
	return feedbackRequestInFlight;
}

/** Errors are read bounded: a proxy page must not become the message. */
const MAX_ERROR_BODY_BYTES = 8_192;
const MAX_DETAIL_CHARS = 300;

/** The `FeedbackRequest` shape, with only the fields this client sends. */
export interface FeedbackRequestBody {
	type: DebugFeedbackType;
	message: string;
	reporter?: DebugFeedbackReporter;
	client?: { name?: string; version?: string };
	model?: string;
	request_id?: string;
}

/** One persisted send attempt: no content, no key, no path. */
export interface FeedbackSendRecord {
	sent_at: string;
	reporter: DebugFeedbackReporter;
	type: DebugFeedbackType;
	model: string;
	/** HTTP status when the endpoint answered; null for a transport failure. */
	status: number | null;
	ok: boolean;
}

export type FeedbackSendResult =
	| { ok: true; status: number; id: string | null; message: string | null }
	| {
			ok: false;
			status: number | null;
			code: string | null;
			retryAfterSeconds: number | null;
			entitlementRequired: boolean;
			detail: string | null;
	  };

// ── Selection and composition ─────────────────────────────────────────────

/**
 * Resolve `--report` against the report's own ids: the `turn_id` printed in
 * `turns.jsonl`, a `response_id` alias, or `last` (the newest errored turn).
 * No match returns null — the caller reports it instead of guessing.
 */
export function findFeedbackTurn(turns: readonly DebugTurn[], selector: string): DebugTurn | null {
	if (selector === "last") {
		let latest: DebugTurn | null = null;
		for (const turn of turns) {
			if (turn.error === null) continue;
			if (latest === null || turn.timestamp >= latest.timestamp) latest = turn;
		}
		return latest;
	}
	for (const turn of turns) {
		if (turn.turn_id === selector || (turn.response_id !== null && turn.response_id === selector)) return turn;
	}
	return null;
}

export interface ComposeFeedbackOptions {
	/** Defaults to `bug`, the issue's own first choice. */
	type?: DebugFeedbackType;
	/** Defaults to `agent` (D-103-02). */
	reporter?: DebugFeedbackReporter;
	/** This package's version, read by the command. */
	clientVersion: string;
}

export interface FeedbackDraft {
	body: FeedbackRequestBody;
	/** The exact body as printable JSON — what the user confirms. */
	summary: string;
}

function cap(value: string, max: number): string {
	return value.length > max ? value.slice(0, max) : value;
}

/**
 * Build the anonymous report from the turn's whitelisted evidence: model,
 * classified error, HTTP status, attempt count, duration and timestamp.
 * Content never enters the message.
 */
export function composeFeedbackDraft(turn: DebugTurn, options: ComposeFeedbackOptions): FeedbackDraft {
	const type = options.type ?? "bug";
	const reporter = options.reporter ?? "agent";
	const model = cap(turn.model, 128);
	const outcome = [`error=${turn.error ?? "none"}`];
	if (turn.error_subtype) outcome.push(`subtype=${turn.error_subtype}`);
	outcome.push(
		`status=${turn.status ?? "unavailable"}`,
		`attempts=${turn.attempt_n ?? "unavailable"}`,
		`duration_ms=${turn.model_ms}`,
	);
	const lines = [
		`Automated report from /nan-debug (${FEEDBACK_CLIENT_NAME} ${cap(options.clientVersion, 64)}).`,
		`Model: ${model}`,
		`Outcome: ${outcome.join(" · ")}`,
		`Turn: ${turn.timestamp} (session ${turn.session_id}, turn ${turn.turn})`,
	];
	if (turn.call_id !== null) lines.push(`Request id: ${cap(turn.call_id, 256)}`);
	lines.push(`Report type: ${type}. No prompt, completion, response body or file path is included.`);

	const body: FeedbackRequestBody = {
		type,
		message: cap(lines.join("\n"), 4000),
		reporter,
		client: { name: FEEDBACK_CLIENT_NAME, version: cap(options.clientVersion, 64) },
		model,
	};
	if (turn.call_id !== null) body.request_id = cap(turn.call_id, 256);

	return { body, summary: JSON.stringify(body, null, 2) };
}

// ── Transport ─────────────────────────────────────────────────────────────

export interface SendFeedbackOptions {
	apiKey: string;
	body: FeedbackRequestBody;
	/** Injected transport (tests); defaults to the global fetch. */
	fetchImpl?: typeof fetch;
	/** Resolved base URL; defaults to the shared validated NAN_BASE_URL. */
	baseUrl?: string;
	timeoutMs?: number;
	/** Injected wait for the single `503 busy` retry (tests); defaults to setTimeout. */
	sleep?: (ms: number) => Promise<void>;
}

function errorDetail(error: unknown): string {
	const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
	return cap(message, MAX_DETAIL_CHARS);
}

/** Read at most `MAX_ERROR_BODY_BYTES` bytes of a response body. */
async function readBoundedBody(response: Response): Promise<string> {
	const body = response.body;
	if (!body) return "";
	let text = "";
	let bytes = 0;
	try {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) {
				bytes += value.byteLength;
				text += decoder.decode(value, { stream: true });
			}
			if (bytes >= MAX_ERROR_BODY_BYTES) {
				await reader.cancel().catch(() => undefined);
				break;
			}
		}
		if (bytes < MAX_ERROR_BODY_BYTES) text += decoder.decode();
	} catch {
		// A body that cannot be read leaves the status/code cells alone.
	}
	return text;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
	const start = text.indexOf("{");
	const end = text.lastIndexOf("}");
	if (start === -1 || end <= start) return null;
	try {
		const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

/** Parse a Retry-After header (seconds or HTTP date) into seconds; null when absent/invalid. */
function parseRetryAfterHeader(value: string | null): number | null {
	if (value === null) return null;
	const trimmed = value.trim();
	if (trimmed === "") return null;
	if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
		const seconds = Number(trimmed);
		return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
	}
	const date = Date.parse(trimmed);
	if (!Number.isFinite(date)) return null;
	return Math.max(0, (date - Date.now()) / 1000);
}

function parseErrorBody(text: string): { code: string | null; detail: string | null } {
	const parsed = parseJsonObject(text);
	const error =
		parsed && typeof parsed.error === "object" && parsed.error !== null && !Array.isArray(parsed.error)
			? (parsed.error as Record<string, unknown>)
			: {};
	const code = typeof error.code === "string" && error.code.length > 0 ? error.code : null;
	const detail =
		typeof error.message === "string" && error.message.length > 0 ? cap(error.message, MAX_DETAIL_CHARS) : null;
	return { code, detail };
}

/** `POST /v1/feedback` with the same Bearer key the provider uses. Never throws. */
export async function sendFeedback(options: SendFeedbackOptions): Promise<FeedbackSendResult> {
	const { apiKey, body, fetchImpl = fetch, timeoutMs = FEEDBACK_TIMEOUT_MS } = options;
	const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
	let base: string;
	try {
		base = options.baseUrl ?? resolveValidatedBaseUrl();
	} catch (error) {
		return {
			ok: false,
			status: null,
			code: "invalid_base_url",
			retryAfterSeconds: null,
			entitlementRequired: false,
			detail: errorDetail(error),
		};
	}
	if (feedbackRequestInFlight) {
		return {
			ok: false,
			status: null,
			code: "in_flight",
			retryAfterSeconds: null,
			entitlementRequired: false,
			detail: "another feedback request is already in flight",
		};
	}

	feedbackRequestInFlight = true;
	const payload = JSON.stringify(body);
	try {
		for (let attempt = 0; ; attempt += 1) {
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), timeoutMs);
			const attribution = providerAttributionEnabled() ? providerAttributionHeaderValue() : undefined;
			let failure: FeedbackSendResult | null = null;
			let retryWaitMs: number | null = null;
			try {
				const response = await fetchImpl(`${base}${NAN_FEEDBACK_PATH}`, {
					method: "POST",
					headers: {
						Authorization: `Bearer ${apiKey}`,
						"Content-Type": "application/json",
						Accept: "application/json",
						...(attribution ? { [PROVIDER_ATTRIBUTION_HEADER]: attribution } : {}),
					},
					body: payload,
					signal: controller.signal,
				});

				if (!response.ok) {
					const retryAfter = parseRetryAfterHeader(response.headers.get("retry-after"));
					const { code, detail } = parseErrorBody(await readBoundedBody(response));
					failure = {
						ok: false,
						status: response.status,
						code,
						retryAfterSeconds: retryAfter !== null && retryAfter > 0 ? retryAfter : null,
						// The schema documents 403 as `entitlement_required`; the status
						// alone is enough to know it must not be retried.
						entitlementRequired: response.status === 403,
						detail,
					};
					// The contract names `503 busy`; a generic 503 with no code is
					// treated the same, while `attachments_unavailable` (and any other
					// code) is never retried.
					if (attempt === 0 && response.status === 503 && (code === "busy" || code === null)) {
						const waitSeconds = retryAfter ?? FEEDBACK_BUSY_DEFAULT_DELAY_SECONDS;
						retryWaitMs = Math.max(0, waitSeconds * 1000);
					}
				} else {
					const parsed = parseJsonObject(await readBoundedBody(response));
					return {
						ok: true,
						status: response.status,
						id: parsed && typeof parsed.id === "string" ? parsed.id : null,
						message: parsed && typeof parsed.message === "string" ? cap(parsed.message, MAX_DETAIL_CHARS) : null,
					};
				}
			} catch (error) {
				return {
					ok: false,
					status: null,
					code: "transport_error",
					retryAfterSeconds: null,
					entitlementRequired: false,
					detail: errorDetail(error),
				};
			} finally {
				clearTimeout(timer);
			}
			if (retryWaitMs !== null && attempt === 0) {
				await sleep(retryWaitMs);
				continue;
			}
			if (failure !== null) return failure;
		}
	} finally {
		feedbackRequestInFlight = false;
	}
}

/** One user-facing sentence per outcome; a 403 says plainly that it is not retried. */
export function formatFeedbackResult(result: FeedbackSendResult): string {
	if (result.ok) {
		const id = result.id !== null ? ` — report id ${result.id}` : "";
		const message = result.message ?? "Feedback accepted by NaN.";
		return `Feedback sent (HTTP ${result.status})${id}. ${message}`;
	}
	if (result.entitlementRequired) {
		return "Feedback NOT sent: NaN answered 403 entitlement_required — sending feedback needs an active paid subscription (Community, Inference, Premium, Gentle, or an active workspace slot/Space); token packs bought without a subscription do not grant access. This is not retried.";
	}
	if (result.code === "in_flight") {
		return "Feedback NOT sent: another feedback request is already in flight; send one report at a time.";
	}
	const status = result.status === null ? "no response" : `HTTP ${result.status}`;
	const code = result.code ? ` ${result.code}` : "";
	const retry = result.retryAfterSeconds !== null ? ` — wait ${result.retryAfterSeconds}s (Retry-After)` : "";
	const detail = result.detail ? ` — ${result.detail}` : "";
	return `Feedback NOT sent: ${status}${code}${retry}${detail}`;
}

// ── Local send counter ────────────────────────────────────────────────────

export interface FeedbackRateLimit {
	allowed: boolean;
	usedHour: number;
	usedDay: number;
	limitHour: number;
	limitDay: number;
	/** Milliseconds until the hourly slot frees up; 0 when not exhausted. */
	resetHourMs: number;
	/** Milliseconds until the daily slot frees up; 0 when not exhausted. */
	resetDayMs: number;
	/** Milliseconds until the burst budget allows the next send; 0 when ready. */
	burstWaitMs: number;
	/** Whether another feedback request is already in flight in this process. */
	inFlight: boolean;
}

/**
 * Burst contract (issue #119, community skill): one every 10 s after five
 * consecutive sends. The wait is anchored to the MOST RECENT send (external
 * verify A1, 2026-12-19): if the trailing run of sends fewer than 10 s apart
 * is at the capacity of 5, the next send waits until 10 s have passed since
 * the latest send — not a refill rate measured from the first one. Only the
 * TRAILING run counts, so a slow history (sends 10 s or more apart) never
 * arms the wait. Records are keyed per agent dir (conservative because NaN
 * counts per key across clients).
 */
export function feedbackBurstWaitMs(records: readonly FeedbackSendRecord[], now: Date = new Date()): number {
	const nowMs = now.getTime();
	// The burst counts CONSECUTIVE sends fewer than 10 s apart, walking from the
	// newest; any gap of a full interval closes the run, so a slow history never
	// arms it. Times are sorted newest-first first, because the sidecar order is
	// not guaranteed (append order is newest-first, tests build both).
	const times = records
		.map((entry) => Date.parse(entry.sent_at))
		.filter((ms) => Number.isFinite(ms) && ms <= nowMs)
		.sort((a, b) => b - a);
	if (times.length < FEEDBACK_BURST_CAPACITY) return 0;
	let run = 1;
	for (let index = 1; index < times.length; index += 1) {
		// A gap of a full interval closes the run; only the trailing run counts.
		if (times[index - 1]! - times[index]! >= FEEDBACK_BURST_INTERVAL_MS) break;
		run += 1;
	}
	if (run < FEEDBACK_BURST_CAPACITY) return 0;
	return Math.max(0, times[0]! + FEEDBACK_BURST_INTERVAL_MS - nowMs);
}

export function defaultFeedbackSendPath(): string {
	return join(getAgentDir(), NAN_FEEDBACK_FILE);
}

/** Read the counter, tolerating a missing file and malformed lines. */
export function readFeedbackSends(filePath?: string): FeedbackSendRecord[] {
	const records: FeedbackSendRecord[] = [];
	try {
		const path = filePath ?? defaultFeedbackSendPath();
		if (!existsSync(path)) return records;
		for (const line of readFileSync(path, "utf8").split("\n")) {
			if (line.trim().length === 0) continue;
			try {
				const entry = JSON.parse(line) as Partial<FeedbackSendRecord>;
				if (
					typeof entry.sent_at === "string" &&
					(entry.reporter === "human" || entry.reporter === "agent") &&
					typeof entry.type === "string" &&
					typeof entry.model === "string" &&
					(entry.status === null || typeof entry.status === "number") &&
					typeof entry.ok === "boolean"
				) {
					records.push(entry as FeedbackSendRecord);
				}
			} catch {
				// A corrupted line must not widen the budget.
			}
		}
	} catch {
		// Unreadable counter = no local evidence, never a crash.
	}
	return records;
}

/**
 * Append one record through the shared bounded writer. Best-effort: a broken
 * disk warns once and never breaks the send.
 */
export function recordFeedbackSend(record: FeedbackSendRecord, filePath?: string): void {
	createBoundedJsonlSink({
		resolvePath: () => filePath ?? defaultFeedbackSendPath(),
		maxLines: NAN_FEEDBACK_MAX_LINES,
		warn: (error) =>
			console.warn(
				`[pi-nan-provider] could not persist the feedback send counter (${error instanceof Error ? error.message : String(error)}).`,
			),
	}).record(record);
}

/**
 * Count this reporter's sends inside the documented windows (rolling 60 min and
 * rolling 24 h). NaN's own accounting is per key across clients; this guard is
 * per agent dir, so it is conservative, not a replica.
 */
export function feedbackRateLimit(
	records: readonly FeedbackSendRecord[],
	reporter: DebugFeedbackReporter,
	now: Date = new Date(),
): FeedbackRateLimit {
	const { perHour, perDay } = FEEDBACK_LIMITS[reporter];
	const nowMs = now.getTime();
	let usedHour = 0;
	let usedDay = 0;
	let oldestHour = Number.POSITIVE_INFINITY;
	let oldestDay = Number.POSITIVE_INFINITY;

	for (const record of records) {
		if (record.reporter !== reporter) continue;
		const sentAt = Date.parse(record.sent_at);
		if (!Number.isFinite(sentAt)) continue;
		const age = nowMs - sentAt;
		if (age < 0) continue;
		if (age < DAY_MS) {
			usedDay += 1;
			if (sentAt < oldestDay) oldestDay = sentAt;
			if (age < HOUR_MS) {
				usedHour += 1;
				if (sentAt < oldestHour) oldestHour = sentAt;
			}
		}
	}

	const burstWaitMs = feedbackBurstWaitMs(records, now);
	const inFlight = feedbackRequestInFlight;
	return {
		allowed: usedHour < perHour && usedDay < perDay && burstWaitMs === 0 && !inFlight,
		usedHour,
		usedDay,
		limitHour: perHour,
		limitDay: perDay,
		resetHourMs: usedHour >= perHour && Number.isFinite(oldestHour) ? Math.max(0, oldestHour + HOUR_MS - nowMs) : 0,
		resetDayMs: usedDay >= perDay && Number.isFinite(oldestDay) ? Math.max(0, oldestDay + DAY_MS - nowMs) : 0,
		burstWaitMs,
		inFlight,
	};
}

function formatWait(ms: number): string {
	if (ms <= 0) return "now";
	const minutes = Math.ceil(ms / 60_000);
	return minutes >= 60 ? `${Math.ceil(minutes / 60)} h` : `${minutes} min`;
}

/** Human sentence for a blocked local feedback send; null when the send is allowed. */
export function feedbackLimitBlockMessage(limit: FeedbackRateLimit, reporter: DebugFeedbackReporter): string | null {
	if (limit.allowed) return null;
	if (limit.inFlight) {
		return "Feedback NOT sent: another feedback request is already in flight; send one report at a time.";
	}
	if (limit.burstWaitMs > 0) {
		return `Feedback NOT sent: local send limit reached (burst spacing) — after ${FEEDBACK_BURST_CAPACITY} consecutive sends wait ${Math.ceil(limit.burstWaitMs / 1000)}s before the next.`;
	}
	const wait = limit.resetHourMs > 0 ? limit.resetHourMs : limit.resetDayMs;
	return `Feedback NOT sent: local send limit reached for reporter "${reporter}" (${limit.usedHour}/${limit.limitHour} in the last hour, ${limit.usedDay}/${limit.limitDay} in the last 24 h; retry in ${formatWait(wait)}). This guard counts this agent dir only.`;
}
