/**
 * Pure deterministic policy for NaN Dedicated GPU operations (issue #120).
 *
 * Everything in this module is a pure decision over plain values: integer
 * micros, the compatibility/consent matrix, quote/approval validation,
 * capabilities gating, error/recovery classification, resume rules, funding
 * cutoff, private-publication preconditions and safe tar inspection. No I/O,
 * no network, no credentials. The CLI wrapper (`cli.ts`) and the thin
 * operation glue call these functions before and after every action.
 */

import { lstatSync, readFileSync } from "node:fs";

export const MICROS_PER_EUR = 1_000_000;
export const MAX_EUR_DECIMALS = 6;
export const RESUME_MIN_REMAINING_MS = 3 * 60 * 60 * 1000;

export const MANAGED_JOB_KINDS = [
  "train",
  "finetune",
  "abliterate",
  "simulation",
  "quantize",
  "tensor",
] as const;
export type ManagedJobKind = (typeof MANAGED_JOB_KINDS)[number];

export const RESUMABLE_JOB_KINDS = ["train", "finetune", "simulation"] as const;
export type ResumableJobKind = (typeof RESUMABLE_JOB_KINDS)[number];

export const CUSTOM_WORKLOAD_KINDS = ["python", "docker", "isolated"] as const;
export type CustomWorkloadKind = (typeof CUSTOM_WORKLOAD_KINDS)[number];

export type GpuQuoteKind = "inference" | ManagedJobKind;

export class GpuPolicyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "GpuPolicyError";
    this.code = code;
  }
}

// ── integer micros ─────────────────────────────────────────────────────────

export type ParseMaxEurResult =
  { ok: true; micros: number } | { ok: false; error: string };

const EUR_RE = /^(?:0|[1-9]\d*)(?:\.(\d{1,6}))?$/;

/**
 * Parse an EUR amount with at most six fractional digits into exact integer
 * micros using string arithmetic. Never rounds; rejects grouping, commas,
 * signs, exponents and more than six decimals.
 */
export function parseMaxEurToMicros(value: string | number): ParseMaxEurResult {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !EUR_RE.test(raw)) {
    return {
      ok: false,
      error: `Invalid EUR amount "${String(value)}": use a plain decimal with at most ${MAX_EUR_DECIMALS} fractional digits.`,
    };
  }
  const [whole, frac = ""] = raw.split(".");
  const micros =
    Number(whole) * MICROS_PER_EUR + Number(frac.padEnd(MAX_EUR_DECIMALS, "0"));
  if (!Number.isSafeInteger(micros) || micros < 0) {
    return {
      ok: false,
      error: `EUR amount "${raw}" is outside the exact integer micro range.`,
    };
  }
  return { ok: true, micros };
}

function assertMicros(micros: number): void {
  if (!Number.isSafeInteger(micros) || micros < 0) {
    throw new GpuPolicyError(
      "invalid_micros",
      `Micros must be a non-negative safe integer, got ${String(micros)}.`,
    );
  }
}

function fractionDigits(micros: number): string {
  return String(micros % MICROS_PER_EUR)
    .padStart(MAX_EUR_DECIMALS, "0")
    .replace(/0+$/, "");
}

/** Canonical CLI `--max-eur` value: ungrouped decimal point, trimmed zeros. */
export function formatMicrosAsEur(micros: number): string {
  assertMicros(micros);
  const whole = Math.floor(micros / MICROS_PER_EUR);
  const frac = fractionDigits(micros);
  return frac === "" ? String(whole) : `${whole}.${frac}`;
}

/** Human Spanish rendering: thousands dot, decimal comma, currency symbol last. */
export function formatMicrosSpanish(micros: number): string {
  assertMicros(micros);
  const whole = String(Math.floor(micros / MICROS_PER_EUR)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ".",
  );
  const frac = fractionDigits(micros);
  return `${whole}${frac === "" ? "" : `,${frac}`} €`;
}

// ── quotes and consent ─────────────────────────────────────────────────────

export interface GpuConsentFlags {
  acceptUnverified: boolean;
  acceptRestricted: boolean;
}

export interface GpuQuote {
  id: string;
  model?: string;
  gpu?: string;
  gpu_count?: number;
  region?: string;
  spot?: boolean;
  hourly_micros?: number;
  max_cost_micros: number;
  startup_seconds?: number;
  minutes?: number;
  release_seconds?: number;
  expires_at: string;
  compatibility: "verified" | "unverified";
  requires_consent: boolean;
  restricted?: boolean;
  [key: string]: unknown;
}

/**
 * Consent matrix from the community skill:
 *   compatibility | requires_consent | restricted | flags
 *   verified      | false            | false      | none
 *   verified      | false            | true       | --accept-restricted
 *   unverified    | true             | false      | --accept-unverified
 *   unverified    | true             | true       | both
 * Required fields missing/non-boolean stop; `restricted` absent means false,
 * but a non-boolean present value stops.
 */
export function quoteConsentFlags(
  quote: Pick<GpuQuote, "compatibility" | "requires_consent" | "restricted">,
): GpuConsentFlags {
  if (!quote || typeof quote !== "object" || Array.isArray(quote)) {
    throw new GpuPolicyError(
      "invalid_quote_consent",
      "Quote consent fields are missing.",
    );
  }
  const compatibility = quote.compatibility;
  if (compatibility !== "verified" && compatibility !== "unverified") {
    throw new GpuPolicyError(
      "invalid_quote_consent",
      `Quote compatibility must be "verified" or "unverified", got ${String(compatibility)}.`,
    );
  }
  if (typeof quote.requires_consent !== "boolean") {
    throw new GpuPolicyError(
      "invalid_quote_consent",
      "Quote requires_consent must be a boolean; stopping.",
    );
  }
  const restricted = quote.restricted === undefined ? false : quote.restricted;
  if (typeof restricted !== "boolean") {
    throw new GpuPolicyError(
      "invalid_quote_consent",
      "Quote restricted must be a boolean when present; stopping.",
    );
  }
  const expectedRequiresConsent = compatibility === "unverified";
  if (quote.requires_consent !== expectedRequiresConsent) {
    throw new GpuPolicyError(
      "invalid_quote_consent",
      `Quote requires_consent=${String(quote.requires_consent)} does not match compatibility=${compatibility}; stopping.`,
    );
  }
  return {
    acceptUnverified: compatibility === "unverified",
    acceptRestricted: restricted,
  };
}

export function validateGpuQuote(raw: unknown): GpuQuote {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new GpuPolicyError("invalid_quote", "Quote is not an object.");
  }
  const quote = raw as Record<string, unknown>;
  if (typeof quote.id !== "string" || quote.id.trim() === "") {
    throw new GpuPolicyError(
      "invalid_quote",
      "Quote id must be a non-empty string.",
    );
  }
  if (
    !Number.isSafeInteger(quote.max_cost_micros) ||
    (quote.max_cost_micros as number) < 0
  ) {
    throw new GpuPolicyError(
      "invalid_quote",
      "Quote max_cost_micros must be a non-negative integer micro value; refusing to round.",
    );
  }
  if (
    typeof quote.expires_at !== "string" ||
    !Number.isFinite(Date.parse(quote.expires_at))
  ) {
    throw new GpuPolicyError(
      "invalid_quote",
      "Quote expires_at must be a valid timestamp.",
    );
  }
  quoteConsentFlags(
    quote as Pick<
      GpuQuote,
      "compatibility" | "requires_consent" | "restricted"
    >,
  );
  if (
    quote.hourly_micros !== undefined &&
    (!Number.isSafeInteger(quote.hourly_micros) ||
      (quote.hourly_micros as number) < 0)
  ) {
    throw new GpuPolicyError(
      "invalid_quote",
      "Quote hourly_micros must be an integer micro value when present.",
    );
  }
  return { ...(quote as GpuQuote), restricted: quote.restricted === true };
}

export function isQuoteExpired(
  quote: Pick<GpuQuote, "expires_at">,
  now: Date = new Date(),
): boolean {
  const expiresMs = Date.parse(quote.expires_at);
  if (!Number.isFinite(expiresMs)) return true;
  return now.getTime() >= expiresMs;
}

export interface GpuApprovalRecord {
  quote_id: string;
  max_micros: number;
  expires_at: string;
  accept_unverified: boolean;
  accept_restricted: boolean;
  approved_at: string;
  kind?: GpuQuoteKind;
}

export interface BuildApprovalInput {
  quote: GpuQuote;
  maxEur: string | number;
  acceptUnverified: boolean;
  acceptRestricted: boolean;
  now?: Date;
  kind?: GpuQuoteKind;
}

export function buildGpuApprovalRecord(
  input: BuildApprovalInput,
): GpuApprovalRecord {
  const now = input.now ?? new Date();
  const quote = validateGpuQuote(input.quote);
  if (isQuoteExpired(quote, now)) {
    throw new GpuPolicyError(
      "quote_expired",
      `Quote ${quote.id} expired at ${quote.expires_at}; request a fresh quote before approving.`,
    );
  }
  const parsed = parseMaxEurToMicros(input.maxEur);
  if (!parsed.ok) throw new GpuPolicyError("invalid_max_eur", parsed.error);
  // The approval cap binds EXACTLY at the quote ceiling (issue #120 S12-C2,
  // external-verify advisory 1): the CLI never bills more than
  // max_cost_micros, so a higher cap is meaningless, and a lower one would
  // leave the quoted maximum unpaid mid-run. Equality is the only value.
  if (parsed.micros < quote.max_cost_micros) {
    throw new GpuPolicyError(
      "max_below_quote",
      `Approved max ${formatMicrosSpanish(parsed.micros)} is below the quote max_cost_micros ${formatMicrosSpanish(quote.max_cost_micros)} (${quote.max_cost_micros} micros).`,
    );
  }
  if (parsed.micros > quote.max_cost_micros) {
    throw new GpuPolicyError(
      "max_above_quote",
      `Approved max ${formatMicrosSpanish(parsed.micros)} is above the quote ceiling max_cost_micros ${formatMicrosSpanish(quote.max_cost_micros)} (${quote.max_cost_micros} micros); the CLI never bills more than max_cost_micros, so approve exactly --max-eur ${formatMicrosAsEur(quote.max_cost_micros)}.`,
    );
  }
  const flags = quoteConsentFlags(quote);
  if (
    input.acceptUnverified !== flags.acceptUnverified ||
    input.acceptRestricted !== flags.acceptRestricted
  ) {
    throw new GpuPolicyError(
      "consent_mismatch",
      `Quote ${quote.id} requires acceptUnverified=${flags.acceptUnverified} and acceptRestricted=${flags.acceptRestricted}; pass exactly the flags its compatibility/restricted matrix requires.`,
    );
  }
  return {
    quote_id: quote.id,
    max_micros: parsed.micros,
    expires_at: quote.expires_at,
    accept_unverified: flags.acceptUnverified,
    accept_restricted: flags.acceptRestricted,
    approved_at: now.toISOString(),
    ...(input.kind ? { kind: input.kind } : {}),
  };
}

export interface ValidateLaunchApprovalInput {
  quote: GpuQuote;
  approval: GpuApprovalRecord | undefined;
  now?: Date;
  requestedMaxEur?: string | number;
}

export function validateGpuLaunchApproval(input: ValidateLaunchApprovalInput): {
  maxMicros: number;
  flags: GpuConsentFlags;
} {
  const now = input.now ?? new Date();
  const quote = validateGpuQuote(input.quote);
  if (isQuoteExpired(quote, now)) {
    throw new GpuPolicyError(
      "quote_expired",
      `Quote ${quote.id} is expired; request a fresh quote and approval.`,
    );
  }
  const approval = input.approval;
  if (!approval || typeof approval !== "object") {
    throw new GpuPolicyError(
      "approval_required",
      `No approval record exists for quote ${quote.id}. Run /nan-gpu approve ${quote.id} --max-eur EUR first; tools cannot create approval.`,
    );
  }
  if (approval.quote_id !== quote.id) {
    throw new GpuPolicyError(
      "approval_mismatch",
      `Approval is for quote ${String(approval.quote_id)}, not ${quote.id}.`,
    );
  }
  if (approval.expires_at !== quote.expires_at) {
    throw new GpuPolicyError(
      "approval_mismatch",
      "Approval expiration does not match the quote; request a fresh approval.",
    );
  }
  if (
    !Number.isFinite(Date.parse(approval.expires_at)) ||
    now.getTime() >= Date.parse(approval.expires_at)
  ) {
    throw new GpuPolicyError(
      "approval_expired",
      `Approval for quote ${quote.id} expired at ${approval.expires_at}.`,
    );
  }
  if (
    !Number.isSafeInteger(approval.max_micros) ||
    approval.max_micros < quote.max_cost_micros
  ) {
    throw new GpuPolicyError(
      "approval_invalid",
      `Approval cap ${String(approval.max_micros)} micros is invalid or below quote max_cost_micros ${quote.max_cost_micros}.`,
    );
  }
  const flags = quoteConsentFlags(quote);
  if (
    approval.accept_unverified !== flags.acceptUnverified ||
    approval.accept_restricted !== flags.acceptRestricted
  ) {
    throw new GpuPolicyError(
      "consent_mismatch",
      "Approval consent flags do not match the quote matrix.",
    );
  }
  if (input.requestedMaxEur !== undefined) {
    const requested = parseMaxEurToMicros(input.requestedMaxEur);
    if (!requested.ok)
      throw new GpuPolicyError("invalid_max_eur", requested.error);
    if (requested.micros > approval.max_micros) {
      throw new GpuPolicyError(
        "max_exceeds_approved",
        `Requested --max-eur ${formatMicrosAsEur(requested.micros)} exceeds the approved maximum ${formatMicrosAsEur(approval.max_micros)}.`,
      );
    }
    if (requested.micros !== approval.max_micros) {
      throw new GpuPolicyError(
        "max_mismatch",
        `Requested --max-eur ${formatMicrosAsEur(requested.micros)} does not match the approved maximum ${formatMicrosAsEur(approval.max_micros)}.`,
      );
    }
  }
  return { maxMicros: approval.max_micros, flags };
}

// ── capabilities / checks ─────────────────────────────────────────────────

export interface GpuCapabilities {
  version: number;
  managed?: {
    available?: unknown;
    kinds?: unknown;
    spot?: unknown;
    on_demand?: unknown;
  };
  python?: { available?: unknown; reason?: unknown };
  docker?: { available?: unknown; reason?: unknown };
  [key: string]: unknown;
}

export function refuseCustomWorkload(kind: string): never {
  throw new GpuPolicyError(
    "custom_workload_refused",
    `Custom workload "${kind}" is NOT supported: arbitrary Python, Docker images and isolated custom jobs are always STOP; managed jobs support only ${MANAGED_JOB_KINDS.join(", ")}.`,
  );
}

export function assertManagedCapabilities(
  raw: unknown,
  request: { kind: ManagedJobKind | string; spot?: boolean },
): GpuCapabilities {
  if (!MANAGED_JOB_KINDS.includes(request.kind as ManagedJobKind)) {
    if (CUSTOM_WORKLOAD_KINDS.includes(request.kind as CustomWorkloadKind))
      refuseCustomWorkload(request.kind);
    throw new GpuPolicyError(
      "capability_missing",
      `Unsupported managed job kind "${request.kind}".`,
    );
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new GpuPolicyError(
      "capability_missing",
      "nan gpu jobs capabilities returned no object; stopping before upload or quote.",
    );
  }
  const capabilities = raw as GpuCapabilities;
  if (capabilities.version !== 1) {
    throw new GpuPolicyError(
      "capability_missing",
      `nan gpu jobs capabilities version must be 1, got ${String(capabilities.version)}; stopping.`,
    );
  }
  const managed = capabilities.managed;
  if (!managed || typeof managed !== "object" || Array.isArray(managed)) {
    throw new GpuPolicyError(
      "capability_missing",
      "capabilities.managed is missing; stopping before upload or quote.",
    );
  }
  if (managed.available !== true) {
    throw new GpuPolicyError(
      "capability_missing",
      `Managed GPU jobs are not available on this account (managed.available=${String(managed.available)}); stopping.`,
    );
  }
  if (!Array.isArray(managed.kinds) || !managed.kinds.includes(request.kind)) {
    throw new GpuPolicyError(
      "capability_missing",
      `Requested job kind "${request.kind}" is not in capabilities.managed.kinds; stopping before upload or quote.`,
    );
  }
  const modeField = request.spot ? "spot" : "on_demand";
  const modeValue = managed[modeField];
  if (modeValue !== true) {
    throw new GpuPolicyError(
      "capability_missing",
      `Requested rental mode managed.${modeField} is not true (got ${String(modeValue)}); stopping.`,
    );
  }
  return capabilities;
}

export interface CheckImageResult {
  local_only: true;
  hosted_execution: false;
  profile: "app-v1";
  digest: string;
  [key: string]: unknown;
}

export function validateCheckImageResult(
  raw: unknown,
  expectedDigest: string,
): CheckImageResult {
  if (!/^sha256:[0-9a-f]{64}$/.test(expectedDigest)) {
    throw new GpuPolicyError(
      "invalid_digest",
      "Image digest must be sha256:<64 lowercase hex>.",
    );
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new GpuPolicyError(
      "invalid_check_image",
      "check-image returned no result object.",
    );
  }
  const result = raw as Record<string, unknown>;
  if (result.local_only !== true || result.hosted_execution !== false) {
    throw new GpuPolicyError(
      "invalid_check_image",
      "check-image must report local_only=true and hosted_execution=false; stopping.",
    );
  }
  if (result.profile !== "app-v1") {
    throw new GpuPolicyError(
      "invalid_check_image",
      `check-image profile must be app-v1, got ${String(result.profile)}.`,
    );
  }
  if (result.digest !== expectedDigest) {
    throw new GpuPolicyError(
      "invalid_check_image",
      "check-image digest does not match the supplied manifest digest.",
    );
  }
  return result as CheckImageResult;
}

export interface PreparePythonResult {
  local_only: true;
  output_bytes: number;
  sha256: string;
  [key: string]: unknown;
}

export function validatePreparePythonResult(raw: unknown): PreparePythonResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new GpuPolicyError(
      "invalid_prepare_python",
      "prepare-python returned no result object.",
    );
  }
  const result = raw as Record<string, unknown>;
  if (result.local_only !== true) {
    throw new GpuPolicyError(
      "invalid_prepare_python",
      "prepare-python must report local_only=true.",
    );
  }
  if (
    !Number.isSafeInteger(result.output_bytes) ||
    (result.output_bytes as number) < 0
  ) {
    throw new GpuPolicyError(
      "invalid_prepare_python",
      "prepare-python output_bytes must be a non-negative integer.",
    );
  }
  if (
    typeof result.sha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(result.sha256)
  ) {
    throw new GpuPolicyError(
      "invalid_prepare_python",
      "prepare-python sha256 must be 64 lowercase hexadecimal characters.",
    );
  }
  return result as PreparePythonResult;
}

// ── error and recovery classification ──────────────────────────────────────

export interface GpuErrorInput {
  code?: string | null;
  status?: number | null;
  message?: string | null;
}

export interface GpuErrorClassification {
  code: string;
  action: string;
  retryBlindly: false;
  requiresStateVerification: boolean;
  terminal: boolean;
  guidance: string;
}

export function classifyGpuError(input: GpuErrorInput): GpuErrorClassification {
  const code = (input.code ?? "").trim().toLowerCase();
  const base = { code: code || "unknown", retryBlindly: false as const };
  switch (code) {
    case "launch_outcome_unknown":
      return {
        ...base,
        action: "verify_status_before_retry",
        requiresStateVerification: true,
        terminal: false,
        guidance:
          "Launch outcome is unknown: run nan_gpu_status or nan_gpu_jobs, compare the original model/kind/time/deployment id, and never retry blindly or assume a timeout meant nothing started.",
      };
    case "key_outcome_unknown":
    case "key_not_saved":
      return {
        ...base,
        action: "verify_keys_before_retry",
        requiresStateVerification: true,
        terminal: false,
        guidance:
          "Key outcome is unknown: run `nan gpu keys ls --json` and identify the exact key id before creating another key; never print or read key files.",
      };
    case "price_changed":
    case "allocation_failed":
      return {
        ...base,
        action: "verify_terminal_rental",
        requiresStateVerification: true,
        terminal: false,
        guidance:
          "Check the terminal rental status, billing_started_at, billing_ended_at and cost_micros; a missing billing_ended_at while stopping does not establish release. Obtain a fresh quote and explicit approval before another purchase.",
      };
    case "job_storage_unavailable":
      return {
        ...base,
        action: "wait_and_requote",
        requiresStateVerification: true,
        terminal: false,
        guidance:
          "HTTP 409 job storage is unavailable: wait for settlement or file expiry, then request a new quote and approval; never delete user files to make room.",
      };
    case "nonfinite_output":
      return {
        ...base,
        action: "rescale_inputs",
        requiresStateVerification: false,
        terminal: false,
        guidance:
          "Non-finite output: explain float32 overflow and suggest rescaling inputs before requesting any new quote.",
      };
    case "training_checkpoint_too_large":
      return {
        ...base,
        action: "ask_before_lora",
        requiresStateVerification: false,
        terminal: false,
        guidance:
          "Full training cannot save its optimizer and weights within 64 GiB; explain the difference and ask before switching to LoRA.",
      };
    case "job_model_too_large":
      return {
        ...base,
        action: "choose_smaller_checkpoint",
        requiresStateVerification: false,
        terminal: false,
        guidance:
          "Choose a smaller checkpoint with the user's agreement; never substitute silently.",
      };
    case "baseline_insufficient_refusals":
    case "baseline_truncated":
      return {
        ...base,
        action: "no_artifact_stop",
        requiresStateVerification: false,
        terminal: true,
        guidance:
          "The evaluation produced no artifact (insufficient refusals or truncated baseline); make no quality claim and no blind paid retry — explain the stop reason before a fresh quote and approval.",
      };
    case "invalid_tensor":
      return {
        ...base,
        action: "fix_tensor_script",
        requiresStateVerification: false,
        terminal: true,
        guidance:
          "Unsupported tensor operation or size limit: explain the restriction and stop; never run the script to work around the error.",
      };
    default:
      return {
        ...base,
        action: "report_error",
        requiresStateVerification: false,
        terminal: false,
        guidance:
          "Report the actual CLI/gateway error instead of substituting a different model, region, job kind or operation.",
      };
  }
}

export interface DedicatedChatErrorInput {
  status: number;
  code?: string | null;
  retryAfterSeconds?: number | null;
}

export interface DedicatedChatErrorClassification {
  status: number;
  code: string | null;
  action: string;
  terminal: boolean;
  automaticRetry: boolean;
  retryOnce: boolean;
  retryable: boolean;
  retryAfterSeconds?: number;
  message: string;
}

/**
 * Deterministic classifier for the dedicated chat error table (issue #120
 * S10, Nan OpenAPI checked 2026-12-21). Only 503 loading with Retry-After
 * yields a single retry decision; 409 endpoint_paused is a resume instruction
 * with no automatic retry; 410 is terminal.
 */
export function classifyDedicatedChatError(
  input: DedicatedChatErrorInput,
): DedicatedChatErrorClassification {
  const code = input.code ? input.code.toLowerCase() : null;
  const status = input.status;
  const retryAfter =
    typeof input.retryAfterSeconds === "number" &&
    Number.isFinite(input.retryAfterSeconds) &&
    input.retryAfterSeconds > 0
      ? input.retryAfterSeconds
      : undefined;
  const base = {
    status,
    code,
    terminal: false,
    automaticRetry: false,
    retryOnce: false,
    retryable: false,
    ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
  };
  if (status === 503) {
    const wait = retryAfter ?? 5;
    return {
      ...base,
      retryAfterSeconds: wait,
      action: "wait_and_retry_once",
      retryOnce: true,
      retryable: true,
      automaticRetry: true,
      message: `Dedicated endpoint is loading (503); wait ${wait}s from Retry-After and retry exactly once.`,
    };
  }
  if (status === 409 && code === "endpoint_paused") {
    return {
      ...base,
      action: "resume_endpoint",
      message:
        "Dedicated endpoint is paused (409 endpoint_paused): resume it in the Dedicated GPU portal; no automatic retry.",
    };
  }
  if (status === 409 && code === "endpoint_stopping") {
    return {
      ...base,
      action: "wait_for_stop",
      message:
        "Dedicated endpoint is stopping (409 endpoint_stopping): wait for the stop to settle before acting.",
    };
  }
  if (status === 410) {
    return {
      ...base,
      action: "terminal",
      terminal: true,
      message: `Dedicated endpoint is terminal (410 ${code ?? "gone"}): deploy it again to use it.`,
    };
  }
  if (status === 400 && code === "ambiguous_model") {
    return {
      ...base,
      action: "use_full_model_id",
      message:
        "Several dedicated endpoints share this repository (400 ambiguous_model): send the full dedicated/<uuid> id.",
    };
  }
  if (status === 404 && code === "model_not_found") {
    return {
      ...base,
      action: "stop",
      terminal: true,
      message: "Dedicated model not found (404): check the endpoint id.",
    };
  }
  if (status === 413) {
    return {
      ...base,
      action: "request_too_large",
      terminal: true,
      message: "Dedicated request is too large (413): reduce the input.",
    };
  }
  if (status === 429) {
    return {
      ...base,
      action: "rate_limited",
      retryable: true,
      message: `Dedicated endpoint rate limit (429)${retryAfter !== undefined ? `; Retry-After ${retryAfter}s` : ""}.`,
    };
  }
  if (status === 502) {
    return {
      ...base,
      action: "server_error",
      retryable: true,
      message:
        "Dedicated endpoint upstream error (502); treat as transient and report the actual response.",
    };
  }
  return {
    ...base,
    action: status >= 500 ? "server_error" : "stop",
    terminal: status >= 400 && status < 500,
    message: `Dedicated chat error ${status}${code ? ` ${code}` : ""}.`,
  };
}

/** Single-retry enforcement for the 503+Retry-After case. */
export function shouldRetryDedicatedChatOnce(
  input: DedicatedChatErrorInput,
  retriesUsed: number,
): boolean {
  if (retriesUsed !== 0) return false;
  const decision = classifyDedicatedChatError(input);
  return decision.action === "wait_and_retry_once";
}

// ── resume, funding, release, publication ──────────────────────────────────

export interface GpuRentalLike {
  status?: string | null;
  billing_started_at?: string | null;
  billing_ended_at?: string | null;
  cost_micros?: number | null;
  [key: string]: unknown;
}

export interface GpuJobLike extends GpuRentalLike {
  id?: string;
  kind?: string;
  job_state?: string;
  has_checkpoint?: boolean;
  expires_at?: string;
  checkpoint_expires_at?: string | null;
  dataset_expires_at?: string | null;
  artifact_bytes?: number | null;
  rental?: GpuRentalLike | null;
  failure_code?: string | null;
  [key: string]: unknown;
}

export function canResumeGpuJob(
  job: GpuJobLike,
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  if (!job || typeof job !== "object")
    return { allowed: false, reason: "Job record is missing." };
  const kind = job.kind;
  if (
    typeof kind !== "string" ||
    !(RESUMABLE_JOB_KINDS as readonly string[]).includes(kind)
  ) {
    return {
      allowed: false,
      reason: `Job kind ${String(kind)} does not support resume; only train, finetune and simulation can resume.`,
    };
  }
  const jobState = (job.job_state ?? "").toLowerCase();
  if (jobState !== "failed" && jobState !== "stopped") {
    return {
      allowed: false,
      reason: `Job state ${String(job.job_state)} is not resumable; wait for failed or stopped.`,
    };
  }
  const rental = (
    job.rental && typeof job.rental === "object" ? job.rental : job
  ) as GpuRentalLike;
  const rentalStatus = (rental.status ?? "").toLowerCase();
  if (rentalStatus !== "failed" && rentalStatus !== "stopped") {
    return {
      allowed: false,
      reason: `Rental status ${String(rental.status)} is not terminal; the GPU may still be releasing.`,
    };
  }
  if (job.has_checkpoint !== true) {
    return {
      allowed: false,
      reason:
        "Job has_checkpoint is not true; there is no checkpoint to resume from.",
    };
  }
  const expiresRaw = job.checkpoint_expires_at ?? job.expires_at;
  if (
    typeof expiresRaw !== "string" ||
    !Number.isFinite(Date.parse(expiresRaw))
  ) {
    return {
      allowed: false,
      reason: "Job expires_at/checkpoint_expires_at is missing or invalid.",
    };
  }
  if (Date.parse(expiresRaw) - now.getTime() <= RESUME_MIN_REMAINING_MS) {
    return {
      allowed: false,
      reason:
        "Checkpoint has three hours or less remaining; request a fresh quote/approval before it expires.",
    };
  }
  if (job.dataset_expires_at !== undefined && job.dataset_expires_at !== null) {
    if (
      typeof job.dataset_expires_at !== "string" ||
      !Number.isFinite(Date.parse(job.dataset_expires_at))
    ) {
      return { allowed: false, reason: "Job dataset_expires_at is invalid." };
    }
    if (
      Date.parse(job.dataset_expires_at) - now.getTime() <=
      RESUME_MIN_REMAINING_MS
    ) {
      return {
        allowed: false,
        reason: "Dataset has three hours or less remaining; it cannot resume.",
      };
    }
  }
  return { allowed: true };
}

export interface GpuFundingClassification {
  state: "available" | "zero" | "cutoff";
  available_micros: number;
  currency?: string;
  canStartNewRental: boolean;
  requiresFreshQuoteAfterTopUp: boolean;
  warning?: string;
}

export function classifyGpuFunding(
  input: number | { available_micros?: unknown; currency?: unknown },
): GpuFundingClassification {
  const raw = typeof input === "number" ? input : input?.available_micros;
  if (!Number.isSafeInteger(raw)) {
    throw new GpuPolicyError(
      "invalid_funding",
      `available_micros must be an integer micro value, got ${String(raw)}.`,
    );
  }
  const available = raw as number;
  const currency =
    typeof input === "object" && typeof input.currency === "string"
      ? input.currency
      : undefined;
  if (available < 0) {
    return {
      state: "cutoff",
      available_micros: available,
      ...(currency ? { currency } : {}),
      canStartNewRental: false,
      requiresFreshQuoteAfterTopUp: true,
      warning:
        "available_micros is negative: NaN may shut down dedicated GPUs account-wide (refund/payment dispute). There is no automatic recovery; add credit, get a fresh quote and fresh approval before restarting anything.",
    };
  }
  if (available === 0) {
    return {
      state: "zero",
      available_micros: available,
      ...(currency ? { currency } : {}),
      canStartNewRental: false,
      requiresFreshQuoteAfterTopUp: false,
      warning:
        "available_micros is 0: credit may already be held; the existing funded window continues, but no new rental can start without balance.",
    };
  }
  return {
    state: "available",
    available_micros: available,
    ...(currency ? { currency } : {}),
    canStartNewRental: true,
    requiresFreshQuoteAfterTopUp: false,
  };
}

export interface GpuRentalRelease {
  released: boolean;
  billed: boolean;
  status: string | null;
  billingEndedAt: string | null;
  reason?: string;
}

export function isGpuRentalReleased(
  input: GpuJobLike | GpuRentalLike,
): GpuRentalRelease {
  if (!input || typeof input !== "object") {
    return {
      released: false,
      billed: false,
      status: null,
      billingEndedAt: null,
      reason: "Missing rental record.",
    };
  }
  const nested =
    "rental" in input && input.rental && typeof input.rental === "object"
      ? input.rental
      : undefined;
  const rental = (nested ?? input) as GpuRentalLike;
  const status =
    typeof rental.status === "string" ? rental.status.toLowerCase() : null;
  const billingEndedAt =
    typeof rental.billing_ended_at === "string" &&
    rental.billing_ended_at.trim() !== ""
      ? rental.billing_ended_at
      : null;
  const billed = Boolean(
    rental.billing_started_at ||
    rental.billing_ended_at ||
    (typeof rental.cost_micros === "number" && rental.cost_micros > 0),
  );
  if (status !== "stopped" && status !== "failed") {
    return {
      released: false,
      billed,
      status,
      billingEndedAt,
      reason: `Rental status ${String(rental.status)} is not terminal (stopped/failed).`,
    };
  }
  if (billingEndedAt === null) {
    return {
      released: false,
      billed,
      status,
      billingEndedAt: null,
      reason: "billing_ended_at is missing; release is not verified.",
    };
  }
  if (!Number.isFinite(Date.parse(billingEndedAt))) {
    return {
      released: false,
      billed,
      status,
      billingEndedAt,
      reason: "billing_ended_at is not a valid timestamp.",
    };
  }
  return { released: true, billed, status, billingEndedAt };
}

export interface PublishPreconditionsInput {
  job: GpuJobLike;
  privateRepo: string;
  confirm: boolean;
  wait: boolean;
  waitSupported: boolean;
  hasHfToken: boolean;
}

export function validatePublishPreconditions(
  input: PublishPreconditionsInput,
): {
  privateRepo: string;
  wait: boolean;
  job: GpuJobLike;
} {
  const job = input.job;
  if (String(job.job_state).toLowerCase() !== "done") {
    throw new GpuPolicyError(
      "publish_job_not_done",
      `Publication requires job_state=done; got ${String(job.job_state)}. Wait for completion or use the CLI manually after explicit approval.`,
    );
  }
  if (
    !Number.isSafeInteger(job.artifact_bytes) ||
    (job.artifact_bytes as number) <= 0
  ) {
    throw new GpuPolicyError(
      "publish_no_artifact",
      "Publication requires a positive artifact_bytes; zero bytes means the archive is unavailable.",
    );
  }
  const repo =
    typeof input.privateRepo === "string" ? input.privateRepo.trim() : "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo)) {
    throw new GpuPolicyError(
      "invalid_private_repo",
      `privateRepo must be a single OWNER/NAME Hugging Face repository, got "${String(input.privateRepo)}".`,
    );
  }
  if (input.confirm !== true) {
    throw new GpuPolicyError(
      "publish_confirm_required",
      "Publication requires explicit confirm=true (mapped to --confirm).",
    );
  }
  if (input.hasHfToken !== true) {
    throw new GpuPolicyError(
      "hf_token_missing",
      "Publication requires HF_TOKEN exported in the local environment (never printed or requested); ask the user to export a scoped write token.",
    );
  }
  if (input.wait) {
    if (input.waitSupported !== true) {
      throw new GpuPolicyError(
        "publish_wait_unsupported",
        "--wait was requested but `nan gpu jobs publish --help` does not list --wait on this CLI version.",
      );
    }
  }
  return { privateRepo: repo, wait: input.wait === true, job };
}

// ── safe artifact inspection (tar bytes, never extracted) ──────────────────

export interface GpuArtifactEntry {
  name: string;
  size: number;
  type: "file" | "directory";
}

export interface GpuArtifactReport {
  name: string;
  size: number;
  truncated: boolean;
  text: string;
  json?: unknown;
}

export interface GpuArtifactInspection {
  entries: GpuArtifactEntry[];
  report?: GpuArtifactReport;
}

export interface InspectArtifactOptions {
  maxReportBytes?: number;
  maxFileBytes?: number;
  maxEntries?: number;
  maxArchiveBytes?: number;
}

const DEFAULT_MAX_REPORT_BYTES = 256 * 1024;
const DEFAULT_MAX_FILE_BYTES = 64 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 1000;
const DEFAULT_MAX_ARCHIVE_BYTES = 128 * 1024 * 1024;

function parseOctal(field: Buffer): number {
  const text = field.toString("ascii").replace(/\0.*$/, "").trim();
  if (text === "") return 0;
  if (!/^[0-7]+$/.test(text))
    throw new GpuPolicyError(
      "invalid_artifact",
      `Invalid tar size/checksum field "${text}".`,
    );
  const value = Number.parseInt(text, 8);
  if (!Number.isSafeInteger(value) || value < 0)
    throw new GpuPolicyError(
      "invalid_artifact",
      "Tar size field is out of range.",
    );
  return value;
}

function validateArtifactEntryName(name: string): void {
  if (name === "" || name.includes("\0"))
    throw new GpuPolicyError(
      "invalid_artifact",
      "Tar entry has an empty or NUL name.",
    );
  if (
    name.startsWith("/") ||
    /^[A-Za-z]:[\\/]/.test(name) ||
    name.includes("\\")
  ) {
    throw new GpuPolicyError(
      "invalid_artifact",
      `Tar entry "${name}" is an absolute or unsupported path.`,
    );
  }
  const segments = name.split("/");
  if (segments.some((segment) => segment === "..")) {
    throw new GpuPolicyError(
      "invalid_artifact",
      `Tar entry "${name}" contains path traversal.`,
    );
  }
}

export function inspectGpuArtifactBytes(
  bytes: Uint8Array,
  options: InspectArtifactOptions = {},
): GpuArtifactInspection {
  const maxReportBytes = options.maxReportBytes ?? DEFAULT_MAX_REPORT_BYTES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const entries: GpuArtifactEntry[] = [];
  let report: GpuArtifactReport | undefined;
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const typeFlag = String.fromCharCode(header[156] ?? 0);
    const size = parseOctal(header.subarray(124, 136));
    if (size > maxFileBytes) {
      throw new GpuPolicyError(
        "invalid_artifact",
        `Tar entry "${name}" exceeds the ${maxFileBytes}-byte inspection cap.`,
      );
    }
    const kind =
      typeFlag === "0" || typeFlag === "\0"
        ? "file"
        : typeFlag === "5"
          ? "directory"
          : undefined;
    if (kind === undefined) {
      throw new GpuPolicyError(
        "invalid_artifact",
        `Tar entry "${name}" has unsupported type flag "${typeFlag === "\0" ? "NUL" : typeFlag}" (links/devices are refused).`,
      );
    }
    validateArtifactEntryName(name);
    if (entries.length >= maxEntries) {
      throw new GpuPolicyError(
        "invalid_artifact",
        `Tar archive exceeds the ${maxEntries}-entry inspection cap.`,
      );
    }
    entries.push({ name, size, type: kind });

    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (dataEnd > buffer.length) {
      throw new GpuPolicyError(
        "invalid_artifact",
        `Tar archive is truncated inside "${name}".`,
      );
    }
    if (report === undefined && kind === "file" && name === "report.json") {
      const truncated = size > maxReportBytes;
      const slice = buffer.subarray(
        dataStart,
        dataStart + Math.min(size, maxReportBytes),
      );
      const text = slice.toString("utf8");
      let json: unknown;
      if (!truncated) {
        try {
          json = JSON.parse(text);
        } catch {
          json = undefined;
        }
      }
      report = {
        name,
        size,
        truncated,
        text,
        ...(json !== undefined ? { json } : {}),
      };
    }
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  return { entries, ...(report ? { report } : {}) };
}

export function inspectGpuArtifactFile(
  path: string,
  options: InspectArtifactOptions = {},
): GpuArtifactInspection {
  const maxArchiveBytes = options.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES;
  let stat;
  try {
    stat = lstatSync(path);
  } catch {
    throw new GpuPolicyError(
      "artifact_missing",
      `GPU artifact not found: ${path}`,
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new GpuPolicyError(
      "invalid_artifact",
      `GPU artifact must be a regular file: ${path}`,
    );
  }
  if (stat.size > maxArchiveBytes) {
    throw new GpuPolicyError(
      "invalid_artifact",
      `GPU artifact ${stat.size} bytes exceeds the ${maxArchiveBytes}-byte inspection cap.`,
    );
  }
  return inspectGpuArtifactBytes(readFileSync(path), options);
}
