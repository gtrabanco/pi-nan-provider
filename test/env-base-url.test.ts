/**
 * Env base URL for every NaN surface (owner directive, 2026-12-11): NAN_BASE_URL
 * resolved ONCE through the same validated resolver the media tools use
 * (https-only, plain http only for a loopback host) and applied to chat,
 * models, images and usage. No bump (owner directive extends #91).
 */
import { describe, expect, test } from "bun:test";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

ensureNanCoreInstalled();

describe("env base URL on every NaN surface", () => {
	const ORIGINAL = process.env.NAN_BASE_URL;

	function withEnv(value: string | undefined, run: () => void | Promise<void>) {
		if (value === undefined) delete process.env.NAN_BASE_URL;
		else process.env.NAN_BASE_URL = value;
		return run();
	}

	test("resolver exported from a shared module defaults to api.nan.builders/v1", async () => {
		const { resolveValidatedBaseUrl, DEFAULT_BASE_URL } = await import("pi-provider-core");
		ensureNanCoreInstalled();
		const DEFAULT_NAN_BASE_URL = DEFAULT_BASE_URL();
		expect(DEFAULT_NAN_BASE_URL).toBe("https://api.nan.builders/v1");
		await withEnv(undefined, () => expect(resolveValidatedBaseUrl()).toBe("https://api.nan.builders/v1"));
	});

	test("NAN_PROVIDER.baseUrl resolves through the validated resolver", async () => {
		const { NAN_PROVIDER } = await import("../src/providers.ts");
		await withEnv("https://proxy.example/v1", () => {
			expect(NAN_PROVIDER.baseUrl).toBe("https://proxy.example/v1");
		});
	});

	test("provider config rejects an insecure base URL loudly", async () => {
		await withEnv("http://insecure.example/v1", async () => {
			const { resolveValidatedBaseUrl } = await import("pi-provider-core");
			ensureNanCoreInstalled();
			expect(() => resolveValidatedBaseUrl()).toThrow(/https/);
		});
	});

	test("loopback http stays allowed (test servers)", async () => {
		const { resolveValidatedBaseUrl } = await import("pi-provider-core");
		await withEnv("http://127.0.0.1:8123/v1", () => {
			expect(resolveValidatedBaseUrl()).toBe("http://127.0.0.1:8123/v1");
		});
	});

	test("fetchUsageReport targets the resolved base URL", async () => {
		const { fetchUsageReport } = await import("../src/usage.ts");
		const seen: string[] = [];
		await withEnv("https://proxy.example/v1", async () => {
			await fetchUsageReport({
				apiKey: "k",
				window: { start: "2026-12-01", end: "2026-12-02", days: 2 },
				fetchImpl: (async (input) => {
					seen.push(String(input));
					return new Response(JSON.stringify({ object: "usage.report", totals: { by_model: [] } }), { status: 200 });
				}) as typeof fetch,
			});
		});
		expect(seen[0]!.startsWith("https://proxy.example/v1/usage?")).toBe(true);
		expect(seen[1]).toBe("https://proxy.example/dedicated/v1/models");
	});

	test("usage falls back to the default URL when env is unset", async () => {
		const { fetchUsageReport } = await import("../src/usage.ts");
		const seen: string[] = [];
		await withEnv(undefined, async () => {
			await fetchUsageReport({
				apiKey: "k",
				window: { start: "2026-12-01", end: "2026-12-02", days: 2 },
				fetchImpl: (async (input) => {
					seen.push(String(input));
					return new Response(JSON.stringify({ object: "usage.report", totals: { by_model: [] } }), { status: 200 });
				}) as typeof fetch,
			});
		});
		expect(seen[0]!.startsWith("https://api.nan.builders/v1/usage?")).toBe(true);
		expect(seen[1]).toBe("https://api.nan.builders/dedicated/v1/models");
	});
});
