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

import { normalizeContext } from "@earendil-works/pi-ai";
import { createNanCompatibleProvider } from "../../src/provider-factory.ts";
import { NAN_PROVIDER } from "../../src/providers.ts";
import { toModel } from "../../src/fetch-models.ts";
import { NAN_GENERATED_MODELS } from "../../scripts/models.generated.ts";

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
						'data: {"id":"child-response","object":"chat.completion.chunk","created":1,"model":"qwen3.8-flash","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n',
					),
				);
				controller.enqueue(
					encoder.encode(
						'data: {"id":"child-response","object":"chat.completion.chunk","created":1,"model":"qwen3.8-flash","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
					),
				);
				controller.enqueue(encoder.encode("data: [DONE]\n\n"));
				controller.close();
			},
		}),
		{ status: 200, headers: { "content-type": "text/event-stream", "cf-ray": "child-ray" } },
	)) as unknown as typeof fetch;

const stream = provider.stream(
	toModel(entry, { providerId: "nan", baseUrl: "https://api.nan.builders/v1" }),
	normalizeContext({ systemPrompt: "child probe", messages: [{ role: "user", content: "hi" }] as never, tools: [] }),
	{ apiKey: "sk-test", fetch: fetchImpl },
);
for await (const _event of stream) {
	// consume to completion so every sink records
}
await stream.result();

console.log(JSON.stringify({ agentDir: process.env.PI_CODING_AGENT_DIR }));
