/**
 * `/nan-debug` — the NaN vendor layer over `pi-provider-core`'s debug engine
 * (issue #138, retirement row r17).
 *
 * The core owns the debug engine: the report builder, renderer, writers, the
 * zip packer, the argument parser, the flexible-interval parser, the error
 * classifier and the usage-window fetch. This module is the NaN vocabulary and
 * the two vendor repairs the sweep's "zero intended behaviour change" scope
 * requires (D-138-10, measured 2026-12-29 against `pi-provider-core@1.12.1`):
 *
 *   1. **The `size_limit` error class.** The core classifies a
 *      `exceeds … gateway limit` message under a sixth `size_limit` class, so
 *      its `errors.byClass` / `metadata.error_summary.byClass` carry six keys.
 *      The published `#44`/`#116` reports pin five (`overflow`, `rate_limited`,
 *      `invalid_request`, `transport`, `other`); a `size_limit` error is
 *      folded into `other` here so the published artifact shape stays intact.
 *   2. **The artifact README wording.** The core's rendered README says
 *      `catalog generation metadata` where the published artifact says
 *      `catalog provenance` (`metadata.json` still carries the same `catalog`
 *      object). The vendor re-render re-applies the published phrase.
 *
 * Everything else is the core's, verbatim: the file names, the artifact
 * layout, the preview, the report types. The prefix keeps its published value
 * (`nan-debug-report`) through the profile's `sidecarPrefix`.
 */

import {
	DEFAULT_DEBUG_WINDOW_DAYS,
	MAX_DEBUG_WINDOW_DAYS,
	DEBUG_FEEDBACK_REPORTERS,
	DEBUG_FEEDBACK_TYPES,
	buildDebugReport as coreBuildDebugReport,
	classifyErrorMessage as coreClassifyErrorMessage,
	classifyErrorSubtype as coreClassifyErrorSubtype,
	debugCommandName as coreDebugCommandName,
	debugReportDirName as coreDebugReportDirName,
	debugReportPrefix as coreDebugReportPrefix,
	debugReportZipName as coreDebugReportZipName,
	debugUsageLine as coreDebugUsageLine,
	fetchDebugUsageWindow,
	findTerminalAttempt,
	packageVersion as corePackageVersion,
	parseDebugArgs as coreParseDebugArgs,
	parseFlexibleTime as coreParseFlexibleTime,
	parseGatewayError,
	renderDebugReport as coreRenderDebugReport,
	scrubHome,
	summarizeAttempts,
	writeDebugReport,
	writeDebugZip,
	type BuildDebugReportOptions,
	type DebugArgs,
	type DebugCounts,
	type DebugErrorClass,
	type DebugErrorRecord,
	type DebugErrorSubtype,
	type DebugFeedbackReporter,
	type DebugFeedbackType,
	type DebugRenderOptions,
	type DebugReport,
	type DebugTurn,
	type DebugWindow,
	type FetchUsageWindow,
	type ParseDebugArgsResult,
	type RenderedReport,
	type WriteDebugZipOptions,
} from "pi-provider-core";
import { ensureNanCoreInstalled } from "./core-connection.ts";

export {
	DEBUG_FEEDBACK_REPORTERS,
	DEBUG_FEEDBACK_TYPES,
	DEFAULT_DEBUG_WINDOW_DAYS,
	MAX_DEBUG_WINDOW_DAYS,
	fetchDebugUsageWindow,
	findTerminalAttempt,
	parseGatewayError,
	scrubHome,
	summarizeAttempts,
	writeDebugReport,
	writeDebugZip,
};
export type {
	BuildDebugReportOptions,
	DebugArgs,
	DebugCounts,
	DebugErrorClass,
	DebugErrorRecord,
	DebugErrorSubtype,
	DebugFeedbackReporter,
	DebugFeedbackType,
	DebugRenderOptions,
	DebugReport,
	DebugTurn,
	DebugWindow,
	FetchUsageWindow,
	ParseDebugArgsResult,
	RenderedReport,
	WriteDebugZipOptions,
};

/**
 * Published artifact prefix (`nan-debug-report-<timestamp>`). Kept as the
 * literal so a module that loads before the profile install still resolves it
 * (the profile's `sidecarPrefix: "nan"` answers the same value).
 */
export const NAN_DEBUG_REPORT_PREFIX = "nan-debug-report";

/**
 * Published usage line for `/nan-debug help` and parse errors. The core builds
 * this from the active profile (`debugUsageLine`), so the vendor keeps the NaN
 * literal: it is the same text the core composes for the `nan` profile and it
 * resolves even when the module loads before the profile install.
 */
export const DEBUG_USAGE_LINE =
	"Usage: /nan-debug [topic] [--window N] [--interval FLEXIBLE] [--out file] [--emit] [--include-prompts] [--include-tools] [--all] — collects a redacted NaN evidence report locally; --emit writes the shareable zip.\n\n" +
	"Feedback: /nan-debug --report <turn-id|last> [--type bug|feature|model_quality|docs|billing|other] [--reporter human|agent] [--window N | --interval FLEXIBLE] — prints an anonymous draft from one turn and sends it to POST /v1/feedback only after your confirmation; --window/--interval bound the evidence window the turn is looked up in.\n\n" +
	"Content flags: default shares no prompt/response/tool content; --include-prompts embeds raw transcripts; --include-tools also keeps tool calls/results; --all equals both plus usage_window.json.\n\n" +
	"Intervals: '5min', '2h', '3d', '1mes', '2026-11-10 - 2026-11-11 17:30', '10:30 - 11:00', '2026-11-10 -', max 90 days, mutually exclusive with --window.";

/**
 * The core's debug vocabulary readers call `activeProfile()` (the profile is
 * what names the command, the sidecar prefix and the env family). The vendor
 * wraps each entrypoint with the idempotent install so a caller that did not
 * boot through `index.ts` (a test, a direct consumer) still gets the `nan`
 * vocabulary — the same ensure `usage.ts` / `provider-factory.ts` carry.
 */
export function debugReportPrefix(): string {
	ensureNanCoreInstalled();
	return coreDebugReportPrefix();
}

export function debugCommandName(): string {
	ensureNanCoreInstalled();
	return coreDebugCommandName();
}

export function debugUsageLine(): string {
	ensureNanCoreInstalled();
	return coreDebugUsageLine();
}

export function debugReportDirName(now: Date, platform: NodeJS.Platform = process.platform): string {
	ensureNanCoreInstalled();
	return coreDebugReportDirName(now, platform);
}

export function debugReportZipName(now: Date): string {
	ensureNanCoreInstalled();
	return coreDebugReportZipName(now);
}

export function packageVersion(): string {
	return corePackageVersion();
}

export function parseDebugArgs(input: string): ParseDebugArgsResult {
	ensureNanCoreInstalled();
	return coreParseDebugArgs(input);
}

export function parseFlexibleTime(input: string, now: Date): DebugWindow | { ok: false; error: string } {
	ensureNanCoreInstalled();
	return coreParseFlexibleTime(input, now);
}

export function classifyErrorSubtype(message: string | undefined): DebugErrorSubtype | null {
	return coreClassifyErrorSubtype(message);
}

/** The published error-classification surface of the report artifact. */
const PUBLISHED_ERROR_CLASSES: readonly DebugErrorClass[] = [
	"overflow",
	"rate_limited",
	"invalid_request",
	"transport",
	"other",
];

type ByClassMap = Record<string, number>;

/**
 * Fold the core's sixth (`size_limit`) class into `other` so the published
 * five-key `byClass` shape holds (D-138-10 #1). A report that already has
 * only the published keys passes through unchanged.
 */
function publishedByClass(byClass: ByClassMap): Record<DebugErrorClass, number> {
	const folded: ByClassMap = {};
	for (const kind of PUBLISHED_ERROR_CLASSES) folded[kind] = byClass[kind] ?? 0;
	folded["other"] = (folded["other"] ?? 0) + (byClass["size_limit"] ?? 0);
	return folded as Record<DebugErrorClass, number>;
}

function repairCounts(counts: DebugCounts): DebugCounts {
	return {
		...counts,
		errors: { total: counts.errors.total, byClass: publishedByClass(counts.errors.byClass as ByClassMap) },
	};
}

function repairMetadata(metadata: DebugReport["metadata"]): DebugReport["metadata"] {
	const raw = metadata as unknown as Record<string, unknown>;
	const errorSummary = raw["error_summary"] as { total: number; byClass: ByClassMap } | undefined;
	if (!errorSummary) return metadata;
	return {
		...raw,
		error_summary: { total: errorSummary.total, byClass: publishedByClass(errorSummary.byClass) },
	} as unknown as DebugReport["metadata"];
}

/**
 * Build a NaN debug report through the core and restore the published
 * five-key error-class shape (D-138-10 #1).
 *
 * Named `nanBuildDebugReport` so the retired engine symbol stays gone from
 * this module (sweep row r17): the core owns `buildDebugReport`.
 */
export async function nanBuildDebugReport(options: BuildDebugReportOptions = {}): Promise<DebugReport> {
	ensureNanCoreInstalled();
	const report = await coreBuildDebugReport(options);
	return {
		...report,
		counts: repairCounts(report.counts),
		metadata: repairMetadata(report.metadata),
	};
}

/** The published artifact README phrase for the metadata's catalog block. */
const PUBLISHED_CATALOG_PHRASE = "catalog provenance";
const CORE_CATALOG_PHRASE = "catalog generation metadata";

/**
 * Render a report through the core, re-applying the published README wording
 * (D-138-10 #2) and the five-key `byClass` shape in `metadata.json`.
 *
 * Named `nanRenderDebugReport` so the retired engine symbol stays gone (r17).
 */
export function nanRenderDebugReport(
	report: DebugReport,
	sessionsDir?: string,
	options: DebugRenderOptions = {},
): RenderedReport {
	const rendered = coreRenderDebugReport(report, sessionsDir, options);
	const files: Record<string, string> = { ...rendered.files };
	const readme = files["README.md"];
	if (readme !== undefined) files["README.md"] = readme.replaceAll(CORE_CATALOG_PHRASE, PUBLISHED_CATALOG_PHRASE);
	const metadataJson = files["metadata.json"];
	if (metadataJson !== undefined) {
		const metadata = JSON.parse(metadataJson) as Record<string, unknown>;
		const errorSummary = metadata["error_summary"] as { total: number; byClass: ByClassMap } | undefined;
		if (errorSummary) {
			errorSummary.byClass = publishedByClass(errorSummary.byClass);
			files["metadata.json"] = `${JSON.stringify(metadata, null, 2)}\n`;
		}
	}
	return { files, preview: rendered.preview };
}

/**
 * Map a raw error message to the published five-key class. `size_limit` is a
 * core-only sixth class; the vendor folds it into `other` (D-138-10 #1).
 */
export function classifyErrorMessage(message: string | undefined): DebugErrorClass | null {
	const kind = coreClassifyErrorMessage(message);
	if (kind === null) return null;
	return kind === ("size_limit" as DebugErrorClass) ? "other" : kind;
}
