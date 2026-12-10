/**
 * Native NaN media tools — the runtime core ported from the community
 * nan-mcp-server 1.5.0 (upstream, luciferfran/nan-mcp-server, last release
 * nov 2026; issue #85 retires the stdio bridge in favor of native
 * `pi.registerTool()` tools registered in src/index.ts).
 *
 * Ported surface:
 *   - request core: Bearer auth, timeout via AbortController, JSON/text/bytes
 *   - output: collision-safe writes under NAN_OUTPUT_DIR (wx flag, -2/-3/…)
 *   - TTS (kokoro /audio/speech), STT (whisper /audio/transcriptions),
 *     embeddings (qwen3-embedding /embeddings), rerank (Qwen3-Reranker-8B
 *     /rerank), and the static kokoro voice catalog
 *
 * Not ported (issue #85): the legacy per-model quota sidecar (/nan-usage and
 * GET /v1/usage are the real surface), generate_image/edit_image (native
 * ProviderImages in src/images.ts), list_models (src/fetch-models.ts).
 *
 * Environment (read live on every call, like the rest of the package):
 *   NAN_API_KEY        — key fallback (the stored /login nan credential wins,
 *                        resolved per request — see nanRequest)
 *   NAN_BASE_URL       — default https://api.nan.builders/v1
 *   NAN_OUTPUT_DIR     — default ~/nan-mcp-output
 *   NAN_TIMEOUT_MS     — per-request timeout, default 180000
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { NAN_API_KEY_ENV, resolveStoredNanApiKey } from "./api-key.ts";

// ── environment ────────────────────────────────────────────────────────────

/** Default inference base (same constant the server 1.5.0 shipped). */
export const DEFAULT_NAN_BASE_URL = "https://api.nan.builders/v1";
export const DEFAULT_TIMEOUT_MS = 180_000;

function baseUrl(): string {
	return process.env.NAN_BASE_URL?.trim() || DEFAULT_NAN_BASE_URL;
}

function timeoutMs(): number {
	const parsed = Number.parseInt(process.env.NAN_TIMEOUT_MS ?? "", 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

/** Output dir; `NAN_OUTPUT_DIR` wins, else ~/nan-mcp-output. */
export function getOutputDir(): string {
	return process.env.NAN_OUTPUT_DIR?.trim() || join(homedir(), "nan-mcp-output");
}

// ── request core ───────────────────────────────────────────────────────────

export type NanRequestParse = "json" | "text" | "arrayBuffer";

export interface NanRequestOptions {
	/** Injected transport (tests); defaults to the global fetch. */
	fetchImpl?: typeof fetch;
	/** Response parser. Default: json. */
	parse?: NanRequestParse;
	method?: string;
	body?: string | FormData | Uint8Array;
	headers?: Record<string, string>;
	signal?: AbortSignal;
	timeoutMs?: number;
}

/**
 * One authenticated request against the NaN inference API, mirroring the
 * server 1.5.0 core plus the package-wide auth contract: Bearer key,
 * Content-Type for non-FormData JSON bodies, timeout covering the whole
 * exchange, explicit message when no key resolves (never "Bearer undefined"
 * → opaque 401).
 *
 * Auth precedence (EV blocker B1, correction batch P5): the stored `/login
 * nan` credential (auth.json) wins, then `NAN_API_KEY` — the same order the
 * provider's `envApiKeyAuth` uses, the base bridge used (`9a137d4` injected
 * the stored key into the server env), and `debug-command` resolves. Read
 * live per request so a `/login nan` mid-session applies without a reload.
 */
export async function nanRequest(endpoint: string, options: NanRequestOptions = {}): Promise<unknown> {
	const apiKey = resolveStoredNanApiKey() ?? (process.env[NAN_API_KEY_ENV]?.trim() || undefined);
	if (!apiKey) {
		throw new Error(
			`${NAN_API_KEY_ENV} is required to call the NaN API. Set it in the environment or run /login nan.`,
		);
	}
	const fetchImpl = options.fetchImpl ?? fetch;
	const { parse = "json" } = options;
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? timeoutMs());

	try {
		const response = await fetchImpl(`${baseUrl()}${endpoint}`, {
			method: options.method,
			body: options.body,
			signal: options.signal ?? controller.signal,
			headers: {
				Authorization: `Bearer ${apiKey}`,
				...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
				...(options.headers ?? {}),
			},
		});

		if (!response.ok) {
			const body = await response.text();
			throw new Error(`NaN API ${response.status}: ${body}`);
		}

		if (parse === "arrayBuffer") return Buffer.from(await response.arrayBuffer());
		if (parse === "text") return await response.text();
		return await response.json();
	} catch (error) {
		if (error instanceof Error && error.name === "AbortError") {
			throw new Error(`NaN API request to ${endpoint} timed out after ${options.timeoutMs ?? timeoutMs()}ms`);
		}
		throw error;
	} finally {
		clearTimeout(timeout);
	}
}

// ── collision-safe output writes ───────────────────────────────────────────

/** Sanitize an arbitrary output name: lowercase, non-alnum → "-", max 60. */
export function safeName(str: string, max = 60): string {
	return (
		String(str)
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, max) || "output"
	);
}

/**
 * Resolve an output path inside the output dir. Rejects anything that
 * escapes it (raw `..` after sanitization cannot survive, but the check
 * stays as the belt over the suspenders).
 */
function resolveOutputPath(base: string, ext: string, suffix = ""): string {
	const outRoot = resolve(getOutputDir());
	const resolved = resolve(outRoot, `${safeName(base)}${suffix}${ext}`);
	if (resolved !== outRoot && !resolved.startsWith(outRoot + "/") && !resolved.startsWith(outRoot + "\\")) {
		throw new Error("Invalid output name: path escapes the output directory");
	}
	return resolved;
}

/**
 * Write inside the output dir without ever clobbering an existing file: on
 * collision it appends -2, -3, … The `wx` flag makes check-and-write atomic.
 */
export function writeUnique(base: string, ext: string, suffix: string, data: Buffer | Uint8Array): string {
	mkdirSync(getOutputDir(), { recursive: true });
	for (let i = 0; i < 1000; i++) {
		const candidate = resolveOutputPath(base, ext, `${suffix}${i ? `-${i + 1}` : ""}`);
		try {
			writeFileSync(candidate, data, { flag: "wx" });
			return candidate;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
	}
	throw new Error(`Could not find a free filename for "${safeName(base)}${suffix}${ext}" in ${getOutputDir()}`);
}

// ── static kokoro voice catalog (server 1.5.0, VOICES) ────────────────────

/** Voice ids accepted by /audio/speech, grouped by language. Static catalog. */
export const VOICES: Record<string, string[]> = {
	"American English": ["af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky", "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa"],
	"British English": ["bf_alice", "bf_emma", "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis"],
	Japanese: ["jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo"],
	"Mandarin Chinese": ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi", "zm_yunjian", "zm_yunxi", "zm_yunxia", "zm_yunyang"],
	Spanish: ["ef_dora", "em_alex", "em_santa"],
	French: ["ff_siwis"],
	Hindi: ["hf_alpha", "hf_beta", "hm_omega", "hm_psi"],
	Italian: ["if_sara", "im_nicola"],
	"Brazilian Portuguese": ["pf_dora", "pm_alex", "pm_santa"],
};

// ── tool runtimes ──────────────────────────────────────────────────────────

/**
 * Runtime result the tool execute() wrappers return. Compatible with pi-ai's
 * AgentToolResult (details optional at runtime; the typed wrapper layer in
 * nan-tool-defs.ts fills AgentToolResult<TDetails> expectations).
 */
export interface NanToolResult { content: { type: "text"; text: string }[]; isError?: boolean; details?: unknown }

export interface NanToolOptions {
	fetchImpl?: typeof fetch;
}

interface TextContentPart { type: "text"; text: string }
const TEXT_CONTENT = (text: string): TextContentPart[] => [{ type: "text", text }];

/** nan_tts: POST /audio/speech (kokoro), JSON in → audio bytes on disk. */
export async function nanTts({
	text,
	voice,
	format,
	speed,
	outputName,
	fetchImpl,
}: {
	text: string;
	voice?: string;
	format?: "mp3" | "wav" | "flac" | "aac" | "pcm" | "opus";
	speed?: number;
	outputName?: string;
} & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const body = {
		model: "kokoro",
		input: text,
		...(voice ? { voice } : {}),
		...(format ? { response_format: format } : {}),
		...(speed ? { speed } : {}),
	};

	const buf = (await nanRequest("/audio/speech", {
		method: "POST",
		body: JSON.stringify(body),
		parse: "arrayBuffer",
		fetchImpl,
	})) as Buffer;

	const filePath = writeUnique(outputName || text, `.${format || "mp3"}`, "", buf);
	return { content: TEXT_CONTENT(`Audio saved to ${filePath} (${buf.length} bytes)`) };
}

/** nan_stt: POST /audio/transcriptions (whisper), multipart. */
export async function nanStt({
	file,
	language,
	verbose,
	fetchImpl,
}: {
	file: string;
	language?: string;
	verbose?: boolean;
} & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const { readFileSync, existsSync } = await import("node:fs");
	if (!existsSync(file)) {
		throw new Error(`File not found: ${file}`);
	}

	const form = new FormData();
	form.append("model", "whisper");
	form.append("file", new Blob([readFileSync(file)]), basename(file));
	if (language) form.append("language", language);
	form.append("response_format", verbose ? "verbose_json" : "json");

	const json = (await nanRequest("/audio/transcriptions", {
		method: "POST",
		body: form,
		fetchImpl,
	})) as { text?: string };

	const text = verbose
		? JSON.stringify(json, null, 2)
		: (json.text || "No transcription returned");

	return { content: TEXT_CONTENT(text) };
}

/** nan_embed: POST /embeddings (qwen3-embedding), single string or array. */
export async function nanEmbed({
	input,
	encoding_format,
	fetchImpl,
}: {
	input: string | string[];
	encoding_format?: "float" | "base64";
} & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const body = {
		model: "qwen3-embedding",
		input,
		...(encoding_format ? { encoding_format: encoding_format } : {}),
	};

	const json = (await nanRequest("/embeddings", {
		method: "POST",
		body: JSON.stringify(body),
		fetchImpl,
	})) as { data?: Array<{ embedding?: unknown[] }>; usage?: { prompt_tokens?: number } };

	const n = (json.data ?? []).length;
	const dims = json.data?.[0]?.embedding?.length ?? 0;
	const inputTokens = json.usage?.prompt_tokens ?? "?";

	return {
		content: TEXT_CONTENT(
			`Embedded ${n} item(s), ${dims} dimensions, ${inputTokens} input tokens. Use a dedicated tool to inspect or store the vectors (truncated here for context).`,
		),
	};
}

/** nan_rerank: POST /rerank (Qwen3-Reranker-8B). */
export async function nanRerank({
	query,
	documents,
	top_n,
	fetchImpl,
}: {
	query: string;
	documents: string[];
	top_n?: number;
} & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const body = {
		model: "rerank",
		query,
		documents,
		...(top_n ? { top_n: top_n } : {}),
	};

	const json = (await nanRequest("/rerank", {
		method: "POST",
		body: JSON.stringify(body),
		fetchImpl,
	})) as { results?: Array<{ index: number; relevance_score: number; document?: { text?: string } }> };

	const lines = (json.results ?? []).map(
		(r) => `[${r.relevance_score.toFixed(4)}] (orig index ${r.index}) ${r.document?.text ?? ""}`,
	);

	return { content: TEXT_CONTENT(lines.join("\n") || "No results") };
}

/** nan_voices: static catalog, no API call. */
export async function nanVoices(_options: NanToolOptions = {}): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const lines = Object.entries(VOICES).map(([lang, voices]) => `${lang}: ${voices.join(", ")}`);
	return { content: TEXT_CONTENT(lines.join("\n")) };
}
