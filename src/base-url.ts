/**
 * The one base-URL resolution for every NaN surface (chat, models, images,
 * usage and the native media tools): `NAN_BASE_URL` read live, defaulted to
 * the documented inference endpoint, and validated once here so no surface
 * can bypass the issue #88 transport rule — the Bearer key never travels over
 * plain http except to a loopback host, which local test servers need.
 *
 * The media tools kept their own callsite until now (issue #88); everything
 * else hardcoded `https://api.nan.builders/v1`. One constant, one validator,
 * every consumer reads the same value the tools validated.
 */

/** Documented NaN inference base (models.dev provider "nan", NaN docs). */
export const DEFAULT_NAN_BASE_URL = "https://api.nan.builders/v1";
export const NAN_BASE_URL_ENV = "NAN_BASE_URL";

function isLoopbackHost(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	return host === "localhost" || host === "::1" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/**
 * Resolve and validate the base URL for a NaN surface. Throws on an invalid
 * URL and on a non-loopback plain-http host — loudly, at config time.
 */
export function resolveValidatedBaseUrl(raw = process.env[NAN_BASE_URL_ENV]?.trim() || DEFAULT_NAN_BASE_URL): string {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error(`NAN_BASE_URL is not a valid URL: "${raw}"`);
	}
	if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopbackHost(url.hostname))) {
		throw new Error(
			`NAN_BASE_URL must use https:// — plain http:// is only accepted for a loopback host (localhost, 127.0.0.1, ::1); got "${raw}"`,
		);
	}
	return url.toString().replace(/\/+$/, "");
}
