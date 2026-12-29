/**
 * Read-time served-set composer (issue #65): ONE pass per served set.
 *
 * This is the NaN vendor's own read-time policy — the catalog access should not
 * be a dependency of a pure read-time compose (the core's composer resolves the
 * registry's non-chat table on every call, which the injected-deps suites and
 * consumers without a catalog must not need) — so the piece stays vendor-side
 * while the engine (factory, chain, overlay, taps) is `pi-provider-core`'s.
 *
 * Wire-up contract preserved from the retired local chain:
 *   overlay (#19, owns live capabilities) → kill-switch (#58) → attribution strip,
 *   with the non-chat guard (#32) dropping stale stored CHAT entries first and
 *   leaving baseline IMAGE models alone, and a no-change read returning the
 *   provider's own array (#65 C2).
 */

import type { OverlayEntry } from "pi-provider-core";
import { providerAttributionEnabled } from "pi-provider-core";
import { stripProviderAttribution } from "./nan-attribution.ts";
import { applyMidConvoSystemSetting, resolveMidConvoSystemSetting } from "./mid-convo-system.ts";
import { applyOverlay, NON_CHAT_MODEL_IDS } from "./fetch-models.ts";

/**
 * Read-time controls the served-set composer resolves once per read. Real
 * implementations are the defaults; they are injectable so a test can count
 * resolutions instead of reading `process.env` (issue #65, C3).
 */
export interface ServedSetDeps {
	/** Attribution privacy gate, evaluated fresh on every read. */
	attributionEnabled(): boolean;
	/** `NAN_MIDCONVO_SYSTEM` kill-switch, evaluated fresh on every read. */
	resolveMidConvoSetting(): boolean | undefined;
}

const DEFAULT_SERVED_SET_DEPS: ServedSetDeps = {
	attributionEnabled: providerAttributionEnabled,
	resolveMidConvoSetting: resolveMidConvoSystemSetting,
};

/** Served entry shape: every model kind (chat, image) carries at least these. */
type ServedModel = { id: string; api: string; type?: string } & {
	headers?: Record<string, string>;
	compat?: unknown;
};

/**
 * Build the read-time composer for one served set (issue #65).
 *
 * The pre-change wrapper ran three independent steps per model: the #19 overlay
 * (which rebuilds every catalogued entry and re-applies the endpoint's limits),
 * the mid-conversation kill-switch, and the attribution strip. The first two
 * also resolved their control per model — `resolveMidConvoSystemSetting()` was a
 * default argument and the gate was called from inside `policy()` — so a
 * 16-model set paid 16 env parses and 16 settings reads, even though the comment
 * above it promised "once per served set".
 *
 * This composer does what that comment claims:
 *
 * 1. both controls are resolved ONCE per read;
 * 2. a set that needs no work is returned as the provider's own array — no
 *    allocation, no rebuild (the healthy-session case);
 * 3. otherwise one pass per model applies the documented precedence — overlay
 *    (which already owns the live capabilities) → kill-switch → attribution
 *    strip, the strip last because it must remove the header a baked or
 *    rebuilt entry carries.
 *
 * A stage that would change nothing returns its input, so a model is copied
 * only when a stage actually acts on it.
 */
export function createServedSetComposer(
	overlayMap: Map<string, OverlayEntry>,
	deps: ServedSetDeps = DEFAULT_SERVED_SET_DEPS,
): <T extends ServedModel>(base: readonly T[]) => T[] {
	// Issue #32: a pre-#15 models-store.json persists non-chat endpoint ids
	// (kokoro, whisper, rerank, …) as CHAT entries. The #19 overlay corrects
	// capabilities but cannot drop ids, so those entries surfaced as chat models
	// and a catalog refresh did not clear them. Drop them on the read paths,
	// keyed on the runtime source of truth (NON_CHAT_MODEL_IDS), but ONLY for
	// chat-type entries: flux-2-klein / qwen-image-2.1 are legitimate baseline
	// IMAGE models (type: "image") and must survive. Healthy paths are already
	// clean (baselineModels and mergeLiveWithGenerated exclude non-chat ids),
	// so this filter is a no-op outside the stale-restore scenario.
	const isStoredNonChatChatEntry = (model: ServedModel): boolean =>
		model.type !== "image" && NON_CHAT_MODEL_IDS[model.id] !== undefined;

	return <T extends ServedModel>(base: readonly T[]): T[] => {
		const attributionEnabled = deps.attributionEnabled();
		const midConvoSetting = deps.resolveMidConvoSetting();

		let out: T[] | undefined;
		for (let index = 0; index < base.length; index += 1) {
			const model = base[index] as T;
			if (isStoredNonChatChatEntry(model)) {
				out ??= base.slice(0, index);
				continue;
			}

			let served: T = model;
			const overlaid = applyOverlay(model as never, overlayMap) as T;
			if (overlaid !== served) served = overlaid;

			const switched = applyMidConvoSystemSetting(served, midConvoSetting) as T;
			if (switched !== served) served = switched;

			if (!attributionEnabled) {
				const stripped = stripProviderAttribution(served) as T;
				if (stripped !== served) served = stripped;
			}

			if (out) out.push(served);
			else if (served !== model) {
				out = base.slice(0, index);
				out.push(served);
			}
		}

		// Nothing changed: hand back the provider's own array (issue #65, C2).
		return out ?? (base as T[]);
	};
}
