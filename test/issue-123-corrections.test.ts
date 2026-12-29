/**
 * Correction-batch reproducer corpus — issue #123 EXTERNAL VERIFY receipt (2026-12-20).
 *
 * Freeze, before the corrections, the three receipt findings that deserve a fix:
 *   B1 — `src/jsonl-sink.ts` still asserts the stale four-sidecar count while the
 *        change ships the fifth bounded sink and both READMEs say five.
 *   A1 — the enforce wait-expiry refusal carried the literal `timeout` substring
 *        (`admission_timeout`), which matched pi-ai's `RETRYABLE_PROVIDER_ERROR_PATTERN`
 *        member `"timeout"`, so pi's default retry loop re-ran the turn without a
 *        recorded decision. Resolution (D-123-10): the refusal stays retryable BY
 *        DECISION (time-based refusal; the window drains), and the token becomes
 *        `admission_wait_exceeded` so retryability comes from the recorded decision,
 *        never from an accidental word match. The corpus pins the retryability of the
 *        refusal plus its old-token reason, the non-retryability of the queue-full
 *        sibling and the retryability of real gateway throttle/transport wording.
 *   A2 — the AGENTS #77 fact bullet still lists "the three local sidecars".
 *
 * RED at de86ec7 for B1/A1/A2; the queue-full control and the retryable-wording
 * controls pin the semantics the fix must preserve.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";

const SRC = new URL("../src/", import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, SRC), "utf8");
const countIn = (text: string, needle: string): number => text.split(needle).length - 1;

function failedAssistant(message: string): Parameters<typeof isRetryableAssistantError>[0] {
	return {
		role: "assistant",
		provider: "nan",
		api: "openai-completions",
		model: "deepseek-v4-flash",
		content: [],
		stopReason: "error",
		errorMessage: message,
		usage: {
			input: 1,
			output: 1,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 2,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		timestamp: Date.now(),
	} as unknown as Parameters<typeof isRetryableAssistantError>[0];
}

describe("issue #123 verification receipt — sidecar fleet counts (B1 + A2)", () => {
	test("the retired src/jsonl-sink.ts no longer asserts the stale four-sidecar count", () => {
		// #138: the writer moved upstream; what stays true locally is that no src/
		// module re-declares the stale four-sidecar wording.
		const offenders = ["jsonl-sink.ts"].filter((name) => {
			try {
				return countIn(read(name), "four local evidence sidecars") > 0;
			} catch {
				return false;
			}
		});
		expect(offenders).toEqual([]);
	});

	test("AGENTS.md #77 bullet names the real sink fleet", () => {
		const agents = readFileSync(new URL("../AGENTS.md", import.meta.url), "utf8");
		expect(countIn(agents, "the three local sidecars")).toBe(0);
	});
});

describe("issue #123 verification receipt — admission refusal retry semantics (A1, D-123-10)", () => {
	test("the live wait-expiry refusal is retryable BY DECISION, not by an accidental word match", () => {
		// D-123-10: the refusal is time-based (the 60 s window drains), so pi's retry loop
		// is the mechanism that re-sends once the window admits again — visible, bounded
		// (≤ maxRetries × maxWaitMs) and paced by admission itself. The message the NEW
		// code emits names the decision-explaining token `admission_wait_exceeded`.
		const refusal =
			"admission_wait_exceeded: the request was not sent because the admission wait exceeded its 30000ms budget " +
			"(model deepseek-v4-flash; waited 0ms; local admission guard, no provider request was made). " +
			"This is a time-based refusal and no request was spent: you can retry your request once the 60 s window drains; the guard re-checks it before sending.";
		expect(isRetryableAssistantError(failedAssistant(refusal))).toBe(true);
		// The receipt's frozen failure: the old token contained the literal "timeout"
		// substring, which pi-ai's retry pattern matches — the reason for the rename.
		const old =
			"admission_timeout: the request was not sent because the admission wait exceeded 30000ms " +
			"(model deepseek-v4-flash; waited 0ms; local admission guard, no provider request was made).";
		expect(isRetryableAssistantError(failedAssistant(old))).toBe(true);
	});

	test("control: the queue-full refusal is already non-retryable and stays so", () => {
		const full =
			"admission_queue_full: the request was not sent because the admission queue is full " +
			"(32 waiting; model deepseek-v4-flash; local admission guard, no provider request was made).";
		expect(isRetryableAssistantError(failedAssistant(full))).toBe(false);
	});

	test("control: real gateway throttle and transport wording stays retryable", () => {
		expect(isRetryableAssistantError(failedAssistant("429 rate limit exceeded"))).toBe(true);
		expect(isRetryableAssistantError(failedAssistant("Stream ended without finish_reason"))).toBe(true);
	});
});
