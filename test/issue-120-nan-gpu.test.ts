/**
 * ACCEPTANCE TESTS — issue #120
 * `/nan-gpu`: deferred `nan_gpu_*` tools and human command over the `nan gpu`
 * CLI, deterministic policy, human approval gate, `/nan-mcp` GPU gate,
 * `/nan-settings` shell block and `/nan-usage` GPU section.
 *
 * Frozen-failure corpus for docs/fix/issue-120-nan-gpu/SPEC.md (O1–O18).
 * Every CLI, HTTP and filesystem side effect is injected; the preloaded
 * network guard keeps accidental live calls loud.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type {
  ExtensionAPI,
  ExtensionCommandContext,
  ToolDefinition,
} from "@earendil-works/pi-coding-agent";
import type { NanGpuExec, NanGpuExecResult } from "../src/gpu/cli.ts";
import {
  NAN_GPU_MIN_CLI_VERSION,
  NanGpuCli,
  NanGpuCliError,
  createNodeNanGpuExec,
  parseNanCliVersion,
  compareSemver,
} from "../src/gpu/cli.ts";
import {
  CUSTOM_WORKLOAD_KINDS,
  MANAGED_JOB_KINDS,
  MICROS_PER_EUR,
  RESUMABLE_JOB_KINDS,
  RESUME_MIN_REMAINING_MS,
  GpuPolicyError,
  assertManagedCapabilities,
  buildGpuApprovalRecord,
  canResumeGpuJob,
  classifyDedicatedChatError,
  classifyGpuError,
  classifyGpuFunding,
  formatMicrosAsEur,
  formatMicrosSpanish,
  inspectGpuArtifactBytes,
  inspectGpuArtifactFile,
  isGpuRentalReleased,
  isQuoteExpired,
  parseMaxEurToMicros,
  quoteConsentFlags,
  refuseCustomWorkload,
  shouldRetryDedicatedChatOnce,
  validateCheckImageResult,
  validateGpuLaunchApproval,
  validateGpuQuote,
  validatePreparePythonResult,
  validatePublishPreconditions,
} from "../src/gpu/policy.ts";
import {
  GPU_APPROVALS_FILE,
  GPU_QUOTES_FILE,
  cacheGpuQuotes,
  findCachedGpuQuote,
  readCachedGpuQuotes,
  readGpuApproval,
  writeGpuApproval,
} from "../src/gpu/approvals.ts";
import {
  dedicatedModelsUrl,
  fetchDedicatedEndpoints,
} from "../src/gpu/dedicated.ts";
import { nanGpuTools, NAN_GPU_TOOL_NAMES } from "../src/gpu/tools.ts";
import { registerNanGpuCommand } from "../src/gpu/command.ts";
import {
  gpuGateBlockReason,
  gpuToolsEnabled,
  gpuToolsSource,
} from "../src/gpu/gate.ts";
import {
  isNanGpuShellInvocation,
  registerNanGpuShellGuard,
} from "../src/gpu/shell-guard.ts";
import {
  NAN_STATE_FILE,
  readNanGpuShellBlocked,
  writeNanGpuShellBlocked,
  writeBridgeState,
} from "../src/nan-state.ts";
import { registerNanMcpCommand } from "../src/commands.ts";
import { registerNanSettingsCommand } from "../src/feedback-command.ts";
import extension from "../src/index.ts";
import {
  buildUsageMessage,
  fetchUsageReport,
  registerNanUsageCommand,
  type UsageReport,
} from "../src/usage.ts";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const FUTURE = "2026-12-21T13:00:00.000Z";
const DIGEST = `sha256:${"a".repeat(64)}`;

let scratchDirs: string[] = [];
function scratch(prefix = "nan120-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratchDirs.push(dir);
  return dir;
}

const savedEnv = new Map<string, string | undefined>();
function setEnv(key: string, value: string | undefined): void {
  if (!savedEnv.has(key)) savedEnv.set(key, process.env[key]);
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

beforeEach(() => {
  savedEnv.clear();
});

afterEach(() => {
  for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
  scratchDirs = [];
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

// ── fixtures ──────────────────────────────────────────────────────────────

function quoteFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "q-1",
    model: "Qwen/Qwen2.5-0.5B-Instruct",
    gpu: "RTX 4090",
    gpu_count: 1,
    region: "Europe",
    spot: false,
    hourly_micros: 1_200_000,
    max_cost_micros: 2_375_000,
    startup_seconds: 60,
    minutes: 15,
    release_seconds: 30,
    expires_at: FUTURE,
    compatibility: "verified",
    requires_consent: false,
    restricted: false,
    ...overrides,
  };
}

const CAPABILITIES = {
  version: 1,
  managed: {
    available: true,
    kinds: [
      "train",
      "finetune",
      "abliterate",
      "simulation",
      "quantize",
      "tensor",
    ],
    spot: true,
    on_demand: true,
  },
  python: { available: false, reason: "isolation_unavailable" },
  docker: { available: false, reason: "isolation_unavailable" },
};

const STATUS = {
  currency: "EUR",
  available_micros: 4_500_000,
  active_jobs: 1,
  deployments: [{ id: "dep-1", status: "ready", endpoint_id: "ep-1" }],
};

const JOB_DONE = {
  id: "job-1",
  job_state: "done",
  artifact_bytes: 128,
  has_checkpoint: false,
  expires_at: "2026-12-22T12:00:00.000Z",
  status: "stopped",
  billing_started_at: "2026-12-21T10:00:00.000Z",
  billing_ended_at: "2026-12-21T10:05:00.000Z",
  cost_micros: 1_000_000,
  failure_code: "",
};

const JOB_RESUMABLE = {
  id: "job-2",
  kind: "finetune",
  job_state: "failed",
  has_checkpoint: true,
  expires_at: "2026-12-21T16:00:01.000Z",
  status: "failed",
  rental: { status: "failed", billing_ended_at: "2026-12-21T11:00:00.000Z" },
};

interface ExecCall {
  args: string[];
}

function ok(stdout: unknown, stderr = ""): NanGpuExecResult {
  return {
    exitCode: 0,
    stdout: typeof stdout === "string" ? stdout : JSON.stringify(stdout),
    stderr,
  };
}

function fail(
  exitCode: number,
  code: string,
  message: string,
  status?: number,
): NanGpuExecResult {
  return {
    exitCode,
    stdout: "",
    stderr: JSON.stringify({
      error: code,
      message,
      ...(status !== undefined ? { status } : {}),
    }),
  };
}

function fakeExec(
  overrides: {
    version?: string;
    capabilities?: unknown;
    status?: unknown;
    quoteResult?: unknown;
    launchResult?: unknown;
    jobShow?: unknown;
    stopStatus?: unknown;
    downloadHandler?: (args: readonly string[]) => NanGpuExecResult;
    publishHelp?: string;
    publishResult?: unknown;
  } = {},
) {
  const calls: ExecCall[] = [];
  const exec: NanGpuExec = async (args) => {
    calls.push({ args: [...args] });
    const line = args.join(" ");
    if (line === "--version")
      return ok(`nan ${overrides.version ?? "0.2.14"}\n`);
    if (line === "gpu jobs capabilities --json")
      return ok(overrides.capabilities ?? CAPABILITIES);
    if (line === "gpu status --json") return ok(overrides.status ?? STATUS);
    if (
      line.startsWith("gpu quote ") ||
      line.includes(" jobs quote ") ||
      line.includes(" jobs tensor ")
    ) {
      return ok(overrides.quoteResult ?? { quotes: [quoteFixture()] });
    }
    if (line.startsWith("gpu check ") || line.includes(" jobs check ")) {
      return ok({
        eligible: true,
        requires_dataset: false,
        min_vram_gb: 16,
        restricted: false,
      });
    }
    if (line.startsWith("gpu jobs check-image ")) {
      const digest = args[args.indexOf("--digest") + 1];
      return ok({
        local_only: true,
        hosted_execution: false,
        profile: "app-v1",
        digest,
      });
    }
    if (line.startsWith("gpu jobs check-tensor "))
      return ok({ local_only: true, operations: 2 });
    if (line.startsWith("gpu jobs prepare-python ")) {
      return ok({
        local_only: true,
        output_bytes: 123,
        sha256: "b".repeat(64),
      });
    }
    if (line.includes(" jobs launch ") || line.startsWith("gpu launch ")) {
      return ok(
        overrides.launchResult ?? {
          deployment: { id: "job-1", status: "queued" },
          quote_id: "q-1",
        },
      );
    }
    if (line === "gpu jobs ls --json") {
      return ok({ jobs: [JOB_DONE], unavailable_jobs: 1 });
    }
    if (line.startsWith("gpu jobs show ")) {
      return ok(overrides.jobShow ?? JOB_DONE);
    }
    if (line.startsWith("gpu jobs stop ")) return ok("stopped\n");
    if (line.startsWith("gpu stop ")) return ok("stopped\n");
    if (line.startsWith("gpu jobs download ")) {
      if (overrides.downloadHandler) return overrides.downloadHandler(args);
      const out = args[args.indexOf("--out") + 1]!;
      return ok({ path: out, bytes: 512 });
    }
    if (line === "gpu jobs publish --help") {
      return ok(
        overrides.publishHelp ??
          "Usage: nan gpu jobs publish JOB_ID --wait --private-repo OWNER/NAME --confirm\n",
      );
    }
    if (line.startsWith("gpu jobs publish ")) {
      return ok(
        overrides.publishResult ?? { private: true, commit_sha: "abc123" },
      );
    }
    return fail(1, "unexpected", `unexpected args: ${line}`);
  };
  return { exec, calls };
}

function missingExec(): NanGpuExec {
  return async () => {
    const error = new Error("spawn nan ENOENT") as NodeJS.ErrnoException;
    error.code = "ENOENT";
    throw error;
  };
}

function fakePi() {
  const tools: ToolDefinition[] = [];
  const commands: Array<{
    name: string;
    handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    description?: string;
  }> = [];
  const toolHandlers: Array<(event: unknown, ctx: unknown) => unknown> = [];
  const pi = {
    registerProvider: () => {},
    registerTool: (tool: ToolDefinition) => tools.push(tool),
    registerCommand: (
      name: string,
      definition: {
        handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
        description?: string;
      },
    ) => commands.push({ name, ...definition }),
    on: (event: string, handler: (e: unknown, c: unknown) => unknown) => {
      if (event === "tool_call") toolHandlers.push(handler);
      return () => {};
    },
    getSettings: () => ({}),
    getActiveTools: () => tools.map((tool) => tool.name),
    ui: { notify: () => {} },
  } as unknown as ExtensionAPI;
  return { pi, tools, commands, toolHandlers };
}

function fakeCtx(
  options: {
    apiKey?: string | undefined;
    notifications?: Array<{ message: string; level: string }>;
  } = {},
) {
  const notifications = options.notifications ?? [];
  const ctx = {
    ui: {
      notify: (message: string, level: string) =>
        notifications.push({ message, level }),
    },
    modelRegistry: {
      getApiKeyForProvider: async () => options.apiKey,
    },
    model: undefined,
  } as unknown as ExtensionCommandContext;
  return { ctx, notifications };
}

function textOf(result: {
  content: Array<{ type: string; text?: string }>;
}): string {
  return result.content
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
}

function tarHeader(name: string, size: number, type = "0"): Buffer {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "utf8");
  header.write("0000644\0", 100, 8, "ascii");
  header.write("0000000\0", 108, 8, "ascii");
  header.write("0000000\0", 116, 8, "ascii");
  header.write(`${size.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
  header.write("00000000000\0", 136, 12, "ascii");
  header.write("        ", 148, 8, "ascii");
  header.write(type, 156, 1, "ascii");
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += header[i]!;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
  return header;
}

function buildTar(
  files: Array<{ name: string; content?: string | Buffer; type?: string }>,
): Buffer {
  const chunks: Buffer[] = [];
  for (const file of files) {
    const content = Buffer.isBuffer(file.content)
      ? file.content
      : Buffer.from(file.content ?? "", "utf8");
    chunks.push(tarHeader(file.name, content.length, file.type ?? "0"));
    chunks.push(content);
    const pad = (512 - (content.length % 512)) % 512;
    if (pad > 0) chunks.push(Buffer.alloc(pad));
  }
  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}

// ── policy: micros and consent ────────────────────────────────────────────

describe("issue #120 — micros and consent policy (S3, S12-C1, C2)", () => {
  test("micros parse/format with at most six decimals and never round", () => {
    expect(MICROS_PER_EUR).toBe(1_000_000);
    expect(parseMaxEurToMicros("2.375")).toEqual({
      ok: true,
      micros: 2_375_000,
    });
    expect(parseMaxEurToMicros("4.5")).toEqual({ ok: true, micros: 4_500_000 });
    expect(parseMaxEurToMicros("0.000001")).toEqual({ ok: true, micros: 1 });
    expect(parseMaxEurToMicros("0")).toEqual({ ok: true, micros: 0 });
    for (const bad of [
      "1.2345678",
      "1,5",
      "-1",
      "1e3",
      "",
      "abc",
      "1.",
      ".5",
      " 1.2 ",
    ]) {
      expect(parseMaxEurToMicros(bad).ok).toBe(false);
    }
    expect(formatMicrosAsEur(2_375_000)).toBe("2.375");
    expect(formatMicrosAsEur(4_500_000)).toBe("4.5");
    expect(formatMicrosAsEur(1)).toBe("0.000001");
    expect(formatMicrosAsEur(0)).toBe("0");
    expect(formatMicrosSpanish(4_500_000)).toBe("4,5 €");
    expect(formatMicrosSpanish(2_375_000)).toBe("2,375 €");
    expect(formatMicrosSpanish(1_234_560_000)).toBe("1.234,56 €");
    expect(() => formatMicrosAsEur(1.5)).toThrow();
  });

  test("compatibility x requires_consent x restricted consent matrix is strict", () => {
    const cases = [
      [
        {
          compatibility: "verified",
          requires_consent: false,
          restricted: false,
        },
        { acceptUnverified: false, acceptRestricted: false },
      ],
      [
        {
          compatibility: "verified",
          requires_consent: false,
          restricted: true,
        },
        { acceptUnverified: false, acceptRestricted: true },
      ],
      [
        {
          compatibility: "unverified",
          requires_consent: true,
          restricted: false,
        },
        { acceptUnverified: true, acceptRestricted: false },
      ],
      [
        {
          compatibility: "unverified",
          requires_consent: true,
          restricted: true,
        },
        { acceptUnverified: true, acceptRestricted: true },
      ],
      [
        { compatibility: "verified", requires_consent: false },
        { acceptUnverified: false, acceptRestricted: false },
      ],
    ] as const;
    for (const [quote, flags] of cases) {
      expect(quoteConsentFlags(quote as never)).toEqual(flags);
    }
    for (const bad of [
      { compatibility: "verified", restricted: false },
      { compatibility: "unknown", requires_consent: false, restricted: false },
      { compatibility: "verified", requires_consent: true, restricted: false },
      {
        compatibility: "unverified",
        requires_consent: false,
        restricted: false,
      },
      { compatibility: "verified", requires_consent: false, restricted: "no" },
    ]) {
      expect(() => quoteConsentFlags(bad as never)).toThrow(GpuPolicyError);
    }
  });

  test("quote validation requires integer max_cost_micros and valid expiry", () => {
    const quote = validateGpuQuote(quoteFixture());
    expect(quote.max_cost_micros).toBe(2_375_000);
    expect(isQuoteExpired(quote, NOW)).toBe(false);
    expect(isQuoteExpired(quote, new Date(FUTURE))).toBe(true);
    expect(() =>
      validateGpuQuote(quoteFixture({ max_cost_micros: 2.375 })),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateGpuQuote(quoteFixture({ max_cost_micros: "100" })),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateGpuQuote(quoteFixture({ expires_at: "not-a-date" })),
    ).toThrow(GpuPolicyError);
    expect(() => validateGpuQuote(quoteFixture({ id: "" }))).toThrow(
      GpuPolicyError,
    );
  });

  test("approval binds quote id, integer cap, expiry and exact consents; launch refuses missing, expired, increased or mismatched", () => {
    const quote = validateGpuQuote(quoteFixture());
    const record = buildGpuApprovalRecord({
      quote,
      maxEur: "2.375", // exactly the quote ceiling: max_cost_micros 2_375_000
      acceptUnverified: false,
      acceptRestricted: false,
      now: NOW,
    });
    expect(record.quote_id).toBe("q-1");
    expect(record.max_micros).toBe(2_375_000);
    expect(record.expires_at).toBe(FUTURE);
    expect(record.approved_at).toBe(NOW.toISOString());

    // Missing or expired approval
    expect(() =>
      validateGpuLaunchApproval({ quote, approval: undefined, now: NOW }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateGpuLaunchApproval({
        quote,
        approval: { ...record },
        now: new Date(FUTURE),
      }),
    ).toThrow(/expired/i);
    // Increased/mismatching cap
    expect(() =>
      validateGpuLaunchApproval({
        quote,
        approval: { ...record },
        now: NOW,
        requestedMaxEur: "2.6",
      }),
    ).toThrow(/exceed|mismatch|approved/i);
    expect(() =>
      validateGpuLaunchApproval({
        quote,
        approval: { ...record },
        now: NOW,
        requestedMaxEur: "2.4",
      }),
    ).toThrow(/match|approved/i);
    // Exact match succeeds
    expect(
      validateGpuLaunchApproval({
        quote,
        approval: { ...record },
        now: NOW,
        requestedMaxEur: "2.375",
      }),
    ).toEqual({
      maxMicros: 2_375_000,
      flags: { acceptUnverified: false, acceptRestricted: false },
    });
    // Cap below quote max is refused at approval time
    expect(() =>
      buildGpuApprovalRecord({
        quote,
        maxEur: "1",
        acceptUnverified: false,
        acceptRestricted: false,
        now: NOW,
      }),
    ).toThrow(/max_cost_micros|quote/i);
    // The approval cap is bounded EXACTLY at the quote ceiling in BOTH
    // directions (receipt advisory 1): below max_cost_micros leaves the quote
    // unpayable; above it a higher cap is meaningless because the CLI never
    // bills more than max_cost_micros. Equality is the only binding value.
    expect(() =>
      buildGpuApprovalRecord({
        quote,
        maxEur: "2.5",
        acceptUnverified: false,
        acceptRestricted: false,
        now: NOW,
      }),
    ).toThrow(/above|ceiling|max_cost_micros/i);
    // Consent flags must match matrix exactly
    expect(() =>
      buildGpuApprovalRecord({
        quote,
        maxEur: "2.375",
        acceptUnverified: true,
        acceptRestricted: false,
        now: NOW,
      }),
    ).toThrow(GpuPolicyError);
    const unverified = validateGpuQuote(
      quoteFixture({ compatibility: "unverified", requires_consent: true }),
    );
    expect(() =>
      buildGpuApprovalRecord({
        quote: unverified,
        maxEur: "2.375",
        acceptUnverified: false,
        acceptRestricted: false,
        now: NOW,
      }),
    ).toThrow(GpuPolicyError);
    const restricted = validateGpuQuote(quoteFixture({ restricted: true }));
    expect(() =>
      buildGpuApprovalRecord({
        quote: restricted,
        maxEur: "2.375",
        acceptUnverified: false,
        acceptRestricted: false,
        now: NOW,
      }),
    ).toThrow(GpuPolicyError);
    const both = validateGpuQuote(
      quoteFixture({
        compatibility: "unverified",
        requires_consent: true,
        restricted: true,
      }),
    );
    const okRecord = buildGpuApprovalRecord({
      quote: both,
      maxEur: "2.375", // the quote ceiling
      acceptUnverified: true,
      acceptRestricted: true,
      now: NOW,
    });
    expect(okRecord.accept_unverified).toBe(true);
    expect(okRecord.accept_restricted).toBe(true);
  });
});

// ── policy: capabilities, errors, resume, funding, publish, artifacts ─────

describe("issue #120 — capabilities and custom workloads (S3, S12-C4)", () => {
  test("capabilities must be version 1, managed available, requested kind present and selected mode true", () => {
    const managed = assertManagedCapabilities(CAPABILITIES, {
      kind: "train",
      spot: false,
    });
    expect(managed.version).toBe(1);
    expect(
      assertManagedCapabilities(CAPABILITIES, { kind: "tensor", spot: true })
        .version,
    ).toBe(1);
    for (const bad of [
      { ...CAPABILITIES, version: 2 },
      { ...CAPABILITIES, managed: undefined },
      {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, available: false },
      },
      {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, available: "true" },
      },
      {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, kinds: ["simulation"] },
      },
      {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, on_demand: false },
      },
    ]) {
      expect(() =>
        assertManagedCapabilities(bad as never, { kind: "train", spot: false }),
      ).toThrow(GpuPolicyError);
    }
    expect(() =>
      assertManagedCapabilities(CAPABILITIES as never, {
        kind: "train",
        spot: true,
      }),
    ).not.toThrow();
    expect(() =>
      assertManagedCapabilities(
        {
          ...CAPABILITIES,
          managed: { ...CAPABILITIES.managed, spot: "yes" },
        } as never,
        { kind: "train", spot: true },
      ),
    ).toThrow(GpuPolicyError);
    for (const custom of CUSTOM_WORKLOAD_KINDS) {
      expect(() => refuseCustomWorkload(custom as never)).toThrow(
        /custom|Python|Docker|isolated/i,
      );
    }
    expect(MANAGED_JOB_KINDS).toContain("tensor");
  });

  test("check-image validates local_only/profile/digest; prepare-python validates receipt shape", () => {
    expect(
      validateCheckImageResult(
        {
          local_only: true,
          hosted_execution: false,
          profile: "app-v1",
          digest: DIGEST,
        },
        DIGEST,
      ).digest,
    ).toBe(DIGEST);
    expect(() =>
      validateCheckImageResult(
        {
          local_only: false,
          hosted_execution: false,
          profile: "app-v1",
          digest: DIGEST,
        },
        DIGEST,
      ),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateCheckImageResult(
        {
          local_only: true,
          hosted_execution: true,
          profile: "app-v1",
          digest: DIGEST,
        },
        DIGEST,
      ),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateCheckImageResult(
        {
          local_only: true,
          hosted_execution: false,
          profile: "other",
          digest: DIGEST,
        },
        DIGEST,
      ),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validateCheckImageResult(
        {
          local_only: true,
          hosted_execution: false,
          profile: "app-v1",
          digest: "sha256:bad",
        },
        DIGEST,
      ),
    ).toThrow(GpuPolicyError);
    const prepared = validatePreparePythonResult({
      local_only: true,
      output_bytes: 123,
      sha256: "b".repeat(64),
    });
    expect(prepared.output_bytes).toBe(123);
    expect(() =>
      validatePreparePythonResult({
        local_only: false,
        output_bytes: 1,
        sha256: "b".repeat(64),
      }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePreparePythonResult({
        local_only: true,
        output_bytes: 1.5,
        sha256: "b".repeat(64),
      }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePreparePythonResult({
        local_only: true,
        output_bytes: 1,
        sha256: "nope",
      }),
    ).toThrow(GpuPolicyError);
  });
});

describe("issue #120 — errors, release, resume, funding, publish (S3, S10, S12-C3, C5)", () => {
  test("uncertain outcomes verify state before retrying and never blind-retry", () => {
    for (const code of [
      "launch_outcome_unknown",
      "key_outcome_unknown",
      "price_changed",
      "allocation_failed",
      "job_storage_unavailable",
    ]) {
      const result = classifyGpuError({ code });
      expect(result.retryBlindly).toBe(false);
      expect(result.requiresStateVerification).toBe(true);
      expect(result.guidance.length).toBeGreaterThan(10);
    }
    expect(
      classifyGpuError({ code: "launch_outcome_unknown" }).guidance,
    ).toMatch(/status|jobs/i);
    expect(classifyGpuError({ code: "price_changed" }).guidance).toMatch(
      /billing_ended_at|terminal/i,
    );
    expect(
      classifyGpuError({ code: "job_storage_unavailable" }).guidance,
    ).toMatch(/quote|approval/i);
    expect(classifyGpuError({ code: "nonfinite_output" }).guidance).toMatch(
      /float32|rescal/i,
    );
    expect(
      classifyGpuError({ code: "training_checkpoint_too_large" }).guidance,
    ).toMatch(/64 GiB|LoRA/i);
  });

  test("release requires terminal rental status and billing_ended_at when billed", () => {
    expect(
      isGpuRentalReleased({ status: "stopped", billing_ended_at: FUTURE }),
    ).toMatchObject({ released: true });
    expect(
      isGpuRentalReleased({ status: "failed", billing_ended_at: FUTURE }),
    ).toMatchObject({ released: true });
    expect(
      isGpuRentalReleased({ status: "stopping", billing_ended_at: FUTURE })
        .released,
    ).toBe(false);
    expect(isGpuRentalReleased({ status: "stopped" }).released).toBe(false);
    expect(
      isGpuRentalReleased({
        status: "stopped",
        billing_started_at: "2026-12-21T10:00:00Z",
        cost_micros: 100,
      }).released,
    ).toBe(false);
    expect(
      isGpuRentalReleased({
        status: "stopped",
        billing_started_at: "2026-12-21T10:00:00Z",
        billing_ended_at: "2026-12-21T10:05:00Z",
      }).released,
    ).toBe(true);
  });

  test("dedicated chat error classifier: 503+Retry-After retries once, 409 paused resumes, 410 terminal", () => {
    const loading = classifyDedicatedChatError({
      status: 503,
      code: "loading",
      retryAfterSeconds: 3,
    });
    expect(loading.action).toBe("wait_and_retry_once");
    expect(loading.retryAfterSeconds).toBe(3);
    expect(
      shouldRetryDedicatedChatOnce({ status: 503, retryAfterSeconds: 3 }, 0),
    ).toBe(true);
    expect(
      shouldRetryDedicatedChatOnce({ status: 503, retryAfterSeconds: 3 }, 1),
    ).toBe(false);
    const paused = classifyDedicatedChatError({
      status: 409,
      code: "endpoint_paused",
    });
    expect(paused.action).toBe("resume_endpoint");
    expect(paused.automaticRetry).toBe(false);
    const stopped = classifyDedicatedChatError({
      status: 410,
      code: "endpoint_stopped",
    });
    expect(stopped.terminal).toBe(true);
    expect(stopped.automaticRetry).toBe(false);
    expect(
      classifyDedicatedChatError({ status: 410, code: "endpoint_failed" })
        .terminal,
    ).toBe(true);
    expect(
      classifyDedicatedChatError({ status: 400, code: "ambiguous_model" })
        .action,
    ).toBe("use_full_model_id");
    expect(
      classifyDedicatedChatError({ status: 404, code: "model_not_found" })
        .terminal,
    ).toBe(true);
    expect(
      classifyDedicatedChatError({ status: 409, code: "endpoint_stopping" })
        .action,
    ).toBe("wait_for_stop");
    expect(classifyDedicatedChatError({ status: 413 }).terminal).toBe(true);
    expect(
      classifyDedicatedChatError({ status: 429, retryAfterSeconds: 5 }).action,
    ).toBe("rate_limited");
  });

  test("resume policy: only train/finetune/simulation with checkpoint, terminal rental and >3h remaining", () => {
    expect(RESUMABLE_JOB_KINDS).toEqual(["train", "finetune", "simulation"]);
    expect(RESUME_MIN_REMAINING_MS).toBe(3 * 60 * 60 * 1000);
    expect(canResumeGpuJob(JOB_RESUMABLE, NOW)).toMatchObject({
      allowed: true,
    });
    for (const kind of ["abliterate", "quantize", "tensor", "unknown"]) {
      expect(canResumeGpuJob({ ...JOB_RESUMABLE, kind }, NOW)).toMatchObject({
        allowed: false,
      });
    }
    expect(
      canResumeGpuJob({ ...JOB_RESUMABLE, has_checkpoint: false }, NOW).allowed,
    ).toBe(false);
    expect(
      canResumeGpuJob(
        { ...JOB_RESUMABLE, expires_at: "2026-12-21T14:59:59.000Z" },
        NOW,
      ).allowed,
    ).toBe(false);
    expect(
      canResumeGpuJob(
        { ...JOB_RESUMABLE, expires_at: "2026-12-21T15:00:00.000Z" },
        NOW,
      ).allowed,
    ).toBe(false);
    expect(
      canResumeGpuJob(
        {
          ...JOB_RESUMABLE,
          status: "stopping",
          rental: { status: "stopping" },
        },
        NOW,
      ).allowed,
    ).toBe(false);
    expect(
      canResumeGpuJob({ ...JOB_RESUMABLE, job_state: "done" }, NOW).allowed,
    ).toBe(false);
  });

  test("funding cutoff classifies negative/zero/positive available_micros", () => {
    const cutoff = classifyGpuFunding(-1);
    expect(cutoff.state).toBe("cutoff");
    expect(cutoff.canStartNewRental).toBe(false);
    expect(cutoff.warning).toMatch(/shutdown|negative/i);
    const zero = classifyGpuFunding({ available_micros: 0, currency: "EUR" });
    expect(zero.state).toBe("zero");
    expect(zero.canStartNewRental).toBe(false);
    expect(zero.warning).toMatch(/hold|credit/i);
    const available = classifyGpuFunding(STATUS);
    expect(available.state).toBe("available");
    expect(available.canStartNewRental).toBe(true);
    expect(() => classifyGpuFunding(1.5)).toThrow();
  });

  test("private publication preconditions: done job, positive artifact, private OWNER/NAME, confirm, HF token, --wait only when proven", () => {
    const base = {
      job: JOB_DONE,
      privateRepo: "owner/new-model",
      confirm: true,
      wait: false,
      waitSupported: true,
      hasHfToken: true,
    };
    expect(validatePublishPreconditions(base).privateRepo).toBe(
      "owner/new-model",
    );
    expect(() =>
      validatePublishPreconditions({
        ...base,
        job: { ...JOB_DONE, job_state: "running" },
      }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePublishPreconditions({
        ...base,
        job: { ...JOB_DONE, artifact_bytes: 0 },
      }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePublishPreconditions({ ...base, privateRepo: "not-a-repo" }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePublishPreconditions({ ...base, confirm: false }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePublishPreconditions({ ...base, hasHfToken: false }),
    ).toThrow(GpuPolicyError);
    expect(() =>
      validatePublishPreconditions({
        ...base,
        wait: true,
        waitSupported: false,
      }),
    ).toThrow(GpuPolicyError);
    expect(
      validatePublishPreconditions({ ...base, wait: true, waitSupported: true })
        .wait,
    ).toBe(true);
  });
});

describe("issue #120 — safe artifact inspection without extraction (S3)", () => {
  test("lists entries and reads bounded report.json from tar bytes", () => {
    const tar = buildTar([
      { name: "model.bin", content: "weights" },
      {
        name: "report.json",
        content: JSON.stringify({
          values: [
            [7, 10],
            [15, 22],
          ],
        }),
      },
    ]);
    const inspected = inspectGpuArtifactBytes(tar, { maxReportBytes: 1024 });
    expect(inspected.entries.map((entry) => entry.name)).toEqual([
      "model.bin",
      "report.json",
    ]);
    expect(inspected.report?.json).toEqual({
      values: [
        [7, 10],
        [15, 22],
      ],
    });
    expect(inspected.report?.truncated).toBe(false);
    // Bounded: a report over the cap is reported truncated, never fully loaded as JSON
    const large = buildTar([
      { name: "report.json", content: "x".repeat(2048) },
    ]);
    const bounded = inspectGpuArtifactBytes(large, { maxReportBytes: 100 });
    expect(bounded.report?.truncated).toBe(true);
    expect(bounded.report?.text?.length).toBeLessThanOrEqual(100);
  });

  test("rejects traversal, absolute paths, symlinks and special tar types", () => {
    expect(() =>
      inspectGpuArtifactBytes(buildTar([{ name: "../escape", content: "x" }])),
    ).toThrow(GpuPolicyError);
    expect(() =>
      inspectGpuArtifactBytes(buildTar([{ name: "/abs", content: "x" }])),
    ).toThrow(GpuPolicyError);
    expect(() =>
      inspectGpuArtifactBytes(buildTar([{ name: "link", type: "2" }])),
    ).toThrow(GpuPolicyError);
    expect(() =>
      inspectGpuArtifactBytes(buildTar([{ name: "dev", type: "3" }])),
    ).toThrow(GpuPolicyError);
  });

  test("inspectGpuArtifactFile never writes or extracts anything", () => {
    const dir = scratch();
    const archive = join(dir, "result.tar");
    const tar = buildTar([
      { name: "report.json", content: JSON.stringify({ ok: true }) },
    ]);
    writeFileSync(archive, tar);
    const inspected = inspectGpuArtifactFile(archive, {
      maxArchiveBytes: 4096,
      maxReportBytes: 1024,
    });
    expect(inspected.report?.json).toEqual({ ok: true });
    expect(existsSync(join(dir, "report.json"))).toBe(false);
  });
});

// ── CLI wrapper ───────────────────────────────────────────────────────────

describe("issue #120 — nan CLI wrapper (S3, S12-C4)", () => {
  test("version parsing and semver compare gate >= 0.2.14", () => {
    expect(NAN_GPU_MIN_CLI_VERSION).toBe("0.2.14");
    expect(parseNanCliVersion("nan 0.2.14\n")).toBe("0.2.14");
    expect(parseNanCliVersion("0.2.15")).toBe("0.2.15");
    expect(parseNanCliVersion("garbage")).toBeUndefined();
    expect(compareSemver("0.2.14", "0.2.14")).toBe(0);
    expect(compareSemver("0.2.13", "0.2.14")).toBeLessThan(0);
    expect(compareSemver("0.10.0", "0.2.14")).toBeGreaterThan(0);
  });

  test("missing binary and old version fail loudly before any hosted call", async () => {
    const missing = new NanGpuCli({ exec: missingExec() });
    await expect(missing.status()).rejects.toMatchObject({
      code: "cli_missing",
    });
    const old = fakeExec({ version: "0.2.13" });
    const cli = new NanGpuCli({ exec: old.exec, now: () => NOW });
    await expect(
      cli.quote({
        kind: "inference",
        model: "Qwen/Qwen2.5-0.5B-Instruct",
        minutes: 15,
      }),
    ).rejects.toMatchObject({
      code: "cli_too_old",
    });
    // version check happened before quote
    expect(old.calls.map((call) => call.args.join(" "))).toEqual(["--version"]);
  });

  test("exit code first, stdout/stderr separated, stderr JSON error preserved, invalid JSON loud", async () => {
    const exec: NanGpuExec = async (args) => {
      const line = args.join(" ");
      if (line === "--version") return ok("nan 0.2.14\n");
      if (line === "gpu status --json")
        return fail(1, "launch_outcome_unknown", "lost response", 502);
      if (line === "gpu jobs ls --json") return ok("not json");
      return ok({});
    };
    const cli = new NanGpuCli({ exec });
    await expect(cli.status()).rejects.toMatchObject({
      code: "launch_outcome_unknown",
      status: 502,
      exitCode: 1,
    });
    await expect(cli.jobsList()).rejects.toMatchObject({
      code: "invalid_cli_json",
    });
  });

  test("capabilities gate blocks quote/launch for missing kind/mode and custom workloads always stop", async () => {
    const missingKind = fakeExec({
      capabilities: {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, kinds: ["simulation"] },
      },
    });
    const cli = new NanGpuCli({ exec: missingKind.exec, now: () => NOW });
    await expect(
      cli.quote({ kind: "train", model: "Qwen/Qwen2.5-0.5B", minutes: 15 }),
    ).rejects.toMatchObject({
      code: "capability_missing",
    });
    // capabilities were consulted before quote
    expect(
      missingKind.calls.some(
        (call) => call.args.join(" ") === "gpu jobs capabilities --json",
      ),
    ).toBe(true);
    expect(missingKind.calls.some((call) => call.args.includes("quote"))).toBe(
      false,
    );

    const spotOff = fakeExec({
      capabilities: {
        ...CAPABILITIES,
        managed: { ...CAPABILITIES.managed, spot: false },
      },
    });
    const cliSpot = new NanGpuCli({ exec: spotOff.exec, now: () => NOW });
    await expect(
      cliSpot.quote({
        kind: "train",
        model: "Qwen/Qwen2.5-0.5B",
        minutes: 15,
        spot: true,
      }),
    ).rejects.toMatchObject({
      code: "capability_missing",
    });

    const alwaysStop = fakeExec();
    const cliCustom = new NanGpuCli({ exec: alwaysStop.exec, now: () => NOW });
    await expect(
      cliCustom.quote({ kind: "python", file: "main.py", minutes: 5 } as never),
    ).rejects.toMatchObject({
      code: "custom_workload_refused",
    });
  });

  test("launch output malformed or missing deployment id becomes launch_outcome_unknown and never retries", async () => {
    const bad = fakeExec({ launchResult: { unexpected: true } });
    const cli = new NanGpuCli({ exec: bad.exec, now: () => NOW });
    await expect(
      cli.launch({
        kind: "train",
        quoteId: "q-1",
        maxMicros: 2_500_000,
        acceptUnverified: false,
        acceptRestricted: false,
      }),
    ).rejects.toMatchObject({
      code: "launch_outcome_unknown",
      outcomeUnknown: true,
    });
    const launchCalls = bad.calls.filter((call) =>
      call.args.join(" ").includes("jobs launch"),
    );
    expect(launchCalls).toHaveLength(1);
    const invalidJsonExec: NanGpuExec = async (args) => {
      const line = args.join(" ");
      if (line === "--version") return ok("nan 0.2.14\n");
      if (line === "gpu jobs capabilities --json") return ok(CAPABILITIES);
      if (line.includes("jobs launch")) return ok("truncated{");
      return ok({});
    };
    const cli2 = new NanGpuCli({ exec: invalidJsonExec, now: () => NOW });
    await expect(
      cli2.launch({
        kind: "train",
        quoteId: "q-1",
        maxMicros: 2_500_000,
        acceptUnverified: false,
        acceptRestricted: false,
      }),
    ).rejects.toMatchObject({ code: "launch_outcome_unknown" });
  });

  test("builds documented CLI arguments for quote, launch, checks, jobs, stop, download, publish", async () => {
    const fake = fakeExec();
    const cli = new NanGpuCli({ exec: fake.exec, now: () => NOW });
    await cli.quote({
      kind: "inference",
      model: "Qwen/Qwen2.5-0.5B-Instruct",
      minutes: 15,
      region: "Europe",
      spot: true,
    });
    await cli.quote({
      kind: "finetune",
      model: "Qwen/Qwen4-35B-A3B",
      dataId: "DATA_ID",
      rank: 8,
      steps: 2,
      sequenceLength: 512,
      minutes: 30,
    });
    await cli.quote({
      kind: "tensor",
      file: "main.py",
      minutes: 5,
      spot: true,
    });
    await cli.checkModel("Qwen/Qwen2.5-0.5B-Instruct", {
      lora: "owner/adapter",
      textOnly: true,
    });
    await cli.checkJob("finetune", "Qwen/Qwen4-35B-A3B", {
      sequenceLength: 512,
      quantization: "gguf-q4_k_m",
      basePrecision: "nf4",
      adapter: true,
    });
    await cli.checkImage("/tmp/image", DIGEST);
    await cli.checkTensor("main.py");
    await cli.preparePython({
      script: "main.py",
      input: "input.bin",
      out: "/tmp/job.json",
    });
    await cli.launch({
      kind: "inference",
      quoteId: "q-1",
      maxMicros: 2_375_000,
      acceptUnverified: true,
      acceptRestricted: true,
    });
    await cli.jobsList();
    await cli.jobsShow("job-1");
    await cli.stop({ kind: "job", id: "job-1" });
    await cli.stop({ kind: "inference", id: "dep-1" });
    await cli.download({ jobId: "job-1", out: "/tmp/result.tar" });
    await cli.publishHelp();
    await cli.publish({
      jobId: "job-1",
      privateRepo: "owner/new-model",
      confirm: true,
      wait: false,
    });
    const lines = fake.calls.map((call) => call.args.join(" "));
    expect(lines).toContain(
      "gpu quote Qwen/Qwen2.5-0.5B-Instruct --minutes 15 --region Europe --spot --json",
    );
    expect(
      lines.some(
        (line) =>
          line.startsWith("gpu jobs quote finetune Qwen/Qwen4-35B-A3B") &&
          line.includes("--data-id DATA_ID") &&
          line.includes("--rank 8") &&
          line.includes("--steps 2") &&
          line.includes("--sequence-length 512") &&
          line.includes("--minutes 30"),
      ),
    ).toBe(true);
    expect(lines).toContain(
      "gpu jobs tensor main.py --minutes 5 --spot --json",
    );
    expect(lines).toContain(
      "gpu check Qwen/Qwen2.5-0.5B-Instruct --lora owner/adapter --text-only --json",
    );
    expect(
      lines.some(
        (line) =>
          line.startsWith("gpu jobs check finetune Qwen/Qwen4-35B-A3B") &&
          line.includes("--sequence-length 512") &&
          line.includes("--quantization gguf-q4_k_m") &&
          line.includes("--base-precision nf4") &&
          line.includes("--adapter"),
      ),
    ).toBe(true);
    expect(lines).toContain(
      `gpu jobs check-image /tmp/image --digest ${DIGEST} --json`,
    );
    expect(lines).toContain("gpu jobs check-tensor main.py --json");
    expect(lines).toContain(
      "gpu jobs prepare-python main.py --input input.bin --out /tmp/job.json --json",
    );
    expect(lines).toContain(
      "gpu launch q-1 --max-eur 2.375 --accept-unverified --accept-restricted --json",
    );
    expect(lines).toContain("gpu jobs ls --json");
    expect(lines).toContain("gpu jobs show job-1 --json");
    expect(lines).toContain("gpu jobs stop job-1");
    expect(lines).toContain("gpu stop dep-1");
    expect(lines).toContain(
      "gpu jobs download job-1 --out /tmp/result.tar --json",
    );
    expect(lines).toContain("gpu jobs publish --help");
    expect(lines).toContain(
      "gpu jobs publish job-1 --private-repo owner/new-model --confirm --json",
    );
  });

  test("missing nan fails tools loudly; status can still list REST endpoints without the CLI", async () => {
    const dir = scratch();
    const fakeFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/dedicated/v1/models")) {
        return new Response(
          JSON.stringify({
            object: "list",
            data: [
              {
                id: "dedicated/ep-1",
                object: "model",
                created: 1765450000,
                owned_by: "nan",
                base_model: "Qwen/Qwen3-VL-2B-Instruct",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    const tools = nanGpuTools({
      agentDir: dir,
      now: () => NOW,
      exec: missingExec(),
      fetchImpl: fakeFetch,
      resolveApiKey: async () => "sk-personal",
    });
    const status = tools.find((tool) => tool.name === "nan_gpu_status")!;
    const result = await status.execute(
      "call",
      {},
      undefined,
      undefined,
      {} as never,
    );
    expect(result.isError).toBeFalsy();
    const structured = (
      result as unknown as { structuredContent: Record<string, unknown> }
    ).structuredContent;
    expect(JSON.stringify(structured)).toContain("dedicated/ep-1");
    const quote = tools.find((tool) => tool.name === "nan_gpu_quote")!;
    const quoted = await quote.execute(
      "call",
      { kind: "inference", model: "Qwen/Qwen2.5-0.5B-Instruct", minutes: 15 },
      undefined,
      undefined,
      {} as never,
    );
    expect(quoted.isError).toBe(true);
    expect(textOf(quoted)).toMatch(/nan CLI|not found|missing/i);
  });
});

// ── approvals + tools ─────────────────────────────────────────────────────

describe("issue #120 — quote cache, approval and launch flow (S4, S5, S12-C1)", () => {
  async function setup(overrides: Parameters<typeof fakeExec>[0] = {}) {
    const agentDir = scratch();
    const fake = fakeExec(overrides);
    const deps = { agentDir, now: () => NOW, exec: fake.exec };
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    const tools = new Map(nanGpuTools(deps).map((tool) => [tool.name, tool]));
    const { pi, commands } = fakePi();
    registerNanGpuCommand(pi, deps);
    const command = commands.find((entry) => entry.name === "nan-gpu")!;
    return { agentDir, fake, deps, tools, command };
  }

  test("the twelve deferred tools register with namespace, schemas, annotations and outputSchema", () => {
    const tools = nanGpuTools({ exec: fakeExec().exec });
    expect(NAN_GPU_TOOL_NAMES).toEqual([
      "nan_gpu_status",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_prepare_python",
      "nan_gpu_quote",
      "nan_gpu_launch",
      "nan_gpu_jobs",
      "nan_gpu_show",
      "nan_gpu_stop",
      "nan_gpu_download",
      "nan_gpu_publish",
    ]);
    expect(tools.map((tool) => tool.name)).toEqual([...NAN_GPU_TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool.exposure).toBe("deferred");
      expect(tool.namespace?.name).toBe("nan_gpu");
      expect(tool.parameters).toBeDefined();
      expect(tool.outputSchema).toBeDefined();
      expect(typeof tool.execute).toBe("function");
    }
    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    for (const name of [
      "nan_gpu_status",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_quote",
      "nan_gpu_show",
      "nan_gpu_jobs",
    ]) {
      expect(byName.get(name)?.annotations?.readOnlyHint).toBe(true);
    }
    for (const name of ["nan_gpu_launch", "nan_gpu_stop", "nan_gpu_publish"]) {
      expect(byName.get(name)?.annotations?.destructiveHint).toBe(true);
    }
  });

  test("quote tool caches quotes and launch refuses without approval, with expired approval, or with an increased cap", async () => {
    const state = await setup();
    const quoteTool = state.tools.get("nan_gpu_quote")!;
    const quoted = await quoteTool.execute(
      "call",
      { kind: "inference", model: "Qwen/Qwen2.5-0.5B-Instruct", minutes: 15 },
      undefined,
      undefined,
      {} as never,
    );
    expect(quoted.isError).toBeFalsy();
    expect(textOf(quoted)).toContain("q-1");
    expect(
      readCachedGpuQuotes(state.agentDir).map((quote) => quote.id),
    ).toEqual(["q-1"]);
    expect(existsSync(join(state.agentDir, GPU_QUOTES_FILE))).toBe(true);

    const launchTool = state.tools.get("nan_gpu_launch")!;
    const noApproval = await launchTool.execute(
      "call",
      { quoteId: "q-1" },
      undefined,
      undefined,
      {} as never,
    );
    expect(noApproval.isError).toBe(true);
    expect(textOf(noApproval)).toMatch(/approval|approve/i);
    expect(state.fake.calls.some((call) => call.args.includes("launch"))).toBe(
      false,
    );

    const { ctx, notifications } = fakeCtx();
    await state.command.handler("approve q-1 --max-eur 2.375", ctx);
    expect(notifications.at(-1)?.level).toBe("info");
    const approval = readGpuApproval("q-1", state.agentDir);
    expect(approval).toMatchObject({
      quote_id: "q-1",
      max_micros: 2_375_000,
      expires_at: FUTURE,
      accept_unverified: false,
      accept_restricted: false,
    });
    expect(existsSync(join(state.agentDir, GPU_APPROVALS_FILE))).toBe(true);

    const increased = await launchTool.execute(
      "call",
      { quoteId: "q-1", maxEur: "2.6" },
      undefined,
      undefined,
      {} as never,
    );
    expect(increased.isError).toBe(true);
    expect(textOf(increased)).toMatch(/approval|exceed|match/i);
    expect(state.fake.calls.some((call) => call.args.includes("launch"))).toBe(
      false,
    );

    const matched = await launchTool.execute(
      "call",
      { quoteId: "q-1", maxEur: "2.375" },
      undefined,
      undefined,
      {} as never,
    );
    expect(matched.isError).toBeFalsy();
    const launchLine = state.fake.calls
      .map((call) => call.args.join(" "))
      .find((line) => line.startsWith("gpu launch "));
    expect(launchLine).toBe("gpu launch q-1 --max-eur 2.375 --json");
    const structured = (
      matched as unknown as { structuredContent: Record<string, unknown> }
    ).structuredContent;
    expect(structured.deploymentId).toBe("job-1");

    // expired approval is refused
    const expiredDir = scratch();
    const expiredQuote = validateGpuQuote(quoteFixture({ expires_at: FUTURE }));
    cacheGpuQuotes([expiredQuote], {
      kind: "inference",
      now: NOW,
      agentDir: expiredDir,
    });
    writeGpuApproval(
      buildGpuApprovalRecord({
        quote: expiredQuote,
        maxEur: "2.375",
        acceptUnverified: false,
        acceptRestricted: false,
        now: NOW,
      }),
      expiredDir,
    );
    const expiredTool = nanGpuTools({
      agentDir: expiredDir,
      now: () => new Date(FUTURE),
      exec: fakeExec().exec,
      resolveApiKey: async () => "sk",
    }).find((tool) => tool.name === "nan_gpu_launch")!;
    const expired = await expiredTool.execute(
      "call",
      { quoteId: "q-1" },
      undefined,
      undefined,
      {} as never,
    );
    expect(expired.isError).toBe(true);
    expect(textOf(expired)).toMatch(/expired/i);
  });

  test("approval command enforces quote expiry, min cap and matrix flags", async () => {
    const state = await setup();
    const quoteTool = state.tools.get("nan_gpu_quote")!;
    await quoteTool.execute(
      "call",
      { kind: "inference", model: "Qwen/Qwen2.5-0.5B-Instruct", minutes: 15 },
      undefined,
      undefined,
      {} as never,
    );
    const { ctx, notifications } = fakeCtx();
    await state.command.handler("approve unknown --max-eur 2.5", ctx);
    expect(notifications.at(-1)?.level).toBe("warning");
    await state.command.handler("approve q-1 --max-eur 1", ctx);
    expect(notifications.at(-1)?.level).toBe("warning");
    expect(readGpuApproval("q-1", state.agentDir)).toBeUndefined();
    // Above the ceiling is refused too (receipt advisory 1: max_cost_micros is
    // the approval ceiling in both directions; the CLI never bills more).
    await state.command.handler("approve q-1 --max-eur 2.5", ctx);
    expect(notifications.at(-1)?.level).toBe("warning");

    await state.command.handler(
      "approve q-1 --max-eur 2.5 --accept-unverified",
      ctx,
    );
    expect(notifications.at(-1)?.level).toBe("warning");
    expect(readGpuApproval("q-1", state.agentDir)).toBeUndefined();

    // restricted/unverified quote requires both flags
    const quoteTool2 = nanGpuTools({
      agentDir: state.agentDir,
      now: () => NOW,
      exec: fakeExec({
        quoteResult: {
          quotes: [
            quoteFixture({
              id: "q-2",
              compatibility: "unverified",
              requires_consent: true,
              restricted: true,
              max_cost_micros: 1_000_000,
            }),
          ],
        },
      }).exec,
    }).find((tool) => tool.name === "nan_gpu_quote")!;
    await quoteTool2.execute(
      "call",
      { kind: "inference", model: "m", minutes: 15 },
      undefined,
      undefined,
      {} as never,
    );
    await state.command.handler(
      "approve q-2 --max-eur 1 --accept-unverified",
      ctx,
    );
    expect(readGpuApproval("q-2", state.agentDir)).toBeUndefined();
    await state.command.handler(
      "approve q-2 --max-eur 1 --accept-unverified --accept-restricted",
      ctx,
    );
    expect(notifications.at(-1)?.level).toBe("info");
    expect(readGpuApproval("q-2", state.agentDir)).toMatchObject({
      accept_unverified: true,
      accept_restricted: true,
      max_micros: 1_000_000,
    });
  });

  test("launch_outcome_unknown never retries; status and show project safe fields", async () => {
    const state = await setup();
    const quoteTool = state.tools.get("nan_gpu_quote")!;
    await quoteTool.execute(
      "call",
      { kind: "train", model: "Qwen/Qwen2.5-0.5B", minutes: 15 },
      undefined,
      undefined,
      {} as never,
    );
    const { ctx } = fakeCtx();
    await state.command.handler("approve q-1 --max-eur 2.375", ctx);

    const unknownFake = fakeExec({ launchResult: { unexpected: true } });
    const unknownLaunch = nanGpuTools({
      agentDir: state.agentDir,
      now: () => NOW,
      exec: unknownFake.exec,
    }).find((tool) => tool.name === "nan_gpu_launch")!;
    const result = await unknownLaunch.execute(
      "call",
      { quoteId: "q-1" },
      undefined,
      undefined,
      {} as never,
    );
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/launch_outcome_unknown|verify/i);
    expect(
      unknownFake.calls.filter((call) =>
        call.args.join(" ").includes("jobs launch"),
      ),
    ).toHaveLength(1);

    const statusTool = state.tools.get("nan_gpu_status")!;
    const status = await statusTool.execute(
      "call",
      {},
      undefined,
      undefined,
      {} as never,
    );
    expect(status.isError).toBeFalsy();
    expect(textOf(status)).toContain("4,5 €");
    expect(textOf(status)).not.toContain("sk-");
    const showTool = state.tools.get("nan_gpu_show")!;
    const shown = await showTool.execute(
      "call",
      { jobId: "job-1" },
      undefined,
      undefined,
      {} as never,
    );
    expect(shown.isError).toBeFalsy();
    const structured = (
      shown as unknown as { structuredContent: Record<string, unknown> }
    ).structuredContent;
    expect(structured.released).toBe(true);
  });

  test("stop verifies release; download safely inspects an artifact without extracting; publish checks --wait", async () => {
    const dir = scratch();
    const tarPath = join(dir, "result.tar");
    const tar = buildTar([
      { name: "model.bin", content: "weights" },
      {
        name: "report.json",
        content: JSON.stringify({
          values: [
            [7, 10],
            [15, 22],
          ],
        }),
      },
    ]);
    writeFileSync(tarPath, tar);
    const fake = fakeExec({
      downloadHandler: (args) =>
        ok({ path: args[args.indexOf("--out") + 1], bytes: tar.length }),
    });
    const deps = { agentDir: dir, now: () => NOW, exec: fake.exec };
    const tools = new Map(nanGpuTools(deps).map((tool) => [tool.name, tool]));
    const stop = await tools
      .get("nan_gpu_stop")!
      .execute("call", { jobId: "job-1" }, undefined, undefined, {} as never);
    expect(stop.isError).toBeFalsy();
    expect(
      (stop as unknown as { structuredContent: Record<string, unknown> })
        .structuredContent.released,
    ).toBe(true);
    const stopShow = fake.calls.some(
      (call) => call.args.join(" ") === "gpu jobs show job-1 --json",
    );
    expect(stopShow).toBe(true);

    const downloaded = await tools
      .get("nan_gpu_download")!
      .execute(
        "call",
        { jobId: "job-1", out: tarPath },
        undefined,
        undefined,
        {} as never,
      );
    expect(downloaded.isError).toBeFalsy();
    const downloadStructured = (
      downloaded as unknown as { structuredContent: Record<string, unknown> }
    ).structuredContent;
    expect(JSON.stringify(downloadStructured)).toContain("report.json");
    expect(existsSync(join(dir, "report.json"))).toBe(false);

    setEnv("HF_TOKEN", undefined);
    const noToken = await tools
      .get("nan_gpu_publish")!
      .execute(
        "call",
        { jobId: "job-1", privateRepo: "owner/new-model", confirm: true },
        undefined,
        undefined,
        {} as never,
      );
    expect(noToken.isError).toBe(true);
    expect(textOf(noToken)).toMatch(/HF_TOKEN|token/i);

    setEnv("HF_TOKEN", "hf_test_token");
    const noWaitSupportFake = fakeExec({
      publishHelp:
        "Usage: nan gpu jobs publish JOB_ID --private-repo OWNER/NAME --confirm\n",
    });
    const noWait = await nanGpuTools({
      agentDir: dir,
      now: () => NOW,
      exec: noWaitSupportFake.exec,
    })
      .find((tool) => tool.name === "nan_gpu_publish")!
      .execute(
        "call",
        {
          jobId: "job-1",
          privateRepo: "owner/new-model",
          confirm: true,
          wait: true,
        },
        undefined,
        undefined,
        {} as never,
      );
    expect(noWait.isError).toBe(true);
    expect(textOf(noWait)).toMatch(/--wait|support/i);

    const published = await tools.get("nan_gpu_publish")!.execute(
      "call",
      {
        jobId: "job-1",
        privateRepo: "owner/new-model",
        confirm: true,
        wait: true,
      },
      undefined,
      undefined,
      {} as never,
    );
    expect(published.isError).toBeFalsy();
    const publishLine = fake.calls
      .map((call) => call.args.join(" "))
      .find((line) => line.startsWith("gpu jobs publish job-1 "));
    expect(publishLine).toContain("--wait");
    expect(publishLine).toContain("--private-repo owner/new-model");
    expect(publishLine).toContain("--confirm");
  });
});

// ── gates, shell block, command and settings ──────────────────────────────

describe("issue #120 — /nan-mcp GPU gate, /nan-settings shell block, /nan-gpu command (S6, S7, S12-C6)", () => {
  function commandPi() {
    const tools: ToolDefinition[] = [];
    const commands: Array<{
      name: string;
      handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    }> = [];
    const notifications: Array<{ message: string; level: string }> = [];
    const pi = {
      registerProvider: () => {},
      registerTool: (tool: ToolDefinition) => tools.push(tool),
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => commands.push({ name, handler: definition.handler }),
      on: () => () => {},
      getSettings: () => ({}),
      getActiveTools: () => [],
      ui: {
        notify: (message: string, level: string) =>
          notifications.push({ message, level }),
      },
    } as unknown as ExtensionAPI;
    return { pi, tools, commands, notifications };
  }

  test("gate uses NAN_GPU_TOOLS env > persisted gpuTools > default on", () => {
    const dir = scratch();
    setEnv("PI_CODING_AGENT_DIR", dir);
    // Without the GPU credential the plane is unavailable regardless of the toggle.
    setEnv("NAN_GPU_KEY", undefined);
    expect(gpuToolsEnabled()).toBe(false);
    // With it, the #120 precedence applies.
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    expect(gpuToolsEnabled()).toBe(true);
    expect(gpuToolsSource()).toBe("default");
    writeBridgeState("gpuTools", false);
    expect(gpuToolsEnabled()).toBe(false);
    expect(gpuToolsSource()).toBe("persisted");
    setEnv("NAN_GPU_TOOLS", "1");
    expect(gpuToolsEnabled()).toBe(true);
    expect(gpuToolsSource()).toBe("env");
    setEnv("NAN_GPU_TOOLS", "0");
    expect(gpuToolsEnabled()).toBe(false);
  });

  test("NAN_API_KEY never satisfies the GPU credential requirement (NAN_GPU_KEY only)", () => {
    const dir = scratch();
    setEnv("PI_CODING_AGENT_DIR", dir);
    setEnv("NAN_GPU_KEY", undefined);
    setEnv("NAN_API_KEY", "sk-personal");
    expect(gpuToolsEnabled()).toBe(false);
    expect(gpuGateBlockReason()).toContain("NAN_GPU_KEY");
  });

  test("/nan-mcp gpu disable hides GPU tools on next extension load while keeping media tools and nan_feedback", async () => {
    const dir = scratch();
    setEnv("PI_CODING_AGENT_DIR", dir);
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    setEnv("NAN_GPU_TOOLS", undefined);
    setEnv("NAN_MEDIA_MCP", undefined);
    const { pi, tools, commands, notifications } = commandPi();
    registerNanMcpCommand(pi);
    const handler = commands.find((entry) => entry.name === "nan-mcp")!.handler;
    const { ctx } = fakeCtx({ notifications });
    await handler("gpu disable", ctx);
    expect(notifications.at(-1)?.message).toMatch(/gpu tools/i);
    expect(readFileSync(join(dir, NAN_STATE_FILE), "utf8")).toContain(
      "gpuTools",
    );
    const extensionState = commandPi();
    await extension(extensionState.pi);
    const names = extensionState.tools.map((tool) => tool.name);
    expect(names).toContain("nan_tts");
    expect(names).toContain("nan_feedback");
    expect(names.some((name) => name.startsWith("nan_gpu_"))).toBe(false);
    await handler("gpu enable", ctx);
    const after = commandPi();
    await extension(after.pi);
    expect(
      after.tools.filter((tool) => tool.name.startsWith("nan_gpu_")).length,
    ).toBe(12);
    await handler("status", ctx);
    expect(notifications.at(-1)?.message).toMatch(/gpu tools/i);
  });

  test("shell invocation detector covers nan gpu invocations and not unrelated commands", () => {
    for (const command of [
      "nan gpu status",
      "nan gpu status --json",
      "echo ok && nan gpu jobs ls --json",
      "FOO=1 nan gpu quote model --minutes 5",
      "sudo nan gpu stop dep-1",
      "sudo -u root nan gpu status",
      "/usr/local/bin/nan gpu show job-1",
      "bash -lc 'nan gpu status'",
      "bash -c \"bash -c 'nan gpu status'\"",
      "nan 'gpu' status",
      "timeout 30 nan gpu status",
      "timeout 5m nan gpu jobs ls --json",
      "watch nan gpu status",
      "watch -n 1 nan gpu status",
      "env FOO=1 nan gpu status",
      "$(nan gpu status)",
      "echo $(nan gpu status)",
      "echo `nan gpu status`",
      "bash -c 'echo `nan gpu status`'",
      "{ nan gpu status; }",
      "! nan gpu status",
      "nan gpu jobs launch q-1 --max-eur 2.375 --json",
    ]) {
      expect(isNanGpuShellInvocation(command)).toBe(true);
    }
    for (const command of [
      "nan --version",
      "nan status",
      "echo nan gpu",
      "echo `nan --version`",
      "ls -la",
      "git status",
    ]) {
      expect(isNanGpuShellInvocation(command)).toBe(false);
    }
  });

  test("/nan-settings nanGpuShell block persists and tool_call hook blocks bash/powershell nan gpu only", async () => {
    const dir = scratch();
    setEnv("PI_CODING_AGENT_DIR", dir);
    const notifications: Array<{ message: string; level: string }> = [];
    const commands: Array<{
      name: string;
      handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    }> = [];
    const pi = {
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => commands.push({ name, handler: definition.handler }),
      on: () => () => {},
    } as unknown as ExtensionAPI;
    registerNanSettingsCommand(pi);
    const handler = commands.find(
      (entry) => entry.name === "nan-settings",
    )!.handler;
    const { ctx } = fakeCtx({ notifications });
    await handler("nanGpuShell block", ctx);
    expect(notifications.at(-1)?.level).toBe("info");
    expect(readNanGpuShellBlocked()).toBe(true);
    expect(readFileSync(join(dir, NAN_STATE_FILE), "utf8")).toContain(
      "nanGpuShellBlocked",
    );

    const hookPi = {
      on: (event: string, handler: (e: unknown, c: unknown) => unknown) => {
        if (event === "tool_call") hooks.push(handler);
        return () => {};
      },
    } as unknown as ExtensionAPI;
    const hooks: Array<(e: unknown, c: unknown) => unknown> = [];
    registerNanGpuShellGuard(hookPi);
    const blocked = await hooks[0]!(
      {
        type: "tool_call",
        toolCallId: "1",
        toolName: "bash",
        input: { command: "nan gpu status --json" },
      },
      {},
    );
    expect(blocked).toMatchObject({ block: true });
    const blockedPowerShell = await hooks[0]!(
      {
        type: "tool_call",
        toolCallId: "2",
        toolName: "powershell",
        input: { command: "nan gpu jobs ls --json" },
      },
      {},
    );
    expect(blockedPowerShell).toMatchObject({ block: true });
    const allowed = await hooks[0]!(
      {
        type: "tool_call",
        toolCallId: "3",
        toolName: "bash",
        input: { command: "nan --version" },
      },
      {},
    );
    expect(allowed).toBeUndefined();
    const nonShell = await hooks[0]!(
      {
        type: "tool_call",
        toolCallId: "4",
        toolName: "read",
        input: { path: "nan gpu" },
      },
      {},
    );
    expect(nonShell).toBeUndefined();

    await handler("nanGpuShell allow", ctx);
    expect(readNanGpuShellBlocked()).toBe(false);
    const unblocked = await hooks[0]!(
      {
        type: "tool_call",
        toolCallId: "5",
        toolName: "bash",
        input: { command: "nan gpu status" },
      },
      {},
    );
    expect(unblocked).toBeUndefined();
    await handler("status", ctx);
    expect(notifications.at(-1)?.message).toContain("nanGpuShell");
  });

  test("/nan-gpu command exposes help, status, quote, capabilities and deterministic steps", async () => {
    const dir = scratch();
    const fake = fakeExec();
    const deps = { agentDir: dir, now: () => NOW, exec: fake.exec };
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    const notifications: Array<{ message: string; level: string }> = [];
    const commands: Array<{
      name: string;
      handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    }> = [];
    const pi = {
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => commands.push({ name, handler: definition.handler }),
    } as unknown as ExtensionAPI;
    registerNanGpuCommand(pi, deps);
    const handler = commands.find((entry) => entry.name === "nan-gpu")!.handler;
    const { ctx } = fakeCtx({ notifications, apiKey: "sk-gpu-test" });
    // Without the GPU credential the command refuses with the honest reason.
    setEnv("NAN_GPU_KEY", undefined);
    await handler("status", ctx);
    expect(notifications.at(-1)?.level).toBe("warning");
    expect(notifications.at(-1)?.message).toContain("NAN_GPU_KEY");
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    await handler("help", ctx);
    expect(notifications.at(-1)?.message).toMatch(/Usage: \/nan-gpu/);
    await handler("capabilities", ctx);
    expect(notifications.at(-1)?.message).toMatch(/managed|available/i);
    await handler("status", ctx);
    expect(notifications.at(-1)?.message).toContain("4,5 €");
    await handler("quote Qwen/Qwen2.5-0.5B-Instruct --minutes 15", ctx);
    expect(notifications.at(-1)?.message).toContain("q-1");
    expect(notifications.at(-1)?.message).toContain("2,375 €");
    expect(notifications.at(-1)?.message).toContain("--max-eur 2.375");
    await handler("approve q-1 --max-eur 2.375", ctx);
    expect(notifications.at(-1)?.level).toBe("info");
    await handler("show job-1", ctx);
    expect(notifications.at(-1)?.message).toMatch(
      /released|stopped|billing_ended_at/i,
    );
    await handler("bad-subcommand", ctx);
    expect(notifications.at(-1)?.level).toBe("warning");
  });
});

// ── usage GPU section ──────────────────────────────────────────────────────

function usageReportFixture(): UsageReport {
  return {
    object: "usage.report",
    start_date: "2026-12-01",
    end_date: "2026-12-21",
    data: [],
    totals: {
      prompt_tokens: 100,
      cached_tokens: 0,
      completion_tokens: 10,
      total_tokens: 110,
      api_requests: 1,
      credits: 1,
      by_model: [],
    },
    all_time: {
      prompt_tokens: 100,
      completion_tokens: 10,
      total_tokens: 110,
      api_requests: 1,
      cached_at: null,
    },
    has_more: false,
    next_cursor: null,
    credits: {
      period_start: "2026-12-01T00:00:00Z",
      period_end: "2027-01-01T00:00:00Z",
      allowance: 100,
      used: 1,
      remaining: 99,
      pack_credits: 0,
      pack_expires_at: null,
      frozen: false,
    },
  };
}

describe("issue #120 — /nan-usage GPU section (S11, S12-C7)", () => {
  test("dedicatedModelsUrl derives /dedicated/v1/models from the validated base URL", () => {
    expect(dedicatedModelsUrl("https://api.nan.builders/v1")).toBe(
      "https://api.nan.builders/dedicated/v1/models",
    );
    expect(dedicatedModelsUrl("https://proxy.example/v1")).toBe(
      "https://proxy.example/dedicated/v1/models",
    );
  });

  test("fetchUsageReport performs the second GET with the same key and returns non-empty endpoints only", async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const fetchImpl = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url = String(input);
      calls.push({
        url,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      if (url.includes("/v1/usage?")) {
        return new Response(JSON.stringify(usageReportFixture()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/dedicated/v1/models")) {
        return new Response(
          JSON.stringify({
            object: "list",
            data: [
              {
                id: "dedicated/ep-1",
                object: "model",
                created: 1765450000,
                owned_by: "nan",
                base_model: "Qwen/Qwen3-VL-2B-Instruct",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    const result = await fetchUsageReport({
      apiKey: "sk-personal",
      window: { start: "2026-12-01", end: "2026-12-21", days: 21 },
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(calls).toHaveLength(2);
    expect(calls[1]!.url).toBe("https://api.nan.builders/dedicated/v1/models");
    expect(calls[1]!.headers.Authorization).toBe("Bearer sk-personal");
    expect(result.dedicated?.map((endpoint) => endpoint.id)).toEqual([
      "dedicated/ep-1",
    ]);

    // empty list or 401/403 adds nothing
    for (const [status, body] of [
      [200, { object: "list", data: [] }],
      [401, { error: { code: "unauthorized" } }],
      [403, { error: { code: "forbidden" } }],
    ] as const) {
      const second = await fetchUsageReport({
        apiKey: "sk-personal",
        window: { start: "2026-12-01", end: "2026-12-21", days: 21 },
        fetchImpl: (async (input: string | URL | Request) => {
          const url = String(input);
          if (url.includes("/v1/usage?")) {
            return new Response(JSON.stringify(usageReportFixture()), {
              status: 200,
              headers: { "content-type": "application/json" },
            });
          }
          return new Response(JSON.stringify(body), {
            status,
            headers: { "content-type": "application/json" },
          });
        }) as unknown as typeof fetch,
      });
      expect(second.ok).toBe(true);
      if (second.ok) expect(second.dedicated).toBeUndefined();
    }
  });

  test("buildUsageMessage renders the GPU endpoints and optional CLI balance/jobs; CLI failure degrades silently", async () => {
    const base = usageReportFixture();
    const withEndpoints = buildUsageMessage(base, {
      dedicatedEndpoints: [
        {
          id: "dedicated/ep-1",
          object: "model",
          created: 1765450000,
          owned_by: "nan",
          base_model: "Qwen/Qwen3-VL-2B-Instruct",
        },
      ],
      gpuStatus: {
        available_micros: 4_500_000,
        active_jobs: 2,
        currency: "EUR",
      },
    });
    expect(withEndpoints).toContain("Dedicated GPU");
    expect(withEndpoints).toContain("dedicated/ep-1");
    expect(withEndpoints).toContain("Qwen/Qwen3-VL-2B-Instruct");
    expect(withEndpoints).toContain("4,5 €");
    expect(withEndpoints).toContain("2");
    expect(buildUsageMessage(base)).not.toContain("Dedicated GPU");

    const notifications: Array<{ message: string; level: string }> = [];
    const commands: Array<{
      name: string;
      handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
    }> = [];
    const pi = {
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => commands.push({ name, handler: definition.handler }),
    } as unknown as ExtensionAPI;
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/v1/usage?")) {
        return new Response(JSON.stringify(base), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ object: "list", data: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as unknown as typeof fetch;
    const gpuExec = fakeExec();
    setEnv("NAN_GPU_KEY", "sk-gpu-test");
    registerNanUsageCommand(pi, {
      fetchImpl,
      gpuExec: gpuExec.exec,
      resolveApiKey: async () => "sk-personal",
    });
    const handler = commands.find(
      (entry) => entry.name === "nan-usage",
    )!.handler;
    await handler("", fakeCtx({ notifications }).ctx);
    expect(notifications.at(-1)?.message).toContain("4,5 €");
    expect(notifications.at(-1)?.message).toContain("active jobs");

    const failingPi = {
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => commands.push({ name, handler: definition.handler }),
    } as unknown as ExtensionAPI;
    commands.length = 0;
    registerNanUsageCommand(failingPi, {
      fetchImpl,
      gpuExec: missingExec(),
      resolveApiKey: async () => "sk-personal",
    });
    notifications.length = 0;
    await commands
      .find((entry) => entry.name === "nan-usage")!
      .handler("", fakeCtx({ notifications }).ctx);
    expect(notifications.at(-1)?.level).toBe("info");
    expect(notifications.at(-1)?.message).toContain("💳 Credits");
    expect(notifications.at(-1)?.message).not.toContain("Dedicated GPU");
  });
});

// ── docs/release packaging ────────────────────────────────────────────────

describe("issue #120 — docs and release metadata (S12-C7)", () => {
  test("README EN/ES document the GPU feature and AGENTS records the facts", () => {
    const root = resolve(import.meta.dir, "..");
    for (const file of ["README.md", "README.es.md"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(text).toContain("nan_gpu_status");
      expect(text).toContain("nan_gpu_launch");
      expect(text).toContain("/nan-gpu");
      expect(text).toContain("/nan-mcp");
      expect(text).toContain("nanGpuShell");
      expect(text).toContain("NAN_GPU_TOOLS");
      expect(text).toMatch(/approval|aprobaci/i);
      expect(text).toContain("/dedicated/v1/models");
    }
    const agents = readFileSync(join(root, "AGENTS.md"), "utf8");
    expect(agents).toContain("#120");
    expect(agents).toContain("nan_gpu_");
    expect(agents).toContain("nan-gpu");
  });

  test("one changeset fragment cites #120 and package.json version stays untouched", () => {
    const root = resolve(import.meta.dir, "..");
    const fragments = require("node:fs").readdirSync(
      join(root, ".changesets"),
    ) as string[];
    const matching = fragments.filter(
      (file) =>
        file.endsWith(".md") &&
        readFileSync(join(root, ".changesets", file), "utf8").includes(
          "issue: 120",
        ),
    );
    expect(matching.length).toBe(1);
    const pkg = JSON.parse(
      readFileSync(join(root, "package.json"), "utf8"),
    ) as { version: string };
    expect(pkg.version).toBe("1.10.8");
  });
});
