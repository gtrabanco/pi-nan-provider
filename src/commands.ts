/**
 * `/nan-mcp` — slash command configuring this package's native media tools
 * (issue #85): nan_tts, nan_stt, nan_embed, nan_rerank, nan_voices.
 *
 * The persisted toggle (mediaMcp in <agentDir>/nan-provider.json) and the
 * NAN_MEDIA_MCP env override now gate the NATIVE tools — the same surface
 * the toggle gated when it managed the retired nan-mcp-server bridge.
 *
 * Native behavior:
 * - `disable` persists the toggle; the tools hide on the next extension load
 *   (pi has no unregisterTool, so a same-session hide is not possible — the
 *   same "applies on next load/reload" contract the old persisted toggle had).
 * - `enable` persists the toggle; tools appear on the next extension load.
 * - `status` reports the gate state, its source and the registered tools.
 * - Explicit env var (NAN_MEDIA_MCP) overrides the persisted toggle.
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { mediaToolsEnabled, mediaToolsSource } from "./media-gate.ts";
import { mediaMcpEnvExplicit } from "./api-key.ts";
import { NAN_STATE_FILE, readBridgeState, writeBridgeState } from "./nan-state.ts";

const USAGE =
	"Usage: /nan-mcp [status] · /nan-mcp enable · /nan-mcp disable";

/** Names of the native media tools registered by this package. Single source of truth. */
export const NAN_MEDIA_TOOL_NAMES = ["nan_tts", "nan_stt", "nan_embed", "nan_rerank", "nan_voices"] as const;

function envOverrideLabel(): string {
	return `env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP ?? ""} (overrides persisted)`;
}

function sourceLabel(): string {
	const source = mediaToolsSource();
	if (source === "env") return envOverrideLabel();
	if (source === "persisted") {
		return `persisted in <agentDir>/${NAN_STATE_FILE} (media tools: ${readBridgeState("mediaMcp")})`;
	}
	return "default (media tools are enabled by default)";
}

function statusMessage(pi: ExtensionAPI): string {
	const enabled = mediaToolsEnabled();
	const registered = (() => {
		try {
			const active = new Set(pi.getActiveTools());
			return NAN_MEDIA_TOOL_NAMES.filter((name) => active.has(name)).length;
		} catch {
			return NAN_MEDIA_TOOL_NAMES.length;
		}
	})();
	return [
		`media tools: ${enabled ? "enabled" : "disabled"} — ${sourceLabel()}.`,
		`  Tools: ${NAN_MEDIA_TOOL_NAMES.join(", ")}.`,
		`  Registered this session: ${registered} of ${NAN_MEDIA_TOOL_NAMES.length}${enabled ? "" : " (disabled — /nan-mcp enable applies on next load or /reload)"}.`,
		"Configure with /nan-mcp enable|disable; the toggle persists.",
	].join("\n");
}

export function registerNanMcpCommand(pi: ExtensionAPI): void {
	pi.registerCommand("nan-mcp", {
		description: "NaN media tools: enable/disable/status (nan_tts, nan_stt, nan_embed, nan_rerank, nan_voices)",
		getArgumentCompletions: (argumentPrefix: string) => {
			const prefix = argumentPrefix.trim().toLowerCase();
			const items = [
				{ value: "enable", label: "enable", description: "Enable the media tools and persist it" },
				{ value: "disable", label: "disable", description: "Disable the media tools persistently" },
				{ value: "status", label: "status", description: "Show current media tools status" },
			];
			const filtered = items.filter((item) => item.value.startsWith(prefix));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const tokens = args.trim().split(/\s+/).filter(Boolean);
			const [rawSubcommand = "status", ...rest] = tokens;
			const subcommand = rawSubcommand.toLowerCase();

			if (subcommand === "status" && rest.length === 0) {
				ctx.ui.notify(statusMessage(pi), "info");
				return;
			}

			if ((subcommand === "enable" || subcommand === "disable") && rest.length === 0) {
				const enabled = subcommand === "enable";
				writeBridgeState("mediaMcp", enabled);
				ctx.ui.notify(
					enabled
						? `Enabled media tools, persisted in <agentDir>/${NAN_STATE_FILE}. Applies on next load or /reload${mediaMcpEnvExplicit() ? ` — overridden this session by env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP}` : ""}.`
						: `Disabled media tools, persisted in <agentDir>/${NAN_STATE_FILE}. They stay hidden${mediaMcpEnvExplicit() ? ` — env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP} also overrides` : " on next load or /reload"}.`,
					"info",
				);
				return;
			}

			ctx.ui.notify(USAGE, "warning");
		},
	});
}
