/**
 * CONTRACT TESTS — pi-ai 1.11.0 behavior this package depends on.
 *
 * The 1.11.0 tarball diff (2026-12-22, `npm pack` 1.10.0 vs 1.11.0, `cmp` per
 * file) left the NaN wire path untouched: pi-ai's `index.js`,
 * `api/openai-completions.js`, `api/simple-options.js`, `utils/transcript.js`,
 * `utils/overflow.js`, `types.d.ts` and `index.d.ts` are byte-identical to
 * 1.10.0. What changed around it: `utils/retry.js` adds one retryable pattern
 * (`schema_enforcement_failed`, the Claude 5.6 strict-schema stop reason) and
 * two transport wordings; `models.js` adds decision/image model types,
 * `mergeHeaders`, per-type `modelOverrides` and the auth-check no-refresh fix
 * (#11692); `compat-schema.js` adds `thinkingConfig`, `requiresToolCallId` and
 * expands the `supportsStrictMode` note (the Gemini served-without-version
 * family) — none reachable from NaN's `openai-completions` route. The #58
 * probe trigger (`utils/transcript.js`, `api/openai-completions.js`) does NOT
 * fire, so this file re-pins on the new baseline:
 *
 *  1. The verified baseline is at least 1.11.0 (`PI_AI_VERSION`, and the
 *     pi-coding-agent `VERSION` that carries attribution). RED on the 1.10.0
 *     tree the change starts from.
 *  2. pi-ai's retry classification keeps NaN's contract: the new
 *     `schema_enforcement_failed` pattern is retryable (a valid request a new
 *     attempt can win), while NaN's deterministic gateway 400 stays
 *     non-retryable and the truncated-stream wordings stay retryable.
 *  3. The overflow classifier keeps NaN's behavior (`utils/overflow.js` is
 *     byte-identical to 1.10.0): the opaque 400 is not an overflow.
 *
 * Wire-level, no network: this file makes no request at all.
 */

import { describe, expect, test } from "bun:test";
import { PI_AI_VERSION } from "@earendil-works/pi-ai";
import { VERSION as PI_CODING_AGENT_VERSION } from "@earendil-works/pi-coding-agent";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

/** Lexicographic semver compare on the leading `x.y.z` triple (same shape as the older suites). */
function compare(a: string, b: string): number {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0);
	return 0;
}
function failedAssistant(message: string): Parameters<typeof isRetryableAssistantError>[0] {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: "qwen3.6",
		content: [{ type: "text", text: "" }],
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "error",
		errorMessage: message,
		timestamp: 0,
	} as unknown as Parameters<typeof isRetryableAssistantError>[0];
}

describe("pi-ai 1.11.0 contract — the pinned runtime is at least the verified baseline", () => {
	// Floor checks, not equality pins (#84/#105): the suite verifies the
	// invariants, not that the host cannot be newer. RED on 1.10.0 by design.
	test("PI_AI_VERSION is at least 1.11.0", () => {
		expect(compare(PI_AI_VERSION, "1.11.0") >= 0).toBe(true);
	});

	test("pi-coding-agent VERSION is at least 1.11.0", () => {
		expect(compare(PI_CODING_AGENT_VERSION, "1.11.0") >= 0).toBe(true);
	});
});

describe("pi-ai 1.11.0 contract — NaN's retry invariants hold", () => {
	test("the new schema_enforcement_failed stop reason is retryable (Claude 5.6 strict-schema retry)", () => {
		expect(isRetryableAssistantError(failedAssistant("Request failed: schema_enforcement_failed"))).toBe(true);
	});

	test("the deterministic NaN 400 stays non-retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("NaN's truncated-stream error stays retryable (issue #2)", () => {
		expect(isRetryableAssistantError(failedAssistant("Stream ended without finish_reason"))).toBe(true);
	});

	test("#12605's SSE-drop wording stays retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("upstream_error: upstream SSE stream failed"))).toBe(true);
	});
});

describe("pi-ai 1.11.0 contract — the overflow classifier keeps NaN's behavior", () => {
	test("NaN's opaque 400 is not an overflow", () => {
		expect(isContextOverflow(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("the classifier is unchanged for NaN (#3/#18 thresholds untouched)", () => {
		// `utils/overflow.js` is byte-identical 1.10.0→1.11.0; the package's two
		// thresholds (contextWindow for #3, cold-cache ceiling for #18) live in
		// src/ and are pinned by their own suites.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});
});
