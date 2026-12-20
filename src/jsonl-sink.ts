/**
 * Bounded, best-effort JSONL sidecar writer (issue #77).
 * https://github.com/gtrabanco/pi-nan-provider/issues/77
 *
 * The package keeps five bounded evidence sidecars in pi's agent dir —
 * `nan-http-attempts.jsonl` (#49), `nan-response-rays.jsonl` (#35),
 * `nan-mid-convo-system.jsonl` (#58), `nan-feedback-sends.jsonl` (#103) and
 * `nan-admission-shadow.jsonl` (#123). All five share this writer, and
 * all five stopped being bounded in practice: the overflow compact kept exactly
 * `maxLines` rows, so the next append made `lines = maxLines + 1` and compacted
 * again. Once a file reached its cap, **every record rewrote the whole file**
 * (measured at 253–1003 ms per record on a 27 MB / 50 000-line attempts
 * sidecar, i.e. a per-turn stall for real sessions).
 *
 * This writer owns that logic once:
 *
 *   - append one JSON line per record, creating the agent dir when needed;
 *   - keep a hard cap: at rest the file never holds more than `maxLines` rows;
 *   - compact with a 10 % watermark (`sidecarCompactionPlan`), so
 *     `compactAt - keepAfterCompact` records pass between rewrites instead of
 *     every record paying one, while the newest rows are what survives;
 *   - never throw: the first failure warns once through `warn` (the caller owns
 *     the message) and later failures stay quiet, so a broken disk cannot spam
 *     the console or break a stream.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface SidecarCompactionPlan {
	/** Line count at which the next record triggers a compact. */
	compactAt: number;
	/** Rows kept by that compact: the cap minus its watermark. */
	keepAfterCompact: number;
}

/**
 * The watermark exists so the rewrite amortizes: a compact trims `maxLines / 10`
 * rows below the cap, which buys exactly that many appends before the next one
 * (the append after them triggers it). A cap of 50 000 rows therefore lets 5 000
 * records pass per rewrite — the 5 001st triggers the next — instead of every
 * record rewriting the file. Caps below 10 keep the whole cap because a smaller
 * trim would drop evidence for no measurable gain.
 */
export function sidecarCompactionPlan(maxLines: number): SidecarCompactionPlan {
	const watermark = Math.min(Math.floor(maxLines / 10), Math.max(0, maxLines - 1));
	return { compactAt: maxLines, keepAfterCompact: maxLines - watermark };
}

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
