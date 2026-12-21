/**
 * `/nan-usage` — slash command: NaN token usage merged with the documented
 * quota limits.
 *
 * Data source: NaN's `GET /v1/usage` (OpenAPI tag "Usage",
 * https://nan.builders/docs/api#tag/usage), authenticated with the same
 * personal API key used for chat (`Authorization: Bearer`) — pi's stored
 * credential (`/login nan`) or `NAN_API_KEY`.
 *
 * This replaced the previous dashboard flow, which needed a NaN CLI session
 * cookie (`nan auth login` → `~/.config/nan/session.json`). `/usage` is
 * member-scoped and API-key authed, so no CLI login is involved anymore
 * (NaN docs, checked 2026-09-27).
 *
 * The endpoint reports consumption, never caps: quotas below come from
 * https://nan.builders/docs/models (checked 2026-09-29) and are merged with
 * the returned per-model totals. mimo-v2.5 has no row: NaN removed it from
 * the docs (checked 2026-09-29), so a cap for it would have no source —
 * historical consumption still appears under the undocumented-models section.
 * `/usage` returns daily rows (paginated) plus
 * `totals` covering the whole requested window — max 90 inclusive days, wider
 * windows are rejected with 400 — so the command reads `totals.by_model` and
 * asks for a single-row page. Rate limit: 30 requests/min, separate from the
 * model endpoints.
 */

import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from "@earendil-works/pi-coding-agent";
import {
  PROVIDER_ATTRIBUTION_HEADER,
  providerAttributionEnabled,
  providerAttributionHeaderValue,
} from "./attribution.ts";
import {
  NAN_API_KEY_ENV,
  resolveGpuApiKey,
  resolveNanApiKey,
  tryResolveNanApiKeyViaRegistry,
} from "./api-key.ts";
import { resolveValidatedBaseUrl } from "./base-url.ts";
import { formatThousands } from "./value-utils.ts";
import {
  fetchDedicatedEndpoints,
  type DedicatedEndpoint,
} from "./gpu/dedicated.ts";
import { NanGpuCli, type NanGpuExec } from "./gpu/cli.ts";
import { formatMicrosSpanish } from "./gpu/policy.ts";

// ── Known quota limits per model (from NaN docs) ──────────────────────────

export interface ModelQuota {
  /** Model ID as used in API calls. */
  model: string;
  /** Human-readable name. */
  label: string;
  /** Monthly token cap (0 = uncapped). */
  monthlyCap: number;
  /** Rolling 4h window cap in tokens (0 = none). */
  rollingWindowCap: number;
  /** Rolling window duration in hours. */
  rollingWindowHours: number;
}

export const MODEL_QUOTAS: readonly ModelQuota[] = [
  {
    model: "deepseek-v4-flash",
    label: "DeepSeek V4 Flash",
    monthlyCap: 3_000_000_000,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "mimo-v2.6-flash",
    label: "MiMo V2.6 Flash",
    monthlyCap: 1_000_000_000,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "qwen3.6",
    label: "Qwen 3.6",
    monthlyCap: 0,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "gemma4",
    label: "Gemma 4",
    monthlyCap: 0,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "qwen3.8-flash",
    label: "Qwen 3.8 Flash",
    monthlyCap: 500_000_000,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "glm5.3-flash",
    label: "GLM 5.3 Flash",
    monthlyCap: 2_000_000_000,
    rollingWindowCap: 0,
    rollingWindowHours: 0,
  },
  {
    model: "glm5.3",
    label: "GLM 5.3",
    monthlyCap: 3_000_000_000,
    rollingWindowCap: 400_000_000,
    rollingWindowHours: 4,
  },
];

// ── GET /v1/usage types ───────────────────────────────────────────────────

export interface UsageModelTotals {
  model: string;
  prompt_tokens: number;
  /** Cached input tokens (part of `prompt_tokens`, not added to `total_tokens`). 2026-11-11 onward. */
  cached_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  api_requests: number;
  /** Credits billed on this model in the window, one decimal. 2026-11-10 onward. */
  credits: number;
}

export interface UsageTotals {
  prompt_tokens: number;
  /** Cached input tokens (part of `prompt_tokens`, not added to `total_tokens`). 2026-11-11 onward. */
  cached_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  api_requests: number;
  /** Credits billed in the window, one decimal. 2026-11-10 onward. */
  credits: number;
  by_model: UsageModelTotals[];
}

export interface UsageAllTime {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  api_requests: number;
  /** When the all-time summary was last computed, ISO 8601 UTC. */
  cached_at: string | null;
}

export interface UsageCredits {
  /** Start of the current billing period (UTC). */
  period_start: string;
  /** End of the current billing period (UTC), when the allowance renews. */
  period_end: string;
  /** Credits included in your plan for this period. */
  allowance: number;
  /** Credits used from the allowance this period. */
  used: number;
  /** Credits left in the allowance this period. Pack credits are not included. */
  remaining: number;
  /** Credits left in your purchased packs, used once the allowance runs out. */
  pack_credits: number;
  /** When your pack credits expire, or `null` without pack credits. */
  pack_expires_at: string | null;
  /** `true` while your subscription is not active (e.g. failed payment). */
  frozen: boolean;
}

export interface UsageReport {
  object: "usage.report";
  /** First day of the window actually served (after clamping). */
  start_date: string;
  /** Last day of the window actually served (after clamping). */
  end_date: string;
  /** Daily (date, model) rows — paginated; unused here (totals cover the window). */
  data: unknown[];
  totals: UsageTotals;
  /** Lifetime usage, always present. */
  all_time: UsageAllTime;
  has_more: boolean;
  next_cursor: string | null;
  /** Current billing period credits, or `null` if not billed in credits. */
  credits: UsageCredits | null;
}

export interface UsageFetchError {
  /** HTTP status when the endpoint answered with an error. */
  status?: number;
  /** `Retry-After` seconds, present on 429. */
  retryAfterSeconds?: number;
  /** Endpoint or transport detail (error message / provider message). */
  detail?: string;
}

export type FetchUsageResult =
  | { ok: true; report: UsageReport; dedicated?: DedicatedEndpoint[] }
  | { ok: false; error: UsageFetchError };

export interface GpuUsageStatus {
  currency?: string;
  available_micros?: number;
  active_jobs?: number | unknown[];
}

/**
 * NaN's usage endpoint path (OpenAPI tag "Usage"), API-key authed. The base
 * resolves live through the shared validated resolver (NAN_BASE_URL), so a
 * proxy/gateway override applies to usage like every other surface.
 */
export const NAN_USAGE_PATH = "/usage";
export const USAGE_TIMEOUT_MS = 10_000;
/** The endpoint rejects windows wider than 90 inclusive days with 400. */
export const MAX_USAGE_WINDOW_DAYS = 90;

const USAGE_LINE =
  "Usage: /nan-usage [days] — days 1-90 (default: the current UTC month, matching the monthly caps). /nan-usage help";

// ── Time helpers ──────────────────────────────────────────────────────────

export interface UsageWindow {
  /** Inclusive start, `YYYY-MM-DD` UTC. */
  start: string;
  /** Inclusive end, `YYYY-MM-DD` UTC. */
  end: string;
  /** Inclusive day count. */
  days: number;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string): number {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

function formatDuration(ms: number): string {
  if (ms <= 0) return "already reset";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

function getNextBillingReset(now = new Date()): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return new Date(Date.UTC(year, month + 1, 0, 0, 0, 0));
}

function resetLine(now = new Date()): string {
  const resetDate = getNextBillingReset(now);
  const timeUntilReset = resetDate.getTime() - now.getTime();
  return `⏱️  Next billing reset: ${isoDate(resetDate)} UTC (${formatDuration(timeUntilReset)})`;
}

/** Default window: the current UTC month, so usage lines up with the monthly caps. */
export function currentMonthWindow(now = new Date()): UsageWindow {
  const start = isoDate(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
  );
  const end = isoDate(now);
  return { start, end, days: daysBetween(start, end) };
}

/** Rolling window of `days` inclusive days ending today (UTC), clamped to 1–90. */
export function rollingWindow(days: number, now = new Date()): UsageWindow {
  const span = Math.min(Math.max(Math.trunc(days), 1), MAX_USAGE_WINDOW_DAYS);
  const start = isoDate(new Date(now.getTime() - (span - 1) * 86_400_000));
  const end = isoDate(now);
  return { start, end, days: daysBetween(start, end) };
}

export type UsageArgs =
  | { kind: "window"; window: UsageWindow }
  | { kind: "help" }
  | { kind: "invalid"; message: string };

/** Parse the optional `/nan-usage [days]` argument. */
export function parseUsageArgs(
  tokens: readonly string[],
  now = new Date(),
): UsageArgs {
  if (tokens.length === 0)
    return { kind: "window", window: currentMonthWindow(now) };
  if (tokens.length === 1) {
    const token = tokens[0]!;
    if (["help", "-h", "--help"].includes(token.toLowerCase()))
      return { kind: "help" };
    if (/^\d+$/.test(token)) {
      const days = Number(token);
      if (days >= 1 && days <= MAX_USAGE_WINDOW_DAYS)
        return { kind: "window", window: rollingWindow(days, now) };
    }
  }
  return {
    kind: "invalid",
    message: `Unknown argument "${tokens.join(" ")}". ${USAGE_LINE}`,
  };
}

// ── Formatting helpers ────────────────────────────────────────────────────

export function formatTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Locale-independent thousands separator (request counts). */
export function formatCount(n: number): string {
  return formatThousands(Math.trunc(n));
}

// ── Message builders ──────────────────────────────────────────────────────

/** Static quota table — shown when no API key resolves. */
export function buildStaticMessage(now = new Date()): string {
  const lines: string[] = [
    "📊 NaN Quota Status (static limits)",
    "",
    resetLine(now),
    "",
    "Model                        Monthly Cap",
    "─".repeat(45),
  ];

  for (const quota of MODEL_QUOTAS) {
    const capStr =
      quota.monthlyCap > 0 ? formatTokens(quota.monthlyCap) : "uncapped";
    const rollingStr =
      quota.rollingWindowCap > 0
        ? ` (rolling ${formatTokens(quota.rollingWindowCap)}/${quota.rollingWindowHours}h)`
        : "";

    lines.push(`${quota.label.padEnd(28)} ${capStr}${rollingStr}`);
  }

  lines.push(
    "",
    `💡 Set ${NAN_API_KEY_ENV} or run \`/login nan\` to see real usage (GET /v1/usage).`,
  );
  return lines.join("\n");
}

/** Format a credit value — integer or one decimal. */
function formatCredits(value: number): string {
  return Number.isInteger(value) ? String(value) : `${value}`;
}

/** Credits progress bar: fills based on percentage, width N. */
function creditsBar(pct: number, width = 20): string {
  const clamped = Math.min(Math.max(pct, 0), 100);
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;
  return `[${"█".repeat(filled)}${"░".repeat(empty)}]`;
}

/** Format a model's usage row: "model · X.XM in / YM cached / Z.ZM out · W (cr)" */
function modelRow(m: UsageModelTotals): string {
  const inM = (m.prompt_tokens / 1_000_000).toFixed(1);
  const cacheM = (m.cached_tokens / 1_000_000).toFixed(1);
  const outM = (m.completion_tokens / 1_000_000).toFixed(1);
  const cr = formatCredits(m.credits ?? 0);
  return `  ${m.model} · ${inM}M in / ${cacheM}M cached / ${outM}M out · ${cr} (cr)`;
}

/** Dedicated GPU section for /nan-usage (issue #120): endpoints and optional CLI balance/jobs. */
export function buildGpuUsageSection(
  endpoints?: readonly DedicatedEndpoint[],
  gpuStatus?: GpuUsageStatus,
): string | undefined {
  const lines: string[] = [];
  if (endpoints && endpoints.length > 0) {
    lines.push("🖥️  Dedicated GPU");
    lines.push("  Endpoints (GET /dedicated/v1/models):");
    for (const endpoint of endpoints) {
      const created =
        typeof endpoint.created === "number"
          ? new Date(endpoint.created * 1000).toISOString().slice(0, 10)
          : "date ?";
      lines.push(
        `  ${endpoint.id}${endpoint.base_model ? ` · ${endpoint.base_model}` : " · legacy key"} · ${created}`,
      );
    }
  }
  if (gpuStatus) {
    if (
      typeof gpuStatus.available_micros === "number" &&
      Number.isSafeInteger(gpuStatus.available_micros)
    ) {
      if (lines.length === 0) lines.push("🖥️  Dedicated GPU");
      lines.push(
        `  Balance: ${formatMicrosSpanish(gpuStatus.available_micros)} (available_micros ${gpuStatus.available_micros})${gpuStatus.currency ? ` · ${gpuStatus.currency}` : ""}`,
      );
    }
    if (gpuStatus.active_jobs !== undefined) {
      if (lines.length === 0) lines.push("🖥️  Dedicated GPU");
      const active = Array.isArray(gpuStatus.active_jobs)
        ? gpuStatus.active_jobs.length
        : gpuStatus.active_jobs;
      lines.push(`  active jobs: ${String(active)}`);
    }
  }
  return lines.length > 0 ? lines.join("\n") : undefined;
}

/** Usage report with credits-first layout. */
export function buildUsageMessage(
  report: UsageReport,
  optionsOrNow:
    | Date
    | {
        now?: Date;
        dedicatedEndpoints?: readonly DedicatedEndpoint[];
        gpuStatus?: GpuUsageStatus;
      } = {},
): string {
  const options =
    optionsOrNow instanceof Date ? { now: optionsOrNow } : optionsOrNow;
  const now = options.now ?? new Date();
  const totals = report.totals;
  const byModel = totals?.by_model ?? [];
  const credits = report.credits;

  const lines: string[] = [];

  // ── Credits banner ────────────────────────────────────────────────────
  lines.push("💳 Credits");
  if (credits) {
    const total = credits.allowance;
    const used = credits.used;
    const remaining = credits.remaining;
    const pct = total > 0 ? (used / total) * 100 : 0;
    const packInfo =
      credits.pack_credits > 0
        ? ` · packs: ${formatCredits(credits.pack_credits)} cr${credits.pack_expires_at ? ` (exp ${credits.pack_expires_at.slice(0, 10)})` : ""}`
        : "";

    lines.push(
      `  ${creditsBar(pct)} ${pct.toFixed(1)}% used · ${formatCredits(used)} / ${formatCredits(total)} (${formatCredits(remaining)} remaining)${packInfo}`,
    );
    if (credits.frozen) {
      lines.push(
        "  ⚠️  Account frozen (subscription inactive): credit-billed requests are refused",
      );
    }
    lines.push(
      `  Period: ${credits.period_start.slice(0, 10)} → ${credits.period_end.slice(0, 10)} UTC`,
    );
  } else {
    lines.push("  Credits not available for this account");
  }

  lines.push("");
  lines.push(resetLine(now));
  lines.push("");

  // ── Model usage ───────────────────────────────────────────────────────
  const sorted = byModel
    .filter((m) => m.total_tokens > 0)
    .sort((a, b) => (b.credits ?? 0) - (a.credits ?? 0));

  if (sorted.length > 0) {
    const totalCredits = totals?.credits ?? 0;
    lines.push("⚡ Usage");
    for (const m of sorted) {
      lines.push(modelRow(m));
    }
    lines.push("");
    if (totalCredits > 0) {
      lines.push(`Total credits consumed: ${formatCredits(totalCredits)} (cr)`);
    }
  }

  // ── All time ──────────────────────────────────────────────────────────
  const allTime = report.all_time;
  if (allTime) {
    const cached = allTime.cached_at
      ? ` (as of ${allTime.cached_at.slice(0, 10)})`
      : "";
    lines.push(
      `All time: ${formatTokens(allTime.total_tokens)} tokens · ${formatCount(allTime.api_requests)} requests${cached}`,
    );
  }
  const gpuSection = buildGpuUsageSection(
    options.dedicatedEndpoints,
    options.gpuStatus,
  );
  if (gpuSection) {
    lines.push("");
    lines.push(gpuSection);
  }
  lines.push("💡 Source: GET /v1/usage");
  return lines.join("\n");
}

/** Map an endpoint/transport failure to an actionable message. */
export function formatUsageError(error: UsageFetchError): string {
  const { status, retryAfterSeconds, detail } = error;
  const suffix = detail ? ` (${detail})` : "";
  if (status === 401)
    return `NaN rejected the API key (401). Run /login nan or set ${NAN_API_KEY_ENV} to a valid key${suffix}.`;
  if (status === 404)
    return `NaN has no usage identity for this account (404): nothing to report${suffix}.`;
  if (status === 429) {
    const wait =
      retryAfterSeconds === undefined ? "a few" : String(retryAfterSeconds);
    return `Rate limited by /usage (429): retry in ${wait}s — 30 requests/min, separate from the model endpoints${suffix}.`;
  }
  if (status === 409)
    return `The API key alias is reserved for a service key (409); usage is not reported for it${suffix}.`;
  if (status === 400)
    return `NaN rejected the /usage parameters (400)${suffix}.`;
  if (status !== undefined && status >= 500)
    return `NaN /usage is failing (HTTP ${status})${suffix}. Try again shortly.`;
  return `Could not fetch NaN usage${suffix}.`;
}

// ── Endpoint client ───────────────────────────────────────────────────────

export interface FetchUsageOptions {
  apiKey: string;
  window: UsageWindow;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Resolved base URL for the endpoint (defaults to the shared validated NAN_BASE_URL). */
  baseUrl?: string;
  /**
   * Bearer key for the dedicated endpoint read (`GET /dedicated/v1/models`);
   * defaults to `apiKey`. The GPU section renders only when the caller passes
   * the dedicated `NAN_GPU_KEY` credential here (owner decision 2026-12-21).
   */
  dedicatedApiKey?: string;
}

/**
 * `GET /v1/usage?start_date&end_date&limit=1` with Bearer auth. The base URL
 * is `options.baseUrl` or, absent, the shared validated NAN_BASE_URL value —
 * the same one chat, models and images resolve.
 * `limit=1` keeps the payload small: `totals` always spans the whole window,
 * so the daily rows are never needed. Never throws — failures come back as
 * `{ ok: false, error }`.
 */
export async function fetchUsageReport(
  options: FetchUsageOptions,
): Promise<FetchUsageResult> {
  const {
    apiKey,
    window,
    fetchImpl = fetch,
    timeoutMs = USAGE_TIMEOUT_MS,
    dedicatedApiKey = apiKey,
  } = options;
  const base = options.baseUrl ?? resolveValidatedBaseUrl();
  const url = `${base}${NAN_USAGE_PATH}?start_date=${window.start}&end_date=${window.end}&limit=1`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const attribution = providerAttributionEnabled()
    ? providerAttributionHeaderValue()
    : undefined;
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...(attribution ? { [PROVIDER_ATTRIBUTION_HEADER]: attribution } : {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      let detail: string | undefined;
      try {
        const body = (await response.json()) as {
          error?: { message?: string };
        };
        detail = body?.error?.message;
      } catch {
        // Non-JSON error body (proxy/CDN page) — status alone is enough.
      }
      return {
        ok: false,
        error: {
          status: response.status,
          ...(Number.isFinite(retryAfter) && retryAfter > 0
            ? { retryAfterSeconds: retryAfter }
            : {}),
          ...(detail ? { detail } : {}),
        },
      };
    }
    const report = (await response.json()) as UsageReport;
    if (!report || typeof report !== "object" || !report.totals) {
      return {
        ok: false,
        error: { detail: "unexpected payload from /v1/usage (no totals)" },
      };
    }
    const dedicatedResult = await fetchDedicatedEndpoints({
      apiKey: dedicatedApiKey,
      fetchImpl,
      timeoutMs,
      baseUrl: base,
    });
    return {
      ok: true,
      report,
      ...(dedicatedResult.ok && dedicatedResult.endpoints.length > 0
        ? { dedicated: dedicatedResult.endpoints }
        : {}),
    };
  } catch (error) {
    return {
      ok: false,
      error: { detail: error instanceof Error ? error.message : String(error) },
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ── Command registration ──────────────────────────────────────────────────

export interface NanUsageCommandOptions {
  /** Injected transport (tests); defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  /** Injected API-key resolution (tests); defaults to pi's registry + env. */
  resolveApiKey?: (ctx: ExtensionCommandContext) => Promise<string | undefined>;
  /**
   * Injected GPU-key resolution (tests); defaults to `NAN_GPU_KEY` only —
   * the dedicated endpoints section and GPU balance/jobs render only when
   * the GPU credential is present (owner decision 2026-12-21).
   */
  resolveGpuKey?: () => string | undefined;
  /** Optional GPU CLI executor for the silent balance/jobs enrichment (issue #120). */
  gpuExec?: NanGpuExec;
  /** Timeout for that optional CLI status read. */
  gpuTimeoutMs?: number;
}

export function registerNanUsageCommand(
  pi: ExtensionAPI,
  options: NanUsageCommandOptions = {},
): void {
  if (typeof pi.registerCommand !== "function") return;

  const resolveApiKey =
    options.resolveApiKey ??
    (async (ctx: ExtensionCommandContext): Promise<string | undefined> => {
      const registryKey = await tryResolveNanApiKeyViaRegistry(
        ctx.modelRegistry,
      );
      return resolveNanApiKey(registryKey);
    });

  pi.registerCommand("nan-usage", {
    description:
      "Show NaN token usage vs monthly caps, window/all-time totals, and time until billing reset",
    getArgumentCompletions: (argumentPrefix: string) => {
      const prefix = argumentPrefix.trim().toLowerCase();
      const items = [
        {
          value: "",
          label: "(current month)",
          description: "Usage for the current UTC month",
        },
        { value: "7", label: "7", description: "Rolling 7-day window" },
        { value: "30", label: "30", description: "Rolling 30-day window" },
        {
          value: "90",
          label: "90",
          description: "Rolling 90-day window (API maximum)",
        },
        { value: "help", label: "help", description: "Show the usage line" },
      ];
      const filtered = items.filter((item) => item.value.startsWith(prefix));
      return filtered.length > 0 ? filtered : null;
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = args.trim().split(/\s+/).filter(Boolean);
      const parsed = parseUsageArgs(tokens);

      if (parsed.kind === "help") {
        ctx.ui.notify(USAGE_LINE, "info");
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
      // GPU section only with the GPU credential (owner decision 2026-12-21):
      // the dedicated endpoint list and CLI balance/jobs render only when
      // NAN_GPU_KEY is set; the usage section itself keeps the /login key.
      const gpuKey = options.resolveGpuKey?.() ?? resolveGpuApiKey();

      ctx.ui.notify("Fetching usage from GET /v1/usage ...", "info");
      const result = await fetchUsageReport({
        apiKey,
        window: parsed.window,
        // The dedicated GET only runs with the GPU credential; without it
        // the dedicated section is skipped entirely.
        ...(gpuKey ? { dedicatedApiKey: gpuKey } : {}),
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      });
      let gpuStatus: GpuUsageStatus | undefined;
      if (result.ok && options.gpuExec && gpuKey) {
        try {
          const cli = new NanGpuCli({
            exec: options.gpuExec,
            timeoutMs: options.gpuTimeoutMs ?? 3000,
          });
          const raw = await cli.status();
          gpuStatus = {
            ...(typeof raw.currency === "string"
              ? { currency: raw.currency }
              : {}),
            ...(typeof raw.available_micros === "number" &&
            Number.isSafeInteger(raw.available_micros)
              ? { available_micros: raw.available_micros }
              : {}),
            ...(raw.active_jobs !== undefined
              ? { active_jobs: raw.active_jobs as number | unknown[] }
              : {}),
          };
          if (
            gpuStatus.available_micros === undefined &&
            gpuStatus.active_jobs === undefined
          )
            gpuStatus = undefined;
        } catch {
          gpuStatus = undefined;
        }
      }
      ctx.ui.notify(
        result.ok
          ? buildUsageMessage(result.report, {
              ...(result.dedicated && gpuKey
                ? { dedicatedEndpoints: result.dedicated }
                : {}),
              ...(gpuStatus ? { gpuStatus } : {}),
            })
          : formatUsageError(result.error),
        result.ok ? "info" : "warning",
      );
    },
  });
}
