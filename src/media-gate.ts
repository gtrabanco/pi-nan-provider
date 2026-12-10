/**
 * Media-surface gate — NAN_MEDIA_MCP env + persisted toggle, now gating the
 * NATIVE media tools (issue #85; the same env/toggle previously gated the
 * retired nan-mcp-server bridge). Read live on every check so a
 * mid-session env change applies without a restart.
 */
import { mediaMcpEnvExplicit, mediaMcpEnvTruthy } from "./api-key.ts";
import { bridgeSource, resolveBridgeEnabled, type BridgeSource } from "./nan-state.ts";

/** Whether the media surface is enabled by gate (env → persisted → default on). */
export function mediaToolsEnabled(): boolean {
	return resolveBridgeEnabled("mediaMcp", mediaMcpEnvExplicit(), mediaMcpEnvTruthy(), true);
}

/** Source of the effective media enablement. */
export function mediaToolsSource(): BridgeSource {
	return bridgeSource("mediaMcp", mediaMcpEnvExplicit());
}
