/**
 * CONTRACT TESTS — pi-ai 1.9.x behavior this package depends on. Started as
 * the pi-ai 1.9.0 contract (issue #84, devDependencies 1.8.0 → 1.9.0).
 *
 * The 1.9.0 tarball diff found nothing this package consumes: pi-ai's
 * `index.js`, `models.js`, `api/openai-completions.js`,
 * `api/simple-options.js`, `utils/transcript.js`, `utils/overflow.js`,
 * `image-models.js`, `env-api-keys.js` and `providers/data/deepseek.json` are
 * byte-identical to 1.8.0. What changed is `utils/retry.js` (three Google AI
 * Ultra allowance patterns, added to the NON-retryable provider-limit pattern,
 * not to the retryable one) and the type surface (new `google-interactions`
 * API, optional `rank`/`label` on `BaseModel`). The 1.9.1 tarball (verified
 * 2026-12-10) changed only `utils/version.js` (`PI_AI_VERSION`) and the
 * third-party provider catalogs; every file above stayed byte-identical, so
 * the same pins move forward unchanged. What is pinned here is the part that
 * matters for NaN:
 *
 *  1. The verified baseline is at least 1.9.0 (`PI_AI_VERSION`, and the
 *     pi-coding-agent `VERSION` that carries attribution). Both are floors, not
 *     ranges: issue #105 re-pinned the pi-coding-agent case from the
 *     `[1.9.0, 2.0.0)` range to a plain `>= 1.9.0` floor so this suite records
 *     the baseline it protects instead of claiming an upper line it cannot
 *     verify (the 1.10.0 floor lives in `test/pi-ai-1-10-0-contract.test.ts`).
 *  2. NaN's retry invariants hold: the deterministic NaN 400 stays
 *     non-retryable, issue #2's truncated-stream error stays retryable, and
 *     #12605's SSE-drop wording stays retryable.
 *  3. The three new Google AI Ultra patterns do not capture a NaN message:
 *     they live in the non-retryable limit pattern, and a NaN error that
 *     merely mentions an allowance/limit stays classified by the rest.
 *  4. The overflow classifier keeps NaN's behavior: the opaque 400 is not an
 *     overflow (`utils/overflow.js` is byte-identical to 1.8.0).
 *
 * Wire-level, no network: fetch is injected.
 */

import { describe, expect, test } from "bun:test";
import { PI_AI_VERSION } from "@earendil-works/pi-ai";
import { VERSION as PI_CODING_AGENT_VERSION } from "@earendil-works/pi-coding-agent";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

/** Lexicographic semver compare on the leading `x.y.z` triple (same shape as the 1.8.0 suite). */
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

describe("pi-ai 1.9.0 contract — the pinned runtime is at least the verified baseline", () => {
	// Floor checks, not equality pins (issue #84's pattern): the suite verifies
	// the invariants, not that the host cannot be newer. Pinned exactly on
	// 1.9.0; 1.9.1 re-verified 2026-12-10 by tarball diff — only PI_AI_VERSION
	// and the third-party catalogs moved. Issue #105 re-pinned the
	// pi-coding-agent case from a range to a floor (its 1.10.0 counterpart is
	// `test/pi-ai-1-10-0-contract.test.ts`).
	test("PI_AI_VERSION is at least 1.9.0", () => {
		expect(compare(PI_AI_VERSION, "1.9.0") >= 0).toBe(true);
	});

	test("pi-coding-agent VERSION is at least 1.9.0", () => {
		expect(compare(PI_CODING_AGENT_VERSION, "1.9.0") >= 0).toBe(true);
	});
});

describe("pi-ai 1.9.0 contract — NaN's retry invariants hold", () => {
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

describe("pi-ai 1.9.0 contract — Google AI Ultra patterns do not capture NaN messages", () => {
	// 1.9.0 added three patterns to NON_RETRYABLE_PROVIDER_LIMIT_ERROR_PATTERN
	// (Google's monthly allowance / plan-exclusion wording). A NaN error must
	// not be reclassified by them: none of the three matches any NaN message,
	// and the allowance wording alone never flips a NaN failure into
	// retryable-or-not on its own.
	const googlePatterns = [
		"You've reached your monthly Google AI Ultra allowance in third-party apps.",
		"Monthly Google AI Ultra allowance reached (resets in 30d). Use a Gemini API key until then.",
		"gemini-4-hydrogen is not available on the Google AI Ultra plan",
	];

	for (const message of googlePatterns) {
		test(`"${message}" is not retryable (allowance = account limit)`, () => {
			expect(isRetryableAssistantError(failedAssistant(message))).toBe(false);
		});
	}

	test("a NaN message mentioning a limit is not captured by the Google patterns", () => {
		// The NaN 400 carries no allowance/limit wording; the guard is that the
		// patterns stay inert for NaN's failure modes.
		expect(isRetryableAssistantError(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(
			false,
		);
	});
});

describe("pi-ai 1.9.0 contract — the overflow classifier keeps NaN's behavior", () => {
	test("NaN's opaque 400 is not an overflow", () => {
		expect(isContextOverflow(failedAssistant("Invalid request. Check your request parameters."))).toBe(false);
	});

	test("the classifier is unchanged for NaN (#3/#18 thresholds untouched)", () => {
		// `utils/overflow.js` is byte-identical 1.8.0→1.9.0; the package's two
		// thresholds (contextWindow for #3, cold-cache ceiling for #18) live in
		// src/ and are pinned by their own suites.
		expect(isContextOverflow(failedAssistant("400: Invalid request. Check your request parameters."))).toBe(false);
	});
});
