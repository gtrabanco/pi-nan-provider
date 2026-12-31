/**
 * Issue #88 — `nan_stt` read controls + `NAN_BASE_URL` https-only.
 *
 * Audit run-1 finding `media-nanstt-arbitrary-file-read-exfil` (HIGH): the port
 * kept `existsSync` as its only gate and read whole files of any size, type or
 * location, uploading them with the Bearer credential over whatever base URL the
 * environment named. This corpus is written BEFORE the implementation and pins
 * each control the issue asks for, one group per control:
 *
 *   read-gate   — audio magic bytes, 25 MiB cap before the read, regular file only
 *   scope       — absolute paths inside the session working directory only
 *   base-url    — https everywhere except an explicit loopback http
 *   abort       — pi's signal reaches the request; the timeout still fires
 *   text-cap    — nothing remote enters the transcript above 8 KiB
 *   tts         — hashed default name, 0640 write, no prompt leak
 *   annotations — ToolAnnotations on all five tools
 *   description — nan_stt declares its real read scope
 *
 * Every case injects its transport; `test/network-guard.ts` (bunfig preload)
 * makes an un-injected call fail loudly, so "no network" is enforced twice.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	closeSync,
	ftruncateSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { nanRequest, nanStt, nanTts } from "../src/nan-tools.ts";
import { nanMediaTools } from "../src/nan-tool-defs.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

// ── infra ──────────────────────────────────────────────────────────────────

const MAX_TEXT_BYTES = 8 * 1024;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** A real 44-byte WAV header: RIFF<size>WAVEfmt <16-byte PCM chunk>. */
const WAV_BYTES = Buffer.concat([
	Buffer.from("RIFF"),
	Buffer.from([0x24, 0x00, 0x00, 0x00]),
	Buffer.from("WAVEfmt "),
	Buffer.alloc(16),
	Buffer.from("data"),
	Buffer.alloc(4),
]);

const KEY_BYTES = Buffer.from(
	"-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQ==\n-----END OPENSSH PRIVATE KEY-----\n",
);

const env = cleanEnv(["NAN_API_KEY", "NAN_BASE_URL", "NAN_OUTPUT_DIR", "NAN_TIMEOUT_MS"]);

function cleanEnv(keys: string[]) {
	const saved = new Map(keys.map((key) => [key, process.env[key]]));
	return {
		set(key: string, value: string) {
			process.env[key] = value;
		},
		delete(key: string) {
			delete process.env[key];
		},
		restore() {
			for (const [key, value] of saved) {
				if (value === undefined) delete process.env[key];
				else process.env[key] = value;
			}
		},
	};
}

/** Recording transport: records every call and answers `status`/`body`. */
function fetchSpy(response: { status?: number; body?: unknown } = {}) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const impl = (async (input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(input), init: init ?? {} });
		const status = response.status ?? 200;
		const body = response.body ?? {};
		const payload = body instanceof Uint8Array ? body : typeof body === "string" ? body : JSON.stringify(body);
		return new Response(payload as string | Uint8Array, {
			status,
			headers: {
				"content-type":
					body instanceof Uint8Array || typeof body === "string" ? "application/octet-stream" : "application/json",
			},
		});
	}) as typeof fetch;
	return { impl, calls };
}

/** Transport that never answers until `init.signal` aborts. */
function hangingFetch() {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const impl = ((input: string | URL | Request, init?: RequestInit) => {
		calls.push({ url: String(input), init: init ?? {} });
		return new Promise((_resolve, reject) => {
			const signal = init?.signal;
			if (!signal) return;
			if (signal.aborted) {
				reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
				return;
			}
			signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), {
				once: true,
			});
		});
	}) as typeof fetch;
	return { impl, calls };
}

function textOf(result: { content: Array<{ type: string; text?: string }> }): string {
	return result.content.map((c) => (c.type === "text" ? (c.text ?? "") : "")).join("");
}

async function errorOf(run: () => Promise<unknown>): Promise<string> {
	try {
		await run();
		return "";
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
}

function tool(name: string) {
	const found = nanMediaTools().find((candidate) => candidate.name === name);
	if (!found) throw new Error(`nanMediaTools() is missing ${name}`);
	return found;
}

async function executeTool(
	name: string,
	params: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<{ content: Array<{ type: string; text?: string }>; isError?: boolean }> {
	return (await tool(name).execute("call-88", params as never, signal, undefined, {} as never)) as {
		content: Array<{ type: string; text?: string }>;
		isError?: boolean;
	};
}

/** Run `run` with `impl` installed as the global transport (the wrapper's seam). */
async function withGlobalFetch<T>(impl: typeof fetch, run: () => Promise<T>): Promise<T> {
	const original = globalThis.fetch;
	globalThis.fetch = impl;
	try {
		return await run();
	} finally {
		globalThis.fetch = original;
	}
}

function delay(ms: number): Promise<string> {
	return new Promise((resolve) => setTimeout(() => resolve(`no outcome within ${ms}ms`), ms));
}

/** A file whose apparent size is `size` bytes, without writing them. */
function sparseFile(path: string, size: number, head: Buffer): void {
	const fd = openSync(path, "w");
	try {
		writeFileSync(fd, head);
		ftruncateSync(fd, size);
	} finally {
		closeSync(fd);
	}
}

let readRoot: string;
let outsideRoot: string;
let outputDir: string;
let previousCwd: string;

beforeEach(() => {
	previousCwd = process.cwd();
	readRoot = mkdtempSync(join(tmpdir(), "nan88-root-"));
	outsideRoot = mkdtempSync(join(tmpdir(), "nan88-outside-"));
	outputDir = mkdtempSync(join(tmpdir(), "nan88-audio-"));
	process.chdir(readRoot);
	env.set("NAN_API_KEY", "sk-88");
	env.set("NAN_OUTPUT_DIR", outputDir);
});

afterEach(() => {
	process.chdir(previousCwd);
	env.restore();
	for (const dir of [readRoot, outsideRoot, outputDir]) rmSync(dir, { recursive: true, force: true });
});

// ── read gate: what nan_stt is allowed to upload ───────────────────────────

describe("issue #88 — nan_stt read gate", () => {
	test("a key-shaped file is rejected by the audio sniff without spending a request", async () => {
		const key = join(readRoot, "id_ed25519");
		writeFileSync(key, KEY_BYTES);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: key, fetchImpl: impl }));

		expect(message).toMatch(/audio container/i);
		expect(calls.length).toBe(0);
	});

	test("a file above 25 MiB is rejected with the cap named, before its bytes are read", async () => {
		const big = join(readRoot, "big.wav");
		sparseFile(big, MAX_UPLOAD_BYTES + 1, WAV_BYTES);
		expect(statSync(big).size).toBe(MAX_UPLOAD_BYTES + 1);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: big, fetchImpl: impl }));

		expect(message).toMatch(/25 MB/);
		expect(message).toContain(String(MAX_UPLOAD_BYTES));
		expect(calls.length).toBe(0);
	});

	test("a file exactly at the cap is still accepted (the cap is 25 MiB, not less)", async () => {
		const atCap = join(readRoot, "at-cap.wav");
		sparseFile(atCap, MAX_UPLOAD_BYTES, WAV_BYTES);
		const { impl, calls } = fetchSpy({ body: { text: "ok" } });

		const result = await nanStt({ file: atCap, fetchImpl: impl });

		expect(calls.length).toBe(1);
		expect(textOf(result as never)).toBe("ok");
	});

	test("a non-regular entry (a directory) is rejected by the isFile gate", async () => {
		const dir = join(readRoot, "not-a-file.wav");
		mkdirSync(dir);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: dir, fetchImpl: impl }));

		expect(message).toMatch(/regular file/i);
		expect(calls.length).toBe(0);
	});

	test("a missing file keeps the explicit not-found error", async () => {
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: join(readRoot, "absent.wav"), fetchImpl: impl }));

		expect(message).toContain("File not found");
		expect(calls.length).toBe(0);
	});

	test("a relative path is rejected even when it exists in the working directory", async () => {
		writeFileSync(join(readRoot, "clip.wav"), WAV_BYTES);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: "clip.wav", fetchImpl: impl }));

		expect(message).toMatch(/absolute/i);
		expect(calls.length).toBe(0);
	});
});

// ── scope: the read root is the session working directory ──────────────────

describe("issue #88 — nan_stt read scope", () => {
	test("an audio file outside the session directory is rejected", async () => {
		const outside = join(outsideRoot, "clip.wav");
		writeFileSync(outside, WAV_BYTES);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: outside, fetchImpl: impl }));

		expect(message).toMatch(/session directory/i);
		expect(calls.length).toBe(0);
	});

	test("a `..` escape is rejected before any filesystem read", async () => {
		const outside = join(outsideRoot, "clip.wav");
		writeFileSync(outside, WAV_BYTES);
		const escape = join(readRoot, "..", basename(outsideRoot), "clip.wav");
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: escape, fetchImpl: impl }));

		expect(message).toMatch(/session directory/i);
		expect(calls.length).toBe(0);
	});

	test("a symlink inside the root that points outside it is rejected", async () => {
		const outside = join(outsideRoot, "clip.wav");
		writeFileSync(outside, WAV_BYTES);
		const link = join(readRoot, "link.wav");
		symlinkSync(outside, link);
		const { impl, calls } = fetchSpy({ body: { text: "never" } });

		const message = await errorOf(() => nanStt({ file: link, fetchImpl: impl }));

		expect(message).toMatch(/session directory/i);
		expect(calls.length).toBe(0);
	});

	test("an audio file inside the session directory still uploads (previous behaviour holds)", async () => {
		const inside = join(readRoot, "clip.wav");
		writeFileSync(inside, WAV_BYTES);
		const { impl, calls } = fetchSpy({ body: { text: "transcript here" } });

		const result = await nanStt({ file: inside, language: "es", fetchImpl: impl });

		expect(calls.length).toBe(1);
		const form = calls[0]!.init.body as FormData;
		expect((form.get("file") as File).name).toBe("clip.wav");
		expect(textOf(result as never)).toBe("transcript here");
	});

	test("no new environment variable carries the read root", async () => {
		const source = readFileSync(join(import.meta.dir, "..", "src", "nan-tools.ts"), "utf8");
		expect(source).not.toMatch(/NAN_READ/);
	});
});

// ── base URL: https everywhere, http only for loopback ─────────────────────

describe("issue #88 — NAN_BASE_URL validation", () => {
	test("the default base stays https://api.nan.builders/v1", async () => {
		const { impl, calls } = fetchSpy({ body: {} });
		await nanRequest("/models", { fetchImpl: impl });
		expect(calls[0]!.url).toBe("https://api.nan.builders/v1/models");
	});

	test("an https override is honoured and a trailing slash is normalised", async () => {
		env.set("NAN_BASE_URL", "https://api.example.com/v2/");
		const { impl, calls } = fetchSpy({ body: {} });
		await nanRequest("/models", { fetchImpl: impl });
		expect(calls[0]!.url).toBe("https://api.example.com/v2/models");
	});

	test("plain http is accepted for localhost (local test loopback)", async () => {
		env.set("NAN_BASE_URL", "http://localhost:9999/v1");
		const { impl, calls } = fetchSpy({ body: {} });
		await nanRequest("/models", { fetchImpl: impl });
		expect(calls[0]!.url).toBe("http://localhost:9999/v1/models");
	});

	test("plain http is accepted for 127.0.0.1 (local test loopback)", async () => {
		env.set("NAN_BASE_URL", "http://127.0.0.1:9999/v1");
		const { impl, calls } = fetchSpy({ body: {} });
		await nanRequest("/models", { fetchImpl: impl });
		expect(calls[0]!.url).toBe("http://127.0.0.1:9999/v1/models");
	});

	test("plain http to a non-loopback host is rejected before the request", async () => {
		env.set("NAN_BASE_URL", "http://api.nan.builders/v1");
		const { impl, calls } = fetchSpy({ body: {} });

		const message = await errorOf(() => nanRequest("/models", { fetchImpl: impl }));

		expect(message).toMatch(/https/i);
		expect(message).toContain("http://api.nan.builders/v1");
		expect(calls.length).toBe(0);
	});

	test("a non-http scheme is rejected before the request", async () => {
		env.set("NAN_BASE_URL", "ftp://api.nan.builders/v1");
		const { impl, calls } = fetchSpy({ body: {} });

		const message = await errorOf(() => nanRequest("/models", { fetchImpl: impl }));

		expect(message).toMatch(/https/i);
		expect(calls.length).toBe(0);
	});

	test("a base URL without a scheme is rejected instead of resolved against the cwd", async () => {
		env.set("NAN_BASE_URL", "api.nan.builders/v1");
		const { impl, calls } = fetchSpy({ body: {} });

		const message = await errorOf(() => nanRequest("/models", { fetchImpl: impl }));

		expect(message).toMatch(/not a valid URL/i);
		expect(calls.length).toBe(0);
	});
});

// ── abort + timeout ────────────────────────────────────────────────────────

describe("issue #88 — abort signal and timeout", () => {
	test("the explicit timeout fires even while a caller signal is live", async () => {
		const { impl } = hangingFetch();
		const caller = new AbortController();
		const started = Date.now();
		const run = async () => nanRequest("/slow", { fetchImpl: impl, signal: caller.signal, timeoutMs: 60 });
		const message = await Promise.race([errorOf(run), delay(1500)]);
		const elapsed = Date.now() - started;

		expect(message).toContain("timed out after 60ms");
		expect(elapsed).toBeLessThan(1500);
	});

	test("a caller abort is reported as an abort, never as a timeout", async () => {
		const { impl } = hangingFetch();
		const caller = new AbortController();
		const run = async () => nanRequest("/slow", { fetchImpl: impl, signal: caller.signal, timeoutMs: 30_000 });
		setTimeout(() => caller.abort(), 20);
		const message = await Promise.race([errorOf(run), delay(1500)]);

		expect(message).toMatch(/was aborted/i);
		expect(message).not.toContain("timed out");
	});

	test("an already-aborted caller signal sends nothing", async () => {
		const caller = new AbortController();
		caller.abort();
		const { impl, calls } = fetchSpy({ body: {} });

		const message = await errorOf(() => nanRequest("/models", { fetchImpl: impl, signal: caller.signal }));

		expect(message).toMatch(/aborted/i);
		expect(calls.length).toBe(0);
	});

	test("the tool wrapper forwards pi's abort signal to the request", async () => {
		const { impl } = hangingFetch();
		const caller = new AbortController();
		setTimeout(() => caller.abort(), 20);

		const result = await Promise.race([
			withGlobalFetch(impl, () => executeTool("nan_embed", { input: "x" }, caller.signal)),
			delay(1500).then(() => "no outcome"),
		]);

		expect(typeof result).not.toBe("string");
		const outcome = result as { content: Array<{ type: string; text?: string }>; isError?: boolean };
		expect(outcome.isError).toBe(true);
		expect(textOf(outcome)).toMatch(/aborted/i);
	});
});

// ── remote text caps ───────────────────────────────────────────────────────

describe("issue #88 — 8 KiB remote text cap", () => {
	test("a 500 KB error body cannot land in the transcript whole", async () => {
		const body = "e".repeat(512_000);
		const { impl } = fetchSpy({ status: 429, body });

		const message = await errorOf(() => nanRequest("/models", { fetchImpl: impl }));

		expect(message).toContain("429");
		expect(message).toContain("truncated");
		expect(Buffer.byteLength(message)).toBeLessThanOrEqual(MAX_TEXT_BYTES);
	});

	test("an oversized rerank document is capped at the tool boundary", async () => {
		const huge = "z".repeat(400_000);
		const { impl } = fetchSpy({ body: { results: [{ index: 0, relevance_score: 0.5, document: { text: huge } }] } });

		const result = await withGlobalFetch(impl, () => executeTool("nan_rerank", { query: "q", documents: ["a"] }));

		const text = textOf(result);
		expect(text).toContain("[0.5000]");
		expect(text).toContain("truncated");
		expect(Buffer.byteLength(text)).toBeLessThanOrEqual(MAX_TEXT_BYTES);
	});

	test("an oversized verbose transcript is capped at the tool boundary", async () => {
		writeFileSync(join(readRoot, "clip.wav"), WAV_BYTES);
		const segments = Array.from({ length: 20_000 }, (_, index) => ({ id: index, text: "segment text ".repeat(4) }));
		const { impl } = fetchSpy({ body: { text: "t", segments } });

		const result = await withGlobalFetch(impl, () =>
			executeTool("nan_stt", { file: join(readRoot, "clip.wav"), verbose: true }),
		);

		const text = textOf(result);
		expect(text).toContain("truncated");
		expect(Buffer.byteLength(text)).toBeLessThanOrEqual(MAX_TEXT_BYTES);
	});

	test("a small result is returned untouched (no marker, no truncation)", async () => {
		const { impl } = fetchSpy({ body: { text: "short transcript" } });
		writeFileSync(join(readRoot, "clip.wav"), WAV_BYTES);

		const result = await withGlobalFetch(impl, () => executeTool("nan_stt", { file: join(readRoot, "clip.wav") }));

		expect(textOf(result)).toBe("short transcript");
	});
});

// ── TTS default name + file mode ───────────────────────────────────────────

describe("issue #88 — TTS default filename and file mode", () => {
	test("the default name derives from a text hash and never from the prompt", async () => {
		const { impl } = fetchSpy({ body: new Uint8Array([1, 2, 3]) });
		const prompt = "hola mundo esto es un secreto";

		const result = await nanTts({ text: prompt, fetchImpl: impl });
		const path = textOf(result as never)
			.replace("Audio saved to ", "")
			.split(" (")[0]!;

		expect(basename(path)).toMatch(/^tts-[0-9a-f]{12}\.mp3$/);
		expect(basename(path)).not.toContain("hola");
		expect(basename(path)).not.toContain("secreto");
	});

	test("the same text twice gets the collision suffix, not an overwrite", async () => {
		const { impl } = fetchSpy({ body: new Uint8Array([1, 2, 3]) });

		const first = textOf((await nanTts({ text: "same text", fetchImpl: impl })) as never);
		const second = textOf((await nanTts({ text: "same text", fetchImpl: impl })) as never);

		const firstName = basename(first.replace("Audio saved to ", "").split(" (")[0]!);
		const secondName = basename(second.replace("Audio saved to ", "").split(" (")[0]!);
		expect(firstName).toMatch(/^tts-[0-9a-f]{12}\.mp3$/);
		expect(secondName).toBe(firstName.replace(/\.mp3$/, "-2.mp3"));
	});

	test("an explicit outputName is still honoured (previous behaviour holds)", async () => {
		const { impl } = fetchSpy({ body: new Uint8Array([1, 2, 3]) });

		const result = await nanTts({ text: "anything", outputName: "mi clip", fetchImpl: impl });
		const path = textOf(result as never)
			.replace("Audio saved to ", "")
			.split(" (")[0]!;

		expect(basename(path)).toBe("mi-clip.mp3");
	});

	test("the written file is 0640 (group readable, not world)", async () => {
		const { impl } = fetchSpy({ body: new Uint8Array([1, 2, 3]) });

		const result = await nanTts({ text: "permiso", fetchImpl: impl });
		const path = textOf(result as never)
			.replace("Audio saved to ", "")
			.split(" (")[0]!;

		expect(statSync(path).mode & 0o777).toBe(0o640);
	});
});

// ── ToolAnnotations ────────────────────────────────────────────────────────

describe("issue #88 — ToolAnnotations", () => {
	test("stt/embed/rerank/voices are declared read-only", () => {
		for (const name of ["nan_stt", "nan_embed", "nan_rerank", "nan_voices"]) {
			expect(tool(name).annotations).toEqual({ readOnlyHint: true });
		}
	});

	test("tts is declared non-destructive and not read-only", () => {
		const annotations = tool("nan_tts").annotations;
		expect(annotations).toEqual({ destructiveHint: false });
		expect(annotations?.readOnlyHint).toBeUndefined();
	});

	test("all five tools carry annotations", () => {
		const declared = nanMediaTools().filter((candidate) => candidate.annotations !== undefined);
		expect(declared.length).toBe(5);
	});
});

// ── nan_stt description ────────────────────────────────────────────────────

describe("issue #88 — nan_stt declares its real read scope", () => {
	test("the tool description names the absolute path, the session directory, the cap and the containers", () => {
		const description = tool("nan_stt").description;
		expect(description).toMatch(/absolute/i);
		expect(description).toMatch(/session/i);
		expect(description).toContain("25");
		expect(description).toMatch(/wav|mp3|ogg|flac|m4a/i);
	});

	test("the file parameter says the same thing", () => {
		const params = tool("nan_stt").parameters as { properties?: Record<string, { description?: string }> };
		const file = params.properties?.file?.description ?? "";
		expect(file).toMatch(/absolute/i);
		expect(file).toMatch(/25/);
	});
});
