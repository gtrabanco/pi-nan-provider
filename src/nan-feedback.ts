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
 *     failures come back as data — never a thrown exception, never a retry.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { PROVIDER_ATTRIBUTION_HEADER, providerAttributionEnabled, providerAttributionHeaderValue } from "./attribution.ts";
import { resolveValidatedBaseUrl } from "./base-url.ts";
import { createBoundedJsonlSink } from "./jsonl-sink.ts";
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

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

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
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}

/** `POST /v1/feedback` with the same Bearer key the provider uses. Never throws. */
export async function sendFeedback(options: SendFeedbackOptions): Promise<FeedbackSendResult> {
	const { apiKey, body, fetchImpl = fetch, timeoutMs = FEEDBACK_TIMEOUT_MS } = options;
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

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	const attribution = providerAttributionEnabled() ? providerAttributionHeaderValue() : undefined;
	try {
		const response = await fetchImpl(`${base}${NAN_FEEDBACK_PATH}`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json",
				Accept: "application/json",
				...(attribution ? { [PROVIDER_ATTRIBUTION_HEADER]: attribution } : {}),
			},
			body: JSON.stringify(body),
			signal: controller.signal,
		});

		if (!response.ok) {
			const retryAfter = Number(response.headers.get("retry-after"));
			const parsed = parseJsonObject(await readBoundedBody(response));
			const error = parsed && typeof parsed.error === "object" && parsed.error !== null && !Array.isArray(parsed.error)
				? (parsed.error as Record<string, unknown>)
				: {};
			const code = typeof error.code === "string" && error.code.length > 0 ? error.code : null;
			const detail = typeof error.message === "string" && error.message.length > 0 ? cap(error.message, MAX_DETAIL_CHARS) : null;
			return {
				ok: false,
				status: response.status,
				code,
				retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
				// The schema documents 403 as `entitlement_required`; the status
				// alone is enough to know it must not be retried.
				entitlementRequired: response.status === 403,
				detail,
			};
		}

		const parsed = parseJsonObject(await readBoundedBody(response));
		return {
			ok: true,
			status: response.status,
			id: parsed && typeof parsed.id === "string" ? parsed.id : null,
			message: parsed && typeof parsed.message === "string" ? cap(parsed.message, MAX_DETAIL_CHARS) : null,
		};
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
}

/** One user-facing sentence per outcome; a 403 says plainly that it is not retried. */
export function formatFeedbackResult(result: FeedbackSendResult): string {
	if (result.ok) {
		const id = result.id !== null ? ` — report id ${result.id}` : "";
		const message = result.message ?? "Feedback accepted by NaN.";
		return `Feedback sent (HTTP ${result.status})${id}. ${message}`;
	}
	if (result.entitlementRequired) {
		return "Feedback NOT sent: NaN answered 403 entitlement_required — sending feedback needs an active paid subscription (Community, Inference, Premium, Gentle, or an active workspace slot/Space). This is not retried.";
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

	return {
		allowed: usedHour < perHour && usedDay < perDay,
		usedHour,
		usedDay,
		limitHour: perHour,
		limitDay: perDay,
		resetHourMs: usedHour >= perHour && Number.isFinite(oldestHour) ? Math.max(0, oldestHour + HOUR_MS - nowMs) : 0,
		resetDayMs: usedDay >= perDay && Number.isFinite(oldestDay) ? Math.max(0, oldestDay + DAY_MS - nowMs) : 0,
	};
}
