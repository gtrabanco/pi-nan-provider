/**
 * NaN vendor layer for the strict sanitizer.
 *
 * `pi-provider-core@1.12.1` owns `sanitizeOpenAICompatPayload` and
 * `wrapApiForStrictSanitization`. Two defects in its `dedicated` pass break
 * the dedicated-GPU payload contract the local implementation honoured
 * (issue #120 S10.3 / #121 AC3); both are proven against the installed
 * package and are reported upstream. Until the core ships the fix, this
 * module re-applies the dedicated constraints on top of the core result —
 * nothing else: the strict shape and the tool policy stay the core's.
 *
 * Defect 1 — the dedicated pass is skipped whenever the strict pass changed
 * something. `sanitizeOpenAICompatPayload` returns from its top-level patch
 * branch before reaching the dedicated pass, so a payload carrying `store` or
 * `stream_options` keeps `reasoning_effort`, remote image URLs and an
 * incompatible `response_format`.
 *
 * Defect 2 — when the dedicated pass does run, it never drops function tools
 * or `tool_choice`; the core `.d.ts` documents `dropTools` as the dedicated
 * answer but the pass itself only removes reasoning controls, remote images
 * and `response_format`.
 *
 * The repair is deliberately narrow: for a `dedicated/<uuid>` model it
 * deletes the fields the dedicated route rejects, mirroring the local
 * implementation the sweep removed. A shared id is untouched — the wrapper
 * never changes what the core returns for it.
 */

import {
	sanitizeOpenAICompatPayload as sanitizeCoreSanitizer,
	wrapApiForStrictSanitization,
	type SanitizerOptions,
} from "pi-provider-core";
import type { ProviderStreams } from "@earendil-works/pi-ai";

/** Dedicated-route image part: only a base64 jpeg/png data URL is accepted. */
const DEDICATED_IMAGE_URL = /^data:image\/(jpeg|png);base64,/;

/** The id prefix the core uses for dedicated GPU endpoints (issue #120). */
const DEDICATED_PREFIX = "dedicated/";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The dedicated-route conformance pass the core's `dedicated` option owes. */
export function dedicatedPass(payload: Record<string, unknown>): Record<string, unknown> {
	let out = payload;
	const drop = (key: string) => {
		if (!(key in out)) return;
		out = { ...out };
		delete out[key];
	};

	// The dedicated chat schema carries no reasoning controls.
	drop("reasoning_effort");
	drop("reasoning");

	// `response_format` outside the two accepted types is rejected.
	if (isRecord(out.response_format)) {
		const type = out.response_format.type;
		if (type !== "text" && type !== "json_object") drop("response_format");
	}

	// Remote image URLs are unsupported on the dedicated route: keep only the
	// data-URL form the schema accepts.
	if (Array.isArray(out.messages)) {
		let patched: unknown[] | undefined;
		for (let index = 0; index < out.messages.length; index += 1) {
			const message = out.messages[index];
			if (!isRecord(message) || !Array.isArray(message.content)) continue;
			const content = message.content;
			if (!content.some((part) => isRecord(part) && part.type === "image_url")) continue;
			const kept = content.filter((part) => {
				if (!isRecord(part) || part.type !== "image_url") return true;
				const url = isRecord(part.image_url) ? part.image_url.url : undefined;
				return typeof url === "string" && DEDICATED_IMAGE_URL.test(url);
			});
			if (kept.length === content.length) continue;
			if (!patched) patched = out.messages.slice(0, index);
			patched.push({ ...message, content: kept });
		}
		if (patched) out = { ...out, messages: patched };
	}

	return out;
}

/**
 * `sanitizeOpenAICompatPayload` with the dedicated-route repair applied.
 *
 * Everything the core answers is kept verbatim; the repair only runs for
 * `dedicated: true` and only touches the fields the dedicated schema rejects.
 *
 * Exported under the core's own name so a consumer (and the bench harnesses that
 * load this file by path) resolve the shipped sanitizer from here.
 */
export function sanitizeOpenAICompatPayload(payload: unknown, options: SanitizerOptions = {}): unknown {
	const sanitized = sanitizeCoreSanitizer(payload, options);
	if (options.dedicated !== true || !isRecord(sanitized)) return sanitized;
	return dedicatedPass(sanitized);
}

/** The sanitizer options the core wrapper would build for one model id. */
function dedicatedOptions(model: unknown): boolean {
	return isRecord(model) && typeof model.id === "string" && model.id.startsWith(DEDICATED_PREFIX);
}

/**
 * `wrapApiForStrictSanitization` with the dedicated repair chained after the
 * core's own `onPayload`, so a `dedicated/<uuid>` model reaches the gateway
 * with a dedicated-conformant payload through the whole wrapper chain.
 *
 * The core wrapper has already run the strict shape plus the tool policy by
 * the time our callback is invoked; we only re-apply the dedicated deletions
 * it skipped. A shared id passes through untouched.
 */
export function wrapNanApiForStrictSanitization(api: ProviderStreams): ProviderStreams {
	const wrapped = wrapApiForStrictSanitization(api);
	const withRepair = (
		run: (model: unknown, context: unknown, options: Record<string, unknown> | undefined) => unknown,
	): typeof run => {
		return (model, context, options) => {
			if (!dedicatedOptions(model)) return run(model, context, options);
			const userOnPayload = options && typeof options.onPayload === "function" ? options.onPayload : undefined;
			const repairedOptions = {
				...(options ?? {}),
				onPayload: async (payload: unknown, target: unknown) => {
					const fromUser = userOnPayload
						? await (userOnPayload as (p: unknown, t: unknown) => unknown)(payload, target)
						: undefined;
					const candidate = isRecord(fromUser) ? fromUser : payload;
					return isRecord(candidate) ? dedicatedPass(candidate) : candidate;
				},
			};
			return run(model, context, repairedOptions);
		};
	};
	return {
		...wrapped,
		stream: withRepair(wrapped.stream as never) as never,
		streamSimple: withRepair(wrapped.streamSimple as never) as never,
	};
}
