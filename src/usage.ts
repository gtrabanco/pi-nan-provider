/**
 * `/nan-usage` — the NaN usage command on the core engine.
 *
 * The engine (usage fetch, window parsing, credits-first render, argument
 * completions) lives in `pi-provider-core` and is consumed from here. Two
 * pieces stay vendor-side, each for a recorded reason:
 *
 * - `formatUsageError` carries the provider's login vocabulary: the fix-it
 *   path names pi's command for this provider (`/login nan`) and the NaN env
 *   var, which the core's profile-generic message loses.
 * - `fetchUsageReport` resolves the base URL through the vendor's own
 *   validated resolver (`src/base-url.ts`, the one transport rule for every
 *   NaN surface) before delegating; the test contract keeps the env override
 *   working from a bare import, so the profile seams install first.
 *
 * The NaN data the core does not own is injected at registration: the quota
 * table (`MODEL_QUOTAS`, from https://nan.builders/docs/models, checked
 * 2026-09-29) and the GPU CLI executor for the silent balance/jobs
 * enrichment (issue #120). The command name derives from the active profile.
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import {
	buildStaticUsageMessage,
	buildUsageMessage,
	parseUsageArgs,
	resolveGpuApiKey,
	resolveProviderApiKeyFromRegistry,
	tryResolveProviderApiKeyViaRegistry,
	usageLine,
	type GpuExec,
	type GpuUsageStatus,
	type ModelQuota,
	type UsageCommandOptions,
	type UsageFetchError,
} from "pi-provider-core";
import { ProviderGpuCli } from "pi-provider-core";
import { fetchUsageReport as coreFetchUsageReport, MAX_USAGE_WINDOW_DAYS, USAGE_TIMEOUT_MS } from "pi-provider-core";
import { formatThousands } from "pi-provider-core";
import { ensureNanCoreInstalled } from "./core-connection.ts";
import { resolveValidatedBaseUrl } from "pi-provider-core";
// The NaN env name is stable through the profile (`envPrefix: "NAN"`):
// kept as a literal so a module that loads before the profile install still reads it.
const NAN_API_KEY_ENV = "NAN_API_KEY";

export type {
	FetchUsageResult,
	GpuUsageStatus,
	ModelQuota,
	UsageAllTime,
	UsageCredits,
	UsageFetchError,
	UsageModelTotals,
	UsageReport,
	UsageTotals,
	UsageWindow,
} from "pi-provider-core";
export type { FetchUsageOptions, UsageArgs } from "pi-provider-core";

export {
	buildStaticUsageMessage,
	buildUsageMessage,
	currentMonthWindow,
	formatTokens,
	MAX_USAGE_WINDOW_DAYS,
	parseUsageArgs,
	rollingWindow,
	USAGE_PATH as NAN_USAGE_PATH,
	USAGE_TIMEOUT_MS,
	usageLine,
} from "pi-provider-core";

/**
 * Request-count rendering: a partial request is not a request (truncate),
 * through the shared thousands primitive (issue #68).
 */
export function formatCount(n: number): string {
	return formatThousands(Math.trunc(n));
}

// ── Known quota limits per model (from NaN docs) ──────────────────────────

/**
 * NaN's documented quota table. The core ships no row of its own: the provider
 * declares its caps here and the command renders them.
 */
export const MODEL_QUOTAS: readonly ModelQuota[] = [
	{
		model: "deepseek-v4-flash",
		label: "DeepSeek V4 Flash",
		monthlyCap: 3_000_000_000,
	},
	{
		model: "mimo-v2.6-flash",
		label: "MiMo V2.6 Flash",
		monthlyCap: 1_000_000_000,
	},
	{
		model: "qwen3.6",
		label: "Qwen 3.6",
		monthlyCap: 0,
	},
	{
		model: "gemma4",
		label: "Gemma 4",
		monthlyCap: 0,
	},
	{
		model: "qwen3.8-flash",
		label: "Qwen 3.8 Flash",
		monthlyCap: 500_000_000,
	},
	{
		model: "glm5.3-flash",
		label: "GLM 5.3 Flash",
		monthlyCap: 2_000_000_000,
	},
	{
		model: "glm5.3",
		label: "GLM 5.3",
		monthlyCap: 3_000_000_000,
		rollingWindowCap: 400_000_000,
		rollingWindowHours: 4,
	},
];

/**
 * Map an endpoint/transport failure to an actionable message. The fix-it path
 * names pi's login command for this provider and the NaN env var — the vendor
 * vocabulary the core's profile-generic message does not carry.
 */
export function formatUsageError(error: UsageFetchError): string {
	const { status, retryAfterSeconds, detail } = error;
	const suffix = detail ? ` (${detail})` : "";
	if (status === 401)
		return `NaN rejected the API key (401). Run /login nan or set ${NAN_API_KEY_ENV} to a valid key${suffix}.`;
	if (status === 404) return `NaN has no usage identity for this account (404): nothing to report${suffix}.`;
	if (status === 429) {
		const wait = retryAfterSeconds === undefined ? "a few" : String(retryAfterSeconds);
		return `Rate limited by /usage (429): retry in ${wait}s — 30 requests/min, separate from the model endpoints${suffix}.`;
	}
	if (status === 409)
		return `The API key alias is reserved for a service key (409); usage is not reported for it${suffix}.`;
	if (status === 400) return `NaN rejected the /usage parameters (400)${suffix}.`;
	if (status !== undefined && status >= 500)
		return `NaN /usage is failing (HTTP ${status})${suffix}. Try again shortly.`;
	return `Could not fetch NaN usage${suffix}.`;
}

/** `fetchUsageReport` over the core transport with the vendor base-URL rule. */
export function fetchUsageReport(
	options: Parameters<typeof coreFetchUsageReport>[0],
): ReturnType<typeof coreFetchUsageReport> {
	ensureNanCoreInstalled();
	return coreFetchUsageReport({
		...options,
		baseUrl: options.baseUrl ?? resolveValidatedBaseUrl(),
	});
}

/**
 * Static quota table (the no-API-key answer). The core's
 * `buildStaticUsageMessage` takes the quota table explicitly — the core ships
 * no rows of its own — so this NaN wrapper hands it `MODEL_QUOTAS`.
 */
export function buildStaticMessage(now = new Date()): string {
	ensureNanCoreInstalled();
	return buildStaticUsageMessage(MODEL_QUOTAS, now);
}

/** Readable shorthand for the NaN command options (core shape plus the CLI executor). */
export type NanUsageCommandOptions = Omit<UsageCommandOptions, "quotas"> & {
	/** Optional GPU CLI executor for the silent balance/jobs enrichment (issue #120). */
	gpuExec?: GpuExec;
	/** Timeout for that optional CLI status read. */
	gpuTimeoutMs?: number;
};

/**
 * Register `/nan-usage` on the core engine with the NaN quota table injected.
 * The command name comes from the active profile (`nan-usage`). A direct call
 * from tests or consumers installs the seams first — the same idempotent
 * ensure the factory and the pi entrypoint carry.
 */
export function registerNanUsageCommand(pi: ExtensionAPI, options: NanUsageCommandOptions = {}): void {
	if (typeof pi.registerCommand !== "function") return;
	ensureNanCoreInstalled();

	const resolveApiKey =
		options.resolveApiKey ??
		(async (ctx: ExtensionCommandContext): Promise<string | undefined> => {
			const registryKey = await tryResolveProviderApiKeyViaRegistry(ctx.modelRegistry);
			return resolveProviderApiKeyFromRegistry(ctx.modelRegistry) ?? resolveGpuApiKey(registryKey);
		});

	pi.registerCommand("nan-usage", {
		description: "Show NaN token usage vs monthly caps, window/all-time totals, and time until billing reset",
		getArgumentCompletions: (argumentPrefix: string) => {
			const prefix = argumentPrefix.trim().toLowerCase();
			const items = [
				{ value: "", label: "(current month)", description: "Usage for the current UTC month" },
				{ value: "7", label: "7", description: "Rolling 7-day window" },
				{ value: "30", label: "30", description: "Rolling 30-day window" },
				{ value: "90", label: "90", description: "Rolling 90-day window (API maximum)" },
				{ value: "help", label: "help", description: "Show the usage line" },
			];
			const filtered = items.filter((item) => item.value.startsWith(prefix));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const tokens = args.trim().split(/\s+/).filter(Boolean);
			const parsed = parseUsageArgs(tokens);

			if (parsed.kind === "help") {
				ctx.ui.notify(usageLine(), "info");
				return;
			}
			if (parsed.kind === "invalid") {
				ctx.ui.notify(parsed.message, "warning");
				return;
			}

			const apiKey = await resolveApiKey(ctx);
			if (!apiKey) {
				ctx.ui.notify(buildStaticMessage(), "info");
				return;
			}
			// The dedicated read uses the SAME personal key (2026-12-21 correction,
			// NaN support); resolveGpuKey only lets tests force the degraded state.
			const gpuKey = options.resolveGpuKey?.() ?? apiKey;

			ctx.ui.notify("Fetching usage from GET /v1/usage ...", "info");
			const result = await fetchUsageReport({
				apiKey,
				window: parsed.window,
				...(gpuKey ? { dedicatedApiKey: gpuKey } : {}),
				...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
			});
			let gpuStatus: GpuUsageStatus | undefined;
			if (result.ok && options.gpuExec) {
				try {
					const cli = new ProviderGpuCli({ exec: options.gpuExec, timeoutMs: options.gpuTimeoutMs ?? 3000 });
					const raw = await cli.status();
					gpuStatus = {
						...(typeof raw.currency === "string" ? { currency: raw.currency } : {}),
						...(typeof raw.available_micros === "number" && Number.isSafeInteger(raw.available_micros)
							? { available_micros: raw.available_micros }
							: {}),
						...(raw.active_jobs !== undefined ? { active_jobs: raw.active_jobs as number | unknown[] } : {}),
					};
					if (gpuStatus.available_micros === undefined && gpuStatus.active_jobs === undefined) gpuStatus = undefined;
				} catch {
					gpuStatus = undefined;
				}
			}
			ctx.ui.notify(
				result.ok
					? buildUsageMessage(result.report, {
							...(result.dedicated && gpuKey ? { dedicatedEndpoints: result.dedicated } : {}),
							...(gpuStatus ? { gpuStatus } : {}),
						})
					: formatUsageError(result.error),
				result.ok ? "info" : "warning",
			);
		},
	});
}
