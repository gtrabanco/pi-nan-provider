/**
 * `/nan-debug` command — the NaN vendor layer over `pi-provider-core`'s debug
 * command adapter (issue #138, retirement row r17).
 *
 * The core owns the command: the handler, the argument validation, the report
 * write, the emit zip and the `--report` feedback gate. This module only wires
 * the NaN vendor vocabulary the core reads through the profile:
 *
 *   - the command name `/nan-debug` (the core's `debugCommandName()` reads the
 *     profile id);
 *   - the feedback send-counter path the NaN layer persists
 *     (`nan-feedback-sends.jsonl`, `nan-feedback.ts`): the core's default
 *     resolves `<sidecarPrefix>-feedback-sends.jsonl`, which is the same file,
 *     so the vendor seam passes the path explicitly only when a caller injects
 *     one (`feedbackPath`, or the vendor's `feedbackFile` alias);
 *   - the vendor report surface (`./debug-report.ts`) so the published
 *     five-key `byClass` shape and README wording stay intact (D-138-10).
 *
 * The retired engine body (`registerNanDebugCommand`) is gone: `index.ts` and
 * the suites call `nanRegisterDebugCommand` here, which registers the core
 * adapter with the NaN vocabulary.
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { registerDebugCommand, type DebugCommandDeps } from "pi-provider-core";
import { ensureNanCoreInstalled } from "./core-connection.ts";
import { NAN_FEEDBACK_FILE } from "./nan-feedback.ts";
import { NAN_DEBUG_REPORT_PREFIX, DEBUG_USAGE_LINE, debugCommandName } from "./debug-report.ts";

export interface NanDebugCommandDeps extends DebugCommandDeps {
	/**
	 * The NaN feedback send counter path (this package's file name). The core
	 * default (`<sidecarPrefix>-feedback-sends.jsonl`) resolves the same
	 * `nan-feedback-sends.jsonl`, so this seam only overrides it when set.
	 */
	feedbackFile?: string;
}

/**
 * Register `/nan-debug` on the core command adapter, keeping the NaN vendor
 * vocabulary: the command name from the profile and the feedback counter path
 * from `nan-feedback.ts`.
 *
 * Named `nanRegisterDebugCommand` so the retired engine symbol stays gone
 * (sweep row r17): the core owns `registerDebugCommand`.
 */
export function nanRegisterDebugCommand(pi: ExtensionAPI, deps: NanDebugCommandDeps = {}): void {
	// The core command reads the profile (command name + feedback sidecar file).
	// The idempotent ensure keeps a direct caller (test, consumer) honest — the
	// same guard `usage.ts` / `provider-factory.ts` carry.
	ensureNanCoreInstalled();
	const { feedbackFile, ...rest } = deps;
	const coreDeps: DebugCommandDeps = {
		...rest,
		...(feedbackFile !== undefined ? { feedbackPath: feedbackFile } : {}),
	};
	registerDebugCommand(pi, debugCommandName(), coreDeps);
}

export { debugCommandName, registerDebugCommand, NAN_DEBUG_REPORT_PREFIX, DEBUG_USAGE_LINE, NAN_FEEDBACK_FILE };

export type { DebugCommandDeps, ExtensionAPI, ExtensionCommandContext };
