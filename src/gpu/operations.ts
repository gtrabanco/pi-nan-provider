/**
 * Thin operation glue shared by the `nan_gpu_*` tools and the human
 * `/nan-gpu` command (issue #120). It wires `NanGpuCli`, the deterministic
 * policy, the local quote/approval store and the dedicated REST reader; it
 * owns no policy of its own.
 */

import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import {
  NAN_GPU_MIN_CLI_VERSION,
  NanGpuCli,
  NanGpuCliError,
  type NanGpuExec,
  type QuoteCliRequest,
} from "./cli.ts";
import {
  cacheGpuQuotes,
  findCachedGpuQuote,
  readCachedGpuQuotes,
  readGpuApproval,
  writeGpuApproval,
} from "./approvals.ts";
import {
  fetchDedicatedEndpoints,
  type DedicatedEndpoint,
} from "./dedicated.ts";
import {
  GpuPolicyError,
  buildGpuApprovalRecord,
  canResumeGpuJob,
  classifyGpuError,
  classifyGpuFunding,
  formatMicrosAsEur,
  formatMicrosSpanish,
  inspectGpuArtifactFile,
  isGpuRentalReleased,
  quoteConsentFlags,
  refuseCustomWorkload,
  validateGpuLaunchApproval,
  validateGpuQuote,
  validatePreparePythonResult,
  validatePublishPreconditions,
  type GpuApprovalRecord,
  type GpuFundingClassification,
  type GpuJobLike,
  type GpuQuote,
  type GpuQuoteKind,
} from "./policy.ts";
import { resolveNanApiKeyFromRegistry } from "../api-key.ts";

export interface GpuOperationDeps {
  exec?: NanGpuExec;
  fetchImpl?: typeof fetch;
  agentDir?: string;
  now?: () => Date;
  resolveApiKey?: () => Promise<string | undefined>;
  timeoutMs?: number;
  cliTimeoutMs?: number;
  baseUrl?: string;
  env?: Record<string, string | undefined>;
  verifyPreparedFile?: boolean;
  inspectArtifact?: typeof inspectGpuArtifactFile;
}

function nowOf(deps: GpuOperationDeps): Date {
  return deps.now?.() ?? new Date();
}

function cliOf(deps: GpuOperationDeps): NanGpuCli {
  return new NanGpuCli({
    ...(deps.exec ? { exec: deps.exec } : {}),
    ...(deps.cliTimeoutMs !== undefined
      ? { timeoutMs: deps.cliTimeoutMs }
      : {}),
  });
}

async function resolveKey(deps: GpuOperationDeps): Promise<string | undefined> {
  if (deps.resolveApiKey) return deps.resolveApiKey();
  // The personal NaN key authorizes the GPU plane (2026-12-21 correction,
  // NaN support): registry → stored credential → NAN_API_KEY.
  return resolveNanApiKeyFromRegistry(undefined);
}

function safeDeployments(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry),
    )
    .map((entry) => ({
      ...(typeof entry.id === "string" ? { id: entry.id } : {}),
      ...(typeof entry.status === "string" ? { status: entry.status } : {}),
      ...(typeof entry.endpoint_id === "string"
        ? { endpoint_id: entry.endpoint_id }
        : {}),
      ...(typeof entry.base_model === "string"
        ? { base_model: entry.base_model }
        : {}),
    }));
}

export interface GpuStatusResult {
  cli?: {
    currency?: string;
    available_micros: number;
    active_jobs?: unknown;
    deployments: Array<Record<string, unknown>>;
  };
  funding?: GpuFundingClassification;
  dedicated?:
    | { ok: true; endpoints: DedicatedEndpoint[] }
    | { ok: false; status?: number; detail?: string };
  cliError?: { code: string; message: string; guidance?: string };
}

/**
 * Read-only status: best-effort REST dedicated endpoints with the personal
 * key plus best-effort CLI status (balance/jobs). REST works without the CLI;
 * a missing CLI is a loud `cliError` only when nothing else could answer.
 */
export async function getGpuStatus(
  deps: GpuOperationDeps = {},
): Promise<GpuStatusResult> {
  let cliData: GpuStatusResult["cli"];
  let funding: GpuFundingClassification | undefined;
  let cliError: GpuStatusResult["cliError"];
  try {
    const raw = await cliOf(deps).status();
    const available = raw.available_micros;
    funding = classifyGpuFunding({
      available_micros: available,
      currency: raw.currency,
    });
    cliData = {
      ...(typeof raw.currency === "string" ? { currency: raw.currency } : {}),
      available_micros: available as number,
      ...(raw.active_jobs !== undefined
        ? { active_jobs: raw.active_jobs }
        : {}),
      deployments: safeDeployments(raw.deployments),
    };
  } catch (error) {
    const code =
      error instanceof NanGpuCliError || error instanceof GpuPolicyError
        ? error.code
        : "cli_error";
    const message = error instanceof Error ? error.message : String(error);
    cliError = {
      code,
      message,
      ...(code === "cli_missing" || code === "cli_too_old"
        ? {
            guidance: `Install NaN CLI ${NAN_GPU_MIN_CLI_VERSION}+ and run \`nan auth login\`; the CLI is required for jobs and balance.`,
          }
        : {}),
    };
  }

  let dedicated: GpuStatusResult["dedicated"];
  const apiKey = await resolveKey(deps).catch(() => undefined);
  if (apiKey) {
    dedicated = await fetchDedicatedEndpoints({
      apiKey,
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
      ...(deps.baseUrl ? { baseUrl: deps.baseUrl } : {}),
    });
  }

  if (!cliData) {
    const hasEndpoints =
      dedicated?.ok === true && dedicated.endpoints.length > 0;
    if (!hasEndpoints) {
      const error = cliError ?? {
        code: "status_unavailable",
        message: "No GPU status source is available.",
      };
      throw new NanGpuCliError(
        error.code,
        `${error.message}${error.guidance ? ` ${error.guidance}` : ""}`,
      );
    }
  }

  return {
    ...(cliData ? { cli: cliData } : {}),
    ...(funding ? { funding } : {}),
    ...(dedicated ? { dedicated } : {}),
    ...(cliError ? { cliError } : {}),
  };
}

export interface CheckGpuRequest {
  kind?: GpuQuoteKind | string;
  model?: string;
  file?: string;
  spot?: boolean;
  lora?: string;
  textOnly?: boolean;
  contextLength?: number;
  maxSequences?: number;
  sequenceLength?: number;
  quantization?: string;
  basePrecision?: string;
  adapter?: boolean;
}

export async function checkGpu(
  request: CheckGpuRequest,
  deps: GpuOperationDeps = {},
): Promise<Record<string, unknown>> {
  const cli = cliOf(deps);
  const kind = request.kind ?? "inference";
  if (
    kind !== "inference" &&
    ![
      "train",
      "finetune",
      "abliterate",
      "simulation",
      "quantize",
      "tensor",
    ].includes(kind)
  ) {
    refuseCustomWorkload(kind);
  }
  if (kind === "inference") {
    if (!request.model)
      throw new GpuPolicyError(
        "invalid_arguments",
        "nan_gpu_check needs model for inference.",
      );
    return cli.checkModel(request.model, {
      ...(request.lora ? { lora: request.lora } : {}),
      ...(request.textOnly ? { textOnly: request.textOnly } : {}),
      ...(request.contextLength !== undefined
        ? { contextLength: request.contextLength }
        : {}),
      ...(request.maxSequences !== undefined
        ? { maxSequences: request.maxSequences }
        : {}),
    });
  }
  if (kind === "tensor") {
    if (!request.file)
      throw new GpuPolicyError(
        "invalid_arguments",
        "nan_gpu_check with kind=tensor needs file (use nan_gpu_check_tensor).",
      );
    return cli.checkTensor(request.file);
  }
  if (kind !== "simulation" && !request.model) {
    throw new GpuPolicyError(
      "invalid_arguments",
      `nan_gpu_check ${kind} needs an OWNER/MODEL.`,
    );
  }
  return cli.checkJob(kind, request.model, {
    ...(request.spot ? { spot: request.spot } : {}),
    ...(request.sequenceLength !== undefined
      ? { sequenceLength: request.sequenceLength }
      : {}),
    ...(request.quantization ? { quantization: request.quantization } : {}),
    ...(request.basePrecision ? { basePrecision: request.basePrecision } : {}),
    ...(request.adapter ? { adapter: request.adapter } : {}),
    ...(request.textOnly ? { textOnly: request.textOnly } : {}),
  });
}

export interface QuoteGpuResult {
  kind: GpuQuoteKind;
  quotes: GpuQuote[];
  raw: Record<string, unknown>;
}

export async function quoteGpu(
  request: QuoteCliRequest,
  deps: GpuOperationDeps = {},
): Promise<QuoteGpuResult> {
  const kind = (request.kind ?? "inference") as GpuQuoteKind;
  const cli = cliOf(deps);
  let resumeJobKind: string | undefined;
  if (request.resumeFrom) {
    const rawJob = await cli.jobsShow(request.resumeFrom);
    const job = ((rawJob as { job?: GpuJobLike }).job ?? rawJob) as GpuJobLike;
    const check = canResumeGpuJob(job, nowOf(deps));
    if (!check.allowed) {
      throw new GpuPolicyError(
        "resume_not_allowed",
        check.reason ?? "Job cannot be resumed.",
      );
    }
    resumeJobKind = job.kind;
    if (kind !== "inference" && resumeJobKind && kind !== resumeJobKind) {
      throw new GpuPolicyError(
        "resume_kind_mismatch",
        `Resume must use the original kind "${resumeJobKind}", not "${kind}".`,
      );
    }
  }
  const raw = await cli.quote(request);
  const list = (raw as { quotes?: unknown }).quotes;
  if (!Array.isArray(list)) {
    throw new GpuPolicyError(
      "invalid_quote",
      "nan gpu quote --json response has no quotes[] array.",
    );
  }
  const quotes = list.map((entry) => validateGpuQuote(entry));
  if (quotes.length === 0) {
    throw new GpuPolicyError(
      "no_quotes",
      "The CLI returned no quotes (capacity/constraints unavailable); do not substitute silently.",
    );
  }
  cacheGpuQuotes(quotes, { kind, now: nowOf(deps), agentDir: deps.agentDir });
  return { kind, quotes, raw };
}

export interface ApproveGpuRequest {
  quoteId: string;
  maxEur: string | number;
  acceptUnverified: boolean;
  acceptRestricted: boolean;
}

export function approveGpu(
  request: ApproveGpuRequest,
  deps: GpuOperationDeps = {},
): GpuApprovalRecord {
  const cached = findCachedGpuQuote(request.quoteId, {
    agentDir: deps.agentDir,
  });
  if (!cached) {
    throw new GpuPolicyError(
      "unknown_quote",
      `Unknown quote "${request.quoteId}". Request a fresh quote first; approval can only bind to a cached quote.`,
    );
  }
  const quote = validateGpuQuote(cached);
  const kind = cached.kind;
  const record = buildGpuApprovalRecord({
    quote,
    maxEur: request.maxEur,
    acceptUnverified: request.acceptUnverified,
    acceptRestricted: request.acceptRestricted,
    now: nowOf(deps),
    kind,
  });
  writeGpuApproval(record, deps.agentDir);
  return record;
}

export interface LaunchGpuRequest {
  quoteId: string;
  maxEur?: string | number;
}

export interface LaunchGpuResult {
  quoteId: string;
  kind: GpuQuoteKind;
  deploymentId: string;
  endpointId?: string;
  status?: string;
  raw: Record<string, unknown>;
}

export async function launchGpu(
  request: LaunchGpuRequest,
  deps: GpuOperationDeps = {},
): Promise<LaunchGpuResult> {
  const cached = findCachedGpuQuote(request.quoteId, {
    agentDir: deps.agentDir,
  });
  if (!cached) {
    throw new GpuPolicyError(
      "unknown_quote",
      `Unknown quote "${request.quoteId}". Request a fresh quote and human approval first.`,
    );
  }
  const quote = validateGpuQuote(cached);
  const approval = readGpuApproval(request.quoteId, deps.agentDir);
  const validated = validateGpuLaunchApproval({
    quote,
    approval,
    now: nowOf(deps),
    ...(request.maxEur !== undefined
      ? { requestedMaxEur: request.maxEur }
      : {}),
  });
  const cli = cliOf(deps);
  const raw = await cli.launch({
    kind: cached.kind,
    quoteId: quote.id,
    maxMicros: validated.maxMicros,
    acceptUnverified: validated.flags.acceptUnverified,
    acceptRestricted: validated.flags.acceptRestricted,
    ...(quote.spot === true ? { spot: true } : {}),
  });
  const deployment = (raw as { deployment?: Record<string, unknown> })
    .deployment;
  if (
    !deployment ||
    typeof deployment !== "object" ||
    typeof deployment.id !== "string" ||
    deployment.id === ""
  ) {
    throw new NanGpuCliError(
      "launch_outcome_unknown",
      "Launch response lacked deployment.id; outcome is unknown. Verify status/jobs before any retry.",
      { outcomeUnknown: true },
    );
  }
  const endpointId =
    typeof deployment.endpoint_id === "string"
      ? deployment.endpoint_id
      : typeof (raw as { endpoint_id?: unknown }).endpoint_id === "string"
        ? (raw as { endpoint_id: string }).endpoint_id
        : undefined;
  return {
    quoteId: quote.id,
    kind: cached.kind,
    deploymentId: deployment.id,
    ...(endpointId ? { endpointId } : {}),
    ...(typeof deployment.status === "string"
      ? { status: deployment.status }
      : {}),
    raw,
  };
}

export interface ShowGpuResult {
  job: GpuJobLike;
  released: boolean;
  release: ReturnType<typeof isGpuRentalReleased>;
}

export async function showGpu(
  jobId: string,
  deps: GpuOperationDeps = {},
): Promise<ShowGpuResult> {
  const raw = await cliOf(deps).jobsShow(jobId);
  const job = ((raw as { job?: GpuJobLike }).job ?? raw) as GpuJobLike;
  const release = isGpuRentalReleased(job);
  return { job, released: release.released, release };
}

export interface StopGpuResult {
  id: string;
  kind: "job" | "inference";
  released: boolean;
  release: ReturnType<typeof isGpuRentalReleased>;
  job?: GpuJobLike;
  verificationError?: string;
}

export async function stopGpu(
  request: { id: string; kind?: "job" | "inference" },
  deps: GpuOperationDeps = {},
): Promise<StopGpuResult> {
  const kind = request.kind ?? "job";
  const cli = cliOf(deps);
  await cli.stop({ kind, id: request.id });
  try {
    if (kind === "job") {
      const raw = await cli.jobsShow(request.id);
      const job = ((raw as { job?: GpuJobLike }).job ?? raw) as GpuJobLike;
      const release = isGpuRentalReleased(job);
      return { id: request.id, kind, released: release.released, release, job };
    }
    const status = await cli.status();
    const deployments = Array.isArray(status.deployments)
      ? status.deployments
      : [];
    const deployment = deployments.find(
      (entry) =>
        entry &&
        typeof entry === "object" &&
        (entry as { id?: unknown }).id === request.id,
    ) as GpuJobLike | undefined;
    if (!deployment) {
      const release = isGpuRentalReleased({});
      return {
        id: request.id,
        kind,
        released: false,
        release: { ...release, reason: "Deployment not found in status." },
      };
    }
    const release = isGpuRentalReleased(deployment);
    return { id: request.id, kind, released: release.released, release };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const release = isGpuRentalReleased({});
    return {
      id: request.id,
      kind,
      released: false,
      release: {
        ...release,
        reason: `Stop completed but release verification failed: ${message}`,
      },
      verificationError: message,
    };
  }
}

export interface DownloadGpuResult {
  receipt: Record<string, unknown>;
  artifact?: ReturnType<typeof inspectGpuArtifactFile>;
  inspectionError?: string;
}

export async function downloadGpu(
  request: { jobId: string; out: string },
  deps: GpuOperationDeps = {},
): Promise<DownloadGpuResult> {
  const receipt = await cliOf(deps).download(request);
  if (!existsSync(request.out)) return { receipt };
  try {
    const inspector = deps.inspectArtifact ?? inspectGpuArtifactFile;
    return { receipt, artifact: inspector(request.out) };
  } catch (error) {
    if (error instanceof GpuPolicyError)
      return { receipt, inspectionError: error.message };
    throw error;
  }
}

export interface PublishGpuRequest {
  jobId: string;
  privateRepo: string;
  confirm: boolean;
  wait?: boolean;
}

export interface PublishGpuResult {
  jobId: string;
  privateRepo: string;
  wait: boolean;
  sha: string;
  raw: Record<string, unknown>;
}

export async function publishGpu(
  request: PublishGpuRequest,
  deps: GpuOperationDeps = {},
): Promise<PublishGpuResult> {
  const cli = cliOf(deps);
  const rawJob = await cli.jobsShow(request.jobId);
  const job = ((rawJob as { job?: GpuJobLike }).job ?? rawJob) as GpuJobLike;
  const wait = request.wait === true;
  let waitSupported = true;
  if (wait) {
    const help = await cli.publishHelp();
    waitSupported = /(?:^|\s)--wait(?:\s|$)/m.test(help);
  }
  const env = deps.env ?? process.env;
  const hasHfToken =
    typeof env.HF_TOKEN === "string" && env.HF_TOKEN.trim() !== "";
  const validated = validatePublishPreconditions({
    job,
    privateRepo: request.privateRepo,
    confirm: request.confirm,
    wait,
    waitSupported,
    hasHfToken,
  });
  const raw = await cli.publish({
    jobId: request.jobId,
    privateRepo: validated.privateRepo,
    confirm: true,
    wait: validated.wait,
  });
  if ((raw as { private?: unknown }).private !== true) {
    throw new GpuPolicyError(
      "publish_not_private",
      "Publish response did not confirm private=true; inspect the repository before trusting it.",
    );
  }
  const commit = (raw as { commit?: { sha?: unknown } }).commit;
  const sha =
    typeof (raw as { sha?: unknown }).sha === "string"
      ? (raw as { sha: string }).sha
      : typeof (raw as { commit_sha?: unknown }).commit_sha === "string"
        ? (raw as { commit_sha: string }).commit_sha
        : typeof commit?.sha === "string"
          ? commit.sha
          : undefined;
  if (!sha) {
    throw new GpuPolicyError(
      "publish_no_commit",
      "Publish response has no commit sha; verify the repository destination before retrying.",
    );
  }
  return {
    jobId: request.jobId,
    privateRepo: validated.privateRepo,
    wait: validated.wait,
    sha,
    raw,
  };
}

export function preparePythonGpu(
  input: { script: string; input?: string; out: string },
  deps: GpuOperationDeps = {},
): Promise<Record<string, unknown>> {
  return (async () => {
    const raw = await cliOf(deps).preparePython(input);
    const result = validatePreparePythonResult(raw);
    if (existsSync(input.out)) {
      const stat = lstatSync(input.out);
      const bytes = readFileSync(input.out);
      const digest = createHash("sha256").update(bytes).digest("hex");
      if (
        stat.isSymbolicLink() ||
        !stat.isFile() ||
        stat.size !== result.output_bytes ||
        digest !== result.sha256
      ) {
        throw new GpuPolicyError(
          "prepare_receipt_mismatch",
          "Prepared job.json does not match the CLI receipt (size/sha256); do not upload or share it.",
        );
      }
    } else if (deps.verifyPreparedFile === true) {
      throw new GpuPolicyError(
        "prepare_file_missing",
        `prepare-python reported success but ${input.out} does not exist.`,
      );
    }
    return result as unknown as Record<string, unknown>;
  })();
}

// ── text formatters (projected safe fields only) ───────────────────────────

export function formatQuoteSummary(quote: GpuQuote): string {
  const gpu = quote.gpu
    ? `${quote.gpu}${quote.gpu_count ? ` x${quote.gpu_count}` : ""}`
    : "GPU ?";
  const expiry = quote.expires_at;
  const flags = quoteConsentFlags(quote);
  const consent = [
    flags.acceptUnverified ? "--accept-unverified" : "",
    flags.acceptRestricted ? "--accept-restricted" : "",
  ].filter(Boolean);
  return `${quote.id} · ${quote.model ?? "model ?"} · ${gpu} · ${quote.region ?? "region ?"} · ${quote.spot ? "Spot (interruptible)" : "on-demand"} · ${quote.hourly_micros !== undefined ? `${formatMicrosSpanish(quote.hourly_micros)}/h` : "hourly ?"} · expires ${expiry} · max ${formatMicrosSpanish(quote.max_cost_micros)} · --max-eur ${formatMicrosAsEur(quote.max_cost_micros)}${consent.length ? ` · ${consent.join(" ")}` : ""}`;
}

export function formatQuotesText(quotes: readonly GpuQuote[]): string {
  const lines = [
    "Quotes (compare price, region, Spot risk and expiry; use /nan-gpu approve after human review):",
  ];
  for (const quote of quotes) lines.push(`  ${formatQuoteSummary(quote)}`);
  lines.push(
    "  Startup and release are included in max_cost_micros; never increase a cap to make an offer fit.",
  );
  return lines.join("\n");
}

export function formatStatusText(status: GpuStatusResult): string {
  const lines = ["NaN Dedicated GPU status"];
  if (status.cli) {
    if (status.cli.available_micros !== undefined) {
      lines.push(
        `  Balance: ${formatMicrosSpanish(status.cli.available_micros)} (available_micros ${status.cli.available_micros})${status.funding ? ` · ${status.funding.state}` : ""}`,
      );
    }
    if (status.funding?.warning) lines.push(`  ⚠ ${status.funding.warning}`);
    if (status.cli.active_jobs !== undefined) {
      const active = Array.isArray(status.cli.active_jobs)
        ? status.cli.active_jobs.length
        : status.cli.active_jobs;
      lines.push(`  active jobs: ${String(active)}`);
    }
    if (status.cli.deployments.length > 0) {
      lines.push("  deployments:");
      for (const deployment of status.cli.deployments) {
        lines.push(
          `    ${String(deployment.id ?? "?")} · ${String(deployment.status ?? "?")}${deployment.endpoint_id ? ` · endpoint ${String(deployment.endpoint_id)}` : ""}${deployment.base_model ? ` · ${String(deployment.base_model)}` : ""}`,
        );
      }
    }
  }
  if (status.dedicated?.ok && status.dedicated.endpoints.length > 0) {
    lines.push("  dedicated endpoints (GET /dedicated/v1/models):");
    for (const endpoint of status.dedicated.endpoints) {
      const created = endpoint.created
        ? new Date(endpoint.created * 1000).toISOString()
        : "date ?";
      lines.push(
        `    ${endpoint.id} · ${endpoint.base_model ?? "legacy key"} · ${created}`,
      );
    }
  }
  if (status.cliError) {
    lines.push(`  CLI: ${status.cliError.code}: ${status.cliError.message}`);
    if (status.cliError.guidance) lines.push(`  ${status.cliError.guidance}`);
  }
  if (lines.length === 1)
    lines.push("  No dedicated endpoints and no CLI balance available.");
  return lines.join("\n");
}

export function formatShowText(result: ShowGpuResult): string {
  const job = result.job;
  const lines = [
    `Job ${String(job.id ?? "?")}: job_state=${String(job.job_state ?? "?")} rental_status=${String(job.status ?? job.rental?.status ?? "?")}`,
    `  released=${result.released ? "yes" : "no"} · billing_ended_at=${result.release.billingEndedAt ?? "missing"}`,
  ];
  if (result.release.reason) lines.push(`  ${result.release.reason}`);
  if (job.artifact_bytes !== undefined)
    lines.push(`  artifact_bytes=${String(job.artifact_bytes)}`);
  if (job.failure_code)
    lines.push(`  failure_code=${String(job.failure_code)}`);
  if (job.has_checkpoint !== undefined) {
    lines.push(`  has_checkpoint=${String(job.has_checkpoint)}`);
    if (job.kind) lines.push(`  kind=${String(job.kind)}`);
  }
  return lines.join("\n");
}

export function formatStopText(result: StopGpuResult): string {
  const lines = [
    `Stopped ${result.kind} ${result.id}.`,
    `  released=${result.released ? "yes" : "no"} · status=${result.release.status ?? "?"} · billing_ended_at=${result.release.billingEndedAt ?? "missing"}`,
  ];
  if (result.release.reason) lines.push(`  ${result.release.reason}`);
  return lines.join("\n");
}

export function formatDownloadText(result: DownloadGpuResult): string {
  const lines = [
    `Downloaded ${String((result.receipt as { path?: unknown }).path ?? "artifact")}.`,
  ];
  if (result.inspectionError) {
    lines.push(`  inspection: ${result.inspectionError}`);
    return lines.join("\n");
  }
  if (!result.artifact) {
    lines.push("  artifact file not found for inspection.");
    return lines.join("\n");
  }
  lines.push(
    `  entries: ${result.artifact.entries.map((entry) => `${entry.name} (${entry.size} bytes)`).join(", ") || "none"}`,
  );
  if (result.artifact.report) {
    lines.push(
      `  report.json: ${result.artifact.report.truncated ? `truncated at ${result.artifact.report.text.length} chars` : result.artifact.report.text}`,
    );
  }
  return lines.join("\n");
}

export function formatPublishText(result: PublishGpuResult): string {
  return `Published ${result.jobId} privately to ${result.privateRepo} (commit ${result.sha}, wait=${result.wait}).`;
}

export function formatCapabilitiesText(raw: Record<string, unknown>): string {
  const capabilities = raw as {
    version?: unknown;
    managed?: {
      available?: unknown;
      kinds?: unknown;
      spot?: unknown;
      on_demand?: unknown;
    };
    python?: { available?: unknown };
    docker?: { available?: unknown };
  };
  const kinds = Array.isArray(capabilities.managed?.kinds)
    ? capabilities.managed.kinds.join(", ")
    : "none";
  return [
    `GPU capabilities (version ${String(capabilities.version)}):`,
    `  managed.available=${String(capabilities.managed?.available)} · kinds=${kinds} · spot=${String(capabilities.managed?.spot)} · on_demand=${String(capabilities.managed?.on_demand)}`,
    `  custom Python/Docker/isolated workloads are ALWAYS STOP regardless of this response.`,
  ].join("\n");
}

export function formatGpuError(error: unknown): string {
  if (error instanceof NanGpuCliError) {
    const classification = classifyGpuError({
      code: error.code,
      status: error.status ?? null,
      message: error.message,
    });
    const guidance =
      error.outcomeUnknown || classification.requiresStateVerification
        ? `\n${classification.guidance}`
        : "";
    return `${error.code}: ${error.message}${guidance}`;
  }
  if (error instanceof GpuPolicyError) {
    const classification = classifyGpuError({
      code: error.code,
      message: error.message,
    });
    return `${error.code}: ${error.message}${classification.requiresStateVerification ? `\n${classification.guidance}` : ""}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Used by tests/consumers that need the cached quotes without another CLI call. */
export function cachedQuotes(agentDir?: string): GpuQuote[] {
  return readCachedGpuQuotes(agentDir).map((record) =>
    validateGpuQuote(record),
  );
}
