/**
 * `/nan-mcp` — slash command configuring this package's native tool surfaces:
 * media tools from issue #85 (`nan_tts`, `nan_stt`, `nan_embed`, `nan_rerank`,
 * `nan_voices`) and GPU tools from issue #120 (`nan_gpu_*`).
 *
 * Media toggle: persisted `mediaMcp` in <agentDir>/nan-provider.json, env
 * `NAN_MEDIA_MCP` wins. GPU toggle: persisted `gpuTools`, env `NAN_GPU_TOOLS`
 * (alias `NAN_GPU_MCP`) wins. Both apply on the next extension load or
 * /reload because pi has no unregisterTool.
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import {
	mediaMcpEnvExplicit,
	mediaToolsEnabled,
	mediaToolsSource,
	readBridgeState,
	stateFile,
	writeBridgeState,
} from "pi-provider-core";
import { NAN_GPU_MCP_ENV, NAN_GPU_TOOLS_ENV, gpuToolsEnabled, gpuToolsSource } from "./gpu/gate.ts";
import { NAN_GPU_TOOL_NAMES } from "./gpu/tools.ts";

const USAGE = "Usage: /nan-mcp [status] · /nan-mcp enable · /nan-mcp disable · /nan-mcp gpu [status|enable|disable]";

/** Names of the native media tools registered by this package. Single source of truth. */
export const NAN_MEDIA_TOOL_NAMES = ["nan_tts", "nan_stt", "nan_embed", "nan_rerank", "nan_voices"] as const;

function envOverrideLabel(): string {
	return `env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP ?? ""} (overrides persisted)`;
}

async function sourceLabel(): Promise<string> {
	const source = await mediaToolsSource();
	if (source === "env") return envOverrideLabel();
	if (source === "persisted") {
		return `persisted in <agentDir>/${stateFile()} (media tools: ${await readBridgeState("mediaMcp")})`;
	}
	return "default (media tools are enabled by default)";
}

function gpuEnvValue(): string | undefined {
	for (const key of [NAN_GPU_TOOLS_ENV, NAN_GPU_MCP_ENV]) {
		const raw = process.env[key];
		if (raw !== undefined && raw.trim() !== "") return `${key}=${raw}`;
	}
	return undefined;
}

async function gpuSourceLabel(): Promise<string> {
	const source = await gpuToolsSource();
	if (source === "env") return `env ${gpuEnvValue()} (overrides persisted)`;
	if (source === "persisted") {
		return `persisted in <agentDir>/${stateFile()} (gpu tools: ${await readBridgeState("gpuTools")})`;
	}
	return "default (gpu tools are enabled by default)";
}

function countActive(pi: ExtensionAPI, names: readonly string[]): number {
	try {
		const active = new Set(pi.getActiveTools());
		return names.filter((name) => active.has(name)).length;
	} catch {
		return names.length;
	}
}

async function statusMessage(pi: ExtensionAPI): Promise<string> {
	const enabled = await mediaToolsEnabled();
	const registered = countActive(pi, NAN_MEDIA_TOOL_NAMES);
	const gpuEnabled = await gpuToolsEnabled();
	const gpuRegistered = countActive(pi, NAN_GPU_TOOL_NAMES);
	return [
		`media tools: ${enabled ? "enabled" : "disabled"} — ${await sourceLabel()}.`,
		`  Tools: ${NAN_MEDIA_TOOL_NAMES.join(", ")}.`,
		`  Registered this session: ${registered} of ${NAN_MEDIA_TOOL_NAMES.length}${enabled ? "" : " (disabled — /nan-mcp enable applies on next load or /reload)"}.`,
		`gpu tools: ${gpuEnabled ? "enabled" : "disabled"} — ${await gpuSourceLabel()}.`,
		`  Tools: ${NAN_GPU_TOOL_NAMES.join(", ")}.`,
		`  Registered this session: ${gpuRegistered} of ${NAN_GPU_TOOL_NAMES.length}${gpuEnabled ? "" : " (disabled — /nan-mcp gpu enable applies on next load or /reload)"}.`,
		"Configure media with /nan-mcp enable|disable; GPU with /nan-mcp gpu enable|disable; both persist.",
	].join("\n");
}

async function gpuStatusMessage(pi: ExtensionAPI): Promise<string> {
	const enabled = await gpuToolsEnabled();
	const registered = countActive(pi, NAN_GPU_TOOL_NAMES);
	return [
		`gpu tools: ${enabled ? "enabled" : "disabled"} — ${await gpuSourceLabel()}.`,
		`  Tools: ${NAN_GPU_TOOL_NAMES.join(", ")}.`,
		`  Registered this session: ${registered} of ${NAN_GPU_TOOL_NAMES.length}${enabled ? "" : " (disabled — /nan-mcp gpu enable applies on next load or /reload)"}.`,
		"Configure with /nan-mcp gpu enable|disable; the toggle persists.",
	].join("\n");
}

export function registerNanMcpCommand(pi: ExtensionAPI): void {
	pi.registerCommand("nan-mcp", {
		description:
			"NaN native tools: media enable/disable/status and gpu enable/disable/status (nan_tts, nan_stt, nan_embed, nan_rerank, nan_voices, nan_gpu_*)",
		getArgumentCompletions: (argumentPrefix: string) => {
			const prefix = argumentPrefix.trim().toLowerCase();
			const items = [
				{ value: "enable", label: "enable", description: "Enable the media tools and persist it" },
				{ value: "disable", label: "disable", description: "Disable the media tools persistently" },
				{ value: "status", label: "status", description: "Show current media and GPU tools status" },
				{ value: "gpu status", label: "gpu status", description: "Show GPU tools gate state" },
				{ value: "gpu enable", label: "gpu enable", description: "Enable the GPU tools and persist it" },
				{ value: "gpu disable", label: "gpu disable", description: "Disable the GPU tools persistently" },
			];
			const filtered = items.filter((item) => item.value.startsWith(prefix));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const tokens = args.trim().split(/\s+/).filter(Boolean);
			const [rawSubcommand = "status", ...rest] = tokens;
			const subcommand = rawSubcommand.toLowerCase();

			if (subcommand === "status" && rest.length === 0) {
				ctx.ui.notify(await statusMessage(pi), "info");
				return;
			}

			if ((subcommand === "enable" || subcommand === "disable") && rest.length === 0) {
				const enabled = subcommand === "enable";
				await writeBridgeState("mediaMcp", enabled);
				ctx.ui.notify(
					enabled
						? `Enabled media tools, persisted in <agentDir>/${stateFile()}. Applies on next load or /reload${mediaMcpEnvExplicit() ? ` — overridden this session by env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP}` : ""}.`
						: `Disabled media tools, persisted in <agentDir>/${stateFile()}. They stay hidden${mediaMcpEnvExplicit() ? ` — env NAN_MEDIA_MCP=${process.env.NAN_MEDIA_MCP} also overrides` : " on next load or /reload"}.`,
					"info",
				);
				return;
			}

			if (subcommand === "gpu") {
				const gpuSub = (rest[0] ?? "status").toLowerCase();
				if (gpuSub === "status" && rest.length <= 1) {
					ctx.ui.notify(await gpuStatusMessage(pi), "info");
					return;
				}
				if ((gpuSub === "enable" || gpuSub === "disable") && rest.length === 1) {
					const enabled = gpuSub === "enable";
					await writeBridgeState("gpuTools", enabled);
					const envLabel = gpuEnvValue();
					ctx.ui.notify(
						enabled
							? `Enabled gpu tools, persisted in <agentDir>/${stateFile()}. Applies on next load or /reload${envLabel ? ` — overridden this session by env ${envLabel}` : ""}.`
							: `Disabled gpu tools, persisted in <agentDir>/${stateFile()}. They stay hidden${envLabel ? ` — env ${envLabel} also overrides` : " on next load or /reload"}.`,
						"info",
					);
					return;
				}
			}

			ctx.ui.notify(USAGE, "warning");
		},
	});
}
