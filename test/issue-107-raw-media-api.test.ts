/**
 * Issue #107 — the typed, programmatic media API (`nanEmbedRaw` / `nanRerankRaw`).
 *
 * RED corpus written BEFORE the implementation. Groups:
 *
 *   export        — both functions reachable from the package root the READMEs
 *                   document, with the declared vector type following
 *                   `encoding_format` (the compile-time half runs through
 *                   `bun run typecheck`, which also covers `test/`)
 *   embed-raw     — the parsed payload comes back (vectors + usage) and the wire
 *                   body is exactly the one `nanEmbed` sends today
 *   embed-tool    — the conversation tool still returns its summary literal and
 *                   still discards the vectors (previous behaviour holds)
 *   rerank-raw    — typed rows in the gateway's order, no formatted lines
 *   rerank-tool   — the line format and the `No results` fallback are unchanged
 *   batch         — one POST per call, every input in it: no batching, no pacing
 *   gate          — `mediaToolsEnabled()` governs the tools only, never the
 *                   programmatic export
 *   transport     — the raw functions inherit `nanRequest`: Bearer auth, the
 *                   explicit no-key error, the caller's abort, a capped 401 text
 *
 * Every network-touching case injects `fetchImpl`; the preloaded
 * test/network-guard.ts makes a live call fail loudly.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ExtensionAPI,
  ToolDefinition,
} from "@earendil-works/pi-coding-agent";
import extension from "../src/index.ts";
import {
  nanEmbed,
  nanEmbedRaw,
  nanRerank,
  nanRerankRaw,
  type NanEmbedRawResponse,
  type NanRerankRawResponse,
} from "../src/nan-tools.ts";
import {
  nanEmbedRaw as rootEmbedRaw,
  nanRerankRaw as rootRerankRaw,
} from "../src/index.ts";

// ── infra ──────────────────────────────────────────────────────────────────

const ENV_KEYS = [
  "NAN_API_KEY",
  "NAN_GPU_KEY",
  "NAN_MEDIA_MCP",
  "NAN_BASE_URL",
  "NAN_TIMEOUT_MS",
  "PI_CODING_AGENT_DIR",
];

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

const env = cleanEnv(ENV_KEYS);

let agentDir: string;

beforeEach(() => {
  agentDir = mkdtempSync(join(tmpdir(), "nan107-agent-"));
  env.set("PI_CODING_AGENT_DIR", agentDir);
  env.set("NAN_API_KEY", "sk-107");
  // D-120-17: the GPU plane is keyed by NAN_GPU_KEY; the registration rows
  // compare exact tool lists that include the GPU tools, so the credential
  // must be present for them to register.
  env.set("NAN_GPU_KEY", "sk-gpu-107");
  env.delete("NAN_BASE_URL");
  env.delete("NAN_MEDIA_MCP");
  env.delete("NAN_TIMEOUT_MS");
});

afterEach(() => {
  env.restore();
  rmSync(agentDir, { recursive: true, force: true });
});

/** Recording fetch: answers `status` with `body` as JSON. */
function fetchSpy(response: { status?: number; body?: unknown } = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(response.body ?? {}), {
      status: response.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { impl, calls };
}

function bodyOf(call: { init: RequestInit }): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}

function headersOf(call: { init: RequestInit }): Record<string, string> {
  return (call.init.headers ?? {}) as Record<string, string>;
}

function textOf(result: {
  content: Array<{ type: string; text?: string }>;
}): string {
  return result.content
    .map((c) => (c.type === "text" ? (c.text ?? "") : ""))
    .join("");
}

function mockPi() {
  const tools: ToolDefinition[] = [];
  const pi = {
    registerProvider: () => {},
    registerTool: (tool: ToolDefinition) => tools.push(tool),
    registerCommand: () => {},
    getSettings: () => ({}),
    ui: { notify: () => {} },
  } as unknown as ExtensionAPI;
  return { pi, tools };
}

const FLOATS = [0.125, -0.5, 0.75];

const EMBED_BODY = {
  data: [
    { object: "embedding", index: 0, embedding: FLOATS },
    { object: "embedding", index: 1, embedding: FLOATS },
  ],
  usage: { prompt_tokens: 42, total_tokens: 42 },
  object: "list",
  model: "qwen3-embedding",
};

const RERANK_BODY = {
  id: "score-a032ee5767cab0ee",
  results: [
    { index: 1, relevance_score: 0.9876, document: { text: "b" } },
    { index: 0, relevance_score: 0.1234, document: { text: "a" } },
  ],
  meta: { billed_units: { total_tokens: 43 }, tokens: { input_tokens: 43 } },
};

// ── export surface ─────────────────────────────────────────────────────────

describe("issue #107 export surface", () => {
  test("both raw primitives are functions on the module and on the package root", () => {
    expect(typeof nanEmbedRaw).toBe("function");
    expect(typeof nanRerankRaw).toBe("function");
    expect(typeof rootEmbedRaw).toBe("function");
    expect(typeof rootRerankRaw).toBe("function");
    expect(rootEmbedRaw).toBe(nanEmbedRaw);
    expect(rootRerankRaw).toBe(nanRerankRaw);
  });

  // C1/C2's compile-time half: `bun run typecheck` compiles this file, so the
  // declared reads below fail the gate if the vector type stops following
  // `encoding_format` or the response shapes stop being exported.
  test("the declared vector type follows encoding_format", () => {
    type FloatVector = NanEmbedRawResponse["data"][number]["embedding"];
    type Base64Vector =
      NanEmbedRawResponse<"base64">["data"][number]["embedding"];
    type Score = NanRerankRawResponse["results"][number]["relevance_score"];

    const floats: FloatVector = [0.25];
    const encoded: Base64Vector = "AAAAAA==";
    const score: Score = 0.5;
    const tokens: number | undefined = (null as NanEmbedRawResponse | null)
      ?.usage?.prompt_tokens;

    expect(floats).toEqual([0.25]);
    expect(encoded).toBe("AAAAAA==");
    expect(score).toBe(0.5);
    expect(tokens).toBeUndefined();
  });
});

// ── embed-raw ──────────────────────────────────────────────────────────────

describe("issue #107 nanEmbedRaw", () => {
  test("POST /embeddings returns the parsed vectors and usage, body unchanged", async () => {
    const { impl, calls } = fetchSpy({ body: EMBED_BODY });

    const raw = await nanEmbedRaw({ input: ["a", "b"], fetchImpl: impl });

    expect(calls).toHaveLength(1);
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/embeddings");
    // Exactly the body `nanEmbed` sends today: no encoding_format unless asked.
    expect(bodyOf(calls[0]!)).toEqual({
      model: "qwen3-embedding",
      input: ["a", "b"],
    });
    expect(raw.data).toHaveLength(2);
    expect(raw.data[0]!.embedding).toEqual(FLOATS);
    expect(raw.usage?.prompt_tokens).toBe(42);
    expect(raw.model).toBe("qwen3-embedding");
    // The raw payload is returned as-is — no conversation-shaped summary.
    expect((raw as unknown as { content?: unknown }).content).toBeUndefined();
  });

  test("passes encoding_format base64 through and returns the encoded vector", async () => {
    const { impl, calls } = fetchSpy({
      body: {
        data: [
          { object: "embedding", index: 0, embedding: "3QAAAAAAAIA/AAAAQA==" },
        ],
        usage: { prompt_tokens: 1 },
      },
    });

    const raw = await nanEmbedRaw({
      input: "solo",
      encoding_format: "base64",
      fetchImpl: impl,
    });

    expect(bodyOf(calls[0]!)).toEqual({
      model: "qwen3-embedding",
      input: "solo",
      encoding_format: "base64",
    });
    expect(raw.data[0]!.embedding).toBe("3QAAAAAAAIA/AAAAQA==");
  });
});

// ── embed-tool regression ──────────────────────────────────────────────────

describe("issue #107 nanEmbed previous behaviour holds", () => {
  test("the summary literal is unchanged and the vectors stay out of the conversation", async () => {
    const { impl, calls } = fetchSpy({ body: EMBED_BODY });

    const result = await nanEmbed({ input: ["a", "b"], fetchImpl: impl });

    expect(calls).toHaveLength(1);
    expect(textOf(result)).toBe(
      "Embedded 2 item(s), 3 dimensions, 42 input tokens. Use a dedicated tool to inspect or store the vectors (truncated here for context).",
    );
    expect(textOf(result)).not.toContain("0.125");
    expect(result.content).toHaveLength(1);
  });

  describe("base64 payloads are labelled as a payload, not as dimensions", () => {
    const ENCODED = "3QAAAAAAAIA/AAAAQA=="; // 20 chars, NOT 20 dimensions

    test("the summary names the base64 payload and its character length", async () => {
      const { impl } = fetchSpy({
        body: {
          data: [{ embedding: ENCODED }, { embedding: ENCODED }],
          usage: { prompt_tokens: 42 },
        },
      });

      const result = await nanEmbed({
        input: "solo",
        encoding_format: "base64",
        fetchImpl: impl,
      });

      expect(textOf(result)).toBe(
        "Embedded 2 item(s), base64 payload (20 chars), 42 input tokens. Use a dedicated tool to inspect or store the vectors (truncated here for context).",
      );
      // The blob's character count must never masquerade as a dimension count.
      expect(textOf(result)).not.toContain("20 dimensions");
    });

    test("an empty base64 string reports 0 chars, never a phantom dimension count", async () => {
      const { impl } = fetchSpy({
        body: { data: [{ embedding: "" }], usage: { prompt_tokens: 1 } },
      });

      const result = await nanEmbed({
        input: "solo",
        encoding_format: "base64",
        fetchImpl: impl,
      });

      expect(textOf(result)).toContain("base64 payload (0 chars)");
    });
  });

  test("a 4096-dimension vector reports its length as today", async () => {
    const vec = Array.from({ length: 4096 }, () => 0.1);
    const { impl } = fetchSpy({
      body: {
        data: [{ embedding: vec }, { embedding: vec }],
        usage: { prompt_tokens: 42 },
      },
    });

    const result = await nanEmbed({ input: ["a", "b"], fetchImpl: impl });

    expect(textOf(result)).toContain("2 item(s)");
    expect(textOf(result)).toContain("4096");
  });
});

// ── rerank-raw ─────────────────────────────────────────────────────────────

describe("issue #107 nanRerankRaw", () => {
  test("POST /rerank returns typed rows in the gateway order, no formatted lines", async () => {
    const { impl, calls } = fetchSpy({ body: RERANK_BODY });

    const raw = await nanRerankRaw({
      query: "q",
      documents: ["a", "b"],
      top_n: 2,
      fetchImpl: impl,
    });

    expect(calls).toHaveLength(1);
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/rerank");
    expect(bodyOf(calls[0]!)).toEqual({
      model: "rerank",
      query: "q",
      documents: ["a", "b"],
      top_n: 2,
    });
    expect(raw.results.map((row) => row.index)).toEqual([1, 0]);
    expect(raw.results[0]!.relevance_score).toBe(0.9876);
    expect(raw.results[0]!.document?.text).toBe("b");
    expect((raw as unknown as { content?: unknown }).content).toBeUndefined();
  });

  test("top_n is omitted from the body when the caller does not pass it", async () => {
    const { impl, calls } = fetchSpy({ body: { results: [] } });

    await nanRerankRaw({ query: "q", documents: ["a"], fetchImpl: impl });

    expect(bodyOf(calls[0]!)).toEqual({
      model: "rerank",
      query: "q",
      documents: ["a"],
    });
  });
});

// ── rerank-tool regression ─────────────────────────────────────────────────

describe("issue #107 nanRerank previous behaviour holds", () => {
  test("the line format keeps score, original index and document text", async () => {
    const { impl } = fetchSpy({ body: RERANK_BODY });

    const result = await nanRerank({
      query: "q",
      documents: ["a", "b"],
      fetchImpl: impl,
    });

    expect(textOf(result)).toBe(
      "[0.9876] (orig index 1) b\n[0.1234] (orig index 0) a",
    );
  });

  test("an empty result list still answers No results", async () => {
    const { impl } = fetchSpy({ body: { results: [] } });

    const result = await nanRerank({
      query: "q",
      documents: ["a"],
      fetchImpl: impl,
    });

    expect(textOf(result)).toBe("No results");
  });
});

// ── batch ──────────────────────────────────────────────────────────────────

describe("issue #107 per-request primitives", () => {
  test("eight inputs travel in one request: no batching, no pacing", async () => {
    const inputs = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const { impl, calls } = fetchSpy({
      body: { data: inputs.map((_, index) => ({ index, embedding: [index] })) },
    });

    const raw = await nanEmbedRaw({ input: inputs, fetchImpl: impl });

    expect(calls).toHaveLength(1);
    expect(bodyOf(calls[0]!).input).toEqual(inputs);
    expect(raw.data).toHaveLength(8);
  });

  test("a single input is still exactly one request", async () => {
    const { impl, calls } = fetchSpy({ body: { data: [{ embedding: [1] }] } });

    await nanEmbedRaw({ input: "solo", fetchImpl: impl });

    expect(calls).toHaveLength(1);
  });
});

// ── gate ───────────────────────────────────────────────────────────────────

describe("issue #107 media gate governs the tools only", () => {
  test("gate off registers no media tool (nan_feedback and GPU tools stay), while the raw export still reaches the transport", async () => {
    env.set("NAN_MEDIA_MCP", "0");
    const { pi, tools } = mockPi();

    await extension(pi);

    expect(tools.map((tool) => tool.name).sort()).toEqual([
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

    const { impl, calls } = fetchSpy({ body: EMBED_BODY });
    const raw = await nanEmbedRaw({ input: ["a"], fetchImpl: impl });
    expect(calls).toHaveLength(1);
    expect(raw.data[0]!.embedding).toEqual(FLOATS);
  });

  test("gate on registers the five media tools (unchanged) plus the deferred feedback tool", async () => {
    env.delete("NAN_MEDIA_MCP");
    const { pi, tools } = mockPi();

    await extension(pi);

    expect(tools.map((tool) => tool.name).sort()).toEqual([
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
});

// ── transport ──────────────────────────────────────────────────────────────

describe("issue #107 transport contract is inherited, not re-implemented", () => {
  test("the Bearer header comes from NAN_API_KEY", async () => {
    const { impl, calls } = fetchSpy({ body: EMBED_BODY });

    await nanEmbedRaw({ input: "x", fetchImpl: impl });

    expect(headersOf(calls[0]!).Authorization).toBe("Bearer sk-107");
  });

  test("a missing key stops before any request with the existing explicit message", async () => {
    env.delete("NAN_API_KEY");
    const { impl, calls } = fetchSpy({ body: EMBED_BODY });

    let message = "";
    try {
      await nanRerankRaw({ query: "q", documents: ["a"], fetchImpl: impl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(calls).toHaveLength(0);
    expect(message).toContain("NAN_API_KEY");
  });

  test("a pre-aborted caller signal sends nothing", async () => {
    const { impl, calls } = fetchSpy({ body: EMBED_BODY });
    const controller = new AbortController();
    controller.abort();

    let message = "";
    try {
      await nanEmbedRaw({
        input: "x",
        fetchImpl: impl,
        signal: controller.signal,
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(calls).toHaveLength(0);
    expect(message).toContain("aborted");
  });

  test("a gateway 401 surfaces as the capped NaN API message", async () => {
    const { impl } = fetchSpy({
      status: 401,
      body: { error: { message: "invalid api key" } },
    });

    let message = "";
    try {
      await nanEmbedRaw({ input: "x", fetchImpl: impl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message.startsWith("NaN API 401: ")).toBe(true);
    expect(message).toContain("invalid api key");
  });
});
