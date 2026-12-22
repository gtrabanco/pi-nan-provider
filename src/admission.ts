/**
 * In-process admission layer for NaN's per-minute 429 burst (issue #123).
 *
 * Contract "postpone, never hide":
 *   - admission only delays before a POST; it never retries, never rewrites a
 *     429 and never hides an outcome. A 429 that still arrives reaches the
 *     caller with the complete issue #49 attempt evidence;
 *   - one exact 60 s sliding window per hashed API-key fingerprint;
 *   - shadow phase (default, zero behaviour change): every POST joins the
 *     window, no wait occurs, the bounded `nan-admission-shadow.jsonl` sidecar
 *     records `would_wait_ms` and the throttle/quota classification of every
 *     real 429 so the threshold and `x-should-retry` criterion can be measured;
 *   - enforce phase (opt-in): bounded FIFO wait up to `NAN_ADMISSION_MAX_WAIT_MS`
 *     and `NAN_ADMISSION_MAX_QUEUED`; a wait beyond budget fails before the
 *     request with `admission_wait_exceeded` (never a fake gateway 429); a real
 *     throttle 429's `Retry-After` feeds the window as measured feedback;
 *   - `admission_wait_ms` is handed to the #49 attempt tap through a per-stream
 *     symbol state so every wait has evidence;
 *   - only models registered by this provider are touched; credentials are
 *     fingerprinted (SHA-256 prefix), never stored or logged;
 *   - invalid configuration fails loudly naming the variable and value; `off`
 *     is an explicit no-op.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ProviderStreams } from "@earendil-works/pi-ai";
import { createBoundedJsonlSink } from "./jsonl-sink.ts";
import { readAdmissionModeSetting } from "./nan-state.ts";
import { isObject } from "./value-utils.ts";

// ── configuration ─────────────────────────────────────────────────────────

export const NAN_ADMISSION_MODE_ENV = "NAN_ADMISSION_MODE";
export const NAN_ADMISSION_RPM_ENV = "NAN_ADMISSION_RPM";
export const NAN_ADMISSION_MAX_WAIT_MS_ENV = "NAN_ADMISSION_MAX_WAIT_MS";
export const NAN_ADMISSION_MAX_QUEUED_ENV = "NAN_ADMISSION_MAX_QUEUED";

export const ADMISSION_MODES = ["off", "shadow", "enforce"] as const;
export type AdmissionMode = (typeof ADMISSION_MODES)[number];

/** Recommended shadow default from issue #123 (D-123-01). */
export const DEFAULT_ADMISSION_MODE: AdmissionMode = "shadow";
export const DEFAULT_ADMISSION_RPM = 60;
export const DEFAULT_ADMISSION_MAX_WAIT_MS = 30_000;
export const DEFAULT_ADMISSION_MAX_QUEUED = 32;

/** Exact sliding window length: the previous 60 s. */
export const ADMISSION_WINDOW_MS = 60_000;

/** Retry-After above this is treated as a quota/account horizon, not a burst. */
export const QUOTA_RETRY_AFTER_SECONDS = 300;

export interface AdmissionConfig {
	mode: AdmissionMode;
	rpm: number;
	maxWaitMs: number;
	maxQueued: number;
}

export class AdmissionConfigError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AdmissionConfigError";
	}
}

function parseMode(raw: string, source: string): AdmissionMode {
	const value = raw.trim().toLowerCase();
	if ((ADMISSION_MODES as readonly string[]).includes(value)) return value as AdmissionMode;
	throw new AdmissionConfigError(
		`NAN_ADMISSION_MODE must be one of ${ADMISSION_MODES.join(" | ")}; got "${raw}" from ${source}`,
	);
}

function parsePositiveInt(name: string, raw: string): number {
	const value = raw.trim();
	if (!/^\d+$/.test(value)) {
		throw new AdmissionConfigError(`${name} must be a positive integer; got "${raw}"`);
	}
	const parsed = Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < 1) {
		throw new AdmissionConfigError(`${name} must be a positive integer; got "${raw}"`);
	}
	return parsed;
}

function parseNonNegativeInt(name: string, raw: string): number {
	const value = raw.trim();
	if (!/^\d+$/.test(value)) {
		throw new AdmissionConfigError(`${name} must be a non-negative integer; got "${raw}"`);
	}
	const parsed = Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < 0) {
		throw new AdmissionConfigError(`${name} must be a non-negative integer; got "${raw}"`);
	}
	return parsed;
}

function envValue(env: Record<string, string | undefined>, name: string): string | undefined {
	const raw = env[name];
	if (typeof raw !== "string" || raw.trim() === "") return undefined;
	return raw;
}

/**
 * Resolve admission configuration: explicit env → persisted `admissionMode` →
 * defaults. Invalid values throw loudly before a request is spent.
 */
export function resolveAdmissionConfig(
	env: Record<string, string | undefined> = process.env,
	persistedMode: string | undefined = readAdmissionModeSetting(),
): AdmissionConfig {
	const envMode = envValue(env, NAN_ADMISSION_MODE_ENV);
	const mode =
		envMode !== undefined
			? parseMode(envMode, NAN_ADMISSION_MODE_ENV)
			: persistedMode !== undefined && persistedMode.trim() !== ""
				? parseMode(persistedMode, "persisted admissionMode")
				: DEFAULT_ADMISSION_MODE;

	const rpmRaw = envValue(env, NAN_ADMISSION_RPM_ENV);
	const waitRaw = envValue(env, NAN_ADMISSION_MAX_WAIT_MS_ENV);
	const queuedRaw = envValue(env, NAN_ADMISSION_MAX_QUEUED_ENV);

	return {
		mode,
		rpm: rpmRaw === undefined ? DEFAULT_ADMISSION_RPM : parsePositiveInt(NAN_ADMISSION_RPM_ENV, rpmRaw),
		maxWaitMs:
			waitRaw === undefined
				? DEFAULT_ADMISSION_MAX_WAIT_MS
				: parseNonNegativeInt(NAN_ADMISSION_MAX_WAIT_MS_ENV, waitRaw),
		maxQueued:
			queuedRaw === undefined
				? DEFAULT_ADMISSION_MAX_QUEUED
				: parsePositiveInt(NAN_ADMISSION_MAX_QUEUED_ENV, queuedRaw),
	};
}

// ── key fingerprint ───────────────────────────────────────────────────────

/** Stable SHA-256 prefix of an API key; the raw credential is never stored. */
export function fingerprintApiKey(apiKey: string | null | undefined): string {
	if (typeof apiKey !== "string" || apiKey.trim() === "") return "unkeyed";
	return `key_${createHash("sha256").update(apiKey).digest("hex").slice(0, 16)}`;
}

function extractApiKey(streamOptions: unknown): string | undefined {
	if (!isObject(streamOptions)) return undefined;
	if (typeof streamOptions.apiKey === "string" && streamOptions.apiKey.trim() !== "") return streamOptions.apiKey;
	const headers = streamOptions.headers;
	if (!isObject(headers)) return undefined;
	for (const [name, raw] of Object.entries(headers)) {
		if (name.toLowerCase() !== "authorization" || typeof raw !== "string") continue;
		const value = raw.trim();
		if (value === "") continue;
		return value.replace(/^Bearer\s+/i, "");
	}
	return undefined;
}

// ── 429 classification ────────────────────────────────────────────────────

export type Admission429Classification = "throttle" | "quota";

export interface Admission429Input {
	headers?: unknown;
	bodyText?: string | null;
	errorType?: string | null;
	errorCode?: string | null;
	message?: string | null;
}

export interface Admission429Decision {
	classification: Admission429Classification;
	uncertain: boolean;
	reason: string;
	retryAfterSeconds: number | null;
	xShouldRetry: string | null;
}

function headerLookup(headers: unknown): (name: string) => string | null {
	if (typeof Headers !== "undefined" && headers instanceof Headers) {
		return (name) => headers.get(name);
	}
	const map = new Map<string, string>();
	if (isObject(headers)) {
		for (const [key, value] of Object.entries(headers)) {
			if (typeof value === "string") map.set(key.toLowerCase(), value);
		}
	} else if (Array.isArray(headers)) {
		for (const entry of headers) {
			if (Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "string") {
				map.set(entry[0].toLowerCase(), entry[1]);
			}
		}
	}
	return (name) => map.get(name.toLowerCase()) ?? null;
}

function parseRetryAfterSeconds(headers: (name: string) => string | null, nowMs: number): number | null {
	const msHeader = headers("retry-after-ms");
	if (msHeader !== null) {
		const parsed = Number.parseFloat(msHeader);
		if (Number.isFinite(parsed) && parsed >= 0) return parsed / 1000;
	}
	const raw = headers("retry-after");
	if (raw === null) return null;
	const seconds = Number.parseFloat(raw);
	if (Number.isFinite(seconds) && seconds >= 0) return seconds;
	const dateMs = Date.parse(raw);
	if (Number.isFinite(dateMs)) return Math.max(0, (dateMs - nowMs) / 1000);
	return null;
}

function extractErrorFields(input: Admission429Input): {
	message: string | null;
	type: string | null;
	code: string | null;
} {
	let message = typeof input.message === "string" && input.message.length > 0 ? input.message : null;
	let type = typeof input.errorType === "string" && input.errorType.length > 0 ? input.errorType : null;
	let code = typeof input.errorCode === "string" && input.errorCode.length > 0 ? input.errorCode : null;
	const body = typeof input.bodyText === "string" ? input.bodyText : "";
	if (body.length > 0) {
		const start = body.indexOf("{");
		const end = body.lastIndexOf("}");
		if (start !== -1 && end > start) {
			try {
				const parsed = JSON.parse(body.slice(start, end + 1)) as unknown;
				if (isObject(parsed)) {
					const error = isObject(parsed.error) ? parsed.error : parsed;
					if (message === null && typeof error.message === "string" && error.message.length > 0) {
						message = error.message;
					}
					if (type === null && typeof error.type === "string" && error.type.length > 0) type = error.type;
					if (code === null && typeof error.code === "string" && error.code.length > 0) code = error.code;
				}
			} catch {
				// Not JSON: the raw body is the message.
			}
		}
		if (message === null && body.trim().length > 0) message = body.trim();
	}
	return { message, type, code };
}

const QUOTA_TEXT_PATTERN =
	/insufficient[_\s-]?quota|\bquota\b|exceeded (?:your )?quota|out of budget|billing|credits? (?:exhausted|depleted|insufficient|exceeded|limit)|monthly (?:usage )?limit|subscription|plan limit|usage limit|allowance|agotad|cuota|cr[eé]dito|saldo/i;
const THROTTLE_TEXT_PATTERN =
	/rate[_\s-]?limit|too many requests|throttl|retry (?:after|in|shortly)|try again|per minute|requests per minute|\brpm\b|slow down/i;

function hasRateLimitHeader(headers: unknown): boolean {
	const keys = (() => {
		if (typeof Headers !== "undefined" && headers instanceof Headers) return [...headers.keys()];
		if (isObject(headers)) return Object.keys(headers);
		if (Array.isArray(headers)) {
			return headers
				.filter((entry): entry is [string, string] => Array.isArray(entry) && typeof entry[0] === "string")
				.map((entry) => entry[0]);
		}
		return [];
	})();
	return keys.some((key) => {
		const lower = key.toLowerCase();
		return (
			lower.startsWith("rate_limit-") ||
			lower.startsWith("ratelimit-") ||
			lower.startsWith("x-ratelimit-") ||
			lower.startsWith("x-rate-limit-")
		);
	});
}

function hasQuotaHeaderSignal(headers: (name: string) => string | null, headersRaw: unknown): boolean {
	const keys = (() => {
		if (typeof Headers !== "undefined" && headersRaw instanceof Headers) return [...headersRaw.keys()];
		if (isObject(headersRaw)) return Object.keys(headersRaw);
		if (Array.isArray(headersRaw)) {
			return headersRaw
				.filter((entry): entry is [string, string] => Array.isArray(entry) && typeof entry[0] === "string")
				.map((entry) => entry[0]);
		}
		return [];
	})();
	return keys.some((key) => {
		const lower = key.toLowerCase();
		if (!/(quota|credit|billing|monthly)/.test(lower)) return false;
		const value = headers(key);
		return value !== null && /0|exhaust|exceed|limit|none|empty/i.test(value);
	});
}

/**
 * Deterministic throttle vs quota classification from headers and gateway
 * text. Explicit quota evidence wins; explicit throttle evidence is certain;
 * anything unclassifiable defaults to throttle with `uncertain: true` (the
 * issue #123 shadow default).
 */
export function classifyAdmission429(input: Admission429Input, nowMs = Date.now()): Admission429Decision {
	const lookup = headerLookup(input.headers);
	const retryAfterSeconds = parseRetryAfterSeconds(lookup, nowMs);
	const xShouldRetry = lookup("x-should-retry");
	const fields = extractErrorFields(input);
	const combined = [fields.message, fields.type, fields.code, input.bodyText]
		.filter((part): part is string => typeof part === "string" && part.length > 0)
		.join("\n");

	if (QUOTA_TEXT_PATTERN.test(combined) || hasQuotaHeaderSignal(lookup, input.headers)) {
		return { classification: "quota", uncertain: false, reason: "quota-signal", retryAfterSeconds, xShouldRetry };
	}
	if (retryAfterSeconds !== null && retryAfterSeconds > QUOTA_RETRY_AFTER_SECONDS) {
		return { classification: "quota", uncertain: false, reason: "retry-after-long", retryAfterSeconds, xShouldRetry };
	}
	if (THROTTLE_TEXT_PATTERN.test(combined)) {
		return { classification: "throttle", uncertain: false, reason: "throttle-text", retryAfterSeconds, xShouldRetry };
	}
	if (retryAfterSeconds !== null) {
		return { classification: "throttle", uncertain: false, reason: "retry-after", retryAfterSeconds, xShouldRetry };
	}
	if (hasRateLimitHeader(input.headers)) {
		return {
			classification: "throttle",
			uncertain: false,
			reason: "rate-limit-headers",
			retryAfterSeconds,
			xShouldRetry,
		};
	}
	return {
		classification: "throttle",
		uncertain: true,
		reason: "unclassified-throttle-default",
		retryAfterSeconds,
		xShouldRetry,
	};
}

// ── shadow sidecar ────────────────────────────────────────────────────────

export const ADMISSION_SHADOW_FILE = "nan-admission-shadow.jsonl";
export const ADMISSION_SHADOW_MAX_LINES = 50_000;

export interface AdmissionPostRecord {
	kind: "post";
	at: string;
	mode: AdmissionMode;
	model: string;
	key_fingerprint: string;
	window_posts: number;
	rpm_limit: number;
	would_wait_ms: number;
	waited_ms: number;
	decision: "admit" | "would_wait" | "waited" | "wait_exceeded" | "queue_full";
	error?: string;
}

export interface AdmissionRateLimitRecord {
	kind: "rate_limit";
	at: string;
	mode: AdmissionMode;
	model: string;
	key_fingerprint: string;
	status: 429;
	classification: Admission429Classification;
	uncertain: boolean;
	reason: string;
	retry_after_s: number | null;
	x_should_retry: string | null;
	no_wait_correct: boolean;
	message: string | null;
}

export type AdmissionShadowRecord = AdmissionPostRecord | AdmissionRateLimitRecord;

export interface AdmissionSink {
	record(entry: AdmissionShadowRecord): void;
}

export function defaultAdmissionShadowPath(): string {
	return join(getAgentDir(), ADMISSION_SHADOW_FILE);
}

/** Bounded best-effort shadow sidecar (reuses the issue #77 writer). */
export function createAdmissionShadowFileSink(filePath?: string, options: { maxLines?: number } = {}): AdmissionSink {
	return createBoundedJsonlSink({
		resolvePath: () => filePath ?? defaultAdmissionShadowPath(),
		maxLines: options.maxLines ?? ADMISSION_SHADOW_MAX_LINES,
		warn: (error) =>
			console.warn(
				`[pi-nan-provider] could not persist admission shadow evidence (${error instanceof Error ? error.message : String(error)}); streams continue.`,
			),
	});
}

/** Read the shadow sidecar; malformed/incomplete lines are skipped. */
export function readAdmissionShadow(filePath?: string): AdmissionShadowRecord[] {
	const rows: AdmissionShadowRecord[] = [];
	try {
		const path = filePath ?? defaultAdmissionShadowPath();
		if (!existsSync(path)) return rows;
		for (const line of readFileSync(path, "utf8").split("\n")) {
			if (line.trim().length === 0) continue;
			try {
				const entry = JSON.parse(line) as unknown;
				if (!isObject(entry)) continue;
				if (entry.kind === "post" && typeof entry.decision === "string" && typeof entry.key_fingerprint === "string") {
					rows.push(entry as unknown as AdmissionPostRecord);
				} else if (
					entry.kind === "rate_limit" &&
					typeof entry.classification === "string" &&
					typeof entry.key_fingerprint === "string"
				) {
					rows.push(entry as unknown as AdmissionRateLimitRecord);
				}
			} catch {
				// Corrupted line: evidence is best-effort.
			}
		}
	} catch {
		// Unreadable sidecar = no evidence, never a crash.
	}
	return rows;
}

// ── sliding window + bounded FIFO gate ────────────────────────────────────

/**
 * Wait-expiry refusal token. Deliberately free of any word pi-ai's
 * `RETRYABLE_PROVIDER_ERROR_PATTERN` matches by ACCIDENT (no bare `timeout`, no
 * status code): retryability is carried by the message's explicit invitation
 * (D-123-10), so the pattern can never match something nobody decided.
 */
export const ADMISSION_WAIT_EXCEEDED_CODE = "admission_wait_exceeded";
export const ADMISSION_QUEUE_FULL_CODE = "admission_queue_full";

export class AdmissionWaitError extends Error {
	readonly code: typeof ADMISSION_WAIT_EXCEEDED_CODE | typeof ADMISSION_QUEUE_FULL_CODE;
	readonly waitedMs: number;
	readonly wouldWaitMs: number;
	constructor(
		code: typeof ADMISSION_WAIT_EXCEEDED_CODE | typeof ADMISSION_QUEUE_FULL_CODE,
		message: string,
		waitedMs = 0,
		wouldWaitMs = 0,
	) {
		super(message);
		this.name = "AdmissionWaitError";
		this.code = code;
		this.waitedMs = waitedMs;
		this.wouldWaitMs = wouldWaitMs;
	}
}

export interface AdmissionAttemptState {
	admissionWaitMs: number;
}

/** Per-stream state shared with the #49 HTTP attempt tap. */
export const ADMISSION_ATTEMPT_STATE = Symbol.for("pi-nan-provider.admission-attempt-state");

interface PendingWaiter {
	arrival: number;
	deadline: number;
	maxWaitMs: number;
	initialWouldWait: number;
	model: string;
	rpm: number;
	now: () => number;
	sleep: (ms: number) => Promise<void>;
	resolve: (outcome: AdmissionOutcome) => void;
	reject: (error: unknown) => void;
}

interface KeyGate {
	timestamps: number[];
	blockedUntil: number;
	waiters: PendingWaiter[];
	draining: boolean;
}

const gates = new Map<string, KeyGate>();
let queuedTotal = 0;

/** Test seam: clear the process-wide windows and queues. */
export function resetAdmissionState(): void {
	gates.clear();
	queuedTotal = 0;
}

function gateFor(fingerprint: string): KeyGate {
	let gate = gates.get(fingerprint);
	if (!gate) {
		gate = { timestamps: [], blockedUntil: 0, waiters: [], draining: false };
		gates.set(fingerprint, gate);
	}
	return gate;
}

function pruneWindow(gate: KeyGate, nowMs: number): void {
	while (gate.timestamps.length > 0 && gate.timestamps[0]! <= nowMs - ADMISSION_WINDOW_MS) {
		gate.timestamps.shift();
	}
}

function wouldWaitMs(gate: KeyGate, nowMs: number, rpm: number): number {
	let wait = 0;
	if (gate.timestamps.length >= rpm) {
		wait = Math.max(wait, gate.timestamps[0]! + ADMISSION_WINDOW_MS - nowMs);
	}
	if (gate.blockedUntil > nowMs) wait = Math.max(wait, gate.blockedUntil - nowMs);
	return Math.max(0, wait);
}

export interface AdmissionOutcome {
	waitedMs: number;
	wouldWaitMs: number;
	decision: "admit" | "would_wait" | "waited";
	windowPosts: number;
}

function waitExceededMessage(model: string, maxWaitMs: number, waitedMs: number): string {
	// D-123-10: the refusal is time-based (the 60 s window drains), so the turn is
	// retried BY DECISION — pi's retry loop and any manual retry both re-enter the
	// window, and admission re-checks it before spending anything. The invitation
	// sentence is what pi-ai's retry pattern reads; the token carries none of its
	// words, so retryability can never come from an accidental substring again.
	return (
		`${ADMISSION_WAIT_EXCEEDED_CODE}: the request was not sent because the admission wait exceeded its ${maxWaitMs}ms budget ` +
		`(model ${model}; waited ${waitedMs}ms; local admission guard, no provider request was made). ` +
		`This is a time-based refusal and no request was spent: you can retry your request once the 60 s window drains; the guard re-checks it before sending.`
	);
}

function queueFullMessage(model: string, maxQueued: number): string {
	return (
		`${ADMISSION_QUEUE_FULL_CODE}: the request was not sent because the admission queue is full ` +
		`(${maxQueued} waiting; model ${model}; local admission guard, no provider request was made).`
	);
}

async function drainGate(gate: KeyGate): Promise<void> {
	if (gate.draining) return;
	gate.draining = true;
	try {
		while (gate.waiters.length > 0) {
			const waiter = gate.waiters[0]!;
			const nowMs = waiter.now();
			pruneWindow(gate, nowMs);
			const wait = wouldWaitMs(gate, nowMs, waiter.rpm);
			if (wait <= 0) {
				gate.waiters.shift();
				queuedTotal -= 1;
				const windowPosts = gate.timestamps.length;
				gate.timestamps.push(nowMs);
				const waited = Math.max(0, nowMs - waiter.arrival);
				waiter.resolve({
					waitedMs: waited,
					wouldWaitMs: waiter.initialWouldWait,
					decision: waited > 0 ? "waited" : "admit",
					windowPosts,
				});
				continue;
			}
			if (nowMs + wait > waiter.deadline) {
				gate.waiters.shift();
				queuedTotal -= 1;
				const waited = Math.max(0, nowMs - waiter.arrival);
				waiter.reject(
					new AdmissionWaitError(
						ADMISSION_WAIT_EXCEEDED_CODE,
						waitExceededMessage(waiter.model, waiter.maxWaitMs, waited),
						waited,
						waiter.initialWouldWait,
					),
				);
				continue;
			}
			await waiter.sleep(wait);
		}
	} finally {
		gate.draining = false;
	}
}

interface AcquireOptions {
	fingerprint: string;
	model: string;
	config: AdmissionConfig;
	now: () => number;
	sleep: (ms: number) => Promise<void>;
}

async function acquireAdmission(options: AcquireOptions): Promise<AdmissionOutcome> {
	const { fingerprint, model, config, now, sleep } = options;
	const nowMs = now();
	const gate = gateFor(fingerprint);
	pruneWindow(gate, nowMs);
	const windowPosts = gate.timestamps.length;

	if (config.mode === "shadow") {
		const wait = wouldWaitMs(gate, nowMs, config.rpm);
		gate.timestamps.push(nowMs);
		return {
			waitedMs: 0,
			wouldWaitMs: wait,
			decision: wait > 0 ? "would_wait" : "admit",
			windowPosts,
		};
	}

	// Enforce: immediate admission only when nobody is queued (FIFO).
	if (gate.waiters.length === 0) {
		const wait = wouldWaitMs(gate, nowMs, config.rpm);
		if (wait <= 0) {
			gate.timestamps.push(nowMs);
			return { waitedMs: 0, wouldWaitMs: 0, decision: "admit", windowPosts };
		}
		if (wait > config.maxWaitMs) {
			throw new AdmissionWaitError(
				ADMISSION_WAIT_EXCEEDED_CODE,
				waitExceededMessage(model, config.maxWaitMs, 0),
				0,
				wait,
			);
		}
	}

	const initialWait = wouldWaitMs(gate, nowMs, config.rpm);
	if (queuedTotal >= config.maxQueued) {
		throw new AdmissionWaitError(ADMISSION_QUEUE_FULL_CODE, queueFullMessage(model, config.maxQueued), 0, initialWait);
	}

	queuedTotal += 1;
	return new Promise<AdmissionOutcome>((resolve, reject) => {
		gate.waiters.push({
			arrival: nowMs,
			deadline: nowMs + config.maxWaitMs,
			maxWaitMs: config.maxWaitMs,
			initialWouldWait: initialWait,
			model,
			rpm: config.rpm,
			now,
			sleep,
			resolve,
			reject,
		});
		void drainGate(gate);
	});
}

// ── fetch wrapper ─────────────────────────────────────────────────────────

async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string | null> {
	const body = response.clone().body;
	if (!body) return null;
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
			if (bytes >= maxBytes) {
				await reader.cancel().catch(() => undefined);
				break;
			}
		}
		if (bytes < maxBytes) text += decoder.decode();
		return text;
	} catch {
		return null;
	}
}

function capText(text: string | null, maxChars = 300): string | null {
	if (text === null) return null;
	const clean = text.replace(/\s+/g, " ").trim();
	if (clean.length <= maxChars) return clean.length > 0 ? clean : null;
	return `${clean.slice(0, maxChars - 1)}…`;
}

function attemptStateOf(options: unknown): AdmissionAttemptState | undefined {
	if (!isObject(options)) return undefined;
	const state = (options as unknown as Record<PropertyKey, unknown>)[ADMISSION_ATTEMPT_STATE];
	if (!isObject(state) || typeof state.admissionWaitMs !== "number") return undefined;
	return state as unknown as AdmissionAttemptState;
}

export interface AdmissionLayerOptions {
	/** Provider id this wrapper scopes to; defaults to "nan". */
	providerId?: string;
	/** Explicit config (tests); when omitted the env/persisted config is resolved per POST. */
	config?: AdmissionConfig;
	/** Shadow sidecar sink; defaults to the agent-dir bounded file. */
	sink?: AdmissionSink;
	/** Injectable clock (tests); defaults to Date.now. */
	now?: () => number;
	/** Injectable sleep (tests); defaults to setTimeout. */
	sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

const DEFAULT_ADMISSION_SINK = createAdmissionShadowFileSink();

/**
 * Wrap an api so every POST passes through the admission window/queue before
 * the underlying fetch runs. Only models from `providerId` are affected;
 * every other model passes through untouched.
 */
export function withAdmissionLayer(api: ProviderStreams, options: AdmissionLayerOptions = {}): ProviderStreams {
	const providerId = options.providerId ?? "nan";
	const sink = options.sink ?? DEFAULT_ADMISSION_SINK;
	const now = options.now ?? (() => Date.now());
	const sleep = options.sleep ?? defaultSleep;

	const observedCall = <T extends object | undefined>(
		call: (model: unknown, context: unknown, streamOptions: T) => ReturnType<ProviderStreams["stream"]>,
		model: unknown,
		context: unknown,
		streamOptions: T,
	): ReturnType<ProviderStreams["stream"]> => {
		const modelProvider = isObject(model) && typeof model.provider === "string" ? model.provider : undefined;
		if (modelProvider !== undefined && modelProvider.length > 0 && modelProvider !== providerId) {
			return call(model, context, streamOptions);
		}
		const modelId = isObject(model) && typeof model.id === "string" && model.id.length > 0 ? model.id : "unknown";
		const apiKey = extractApiKey(streamOptions);
		const fingerprint = fingerprintApiKey(apiKey);
		const opts = { ...((streamOptions ?? {}) as Record<string, unknown>) };
		const baseFetch = (opts.fetch as typeof fetch | undefined) ?? globalThis.fetch;
		const state = attemptStateOf(streamOptions);

		const gatedFetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
			if (state) state.admissionWaitMs = 0;
			const config = options.config ?? resolveAdmissionConfig();
			if (config.mode === "off") return baseFetch(input, init);

			let outcome: AdmissionOutcome;
			try {
				outcome = await acquireAdmission({ fingerprint, model: modelId, config, now, sleep });
			} catch (error) {
				if (error instanceof AdmissionWaitError) {
					const decision = error.code === ADMISSION_WAIT_EXCEEDED_CODE ? "wait_exceeded" : "queue_full";
					try {
						const gate = gateFor(fingerprint);
						pruneWindow(gate, now());
						sink.record({
							kind: "post",
							at: new Date(now()).toISOString(),
							mode: config.mode,
							model: modelId,
							key_fingerprint: fingerprint,
							window_posts: gate.timestamps.length,
							rpm_limit: config.rpm,
							would_wait_ms: Math.round(error.wouldWaitMs),
							waited_ms: Math.round(error.waitedMs),
							decision,
							error: error.code,
						});
					} catch {
						// Evidence is best-effort; the refusal still happens.
					}
				}
				throw error;
			}

			if (state) state.admissionWaitMs = Math.round(outcome.waitedMs);
			try {
				sink.record({
					kind: "post",
					at: new Date(now()).toISOString(),
					mode: config.mode,
					model: modelId,
					key_fingerprint: fingerprint,
					window_posts: outcome.windowPosts,
					rpm_limit: config.rpm,
					would_wait_ms: Math.round(outcome.wouldWaitMs),
					waited_ms: Math.round(outcome.waitedMs),
					decision: outcome.decision,
				});
			} catch {
				// Evidence is best-effort.
			}

			const response = await baseFetch(input, init);
			if (response.status === 429) {
				try {
					const bodyText = await readResponseTextCapped(response, 8_192);
					const decision = classifyAdmission429({ headers: response.headers, bodyText }, now());
					const gate = gateFor(fingerprint);
					if (decision.classification === "throttle" && decision.retryAfterSeconds !== null) {
						gate.blockedUntil = Math.max(gate.blockedUntil, now() + Math.ceil(decision.retryAfterSeconds * 1000));
					}
					const message = capText(extractErrorFields({ bodyText }).message);
					sink.record({
						kind: "rate_limit",
						at: new Date(now()).toISOString(),
						mode: config.mode,
						model: modelId,
						key_fingerprint: fingerprint,
						status: 429,
						classification: decision.classification,
						uncertain: decision.uncertain,
						reason: decision.reason,
						retry_after_s: decision.retryAfterSeconds,
						x_should_retry: decision.xShouldRetry,
						no_wait_correct: decision.classification === "quota",
						message,
					});
				} catch {
					// Evidence is best-effort; the 429 response is returned unchanged.
				}
			}
			return response;
		}) as typeof fetch;

		opts.fetch = gatedFetch;
		return call(model, context, opts as T);
	};

	return {
		...api,
		stream: (model, context, streamOptions) =>
			observedCall((m, c, o) => api.stream(m as never, c as never, o), model, context, streamOptions),
		streamSimple: (model, context, streamOptions) =>
			observedCall((m, c, o) => api.streamSimple(m as never, c as never, o), model, context, streamOptions),
	};
}
