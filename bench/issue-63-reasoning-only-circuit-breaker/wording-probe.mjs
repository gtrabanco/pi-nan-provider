import { isRetryableAssistantError } from "@earendil-works/pi-ai/utils/retry";
import { isContextOverflow } from "@earendil-works/pi-ai/utils/overflow";

const THRESHOLD = 2;
const base = {
	role: "assistant",
	provider: "nan",
	api: "openai-completions",
	model: "mimo-v2.6-flash",
	content: [],
	usage: {
		input: 421000,
		output: 23612,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 444612,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	},
	stopReason: "error",
	timestamp: 1,
};
const retryable = (n) =>
	`NaN timed out the stream before any answer content (reasoning-only stream guard: attempt ${n} of ${THRESHOLD} before the circuit breaker trips; NaN's reasoning-only cap closed the turn, which was not billed). Original finish_reason: length.`;
const breaker = (shown, id) =>
	`Reasoning-only stream repeated at least ${shown} times for ${id}: NaN cut every turn before any answer content. This is deterministic for the current context/model state, not transient. Reduce the context (compact or start a fresh session), lower the thinking level, or switch models.`;
const OLD =
	"NaN timed out the stream before any answer content (reasoning-only stream guard: the 420 s / 45,000-reasoning-character limit; the turn was not billed). Original finish_reason: length.";

const rows = [];
for (const n of [1, 2]) rows.push([`retryable attempt ${n}`, retryable(n)]);
rows.push(["old message", OLD]);
for (const shown of [3, 4, 5, 429, 500, 502, 503, 504, 520, 524, 525])
	rows.push([`breaker shown ${shown}`, breaker(shown, "mimo-v2.6-flash")]);

for (const [label, errorMessage] of rows) {
	const msg = { ...base, errorMessage };
	console.log(
		JSON.stringify({
			label,
			retryable: isRetryableAssistantError(msg),
			overflow: isContextOverflow(msg, 1048576),
		}),
	);
}
