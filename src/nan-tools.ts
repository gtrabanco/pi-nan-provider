/**
 * Native NaN media tools — the runtime core ported from the community
 * nan-mcp-server 1.5.0 (upstream, luciferfran/nan-mcp-server, last release
 * nov 2026; issue #85 retires the stdio bridge in favor of native
 * `pi.registerTool()` tools registered in src/index.ts).
 *
 * Ported surface:
 *   - request core: Bearer auth, https-only base, timeout + caller abort,
 *     JSON/text/bytes, bounded error bodies
 *   - read gate: nan_stt uploads a regular audio file from inside the session
 *     directory only, with a 25 MB cap and a magic-byte container sniff
 *   - output: collision-safe writes under NAN_OUTPUT_DIR (wx flag, 0640, -2/-3/…)
 *   - TTS (kokoro /audio/speech), STT (whisper /audio/transcriptions),
 *     embeddings (qwen3-embedding /embeddings), rerank (Qwen3-Reranker-8B
 *     /rerank), and the static kokoro voice catalog
 *
 * Not ported (issue #85): the legacy per-model quota sidecar (/nan-usage and
 * GET /v1/usage are the real surface), generate_image/edit_image (native
 * ProviderImages in src/images.ts), list_models (src/fetch-models.ts).
 *
 * Environment (read live on every call, like the rest of the package):
 *   NAN_API_KEY        — the only credential the media tools accept (env-only
 *                        per owner decision S3/D-85-11; the stored /login nan
 *                        credential is not consulted here)
 *   NAN_BASE_URL       — default https://api.nan.builders/v1; validated on
 *                        every request, plain http only for a loopback host
 *   NAN_OUTPUT_DIR     — default ~/nan-mcp-output
 *   NAN_TIMEOUT_MS     — per-request timeout, default 180000
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, resolve, sep } from "node:path";
import { resolveValidatedBaseUrl } from "pi-provider-core";

// The NaN env name is stable through the profile (`envPrefix: "NAN"`):
// kept as a literal so a module that loads before the profile install still reads it.
const NAN_API_KEY_ENV = "NAN_API_KEY";

// ── environment ────────────────────────────────────────────────────────────

/** Default inference base (same constant the server 1.5.0 shipped). */
export { DEFAULT_BASE_URL as DEFAULT_NAN_BASE_URL } from "pi-provider-core";
export const DEFAULT_TIMEOUT_MS = 180_000;

/** Whisper upload ceiling, as the tool text has always declared it. */
export const MAX_STT_UPLOAD_BYTES = 25 * 1024 * 1024;
/** Ceiling for any remote text that reaches the conversation (issue #88 S7). */
export const MAX_REMOTE_TEXT_BYTES = 8 * 1024;

/**
 * The base URL: resolved through the shared validated resolver (one value
 * for every surface; issue #88's transport rule lives in src/base-url.ts).
 */
export function nanBaseUrl(): string {
	return resolveValidatedBaseUrl();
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
	/** Caller abort (pi's tool signal). Combined with the timeout, never replacing it. */
	signal?: AbortSignal;
	timeoutMs?: number;
}

/**
 * Truncate `text` to at most `maxBytes` UTF-8 bytes, ellipsis included in the
 * budget, without leaving half a character behind (issue #88 S7).
 */
export function capText(text: string, maxBytes = MAX_REMOTE_TEXT_BYTES): string {
	const total = Buffer.byteLength(text);
	if (total <= maxBytes) return text;
	const suffix = `\n… [truncated: ${total} bytes total]`;
	const room = maxBytes - Buffer.byteLength(suffix);
	let body = room > 0 ? Buffer.from(text).subarray(0, room).toString("utf8") : "";
	if (body.endsWith("\uFFFD")) body = body.slice(0, -1);
	return `${body}${suffix}`;
}

/** Read at most `maxBytes` of a response body, so a huge error page never lands in memory. */
async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
	const body = response.body;
	if (!body) return (await response.text()).slice(0, maxBytes);
	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		while (total < maxBytes) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!value?.length) continue;
			chunks.push(value);
			total += value.length;
		}
	} catch {
		// A body that dies mid-flight still contributes what arrived.
	} finally {
		await reader.cancel().catch(() => {});
	}
	return Buffer.concat(chunks).toString("utf8");
}

/**
 * One authenticated request against the NaN inference API, mirroring the
 * server 1.5.0 core: Bearer key, validated https base, Content-Type for
 * non-FormData JSON bodies, timeout covering the whole exchange, explicit
 * message when the key is missing (never "Bearer undefined" → opaque 401).
 *
 * The timeout and the caller's signal are both honoured (issue #88 S6): the
 * transport always sees an internal controller, the caller's abort forwards
 * into it, and the two outcomes are reported differently — a cancelled turn is
 * not a slow gateway.
 *
 * Auth is env-only (owner decision S3, D-85-11): the media tools read
 * `NAN_API_KEY` and nothing else — the stored `/login nan` credential from
 * auth.json is NOT consulted. The P5 stored layer was reverted by the owner
 * after the B1 correction batch ("solo queremos usar la api key").
 */
export async function nanRequest(endpoint: string, options: NanRequestOptions = {}): Promise<unknown> {
	const apiKey = process.env[NAN_API_KEY_ENV]?.trim();
	if (!apiKey) {
		throw new Error(`${NAN_API_KEY_ENV} is required to call the NaN API. Export it in the environment.`);
	}
	const base = nanBaseUrl();
	const caller = options.signal;
	if (caller?.aborted) throw new Error(`NaN API request to ${endpoint} was aborted`);

	const fetchImpl = options.fetchImpl ?? fetch;
	const { parse = "json" } = options;
	const limit = options.timeoutMs ?? timeoutMs();
	const controller = new AbortController();
	let timedOut = false;
	const timeout = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, limit);
	const forwardAbort = () => controller.abort();
	caller?.addEventListener("abort", forwardAbort, { once: true });

	try {
		const response = await fetchImpl(`${base}${endpoint}`, {
			method: options.method,
			body: options.body,
			signal: controller.signal,
			headers: {
				Authorization: `Bearer ${apiKey}`,
				...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
				...(options.headers ?? {}),
			},
		});

		if (!response.ok) {
			const detail = await readBoundedText(response, MAX_REMOTE_TEXT_BYTES * 2);
			throw new Error(capText(`NaN API ${response.status}: ${detail}`));
		}

		if (parse === "arrayBuffer") return Buffer.from(await response.arrayBuffer());
		if (parse === "text") return await response.text();
		return await response.json();
	} catch (error) {
		if (error instanceof Error && error.name === "AbortError") {
			throw new Error(
				timedOut
					? `NaN API request to ${endpoint} timed out after ${limit}ms`
					: `NaN API request to ${endpoint} was aborted`,
			);
		}
		throw error;
	} finally {
		clearTimeout(timeout);
		caller?.removeEventListener("abort", forwardAbort);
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

/** Whether `candidate` is `root` or lives below it (both already resolved). */
function isInsideRoot(candidate: string, root: string): boolean {
	return (
		candidate === root ||
		candidate.startsWith(`${root}${sep}`) ||
		candidate.startsWith(`${root}/`) ||
		candidate.startsWith(`${root}\\`)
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
	if (!isInsideRoot(resolved, outRoot)) {
		throw new Error("Invalid output name: path escapes the output directory");
	}
	return resolved;
}

/**
 * Write inside the output dir without ever clobbering an existing file: on
 * collision it appends -2, -3, … The `wx` flag makes check-and-write atomic,
 * and `mode: 0o640` keeps the file off the world-readable list (issue #88 S8).
 */
export function writeUnique(base: string, ext: string, suffix: string, data: Buffer | Uint8Array): string {
	mkdirSync(getOutputDir(), { recursive: true });
	for (let i = 0; i < 1000; i++) {
		const candidate = resolveOutputPath(base, ext, `${suffix}${i ? `-${i + 1}` : ""}`);
		try {
			writeFileSync(candidate, data, { flag: "wx", mode: 0o640 });
			return candidate;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
	}
	throw new Error(`Could not find a free filename for "${safeName(base)}${suffix}${ext}" in ${getOutputDir()}`);
}

// ── read gate (issue #88) ──────────────────────────────────────────────────

/**
 * Audio containers recognised by leading bytes, mirroring `sniffImageMimeType`
 * in src/images.ts: a table of magic bytes, never the file's extension or a
 * declared MIME type. Anything that matches none is refused by name, which is
 * how a private key, a config file or an image gets rejected.
 */
const AUDIO_CONTAINERS = "wav, mp3, m4a, ogg, flac, webm, aiff, caf, amr, au";

function sniffAudioContainer(bytes: Uint8Array): string | undefined {
	const ascii = (from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
	if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "wav";
	if (bytes.length >= 3 && ascii(0, 3) === "ID3") return "mp3";
	if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return "mp3";
	if (bytes.length >= 4 && ascii(0, 4) === "OggS") return "ogg";
	if (bytes.length >= 4 && ascii(0, 4) === "fLaC") return "flac";
	if (bytes.length >= 8 && ascii(4, 8) === "ftyp") return "m4a";
	if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
		return "webm";
	if (bytes.length >= 12 && ascii(0, 4) === "FORM" && (ascii(8, 12) === "AIFF" || ascii(8, 12) === "AIFC"))
		return "aiff";
	if (bytes.length >= 4 && ascii(0, 4) === "caff") return "caf";
	if (bytes.length >= 6 && ascii(0, 5) === "#!AMR") return "amr";
	if (bytes.length >= 4 && ascii(0, 4) === ".snd") return "au";
	return undefined;
}

/**
 * Resolve the file `nan_stt` is allowed to read (issue #88 S3/S4): an absolute
 * path that stays inside the session working directory once `..` and symlinks
 * are resolved, a regular file, and at most `MAX_STT_UPLOAD_BYTES` — the size
 * gate runs before a single byte is read.
 */
function resolveReadFile(file: string): { path: string; name: string } {
	if (!isAbsolute(file)) {
		throw new Error(`nan_stt needs an absolute path — the schema promises one; got "${file}"`);
	}
	const root = realpathSync(process.cwd());
	const lexical = resolve(root, file);
	if (!isInsideRoot(lexical, root)) {
		throw new Error(`nan_stt only reads inside the session directory (${root}); "${file}" points outside it`);
	}

	let size: number;
	try {
		const stat = statSync(lexical);
		if (!stat.isFile()) {
			throw new Error(`nan_stt uploads regular files only; "${file}" is not a regular file`);
		}
		size = stat.size;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`File not found: ${file}`);
		throw error;
	}

	const real = realpathSync(lexical);
	if (!isInsideRoot(real, root)) {
		throw new Error(`nan_stt only reads inside the session directory (${root}); "${file}" resolves outside it`);
	}
	if (size > MAX_STT_UPLOAD_BYTES) {
		throw new Error(
			`nan_stt cannot upload "${basename(real)}": ${size} bytes exceeds the 25 MB (${MAX_STT_UPLOAD_BYTES} bytes) upload limit`,
		);
	}
	return { path: real, name: basename(real) };
}

// ── static kokoro voice catalog (server 1.5.0, VOICES) ────────────────────

/** Voice ids accepted by /audio/speech, grouped by language. Static catalog. */
export const VOICES: Record<string, string[]> = {
	"American English": [
		"af_heart",
		"af_alloy",
		"af_aoede",
		"af_bella",
		"af_jessica",
		"af_kore",
		"af_nicole",
		"af_nova",
		"af_river",
		"af_sarah",
		"af_sky",
		"am_adam",
		"am_echo",
		"am_eric",
		"am_fenrir",
		"am_liam",
		"am_michael",
		"am_onyx",
		"am_puck",
		"am_santa",
	],
	"British English": [
		"bf_alice",
		"bf_emma",
		"bf_isabella",
		"bf_lily",
		"bm_daniel",
		"bm_fable",
		"bm_george",
		"bm_lewis",
	],
	Japanese: ["jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo"],
	"Mandarin Chinese": [
		"zf_xiaobei",
		"zf_xiaoni",
		"zf_xiaoxiao",
		"zf_xiaoyi",
		"zm_yunjian",
		"zm_yunxi",
		"zm_yunxia",
		"zm_yunyang",
	],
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
export interface NanToolResult {
	content: { type: "text"; text: string }[];
	isError?: boolean;
	details?: unknown;
}

/**
 * Transport controls shared by the media tool runtimes and the raw programmatic
 * primitives (issue #107): the injected transport and the caller's abort
 * signal. Everything else (auth, base URL, timeout) belongs to `nanRequest`.
 */
export interface NanToolOptions {
	fetchImpl?: typeof fetch;
	/** pi's tool abort signal, forwarded to the request core. */
	signal?: AbortSignal;
}

interface TextContentPart {
	type: "text";
	text: string;
}
const TEXT_CONTENT = (text: string): TextContentPart[] => [{ type: "text", text }];

/** nan_tts: POST /audio/speech (kokoro), JSON in → audio bytes on disk. */
export async function nanTts({
	text,
	voice,
	format,
	speed,
	outputName,
	fetchImpl,
	signal,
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
		signal,
	})) as Buffer;

	// The default name is a short hash of the text: the prompt itself (its words,
	// its ASCII substrings) is not a filename anyone else gets to read (#88 S8).
	const base = outputName || `tts-${createHash("sha256").update(text).digest("hex").slice(0, 12)}`;
	const filePath = writeUnique(base, `.${format || "mp3"}`, "", buf);
	return { content: TEXT_CONTENT(`Audio saved to ${filePath} (${buf.length} bytes)`) };
}

/** nan_stt: POST /audio/transcriptions (whisper), multipart from a gated read. */
export async function nanStt({
	file,
	language,
	verbose,
	fetchImpl,
	signal,
}: {
	file: string;
	language?: string;
	verbose?: boolean;
} & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const { path, name } = resolveReadFile(file);
	const bytes = readFileSync(path);
	if (!sniffAudioContainer(bytes)) {
		throw new Error(`nan_stt cannot upload "${name}": not a recognised audio container (${AUDIO_CONTAINERS})`);
	}

	const form = new FormData();
	form.append("model", "whisper");
	form.append("file", new Blob([bytes]), name);
	if (language) form.append("language", language);
	form.append("response_format", verbose ? "verbose_json" : "json");

	const json = (await nanRequest("/audio/transcriptions", {
		method: "POST",
		body: form,
		fetchImpl,
		signal,
	})) as { text?: string };

	const text = verbose ? JSON.stringify(json, null, 2) : json.text || "No transcription returned";

	return { content: TEXT_CONTENT(text) };
}

// ── programmatic media primitives (issue #107) ─────────────────────────────
//
// The two conversation tools below return summaries because their payloads are
// far too large for a context window. A package consumer (another extension,
// not a model tool call) cannot go through `pi.registerTool`, so the same POST
// plus parse is exported as a typed primitive and the tool is rebuilt on top of
// it: one transport, one auth path, two surfaces.

/** Token accounting both media endpoints report (`Usage` in the published schema). */
export interface NanTokenUsage {
	prompt_tokens?: number;
	total_tokens?: number;
}

/** Encoding formats `/embeddings` accepts; the value decides the vector type. */
export type NanEncodingFormat = "float" | "base64";

/** One embedding vector: floats for `float`, base64 text for `base64`. */
export type NanEmbeddingVector<F extends NanEncodingFormat> = F extends "base64" ? string : number[];

/** One row of an embeddings response (`Embedding` in the published schema). */
export interface NanEmbeddingRow<F extends NanEncodingFormat = "float"> {
	object?: "embedding";
	index?: number;
	embedding: NanEmbeddingVector<F>;
}

/** Parsed `POST /embeddings` body (`EmbeddingList` in the published schema). */
export interface NanEmbedRawResponse<F extends NanEncodingFormat = "float"> {
	object?: "list";
	model?: string;
	data: NanEmbeddingRow<F>[];
	usage?: NanTokenUsage;
}

export interface NanEmbedParams<F extends NanEncodingFormat = "float"> {
	input: string | string[];
	encoding_format?: F;
}

/**
 * `POST /embeddings` (qwen3-embedding) returning the parsed payload. One POST
 * per call: the caller owns batching, pacing and retries (issue #107 S7), and
 * `fetchImpl` is where a paced transport plugs in. Auth, base-URL validation,
 * timeout and the abort signal are `nanRequest`'s, unchanged.
 */
export async function nanEmbedRaw<F extends NanEncodingFormat = "float">({
	input,
	encoding_format,
	fetchImpl,
	signal,
}: NanEmbedParams<F> & NanToolOptions): Promise<NanEmbedRawResponse<F>> {
	const body = {
		model: "qwen3-embedding",
		input,
		...(encoding_format ? { encoding_format: encoding_format } : {}),
	};

	return (await nanRequest("/embeddings", {
		method: "POST",
		body: JSON.stringify(body),
		fetchImpl,
		signal,
	})) as NanEmbedRawResponse<F>;
}

/** nan_embed: POST /embeddings (qwen3-embedding), single string or array. */
export async function nanEmbed({
	input,
	encoding_format,
	fetchImpl,
	signal,
}: NanEmbedParams<NanEncodingFormat> & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const json = await nanEmbedRaw<NanEncodingFormat>({ input, encoding_format, fetchImpl, signal });

	// The wire is data: a missing array must degrade to "0 item(s)", never to a
	// TypeError inside a tool.
	const n = (json.data ?? []).length;
	// With `encoding_format: "base64"` the embedding is a base64 string, so its
	// `.length` counts CHARS of the blob, not dimensions — never print that count
	// as dimensions (known-1, docs/fix/base64-embed-summary-label). The live
	// base64 payload shape is unmeasured (PE-012), so the label names the payload
	// instead of decoding or guessing a dimension count.
	const first = json.data?.[0]?.embedding;
	const dims =
		typeof first === "string" ? `base64 payload (${first.length} chars)` : `${first?.length ?? 0} dimensions`;
	const inputTokens = json.usage?.prompt_tokens ?? "?";

	return {
		content: TEXT_CONTENT(
			`Embedded ${n} item(s), ${dims}, ${inputTokens} input tokens. Use a dedicated tool to inspect or store the vectors (truncated here for context).`,
		),
	};
}

/** One reranked document (`RerankResult` in the published schema). */
export interface NanRerankRow {
	index: number;
	relevance_score: number;
	document?: { text?: string };
}

/** Parsed `POST /rerank` body (`RerankResponse` in the published schema). */
export interface NanRerankRawResponse {
	id?: string;
	results: NanRerankRow[];
	meta?: { billed_units?: { total_tokens?: number }; tokens?: { input_tokens?: number } };
}

export interface NanRerankParams {
	query: string;
	documents: string[];
	top_n?: number;
}

/** `POST /rerank` (Qwen3-Reranker-8B) returning the typed rows, most relevant first. */
export async function nanRerankRaw({
	query,
	documents,
	top_n,
	fetchImpl,
	signal,
}: NanRerankParams & NanToolOptions): Promise<NanRerankRawResponse> {
	const body = {
		model: "rerank",
		query,
		documents,
		...(top_n ? { top_n: top_n } : {}),
	};

	return (await nanRequest("/rerank", {
		method: "POST",
		body: JSON.stringify(body),
		fetchImpl,
		signal,
	})) as NanRerankRawResponse;
}

/** nan_rerank: POST /rerank (Qwen3-Reranker-8B). */
export async function nanRerank({
	query,
	documents,
	top_n,
	fetchImpl,
	signal,
}: NanRerankParams & NanToolOptions): Promise<{ content: ReturnType<typeof TEXT_CONTENT> }> {
	const json = await nanRerankRaw({ query, documents, top_n, fetchImpl, signal });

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
