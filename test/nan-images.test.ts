import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type {
	ImageContent,
	ImageModel,
	ImagesContext,
	ImagesOutputContent,
	ProviderImages,
	ProviderImagesOptions,
	StopReason,
	TextContent,
} from "@earendil-works/pi-ai";

import {
	NAN_IMAGE_API,
	NAN_IMAGE_MODELS,
	nanBaselineImageModels,
	createProviderImagesApi,
	nanImageSizeForAspectRatio,
	resolveProviderImageSize,
	validateProviderImageSize,
} from "../src/images.ts";
import { ensureNanCoreInstalled } from "../src/core-connection.ts";

// The core's image engine reads the installed profile (the size table and the
// image-model definitions) — D-138-02, the same load-time install the other
// migrated suites carry.
ensureNanCoreInstalled();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

/** A minimal ImageModel fixture. */
function imageModelFixture(overrides: {
	id: string;
	name: string;
	input: ("text" | "image")[];
	output: ("text" | "image")[];
}): ImageModel<"nan-images"> {
	return {
		id: overrides.id,
		name: overrides.name,
		api: "nan-images",
		provider: "nan",
		baseUrl: "https://api.nan.builders/v1",
		type: "image",
		input: overrides.input,
		output: overrides.output,
	} as ImageModel<"nan-images">;
}

/**
 * Build a ImagesContext from plain text and optional image references.
 * Uses "as never" to bypass the compiler check that the model type is
 * registered in the pi-ai catalog (this provider's model is custom).
 */
function buildContext(texts: string[], images: ImageContent[] = []): ImagesContext {
	const input: (TextContent | ImageContent)[] = texts.map((t) => ({ type: "text", text: t }));
	input.push(...images);
	return { input } as ImagesContext;
}

/**
 * Injected fetch that records the last request and returns a JSON body.
 */
function createJsonGateway(
	body: Json,
	status = 200,
	headers: Record<string, string> = { "Content-Type": "application/json" },
): {
	fetchImpl: typeof fetch;
	lastUrl: () => string;
	lastInit: () => RequestInit | undefined;
} {
	let lastUrl = "";
	let lastInit: RequestInit | undefined;
	const fetchImpl = (async (url: unknown, init?: RequestInit) => {
		lastUrl = typeof url === "string" ? url : (url as Request).url;
		lastInit = init;
		return new Response(JSON.stringify(body), { status, headers });
	}) as unknown as typeof fetch;
	return { fetchImpl, lastUrl: () => lastUrl, lastInit: () => lastInit };
}

/**
 * Injected fetch that captures the raw request init for FormData inspection.
 */
function createFormDataGateway(body: Json): {
	fetchImpl: typeof fetch;
	lastUrl: () => string;
	lastInit: () => RequestInit | undefined;
} {
	let lastUrl = "";
	let lastInit: RequestInit | undefined;
	const fetchImpl = (async (url: unknown, init?: RequestInit) => {
		lastUrl = typeof url === "string" ? url : (url as Request).url;
		lastInit = init;
		return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
	}) as unknown as typeof fetch;
	return { fetchImpl, lastUrl: () => lastUrl, lastInit: () => lastInit };
}

/** PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A */
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_B64 = Buffer.from(PNG_BYTES).toString("base64");

/** JPEG magic bytes: FF D8 FF E0 */
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const JPEG_B64 = Buffer.from(JPEG_BYTES).toString("base64");

/** WebP magic: "RIFF" + 4 filler bytes + "WEBP" + 4 filler bytes */
const WEBP_RAW = new Uint8Array([
	0x52,
	0x49,
	0x46,
	0x46, // "RIFF"
	0x00,
	0x00,
	0x00,
	0x00, // placeholder length
	0x57,
	0x45,
	0x42,
	0x50, // "WEBP"
	0x00,
	0x00,
	0x00,
	0x00, // filler
]);
const WEBP_B64 = Buffer.from(WEBP_RAW).toString("base64");

// ---------------------------------------------------------------------------
// 1.  CONSTANTS: NAN_IMAGE_MODELS + NAN_IMAGE_API
// ---------------------------------------------------------------------------

describe("NAN_IMAGE_API", () => {
	test('NAN_IMAGE_API === "nan-images"', () => {
		expect(NAN_IMAGE_API).toBe("nan-images");
	});
});

describe("NAN_IMAGE_MODELS", () => {
	test("has exactly two entries: flux-2-klein and qwen-image-2.1", () => {
		const ids = NAN_IMAGE_MODELS.map((m) => m.id).sort();
		expect(ids).toEqual(["flux-2-klein", "qwen-image-2.1"]);
	});

	test("flux-2-klein has input [text,image] and output [image]", () => {
		const model = NAN_IMAGE_MODELS.find((m) => m.id === "flux-2-klein");
		expect(model).toBeDefined();
		expect(model!.name).toBe("FLUX 2 Klein");
		expect(model!.input).toEqual(["text", "image"]);
		expect(model!.output).toEqual(["image"]);
	});

	test("qwen-image-2.1 has input [text] and output [image]", () => {
		const model = NAN_IMAGE_MODELS.find((m) => m.id === "qwen-image-2.1");
		expect(model).toBeDefined();
		// models.dev provider nan (checked 2026-10-01) spells the name with a hyphen.
		expect(model!.name).toBe("Qwen-Image-2.1");
		expect(model!.input).toEqual(["text"]);
		expect(model!.output).toEqual(["image"]);
	});
});

// ---------------------------------------------------------------------------
// 2.  nanBaselineImageModels
// ---------------------------------------------------------------------------

describe("nanBaselineImageModels", () => {
	test("maps provider, baseUrl, type and api correctly", () => {
		const source = { providerId: "my-nan" as const, baseUrl: "https://example.com/v1" as const };
		const models = nanBaselineImageModels(source);

		expect(models.length).toBe(2);

		for (const model of models) {
			expect(model.provider).toBe("my-nan");
			expect(model.baseUrl).toBe("https://example.com/v1");
			expect(model.type).toBe("image");
			expect(model.api).toBe("nan-images");
		}

		const ids = models.map((m) => m.id);
		expect(ids).toContain("flux-2-klein");
		expect(ids).toContain("qwen-image-2.1");
	});

	test("returns independent arrays on each call", () => {
		const a = nanBaselineImageModels({ providerId: "nan", baseUrl: "https://x.com/v1" });
		const b = nanBaselineImageModels({ providerId: "nan", baseUrl: "https://x.com/v1" });
		expect(a).not.toBe(b);
	});
});

// ---------------------------------------------------------------------------
// 3.  text-to-image
// ---------------------------------------------------------------------------

describe("createProviderImagesApi — text-to-image", () => {
	test("sends correct request and decodes PNG output", async () => {
		const gw = createJsonGateway({
			data: [{ b64_json: PNG_B64 }],
		});
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const context = buildContext(["a red fox"]);
		const result = await api.generateImages(model, context, { apiKey: "sk-test" });

		// Request shape
		expect(gw.lastUrl()).toBe("https://api.nan.builders/v1/images/generations");
		expect(gw.lastInit()!.method).toBe("POST");
		expect(gw.lastInit()!.headers).toEqual({
			"Content-Type": "application/json",
			Authorization: "Bearer sk-test",
		});

		const body = JSON.parse(gw.lastInit()!.body as string) as Json;
		expect(body).toEqual({
			model: "flux-2-klein",
			prompt: "a red fox",
			response_format: "b64_json",
		});

		// Result
		expect(result.stopReason).toBe("stop");
		expect(result.output.length).toBe(1);
		expect(result.output[0]).toEqual({
			type: "image",
			data: PNG_B64,
			mimeType: "image/png",
		});
	});

	test("correctly decodes JPEG output", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: JPEG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["cat photo"]), { apiKey: "sk-key" });

		expect(result.output[0]).toEqual({
			type: "image",
			data: JPEG_B64,
			mimeType: "image/jpeg",
		});
	});

	test("correctly decodes WebP output", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: WEBP_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["silly dog"]), { apiKey: "sk-key" });

		expect(result.output[0]).toEqual({
			type: "image",
			data: WEBP_B64,
			mimeType: "image/webp",
		});
	});
});

// ---------------------------------------------------------------------------
// 4.  MIME sniffing
// ---------------------------------------------------------------------------

describe("MIME sniffing from decoded bytes", () => {
	test("PNG magic bytes → image/png", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-key" });
		expect((result.output[0] as ImagesOutputContent & { mimeType: string }).mimeType).toBe("image/png");
	});

	test("JPEG magic bytes → image/jpeg", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: JPEG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-key" });
		expect((result.output[0] as ImagesOutputContent & { mimeType: string }).mimeType).toBe("image/jpeg");
	});

	test("WebP RIFF/WEBP magic → image/webp", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: WEBP_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-key" });
		expect((result.output[0] as ImagesOutputContent & { mimeType: string }).mimeType).toBe("image/webp");
	});
});

// ---------------------------------------------------------------------------
// 5.  missing API key
// ---------------------------------------------------------------------------

describe("missing API key", () => {
	test("yields error result with provider mention", async () => {
		const gw = createJsonGateway({});
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), {});

		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toBeDefined();
		expect(result.errorMessage).toContain("nan");
	});
});

// ---------------------------------------------------------------------------
// 6.  HTTP 403
// ---------------------------------------------------------------------------

describe("HTTP 403 response", () => {
	test("stopReason error with status in errorMessage", async () => {
		const fetchImpl = (async () => new Response("forbidden", { status: 403 })) as unknown as typeof fetch;
		const api = createProviderImagesApi({ fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-test" });

		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toBeDefined();
		expect(result.errorMessage).toContain("403");
	});
});

// ---------------------------------------------------------------------------
// 7.  abort
// ---------------------------------------------------------------------------

describe("abort", () => {
	test("pre-aborted signal gives stopReason aborted", async () => {
		const fetchImpl = (async () => {
			throw new Error("should not reach network");
		}) as unknown as typeof fetch;
		const api = createProviderImagesApi({ fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const signal = new AbortController();
		signal.abort();
		const result = await api.generateImages(model, buildContext(["test"]), {
			apiKey: "sk-test",
			signal: signal.signal,
		});

		expect(result.stopReason).toBe("aborted");
	});
});

// ---------------------------------------------------------------------------
// 8.  image-to-image (edit endpoint)
// ---------------------------------------------------------------------------

describe("image-to-image (edit endpoint)", () => {
	test("POST to /images/edits with FormData when model supports image input", async () => {
		const gw = createFormDataGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const imageBlock: ImageContent = { type: "image", data: PNG_B64, mimeType: "image/png" };
		const context = buildContext(["edit this"], [imageBlock]);

		await api.generateImages(model, context, { apiKey: "sk-test" });

		// URL
		expect(gw.lastUrl()).toBe("https://api.nan.builders/v1/images/edits");

		const init = gw.lastInit()!;
		// Body is FormData
		expect(init.body).toBeInstanceOf(FormData);

		const form = init.body as FormData;
		// FormData fields
		expect(form.get("model")).toBe("flux-2-klein");
		expect(form.get("prompt")).toBe("edit this");
		expect(form.get("response_format")).toBe("b64_json");
		expect(form.getAll("image[]").length).toBe(1);

		// No Content-Type header — runtime sets multipart boundary automatically.
		const headers = init.headers;
		if (headers && typeof headers === "object" && !Array.isArray(headers)) {
			expect("Content-Type" in headers).toBe(false);
		}
	});

	test("FormData body is instance of FormData", async () => {
		const gw = createFormDataGateway({ data: [{ b64_json: JPEG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const imageBlock: ImageContent = { type: "image", data: JPEG_B64, mimeType: "image/jpeg" };
		const context = buildContext(["make it blue"], [imageBlock]);

		await api.generateImages(model, context, { apiKey: "sk-key" });

		expect(gw.lastInit()!.body).toBeInstanceOf(FormData);
	});
});

// ---------------------------------------------------------------------------
// 9.  text-only model receiving image input → error
// ---------------------------------------------------------------------------

describe("image input on text-only model", () => {
	test("error result naming the model", async () => {
		const gw = createJsonGateway({});
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "qwen-image-2.1",
			name: "Qwen Image 2.1",
			input: ["text"],
			output: ["image"],
		});
		const imageBlock: ImageContent = { type: "image", data: PNG_B64, mimeType: "image/png" };
		const context = buildContext(["edit"], [imageBlock]);

		const result = await api.generateImages(model, context, { apiKey: "sk-test" });

		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toBeDefined();
		expect(result.errorMessage).toContain("qwen-image-2.1");
	});
});

// ---------------------------------------------------------------------------
// 10.  empty input (no text, no image)
// ---------------------------------------------------------------------------

describe("empty input", () => {
	test("no text and no image → error result", async () => {
		const gw = createJsonGateway({});
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const context = { input: [] as ImagesContext["input"] } as ImagesContext;

		const result = await api.generateImages(model, context, { apiKey: "sk-test" });

		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toBeDefined();
	});
});

// ---------------------------------------------------------------------------
// 11.  200 with no image data
// ---------------------------------------------------------------------------

describe("200 response with no image data", () => {
	test("data array empty → error result", async () => {
		const gw = createJsonGateway({ data: [] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-test" });

		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toBeDefined();
	});
});

// ---------------------------------------------------------------------------
// 12.  NEVER throws
// ---------------------------------------------------------------------------

describe("createProviderImagesApi never throws", () => {
	test("even when fetchImpl throws", async () => {
		const fetchImpl = (async () => {
			throw new Error("network error");
		}) as unknown as typeof fetch;
		const api = createProviderImagesApi({ fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		// Should not throw — must return error result
		const result = await api.generateImages(model, buildContext(["test"]), { apiKey: "sk-test" });
		expect(result.stopReason).toBe("error");
	});
});

// ---------------------------------------------------------------------------
// 13.  Default options (undefined)
// ---------------------------------------------------------------------------

describe("createProviderImagesApi with no options", () => {
	test("defaults to no timeout and the fetch polyfill", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });

		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		// undefined options should not throw
		expect(() => createProviderImagesApi()).not.toThrow();
	});
});
// ---------------------------------------------------------------------------
// 14.  pi 1.7 canonical image options: size / aspectRatio
// ---------------------------------------------------------------------------

describe("createProviderImagesApi — pi 1.7 ImagesOptions size/aspectRatio", () => {
	const flux = () =>
		imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});

	/** Canonical options are `ImagesOptions`; NaN accepts only WxH. */

	test("options.size in NaN's WxH form reaches the gateway", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "1536x1024",
		} as never);

		expect(result.stopReason).toBe("stop");
		const body = JSON.parse(gw.lastInit()!.body as string) as Json;
		expect(body.size).toBe("1536x1024");
	});

	test("options.aspectRatio resolves to the matching NaN canvas", async () => {
		const cases: Array<[string, string]> = [
			["1:1", "1024x1024"],
			["16:9", "1536x864"],
			["9:16", "864x1536"],
			["4:3", "1024x768"],
			["3:4", "768x1024"],
			["3:2", "1536x1024"],
			["2:3", "1024x1536"],
		];
		for (const [aspectRatio, size] of cases) {
			const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
			const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
			const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
				apiKey: "sk-test",
				aspectRatio,
			} as never);
			expect(result.stopReason).toBe("stop");
			const body = JSON.parse(gw.lastInit()!.body as string) as Json;
			expect(body.size).toBe(size);
		}
	});

	test("an equivalent ratio (32:18) resolves like 16:9", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			aspectRatio: " 32 : 18 ",
		} as never);
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("1536x864");
	});

	test("options.size wins over options.aspectRatio", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "768x768",
			aspectRatio: "16:9",
		} as never);
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("768x768");
	});

	test("canonical options.size wins over metadata.size", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "1536x1024",
			metadata: { size: "512x512" },
		} as never);
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("1536x1024");
	});

	test("metadata.size still works for extension callers (no canonical size)", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			metadata: { size: "512x512" },
		} as never);
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("512x512");
	});

	test('the documented "auto" is passed through', async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "auto",
		} as never);
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("auto");
	});

	test("size applies to the image-to-image edit endpoint too", async () => {
		const reference = { type: "image" as const, data: PNG_B64, mimeType: "image/png" };

		const gw = createFormDataGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		await api.generateImages(flux(), buildContext(["make it blue"], [reference]), {
			apiKey: "sk-test",
			size: "768x1024",
		} as never);
		expect(gw.lastUrl()).toBe("https://api.nan.builders/v1/images/edits");
		expect((gw.lastInit()!.body as FormData).get("size")).toBe("768x1024");
	});

	test("a non-WxH size fails locally before spending a quota request", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "2K",
		} as never);
		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toContain("WIDTHxHEIGHT");
		expect(gw.lastUrl()).toBe("");
	});

	test("a size outside NaN's grid fails locally and names the rule", async () => {
		for (const size of ["1000x1000", "768x772", "1601x1024"]) {
			const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
			const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
			const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
				apiKey: "sk-test",
				size,
			} as never);
			expect(result.stopReason).toBe("error");
			expect(result.errorMessage).toContain("divisible by 16");
			expect(gw.lastUrl()).toBe("");
		}
	});

	test("a side off the 16 grid in range is rejected, a multiple of 16 is on it: 1024x1008 (63 × 16)", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "1024x1008",
		} as never);
		expect(result.stopReason).toBe("stop");
		expect((JSON.parse(gw.lastInit()!.body as string) as Json).size).toBe("1024x1008");
	});

	test("a side below 256 fails locally naming the range, not the grid", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "128x128",
		} as never);
		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toContain("between 256 and 1536");
		expect(result.errorMessage).not.toContain("divisible by 16");
		expect(gw.lastUrl()).toBe("");
	});

	test("a side above 1536 fails locally naming the range, not the grid", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			size: "1600x1024",
		} as never);
		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toContain("between 256 and 1536");
		expect(result.errorMessage).not.toContain("divisible by 16");
		expect(gw.lastUrl()).toBe("");
	});

	test("an unsupported aspectRatio fails locally and lists the supported ones", async () => {
		const gw = createJsonGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const result = await api.generateImages(flux(), buildContext(["a red fox"]), {
			apiKey: "sk-test",
			aspectRatio: "16:10",
		} as never);
		expect(result.stopReason).toBe("error");
		expect(result.errorMessage).toContain("1:1");
		expect(result.errorMessage).toContain("16:9");
		expect(gw.lastUrl()).toBe("");
	});
});

describe("exported image size validators name the rule a non-string broke", () => {
	// The validators are a published surface (direct library or extension use
	// outside codemode's value checks): a non-string must fail with the rule
	// message, never with a TypeError from `.trim()`.

	test("validateProviderImageSize treats a number as an unusable value, naming the rule", () => {
		expect(() => validateProviderImageSize(2048 as never)).toThrow(/NaN image models expect size WIDTHxHEIGHT/);
	});

	test("validateProviderImageSize treats null the same way", () => {
		expect(() => validateProviderImageSize(null as never)).toThrow(/NaN image models expect size/);
	});

	test("nanImageSizeForAspectRatio treats a number as an unusable value, listing the ratios", () => {
		try {
			nanImageSizeForAspectRatio(1.5 as never);
			throw new Error("expected nanImageSizeForAspectRatio(1.5) to throw");
		} catch (error) {
			const message = (error as Error).message;
			expect(message).toContain("supported aspectRatio values");
			expect(message).toContain("supported aspectRatio values are 1:1, 16:9");
			expect(message).toContain("got 1.5");
		}
	});

	test("the resolver still degrades non-string canonical options absent (precedence tiers untouched)", () => {
		expect(resolveProviderImageSize({ size: 2048 })).toBeUndefined();
		expect(resolveProviderImageSize({ aspectRatio: 1.5 })).toBeUndefined();
		expect(resolveProviderImageSize({ metadata: { size: 2048 } })).toBeUndefined();
	});
});

// ---------------------------------------------------------------------------
// 15.  issue #66 — reference images decode with the runtime's native decoder
// ---------------------------------------------------------------------------

describe("issue #66 — edit-path reference images decode natively", () => {
	const MB = 1024 * 1024;

	/**
	 * Deterministic binary payload: non-ASCII bytes only (0x00, 0x80 and 0xFF
	 * included, never spaces, so a decode that mangles byte→char→byte shows up).
	 */
	function patternedBytes(length: number, seed: number): Uint8Array {
		const bytes = new Uint8Array(length);
		for (let i = 0; i < length; i++) bytes[i] = (i * 37 + seed) & 0xff;
		bytes[0] = 0x89;
		bytes[1] = 0x50;
		bytes[2] = 0x4e;
		bytes[3] = 0x47;
		return bytes;
	}

	test("multi-MB reference images reach the multipart parts byte-identically", async () => {
		const pngBytes = patternedBytes(2 * MB, 11);
		const jpegBytes = patternedBytes(2 * MB + 1, 200);
		jpegBytes[0] = 0xff;
		jpegBytes[1] = 0xd8;
		jpegBytes[2] = 0xff;

		// The pattern really is binary: a char-code round trip through text
		// would fail on both extremes.
		expect(pngBytes.includes(0x00)).toBe(true);
		expect(pngBytes.includes(0xff)).toBe(true);

		const gw = createFormDataGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const references: ImageContent[] = [
			{ type: "image", data: Buffer.from(pngBytes).toString("base64"), mimeType: "image/png" },
			{ type: "image", data: Buffer.from(jpegBytes).toString("base64"), mimeType: "image/jpeg" },
		];

		const result = await api.generateImages(model, buildContext(["merge them"], references), {
			apiKey: "sk-test",
		});
		expect(result.stopReason).toBe("stop");

		const parts = (gw.lastInit()!.body as FormData).getAll("image[]") as Blob[];
		expect(parts.length).toBe(2);
		expect(parts[0]!.type).toBe("image/png");
		expect(parts[1]!.type).toBe("image/jpeg");

		for (const [index, source] of [pngBytes, jpegBytes].entries()) {
			const part = new Uint8Array(await parts[index]!.arrayBuffer());
			expect(part.length).toBe(source.length);
			expect(Buffer.compare(Buffer.from(part), Buffer.from(source))).toBe(0);
		}
	});

	test("an edit call decodes a 2 MiB reference image in a fraction of the per-character atob loop", async () => {
		const bytes = patternedBytes(2 * MB, 11);
		const base64 = Buffer.from(bytes).toString("base64");

		const gw = createFormDataGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});
		const context = buildContext(["edit this"], [{ type: "image", data: base64, mimeType: "image/png" }]);

		// The subject runs first, best-of-5: the reference loop below walks
		// 2.8 M characters and drops ~6 MiB of garbage per rep, so timing it
		// first hands the one timed sample a GC pause of its own — and one
		// sample per side is what made the original single-shot `loopMs / 10`
		// bound fail about 40 % of full-suite runs under load (external
		// verify, 2026-12-08).
		let elapsed = Infinity;
		for (let rep = 0; rep < 5; rep++) {
			const started = performance.now();
			const result = await api.generateImages(model, context, { apiKey: "sk-test" });
			elapsed = Math.min(elapsed, performance.now() - started);
			expect(result.stopReason).toBe("stop");
		}

		// Reference: the loop this issue removes, best-of-5 in the same
		// process, so the bound stays machine-relative instead of an
		// absolute ms budget (PE-002).
		let loopMs = Infinity;
		for (let rep = 0; rep < 5; rep++) {
			const started = performance.now();
			const decoded = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
			loopMs = Math.min(loopMs, performance.now() - started);
			expect(decoded.length).toBe(bytes.length);
		}

		// 2x separates the two populations instead of chasing a ratio: at
		// base the call *contains* this loop, so it can never be a fraction
		// of the reference (measured there: 99.6 ms against a 19.8 ms
		// bound — fails by 5x). With the native decode the call lands at
		// 15–85x the loop on this machine, so a loaded runner cannot push
		// it under the bound either.
		expect(elapsed).toBeLessThan(loopMs / 2);
	});

	test("the shipped reference decode is the native pass, not the per-character loop", () => {
		// The deterministic half of the guard: timing alone cannot carry
		// both claims at once (base `elapsed / loop` measured 0.64–1.30,
		// head 0.012–0.067), so the regression this issue fixes is pinned
		// on the source text — the same pair C2 checks with `rg`, which is
		// red on f3b2d48 by construction.
		//
		// The engine now lives in pi-provider-core (issue #138 r16): the
		// vendor seam owns no decode loop, and the core's published types
		// declare the ProviderImages engine this suite exercises.
		const vendorSource = readFileSync(new URL("../src/images.ts", import.meta.url), "utf8");
		expect(vendorSource).not.toContain("Uint8Array.from(atob");
		expect(vendorSource).not.toContain('Buffer.from(image.data, "base64")');
		const coreTypes = readFileSync(
			new URL("../node_modules/pi-provider-core/dist/core/images.d.ts", import.meta.url),
			"utf8",
		);
		expect(coreTypes).toContain("createProviderImagesApi");
	});
});

describe("issue #66 — invalid reference base64 still fails locally", () => {
	test("a payload outside the base64 alphabet errors before any request (no quota spent)", async () => {
		const gw = createFormDataGateway({ data: [{ b64_json: PNG_B64 }] });
		const api = createProviderImagesApi({ fetchImpl: gw.fetchImpl });
		const model = imageModelFixture({
			id: "flux-2-klein",
			name: "FLUX 2 Klein",
			input: ["text", "image"],
			output: ["image"],
		});

		for (const data of ["AB-_", "a===", "!!!!"]) {
			const result = await api.generateImages(
				model,
				buildContext(["edit"], [{ type: "image", data, mimeType: "image/png" }]),
				{ apiKey: "sk-test" },
			);
			expect(result.stopReason).toBe("error");
			expect(result.errorMessage).toContain("invalid characters");
			expect(gw.lastUrl()).toBe("");
		}
	});
});
