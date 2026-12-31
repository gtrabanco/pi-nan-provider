/**
 * One NaN turn through the real provider with the DEFAULT sidecar sinks, driven
 * by `test/issue-77-agent-dir-isolation.test.ts` in a child process.
 *
 * The point is the sink path, not the answer: the HTTP attempt sink, the
 * response-ray sink and the provider wiring are the ones a real session uses, so
 * whatever this script writes lands wherever `getAgentDir()` resolves. With the
 * preloaded isolation that is a temp dir; without it, the developer's real
 * `~/.pi/agent/` sidecars.
 *
 * No network: fetch is injected.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeContext } from "@earendil-works/pi-ai";
import { createNanCompatibleProvider } from "../../src/provider-factory.ts";
import { NAN_PROVIDER } from "../../src/providers.ts";
import { nanToModel } from "../../src/fetch-models.ts";
import { NAN_GENERATED_MODELS } from "../../scripts/models.generated.ts";
import { ensureNanCoreInstalled } from "../../src/core-connection.ts";
import { httpAttemptsFile, responseRaysFile } from "pi-provider-core";

ensureNanCoreInstalled();
const HTTP_ATTEMPTS_FILE = httpAttemptsFile();
const RESPONSE_RAYS_FILE = responseRaysFile();

/**
 * The canary id announced by every streamed chunk. The isolation test scans the
 * developer's real sidecars for it, so a row this turn wrote can be attributed
 * to this turn while a row written by a live pi session never carries it.
 */
const CHILD_RESPONSE_ID = "child-response";

const entry = NAN_GENERATED_MODELS.find((model) => model.id === "qwen3.8-flash");
if (!entry) throw new Error("generated catalog is missing qwen3.8-flash");

const provider = await createNanCompatibleProvider(NAN_PROVIDER);
const fetchImpl = (async () =>
	new Response(
		new ReadableStream({
			start(controller) {
				const encoder = new TextEncoder();
				controller.enqueue(
					encoder.encode(
						`data: {"id":"${CHILD_RESPONSE_ID}","object":"chat.completion.chunk","created":1,"model":"qwen3.8-flash","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n`,
					),
				);
				controller.enqueue(
					encoder.encode(
						`data: {"id":"${CHILD_RESPONSE_ID}","object":"chat.completion.chunk","created":1,"model":"qwen3.8-flash","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n`,
					),
				);
				controller.enqueue(encoder.encode("data: [DONE]\n\n"));
				controller.close();
			},
		}),
		{ status: 200, headers: { "content-type": "text/event-stream", "cf-ray": "child-ray" } },
	)) as unknown as typeof fetch;

const stream = provider.stream(
	nanToModel(entry, { providerId: "nan", baseUrl: "https://api.nan.builders/v1" }),
	normalizeContext({ systemPrompt: "child probe", messages: [{ role: "user", content: "hi" }] as never, tools: [] }),
	{ apiKey: "sk-test", fetch: fetchImpl },
);
for await (const _event of stream) {
	// consume to completion so every sink records
}
await stream.result();

// Report what this turn actually wrote, so the caller can attribute the rows:
// the positive half (they landed inside the isolation) and the negative half
// (the real sidecars carry none of them) both read this report.
const agentDir = process.env.PI_CODING_AGENT_DIR ?? "";
const readSidecar = (name: string): string => {
	try {
		return readFileSync(join(agentDir, name), "utf8");
	} catch {
		return "";
	}
};
const attempts = readSidecar(HTTP_ATTEMPTS_FILE);
const rays = readSidecar(RESPONSE_RAYS_FILE);
const countRows = (text: string): number => text.split("\n").filter((line) => line.length > 0).length;

console.log(
	JSON.stringify({
		agentDir,
		marker: CHILD_RESPONSE_ID,
		attemptRows: countRows(attempts),
		rayRows: countRows(rays),
		attemptMarker: attempts.includes(CHILD_RESPONSE_ID),
		rayMarker: rays.includes(CHILD_RESPONSE_ID),
	}),
);
