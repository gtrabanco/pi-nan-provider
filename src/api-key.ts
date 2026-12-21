/**
 * Shared NaN credential resolution — provider, media tools, usage, debug.
 *
 * Strategy: pi's stored credential (auth.json) wins → env var fallback.
 * Never logs or embeds the key beyond the Authorization header.
 */

import { readStoredCredential } from "@earendil-works/pi-coding-agent";

/**
 * Resolve the NaN API key through pi's stored credential (auth.json).
 * Reads synchronously via `readStoredCredential("nan")` — the factory-time
 * ExtensionAPI has NO modelRegistry (verified pi 0.99.1); stored credentials
 * must be resolved at load time through the coding-agent API.
 *
 * Guards the credential shape: only accepts `{ type: "api_key", key: "sk-..." }`
 * with a non-empty string key. Wraps in try/catch → undefined on any error.
 *
 * Precedence: this function is the **stored-credential** layer; callers compose
 * it with the env var fallback to achieve stored → env order.
 */
export function resolveStoredNanApiKey(): string | undefined {
  try {
    const credential = readStoredCredential(NAN_PROVIDER_ID);
    if (
      credential != null &&
      typeof credential === "object" &&
      "type" in credential &&
      credential.type === "api_key" &&
      "key" in credential &&
      typeof credential.key === "string" &&
      credential.key.length > 0
    ) {
      return credential.key;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** Media-surface kill-switch env var (shared semantics with the old bridge). */
export const NAN_MEDIA_MCP_ENV = "NAN_MEDIA_MCP";
/** The NaN API key env var used everywhere. */
export const NAN_API_KEY_ENV = "NAN_API_KEY";
/**
 * The Dedicated GPU credential env var (owner decision 2026-12-21): the GPU
 * plane (tools, /nan-gpu, the dedicated endpoint list for status/usage/model
 * surfacing) is keyed by `NAN_GPU_KEY` ONLY — `NAN_API_KEY` does not
 * authorize GPU resources, so there is no fallback chain. Nothing GPU loads
 * without it (tools skip registration; /nan-gpu reports unavailability).
 */
export const NAN_GPU_KEY_ENV = "NAN_GPU_KEY";
/** NaN provider id used for stored-credential lookup. */
const NAN_PROVIDER_ID = "nan";

/**
 * Resolve the NaN API key: pi's registry first (covers stored auth.json),
 * then env fallback. `registryKey` is the result of an attempted registry
 * lookup (already caught and converted to string | undefined by the caller).
 */
export function resolveNanApiKey(
  registryKey: string | undefined,
): string | undefined {
  if (registryKey) return registryKey;
  return process.env[NAN_API_KEY_ENV] || undefined;
}

/**
 * Attempt to resolve the API key through pi's model registry.
 * Catches any error and returns undefined so the caller can fall back to env.
 */
export async function tryResolveNanApiKeyViaRegistry(
  modelRegistry:
    | { getApiKeyForProvider?(provider: string): Promise<string | undefined> }
    | undefined,
): Promise<string | undefined> {
  try {
    if (typeof modelRegistry?.getApiKeyForProvider !== "function")
      return undefined;
    return await modelRegistry.getApiKeyForProvider(NAN_PROVIDER_ID);
  } catch {
    // Registry unavailable — caller falls back to env.
    return undefined;
  }
}

/** Full NaN key resolution for a host context: registry → stored credential → env. */
export async function resolveNanApiKeyFromRegistry(
  modelRegistry:
    | { getApiKeyForProvider?(provider: string): Promise<string | undefined> }
    | undefined,
): Promise<string | undefined> {
  const registryKey = await tryResolveNanApiKeyViaRegistry(modelRegistry);
  return (
    registryKey ??
    resolveStoredNanApiKey() ??
    (process.env[NAN_API_KEY_ENV] || undefined)
  );
}

/**
 * Resolve the Dedicated GPU key: `NAN_GPU_KEY` only (owner decision
 * 2026-12-21). There is deliberately NO fallback to `NAN_API_KEY` or to a
 * stored pi credential — GPU resources are authorized by the dedicated GPU
 * key, so an absent variable means the GPU plane is unavailable.
 */
export function resolveGpuApiKey(): string | undefined {
  return process.env[NAN_GPU_KEY_ENV] || undefined;
}

/** Whether NAN_MEDIA_MCP is explicitly set (any value). */
export function mediaMcpEnvExplicit(): boolean {
  const value = process.env[NAN_MEDIA_MCP_ENV];
  return value !== undefined && value.trim() !== "";
}

/** Whether NAN_MEDIA_MCP is explicitly set and truthy. */
export function mediaMcpEnvTruthy(): boolean {
  const value = process.env[NAN_MEDIA_MCP_ENV]?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "on";
}
