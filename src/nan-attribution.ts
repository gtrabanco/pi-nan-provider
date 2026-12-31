/**
 * The NaN vendor layer's attribution seam (issue #138; issue #140).
 *
 * `pi-provider-core@1.12.2` owns attribution: the profile env family resolves
 * the opt-out (`NAN_NO_ATTRIBUTION` first, the bare alias and the generic
 * `PI_CORE_NO_ATTRIBUTION` behind it), the header value drops the leading npm
 * scope glyph, and `resolveProviderAttributionEnabled` honours the legacy
 * `enableInstallTelemetry` setting. The D-138-03 drifts #1 and #2 therefore
 * delete themselves (D-138-12); everything here delegates to the core except
 * one value.
 *
 * One value stays vendor: the header value's version. The core reads its own
 * package.json, so its value is `gtrabanco/pi-nan-provider@<core version>`;
 * the published contract is `gtrabanco/pi-nan-provider@<this package's
 * version>` (README `X-Pi-Provider`, pinned by `test/attribution.test.ts`).
 * `withProviderAttribution` here stamps the vendor value, keeping the core's
 * enablement gate.
 */

import { readFileSync } from "node:fs";
import { PROVIDER_ATTRIBUTION_HEADER, providerAttributionEnabled } from "pi-provider-core";

export {
	PROVIDER_ATTRIBUTION_HEADER,
	configureProviderAttribution,
	providerAttributionEnabled,
	providerAttributionOptedOut,
	resolveProviderAttributionEnabled,
	stripProviderAttribution,
} from "pi-provider-core";

/** Environment variable that turns the attribution header off (NaN namespace). */
export const PROVIDER_ATTRIBUTION_OPTOUT_ENV = "NAN_NO_ATTRIBUTION";

/** Package identity prefix of the header value (npm scope without the `@`). */
const PACKAGE_IDENTITY = "gtrabanco/pi-nan-provider";

/** Cache so the version is read once per process (the core caches the same). */
let cachedValue: string | undefined;
let resolved = false;

/**
 * The attribution header value: `gtrabanco/pi-nan-provider@<version>`, or
 * `undefined` when this package's version cannot be read (header omitted).
 */
export function providerAttributionHeaderValue(): string | undefined {
	if (resolved) return cachedValue;
	resolved = true;
	try {
		const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8")) as {
			version?: unknown;
		};
		if (typeof pkg.version === "string" && pkg.version.length > 0) cachedValue = `${PACKAGE_IDENTITY}@${pkg.version}`;
	} catch {
		// Unreadable package.json: attribution is best-effort — omit the header.
	}
	return cachedValue;
}

/**
 * Attach the attribution header to a model, preserving existing headers. The
 * core's `withProviderAttribution` reads the core's own header value, so the
 * published value is applied here: the gate is the core's (honours
 * `configureProviderAttribution`) and the value is this package's.
 */
export function withProviderAttribution<T extends { headers?: Record<string, string> }>(model: T): T {
	if (!providerAttributionEnabled()) return model;
	const value = providerAttributionHeaderValue();
	if (!value) return model;
	return { ...model, headers: { ...model.headers, [PROVIDER_ATTRIBUTION_HEADER]: value } } as T;
}
