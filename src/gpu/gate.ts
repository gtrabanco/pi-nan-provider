/**
 * GPU-tools gate (issue #120): `/nan-mcp gpu disable` persists `gpuTools` in
 * nan-provider.json; `NAN_GPU_TOOLS` (primary) or the legacy alias
 * `NAN_GPU_MCP` overrides it for one session; default is enabled. Hiding
 * applies on the next extension load or /reload, the same contract as media
 * tools.
 *
 * Credential requirement (owner decision 2026-12-21): the GPU plane is keyed
 * by `NAN_GPU_KEY` ONLY — `NAN_API_KEY` does not authorize GPU resources. An
 * absent variable disables the gate regardless of the toggle, so the twelve
 * `nan_gpu_*` tools never load without a GPU credential and `/nan-gpu`
 * reports unavailability.
 */

import {
  bridgeSource,
  readBridgeState,
  resolveBridgeEnabled,
  type BridgeSource,
} from "../nan-state.ts";
import { NAN_GPU_KEY_ENV, resolveGpuApiKey } from "../api-key.ts";

export const NAN_GPU_TOOLS_ENV = "NAN_GPU_TOOLS";
export const NAN_GPU_MCP_ENV = "NAN_GPU_MCP";

function envOverride(): { explicit: boolean; truthy: boolean } {
  for (const key of [NAN_GPU_TOOLS_ENV, NAN_GPU_MCP_ENV]) {
    const raw = process.env[key];
    if (raw !== undefined && raw.trim() !== "") {
      const value = raw.trim().toLowerCase();
      return {
        explicit: true,
        truthy: value === "1" || value === "true" || value === "on",
      };
    }
  }
  return { explicit: false, truthy: false };
}

export function gpuToolsEnabled(): boolean {
  if (!resolveGpuApiKey()) return false; // no NAN_GPU_KEY → GPU plane unavailable
  const env = envOverride();
  return resolveBridgeEnabled("gpuTools", env.explicit, env.truthy, true);
}

/**
 * Why the gate answered as it did: for /nan-mcp status and /nan-gpu — the
 * missing-credential reason wins over the toggle so the message tells the
 * truth about which layer blocked loading.
 */
export function gpuGateBlockReason(): string | undefined {
  if (!resolveGpuApiKey()) {
    return `${NAN_GPU_KEY_ENV} is not set — the GPU plane is unavailable (NAN_API_KEY does not authorize GPU resources); set it and reload.`;
  }
  if (!gpuToolsEnabled()) {
    const source = gpuToolsSource();
    return source === "env"
      ? "disabled by NAN_GPU_TOOLS/NAN_GPU_MCP for this session"
      : `disabled by /nan-mcp gpu (persisted gpuTools: ${readBridgeState("gpuTools")})`;
  }
  return undefined;
}

export function gpuToolsSource(): BridgeSource {
  return bridgeSource("gpuTools", envOverride().explicit);
}
