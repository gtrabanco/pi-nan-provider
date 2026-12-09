/**
 * Value helpers shared by more than one module (issue #68).
 * https://github.com/gtrabanco/pi-nan-provider/issues/68
 *
 * Both helpers had been copied instead of shared: `isObject` in four modules
 * and the thousands-separator pattern in two. Neither depends on anything, so
 * one leaf module is enough — importing it can never create a cycle, and
 * `src/` keeps the rule that a helper lives where every caller can reach it
 * without a provider-specific file.
 *
 * The sanitizer's `isPlainObject` is deliberately NOT here: it also rejects
 * arrays, a different verdict (see `src/openai-compat-sanitizer.ts`).
 */

/** Non-null `object`: arrays and class instances pass, `null` and primitives do not. */
export function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

/**
 * Locale-independent thousands separators for an integer. The caller owns the
 * rounding because the two call sites disagree on purpose: request counts
 * truncate (`formatCount`: a partial request is not a request) and the debug
 * report's per-turn average rounds (`formatInt`).
 */
export function formatThousands(value: number): string {
	return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
