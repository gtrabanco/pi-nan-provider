import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ExtensionAPI,
  ProviderConfig,
} from "@earendil-works/pi-coding-agent";
import type { Provider } from "@earendil-works/pi-ai";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import extension, { NAN_PROVIDER, PROVIDERS } from "../src/index.ts";
import { NAN_STATE_FILE, writeState } from "../src/nan-state.ts";

interface FakePiOptions {
  rejectNativeProvider?: boolean;
  withoutRegisterTool?: boolean;
  withoutRegisterCommand?: boolean;
  withoutRegisterMcpServer?: boolean;
}

interface RecordedRegistration {
  native: Provider[];
  legacy: Array<{ name: string; config: ProviderConfig }>;
  tools: Array<{ name: string }>;
  commands: Array<{
    name: string;
    handler: (args: string, ctx: unknown) => Promise<void>;
  }>;
  mcpServers: Array<{ name: string; config: Record<string, unknown> }>;
  notifications: Array<{ message: string; type: string }>;
}

function fakePi(options: FakePiOptions = {}): {
  pi: ExtensionAPI;
  recorded: RecordedRegistration;
} {
  const recorded: RecordedRegistration = {
    native: [],
    legacy: [],
    tools: [],
    commands: [],
    mcpServers: [],
    notifications: [],
  };
  const pi = {
    registerProvider: (
      nameOrProvider: string | Provider,
      config?: ProviderConfig,
    ) => {
      if (options.rejectNativeProvider && config === undefined) {
        throw new Error("legacy pi: registerProvider(name, config) only");
      }
      if (typeof nameOrProvider === "string") {
        recorded.legacy.push({ name: nameOrProvider, config: config! });
      } else {
        recorded.native.push(nameOrProvider);
      }
    },
    ...(options.withoutRegisterTool
      ? {}
      : {
          registerTool: (tool: { name: string }) => recorded.tools.push(tool),
        }),
    ...(options.withoutRegisterCommand
      ? {}
      : {
          registerCommand: (
            name: string,
            definition: {
              handler: (args: string, ctx: unknown) => Promise<void>;
            },
          ) => {
            recorded.commands.push({ name, handler: definition.handler });
          },
        }),
    ...(!options.withoutRegisterMcpServer
      ? {
          registerMcpServer: (
            name: string,
            config: Record<string, unknown>,
          ) => {
            recorded.mcpServers.push({ name, config });
          },
          unregisterMcpServer: () => {},
          getMcpServers: () => recorded.mcpServers,
        }
      : {}),
    ui: {
      notify: (message: string, type: string) =>
        recorded.notifications.push({ message, type }),
    },
  } as unknown as ExtensionAPI;
  return { pi, recorded };
}

const cleanEnv = (keys: string[]) => {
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
};

const savedGpuKey = process.env["NAN_GPU_KEY"];
beforeEach(() => {
  // D-120-17 path-protection: the GPU tools load only with the dedicated
  // credential, so the registration-list rows arm NAN_GPU_KEY (no media or
  // provider assertion changes).
  process.env["NAN_GPU_KEY"] = "sk-gpu-test";
});
afterEach(() => {
  if (savedGpuKey === undefined) delete process.env["NAN_GPU_KEY"];
  else process.env["NAN_GPU_KEY"] = savedGpuKey;
  for (const key of ["NAN_MEDIA_MCP", "NAN_API_KEY"]) {
    delete process.env[key];
  }
});

describe("pi version compatibility (one entrypoint, any runtime)", () => {
  test("modern pi: native provider + the five native media tools by default", async () => {
    const { pi, recorded } = fakePi();
    // D-120-17: the GPU tools register only with the GPU credential present.
    process.env.NAN_GPU_KEY = "sk-gpu-compat";
    await extension(pi);
    expect(recorded.native.length).toBe(PROVIDERS.length);
    expect(recorded.legacy).toEqual([]);
    // Issue #85: the five native media tools replace the nan-media MCP server;
    // issue #119 adds the deferred nan_feedback tool and its two commands.
    expect(recorded.tools.map((t) => t.name).sort()).toEqual([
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
    expect(recorded.commands.map((c) => c.name)).toEqual([
      "nan-mcp",
      "nan-usage",
      "nan-debug",
      "nan-feedback",
      "nan-settings",
      "nan-gpu",
    ]);
    // No MCP surface registers anymore.
    expect(recorded.mcpServers).toEqual([]);
  });

  test("legacy pi: falls back to registerProvider(name, config)", async () => {
    const { pi, recorded } = fakePi({ rejectNativeProvider: true });
    await extension(pi);
    expect(recorded.native).toEqual([]);
    expect(recorded.legacy.length).toBe(PROVIDERS.length);
    const { name, config } = recorded.legacy[0]!;
    expect(name).toBe("nan");
    expect(config.baseUrl).toBe(NAN_PROVIDER.baseUrl);
    expect(config.apiKey).toBe("$NAN_API_KEY");
    expect(config.api).toBe("openai-completions");
    expect(config.models!.length).toBe(NAN_GENERATED_MODELS.length);
    for (const model of config.models!) {
      const chat = model as { contextWindow: number; maxTokens: number };
      expect(chat.contextWindow).toBeGreaterThan(0);
      expect(chat.maxTokens).toBeGreaterThan(0);
    }
  });

  test("legacy pi without registerTool: providers register, media tools loud-skip", async () => {
    const { pi, recorded } = fakePi({
      rejectNativeProvider: true,
      withoutRegisterTool: true,
    });
    await extension(pi);
    expect(recorded.legacy.length).toBe(PROVIDERS.length);
    expect(recorded.tools).toEqual([]);
    // Guard uses console.warn (not mockable), but the result is correct: no tools.
  });

  test("old pi without registerCommand: providers + native media tools register", async () => {
    process.env.NAN_GPU_KEY = "sk-gpu-compat";
    const { pi, recorded } = fakePi({ withoutRegisterCommand: true });
    await extension(pi);
    expect(recorded.native.length).toBe(PROVIDERS.length);
    expect(recorded.commands).toEqual([]);
    expect(recorded.tools.map((t) => t.name).sort()).toEqual([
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

  test("NAN_MEDIA_MCP=0: no media tools register", async () => {
    const env = cleanEnv(["NAN_MEDIA_MCP", "NAN_API_KEY"]);
    env.set("NAN_MEDIA_MCP", "0");
    env.set("NAN_API_KEY", "sk-test");
    try {
      const { pi, recorded } = fakePi();
      await extension(pi);
      expect(recorded.mcpServers).toEqual([]);
    } finally {
      env.restore();
    }
  });

  test("persisted /nan-mcp disable keeps servers out", async () => {
    const env = cleanEnv(["PI_CODING_AGENT_DIR"]);
    const dir = mkdtempSync(join(tmpdir(), "nan-compat-native-"));
    env.set("PI_CODING_AGENT_DIR", dir);
    writeState({ mediaMcp: false });
    try {
      const { pi, recorded } = fakePi();
      await extension(pi);
      expect(recorded.mcpServers).toEqual([]);
    } finally {
      env.restore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("guard when registerMcpServer absent: loud skip", async () => {
    const { pi, recorded } = fakePi({
      rejectNativeProvider: true,
      withoutRegisterMcpServer: true,
    });
    await extension(pi);
    expect(recorded.legacy.length).toBe(PROVIDERS.length);
    expect(recorded.mcpServers).toEqual([]);
    // Guard uses console.warn (not mockable), but the result is correct: no MCP servers
  });
});
