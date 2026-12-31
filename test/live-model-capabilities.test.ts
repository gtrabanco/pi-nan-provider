/**
 * Live capability discovery from `GET /v1/models`.
 *
 * NaN's OpenAI-compatible model list carries more than ids: `mode`,
 * `max_input_tokens` and `max_output_tokens` (verified 2026-12-04 against
 * https://api.nan.builders/v1/models with an `sk-` key). Those are the
 * provider's own numbers, so they beat both the committed snapshot and
 * models.dev for the models the endpoint describes — and a model NaN launches
 * before any package update gets its real limits instead of the 128K/4K
 * placeholder.
 *
 * `GET /api/agents/models` (the JSON the NaN CLI reads) is NOT usable here:
 * it answers 401 `session_required` for API keys, which only work for
 * inference, `/v1/runs` and four read-only dashboard routes.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { NAN_GENERATED_MODELS } from "../scripts/models.generated.ts";
import {
	applyLiveCapabilities,
	applyOverlay,
	nanBaselineModels,
	nanBuildOverlayMap,
	listLiveModelIds,
	listLiveModels,
	nanMergeLiveWithGenerated,
	resetLiveCapabilities,
	nanResolveCatalog,
	setLiveCapabilities,
	UNKNOWN_MODEL_LIMITS,
} from "../src/fetch-models.ts";

const SOURCE = { providerId: "nan", baseUrl: "https://api.nan.builders/v1" } as const;

function jsonFetch(body: unknown, status = 200): typeof fetch {
	return (async () =>
		new Response(typeof body === "string" ? body : JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		})) as unknown as typeof fetch;
}

/** Real shape measured on 2026-12-04 (trimmed to the rows that matter). */
const LIVE_PAYLOAD = {
	object: "list",
	data: [
		{ id: "hy4-flash", object: "model", mode: "chat", max_input_tokens: 1_000_000, max_output_tokens: 64_000 },
		{ id: "qwen3-embedding", object: "model", mode: "embedding" },
		{ id: "glm5.3-flash", object: "model", mode: "chat", max_input_tokens: 1_048_576 },
		{ id: "deepseek-v4-flash", object: "model", mode: "chat", max_input_tokens: 1_048_576, max_output_tokens: 393_216 },
		{ id: "qwen3.6", object: "model" },
		{ id: "kokoro", object: "model", mode: "audio_speech" },
		{ id: "rerank", object: "model", mode: "rerank" },
		{ id: "whisper", object: "model", mode: "audio_transcription" },
		{ id: "flux-2-klein", object: "model" },
	],
};

afterEach(() => {
	resetLiveCapabilities();
});

describe("listLiveModels", () => {
	test("parses mode and both token limits, ignoring rows without usable values", async () => {
		const models = await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch(LIVE_PAYLOAD) });
		expect(models).toBeDefined();
		const byId = new Map(models!.map((m) => [m.id, m]));
		expect(byId.get("hy4-flash")).toEqual({
			id: "hy4-flash",
			mode: "chat",
			contextWindow: 1_000_000,
			maxTokens: 64_000,
		});
		// No max_output_tokens on the payload: the field stays absent, not 0.
		expect(byId.get("glm5.3-flash")).toEqual({
			id: "glm5.3-flash",
			mode: "chat",
			contextWindow: 1_048_576,
		});
		// A row with no capability fields is still a model (id only).
		expect(byId.get("qwen3.6")).toEqual({ id: "qwen3.6" });
	});

	test("drops non-numeric and non-positive limits instead of trusting them", async () => {
		const models = await listLiveModels({
			baseUrl: SOURCE.baseUrl,
			fetchImpl: jsonFetch({
				data: [
					{ id: "a", max_input_tokens: "1048576", max_output_tokens: null },
					{ id: "b", max_input_tokens: -1, max_output_tokens: 0 },
				],
			}),
		});
		expect(models).toEqual([{ id: "a" }, { id: "b" }]);
	});

	test("listLiveModelIds stays the id-only view of the same payload", async () => {
		const ids = await listLiveModelIds({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch(LIVE_PAYLOAD) });
		expect(ids).toEqual(LIVE_PAYLOAD.data.map((m) => m.id));
	});

	test("an unusable payload yields undefined so callers keep the snapshot", async () => {
		expect(await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch({ data: [] }) })).toBeUndefined();
		expect(await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch({ data: "nope" }) })).toBeUndefined();
		expect(await listLiveModels({ baseUrl: SOURCE.baseUrl, fetchImpl: jsonFetch({}, 500) })).toBeUndefined();
	});
});

describe("nanMergeLiveWithGenerated — live limits fill the gap", () => {
	test("an unknown chat model gets the endpoint's real limits, never the placeholder", () => {
		const merged = nanMergeLiveWithGenerated(["future-model"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "future-model", mode: "chat", contextWindow: 2_097_152, maxTokens: 262_144 },
		]);
		expect(merged.unknown).toEqual(["future-model"]);
		const model = merged.models[0]!;
		expect(model.contextWindow).toBe(2_097_152);
		expect(model.maxTokens).toBe(262_144);
		// Capabilities the endpoint does not report stay unclaimed.
		expect(model.reasoning).toBe(false);
		expect(model.input).toEqual(["text"]);
	});

	test("a live model with no reported limits keeps the placeholder defaults", () => {
		const merged = nanMergeLiveWithGenerated(["bare-model"], SOURCE, NAN_GENERATED_MODELS, [{ id: "bare-model" }]);
		expect(merged.models[0]!.contextWindow).toBe(UNKNOWN_MODEL_LIMITS.contextWindow);
		expect(merged.models[0]!.maxTokens).toBe(UNKNOWN_MODEL_LIMITS.maxTokens);
	});

	test("live limits correct the committed snapshot for catalogued ids", () => {
		// hy4: the snapshot (docs, 2026-11-17) says 1,048,576 / 65,536; the
		// endpoint answers 1,000,000 / 64,000. Both are "real", the endpoint's
		// is the one the gateway enforces, and it is the smaller pair.
		const merged = nanMergeLiveWithGenerated(["hy4"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "hy4", mode: "chat", contextWindow: 1_000_000, maxTokens: 64_000 },
		]);
		const model = merged.models[0]!;
		expect(model.contextWindow).toBe(1_000_000);
		expect(model.maxTokens).toBe(64_000);
		// Everything else still comes from the catalog entry.
		expect(model.reasoning).toBe(true);
		expect(model.input).toEqual(["text", "image"]);
		expect(model.thinkingLevelMap?.off).toBe("none");
	});

	test("the endpoint's output ceiling is never second-guessed by the snapshot", () => {
		// deepseek-v4-flash: issue #20 pinned 32,768 on 2026-10-02 because the
		// gateway 403'd above ~256k. Re-measured 2026-12-04, max_tokens 393,216
		// answers HTTP 200, so the endpoint's number is the truth there (the only
		// measured pin is mimo-v2.6-flash's 2^20 clamp, issue #101).
		const merged = nanMergeLiveWithGenerated(["deepseek-v4-flash"], SOURCE, NAN_GENERATED_MODELS, [
			{ id: "deepseek-v4-flash", mode: "chat", contextWindow: 1_048_576, maxTokens: 393_216 },
		]);
		const model = merged.models[0]!;
		expect(model.maxTokens).toBe(393_216);
		expect(model.contextWindow).toBe(1_048_576);
	});

	test("a model the endpoint declares non-chat never becomes a chat model", () => {
		const merged = nanMergeLiveWithGenerated(
			["qwen3-embedding", "kokoro", "future-tts"],
			SOURCE,
			NAN_GENERATED_MODELS,
			[
				{ id: "qwen3-embedding", mode: "embedding" },
				{ id: "kokoro", mode: "audio_speech" },
				{ id: "future-tts", mode: "audio_speech", contextWindow: 8_192 },
			],
		);
		expect(merged.models).toEqual([]);
		expect(merged.nonChat).toEqual(["qwen3-embedding", "kokoro", "future-tts"]);
	});
});

describe("nanResolveCatalog wires the endpoint through", () => {
	test("a brand-new chat model reaches the registry with real limits", async () => {
		const resolved = await nanResolveCatalog(SOURCE, {
			fetchImpl: jsonFetch({
				data: [
					{ id: "future-model", mode: "chat", max_input_tokens: 2_097_152, max_output_tokens: 262_144 },
					{ id: "qwen3.6", mode: "chat" },
				],
			}),
		});
		const fresh = resolved.models.find((m) => m.id === "future-model")!;
		expect(fresh.contextWindow).toBe(2_097_152);
		expect(fresh.maxTokens).toBe(262_144);
		expect(resolved.unknownIds).toEqual(["future-model"]);
	});

	test("the discovered limits survive the read-time overlay (issue #19 intact)", async () => {
		const resolved = await nanResolveCatalog(SOURCE, {
			fetchImpl: jsonFetch({
				data: [{ id: "hy4", mode: "chat", max_input_tokens: 1_000_000, max_output_tokens: 64_000 }],
			}),
		});
		// The overlay maps every id back to the committed catalog entry. Without
		// the live-capability layer it would restore 1,048,576 / 65,536 and undo
		// what the endpoint just said.
		const overlay = nanBuildOverlayMap(SOURCE);
		const overlaid = applyOverlay(resolved.models[0]!, overlay);
		expect(overlaid.contextWindow).toBe(1_000_000);
		expect(overlaid.maxTokens).toBe(64_000);
		expect(overlaid.reasoning).toBe(true);
	});

	test("an unknown id survives the overlay with its discovered limits", async () => {
		const resolved = await nanResolveCatalog(SOURCE, {
			fetchImpl: jsonFetch({
				data: [{ id: "future-model", mode: "chat", max_input_tokens: 2_097_152, max_output_tokens: 262_144 }],
			}),
		});
		const overlaid = applyOverlay(resolved.models[0]!, nanBuildOverlayMap(SOURCE));
		expect(overlaid.contextWindow).toBe(2_097_152);
		expect(overlaid.maxTokens).toBe(262_144);
	});

	test("a failed live fetch leaves the snapshot untouched", async () => {
		const resolved = await nanResolveCatalog(SOURCE, { fetchImpl: jsonFetch({}, 503) });
		expect(resolved.liveIds).toBeUndefined();
		expect(resolved.models).toEqual(nanBaselineModels(SOURCE));
	});
});

describe("setLiveCapabilities / applyLiveCapabilities", () => {
	test("applyLiveCapabilities is a no-op for models outside the chat api", () => {
		setLiveCapabilities([{ id: "flux-2-klein", mode: "chat", contextWindow: 1, maxTokens: 1 }]);
		const image = { id: "flux-2-klein", api: "nan-images", type: "image" } as const;
		expect(applyLiveCapabilities(image)).toBe(image);
	});

	test("the discovered map is replaced wholesale, never merged across refreshes", () => {
		setLiveCapabilities([{ id: "a", mode: "chat", contextWindow: 10, maxTokens: 5 }]);
		setLiveCapabilities([{ id: "b", mode: "chat", contextWindow: 20, maxTokens: 6 }]);
		const model = { id: "a", api: "openai-completions", contextWindow: 1, maxTokens: 1 } as never;
		expect(applyLiveCapabilities(model)).toBe(model);
	});
});
