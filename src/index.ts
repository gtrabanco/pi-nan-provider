/**
 * @gtrabanco/pi-nan-provider — NaN Builders provider + native media tools for pi.
 *
 * What this extension registers:
 *
 *  1. Providers: every entry in PROVIDERS via the shared OpenAI-compatible
 *     factory. The generated fallback catalog is available immediately at
 *     startup; pi's Models runtime calls fetchModels (live /models ×
 *     generated catalog) on network refreshes, and filterModels prunes the
 *     models your key cannot actually use (tier detection). On pi versions
 *     without the native Provider overload, registration falls back to the
 *     legacy (name, config) form with the same baseline catalog.
 *
 *     The entrypoint is async: pi awaits extension factories (0.83 and
 *     0.84 alike), and the openai-completions streaming implementation is
 *     resolved dynamically — see provider-factory.ts for why.
 *
 *  2. Native media tools via pi.registerTool (issue #85): nan_tts, nan_stt,
 *     nan_embed, nan_rerank, nan_voices — the five tools ported from the
 *     community nan-mcp-server 1.5.0 after its upstream went unmaintained.
 *     Native registration works on every host this package loads on,
 *     including PI WEB, where MCP servers never connect. Images stay on
 *     the native ProviderImages surface (src/images.ts), usage on
 *     /nan-usage, models on the live catalog. Gate: NAN_MEDIA_MCP=0 or
 *     /nan-mcp disable hides all five.
 *
 *  3. Deferred `nan_feedback` tool (issue #119), always registered beside the
 *     media tools: the agent-facing route to the deterministic feedback flow
 *     (drafting + sending over POST /v1/feedback).
 *
 *  4. Deferred `nan_gpu_*` tools + /nan-gpu command + shell guard (issue
 *     #120): deterministic policy over the `nan gpu` CLI, human approval for
 *     spending, /nan-mcp gpu gate and /nan-settings nanGpuShell block.
 */

import type { ExtensionAPI, ProviderConfig } from "@earendil-works/pi-coding-agent";
import type { Provider } from "@earendil-works/pi-ai";
import { createNanCompatibleProvider, type OpenAICompatibleProviderConfig } from "./provider-factory.ts";
import { registerNanUsageCommand } from "./usage.ts";
import { installNanCore } from "./core-connection.ts";
import { configureProviderAttribution, resolveProviderAttributionEnabled } from "./nan-attribution.ts";
import { registerNanMcpCommand } from "./commands.ts";
import { nanRegisterDebugCommand } from "./debug-command.ts";
import { registerNanFeedbackCommand, registerNanSettingsCommand } from "./feedback-command.ts";
import { nanBaselineModels } from "./fetch-models.ts";
import { PROVIDERS } from "./providers.ts";
import { mediaToolsEnabled, registerDeciderHooks } from "pi-provider-core";

// The NaN env name is stable through the profile (`envPrefix: "NAN"`):
// kept as a literal so a module that loads before the profile install still reads it.
const NAN_API_KEY_ENV = "NAN_API_KEY";
import { nanFeedbackTool, nanMediaTools } from "./nan-tool-defs.ts";
import { createNodeNanGpuExec } from "./gpu/cli.ts";
import { registerNanGpuCommand } from "./gpu/command.ts";
import { gpuToolsEnabled } from "./gpu/gate.ts";
import { registerNanGpuShellGuard } from "./gpu/shell-guard.ts";
import { nanGpuTools } from "./gpu/tools.ts";

/**
 * Register a provider on any pi version: the native full-Provider overload
 * where supported, else the documented legacy (name, config) form with
 * env-var auth. The fallback loses stored-credential auth (env only) — a
 * documented limitation of the legacy path, never a silent auth invention.
 */
async function registerProviderCompat(pi: ExtensionAPI, config: OpenAICompatibleProviderConfig): Promise<void> {
	let native: Provider<"openai-completions"> | undefined;
	try {
		native = await createNanCompatibleProvider(config);
		pi.registerProvider(native);
		return;
	} catch (error) {
		console.warn(
			`[pi-nan-provider] native provider path failed (${error instanceof Error ? error.message : String(error)}); ` +
				"falling back to legacy config form (env-var auth only).",
		);
	}
	const legacy: ProviderConfig = {
		name: config.name,
		baseUrl: config.baseUrl,
		// Legacy config syntax: one env-var reference; first configured var wins.
		...(config.envVars.length > 0 ? { apiKey: `$${config.envVars[0]}` } : {}),
		api: "openai-completions",
		models: nanBaselineModels({ providerId: config.id, baseUrl: config.baseUrl }).map((model) => ({
			id: model.id,
			name: model.name,
			reasoning: model.reasoning,
			input: [...model.input],
			cost: { ...model.cost },
			contextWindow: model.contextWindow,
			maxTokens: model.maxTokens,
			...(model.compat ? { compat: { ...model.compat } } : {}),
			...(model.thinkingLevelMap ? { thinkingLevelMap: { ...model.thinkingLevelMap } } : {}),
		})),
	};
	pi.registerProvider(config.id, legacy);
}

// ── Native media tools (issue #85) ─────────────────────────────────────

/**
 * Register the five native media tools unless the gate disables the surface.
 * Registered unconditionally (no API-key requirement at load time): the key
 * is only needed when a tool calls the API, and nan_voices needs none at all
 * — the same contract nan-mcp-server 1.5.0 shipped. On hosts without
 * registerTool (older pi), a loud skip keeps the providers working.
 */
async function registerNativeMediaTools(pi: ExtensionAPI): Promise<number> {
	if (!(await mediaToolsEnabled())) return 0;
	if (typeof pi.registerTool !== "function") {
		console.warn(
			"[pi-nan-provider] pi lacks registerTool — native media tools skipped; upgrade pi for nan_tts/nan_stt/nan_embed/nan_rerank/nan_voices.",
		);
		return 0;
	}
	const tools = nanMediaTools();
	for (const tool of tools) {
		pi.registerTool(tool);
	}
	return tools.length;
}

/** Register the twelve deferred GPU tools when the GPU gate allows (issue #120). */
async function registerNativeGpuTools(pi: ExtensionAPI): Promise<number> {
	if (!(await gpuToolsEnabled())) return 0;
	if (typeof pi.registerTool !== "function") {
		console.warn("[pi-nan-provider] pi lacks registerTool — native GPU tools skipped; upgrade pi for nan_gpu_*.");
		return 0;
	}
	const tools = nanGpuTools();
	for (const tool of tools) {
		pi.registerTool(tool);
	}
	return tools.length;
}

/** Register the deferred feedback tool regardless of the media gate (issue #119). */
function registerFeedbackTool(pi: ExtensionAPI): number {
	if (typeof pi.registerTool !== "function") {
		console.warn(
			"[pi-nan-provider] pi lacks registerTool — nan_feedback tool skipped; upgrade pi for in-task feedback reporting.",
		);
		return 0;
	}
	pi.registerTool(nanFeedbackTool());
	return 1;
}

// ── Extension entrypoint ─────────────────────────────────────────────────

export default async function nanProviderExtension(pi: ExtensionAPI): Promise<void> {
	// Install the NaN profile + catalog seams before anything reads env or the
	// catalog: every core surface (factory, chain, sidecars, commands) resolves
	// through the active profile from here on. The vendor adapters re-ensure
	// idempotently when a test or consumer skips the pi entrypoint.
	installNanCore();
	// Attribution privacy gate: the header identifies this package, so it
	// follows `NAN_NO_ATTRIBUTION` and, on hosts that still have it (pi <= 1.6),
	// pi's install-telemetry setting. pi 1.7 removed telemetry entirely, so
	// there the header is sent unless the environment opts out — the same
	// choice pi makes for its own client identity. Evaluated fresh on every
	// read (model reads, /nan-usage fetch) so a mid-session change applies
	// without a restart.
	configureProviderAttribution(() => resolveProviderAttributionEnabled(pi.getSettings()));
	for (const config of PROVIDERS) {
		await registerProviderCompat(pi, config);
	}
	await registerNativeMediaTools(pi);
	await registerNativeGpuTools(pi);
	registerFeedbackTool(pi);
	// Core decider hooks (issue #139): tool_call prefilter + session_before_compact
	// decision, resolved from the catalog classifier (`nan/qwen4-35b-a3b-decide`)
	// and honouring the core `router.decider` / `router.policy` / `defaultModel` config.
	registerDeciderHooks(pi);
	registerNanGpuShellGuard(pi);
	if (typeof pi.registerCommand === "function") {
		registerNanMcpCommand(pi);
		registerNanUsageCommand(pi, { gpuExec: createNodeNanGpuExec() });
		nanRegisterDebugCommand(pi);
		registerNanFeedbackCommand(pi);
		registerNanSettingsCommand(pi);
		registerNanGpuCommand(pi);
	}
}

/** Exposed for tests: the env var this package uses for every NaN surface. */
export { NAN_API_KEY_ENV };

/**
 * The model-facts catalog (issue #47): a frozen, provenance-carrying record of
 * what each billed NaN model is. Plain data — no pi-ai Model objects and no
 * policy — so a consumer can plan context, caching and spend from it without
 * reading this package's internals.
 */
export {
	NAN_ENDPOINT_FACTS,
	NAN_FACT_SOURCES,
	NAN_MODEL_FACTS,
	NAN_MODEL_FACTS_META,
	type ModelFactsDeclaration,
	type NanBillingClass,
	type NanCacheMode,
	type NanEndpointFacts,
	type NanFactCell,
	type NanFactSource,
	type NanMaxTokensSemantics,
	type NanModelCostFact,
	type NanModelFacts,
	type NanModelFactsMeta,
	type NanThinkingBudget,
	type NanToolCalling,
	type NanTriState,
} from "./model-facts.ts";

/** Exposed for advanced consumers that want the typed provider factory directly. */
export { createOpenAICompatibleProvider, type OpenAICompatibleProviderConfig } from "pi-provider-core";
export { PROVIDERS, NAN_PROVIDER } from "./providers.ts";

/**
 * The programmatic media primitives (issue #107): the same POST and parse the
 * `nan_embed`/`nan_rerank` tools use, returning the gateway's typed payload
 * instead of a conversation summary. Plain exported code — a consumer that
 * imports it has already chosen to use it, so the media gate does not apply.
 */
export {
	nanEmbedRaw,
	nanRerankRaw,
	type NanEmbeddingRow,
	type NanEmbeddingVector,
	type NanEmbedParams,
	type NanEmbedRawResponse,
	type NanEncodingFormat,
	type NanRerankParams,
	type NanRerankRawResponse,
	type NanRerankRow,
	type NanTokenUsage,
} from "./nan-tools.ts";
