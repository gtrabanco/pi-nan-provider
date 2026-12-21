/**
 * Issue #85 — native media tools replace the (dead) nan-mcp-server bridge.
 *
 * RED corpus written BEFORE the implementation. Groups:
 *
 *   registration — five tools via pi.registerTool with TypeBox schemas,
 *                  exposure per issue (stt/embed/rerank deferred, tts/voices direct)
 *   wire         — each ported handler sends the exact request the 1.5.0
 *                  community server sent (fetch spied, never live)
 *   voices       — nan_voices: static catalog, no params, no fork of the
 *                  upstream copy-paste registration bug
 *   write-safety — NAN_OUTPUT_DIR, wx-flag collision suffixing, path-traversal
 *                  rejection, name sanitization
 *   gate         — NAN_MEDIA_MCP env + persisted toggle now gate the NATIVE
 *                  tools; /nan-mcp enable|disable|status works against them
 *   removal      — no nan-media MCP server, no spawn variables, bridge files gone
 *   no-quota     — get_quota is not ported
 *
 * Every network-touching case injects `fetchImpl`; the preloaded
 * test/network-guard.ts makes any live call fail loudly.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ExtensionAPI,
  ExtensionCommandContext,
} from "@earendil-works/pi-coding-agent";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import extension from "../src/index.ts";
import { registerNanMcpCommand } from "../src/commands.ts";
import {
  nanEmbed,
  nanRerank,
  nanRequest,
  nanStt,
  nanTts,
  nanVoices,
  safeName,
  writeUnique,
} from "../src/nan-tools.ts";
import { NAN_API_KEY_ENV, resolveStoredNanApiKey } from "../src/api-key.ts";
import {
  NAN_STATE_FILE,
  readBridgeState,
  writeBridgeState,
} from "../src/nan-state.ts";
import { NAN_MEDIA_TOOL_NAMES } from "../src/commands.ts";

// ── infra ──────────────────────────────────────────────────────────────────

interface RecordedTool {
  tool: ToolDefinition;
}

function mockPi() {
  const tools: RecordedTool[] = [];
  const commands: Array<{
    name: string;
    handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
  }> = [];
  const mcpServers: Array<{ name: string; config: Record<string, unknown> }> =
    [];
  const notifications: Array<{ message: string; type?: string }> = [];
  const pi = {
    registerProvider: () => {},
    registerTool: (tool: ToolDefinition) => tools.push({ tool }),
    registerCommand: (
      name: string,
      definition: {
        handler: (args: string, ctx: ExtensionCommandContext) => Promise<void>;
      },
    ) => commands.push({ name, handler: definition.handler }),
    registerMcpServer: (name: string, config: Record<string, unknown>) =>
      mcpServers.push({ name, config }),
    unregisterMcpServer: () => {},
    getMcpServers: () => mcpServers,
    getCommands: () => [],
    ui: {
      notify: (message: string, type?: string) =>
        notifications.push({ message, type }),
    },
  } as unknown as ExtensionAPI;
  return { pi, tools, commands, mcpServers, notifications };
}

const env = cleanEnv([
  "NAN_API_KEY",
  "NAN_GPU_KEY",
  "NAN_MEDIA_MCP",
  "NAN_OUTPUT_DIR",
  "NAN_BASE_URL",
  "NAN_TIMEOUT_MS",
  "PI_CODING_AGENT_DIR",
]);

function cleanEnv(keys: string[]) {
  const saved = new Map(keys.map((key) => [key, process.env[key]]));
  return {
    set(key: string, value: string) {
      process.env[key] = value;
    },
    delete(key: string) {
      delete process.env[key];
    },
    restore() {
      for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}

let agentDir: string;
let outputDir: string;
let previousCwd: string;

beforeEach(() => {
  previousCwd = process.cwd();
  agentDir = mkdtempSync(join(tmpdir(), "nan85-agent-"));
  outputDir = mkdtempSync(join(tmpdir(), "nan85-out-"));
  // Issue #88 confines nan_stt reads to the session working directory, so the
  // audio fixtures below live in it: the output dir doubles as the read root.
  process.chdir(outputDir);
  env.set("PI_CODING_AGENT_DIR", agentDir);
  env.set("NAN_OUTPUT_DIR", outputDir);
  env.set("NAN_API_KEY", "sk-85");
  // D-120-17: the GPU plane is keyed by NAN_GPU_KEY; the media-gate rows
  // compare exact tool lists that include the GPU tools, so the credential
  // must be present for them to register.
  env.set("NAN_GPU_KEY", "sk-gpu-85");
});

afterEach(() => {
  process.chdir(previousCwd);
  env.restore();
  rmSync(agentDir, { recursive: true, force: true });
  rmSync(outputDir, { recursive: true, force: true });
});

// Minimal request payload uses a real WAV header: issue #88 rejects anything
// whose leading bytes are not a recognised audio container.
const WAV_BYTES = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from("WAVEfmt "),
  Buffer.alloc(16),
  Buffer.from("data"),
  Buffer.alloc(4),
]);

/** Minimal AgentToolResult-ish wrapper asserting text content. */
function textOf(result: {
  content: Array<{ type: string; text?: string }>;
}): string {
  return result.content
    .map((c) => (c.type === "text" ? (c.text ?? "") : ""))
    .join("");
}

/** Recording fetch that answers `status` with `body` as JSON. */
/** Recording fetch that answers `status` with raw bytes or a JSON body. */
function fetchSpy(response: { status?: number; body?: unknown } = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const status = response.status ?? 200;
    const body = response.body ?? {};
    const payload =
      body instanceof Uint8Array
        ? body
        : typeof body === "string"
          ? body
          : JSON.stringify(body);
    return new Response(payload as string | Uint8Array, {
      status,
      headers: {
        "content-type":
          body instanceof Uint8Array || typeof body === "string"
            ? "application/octet-stream"
            : "application/json",
      },
    });
  }) as typeof fetch;
  return { impl, calls };
}

// ── registration ───────────────────────────────────────────────────────────

describe("issue #85 registration", () => {
  test("five native media tools register via registerTool with schemas, no MCP server", async () => {
    const { pi, tools, mcpServers } = mockPi();
    await extension(pi);

    // Issue #119 adds the deferred nan_feedback tool beside the five media tools.
    const names = tools.map((t) => t.tool.name).sort();
    expect(names).toEqual([
      "nan_embed",
      "nan_feedback",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_download",
      "nan_gpu_jobs",
      "nan_gpu_launch",
      "nan_gpu_prepare_python",
      "nan_gpu_publish",
      "nan_gpu_quote",
      "nan_gpu_show",
      "nan_gpu_status",
      "nan_gpu_stop",
      "nan_rerank",
      "nan_stt",
      "nan_tts",
      "nan_voices",
    ]);
    for (const { tool } of tools) {
      expect(tool.label).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.parameters).toBeDefined();
      expect(typeof tool.execute).toBe("function");
    }
    // The MCP connector surface is gone with the bridge.
    expect(mcpServers).toEqual([]);
  });

  test("exposure: tts/voices direct, stt/embed/rerank deferred", async () => {
    const { pi, tools } = mockPi();
    await extension(pi);
    const byName = new Map(tools.map((t) => [t.tool.name, t.tool]));
    expect(byName.get("nan_tts")!["exposure"]).toBe("direct");
    expect(byName.get("nan_voices")!["exposure"]).toBe("direct");
    expect(byName.get("nan_stt")!["exposure"]).toBe("deferred");
    expect(byName.get("nan_embed")!["exposure"]).toBe("deferred");
    expect(byName.get("nan_rerank")!["exposure"]).toBe("deferred");
    expect(byName.get("nan_feedback")!["exposure"]).toBe("deferred");
  });

  test("NAN_MEDIA_MCP=0 hides the five media tools (native kill-switch), leaving nan_feedback and the GPU tools", async () => {
    const saved = process.env.NAN_MEDIA_MCP;
    process.env.NAN_MEDIA_MCP = "0";
    try {
      const { pi, tools } = mockPi();
      await extension(pi);
      expect(tools.map((t) => t.tool.name).sort()).toEqual([
        "nan_feedback",
        "nan_gpu_check",
        "nan_gpu_check_image",
        "nan_gpu_check_tensor",
        "nan_gpu_download",
        "nan_gpu_jobs",
        "nan_gpu_launch",
        "nan_gpu_prepare_python",
        "nan_gpu_publish",
        "nan_gpu_quote",
        "nan_gpu_show",
        "nan_gpu_status",
        "nan_gpu_stop",
      ]);
    } finally {
      if (saved === undefined) delete process.env.NAN_MEDIA_MCP;
      else process.env.NAN_MEDIA_MCP = saved;
    }
  });

  test("persisted toggle mediaMcp=false hides the media tools, leaving nan_feedback and the GPU tools", async () => {
    writeBridgeState("mediaMcp", false);
    const { pi, tools } = mockPi();
    await extension(pi);
    expect(tools.map((t) => t.tool.name).sort()).toEqual([
      "nan_feedback",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_download",
      "nan_gpu_jobs",
      "nan_gpu_launch",
      "nan_gpu_prepare_python",
      "nan_gpu_publish",
      "nan_gpu_quote",
      "nan_gpu_show",
      "nan_gpu_status",
      "nan_gpu_stop",
    ]);
  });
});

// ── wire contracts (ported from nan-mcp-server 1.5.0) ─────────────────────

describe("issue #85 wire contracts", () => {
  test("nan_tts: POST /audio/speech kokoro JSON; bytes written to file", async () => {
    const audio = new Uint8Array([1, 2, 3, 4]);
    const { impl, calls } = fetchSpy({ body: audio });
    const result = await nanTts({
      text: "hola mundo",
      voice: "ef_dora",
      format: "wav",
      speed: 1.2,
      outputName: "hola mundo",
      fetchImpl: impl,
    });
    expect(calls.length).toBe(1);
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/v1/audio/speech");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-85");
    const body = JSON.parse(String(calls[0]!.init.body)) as Record<
      string,
      unknown
    >;
    expect(body).toEqual({
      model: "kokoro",
      input: "hola mundo",
      voice: "ef_dora",
      response_format: "wav",
      speed: 1.2,
    });
    const text = textOf(
      result as { content: Array<{ type: string; text?: string }> },
    );
    expect(text).toContain(outputDir);
    expect(text).toContain("4 bytes");
    expect(existsSync(join(outputDir, "hola-mundo.wav"))).toBe(true);
  });

  test("nan_stt: multipart POST /audio/transcriptions model=whisper", async () => {
    const wav = join(outputDir, "clip.wav");
    writeFileSync(wav, WAV_BYTES);
    const { impl, calls } = fetchSpy({ body: { text: "transcript here" } });
    const result = await nanStt({
      file: wav,
      language: "es",
      verbose: false,
      fetchImpl: impl,
    });
    expect(calls.length).toBe(1);
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/v1/audio/transcriptions");
    const form = calls[0]!.init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("model")).toBe("whisper");
    expect(form.get("language")).toBe("es");
    expect(form.get("response_format")).toBe("json");
    expect((form.get("file") as File).name).toBe("clip.wav");
    expect(
      textOf(result as { content: Array<{ type: string; text?: string }> }),
    ).toBe("transcript here");
  });

  test("nan_stt verbose=true asks response_format=verbose_json and returns JSON", async () => {
    const wav = join(outputDir, "clip.wav");
    writeFileSync(wav, WAV_BYTES);
    const { impl, calls } = fetchSpy({ body: { text: "x", segments: [] } });
    const result = await nanStt({ file: wav, verbose: true, fetchImpl: impl });
    const form = calls[0]!.init.body as FormData;
    expect(form.get("response_format")).toBe("verbose_json");
    expect(
      textOf(result as { content: Array<{ type: string; text?: string }> }),
    ).toContain("segments");
  });

  test("nan_embed: POST /embeddings qwen3-embedding; summary with items/dims/tokens", async () => {
    const vec = Array.from({ length: 4096 }, () => 0.1);
    const { impl, calls } = fetchSpy({
      body: {
        data: [{ embedding: vec }, { embedding: vec }],
        usage: { prompt_tokens: 42 },
      },
    });
    const result = await nanEmbed({ input: ["a", "b"], fetchImpl: impl });
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/v1/embeddings");
    const body = JSON.parse(String(calls[0]!.init.body)) as Record<
      string,
      unknown
    >;
    expect(body.model).toBe("qwen3-embedding");
    expect(body.input).toEqual(["a", "b"]);
    const text = textOf(
      result as { content: Array<{ type: string; text?: string }> },
    );
    expect(text).toContain("2 item(s)");
    expect(text).toContain("4096");
    expect(text).toContain("42");
  });

  test("nan_embed accepts a single string too", async () => {
    const { impl, calls } = fetchSpy({
      body: { data: [{ embedding: [1, 2] }], usage: { prompt_tokens: 1 } },
    });
    await nanEmbed({ input: "solo", fetchImpl: impl });
    const body = JSON.parse(String(calls[0]!.init.body)) as Record<
      string,
      unknown
    >;
    expect(body.input).toBe("solo");
  });

  test("nan_rerank: POST /rerank model rerank; results with score and original index", async () => {
    const { impl, calls } = fetchSpy({
      body: {
        results: [
          { index: 1, relevance_score: 0.9876, document: { text: "b" } },
          { index: 0, relevance_score: 0.1234, document: { text: "a" } },
        ],
      },
    });
    const result = await nanRerank({
      query: "q",
      documents: ["a", "b"],
      top_n: 2,
      fetchImpl: impl,
    });
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/v1/rerank");
    const body = JSON.parse(String(calls[0]!.init.body)) as Record<
      string,
      unknown
    >;
    expect(body.model).toBe("rerank");
    expect(body.query).toBe("q");
    expect(body.documents).toEqual(["a", "b"]);
    expect(body.top_n).toBe(2);
    const text = textOf(
      result as { content: Array<{ type: string; text?: string }> },
    );
    expect(text).toContain("[0.9876]");
    expect(text).toContain("orig index 1");
  });

  test("nanRequest attaches Bearer auth and throws an explicit error without a key", async () => {
    delete process.env.NAN_API_KEY;
    expect(resolveStoredNanApiKey()).toBeUndefined();
    const { impl } = fetchSpy();
    let message = "";
    try {
      await nanRequest("/v1/models", { fetchImpl: impl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("NAN_API_KEY");
  });
});

// ── env-only auth (P6, owner decision S3 — supersedes the P5 stored layer) ──

// The owner set the auth policy (2026-12-10): the media tools authenticate
// ONLY with the NAN_API_KEY env var — the stored /login nan credential from
// auth.json is no longer consulted (D-85-11). Precedence: env, or the
// explicit error naming NAN_API_KEY. A stored credential, even present and
// valid, must be ignored.
describe("issue #85 env-only auth (S3)", () => {
  function writeStoredKey(key: string | undefined): void {
    if (key === undefined) {
      rmSync(join(agentDir, "auth.json"), { force: true });
      return;
    }
    writeFileSync(
      join(agentDir, "auth.json"),
      JSON.stringify({ nan: { type: "api_key", key } }),
    );
  }

  test("a stored /login nan credential is IGNORED — env wins even when stored exists", async () => {
    writeStoredKey("sk-stored");
    process.env.NAN_API_KEY = "sk-env";
    const { impl, calls } = fetchSpy({
      body: { data: [{ embedding: [1] }], usage: { prompt_tokens: 1 } },
    });
    await nanEmbed({ input: "x", fetchImpl: impl });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-env");
  });

  test("env fallback applies when no stored credential exists", async () => {
    writeStoredKey(undefined);
    process.env.NAN_API_KEY = "sk-env-fallback";
    const { impl, calls } = fetchSpy({
      body: { data: [{ embedding: [1] }], usage: { prompt_tokens: 1 } },
    });
    await nanEmbed({ input: "x", fetchImpl: impl });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-env-fallback");
  });

  test("without stored credential nor env the explicit error still names NAN_API_KEY", async () => {
    writeStoredKey(undefined);
    delete process.env.NAN_API_KEY;
    const { impl, calls } = fetchSpy();
    let message = "";
    try {
      await nanEmbed({ input: "x", fetchImpl: impl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("NAN_API_KEY");
    expect(calls.length).toBe(0);
  });

  test("a stored credential with an invalid shape does not win (guard intact)", async () => {
    writeFileSync(
      join(agentDir, "auth.json"),
      JSON.stringify({ nan: { type: "api_key", key: "" } }),
    );
    process.env.NAN_API_KEY = "sk-env-wins-over-bad-shape";
    const { impl, calls } = fetchSpy({
      body: { data: [{ embedding: [1] }], usage: { prompt_tokens: 1 } },
    });
    await nanEmbed({ input: "x", fetchImpl: impl });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-env-wins-over-bad-shape");
  });

  test("tools executing through the wrapper keep env-only auth (stored ignored)", async () => {
    writeStoredKey("sk-stored-wrapper");
    process.env.NAN_API_KEY = "sk-env";
    const { nanMediaTools } = await import("../src/nan-tool-defs.ts");
    const embed = nanMediaTools().find((t) => t.name === "nan_embed")!;
    const { impl, calls } = fetchSpy({
      body: { data: [{ embedding: [1] }], usage: { prompt_tokens: 1 } },
    });
    // The wrapper has no transport seam; globalThis.fetch is the injected
    // transport here (the network guard makes any real call impossible).
    const originalFetch = globalThis.fetch;
    globalThis.fetch = impl as typeof fetch;
    try {
      await embed.execute(
        "call-auth",
        { input: "x" },
        undefined,
        undefined,
        {} as never,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(calls.length).toBe(1);
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-env");
  });

  test("nanRequest does not resolve the stored credential (S3 implementation pin)", async () => {
    writeStoredKey("sk-stored-source");
    delete process.env.NAN_API_KEY;
    const { impl, calls } = fetchSpy();
    let message = "";
    try {
      await nanEmbed({ input: "x", fetchImpl: impl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    // With env-only auth, a present stored credential must NOT satisfy the
    // request: the explicit error fires and nothing is sent.
    expect(message).toContain("NAN_API_KEY");
    expect(calls.length).toBe(0);
    expect(resolveStoredNanApiKey()).toBe("sk-stored-source"); // exists, ignored
  });

  test("docs no longer promise the stored credential for the tools (S3 sibling pin)", () => {
    const root = join(import.meta.dir, "..");
    for (const file of ["README.md", "README.es.md", "CHANGELOG.md"]) {
      const source = readFileSync(join(root, file), "utf8");
      expect(source).not.toContain(
        "Stored `/login nan` credential → `NAN_API_KEY` env",
      );
      expect(source).not.toContain(
        "Credencial almacenada de `/login nan` → env `NAN_API_KEY`",
      );
      expect(source).not.toContain(
        "stored `/login nan` credential → `NAN_API_KEY`",
      );
    }
  });

  test("nan_voices needs no credential of any kind", async () => {
    writeStoredKey(undefined);
    delete process.env.NAN_API_KEY;
    const { impl, calls } = fetchSpy();
    const result = await nanVoices({ fetchImpl: impl });
    expect(calls.length).toBe(0);
    expect(
      textOf(result as { content: Array<{ type: string; text?: string }> }),
    ).toContain("af_heart");
  });

  // A3 RED pins: the stale retarget label and the stale env-cleanup key are
  // visible here so the correction cannot land without touching them.
  test("compat suite names the retargeted surface (A3)", () => {
    const source = readFileSync(
      join(import.meta.dir, "compat.test.ts"),
      "utf8",
    );
    expect(source).toContain(
      "native provider + the five native media tools by default",
    );
    expect(source).not.toContain("NAN_MEDIA_MCP_COMMAND");
  });
  test("static catalog grouped by language, no API call, no params", async () => {
    const { impl, calls } = fetchSpy();
    const result = await nanVoices({ fetchImpl: impl });
    expect(calls.length).toBe(0);
    const text = textOf(
      result as { content: Array<{ type: string; text?: string }> },
    );
    expect(text).toContain("American English");
    expect(text).toContain("af_heart");
    expect(text).toContain("Spanish");
    expect(text).toContain("ef_dora");
    // Upstream bug NOT forked: no generate_image schema/handler under voices.
    expect(text).not.toContain("prompt");
    expect(text).not.toContain("flux");
  });
});

// ── write safety ───────────────────────────────────────────────────────────

describe("issue #85 write safety", () => {
  test("writeUnique never overwrites: collision gets -2, then -3", () => {
    const first = writeUnique("clip", ".mp3", "", Buffer.from("a"));
    const second = writeUnique("clip", ".mp3", "", Buffer.from("b"));
    const third = writeUnique("clip", ".mp3", "", Buffer.from("c"));
    expect(first).toBe(join(outputDir, "clip.mp3"));
    expect(second).toBe(join(outputDir, "clip-2.mp3"));
    expect(third).toBe(join(outputDir, "clip-3.mp3"));
  });

  test("safeName strips traversal and weird characters", () => {
    expect(safeName("../../etc/passwd")).toBe("etc-passwd");
    expect(safeName("..\\..\\windows")).toBe("windows");
    expect(safeName(" recordings/2026?* ")).toBe("recordings-2026");
    expect(safeName("")).toBe("output");
    expect(safeName("---")).toBe("output");
  });

  test("traversal names are sanitized inside the output directory (upstream contract)", () => {
    // safeName strips every non-[a-z0-9] char, so `../..` cannot survive: the
    // path the server 1.5.0 shipped (and this port keeps) never leaves the dir.
    const p = writeUnique("../../escape", ".mp3", "", Buffer.from("x"));
    expect(p.startsWith(outputDir + "/")).toBe(true);
    expect(p).toBe(join(outputDir, "escape.mp3"));
  });

  test("output dir is created on demand", () => {
    const nested = join(outputDir, "sub", "dir");
    process.env.NAN_OUTPUT_DIR = nested;
    const first = writeUnique("clip", ".mp3", "", Buffer.from("a"));
    expect(first).toBe(join(nested, "clip.mp3"));
    expect(existsSync(first)).toBe(true);
  });
});

// ── gate + /nan-mcp (retargeted) ───────────────────────────────────────────

describe("issue #85 /nan-mcp retargeted to native tools", () => {
  function commandPi() {
    const notifications: Array<{ message: string }> = [];
    let command:
      | {
          name: string;
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        }
      | undefined;
    const pi = {
      registerTool: () => {},
      registerCommand: (
        name: string,
        definition: {
          handler: (
            args: string,
            ctx: ExtensionCommandContext,
          ) => Promise<void>;
        },
      ) => {
        command = { name, handler: definition.handler };
      },
      getCommands: () => [],
      ui: { notify: (message: string) => notifications.push({ message }) },
    } as unknown as ExtensionAPI;
    registerNanMcpCommand(pi);
    return {
      handler: command!.handler,
      notifications,
      ctx: {
        ui: { notify: (m: string) => notifications.push({ message: m }) },
        modelRegistry: undefined,
      } as unknown as ExtensionCommandContext,
    };
  }

  test("/nan-mcp disable persists the toggle", async () => {
    const { handler, ctx } = commandPi();
    await handler("disable", ctx);
    expect(readBridgeState("mediaMcp")).toBe(false);

    const { pi, tools } = mockPi();
    await extension(pi);
    expect(tools.map((t) => t.tool.name).sort()).toEqual([
      "nan_feedback",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_download",
      "nan_gpu_jobs",
      "nan_gpu_launch",
      "nan_gpu_prepare_python",
      "nan_gpu_publish",
      "nan_gpu_quote",
      "nan_gpu_show",
      "nan_gpu_status",
      "nan_gpu_stop",
    ]);
  });

  test("/nan-mcp enable persists and a fresh extension run registers the tools", async () => {
    writeBridgeState("mediaMcp", false);
    const { handler, ctx } = commandPi();
    await handler("enable", ctx);
    expect(readBridgeState("mediaMcp")).toBe(true);

    const { pi, tools } = mockPi();
    await extension(pi);
    expect(tools.map((t) => t.tool.name).sort()).toEqual([
      "nan_embed",
      "nan_feedback",
      "nan_gpu_check",
      "nan_gpu_check_image",
      "nan_gpu_check_tensor",
      "nan_gpu_download",
      "nan_gpu_jobs",
      "nan_gpu_launch",
      "nan_gpu_prepare_python",
      "nan_gpu_publish",
      "nan_gpu_quote",
      "nan_gpu_show",
      "nan_gpu_status",
      "nan_gpu_stop",
      "nan_rerank",
      "nan_stt",
      "nan_tts",
      "nan_voices",
    ]);
  });

  test("/nan-mcp status reports the native tools gate", async () => {
    const { handler, ctx, notifications } = commandPi();
    await handler("status", ctx);
    const message = notifications.map((n) => n.message).join("\n");
    expect(message).toContain("media tools");
  });
});

// ── removal receipts ───────────────────────────────────────────────────────

describe("issue #85 bridge removal", () => {
  test("no nan-media MCP registration and no spawn variables in src/", async () => {
    const { pi, mcpServers } = mockPi();
    await extension(pi);
    expect(mcpServers).toEqual([]);

    const { execSync } = await import("node:child_process");
    const hits = execSync(
      "rg -l 'NAN_MEDIA_MCP_VERSION|NAN_MEDIA_MCP_COMMAND' src/ scripts/ || true",
      { cwd: import.meta.dir.slice(0, import.meta.dir.lastIndexOf("/test")) },
    ).toString();
    expect(hits.trim()).toBe("");
  });

  test("bridge files are gone", () => {
    const root = join(import.meta.dir, "..");
    expect(existsSync(join(root, "scripts/check-nan-mcp-server.ts"))).toBe(
      false,
    );
    expect(
      existsSync(
        join(root, ".github/workflows/check-nan-mcp-server-update.yml"),
      ),
    ).toBe(false);
    expect(existsSync(join(root, "src/mcp/host-support.ts"))).toBe(false);
  });

  test("get_quota is not ported", async () => {
    const { execSync } = await import("node:child_process");
    const hits = execSync("rg -l 'usage/quota|get_quota' src/ || true", {
      cwd: join(import.meta.dir, ".."),
    }).toString();
    expect(hits.trim()).toBe("");
  });
});
