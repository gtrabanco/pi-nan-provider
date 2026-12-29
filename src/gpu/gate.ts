/**
 * GPU-tools gate (issue #120): `/nan-mcp gpu disable` persists `gpuTools` in
 * nan-provider.json; `NAN_GPU_TOOLS` (primary) or the legacy alias
 * `NAN_GPU_MCP` overrides it for one session; default is enabled. Hiding
 * applies on the next extension load or /reload, the same contract as media
 * tools.
 *
 * Credential note (corrected 2026-12-21): the GPU plane uses the SAME
 * personal NaN key the package already resolves — NaN support confirmed
 * `NAN_API_KEY` works for GPU resources, so there is no separate GPU
 * credential and the gate is the #120 toggle alone. The D-120-17
 * NAN_GPU_KEY requirement is superseded.
 */

import { bridgeSource, readBridgeState, resolveBridgeEnabled, type BridgeSource } from "pi-provider-core";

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

export async function gpuToolsEnabled(): Promise<boolean> {
	const env = envOverride();
	return resolveBridgeEnabled("gpuTools", env.explicit, env.truthy, true);
}

/**
 * Why the gate answered as it did: for /nan-mcp status and /nan-gpu — the
 * message names the layer that blocked loading (the #120 toggle; there is no
 * credential layer since the 2026-12-21 correction).
 */
export async function gpuGateBlockReason(): Promise<string | undefined> {
	if (!(await gpuToolsEnabled())) {
		const source = await gpuToolsSource();
		return source === "env"
			? "disabled by NAN_GPU_TOOLS/NAN_GPU_MCP for this session"
			: `disabled by /nan-mcp gpu (persisted gpuTools: ${await readBridgeState("gpuTools")})`;
	}
	return undefined;
}

export async function gpuToolsSource(): Promise<BridgeSource> {
	return bridgeSource("gpuTools", envOverride().explicit);
}
