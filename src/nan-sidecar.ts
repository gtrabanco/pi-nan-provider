/**
 * The NaN vendor layer's synchronous sidecar writer (issue #138).
 *
 * `pi-provider-core@1.12.1` owns the bounded JSONL sidecar writer
 * (`createBoundedJsonlSink`) and the four evidence sinks built on it
 * (`createHttpAttemptFileSink`, `createResponseRayFileSink`,
 * `createCacheAnomalyFileSink`, `createAdmissionShadowFileSink`). Its file sinks
 * resolve the agent dir asynchronously, so a record written during a turn lands
 * on disk only after a tick — and the issue #77 contract ("the row exists when
 * the turn exits", the child-process sidecar pin in
 * `test/issue-77-agent-dir-isolation.test.ts`) needs it on disk when `record()`
 * returns. Measured 2026-12-29: after `sink.record(row)` the file did not exist
 * yet; a tick later it did (the S4 finding 3 of #136's leg 2).
 *
 * The NaN vendor layer therefore keeps its own synchronous writer, built on the
 * core's compaction plan (`sidecarCompactionPlan`) so the watermark, the hard
 * cap and the newest-row survival are the core's arithmetic. Only the write
 * timing is the vendor layer's: one `appendFileSync` per record, a 10 %
 * watermark compact at the cap, best-effort with a single warning.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { sidecarCompactionPlan } from "pi-provider-core";

export interface SidecarCompactionPlan {
	/** Line count at which the next record triggers a compact. */
	compactAt: number;
	/** Rows kept by that compact: the cap minus its watermark. */
	keepAfterCompact: number;
}

export { sidecarCompactionPlan };

export interface BoundedJsonlSinkOptions {
	/** Resolved per record: the agent dir can move between calls (`--agent-dir`). */
	resolvePath: () => string;
	/** Hard cap: the file never holds more than this many rows at rest. */
	maxLines: number;
	/** Called at most once, with the first write failure. */
	warn: (error: unknown) => void;
}

export interface BoundedJsonlSink {
	record(entry: unknown): void;
}

function countLines(text: string): number {
	if (text.length === 0) return 0;
	const lines = text.split("\n").length;
	return text.endsWith("\n") ? lines - 1 : lines;
}

export function createBoundedJsonlSink(options: BoundedJsonlSinkOptions): BoundedJsonlSink {
	const { compactAt, keepAfterCompact } = sidecarCompactionPlan(options.maxLines);
	let warned = false;
	let counted = false;
	let lines = 0;

	const compact = (path: string): void => {
		try {
			const kept = readFileSync(path, "utf8")
				.split("\n")
				.filter((line) => line.length > 0)
				.slice(-keepAfterCompact);
			writeFileSync(path, kept.length > 0 ? `${kept.join("\n")}\n` : "");
			lines = kept.length;
		} catch {
			// Best-effort: a failed compact is retried on the next overflow.
		}
	};

	return {
		record(entry) {
			try {
				const path = options.resolvePath();
				mkdirSync(dirname(path), { recursive: true });
				if (!counted) {
					counted = true;
					lines = existsSync(path) ? countLines(readFileSync(path, "utf8")) : 0;
				}
				appendFileSync(path, `${JSON.stringify(entry)}\n`);
				lines += 1;
				if (lines > compactAt) compact(path);
			} catch (error) {
				if (warned) return;
				warned = true;
				options.warn(error);
			}
		},
	};
}

// ── NaN evidence sidecars: sync paths and sinks (issue #77 contract) ──────

import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
	sidecarFile,
	type AdmissionSink,
	type CacheAnomalySink,
	type HttpAttemptSink,
	type ResponseRaySink,
} from "pi-provider-core";
import { ADMISSION_SHADOW_MAX_LINES, HTTP_ATTEMPTS_MAX_LINES, RESPONSE_RAYS_MAX_LINES } from "pi-provider-core";

// Resolved lazily: `sidecarFile` reads the active profile, and a test module may
// import this module before it installs the NaN profile.
export const CACHE_ANOMALY_FILE = "nan-cache-anomalies.jsonl";
export const RESPONSE_RAYS_FILE = "nan-response-rays.jsonl";
export const HTTP_ATTEMPTS_FILE = "nan-http-attempts.jsonl";
export const ADMISSION_SHADOW_FILE = "nan-admission-shadow.jsonl";

/** Assert the sidecar names still resolve through the active profile. */
export function nanSidecarFileName(name: string): string {
	return sidecarFile(name);
}

export { ADMISSION_SHADOW_MAX_LINES, HTTP_ATTEMPTS_MAX_LINES, RESPONSE_RAYS_MAX_LINES };

/** Synchronous agent-dir path for a sidecar file (the core's are async). */
export function defaultCacheAnomalyPath(): string {
	return join(getAgentDir(), CACHE_ANOMALY_FILE);
}
export function defaultResponseRayPath(): string {
	return join(getAgentDir(), RESPONSE_RAYS_FILE);
}
export function defaultHttpAttemptPath(): string {
	return join(getAgentDir(), HTTP_ATTEMPTS_FILE);
}
export function defaultAdmissionShadowPath(): string {
	return join(getAgentDir(), ADMISSION_SHADOW_FILE);
}

/** File sink for cache-anomaly records: one JSON line each, never throws. */
export function createCacheAnomalyFileSink(filePath?: string): CacheAnomalySink {
	let warned = false;
	return {
		record(record) {
			try {
				const target = filePath ?? defaultCacheAnomalyPath();
				mkdirSync(dirname(target), { recursive: true });
				appendFileSync(target, `${JSON.stringify(record)}\n`);
			} catch (error) {
				if (warned) return;
				warned = true;
				console.warn(
					`[pi-nan-provider] could not persist cache-anomaly evidence (${error instanceof Error ? error.message : String(error)}); streams continue.`,
				);
			}
		},
	};
}

/** File sink for response rays: bounded by the core's watermark plan. */
export function createResponseRayFileSink(filePath?: string, options: { maxLines?: number } = {}): ResponseRaySink {
	return createBoundedJsonlSink({
		resolvePath: () => filePath ?? defaultResponseRayPath(),
		maxLines: options.maxLines ?? RESPONSE_RAYS_MAX_LINES,
		warn: (error) =>
			console.warn(
				`[pi-nan-provider] could not persist response-ray evidence (${error instanceof Error ? error.message : String(error)}); streams continue.`,
			),
	});
}

/** File sink for HTTP attempt evidence: bounded by the core's watermark plan. */
export function createHttpAttemptFileSink(filePath?: string, options: { maxLines?: number } = {}): HttpAttemptSink {
	return createBoundedJsonlSink({
		resolvePath: () => filePath ?? defaultHttpAttemptPath(),
		maxLines: options.maxLines ?? HTTP_ATTEMPTS_MAX_LINES,
		warn: (error) =>
			console.warn(
				`[pi-nan-provider] could not persist HTTP attempt evidence (${error instanceof Error ? error.message : String(error)}); streams continue.`,
			),
	});
}

/** File sink for the admission shadow sidecar: bounded by the core's plan. */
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

// ── NaN persisted-state seam (settings-file identity, O3) ─────────────────

import { readState, writeState } from "pi-provider-core";

/**
 * The published key the NaN settings file has always used for the GPU shell
 * block. The installed core writes `gpuShellBlocked` instead; keeping the
 * published key means a session that blocked `nan gpu` before the sweep does
 * not silently come back allowed.
 */
const GPU_SHELL_BLOCKED_KEY = "nanGpuShellBlocked";

/** `nanGpuShellBlocked` as this package persists it; `undefined` = not persisted. */
export async function readNanGpuShellBlocked(): Promise<boolean | undefined> {
	const state = (await readState()) as Record<string, unknown>;
	const value = state[GPU_SHELL_BLOCKED_KEY];
	return typeof value === "boolean" ? value : undefined;
}

/** Persist `nanGpuShellBlocked` under the published key. */
export async function writeNanGpuShellBlocked(blocked: boolean): Promise<void> {
	await writeState({ [GPU_SHELL_BLOCKED_KEY]: blocked } as never);
}
