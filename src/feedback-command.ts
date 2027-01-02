/**
 * `/nan-feedback` and `/nan-settings` commands (issue #119).
 *
 * `/nan-feedback` is the deterministic human-facing wrapper around
 * `src/feedback-flow.ts`: `--yes` sends directly, `--no` prints only the
 * draft, no flag confirms first, and a missing free argument prompts with
 * `ctx.ui.input`. `/nan-settings` persists `feedbackModel` in
 * `<agentDir>/nan-provider.json` (default `qwen4-35b-a3b`, any catalog id, or
 * `inherit` for the session model).
 */

import { join } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { resolveProviderApiKeyFromRegistry as resolveNanApiKeyFromRegistry } from "pi-provider-core";
import { NAN_FEEDBACK_FILE } from "./nan-feedback.ts";
import {
	FEEDBACK_USAGE_LINE,
	checkFeedbackSendLimit,
	isCatalogFeedbackModelId,
	parseFeedbackCommandArgs,
	prepareFeedbackDraft,
	sendPreparedFeedback,
	type FeedbackCompleteFn,
	type FeedbackModelLike,
	type FeedbackModelRegistryLike,
} from "./feedback-flow.ts";
import { ADMISSION_MODES, DEFAULT_ADMISSION_MODE, stateFile, type AdmissionMode } from "pi-provider-core";
// Stable NaN env name (profile envPrefix "NAN"); literal so module load needs no profile.
const NAN_ADMISSION_MODE_ENV = "NAN_ADMISSION_MODE";
import {
	PROFILE_CONFIG_FILE,
	FEEDBACK_MODEL_INHERIT,
	loadProfileConfig,
	readAdmissionModeSetting,
	readFeedbackModelSetting,
	readGpuShellBlocked,
	readState,
	resolveRouterConfig,
	writeAdmissionModeSetting,
	writeGpuShellBlocked,
	writeFeedbackModelSetting,
} from "pi-provider-core";

export interface NanFeedbackCommandDeps {
	agentDir?: string;
	now?: () => Date;
	fetchFeedback?: typeof fetch;
	feedbackFile?: string;
	complete?: FeedbackCompleteFn;
	modelRegistry?: FeedbackModelRegistryLike;
	sessionModel?: FeedbackModelLike | undefined;
	resolveApiKey?: (ctx: ExtensionCommandContext) => Promise<string | undefined>;
	sleep?: (ms: number) => Promise<void>;
	feedbackModelSetting?: string;
}

export function registerNanFeedbackCommand(pi: ExtensionAPI, deps: NanFeedbackCommandDeps = {}): void {
	pi.registerCommand("nan-feedback", {
		description:
			"Draft and optionally send an anonymous POST /v1/feedback report from local debug evidence (--yes sends, --no prints only, no flag asks)",
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const parsed = parseFeedbackCommandArgs(args);
			if (!parsed.ok) {
				ctx.ui.notify(parsed.error, "warning");
				return;
			}
			const mode = parsed.args.mode;
			let description = parsed.args.description;
			if (description === undefined) {
				const answer = await ctx.ui.input(
					"What should the feedback report?",
					"Describe the broken call, model answer or docs gap (never include secrets or prompt content)",
				);
				if (answer === undefined || answer.trim() === "") {
					ctx.ui.notify("Feedback cancelled: nothing sent.", "info");
					return;
				}
				description = answer.trim();
			}

			const agentDir = deps.agentDir ?? getAgentDir();
			const now = deps.now?.() ?? new Date();
			const reporter = "agent" as const;
			const feedbackFile = deps.feedbackFile ?? join(agentDir, NAN_FEEDBACK_FILE);

			if (mode !== "no") {
				const check = checkFeedbackSendLimit({ feedbackFile, reporter, now });
				if (!check.allowed) {
					ctx.ui.notify(check.message ?? "Feedback NOT sent: local send limit reached.", "warning");
					return;
				}
			}

			const modelRegistry =
				deps.modelRegistry ?? (ctx.modelRegistry as unknown as FeedbackModelRegistryLike | undefined);
			const sessionModel = deps.sessionModel ?? (ctx.model as unknown as FeedbackModelLike | undefined);
			const prepared = await prepareFeedbackDraft({
				agentDir,
				now,
				description,
				reporter,
				modelRegistry,
				sessionModel,
				...(deps.complete ? { complete: deps.complete } : {}),
				...(deps.feedbackModelSetting !== undefined ? { feedbackModelSetting: deps.feedbackModelSetting } : {}),
			});
			if (!prepared.ok) {
				ctx.ui.notify(prepared.message, "warning");
				return;
			}

			if (mode === "no") {
				ctx.ui.notify(`Feedback draft (not sent — --no):\n${prepared.draft.summary}`, "info");
				return;
			}
			if (mode === "ask") {
				ctx.ui.notify(`Feedback draft (not sent yet) — confirm to POST it to NaN:\n${prepared.draft.summary}`, "info");
				const confirmed = await ctx.ui.confirm("Send this feedback to NaN?", prepared.draft.summary);
				if (!confirmed) {
					ctx.ui.notify("Feedback cancelled: nothing sent.", "info");
					return;
				}
			} else {
				ctx.ui.notify(`Feedback draft (sending — --yes):\n${prepared.draft.summary}`, "info");
			}

			const apiKey = await (deps.resolveApiKey
				? deps.resolveApiKey(ctx)
				: resolveNanApiKeyFromRegistry(
						ctx.modelRegistry as { getApiKeyForProvider(provider: string): Promise<string | undefined> } | undefined,
					));
			if (!apiKey) {
				ctx.ui.notify(
					'Feedback NOT sent: needs a NaN API key (pi\'s stored credential for "nan" or NAN_API_KEY). Nothing was sent.',
					"warning",
				);
				return;
			}

			const sent = await sendPreparedFeedback({
				prepared,
				apiKey,
				feedbackFile,
				now,
				...(deps.fetchFeedback ? { fetchFeedback: deps.fetchFeedback } : {}),
				...(deps.sleep ? { sleep: deps.sleep } : {}),
			});
			ctx.ui.notify(sent.formatted, sent.result.ok ? "info" : "warning");
		},
	});
}

const SETTINGS_USAGE =
	"Usage: /nan-settings [status] · /nan-settings feedbackModel <catalog-id|inherit> · /nan-settings admission <off|shadow|enforce> · /nan-settings nanGpuShell <block|allow|status>";

async function effectiveAdmissionMode(): Promise<{ mode: string; source: "env" | "persisted" | "default" }> {
	const envRaw = process.env[NAN_ADMISSION_MODE_ENV]?.trim();
	if (envRaw) return { mode: envRaw.toLowerCase(), source: "env" };
	const persisted = await readAdmissionModeSetting();
	if (persisted !== undefined) return { mode: persisted.toLowerCase(), source: "persisted" };
	return { mode: DEFAULT_ADMISSION_MODE, source: "default" };
}

export interface NanSettingsCommandOptions {
	/** Workspace the core config search starts from; defaults to the process cwd. */
	workspaceRoot?: string;
	/** Injectable pi agent dir (tests); defaults to the host's agent dir. */
	agentDir?: string;
}

async function settingsStatusMessage(options: NanSettingsCommandOptions): Promise<string> {
	const value = await readFeedbackModelSetting();
	const persisted = (await readState()).feedbackModel;
	const source = typeof persisted === "string" && persisted.trim() !== "" ? "persisted" : "default";
	const admission = await effectiveAdmissionMode();
	const shellBlocked = await readGpuShellBlocked();
	const agentDir = options.agentDir ?? getAgentDir();
	// The core owns `pi-nan-config.json` (issue #139): its loader resolves the
	// effective decider provider/model, router policy and `defaultModel` so the
	// settings surface reports the same vocabulary the docs describe.
	const loadedConfig = loadProfileConfig(options.workspaceRoot ?? process.cwd(), agentDir);
	const router = resolveRouterConfig(loadedConfig.config);
	const defaultModel = loadedConfig.config?.defaultModel ?? "auto";
	const decider = router.deciderModel
		? `${router.deciderProvider}/${router.deciderModel}`
		: router.deciderProvider === "auto"
			? "auto (any available classifier, NaN's when configured)"
			: router.deciderProvider;
	const configSource = loadedConfig.path ?? `${PROFILE_CONFIG_FILE()} (defaults; file not found)`;
	return [
		"NaN provider settings:",
		`  feedbackModel: ${value} (${source})${value === FEEDBACK_MODEL_INHERIT ? " — uses the session model" : ""}`,
		`  admission: ${admission.mode} (${admission.source}) — off | shadow | enforce`,
		`  nanGpuShell: ${shellBlocked === true ? "blocked" : "allowed"} (${shellBlocked === undefined ? "default" : "persisted"}) — block | allow`,
		`  decider: ${decider} (router policy ${router.policy}, defaultModel ${defaultModel}) — config file ${configSource}`,
		`  ${SETTINGS_USAGE}`,
	].join("\n");
}

export function registerNanSettingsCommand(pi: ExtensionAPI, options: NanSettingsCommandOptions = {}): void {
	pi.registerCommand("nan-settings", {
		description: "NaN provider settings persisted in nan-provider.json (feedbackModel, admission, nanGpuShell)",
		getArgumentCompletions: (argumentPrefix: string) => {
			const prefix = argumentPrefix.trim().toLowerCase();
			const items = [
				{ value: "status", label: "status", description: "Show the effective settings" },
				{ value: "feedbackModel", label: "feedbackModel", description: "Show or set the feedback drafting model" },
				{
					value: "feedbackModel inherit",
					label: "feedbackModel inherit",
					description: "Use the session's current model",
				},
				{ value: "admission", label: "admission", description: "Show or set the admission mode" },
				{ value: "admission off", label: "admission off", description: "Disable the admission layer" },
				{
					value: "admission shadow",
					label: "admission shadow",
					description: "Record admission window evidence without waiting",
				},
				{ value: "admission enforce", label: "admission enforce", description: "Wait in the bounded admission queue" },
				{ value: "nanGpuShell", label: "nanGpuShell", description: "Show or set the direct `nan gpu` shell block" },
				{
					value: "nanGpuShell block",
					label: "nanGpuShell block",
					description: "Block shell tools from invoking `nan gpu`",
				},
				{
					value: "nanGpuShell allow",
					label: "nanGpuShell allow",
					description: "Allow shell tools to invoke `nan gpu` again",
				},
			];
			const filtered = items.filter((item) => item.value.startsWith(prefix));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args: string, ctx: ExtensionCommandContext) => {
			const tokens = args.trim().split(/\s+/).filter(Boolean);
			if (tokens.length === 0 || tokens[0] === "status" || tokens[0] === "show" || tokens[0] === "help") {
				ctx.ui.notify(await settingsStatusMessage(options), "info");
				return;
			}
			if (tokens[0] === "admission") {
				if (tokens.length === 1) {
					ctx.ui.notify(await settingsStatusMessage(options), "info");
					return;
				}
				if (tokens.length > 2) {
					ctx.ui.notify(SETTINGS_USAGE, "warning");
					return;
				}
				const requested = tokens[1]!.toLowerCase();
				if (!(ADMISSION_MODES as readonly string[]).includes(requested)) {
					ctx.ui.notify(
						`Invalid admission mode "${tokens[1]}" — use off, shadow or enforce. ${SETTINGS_USAGE}`,
						"warning",
					);
					return;
				}
				await writeAdmissionModeSetting(requested as AdmissionMode);
				ctx.ui.notify(
					`admission set to "${requested}" and persisted in <agentDir>/${stateFile()}.${process.env[NAN_ADMISSION_MODE_ENV]?.trim() ? ` Env ${NAN_ADMISSION_MODE_ENV}=${process.env[NAN_ADMISSION_MODE_ENV]} overrides it this session.` : ""}`,
					"info",
				);
				return;
			}
			if (tokens[0] === "nanGpuShell") {
				if (tokens.length === 1 || (tokens.length === 2 && tokens[1]!.toLowerCase() === "status")) {
					ctx.ui.notify(await settingsStatusMessage(options), "info");
					return;
				}
				if (tokens.length > 2) {
					ctx.ui.notify(SETTINGS_USAGE, "warning");
					return;
				}
				const raw = tokens[1]!.toLowerCase();
				const blocked = raw === "block" || raw === "on" || raw === "true" || raw === "blocked";
				const allowed = raw === "allow" || raw === "off" || raw === "false" || raw === "allowed";
				if (!blocked && !allowed) {
					ctx.ui.notify(
						`Invalid nanGpuShell value "${tokens[1]}" — use block, allow or status. ${SETTINGS_USAGE}`,
						"warning",
					);
					return;
				}
				await writeGpuShellBlocked(blocked);
				ctx.ui.notify(
					blocked
						? `nanGpuShell set to blocked and persisted in <agentDir>/${stateFile()}. Shell \`nan gpu\` invocations are rejected while blocked.`
						: `nanGpuShell set to allowed and persisted in <agentDir>/${stateFile()}.`,
					"info",
				);
				return;
			}
			if (tokens[0] !== "feedbackModel") {
				ctx.ui.notify(SETTINGS_USAGE, "warning");
				return;
			}
			if (tokens.length === 1) {
				ctx.ui.notify(await settingsStatusMessage(options), "info");
				return;
			}
			if (tokens.length > 2) {
				ctx.ui.notify(SETTINGS_USAGE, "warning");
				return;
			}
			const value = tokens[1]!;
			if (value !== FEEDBACK_MODEL_INHERIT && !isCatalogFeedbackModelId(value)) {
				ctx.ui.notify(
					`Invalid feedbackModel "${value}" — use "inherit" or a NaN catalog id. ${SETTINGS_USAGE}`,
					"warning",
				);
				return;
			}
			await writeFeedbackModelSetting(value);
			ctx.ui.notify(
				`feedbackModel set to "${value}" and persisted in <agentDir>/${stateFile()}.${value === FEEDBACK_MODEL_INHERIT ? " Drafts will use the session's model." : ""}`,
				"info",
			);
		},
	});
}

export { FEEDBACK_USAGE_LINE };
