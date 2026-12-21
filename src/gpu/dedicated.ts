/**
 * REST transport for NaN Dedicated GPU endpoints (issue #120, S10/S11).
 *
 * `GET /dedicated/v1/models` lists only the account's active dedicated
 * endpoints (queued/starting/ready) using the personal NaN `sk-...` key or a
 * dedicated key. `/nan-usage` and `nan_gpu_status` share this reader so the
 * endpoint list works without the `nan` CLI; CLI-only balance/jobs stay in the
 * CLI wrapper.
 */

import {
  PROVIDER_ATTRIBUTION_HEADER,
  providerAttributionEnabled,
  providerAttributionHeaderValue,
} from "../attribution.ts";
import { resolveValidatedBaseUrl } from "../base-url.ts";

export const DEDICATED_MODELS_TIMEOUT_MS = 10_000;

export interface DedicatedEndpoint {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  base_model?: string;
}

export type DedicatedEndpointsResult =
  | { ok: true; endpoints: DedicatedEndpoint[] }
  | { ok: false; status?: number; detail?: string };

export interface FetchDedicatedEndpointsOptions {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  baseUrl?: string;
}

/** Derive `GET /dedicated/v1/models` from the validated inference base URL. */
export function dedicatedModelsUrl(
  baseUrl: string = resolveValidatedBaseUrl(),
): string {
  const url = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  return new URL("/dedicated/v1/models", url).toString();
}

function parseEndpoints(raw: unknown): DedicatedEndpoint[] | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const payload = raw as { object?: unknown; data?: unknown };
  if (payload.object !== "list" || !Array.isArray(payload.data))
    return undefined;
  const endpoints: DedicatedEndpoint[] = [];
  for (const entry of payload.data) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || row.id === "") continue;
    endpoints.push({
      id: row.id,
      ...(typeof row.object === "string" ? { object: row.object } : {}),
      ...(typeof row.created === "number" ? { created: row.created } : {}),
      ...(typeof row.owned_by === "string" ? { owned_by: row.owned_by } : {}),
      ...(typeof row.base_model === "string"
        ? { base_model: row.base_model }
        : {}),
    });
  }
  return endpoints;
}

/**
 * Read the dedicated endpoint list. Never throws: 401/403 (no active
 * subscription), empty lists and transport errors all come back as
 * structured results the caller can render or silently skip.
 */
export async function fetchDedicatedEndpoints(
  options: FetchDedicatedEndpointsOptions,
): Promise<DedicatedEndpointsResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const limit = options.timeoutMs ?? DEDICATED_MODELS_TIMEOUT_MS;
  const url = dedicatedModelsUrl(options.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), limit);
  const attribution = providerAttributionEnabled()
    ? providerAttributionHeaderValue()
    : undefined;
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        Accept: "application/json",
        ...(attribution ? { [PROVIDER_ATTRIBUTION_HEADER]: attribution } : {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail: string | undefined;
      try {
        const body = (await response.json()) as {
          error?: { message?: string; code?: string };
        };
        detail = body?.error?.code ?? body?.error?.message;
      } catch {
        // Non-JSON error page: status alone is enough.
      }
      return {
        ok: false,
        status: response.status,
        ...(detail ? { detail } : {}),
      };
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return {
        ok: false,
        detail: "unexpected non-JSON payload from /dedicated/v1/models",
      };
    }
    const endpoints = parseEndpoints(body);
    if (!endpoints)
      return {
        ok: false,
        detail: "unexpected payload from /dedicated/v1/models",
      };
    return { ok: true, endpoints };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}
