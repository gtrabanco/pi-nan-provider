/**
 * Native NaN media tool definitions — the five tools issue #85 ports from
 * the community nan-mcp-server 1.5.0 (upstream dead), registered through
 * `pi.registerTool()` so they work on every host this package loads on,
 * including PI WEB, where MCP servers never connect (no extension handles
 * `mcp_servers_change`).
 *
 * Schemas are TypeBox (`typebox`, the schema library pi itself uses). The
 * dependency rides in transitively with @earendil-works/pi-coding-agent and
 * is formalized in package.json on the next version bump (issue #85's S1b
 * forbids touching package.json in this unit).
 *
 * Exposure (issue #85): the occasional-use tools (stt/embed/rerank) are
 * `deferred` — discoverable by tool_search without system-prompt cost —
 * nan_tts/nan_voices stay `direct`.
 *
 * Every result crosses the transcript boundary right here (`wrapResult`,
 * `errorResult`), so this is where the 8 KiB remote-text cap is applied
 * (issue #88 S7): a 500 KB error page or a 400 KB reranker document can not
 * land in the conversation whole.
 */

import { type Static, Type } from "typebox";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { AgentToolResult, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { capText, nanEmbed, nanRerank, nanStt, nanTts, nanVoices } from "./nan-tools.ts";
import {
	runFeedbackFlow,
	type FeedbackCompleteFn,
	type FeedbackModelLike,
	type FeedbackModelRegistryLike,
} from "./feedback-flow.ts";

interface ToolErrorDetails {
	error: true;
	message: string;
}

type NanToolResult = AgentToolResult<ToolErrorDetails | undefined>;

/** Execute wrapper: cap every text the conversation will see, details optional. */
function wrapResult(result: import("./nan-tools.ts").NanToolResult): NanToolResult {
	return {
		details: undefined,
		...result,
		content: result.content.map((part) => ({ type: "text" as const, text: capText(part.text) })),
	} as NanToolResult;
}

function errorResult(error: unknown): NanToolResult {
	const message = error instanceof Error ? error.message : String(error);
	return {
		content: [{ type: "text", text: capText(`NaN media tool failed: ${message}`) }],
		isError: true,
		details: { error: true, message: capText(message) },
	};
}

function feedbackErrorResult(error: unknown): NanToolResult {
	const message = error instanceof Error ? error.message : String(error);
	return {
		content: [{ type: "text", text: capText(`NaN feedback tool failed: ${message}`) }],
		isError: true,
		details: { error: true, message: capText(message) },
	};
}

// ── parameter schemas (built once, reused by execute typing) ──────────────

const TTS_PARAMS = Type.Object({
	text: Type.String({ description: "Text to synthesize" }),
	voice: Type.Optional(
		Type.String({
			description:
				'Voice to use, e.g. "af_heart" (American English female), "ef_dora" (Spanish female), "em_alex" (Spanish male). Use nan_voices for the full catalog',
		}),
	),
	format: Type.Optional(
		Type.Union(
			[
				Type.Literal("mp3"),
				Type.Literal("wav"),
				Type.Literal("flac"),
				Type.Literal("aac"),
				Type.Literal("pcm"),
				Type.Literal("opus"),
			],
			{ description: "Audio format. Default mp3" },
		),
	),
	speed: Type.Optional(Type.Number({ description: "Speech speed. Default 1.0" })),
	outputName: Type.Optional(
		Type.String({
			description:
				"Optional base name for the output file. Sanitised to a safe filename; an existing name is never overwritten",
		}),
	),
});

const STT_PARAMS = Type.Object({
	file: Type.String({
		description: "Absolute path to an audio file inside this session's working directory, at most 25 MB",
	}),
	language: Type.Optional(
		Type.String({ description: 'ISO-639-1 language code, e.g. "es", "en". Auto-detected if omitted' }),
	),
	verbose: Type.Optional(Type.Boolean({ description: "Return verbose JSON with segments instead of plain text" })),
});

const EMBED_PARAMS = Type.Object({
	input: Type.Union([Type.String(), Type.Array(Type.String(), { minItems: 1 })], {
		description:
			"Single text or array of strings to embed. Passing the whole batch in one call is cheaper than one call per string",
	}),
	encoding_format: Type.Optional(
		Type.Union([Type.Literal("float"), Type.Literal("base64")], {
			description: "Encoding format. Default float",
		}),
	),
});

const RERANK_PARAMS = Type.Object({
	query: Type.String({ description: "Query against which each document's relevance is measured" }),
	documents: Type.Array(Type.String(), {
		minItems: 1,
		description: "Candidate texts to re-rank, typically the top hits of a vector search",
	}),
	top_n: Type.Optional(Type.Integer({ minimum: 1, description: "Limit response to the N most relevant documents" })),
});

// ── tool definitions ───────────────────────────────────────────────────────

/** All five native media tools, in registration order. */
export function nanMediaTools(): ToolDefinition[] {
	return [
		{
			name: "nan_tts",
			label: "NaN Text To Speech",
			description:
				"Synthesize speech from text with kokoro (NaN API TTS); nan_stt does the opposite. Call nan_voices first to pick a voice id. Writes the audio under NAN_OUTPUT_DIR (default ~/nan-mcp-output) without overwriting anything, naming the file from a short hash of the text unless outputName is given, and returns the saved path and its size in bytes.",
			promptGuidelines: ["Use nan_tts to turn text into audio; pick a voice id with nan_voices first."],
			parameters: TTS_PARAMS,
			exposure: "direct",
			annotations: { destructiveHint: false },
			execute: async (_toolCallId, params: Static<typeof TTS_PARAMS>, signal): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanTts({ ...params, signal }));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_stt",
			label: "NaN Speech To Text",
			description:
				"Transcribe a local audio file with whisper (NaN API STT); nan_tts does the opposite. The file must be named by an absolute path inside this session's working directory, be a regular file of at most 25 MB (about 2 minutes, or the request times out) and start with a recognised audio container (wav, mp3, m4a, ogg, flac, webm, aiff, caf, amr, au) — anything else, including a path outside the session directory, is refused before a request is made. Returns the plain transcript, or the full JSON with per-segment timings when verbose is set. Writes nothing to disk.",
			parameters: STT_PARAMS,
			exposure: "deferred",
			annotations: { readOnlyHint: true },
			execute: async (_toolCallId, params: Static<typeof STT_PARAMS>, signal): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanStt({ ...params, signal }));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_embed",
			label: "NaN Embed Text",
			description:
				"Turn text into 4096-dimension vectors with qwen3-embedding (NaN API) for RAG or semantic search; nan_rerank then orders whatever a search over those vectors brings back. Returns only a summary — item count, dimensions (or the base64 payload size in chars) and input tokens — because the vectors are far too large to put in the conversation, so use this to populate a store rather than to read values.",
			parameters: EMBED_PARAMS,
			exposure: "deferred",
			annotations: { readOnlyHint: true },
			execute: async (_toolCallId, params: Static<typeof EMBED_PARAMS>, signal): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanEmbed({ ...params, signal }));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_rerank",
			label: "NaN Rerank Documents",
			description:
				"Order documents by how well they answer a query, with Qwen3-Reranker-8B (NaN API). This is the second half of a RAG pipeline: nan_embed builds the vectors a search runs over, and this one ranks what that search returns. Returns one line per document with its relevance score and its position in the input list, in the order the reranker gives them back, capped at 8 KiB of text.",
			parameters: RERANK_PARAMS,
			exposure: "deferred",
			annotations: { readOnlyHint: true },
			execute: async (_toolCallId, params: Static<typeof RERANK_PARAMS>, signal): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanRerank({ ...params, signal }));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_voices",
			label: "NaN List Voices",
			description:
				"List the kokoro voice ids that nan_tts accepts, grouped by language. Answered from the catalog bundled with the package, so it costs no API call and takes no arguments.",
			parameters: Type.Object({}),
			exposure: "direct",
			annotations: { readOnlyHint: true },
			execute: async (): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanVoices());
				} catch (error) {
					return errorResult(error);
				}
			},
		},
	];
}

// ── feedback tool (issue #119) ────────────────────────────────────────────

const FEEDBACK_PARAMS = Type.Object({
	description: Type.String({
		description:
			'What went wrong and which call to report, in a short sentence (for example "tool call arguments came back cut"). Never include API keys, tokens, prompts or personal data',
	}),
});

export interface NanFeedbackToolDeps {
	agentDir?: string;
	now?: () => Date;
	fetchFeedback?: typeof fetch;
	feedbackFile?: string;
	complete?: FeedbackCompleteFn;
	modelRegistry?: FeedbackModelRegistryLike;
	sessionModel?: FeedbackModelLike | undefined;
	resolveApiKey?: () => Promise<string | undefined>;
	sleep?: (ms: number) => Promise<void>;
	feedbackModelSetting?: string;
}

/**
 * Deferred `nan_feedback` tool: the same deterministic flow as `/nan-feedback`
 * with the agent as reporter, so no model needs to build a curl or payload.
 * Dependencies are injectable for tests; production uses the session context.
 */
export function nanFeedbackTool(deps: NanFeedbackToolDeps = {}): ToolDefinition {
	return {
		name: "nan_feedback",
		label: "NaN Feedback",
		description:
			"Report a broken NaN call, model answer, docs gap or idea through POST /v1/feedback. Picks the matching local debug turn and drafts the anonymous message with one bounded LLM call; never send secrets, prompts or raw payloads. Use once per problem, then tell the user the report id.",
		promptGuidelines: [
			"Use nan_feedback when a NaN API call or model answer is clearly broken; never compose a raw curl or feedback payload yourself.",
			"Do not include API keys, tokens, prompts or personal data in the description; one report per problem.",
		],
		parameters: FEEDBACK_PARAMS,
		exposure: "deferred",
		annotations: { destructiveHint: false },
		execute: async (
			_toolCallId,
			params: Static<typeof FEEDBACK_PARAMS>,
			_signal,
			_onUpdate,
			ctx,
		): Promise<NanToolResult> => {
			try {
				const description = typeof params.description === "string" ? params.description.trim() : "";
				if (description === "") {
					return feedbackErrorResult(new Error("nan_feedback needs a description of what to report."));
				}
				const modelRegistry =
					deps.modelRegistry ?? (ctx?.modelRegistry as unknown as FeedbackModelRegistryLike | undefined);
				const sessionModel = deps.sessionModel ?? (ctx?.model as unknown as FeedbackModelLike | undefined);
				const outcome = await runFeedbackFlow({
					agentDir: deps.agentDir ?? getAgentDir(),
					now: deps.now?.() ?? new Date(),
					description,
					reporter: "agent",
					modelRegistry,
					sessionModel,
					...(deps.complete ? { complete: deps.complete } : {}),
					...(deps.fetchFeedback ? { fetchFeedback: deps.fetchFeedback } : {}),
					...(deps.resolveApiKey ? { resolveApiKey: deps.resolveApiKey } : {}),
					...(deps.feedbackFile ? { feedbackFile: deps.feedbackFile } : {}),
					...(deps.sleep ? { sleep: deps.sleep } : {}),
					...(deps.feedbackModelSetting !== undefined ? { feedbackModelSetting: deps.feedbackModelSetting } : {}),
				});
				if (outcome.status === "sent") {
					return wrapResult({
						content: [{ type: "text", text: outcome.formatted }],
						details: undefined,
					});
				}
				return feedbackErrorResult(new Error(outcome.message));
			} catch (error) {
				return feedbackErrorResult(error);
			}
		},
	};
}
