/**
 * Persisted toggles for this package's runtime surfaces, stored in pi's agent
 * dir (e.g. ~/.pi/agent/nan-provider.json) so `/nan-mcp` and threshold changes
 * survive across sessions.
 *
 * Media resolution order:
 *   1. Explicit NAN_MEDIA_MCP env var (any value, including 0 — one-session override).
 *   2. Persisted toggle written by /nan-mcp.
 *   3. Default: enabled.
 *
 * Reasoning-only breaker threshold (issue #73) resolves with the same
 * precedence: explicit `NAN_REASONING_BREAKER_THRESHOLD` env var → persisted
 * `reasoningBreakerThreshold` → default passed by the caller (2).
 *
 * Feedback drafting model (issue #119) is persisted as `feedbackModel`:
 * `inherit` (session model) or a NaN catalog id; unset means the unlimited
 * `qwen4-35b-a3b` default.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

/** Persisted-toggle state file inside pi's agent dir. */
export const NAN_STATE_FILE = "nan-provider.json";

/** Default feedback-drafting model: unlimited on NaN (issue #119). */
export const DEFAULT_FEEDBACK_MODEL = "qwen4-35b-a3b";
/** Setting value meaning "use the session's current model". */
export const FEEDBACK_MODEL_INHERIT = "inherit";

export interface NanProviderState {
	/** Persisted enablement of the native media tools. */
	mediaMcp?: boolean;
	/** Persisted reasoning-only breaker threshold (issue #73); 0 disables it. */
	reasoningBreakerThreshold?: number;
	/** Persisted feedback drafting model: a catalog id or "inherit" (issue #119). */
	feedbackModel?: string;
	/** Persisted admission mode (issue #123): off, shadow or enforce. */
	admissionMode?: string;
	/** Persisted enablement of the native GPU tools (issue #120). */
	gpuTools?: boolean;
	/** Persisted block of direct `nan gpu` shell invocations (issue #120). */
	nanGpuShellBlocked?: boolean;
}

export type BridgeKey = keyof NanProviderState;

export type BridgeSource = "env" | "persisted" | "default";

function stateFilePath(): string {
	return join(getAgentDir(), NAN_STATE_FILE);
}

/**
 * Read the persisted state. Never throws: a missing or corrupted file yields
 * an empty state (defaults apply).
 */
export function readState(): NanProviderState {
	try {
		const parsed = JSON.parse(readFileSync(stateFilePath(), "utf8")) as NanProviderState;
		return typeof parsed === "object" && parsed !== null ? parsed : {};
	} catch {
		return {};
	}
}

/** Persist a patch over the current state. Creates the agent dir if needed.
 *
 * The write is crash-consistent (issue #91): the merged document lands in a
 * temp file in the same directory and is then renamed over the live path —
 * `renameSync` is atomic on the same filesystem, so a crash mid-write tears
 * the temp file, never `nan-provider.json` (whose fail-open `readState`
 * would otherwise re-enable tools the user disabled). The read-merge and
 * the fail-open read are untouched.
 */
export function writeState(patch: Partial<NanProviderState>): void {
	const path = stateFilePath();
	mkdirSync(join(path, ".."), { recursive: true });
	const merged = `${JSON.stringify({ ...readState(), ...patch }, null, "\t")}\n`;
	const temp = `${path}.${process.pid}.tmp`;
	writeFileSync(temp, merged);
	renameSync(temp, path);
}

/** Persisted value for the media surface; `undefined` = not persisted (default applies). */
export function readBridgeState(bridge: BridgeKey): boolean | undefined {
	const value = readState()[bridge];
	return typeof value === "boolean" ? value : undefined;
}

export function writeBridgeState(bridge: BridgeKey, enabled: boolean): void {
	writeState({ [bridge]: enabled });
}

/** Where the effective value comes from (for /nan-mcp status). */
export function bridgeSource(bridge: BridgeKey, envExplicit: boolean): BridgeSource {
	if (envExplicit) return "env";
	return readBridgeState(bridge) !== undefined ? "persisted" : "default";
}

/** Effective value: explicit env → persisted → default. */
export function resolveBridgeEnabled(
	bridge: BridgeKey,
	envExplicit: boolean,
	envTruthy: boolean,
	defaultValue: boolean,
): boolean {
	if (envExplicit) return envTruthy;
	return readBridgeState(bridge) ?? defaultValue;
}

/** Env var making the reasoning-only circuit-breaker threshold tunable (issue #73). */
export const NAN_REASONING_BREAKER_THRESHOLD_ENV = "NAN_REASONING_BREAKER_THRESHOLD";

/**
 * Parse one threshold token: `0`/`off` disables the breaker, a positive integer
 * sets the consecutive-cut trip point. Anything else is invalid (`undefined`).
 */
function parseReasoningBreakerThresholdToken(raw: unknown): number | undefined {
	if (typeof raw === "number") {
		return Number.isSafeInteger(raw) && raw >= 0 ? raw : undefined;
	}
	if (typeof raw !== "string") return undefined;
	const value = raw.trim();
	if (value === "") return undefined;
	if (/^off$/i.test(value)) return 0;
	if (!/^\d+$/.test(value)) return undefined;
	const parsed = Number(value);
	return Number.isSafeInteger(parsed) ? parsed : undefined;
}

/**
 * Resolve the reasoning-only breaker threshold for one provider build.
 * Precedence: explicit env → persisted `reasoningBreakerThreshold` → default.
 * An explicitly set but invalid env value falls back to `defaultThreshold`
 * (never to persisted state); a blank/absent env falls through to persisted.
 */
export function resolveReasoningBreakerThreshold(
	defaultThreshold: number,
	env: Record<string, string | undefined> = process.env,
): number {
	const envRaw = env[NAN_REASONING_BREAKER_THRESHOLD_ENV];
	if (typeof envRaw === "string" && envRaw.trim() !== "") {
		return parseReasoningBreakerThresholdToken(envRaw) ?? defaultThreshold;
	}
	const persisted = parseReasoningBreakerThresholdToken(readState().reasoningBreakerThreshold);
	return persisted ?? defaultThreshold;
}

/** Persisted feedback model setting; absent/blank means the default. */
export function readFeedbackModelSetting(): string {
	const value = readState().feedbackModel;
	return typeof value === "string" && value.trim() !== "" ? value.trim() : DEFAULT_FEEDBACK_MODEL;
}

/** Persist the feedback model setting (catalog id or `inherit`). */
export function writeFeedbackModelSetting(value: string): void {
	writeState({ feedbackModel: value });
}

/** Persisted admission mode setting; absent/blank means the default applies. */
export function readAdmissionModeSetting(): string | undefined {
	const value = readState().admissionMode;
	return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** Persist the admission mode setting (off, shadow or enforce). */
export function writeAdmissionModeSetting(value: string): void {
	writeState({ admissionMode: value });
}

/** Persisted GPU shell-block setting; `undefined` means not persisted (default allow). */
export function readNanGpuShellBlocked(): boolean | undefined {
	const value = readState().nanGpuShellBlocked;
	return typeof value === "boolean" ? value : undefined;
}

/** Persist the GPU shell-block setting (issue #120). */
export function writeNanGpuShellBlocked(blocked: boolean): void {
	writeState({ nanGpuShellBlocked: blocked });
}
