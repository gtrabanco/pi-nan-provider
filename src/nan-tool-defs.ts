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
 */

import { type Static, Type } from "typebox";
import type { AgentToolResult, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { nanEmbed, nanRerank, nanStt, nanTts, nanVoices } from "./nan-tools.ts";

interface ToolErrorDetails {
	error: true;
	message: string;
}

type NanToolResult = AgentToolResult<ToolErrorDetails | undefined>;

/** Execute wrapper: runtime return of the ported handlers, details optional. */
function wrapResult(result: import("./nan-tools.ts").NanToolResult): NanToolResult {
	return { details: undefined, ...result } as NanToolResult;
}

function errorResult(error: unknown): NanToolResult {
	const message = error instanceof Error ? error.message : String(error);
	return {
		content: [{ type: "text", text: `NaN media tool failed: ${message}` }],
		isError: true,
		details: { error: true, message },
	};
}

// ── parameter schemas (built once, reused by execute typing) ──────────────

const TTS_PARAMS = Type.Object({
	text: Type.String({ description: "Text to synthesize" }),
	voice: Type.Optional(Type.String({ description: 'Voice to use, e.g. "af_heart" (American English female), "ef_dora" (Spanish female), "em_alex" (Spanish male). Use nan_voices for the full catalog' })),
	format: Type.Optional(Type.Union([
		Type.Literal("mp3"),
		Type.Literal("wav"),
		Type.Literal("flac"),
		Type.Literal("aac"),
		Type.Literal("pcm"),
		Type.Literal("opus"),
	], { description: "Audio format. Default mp3" })),
	speed: Type.Optional(Type.Number({ description: "Speech speed. Default 1.0" })),
	outputName: Type.Optional(Type.String({ description: "Optional base name for the output file. Sanitised to a safe filename; an existing name is never overwritten" })),
});

const STT_PARAMS = Type.Object({
	file: Type.String({ description: "Absolute path to the audio file to transcribe" }),
	language: Type.Optional(Type.String({ description: 'ISO-639-1 language code, e.g. "es", "en". Auto-detected if omitted' })),
	verbose: Type.Optional(Type.Boolean({ description: "Return verbose JSON with segments instead of plain text" })),
});

const EMBED_PARAMS = Type.Object({
	input: Type.Union([Type.String(), Type.Array(Type.String(), { minItems: 1 })], {
		description: "Single text or array of strings to embed. Passing the whole batch in one call is cheaper than one call per string",
	}),
	encoding_format: Type.Optional(Type.Union([Type.Literal("float"), Type.Literal("base64")], {
		description: "Encoding format. Default float",
	})),
});

const RERANK_PARAMS = Type.Object({
	query: Type.String({ description: "Query against which each document's relevance is measured" }),
	documents: Type.Array(Type.String(), { minItems: 1, description: "Candidate texts to re-rank, typically the top hits of a vector search" }),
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
				"Synthesize speech from text with kokoro (NaN API TTS); nan_stt does the opposite. Call nan_voices first to pick a voice id. Writes the audio under NAN_OUTPUT_DIR (default ~/nan-mcp-output) without overwriting anything, and returns the saved path and its size in bytes.",
			promptGuidelines: [
				"Use nan_tts to turn text into audio; pick a voice id with nan_voices first.",
			],
			parameters: TTS_PARAMS,
			exposure: "direct",
			execute: async (_toolCallId, params: Static<typeof TTS_PARAMS>): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanTts(params));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_stt",
			label: "NaN Speech To Text",
			description:
				"Transcribe a local audio file with whisper (NaN API STT); nan_tts does the opposite. The file must exist on this machine and stay under 25MB and about 2 minutes, or the request times out. Returns the plain transcript, or the full JSON with per-segment timings when verbose is set. Writes nothing to disk.",
			parameters: STT_PARAMS,
			exposure: "deferred",
			execute: async (_toolCallId, params: Static<typeof STT_PARAMS>): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanStt(params));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_embed",
			label: "NaN Embed Text",
			description:
				"Turn text into 4096-dimension vectors with qwen3-embedding (NaN API) for RAG or semantic search; nan_rerank then orders whatever a search over those vectors brings back. Returns only a summary — item count, dimensions and input tokens — because the vectors are far too large to put in the conversation, so use this to populate a store rather than to read values.",
			parameters: EMBED_PARAMS,
			exposure: "deferred",
			execute: async (_toolCallId, params: Static<typeof EMBED_PARAMS>): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanEmbed(params));
				} catch (error) {
					return errorResult(error);
				}
			},
		},
		{
			name: "nan_rerank",
			label: "NaN Rerank Documents",
			description:
				"Order documents by how well they answer a query, with Qwen3-Reranker-8B (NaN API). This is the second half of a RAG pipeline: nan_embed builds the vectors a search runs over, and this one ranks what that search returns. Returns one line per document with its relevance score and its position in the input list, in the order the reranker gives them back.",
			parameters: RERANK_PARAMS,
			exposure: "deferred",
			execute: async (_toolCallId, params: Static<typeof RERANK_PARAMS>): Promise<NanToolResult> => {
				try {
					return wrapResult(await nanRerank(params));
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
