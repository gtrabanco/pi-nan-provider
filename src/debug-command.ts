/**
 * `/nan-debug` command (issue #35) — deterministic, redacted evidence
 * collection following the `/nan-usage` precedent.
 *
 * Flow: parse → collect → write the redacted report locally → notify a preview.
 * The shareable zip is written only with `--emit` (the explicit confirmation
 * the issue asks for). `/v1/usage` is consulted only with `--window`, and it
 * stays permission-gated: the user invoked the command with that flag.
 */

import { join } from "node:path";
import { homedir as osHomedir } from "node:os";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { NAN_API_KEY_ENV, resolveStoredNanApiKey, tryResolveNanApiKeyViaRegistry } from "./api-key.ts";
import {
	DEBUG_USAGE_LINE,
	buildDebugReport,
	debugReportDirName,
	debugReportZipName,
	fetchDebugUsageWindow,
	packageVersion,
	parseDebugArgs,
	renderDebugReport,
	writeDebugReport,
	writeDebugZip,
	type DebugArgs,
	type DebugReport,
	type FetchUsageWindow,
} from "./debug-report.ts";
import {
	NAN_FEEDBACK_FILE,
	composeFeedbackDraft,
	feedbackRateLimit,
	findFeedbackTurn,
	formatFeedbackResult,
	recordFeedbackSend,
	readFeedbackSends,
	sendFeedback,
} from "./nan-feedback.ts";

export interface NanDebugCommandDeps {
	/** Injectable for tests; defaults to pi's agent dir. */
	agentDir?: string;
	/** Injectable clock for deterministic tests. */
	now?: () => Date;
	/** Injectable `GET /v1/usage` client for tests; defaults to the live call. */
	fetchUsage?: FetchUsageWindow;
	/** Injectable `POST /v1/feedback` transport for tests; defaults to the global fetch. */
	fetchFeedback?: typeof fetch;
	/** Injectable feedback send counter path; defaults to the agent dir file. */
	feedbackFile?: string;
	/** Injectable key resolution for tests. */
	resolveApiKey?: (ctx: ExtensionCommandContext) => Promise<string | undefined>;
	/** Injectable home directory for tests; defaults to the OS home. */
	homedir?: string;
}

async function defaultResolveApiKey(ctx: ExtensionCommandContext): Promise<string | undefined> {
	const registryKey = await tryResolveNanApiKeyViaRegistry(ctx.modelRegistry);
	return registryKey ?? resolveStoredNanApiKey() ?? (process.env[NAN_API_KEY_ENV] || undefined);
}

/**
 * Expand a leading `~` (or `~/`) against the home directory so the README
 * example `--out ~/evidence` writes where it says (EV-2026-11-11 A2).
 * Every other path passes through untouched.
 */
function expandHomePath(value: string, home: string): string {
	if (value === "~") return home;
	if (value.startsWith("~/")) return join(home, value.slice(2));
	return value;
}

function formatWait(ms: number): string {
	if (ms <= 0) return "now";
	const minutes = Math.ceil(ms / 60_000);
	return minutes >= 60 ? `${Math.ceil(minutes / 60)} h` : `${minutes} min`;
}

/**
 * `--report` mode (issue #103): locate one turn, compose the anonymous body,
 * print it, ask the human, and only then POST. Never touches the artifact
 * writer and never retries on its own.
 */
async function runFeedbackReport(
	args: DebugArgs,
	ctx: ExtensionCommandContext,
	deps: NanDebugCommandDeps,
	agentDir: string,
	now: Date,
): Promise<void> {
	const selector = args.report;
	if (selector === undefined) return;

	const apiKey = await (deps.resolveApiKey ?? defaultResolveApiKey)(ctx);
	if (!apiKey) {
		ctx.ui.notify("nan-debug --report needs a NaN API key (pi's stored credential for \"nan\" or NAN_API_KEY). Nothing was sent.", "warning");
		return;
	}

	let report: DebugReport;
	try {
		report = await buildDebugReport({
			agentDir,
			now,
			windowDays: args.windowDays,
			interval: args.interval,
			topic: args.topic,
			sessionsDir: join(agentDir, "sessions"),
		});
	} catch (error) {
		ctx.ui.notify(
			`nan-debug failed to read the evidence for --report: ${error instanceof Error ? error.message : String(error)}`,
			"warning",
		);
		return;
	}

	const turn = findFeedbackTurn(report.turns, selector);
	if (!turn) {
		const ids = report.turns.filter((entry) => entry.error !== null).slice(-5).map((entry) => entry.turn_id);
		ctx.ui.notify(
			`No turn matches "${selector}" in the last ${report.window.days}d. Use a turn_id from turns.jsonl, a response id, or "last" for the newest failed call${ids.length > 0 ? ` (failed ids: ${ids.join(", ")})` : " (no failed turn in this window)"}. Nothing was sent.`,
			"warning",
		);
		return;
	}

	const reporter = args.reporter ?? "agent";
	const feedbackFile = deps.feedbackFile ?? join(agentDir, NAN_FEEDBACK_FILE);
	const limit = feedbackRateLimit(readFeedbackSends(feedbackFile), reporter, now);
	if (!limit.allowed) {
		const wait = limit.resetHourMs > 0 ? limit.resetHourMs : limit.resetDayMs;
		ctx.ui.notify(
			`Feedback NOT sent: local send limit reached for reporter "${reporter}" (${limit.usedHour}/${limit.limitHour} in the last hour, ${limit.usedDay}/${limit.limitDay} in the last 24 h; retry in ${formatWait(wait)}). This guard counts this agent dir only.`,
			"warning",
		);
		return;
	}

	const draft = composeFeedbackDraft(turn, {
		type: args.feedbackType ?? "bug",
		reporter,
		clientVersion: packageVersion(),
	});
	ctx.ui.notify(`Feedback draft (not sent yet) — confirm to POST it to NaN:\n${draft.summary}`, "info");
	const confirmed = await ctx.ui.confirm("Send this feedback to NaN?", draft.summary);
	if (!confirmed) {
		ctx.ui.notify("Feedback cancelled: nothing sent.", "info");
		return;
	}

	const result = await sendFeedback({
		apiKey,
		body: draft.body,
		...(deps.fetchFeedback ? { fetchImpl: deps.fetchFeedback } : {}),
	});
	recordFeedbackSend(
		{
			sent_at: now.toISOString(),
			reporter,
			type: draft.body.type,
			model: draft.body.model ?? "",
			status: result.status,
			ok: result.ok,
		},
		feedbackFile,
	);
	ctx.ui.notify(formatFeedbackResult(result), result.ok ? "info" : "warning");
}

export function registerNanDebugCommand(pi: ExtensionAPI, deps: NanDebugCommandDeps = {}): void {
	pi.registerCommand("nan-debug", {
		description:
			"Collect a redacted NaN evidence report locally; --emit writes the shareable zip (/nan-debug help)",
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			if (args.trim().toLowerCase() === "help") {
				ctx.ui.notify(DEBUG_USAGE_LINE, "info");
				return;
			}

			const parsed = parseDebugArgs(args);
			if (!parsed.ok) {
				ctx.ui.notify(parsed.error, "warning");
				return;
			}

			const now = deps.now?.() ?? new Date();
			const agentDir = deps.agentDir ?? getAgentDir();

			if (parsed.args.report !== undefined) {
				await runFeedbackReport(parsed.args, ctx, deps, agentDir, now);
				return;
			}

			const sessionsDir = join(agentDir, "sessions");
			const apiKey = parsed.args.windowProvided
				? await (deps.resolveApiKey ?? defaultResolveApiKey)(ctx)
				: undefined;

			let rendered;
			try {
				const report = await buildDebugReport({
					agentDir,
					now,
					windowDays: parsed.args.windowDays,
					interval: parsed.args.interval,
					topic: parsed.args.topic,
					apiKey,
					includeUsage: parsed.args.windowProvided,
					fetchUsage: parsed.args.windowProvided ? (deps.fetchUsage ?? fetchDebugUsageWindow) : undefined,
					sessionsDir,
				});
				rendered = renderDebugReport(report, sessionsDir, {
					includePrompts: parsed.args.includePrompts,
					includeTools: parsed.args.includeTools,
				});
			} catch (error) {
				ctx.ui.notify(
					`nan-debug failed to collect the report: ${error instanceof Error ? error.message : String(error)}`,
					"warning",
				);
				return;
			}

			const explicitZipTarget = parsed.args.out ? expandHomePath(parsed.args.out, deps.homedir ?? osHomedir()) : undefined;
			const explicitZip = explicitZipTarget?.endsWith(".zip") ? explicitZipTarget : undefined;
			// Default names carry the emission timestamp (UTC) so consecutive runs
			// never overwrite each other; an explicit `--out` is respected verbatim.
			const outDir = explicitZip
				? explicitZip.replace(/\.zip$/, "")
				: (explicitZipTarget ?? join(agentDir, debugReportDirName(now)));
			const zipPath = explicitZip ?? (explicitZipTarget ? `${explicitZipTarget}.zip` : join(agentDir, debugReportZipName(now)));

			try {
				writeDebugReport(rendered.files, outDir);
				if (parsed.args.emit) writeDebugZip(rendered.files, zipPath, { includeUsageWindow: parsed.args.all });
			} catch (error) {
				ctx.ui.notify(
					`nan-debug wrote nothing: ${error instanceof Error ? error.message : String(error)}`,
					"warning",
				);
				return;
			}

			const message = parsed.args.emit
				? `${rendered.preview}\n→ zip written to ${zipPath}`
				: `${rendered.preview}\n→ local report: ${outDir}`;
			ctx.ui.notify(message, "info");
		},
	});
}
