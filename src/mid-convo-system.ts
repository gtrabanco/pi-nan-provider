/**
 * Mid-conversation system messages (issue #58) — the NaN vendor layer over
 * `pi-provider-core`'s guard (issue #138, retirement row 13; issue #140).
 *
 * The core owns the guard, the kill-switch resolution, the compat application
 * and the repair predicate: `withMidConvoSystemGuard`,
 * `resolveMidConvoSystemSetting`, `applyMidConvoSystemSetting`,
 * `hasMidConversationSystemMessages`, `midConvoRepairApplies` all re-export
 * from `pi-provider-core@1.12.2`, whose lazy stream now exposes `result()` so
 * the core's own overflow classifier composes above it (the D-138-04 survivor
 * reason is gone: upstream #40 shipped in 1.12.2).
 *
 * What stays here is the NaN vocabulary and one timing repair:
 *
 *   - the historical env name (`NAN_MIDCONVO_SYSTEM`, the profile's env family
 *     resolves the same candidate first) and the sidecar name
 *     (`nan-mid-convo-system.jsonl`);
 *   - the synchronous repair-receipt sink: the core's
 *     `createMidConvoCollapseFileSink` resolves its path through an async
 *     function, so a row would land a tick after `record()` returns; the #77
 *     contract ("the row exists on disk when the turn ends") and the bounded
 *     sink contract need it on disk when `record()` returns. The vendor sink
 *     passes a sync resolver to the core's `createBoundedJsonlSink`, so the
 *     compaction plan arithmetic stays the core's.
 */

import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
	createBoundedJsonlSink,
	applyMidConvoSystemSetting,
	hasMidConversationSystemMessages,
	midConvoRepairApplies,
	resolveMidConvoSystemSetting,
	withMidConvoSystemGuard,
	type MidConvoCollapseRecord,
	type MidConvoCollapseSink,
	type MidConvoSystemGuardOptions,
} from "pi-provider-core";

export {
	applyMidConvoSystemSetting,
	hasMidConversationSystemMessages,
	midConvoRepairApplies,
	resolveMidConvoSystemSetting,
	withMidConvoSystemGuard,
};
export type { MidConvoCollapseRecord, MidConvoCollapseSink, MidConvoSystemGuardOptions };

/** Read-time kill-switch: `0`/`false`/`no` disables, `1`/`true`/`on` forces. */
export const MID_CONVO_SYSTEM_ENV = "NAN_MIDCONVO_SYSTEM";

/** Sidecar file name inside pi's agent dir, next to the other NaN artifacts. */
export const MID_CONVO_SYSTEM_LOG_FILE = "nan-mid-convo-system.jsonl";

/** Rows kept after a compact: newest first-in, oldest dropped. */
export const MID_CONVO_SYSTEM_LOG_MAX_LINES = 5_000;

/** The sidecar path for the current pi agent dir. */
export function defaultMidConvoCollapsePath(): string {
	return join(getAgentDir(), MID_CONVO_SYSTEM_LOG_FILE);
}

/**
 * File sink: append one JSON line per repair, keeping the file bounded by
 * `maxLines` (the compact keeps the newest rows and amortizes the rewrite —
 * issue #77; mirrors the response-ray sink, issue #35 S11). Never throws — the
 * first failure warns once, then stays quiet, so a broken disk can neither break
 * a turn nor spam the console.
 *
 * Synchronous path: the row is on disk when `record()` returns (the core's
 * `createMidConvoCollapseFileSink` awaits its path and would land a tick later).
 */
export function createMidConvoCollapseFileSink(
	filePath?: string,
	options: { maxLines?: number } = {},
): MidConvoCollapseSink {
	return createBoundedJsonlSink({
		resolvePath: () => filePath ?? defaultMidConvoCollapsePath(),
		maxLines: options.maxLines ?? MID_CONVO_SYSTEM_LOG_MAX_LINES,
		warn: (error) =>
			console.warn(
				`[pi-nan-provider] could not persist the mid-conversation system-message repair (${error instanceof Error ? error.message : String(error)}); streams continue.`,
			),
	});
}
