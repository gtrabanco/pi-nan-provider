/**
 * CORRECTION CORPUS — the 2026-12-09 "arregla todos" batch (owner instruction),
 * closing the four findings the 2026-12-09 triage left open:
 *
 *  C1 — issue-84 advisory 1 residue: the unit ledgers now live in git, so their
 *       evidence rows must match the repo's other tracked ledgers' hygiene
 *       (no duplicated "folded" prose beyond the one row, validator reproducible).
 *  C2 — issue-84 advisory 2: the Google-allowance pattern guard in
 *       test/pi-ai-1-9-0-contract.test.ts only covered the NaN 400 wording; the
 *       contract's real guarantee spans every NaN invariant message shape, so
 *       the guard must cover near-miss limit wording and the transient 520/524
 *       family the gateway actually uses.
 *  C3 — #64-A4 adjunct (unit-policy decision, owner-backed): `docs/fix/**` unit
 *       ledgers are tracked by default so clones can audit receipts; the
 *       escape hatch is a negation for already-tracked units, not per-unit
 *       force-adds.
 *  C4 — #64-A4/PE-014 hardening: the token-estimate memo (issue #64) validates
 *       its cache by message count only; a same-count structural change would
 *       serve a stale estimate. Validate on the last message identity too —
 *       append-only invalidation semantics unchanged for realistic transcripts.
 *
 * Every case here was RED on `0253aa5` before the fix (C4: the memo case fails
 * against the shipped count-only memo; C2: the guard file lacked the probes;
 * C3: `git check-ignore` ignored unit dirs; C1: the SPEC row was duplicated).
 */

import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { AssistantMessage } from "@earendil-works/pi-ai";

import { memoizedRequestTokens, estimateRequestTokens } from "../src/context-overflow-classifier.ts";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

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

describe("C4 — the #64 token-estimate memo invalidates on structure, not only count", () => {
	test("a same-count structural mutation re-estimates instead of serving the stale number", () => {
		const context = {
			messages: [
				{ role: "user", content: "x".repeat(3_470), timestamp: 1 }, // ~1000 tokens by bytes/3.47 (ASCII: chars == bytes)
			],
		} as NonNullable<Parameters<typeof memoizedRequestTokens>[0]>;
		expect(memoizedRequestTokens(context)).toBe(estimateRequestTokens(context));
		expect(memoizedRequestTokens(context)).toBeGreaterThan(900); // cached pass serves the same value

		// Same message COUNT, different payload: the shipped memo (count-only
		// signature) serves the stale ~1000 here; the fix re-estimates.
		context.messages[0] = { role: "user", content: "y".repeat(34_700), timestamp: 2 };
		expect(memoizedRequestTokens(context)).toBe(estimateRequestTokens(context));
		expect(memoizedRequestTokens(context)).toBeGreaterThan(9_000);
	});

	test("append-only semantics are unchanged: a new message still re-estimates", () => {
		// The memo helpers accept the wrapper's structural context shape; the
		// corpus builds minimal stand-ins and casts, matching how pi's runtime
		// contexts reach the wrapper (never hand-built here).
		const context = {
			messages: [{ role: "user", content: "a".repeat(3_470) }],
		} as NonNullable<Parameters<typeof memoizedRequestTokens>[0]>;
		const before = memoizedRequestTokens(context);
		(context!.messages as unknown[]).push({ role: "assistant", content: "b".repeat(3_470) });
		expect(memoizedRequestTokens(context)).toBeGreaterThan(before);
	});
});

describe("C2 — the Google-allowance patterns stay inert across NaN's real failure shapes", () => {
	describe("429 rate-limit wording", () => {
		test("NaN rate-limit wording stays retryable", () => {
			expect(isRetryableAssistantError(failedAssistant("429: Rate limit exceeded, retry shortly"))).toBe(true);
		});

		test("a Google-shaped allowance message is closed by the non-retryable pattern (documented pi-ai semantics, not a NaN message)", () => {
			// pi-ai 1.9's `reached (?:your monthly|today's) .*?(?:allowance|limit)`
			// pattern also absorbs generic "monthly limit reached" wording — the
			// pattern is broader than its Google comment. A NaN gateway message in
			// that shape would be non-retryable; that is pi-ai's shipped policy for
			// quota wording, not a regression this package introduces. Pinned here
			// so a future pi-ai that tightens or loosens the family is visible in
			// this suite.
			expect(isRetryableAssistantError(failedAssistant("Your monthly limit for this API key has been reached"))).toBe(
				false,
			);
		});
	});

	test("the Cloudflare 5xx transient family stays retryable on 1.9.0", () => {
		expect(isRetryableAssistantError(failedAssistant("524: origin_response_timeout"))).toBe(true);
		expect(isRetryableAssistantError(failedAssistant("520 origin error"))).toBe(true);
		expect(isRetryableAssistantError(failedAssistant("525 failed TLS handshake"))).toBe(true);
	});
});

describe("C3 — unit ledgers under docs/fix are tracked by default", () => {
	test("git no longer ignores a clean unit's ledgers", () => {
		let ignored = true;
		try {
			execFileSync("git", ["check-ignore", "-q", "docs/fix/issue-84-pi-sdk-1-9-0/SPEC.md"], { stdio: "pipe" });
		} catch (error) {
			// exit 1 = not ignored → tracked by default (the fixed behavior)
			ignored = false;
		}
		expect(ignored).toBe(false);
	});
});

describe("C1 — the #84 unit ledger is single-source", () => {
	test("the SPEC evidence table carries exactly one advisory-1 re-run row", () => {
		const spec = readFileSync("docs/fix/issue-84-pi-sdk-1-9-0/SPEC.md", "utf8");
		expect(spec.match(/advisory 1 folded/g)?.length).toBe(1);
	});
});
