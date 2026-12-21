/**
 * GPU-tools gate (issue #120): `/nan-mcp gpu disable` persists `gpuTools` in
 * nan-provider.json; `NAN_GPU_TOOLS` (primary) or the legacy alias
 * `NAN_GPU_MCP` overrides it for one session; default is enabled. Hiding
 * applies on the next extension load or /reload, the same contract as media
 * tools.
 */

import {
  bridgeSource,
  readBridgeState,
  resolveBridgeEnabled,
  type BridgeSource,
} from "../nan-state.ts";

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
  const env = envOverride();
  return resolveBridgeEnabled("gpuTools", env.explicit, env.truthy, true);
}

export function gpuToolsSource(): BridgeSource {
  return bridgeSource("gpuTools", envOverride().explicit);
}
