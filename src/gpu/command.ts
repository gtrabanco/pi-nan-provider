/**
 * `/nan-gpu` — human, deterministic command over the NaN GPU CLI (issue #120,
 * S6): status, capabilities, quote, approve, show, stop and download. The
 * model keeps the judgment via the deferred `nan_gpu_*` tools; this command
 * is the only route that can write a spending approval record.
 */

import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from "@earendil-works/pi-coding-agent";
import { resolveNanApiKeyFromRegistry } from "../api-key.ts";
import { gpuGateBlockReason } from "./gate.ts";
import { formatMicrosAsEur, formatMicrosSpanish } from "./policy.ts";
import { NanGpuCli } from "./cli.ts";
import {
  approveGpu,
  downloadGpu,
  formatCapabilitiesText,
  formatDownloadText,
  formatGpuError,
  formatQuotesText,
  formatShowText,
  formatStatusText,
  formatStopText,
  getGpuStatus,
  quoteGpu,
  showGpu,
  stopGpu,
  type GpuOperationDeps,
} from "./operations.ts";

const USAGE =
  "Usage: /nan-gpu [status] · capabilities · quote <model|kind> [--minutes 5-120] [--spot] [--region R] [job flags] · approve <quote-id> --max-eur EUR [--accept-unverified] [--accept-restricted] · show <job-id> · stop <job-id> [--inference] · download <job-id> --out PATH · help";

export interface NanGpuCommandDeps extends GpuOperationDeps {}

function tokensOf(args: string): string[] {
  return args.trim().split(/\s+/).filter(Boolean);
}

function withCtx(
  deps: NanGpuCommandDeps,
  ctx: ExtensionCommandContext,
): GpuOperationDeps {
  if (deps.resolveApiKey) return deps;
  return {
    ...deps,
    // The personal NaN key authorizes the GPU plane (2026-12-21 correction,
    // NaN support): registry → stored credential → NAN_API_KEY.
    resolveApiKey: async () =>
      resolveNanApiKeyFromRegistry(
        ctx.modelRegistry as
          | {
              getApiKeyForProvider?(
                provider: string,
              ): Promise<string | undefined>;
            }
          | undefined,
      ),
  };
}

interface ParsedQuoteCommand {
  request: Record<string, unknown>;
}

function parseQuoteTokens(
  tokens: string[],
): { ok: true; value: ParsedQuoteCommand } | { ok: false; error: string } {
  const request: Record<string, unknown> = {};
  let positional = 0;
  const needsValue = new Set([
    "--minutes",
    "--region",
    "--lora",
    "--context-length",
    "--max-sequences",
    "--data-id",
    "--steps",
    "--sequence-length",
    "--learning-rate",
    "--seed",
    "--rank",
    "--base-precision",
    "--quantization",
    "--diffusion",
    "--resume-from",
    "--file",
  ]);
  const numeric = new Set([
    "--minutes",
    "--context-length",
    "--max-sequences",
    "--steps",
    "--sequence-length",
    "--learning-rate",
    "--seed",
    "--rank",
    "--diffusion",
  ]);
  const jobKinds = [
    "train",
    "finetune",
    "abliterate",
    "simulation",
    "quantize",
    "tensor",
    "python",
    "docker",
    "isolated",
  ];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.startsWith("--")) {
      const key = token.slice(2);
      if (needsValue.has(token)) {
        const value = tokens[i + 1];
        if (value === undefined)
          return { ok: false, error: `Missing value for ${token}. ${USAGE}` };
        i += 1;
        const field = key.replace(/-([a-z])/g, (_, ch: string) =>
          ch.toUpperCase(),
        );
        if (numeric.has(token)) {
          const parsed = Number(value);
          if (!Number.isFinite(parsed))
            return {
              ok: false,
              error: `Invalid number for ${token}: ${value}`,
            };
          request[field] = parsed;
        } else {
          request[field] = value;
        }
      } else if (token === "--spot") {
        request.spot = true;
      } else if (token === "--text-only") {
        request.textOnly = true;
      } else if (token === "--adapter") {
        request.adapter = true;
      } else {
        return { ok: false, error: `Unknown flag ${token}. ${USAGE}` };
      }
      continue;
    }
    if (positional === 0 && jobKinds.includes(token.toLowerCase())) {
      request.kind = token.toLowerCase();
      positional += 1;
      continue;
    }
    if (positional === 0 || (request.kind !== undefined && positional === 1)) {
      if (request.model === undefined && request.file === undefined) {
        if (request.kind === "tensor") request.file = token;
        else request.model = token;
      } else {
        return { ok: false, error: `Unexpected argument "${token}". ${USAGE}` };
      }
      positional += 1;
      continue;
    }
    return { ok: false, error: `Unexpected argument "${token}". ${USAGE}` };
  }
  if (request.kind === undefined) request.kind = "inference";
  if (
    request.kind !== "tensor" &&
    request.model === undefined &&
    request.kind !== "simulation"
  ) {
    // A resumed quote omits the model and uses --resume-from instead.
    if (request.resumeFrom === undefined)
      return { ok: false, error: `quote needs a model. ${USAGE}` };
  }
  if (request.kind === "tensor" && request.file === undefined)
    return { ok: false, error: `quote tensor needs a script file. ${USAGE}` };
  return { ok: true, value: { request } };
}

export function registerNanGpuCommand(
  pi: ExtensionAPI,
  deps: NanGpuCommandDeps = {},
): void {
  pi.registerCommand("nan-gpu", {
    description:
      "NaN Dedicated GPU deterministic steps: status, capabilities, quote, approve (spending approval), show, stop, download",
    getArgumentCompletions: (argumentPrefix: string) => {
      const prefix = argumentPrefix.trim().toLowerCase();
      const items = [
        {
          value: "status",
          label: "status",
          description: "Show dedicated endpoints and CLI GPU balance/jobs",
        },
        {
          value: "capabilities",
          label: "capabilities",
          description: "Show CLI job capabilities",
        },
        {
          value: "quote ",
          label: "quote",
          description:
            "Request a free quote (model, --minutes 5-120, --spot, ...)",
        },
        {
          value: "approve ",
          label: "approve",
          description:
            "Approve a quote: approve <quote-id> --max-eur EUR [consent flags]",
        },
        {
          value: "show ",
          label: "show",
          description: "Show a job and its release verification",
        },
        {
          value: "stop ",
          label: "stop",
          description: "Stop a job or deployment and verify release",
        },
        {
          value: "download ",
          label: "download",
          description:
            "Download a job artifact safely: download <job-id> --out PATH",
        },
        { value: "help", label: "help", description: "Show the usage line" },
      ].filter((item) => item.value.startsWith(prefix));
      return items.length > 0 ? items : null;
    },
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const tokens = tokensOf(args);
      const [rawSubcommand = "status", ...rest] = tokens;
      const subcommand = rawSubcommand.toLowerCase();
      const callDeps = withCtx(deps, ctx);
      // The GPU plane runs on the personal key (2026-12-21 correction, NaN
      // support): the only gate is the #120 tools toggle, reported with the
      // honest reason when the caller disabled it.
      const gateReason = gpuGateBlockReason();
      if (gateReason) {
        ctx.ui.notify(`/nan-gpu unavailable: ${gateReason}`, "warning");
        return;
      }
      try {
        if (
          subcommand === "help" ||
          subcommand === "--help" ||
          subcommand === "-h"
        ) {
          ctx.ui.notify(USAGE, "info");
          return;
        }
        if (subcommand === "status" && rest.length === 0) {
          const status = await getGpuStatus(callDeps);
          ctx.ui.notify(formatStatusText(status), "info");
          return;
        }
        if (subcommand === "capabilities" && rest.length === 0) {
          const cli = new NanGpuCli({
            ...(callDeps.exec ? { exec: callDeps.exec } : {}),
            ...(callDeps.cliTimeoutMs !== undefined
              ? { timeoutMs: callDeps.cliTimeoutMs }
              : {}),
          });
          const raw = await cli.getCapabilities();
          ctx.ui.notify(
            formatCapabilitiesText(raw as unknown as Record<string, unknown>),
            "info",
          );
          return;
        }
        if (subcommand === "quote") {
          const parsed = parseQuoteTokens(rest);
          if (!parsed.ok) {
            ctx.ui.notify(parsed.error, "warning");
            return;
          }
          const result = await quoteGpu(
            parsed.value.request as never,
            callDeps,
          );
          ctx.ui.notify(formatQuotesText(result.quotes), "info");
          return;
        }
        if (subcommand === "approve") {
          const quoteId = rest[0];
          if (!quoteId || quoteId.startsWith("--")) {
            ctx.ui.notify(`approve needs a quote id. ${USAGE}`, "warning");
            return;
          }
          let maxEur: string | undefined;
          let acceptUnverified = false;
          let acceptRestricted = false;
          let badFlag: string | undefined;
          for (let i = 1; i < rest.length; i += 1) {
            const token = rest[i]!;
            if (token === "--max-eur") {
              maxEur = rest[i + 1];
              if (maxEur === undefined) {
                ctx.ui.notify(
                  `Missing value for --max-eur. ${USAGE}`,
                  "warning",
                );
                return;
              }
              i += 1;
            } else if (token === "--accept-unverified") {
              acceptUnverified = true;
            } else if (token === "--accept-restricted") {
              acceptRestricted = true;
            } else {
              badFlag = token;
              break;
            }
          }
          if (badFlag || maxEur === undefined) {
            ctx.ui.notify(
              badFlag
                ? `Unknown approve flag ${badFlag}. ${USAGE}`
                : `approve needs --max-eur EUR. ${USAGE}`,
              "warning",
            );
            return;
          }
          const record = approveGpu(
            { quoteId, maxEur, acceptUnverified, acceptRestricted },
            callDeps,
          );
          ctx.ui.notify(
            `Approved quote ${record.quote_id}: max ${record.max_micros} micros (${formatMicrosSpanish(record.max_micros)}, --max-eur ${formatMicrosAsEur(record.max_micros)}) · expires ${record.expires_at} · accept-unverified=${record.accept_unverified} · accept-restricted=${record.accept_restricted}. The launch tool will use exactly this cap and these matrix flags.`,
            "info",
          );
          return;
        }
        if (subcommand === "show") {
          const jobId = rest[0];
          if (!jobId || rest.length > 1) {
            ctx.ui.notify(`show needs one job id. ${USAGE}`, "warning");
            return;
          }
          const result = await showGpu(jobId, callDeps);
          ctx.ui.notify(formatShowText(result), "info");
          return;
        }
        if (subcommand === "stop") {
          const id = rest[0];
          if (!id) {
            ctx.ui.notify(
              `stop needs a job or deployment id. ${USAGE}`,
              "warning",
            );
            return;
          }
          const inference = rest.includes("--inference");
          const unknown = rest
            .slice(1)
            .filter((token) => token !== "--inference");
          if (unknown.length > 0) {
            ctx.ui.notify(
              `Unknown stop flag ${unknown[0]}. ${USAGE}`,
              "warning",
            );
            return;
          }
          const result = await stopGpu(
            { id, kind: inference ? "inference" : "job" },
            callDeps,
          );
          ctx.ui.notify(formatStopText(result), "info");
          return;
        }
        if (subcommand === "download") {
          const jobId = rest[0];
          const outIndex = rest.indexOf("--out");
          const out = outIndex >= 0 ? rest[outIndex + 1] : undefined;
          if (!jobId || out === undefined || rest.length !== 3) {
            ctx.ui.notify(
              `download needs <job-id> --out PATH. ${USAGE}`,
              "warning",
            );
            return;
          }
          const result = await downloadGpu({ jobId, out }, callDeps);
          ctx.ui.notify(formatDownloadText(result), "info");
          return;
        }
        ctx.ui.notify(USAGE, "warning");
      } catch (error) {
        ctx.ui.notify(formatGpuError(error), "warning");
      }
    },
  });
}
