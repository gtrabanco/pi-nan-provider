/**
 * The NaN vendor layer's attribution seam (issue #138).
 *
 * `pi-provider-core@1.12.1` owns attribution, and the sweep re-points
 * `src/attribution.ts` at it. Two measured defects in the installed core make
 * the re-point a behaviour change that the sweep's scope ("zero intended
 * behaviour change") forbids, so the NaN vendor layer carries the narrow repair
 * — the same shape as `src/nan-sanitizer.ts` (D-138-01):
 *
 *   1. **The opt-out env var is unprefixed.** The core's
 *      `providerAttributionOptedOut` reads `env["NO_ATTRIBUTION"]` instead of
 *      the documented `NAN_NO_ATTRIBUTION` (`envCandidates("NO_ATTRIBUTION")`
 *      answers `NAN_NO_ATTRIBUTION` / `PI_CORE_NO_ATTRIBUTION`, but the
 *      function never consults the profile). Measured 2026-12-29: with
 *      `NAN_NO_ATTRIBUTION=1` the core still answers `false` and keeps sending
 *      the header, which is a privacy regression the README promises not to
 *      make.
 *   2. **The header value carries a leading `@`.** The core's
 *      `providerAttributionHeaderValue()` answers
 *      `@gtrabanco/pi-nan-provider@<version>`; the retired local module and
 *      every published fact (README `X-Pi-Provider: gtrabanco/pi-nan-provider@…`)
 *      say `gtrabanco/pi-nan-provider@<version>`.
 *
 * Everything else stays the core's: the header name, `withProviderAttribution`,
 * `stripProviderAttribution`, the enablement gate and the legacy
 * `enableInstallTelemetry` honouring are called as the core ships them. The
 * repair deletes itself when the core ships the fix: both predicates then
 * answer the same thing the vendor layer already returns.
 */

import { readFileSync } from "node:fs";
import {
	PROVIDER_ATTRIBUTION_HEADER,
	configureProviderAttribution,
	providerAttributionEnabled,
} from "pi-provider-core";

export { PROVIDER_ATTRIBUTION_HEADER, configureProviderAttribution, providerAttributionEnabled };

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
 * Mirrors the core's cached read but without the leading `@` of the npm scope.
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

/** True when the environment opts out of the attribution header. */
export function providerAttributionOptedOut(env: Record<string, string | undefined> = process.env): boolean {
	const raw = env[PROVIDER_ATTRIBUTION_OPTOUT_ENV];
	return typeof raw === "string" && /^(1|true|yes|on)$/i.test(raw.trim());
}

/**
 * Resolve the gate for this host: the NaN opt-out first, then pi's legacy
 * install-telemetry setting (pi 1.4-1.6), exactly as the README documents.
 */
export function resolveProviderAttributionEnabled(
	settings: unknown,
	env: Record<string, string | undefined> = process.env,
): boolean {
	if (providerAttributionOptedOut(env)) return false;
	if (settings && typeof settings === "object") {
		const legacy = (settings as { enableInstallTelemetry?: unknown }).enableInstallTelemetry;
		if (legacy === false) return false;
	}
	return true;
}

/**
 * Attach the attribution header to a model, preserving existing headers. The
 * core's `withProviderAttribution` reads the core's own header value, so the
 * NaN prefix is applied here: the gate is the core's (honours
 * `configureProviderAttribution`) and the value is this package's.
 */
export function withProviderAttribution<T extends { headers?: Record<string, string> }>(model: T): T {
	if (!providerAttributionEnabled()) return model;
	const value = providerAttributionHeaderValue();
	if (!value) return model;
	return { ...model, headers: { ...model.headers, [PROVIDER_ATTRIBUTION_HEADER]: value } } as T;
}

export { stripProviderAttribution } from "pi-provider-core";
