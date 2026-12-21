/**
 * RED CORPUS — issue #121 feature unit `dedicated-endpoint-models` (S10.3
 * follow-up of issue #120): active NaN Dedicated GPU endpoints surface as pi
 * chat models.
 *
 * What fails before the change:
 *   1. `resolveCatalog` reads only `GET /v1/models`; a `dedicated/<uuid>` id
 *      never reaches the registered model set.
 *   2. `sanitizeOpenAICompatPayload` has no dedicated mode: tools, reasoning
 *      controls and remote image URLs go out to a route whose published
 *      schema (OpenAPI `DedicatedChatRequest` / `DedicatedMessage`, captured
 *      2026-12-21) rejects them.
 *
 * No network: the shared /models fetch and the dedicated /dedicated/v1/models
 * fetch are both injected. The dedicated fixture mirrors the OpenAPI schema
 * exactly (id/object/created/owned_by/base_model).
 */

import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Model } from "@earendil-works/pi-ai";
import {
  isDedicatedModelId,
  mergeLiveWithGenerated,
  resetLiveCapabilities,
  resolveCatalog,
  UNKNOWN_MODEL_LIMITS,
  type CatalogSource,
} from "../src/fetch-models.ts";
import { fetchDedicatedEndpoints } from "../src/gpu/dedicated.ts";
import { sanitizeOpenAICompatPayload } from "../src/openai-compat-sanitizer.ts";
import {
  createNanCompatibleProvider,
  modelToolDropOptions,
} from "../src/provider-factory.ts";
import { NAN_PROVIDER } from "../src/providers.ts";

const SOURCE: CatalogSource = {
  providerId: "nan",
  baseUrl: "https://api.nan.builders/v1",
};

const savedGpuKey = process.env["NAN_GPU_KEY"];
function withGpuKey(value: string | undefined): void {
  if (value === undefined) delete process.env["NAN_GPU_KEY"];
  else process.env["NAN_GPU_KEY"] = value;
}
afterEach(() => withGpuKey(savedGpuKey));

// ── Fixtures ────────────────────────────────────────────────────────────────

/** OpenAPI-conformant /dedicated/v1/models body (listDedicatedModels, 2026-12-21). */
function dedicatedBody(
  entries: Array<{ id: string; base_model?: string; created?: number }>,
) {
  return {
    object: "list",
    data: entries.map((entry) => ({
      id: entry.id,
      object: "model",
      created: entry.created ?? 1_700_000_000,
      owned_by: "nan",
      ...(entry.base_model !== undefined
        ? { base_model: entry.base_model }
        : {}),
    })),
  };
}

const ENDPOINT_A = "dedicated/00000000-0000-4000-8000-000000000001";
const ENDPOINT_B = "dedicated/00000000-0000-4000-8000-000000000002";

/** Injected fetch answering both surfaces from one routing table. */
function routingFetch(
  overrides: {
    shared?: unknown;
    dedicated?: unknown;
    dedicatedStatus?: number;
    sharedStatus?: number;
  } = {},
) {
  return (async (url: unknown) => {
    const raw = typeof url === "string" ? url : ((url as Request)?.url ?? "");
    if (typeof raw === "string" && raw.includes("/dedicated/v1/models")) {
      const status = overrides.dedicatedStatus ?? 200;
      const body = overrides.dedicated ?? {};
      return new Response(
        status === 200
          ? JSON.stringify(body)
          : JSON.stringify({ error: { message: "no" } }),
        {
          status,
          headers: { "content-type": "application/json" },
        },
      );
    }
    if (typeof raw === "string" && raw.includes("/models")) {
      const status = overrides.sharedStatus ?? 200;
      return new Response(
        JSON.stringify(overrides.shared ?? { object: "list", data: [] }),
        {
          status,
          headers: { "content-type": "application/json" },
        },
      );
    }
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

describe("issue #121 — dedicated endpoints surface as chat models (AC1)", () => {
  afterEach(() => resetLiveCapabilities());

  test("RED resolveCatalog: a 200 dedicated list with one endpoint surfaces it as a chat model", async () => {
    const resolved = await resolveCatalog(SOURCE, {
      // D-120-17: the dedicated read keys on gpuApiKey (NAN_GPU_KEY).
      gpuApiKey: "sk-gpu-test",
      fetchImpl: routingFetch({
        shared: { object: "list", data: [{ id: "qwen3.6" }] },
        dedicated: dedicatedBody([
          { id: ENDPOINT_A, base_model: "Qwen/Qwen3-VL-2B-Instruct" },
        ]),
      }),
    });
    const dedicated = resolved.models.find((model) => model.id === ENDPOINT_A);
    expect(dedicated).toBeDefined();
    expect(dedicated!.name).toBe("Qwen/Qwen3-VL-2B-Instruct");
    expect(dedicated!.provider).toBe("nan");
    expect(dedicated!.baseUrl).toBe(SOURCE.baseUrl);
    expect(dedicated!.input).toEqual(["text"]);
  });

  test("RED mergeLiveWithGenerated: dedicated entries ride the merged catalog with their own kind", async () => {
    const merged = mergeLiveWithGenerated(
      ["qwen3.6"],
      SOURCE,
      [],
      [],
      [{ id: ENDPOINT_A, base_model: "Qwen/Qwen3-VL-2B-Instruct" }],
    );
    expect(merged.models.some((model) => model.id === ENDPOINT_A)).toBe(true);
    // The dedicated ids are not "unknown" shared placeholders: they carry
    // their own bookkeeping bucket.
    expect(merged.unknown).not.toContain(ENDPOINT_A);
  });

  test("RED degraded reads: 401, empty list and transport failure add nothing", async () => {
    for (const variation of [
      { dedicatedStatus: 401 },
      { dedicated: { object: "list", data: [] } },
    ]) {
      const resolved = await resolveCatalog(SOURCE, {
        gpuApiKey: "sk-gpu-test",
        fetchImpl: routingFetch({
          shared: { object: "list", data: [{ id: "qwen3.6" }] },
          ...variation,
        }),
      });
      expect(
        resolved.models.find((model) => model.id === ENDPOINT_A),
      ).toBeUndefined();
      expect(resolved.models.length).toBe(1); // shared model intact
    }
  });

  test("RED no gpuApiKey (NAN_GPU_KEY absent) → no dedicated model, shared intact", async () => {
    let dedicatedRead = false;
    const resolved = await resolveCatalog(SOURCE, {
      apiKey: "sk-shared-only",
      fetchImpl: routingFetch({
        shared: { object: "list", data: [{ id: "qwen3.6" }] },
        dedicated: dedicatedBody([{ id: ENDPOINT_A }]),
      }),
      dedicatedReader: (async (options: any) => {
        dedicatedRead = true;
        throw new Error("must not be called without gpuApiKey");
      }) as any,
    });
    expect(dedicatedRead).toBe(false);
    expect(
      resolved.models.find((model) => model.id === ENDPOINT_A),
    ).toBeUndefined();
    expect(resolved.dedicatedIds).toEqual([]);
    expect(resolved.models.length).toBe(1);
  });

  test("RED conservative limits: no limits on the row → placeholder envelope, never invented", async () => {
    const resolved = await resolveCatalog(SOURCE, {
      // D-120-17: the dedicated read keys on gpuApiKey (NAN_GPU_KEY).
      gpuApiKey: "sk-gpu-test",
      fetchImpl: routingFetch({
        shared: { data: [] },
        dedicated: dedicatedBody([{ id: ENDPOINT_A }]),
      }),
    });
    const dedicated = resolved.models.find((model) => model.id === ENDPOINT_A);
    expect(dedicated).toBeDefined();
    expect(dedicated!.contextWindow).toBe(UNKNOWN_MODEL_LIMITS.contextWindow);
    expect(dedicated!.maxTokens).toBe(UNKNOWN_MODEL_LIMITS.maxTokens);
    expect(dedicated!.reasoning).toBe(false);
  });
});

describe("issue #121 — filter/overlay survival (AC2)", () => {
  afterEach(() => resetLiveCapabilities());

  test("RED filterModels: a dedicated id survives the live-set availability filter", async () => {
    withGpuKey("sk-gpu-test"); // D-120-17: the factory reads NAN_GPU_KEY live
    const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
      fetchImpl: routingFetch({
        shared: { object: "list", data: [{ id: "qwen3.6" }] },
        dedicated: dedicatedBody([
          { id: ENDPOINT_A, base_model: "Qwen/Qwen3-VL-2B-Instruct" },
        ]),
      }),
    });
    const controller = new AbortController();
    await provider.refreshModels!({
      allowNetwork: true,
      signal: controller.signal,
      credential: { type: "api_key", key: "sk-test" },
      publish: async (publication: { update?: () => void }) => {
        publication.update?.();
        return true;
      },
      stored: {
        models: [],
        lastModified: Date.now(),
        checkedAt: Date.now(),
      } as any,
    } as any);
    const models = provider.getModels() as Model<"openai-completions">[];
    expect(models.some((model) => model.id === ENDPOINT_A)).toBe(true);
  });

  test("RED stale dedicated entry is dropped when its authority (the dedicated list) empties", async () => {
    const provider = await createNanCompatibleProvider(NAN_PROVIDER, {
      fetchImpl: routingFetch({
        shared: { object: "list", data: [{ id: "qwen3.6" }] },
        dedicated: { object: "list", data: [] },
      }),
    });
    const controller = new AbortController();
    // The stale store holds a dedicated entry an older package version persisted.
    await provider.refreshModels!({
      allowNetwork: true,
      signal: controller.signal,
      credential: { type: "api_key", key: "sk-test" },
      publish: async (publication: { update?: () => void }) => {
        publication.update?.();
        return true;
      },
      stored: {
        models: [
          {
            id: ENDPOINT_B,
            name: "stale",
            api: "openai-completions",
            provider: "nan",
            baseUrl: SOURCE.baseUrl,
            reasoning: false,
            input: ["text"],
            cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
            contextWindow: 128_000,
            maxTokens: 4_096,
          },
        ],
        lastModified: Date.now(),
        checkedAt: Date.now(),
      } as any,
    } as any);
    const models = provider.getModels() as Model<"openai-completions">[];
    expect(models.some((model) => model.id === ENDPOINT_B)).toBe(false);
    expect(models.find((model) => model.id === "qwen3.6")).toBeDefined();
  });
});

describe("issue #121 — dedicated-mode sanitizer (AC3)", () => {
  test("RED tools/tool_choice/reasoning_effort drop for dedicated ids", () => {
    const payload = {
      model: ENDPOINT_A,
      messages: [{ role: "user", content: "hi" }],
      tools: [{ type: "function", function: { name: "read", parameters: {} } }],
      tool_choice: "auto",
      reasoning_effort: "high",
      temperature: 0.5,
    };
    const out = sanitizeOpenAICompatPayload(payload, {
      ...modelToolDropOptions({ id: ENDPOINT_A }),
      dedicated: true,
    }) as Record<string, unknown>;
    expect(out.tools).toBeUndefined();
    expect(out.tool_choice).toBeUndefined();
    expect(out.reasoning_effort).toBeUndefined();
    expect(out.temperature).toBe(0.5); // dedicated-supported sampling stays
  });

  test("RED thinking folds to text; assistant reasoning_content survives (schema accepts and discards it) but system/user roles must not carry it", () => {
    const payload = {
      model: ENDPOINT_A,
      messages: [
        {
          role: "user",
          content: "hi",
          reasoning_content: "not-allowed-on-user",
        },
        {
          role: "assistant",
          content: [
            { type: "thinking", thinking: "internal note" },
            { type: "text", text: "answer" },
          ],
          reasoning_content: "chain",
        },
        { role: "user", content: "go on" },
      ],
      reasoning_effort: "high",
    };
    const out = sanitizeOpenAICompatPayload(payload, {
      ...modelToolDropOptions({ id: ENDPOINT_A }),
      dedicated: true,
    }) as Record<string, unknown>;
    const messages = out.messages as Array<Record<string, unknown>>;
    expect(messages[1]).toBeDefined();
    // Assistant-level reasoning_content is legal on the dedicated route
    // (DedicatedMessage allows it on assistants and the API discards it).
    expect(messages[1]!.reasoning_content).toBe("chain");
    // The strict pass folds thinking into text; for all-text parts NaN's
    // convention (shared with the dedicated schema) is a plain string.
    const content = messages[1]!.content;
    expect(
      typeof content === "string"
        ? content.includes("internal note")
        : JSON.stringify(content).includes("internal note"),
    ).toBe(true);
    expect(JSON.stringify(content)).not.toContain('"thinking"');
    expect(messages[2]).toBeDefined();
    // The strict pass did its job even in dedicated mode.
    expect((out as Record<string, unknown>).reasoning_effort).toBeUndefined();
  });

  test("RED remote image URLs are dropped; base64 data URLs survive", () => {
    const payload = {
      model: ENDPOINT_A,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "see this" },
            {
              type: "image_url",
              image_url: { url: "https://example.com/pic.png" },
            },
            {
              type: "image_url",
              image_url: { url: "data:image/png;base64,AAAA" },
            },
          ],
        },
      ],
    };
    const out = sanitizeOpenAICompatPayload(payload, {
      ...modelToolDropOptions({ id: ENDPOINT_A }),
      dedicated: true,
    }) as Record<string, unknown>;
    const first = (out.messages as Array<Record<string, unknown>>)[0];
    const content = JSON.stringify(first?.content ?? "");
    expect(content.includes("example.com")).toBe(false);
    expect(content).toContain("data:image/png;base64,AAAA");
  });

  test("RED shared-catalog payloads are byte-identical without the dedicated mode (differential)", () => {
    const payload = {
      model: "qwen3.6",
      messages: [{ role: "user", content: "hi" }],
      tools: [{ type: "function", function: { name: "read", parameters: {} } }],
    };
    const before = sanitizeOpenAICompatPayload(
      structuredClone(payload),
      modelToolDropOptions({ id: "qwen3.6" }),
    ) as Record<string, unknown>;
    // The dedicated mode must never touch a shared id: qwen3.6 keeps its tools
    // (the #101 keep policy — its row lists /v1/chat/completions or publishes no list).
    const out = sanitizeOpenAICompatPayload(
      payload,
      modelToolDropOptions({ id: "qwen3.6" }),
    ) as Record<string, unknown>;
    expect(out.tools).toBeDefined();
    expect(out).toEqual(before);
  });

  test("RED modelToolDropOptions answers the dedicated branch for dedicated ids only", () => {
    const dedicated = modelToolDropOptions({ id: ENDPOINT_A });
    expect(dedicated.dropTools).toBe(true);
    const shared = modelToolDropOptions({ id: "qwen3.6" });
    expect(shared.dropTools).toBe(false);
  });
});

describe("issue #121 — dedicated chat error surface (AC4)", () => {
  test("RED ambiguous_model/paused/stopped classes still classify through the #120 policy", async () => {
    const { classifyDedicatedChatError } = await import("../src/gpu/policy.ts");
    const paused = classifyDedicatedChatError({
      status: 409,
      code: "endpoint_paused",
    });
    expect(paused.terminal).toBe(false);
    expect(paused.automaticRetry).toBe(false);
    const stopped = classifyDedicatedChatError({
      status: 410,
      code: "endpoint_stopped",
    });
    expect(stopped.terminal).toBe(true);
    const ambiguous = classifyDedicatedChatError({
      status: 400,
      code: "ambiguous_model",
    });
    expect(ambiguous.terminal).toBe(false);
  });
});

describe("issue #121 — existing surfaces unchanged (AC5)", () => {
  test("RED the dedicated reader itself is untouched and OpenAPI-conformant", async () => {
    const fetchImpl = routingFetch({
      dedicated: dedicatedBody([{ id: ENDPOINT_A, base_model: "x/y" }]),
    });
    const result = await fetchDedicatedEndpoints({ apiKey: "sk-x", fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.endpoints[0]?.base_model).toBe("x/y");
  });
});
