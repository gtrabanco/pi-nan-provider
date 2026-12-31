/**
 * Deterministic feedback flow shared by `/nan-feedback` and the deferred
 * `nan_feedback` tool (issue #119).
 *
 * The flow is bounded and evidence-first:
 *   - it reads the local debug report and hands the LLM only a compact turn
 *     index (id, model, timestamp, error, status, finish reason) — never
 *     prompt, completion, response body or path;
 *   - it makes exactly one LLM call (no agent loop) to pick a turn and draft
 *     `type` + `message`, then validates the JSON strictly (known turn id,
 *     `type` in `DEBUG_FEEDBACK_TYPES`, message 1–4000, secret-like text
 *     rejected);
 *   - `request_id`, `model`, `client` and `reporter` always come from the
 *     selected turn and code, never from the LLM;
 *   - local limits, transport and result formatting stay in `nan-feedback.ts`.
 */

import { join } from "node:path";
import {
	DEBUG_FEEDBACK_TYPES,
	DEFAULT_DEBUG_WINDOW_DAYS,
	nanBuildDebugReport,
	packageVersion,
} from "./debug-report.ts";
import type { DebugFeedbackReporter, DebugFeedbackType, DebugTurn } from "./debug-report.ts";
import {
	FEEDBACK_CLIENT_NAME,
	NAN_FEEDBACK_FILE,
	type FeedbackDraft,
	type FeedbackRateLimit,
	type FeedbackRequestBody,
	type FeedbackSendResult,
	feedbackLimitBlockMessage,
	feedbackRateLimit,
	formatFeedbackResult,
	readFeedbackSends,
	recordFeedbackSend,
	sendFeedback,
} from "./nan-feedback.ts";
import { FEEDBACK_MODEL_INHERIT, readFeedbackModelSetting, readState } from "pi-provider-core";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import { resolveProviderApiKeyFromRegistry as resolveNanApiKeyFromRegistry } from "pi-provider-core";

export { DEFAULT_FEEDBACK_MODEL, FEEDBACK_MODEL_INHERIT } from "pi-provider-core";

const MAX_FEEDBACK_MESSAGE_CHARS = 4_000;
const MAX_MODEL_ID_CHARS = 128;
const MAX_REQUEST_ID_CHARS = 256;
const MAX_CLIENT_VERSION_CHARS = 64;

/** Compact index row handed to the LLM: no content, only local debug evidence. */
export interface FeedbackTurnIndexEntry {
	turn_id: string;
	timestamp: string;
	model: string;
	error: DebugTurn["error"];
	error_subtype: DebugTurn["error_subtype"];
	status: number | null;
	finish_reason: string;
}

export interface FeedbackLlmDraft {
	turn_id: string;
	type: DebugFeedbackType;
	message: string;
}

export interface FeedbackModelLike {
	id: string;
	provider: string;
}

export interface FeedbackContextLike {
	systemPrompt: string;
	messages: Array<{
		role: "user";
		content: Array<{ type: "text"; text: string }>;
		timestamp: number;
	}>;
}

export interface AssistantMessageLike {
	content?: unknown;
	stopReason?: string;
	errorMessage?: string;
}

export type FeedbackCompleteFn = (
	model: FeedbackModelLike,
	context: FeedbackContextLike,
) => Promise<AssistantMessageLike>;

export interface FeedbackModelRegistryLike {
	find(provider: string, id: string): FeedbackModelLike | undefined;
	getAll?(): FeedbackModelLike[];
	hasConfiguredAuth?(model: FeedbackModelLike): boolean;
	getApiKeyAndHeaders?(model: FeedbackModelLike): Promise<{ ok: boolean; error?: string }>;
	getApiKeyForProvider?(provider: string): Promise<string | undefined>;
	complete?(model: FeedbackModelLike, context: FeedbackContextLike): Promise<AssistantMessageLike>;
}

export type FeedbackFlowFailureCode =
	| "empty_description"
	| "no_turns"
	| "model_invalid"
	| "model_unavailable"
	| "model_no_auth"
	| "session_model_missing"
	| "llm_unavailable"
	| "llm_error"
	| "invalid_llm_output"
	| "report_error";

export class FeedbackFlowError extends Error {
	readonly code: FeedbackFlowFailureCode;
	constructor(code: FeedbackFlowFailureCode, message: string) {
		super(message);
		this.name = "FeedbackFlowError";
		this.code = code;
	}
}

function cap(value: string, max: number): string {
	return value.length > max ? value.slice(0, max) : value;
}

export function buildFeedbackTurnIndex(turns: readonly DebugTurn[]): FeedbackTurnIndexEntry[] {
	return turns.map((turn) => ({
		turn_id: turn.turn_id,
		timestamp: turn.timestamp,
		model: turn.model,
		error: turn.error,
		error_subtype: turn.error_subtype ?? null,
		status: turn.status,
		finish_reason: turn.stop_reason,
	}));
}

const SECRET_PATTERNS: readonly RegExp[] = [
	/\bsk-[A-Za-z0-9._-]*/i,
	/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/i,
	/\b(?:ghp|gho|ghu|ghs|ghr|github_pat|xox[baprs])_[A-Za-z0-9_]{8,}/i,
	/\b(?:api[_\s-]?key|password|passwd|secret|access[_\s-]?token|auth[_\s-]?token)\s*[:=]\s*\S{6,}/i,
];

/** Detectable secret-like text (API keys such as `sk-`, Bearer tokens, credential assignments). */
export function containsFeedbackSecret(text: string): boolean {
	return SECRET_PATTERNS.some((pattern) => pattern.test(text));
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
	let trimmed = raw.trim();
	const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
	if (fenced?.[1] !== undefined) trimmed = fenced[1].trim();
	const start = trimmed.indexOf("{");
	const end = trimmed.lastIndexOf("}");
	if (start === -1 || end <= start) return null;
	try {
		const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
		return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

export type ValidateFeedbackDraftResult = { ok: true; draft: FeedbackLlmDraft } | { ok: false; error: string };

/** Strict validation of the single LLM response against the candidate index. */
export function validateFeedbackLlmDraft(
	raw: string,
	index: readonly FeedbackTurnIndexEntry[],
): ValidateFeedbackDraftResult {
	const parsed = extractJsonObject(raw);
	if (parsed === null) return { ok: false, error: "LLM response is not a valid JSON object." };
	const turnId = parsed.turn_id;
	if (typeof turnId !== "string" || !index.some((entry) => entry.turn_id === turnId)) {
		return { ok: false, error: `LLM returned an unknown turn_id: ${String(turnId)}.` };
	}
	const type = parsed.type;
	if (typeof type !== "string" || !(DEBUG_FEEDBACK_TYPES as readonly string[]).includes(type)) {
		return { ok: false, error: `LLM returned an invalid type: ${String(type)}.` };
	}
	const message = parsed.message;
	if (typeof message !== "string" || message.trim().length === 0) {
		return { ok: false, error: "LLM returned an empty message." };
	}
	if (message.length > MAX_FEEDBACK_MESSAGE_CHARS) {
		return { ok: false, error: `LLM message exceeds ${MAX_FEEDBACK_MESSAGE_CHARS} characters.` };
	}
	if (containsFeedbackSecret(message)) {
		return { ok: false, error: "LLM message contains a secret-like token; refusing to send it." };
	}
	return { ok: true, draft: { turn_id: turnId, type: type as DebugFeedbackType, message } };
}

function assistantText(message: AssistantMessageLike | null | undefined): string {
	if (!message || typeof message !== "object") return "";
	const content = message.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((block) =>
			block &&
			typeof block === "object" &&
			(block as { type?: unknown }).type === "text" &&
			typeof (block as { text?: unknown }).text === "string"
				? (block as { text: string }).text
				: "",
		)
		.join("\n")
		.trim();
}

export function isCatalogFeedbackModelId(id: string): boolean {
	return NAN_GENERATED_MODELS.some((model) => model.id === id);
}

export interface ResolveFeedbackModelOptions {
	/** Explicit override for tests; defaults to the persisted setting. */
	setting?: string;
	modelRegistry?: FeedbackModelRegistryLike;
	sessionModel?: FeedbackModelLike | undefined;
}

export interface ResolvedFeedbackModel {
	model: FeedbackModelLike;
	modelId: string;
	setting: string;
	source: "default" | "persisted" | "explicit" | "inherit";
}

async function assertModelAuth(
	model: FeedbackModelLike,
	setting: string,
	registry: FeedbackModelRegistryLike,
): Promise<void> {
	if (typeof registry.getApiKeyAndHeaders === "function") {
		const auth = await registry.getApiKeyAndHeaders(model);
		if (!auth.ok) {
			throw new FeedbackFlowError(
				"model_no_auth",
				`feedbackModel "${setting}" has no usable auth for provider "${model.provider}": ${auth.error ?? "missing credentials"}. Configure the key or use /nan-settings feedbackModel inherit.`,
			);
		}
		return;
	}
	if (typeof registry.hasConfiguredAuth === "function" && !registry.hasConfiguredAuth(model)) {
		throw new FeedbackFlowError(
			"model_no_auth",
			`feedbackModel "${setting}" has no configured auth for provider "${model.provider}". Configure the key or use /nan-settings feedbackModel inherit.`,
		);
	}
}

/** Resolve the drafting model from `/nan-settings` (default / catalog id / inherit). */
export async function resolveFeedbackModel(options: ResolveFeedbackModelOptions = {}): Promise<ResolvedFeedbackModel> {
	const explicit = options.setting !== undefined;
	const setting = (options.setting ?? (await readFeedbackModelSetting())).trim();
	const stored = (await readState()).feedbackModel;
	const source: ResolvedFeedbackModel["source"] =
		setting === FEEDBACK_MODEL_INHERIT
			? "inherit"
			: explicit
				? "explicit"
				: stored === undefined || stored.trim() === ""
					? "default"
					: "persisted";

	if (setting === FEEDBACK_MODEL_INHERIT) {
		const model = options.sessionModel;
		if (!model) {
			throw new FeedbackFlowError(
				"session_model_missing",
				'feedbackModel is "inherit" but the session has no selected model; pick a model or set /nan-settings feedbackModel <catalog-id>.',
			);
		}
		if (options.modelRegistry) await assertModelAuth(model, setting, options.modelRegistry);
		return { model, modelId: model.id, setting, source };
	}

	if (!isCatalogFeedbackModelId(setting)) {
		throw new FeedbackFlowError(
			"model_invalid",
			`feedbackModel "${setting}" is not a NaN catalog id; use a catalog id or "inherit" (/nan-settings feedbackModel <id|inherit>).`,
		);
	}
	const registry = options.modelRegistry;
	if (!registry) {
		throw new FeedbackFlowError(
			"model_unavailable",
			`No model registry is available to resolve feedbackModel "${setting}".`,
		);
	}
	const model = registry.find("nan", setting);
	if (!model) {
		throw new FeedbackFlowError(
			"model_unavailable",
			`feedbackModel "${setting}" is not available in the nan provider; choose an available catalog id or set /nan-settings feedbackModel inherit.`,
		);
	}
	await assertModelAuth(model, setting, registry);
	return { model, modelId: model.id, setting, source };
}

export interface PrepareFeedbackDraftOptions {
	agentDir: string;
	now?: Date;
	description: string;
	reporter?: DebugFeedbackReporter;
	windowDays?: number;
	interval?: string;
	clientVersion?: string;
	modelRegistry?: FeedbackModelRegistryLike;
	sessionModel?: FeedbackModelLike | undefined;
	/** Explicit setting override for tests; defaults to the persisted setting. */
	feedbackModelSetting?: string;
	complete?: FeedbackCompleteFn;
}

export interface PreparedFeedback {
	ok: true;
	draft: FeedbackDraft;
	turn: DebugTurn;
	llm: FeedbackLlmDraft;
	modelId: string;
	reporter: DebugFeedbackReporter;
}

export interface FailedFeedback {
	ok: false;
	code: FeedbackFlowFailureCode;
	message: string;
}

export type FeedbackPreparationResult = PreparedFeedback | FailedFeedback;

const FEEDBACK_SYSTEM_PROMPT = [
	"You draft one anonymous feedback report for the NaN API from local debug-turn evidence.",
	"Select exactly one turn_id from the candidate list that best matches the user's description, then draft the report.",
	"Return ONLY one JSON object with keys:",
	'- "turn_id": one of the candidate turn ids',
	'- "type": one of bug, feature, model_quality, docs, billing, other',
	'- "message": 1-4000 characters describing what was sent, what came back and what was expected.',
	"Never include API keys, tokens, passwords, emails, personal data, prompts, completions or file paths.",
	'Do not include "request_id", "model", "client" or "reporter"; the client adds them from evidence.',
].join("\n");

/** Build the feedback draft from local evidence using exactly one LLM call. */
export async function prepareFeedbackDraft(options: PrepareFeedbackDraftOptions): Promise<FeedbackPreparationResult> {
	const description = typeof options.description === "string" ? options.description.trim() : "";
	if (description === "") {
		return {
			ok: false,
			code: "empty_description",
			message: "What should the feedback report? Provide a short description of the problem.",
		};
	}
	const now = options.now ?? new Date();
	const reporter = options.reporter ?? "agent";

	let resolved: ResolvedFeedbackModel;
	try {
		resolved = await resolveFeedbackModel({
			setting: options.feedbackModelSetting,
			modelRegistry: options.modelRegistry,
			sessionModel: options.sessionModel,
		});
	} catch (error) {
		if (error instanceof FeedbackFlowError) return { ok: false, code: error.code, message: error.message };
		return { ok: false, code: "model_unavailable", message: error instanceof Error ? error.message : String(error) };
	}

	let report;
	try {
		report = await nanBuildDebugReport({
			agentDir: options.agentDir,
			now,
			windowDays: options.windowDays ?? DEFAULT_DEBUG_WINDOW_DAYS,
			...(options.interval !== undefined ? { interval: options.interval } : {}),
		});
	} catch (error) {
		return {
			ok: false,
			code: "report_error",
			message: `Could not read the local debug evidence: ${error instanceof Error ? error.message : String(error)}`,
		};
	}

	if (report.turns.length === 0) {
		return {
			ok: false,
			code: "no_turns",
			message: `No turns in the last ${report.window.days}d to report. Widen the window or wait for a call to be recorded.`,
		};
	}
	const index = buildFeedbackTurnIndex(report.turns);

	const complete =
		options.complete ??
		(options.modelRegistry?.complete ? options.modelRegistry.complete.bind(options.modelRegistry) : undefined);
	if (!complete) {
		return {
			ok: false,
			code: "llm_unavailable",
			message: "No LLM completion surface is available for drafting feedback.",
		};
	}

	const userPrompt = [
		"User description:",
		description,
		"",
		"Candidate turns (JSON lines; compact evidence only, no conversation content):",
		...index.map((entry) => JSON.stringify(entry)),
	].join("\n");
	const context: FeedbackContextLike = {
		systemPrompt: FEEDBACK_SYSTEM_PROMPT,
		messages: [
			{
				role: "user",
				content: [{ type: "text", text: userPrompt }],
				timestamp: now.getTime(),
			},
		],
	};

	let message: AssistantMessageLike | null | undefined;
	try {
		message = await complete(resolved.model, context);
	} catch (error) {
		return {
			ok: false,
			code: "llm_error",
			message: `Feedback drafting LLM call failed: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
	if (message && typeof message === "object") {
		if (message.stopReason === "error" || typeof message.errorMessage === "string") {
			return {
				ok: false,
				code: "llm_error",
				message: `Feedback drafting LLM call failed: ${message.errorMessage ?? "the model answered with an error"}`,
			};
		}
	}
	const raw = assistantText(message);
	const validated = validateFeedbackLlmDraft(raw, index);
	if (!validated.ok) {
		return { ok: false, code: "invalid_llm_output", message: validated.error };
	}

	const turn = report.turns.find((entry) => entry.turn_id === validated.draft.turn_id);
	if (!turn) {
		return {
			ok: false,
			code: "invalid_llm_output",
			message: `LLM returned an unknown turn_id: ${validated.draft.turn_id}.`,
		};
	}
	const body: FeedbackRequestBody = {
		type: validated.draft.type,
		message: validated.draft.message,
		reporter,
		client: {
			name: FEEDBACK_CLIENT_NAME,
			version: cap(options.clientVersion ?? packageVersion(), MAX_CLIENT_VERSION_CHARS),
		},
		model: cap(turn.model, MAX_MODEL_ID_CHARS),
	};
	if (turn.call_id !== null) body.request_id = cap(turn.call_id, MAX_REQUEST_ID_CHARS);

	return {
		ok: true,
		draft: { body, summary: JSON.stringify(body, null, 2) },
		turn,
		llm: validated.draft,
		modelId: resolved.modelId,
		reporter,
	};
}

// ── Shared limit / send / result plumbing ─────────────────────────────────

export interface CheckFeedbackLimitOptions {
	feedbackFile?: string;
	reporter?: DebugFeedbackReporter;
	now?: Date;
}

export interface FeedbackLimitCheck {
	allowed: boolean;
	limit: FeedbackRateLimit;
	message: string | null;
}

/** Check the documented hour/day limits, the burst spacing and the in-flight guard. */
export function checkFeedbackSendLimit(options: CheckFeedbackLimitOptions = {}): FeedbackLimitCheck {
	const reporter = options.reporter ?? "agent";
	const limit = feedbackRateLimit(readFeedbackSends(options.feedbackFile), reporter, options.now ?? new Date());
	return { allowed: limit.allowed, limit, message: feedbackLimitBlockMessage(limit, reporter) };
}

export interface SendPreparedFeedbackOptions {
	prepared: PreparedFeedback;
	apiKey: string;
	fetchFeedback?: typeof fetch;
	feedbackFile?: string;
	now?: Date;
	sleep?: (ms: number) => Promise<void>;
	baseUrl?: string;
}

export interface SentPreparedFeedback {
	result: FeedbackSendResult;
	formatted: string;
}

/** Send a prepared draft through the shared transport and record the local attempt. */
export async function sendPreparedFeedback(options: SendPreparedFeedbackOptions): Promise<SentPreparedFeedback> {
	const { prepared } = options;
	const result = await sendFeedback({
		apiKey: options.apiKey,
		body: prepared.draft.body,
		...(options.fetchFeedback ? { fetchImpl: options.fetchFeedback } : {}),
		...(options.sleep ? { sleep: options.sleep } : {}),
		...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
	});
	recordFeedbackSend(
		{
			sent_at: (options.now ?? new Date()).toISOString(),
			reporter: prepared.reporter,
			type: prepared.draft.body.type,
			model: prepared.draft.body.model ?? "",
			status: result.status,
			ok: result.ok,
		},
		options.feedbackFile,
	);
	return { result, formatted: formatFeedbackResult(result) };
}

// ── Command argument parsing ──────────────────────────────────────────────

export type FeedbackCommandMode = "ask" | "yes" | "no";

export interface ParsedFeedbackCommandArgs {
	mode: FeedbackCommandMode;
	description?: string;
}

export type ParseFeedbackCommandResult = { ok: true; args: ParsedFeedbackCommandArgs } | { ok: false; error: string };

export const FEEDBACK_USAGE_LINE =
	"Usage: /nan-feedback [--yes|--no] [what to report] — drafts an anonymous POST /v1/feedback report from local debug evidence; --yes sends without asking, --no prints the draft only, no flag asks before sending. /nan-settings feedbackModel <catalog-id|inherit>";

/** Parse `/nan-feedback` flags and the optional free description. */
export function parseFeedbackCommandArgs(input: string): ParseFeedbackCommandResult {
	const tokens = input.trim().split(/\s+/).filter(Boolean);
	let mode: FeedbackCommandMode = "ask";
	const text: string[] = [];
	for (const token of tokens) {
		if (token === "--yes") {
			if (mode === "no") return { ok: false, error: `Cannot combine --yes and --no. ${FEEDBACK_USAGE_LINE}` };
			mode = "yes";
			continue;
		}
		if (token === "--no") {
			if (mode === "yes") return { ok: false, error: `Cannot combine --yes and --no. ${FEEDBACK_USAGE_LINE}` };
			mode = "no";
			continue;
		}
		if (token === "--help" || token === "-h") return { ok: false, error: FEEDBACK_USAGE_LINE };
		if (token.startsWith("--")) return { ok: false, error: `Unknown option "${token}". ${FEEDBACK_USAGE_LINE}` };
		text.push(token);
	}
	const description = text.join(" ").trim();
	return { ok: true, args: { mode, ...(description !== "" ? { description } : {}) } };
}

// ── Shared flow (used by the deferred tool) ───────────────────────────────

export interface RunFeedbackFlowOptions extends PrepareFeedbackDraftOptions {
	apiKey?: string;
	resolveApiKey?: () => Promise<string | undefined>;
	fetchFeedback?: typeof fetch;
	feedbackFile?: string;
	sleep?: (ms: number) => Promise<void>;
	baseUrl?: string;
	checkLimit?: boolean;
}

export type FeedbackFlowOutcome =
	| {
			status: "sent";
			draft: FeedbackDraft;
			turn: DebugTurn;
			llm: FeedbackLlmDraft;
			modelId: string;
			reporter: DebugFeedbackReporter;
			result: FeedbackSendResult;
			formatted: string;
	  }
	| {
			status: "failed";
			draft: FeedbackDraft;
			turn: DebugTurn;
			llm: FeedbackLlmDraft;
			modelId: string;
			reporter: DebugFeedbackReporter;
			result: FeedbackSendResult;
			formatted: string;
			message: string;
	  }
	| { status: "blocked"; code: "rate_limit"; message: string }
	| { status: "error"; code: FeedbackFlowFailureCode | "no_api_key"; message: string };

/** Complete deterministic flow: limit check → draft (one LLM call) → send → format/record. */
export async function runFeedbackFlow(options: RunFeedbackFlowOptions): Promise<FeedbackFlowOutcome> {
	const reporter = options.reporter ?? "agent";
	const now = options.now ?? new Date();
	const feedbackFile = options.feedbackFile ?? join(options.agentDir, NAN_FEEDBACK_FILE);
	if (options.checkLimit !== false) {
		const check = checkFeedbackSendLimit({ feedbackFile, reporter, now });
		if (!check.allowed) {
			return {
				status: "blocked",
				code: "rate_limit",
				message: check.message ?? "Feedback NOT sent: local send limit reached.",
			};
		}
	}
	const prepared = await prepareFeedbackDraft(options);
	if (!prepared.ok) return { status: "error", code: prepared.code, message: prepared.message };
	const apiKey =
		options.apiKey ??
		(options.resolveApiKey ? await options.resolveApiKey() : await resolveNanApiKeyFromRegistry(options.modelRegistry));
	if (!apiKey) {
		return {
			status: "error",
			code: "no_api_key",
			message: 'Feedback NOT sent: needs a NaN API key (pi\'s stored credential for "nan" or NAN_API_KEY).',
		};
	}
	const sent = await sendPreparedFeedback({
		prepared,
		apiKey,
		...(options.fetchFeedback ? { fetchFeedback: options.fetchFeedback } : {}),
		feedbackFile,
		now,
		...(options.sleep ? { sleep: options.sleep } : {}),
		...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
	});
	if (sent.result.ok) {
		return {
			status: "sent",
			draft: prepared.draft,
			turn: prepared.turn,
			llm: prepared.llm,
			modelId: prepared.modelId,
			reporter: prepared.reporter,
			result: sent.result,
			formatted: sent.formatted,
		};
	}
	return {
		status: "failed",
		draft: prepared.draft,
		turn: prepared.turn,
		llm: prepared.llm,
		modelId: prepared.modelId,
		reporter: prepared.reporter,
		result: sent.result,
		formatted: sent.formatted,
		message: sent.formatted,
	};
}
