/**
 * CONTRACT TESTS — pi-ai 1.12.0 behavior this package depends on.
 *
 * The 1.12.0 tarball diff (2026-12-28, registry tarballs, `cmp` per file;
 * receipts in docs/fix/132-pi-1-12-0-parity/decisions.md) left the NaN wire
 * path untouched: pi-ai's `index.js`, `api/openai-completions.js`,
 * `api/simple-options.js`, `utils/transcript.js`, `utils/overflow.js`,
 * `utils/retry.js`, `types.d.ts` and `index.d.ts` are byte-identical to 1.11.0.
 * What changed around it: the device-flow OAuth files
 * (`dist/auth/oauth/*.js`, `verificationUriComplete`), the
 * `PREFERRED_PROVIDER_IDS` re-home to `pi-ai/providers/preferred`, and
 * provider data-table refreshes — none reachable from NaN's
 * `openai-completions` route. The #58 probe trigger (`utils/transcript.js`,
 * `api/openai-completions.js`) does NOT fire, so this file re-pins on the new
 * baseline:
 *
 *  1. The verified baseline is at least 1.12.0 (`PI_AI_VERSION`, and the
 *     pi-coding-agent `VERSION` that carries attribution). RED on the 1.11.0
 *     tree the change starts from.
 *  2. pi-ai's retry classification keeps NaN's contract: the
 *     `schema_enforcement_failed` pattern stays retryable (1.11.0 adoption),
 *     while NaN's deterministic gateway 400 stays non-retryable and the
 *     truncated-stream wordings stay retryable.
 *  3. The overflow classifier keeps NaN's behavior (`utils/overflow.js` is
 *     byte-identical to 1.11.0): the opaque 400 is not an overflow.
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

describe("pi-ai 1.12.0 contract — the pinned runtime is at least the verified baseline", () => {
	// Floor checks, not equality pins (#84/#105/#111): the suite verifies the
	// consumed runtime carries every adopted behavior floor, and a NEWER runtime
	// also passes — the equality pin would force a test edit on every wave.
	test("PI_AI_VERSION is at least 1.12.0", () => {
		expect(compare(PI_AI_VERSION, "1.12.0") >= 0).toBe(true);
	});

	test("pi-coding-agent VERSION is at least 1.12.0", () => {
		expect(compare(PI_CODING_AGENT_VERSION, "1.12.0") >= 0).toBe(true);
	});
});

describe("pi-ai 1.12.0 contract — retry classification keeps NaN's contract", () => {
	test("schema_enforcement_failed stays retryable (1.11.0 adoption carried into 1.12.0)", () => {
		expect(isRetryableAssistantError(failedAssistant("Request failed: schema_enforcement_failed"))).toBe(true);
	});

	test("the deterministic NaN 400 stays non-retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("Invalid request: model `does-not-exist` not found"))).toBe(false);
	});

	test("NaN's truncated-stream error stays retryable (issue #2)", () => {
		expect(isRetryableAssistantError(failedAssistant("Stream ended without finish_reason"))).toBe(true);
	});

	test("#12605's SSE-drop wording stays retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("upstream_error: upstream SSE stream failed"))).toBe(true);
	});
});

describe("pi-ai 1.12.0 contract — overflow classifier keeps NaN's behavior", () => {
	test("NaN's opaque 400 is not an overflow", () => {
		expect(isContextOverflow(failedAssistant("Invalid request: model `does-not-exist` not found"))).toBe(false);
	});

	test("the classifier is unchanged for NaN (#3/#18 thresholds untouched)", () => {
		// `utils/overflow.js` is byte-identical 1.11.0→1.12.0; the package's two
		// thresholds (contextWindow for #3, cold-cache ceiling for #18) live in
		// src/ and are pinned by their own suites.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});
});
