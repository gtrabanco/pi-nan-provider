# Issue #107 — typed programmatic media API (`nanEmbedRaw` / `nanRerankRaw`)

https://github.com/gtrabanco/pi-nan-provider/issues/107

Baseline: `main` @ `c601c4d` (tree clean, `main` == `origin/main`),
`package.json`
**1.10.0** — published (`npm view @gtrabanco/pi-nan-provider version` → `1.10.0`),
so the next unpublished patch is **1.10.1** (S9). `devDependencies` pi-ai /
pi-coding-agent **1.10.0**, Bun 1.4.6. Baseline gates on that tree: `bun test` →
**1020 pass / 0 fail / 6446 expect / 72 files** (8.61 s at host load 5.60);
`bun run typecheck` → exit 0 (PE-001). Computed risk tier: `standard`
(`executable-content`, PE-013) — see `## Risk tier`. Branch
`feat/107-raw-media-api`.

## Objective

Export two per-request primitives from `src/nan-tools.ts` — `nanEmbedRaw` and
`nanRerankRaw` — that return the gateway's parsed payload (`data[].embedding` +
`usage`, `results[].index`/`relevance_score`) instead of the conversation-shaped
summary, re-export them from the package root, and rebuild the existing
`nanEmbed`/`nanRerank` tool runtimes on top of them so no transport line is
duplicated.

## Why

The `nan_embed`/`nan_rerank` execute wrappers must return summaries: six
4096-dimension vectors would flood a context window. But a **programmatic
consumer cannot go through `pi.registerTool`**, and the one consumer that
legitimately needs the raw bytes (`@gtrabanco/pi-nan-agentic-workflow`, PE-009)
re-implements its own POST + parse + base-URL/key resolution against the same two
endpoints. That duplicate is the drift risk this unit removes: one transport,
one auth path, one base-URL validation, two surfaces (S3, S4).

## User outcome

A package consumer writes

```ts
import { nanEmbedRaw, nanRerankRaw } from "@gtrabanco/pi-nan-provider";

const { data, usage } = await nanEmbedRaw({ input: ["a", "b"] });
const vectors = data.map((row) => row.embedding); // number[], no narrowing needed
const { results } = await nanRerankRaw({ query, documents: texts, top_n: 10 });
```

and gets typed payloads without a `pi.registerTool` tool call, a hand-built HTTP
request, or a second copy of the `NAN_API_KEY`/`NAN_BASE_URL` resolution. The
five conversation tools keep behaving exactly as they do today (S5, S6, S8).

## Acceptance criteria

Frozen at cut. Each row names the check that proves it; a criterion with no
proving check is not frozen.

| id  | S#         | Criterion                                                                                                                                                                                                                               | Check                                                                                                                                                                                                                                        |
| :-- | :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S2, S5, S6 | `nanEmbedRaw` and `nanRerankRaw` exist in `src/nan-tools.ts` **and** on the package root surface the READMEs document (`@gtrabanco/pi-nan-provider`), each with exported response types                                                 | `test/issue-107-raw-media-api.test.ts` export group exits 0 (both functions imported from `../src/index.ts` are functions); `rg -c "nanEmbedRaw\|nanRerankRaw" src/index.ts` prints `2`                                                      |
| C2  | S5         | `nanEmbedRaw` returns the parsed float payload (`data[].embedding` numbers, `usage.prompt_tokens`) and sends exactly the body `nanEmbed` sends today: `model: "qwen3-embedding"` plus `encoding_format` only when the caller passes one | embed-raw group exits 0: recorded body deep-equals the pinned shape, returned vector deep-equals the fixture vector; the base64 case records `encoding_format: "base64"` and returns the string                                              |
| C3  | S5         | `nanEmbed` keeps its summary text and still discards the vectors, now by delegating to `nanEmbedRaw`                                                                                                                                    | embed-tool regression group exits 0: the summary string is the pinned literal, the vector numbers appear nowhere in the result, and one transport call is recorded                                                                           |
| C4  | S6         | `nanRerankRaw` returns the reranker's rows typed (`index`, `relevance_score`, echoed `document`) in the gateway's order, without the formatted lines; `nanRerank`'s line format is unchanged                                            | rerank-raw group exits 0 (typed rows + `top_n` forwarded + order preserved); rerank-tool regression group exits 0 (`[0.9876] … orig index 1` literal, `No results` on an empty list)                                                         |
| C5  | S7         | The raw primitives are per-request: one POST per call, every input in that one request, no chunking and no pacing loop                                                                                                                  | batch group exits 0: 8 inputs → exactly `1` recorded call with all 8 in the body                                                                                                                                                             |
| C6  | S8         | The media gate still governs only the tool surface: with the gate off no tool is registered, while the raw functions stay importable and callable                                                                                       | gate group exits 0: `NAN_MEDIA_MCP=0` → `0` registered tools; the same process still performs one successful `nanEmbedRaw` call through the injected transport                                                                               |
| C7  | S5, S6     | Both raw functions inherit `nanRequest`'s transport contract unchanged: Bearer auth, the validated base URL, the explicit no-key error, and the caller's abort signal (no new wrapper, no new error text)                               | transport group exits 0: `Authorization: Bearer …` header recorded, missing key message names `NAN_API_KEY`, a pre-aborted signal records `0` calls, a 401 body surfaces as `NaN API 401: …`                                                 |
| C8  | S9         | Both READMEs document the programmatic surface with heading parity, `CHANGELOG.md` carries `1.10.1`, `package.json` is `1.10.1`, and `AGENTS.md` records the durable fact                                                               | `rg -c "nanEmbedRaw" README.md README.es.md` matches both; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "1.10.1" package.json CHANGELOG.md` matches both; `rg -c "issue #107" AGENTS.md` prints `1` |
| C9  | S1, S9     | The declared gates are clean and the previous media-tool suites are untouched                                                                                                                                                           | `bun test` exits 0 with 0 fail; `bun run typecheck` exits 0; `git diff --name-only main...HEAD` lists neither `test/issue-85-native-media-tools.test.ts` nor `test/issue-88-media-tool-read-controls.test.ts`                                |

## Impact

- `src/nan-tools.ts` — two new exported runtimes plus their types; `nanEmbed`
  and `nanRerank` rebuilt on top of them (delegation only, same output).
- `src/index.ts` — the programmatic re-export block gains the two functions and
  their types; the extension factory and the tool registration path are
  untouched.
- `test/issue-107-raw-media-api.test.ts` (new), `test/decisions.md` (the new-
  corpus justification row the repo asks for).
- `README.md` / `README.es.md` (mirrored section + feature row + badge),
  `CHANGELOG.md`, `package.json` (1.10.1), `AGENTS.md` (durable fact), the
  session entry in `docs/LOGS.md`.

No behaviour of a conversation tool, no wire body, no error string and no
`NAN_*` variable moves (S7, S8, D-107-04).

## Non-goals

- **`label`/`rank` adoption** — the issue lists it explicitly as a follow-up in
  the same package, `unrelated to this change` (S10).
- **The downstream swap** in `pi-nan-agentic-workflow` (its issue #911) — that
  repository changes; this one only exports the capability (S10).
- **A `NanMediaApi` namespace object** — S2 offers it as an alternative to the
  two named functions; two exports are the smaller surface (D-107-07).
- **Batching, pacing, retries, a new timeout knob** — the consumer owns them
  (S7, D-107-04).
- **Widening the root surface beyond the two functions** (`nanRequest`,
  `capText`, the TTS/STT runtimes stay module-level, D-107-08).
- **An `exports` map / a new subpath** — `main` + the existing re-export block is
  the documented surface (D-107-05).

## Future cost

Two more entry points on the root surface: a future rename or removal is a
breaking change for `@gtrabanco/pi-nan-agentic-workflow`, so the pair is
covered by its own suite from day one and the two tool runtimes are the first
(and for now only) consumers, which keeps them from silently drifting away from
the raw shape. The `NanEncodingFormat` conditional type is one level deep with
no recursion; if a third format ever appears it is one more branch in
`NanEmbeddingVector`, not a restructure.

## Applicable tests

- `test/issue-107-raw-media-api.test.ts` — the corpus of this unit.
- `test/issue-85-native-media-tools.test.ts` — the previous behaviour of
  `nanEmbed`/`nanRerank` and the five tool definitions (must pass untouched).
- `test/issue-88-media-tool-read-controls.test.ts` — the transport controls the
  raw functions inherit (must pass untouched).

## Known pre-existing issues

- The `nan_embed` **base64 mode reports a string length as "dimensions"** (the
  summary prints `embedding.length`, which for a base64 payload is characters,
  not floats). Not fixed here: S3–S6 pin "no behavior change for tools", so the
  summary keeps printing what it prints today and the suite pins that literal.
  Recorded so a reader does not mistake the summary for a dimension measurement.
- The published `/embeddings` **response** schema types `embedding` as an array
  only, while its request schema documents the `base64` format — upstream
  documentation gap, not this package's (PE-006, D-107-02).
- The suite runs **8.61 s** at host load 5.60 against the 5 s budget (PE-001).
  Overrun measured before this unit on an unchanged tree; this unit adds one
  fetch-spying suite and no network or filesystem cost.

## Verbatim request (frozen)

- **S1** — owner instruction: `"Apply to this repository: issue #107"`; issue
  title: `typed programmatic media API for package consumers: nanEmbedRaw /
nanRerankRaw (raw vectors & scores without the conversation shaping)`.
- **S2** — issue §What: `Expose a **typed, programmatic media API** alongside
the existing conversation tools, so a package consumer (not an LLM tool call)
can obtain raw embed vectors and rerank scores: `nanEmbedRaw()`and`nanRerankRaw()`in`src/nan-tools.ts`(or one typed`NanMediaApi` export).`
- **S3** — §What, the observed surface: `Today the only surfaces are the
`pi.registerTool()` tools (`nan_embed`, `nan_rerank`), whose execute wrappers
return **context-shaped summaries and discard the vectors by design**` — with
  the quoted `nanEmbed()` body ending `// ← json.data[].embedding parsed then
thrown away`.
- **S4** — §Why this is not a defect: `The summary + truncation is the
**correct decision for a conversation tool** (6 texts × 4096-dim vectors ≈
tens of thousands of tokens would flood the context window). The gap is
different: the one consumer that legitimately needs the raw bytes is
**another package from this same owner**` … `A programmatic consumer cannot
go through `pi.registerTool`.`
- **S5** — §Requested change 1: `**`nanEmbedRaw({ input, encoding_format =
  "float", fetchImpl, signal })`** → returns the parsed `{ data: Array<{
  embedding: number[] }>, usage?: { prompt_tokens: number } }`. Implementation:
extract the existing POST+parse body of `nanEmbed`into it;`nanEmbed`then
calls`nanEmbedRaw` and keeps discarding what a tool must not say. Zero new
transport logic; base-URL validation (`src/base-url.ts`), `NAN_API_KEY`resolution and timeouts keep working through`nanRequest` as today.`
- **S6** — §Requested change 2: `**`nanRerankRaw({ query, documents, top_n,
  fetchImpl, signal })`** → returns `{ results: Array<{ index: number;
  relevance_score: number }> }` typed, instead of the formatted text lines
(same extraction pattern).`
- **S7** — §Requested change 3: `**No batching or pacing inside the provider**
— the consumer owns it (the preset already paces per NaN's documented
limits). Per-request primitive only.`
- **S8** — §Requested change 4: `Gate semantics unchanged: `mediaToolsEnabled()`/`NAN_MEDIA_MCP` governs the *tool* surface; the programmatic export is plain
exported code — a consumer that imports the module has already chosen to use
it.`
- **S9** — release bookkeeping this repository requires of every code change:
  version bump in the same change, `CHANGELOG.md` entry, mirrored READMEs
  (`AGENTS.md` "Version policy"; "README (EN/ES) — mantener sincronizado").
- **S10** — §Consumer, out of scope for this change: `label`/`rank` adoption
  (pi 1.9.0 #12926) `is a follow-up in the same package — unrelated to this
change, listed only for the release-train picture.` The downstream swap of
  `pi-nan-agentic-workflow`'s hand-rolled POST/parse is that package's change,
  not this one.

The issue's §Evidence supplies the pinned facts this unit rests on: the
`nanEmbed`/`nanRerank` bodies as quoted (read first-hand at 1.10.0),
`nan-tool-defs.ts` declaring both tools `deferred` and summary-only by design,
and the downstream consumer `makeOpenAIProvider`
(`packages/agentic-workflow/src/doc/embeddings.mjs` in
`@gtrabanco/pi-nan-agentic-workflow`) as the only in-tree consumer of these
endpoints.

## Scope notes

- **D-107-01 — the raw functions are the implementation, the tools are
  consumers.** `nanEmbedRaw`/`nanRerankRaw` own the POST + parse exactly as it
  is today (same body construction, same `json.data`/`json.results` reads);
  `nanEmbed`/`nanRerank` call them and keep only the presentation logic they
  already have. No transport line is duplicated, and S5's "zero new transport
  logic" holds by construction rather than by review.
- **D-107-02 — the encoding format decides the vector type at compile time.**
  `NanEncodingFormat` is the closed union `"float" | "base64"` (both accepted by
  the published `/embeddings` request schema, PE-006) and `NanEmbeddingVector<F>`
  maps it to `number[]` or `string`. A caller that omits `encoding_format` (the
  documented default `float`) gets `number[]` with no narrowing, and a caller
  that passes a variable of the union type gets the honest `number[] | string`.
  The published **response** schema types `embedding` as an array only — its own
  base64 variant is undocumented there — so the type names what the request asks
  for, not what the schema forgot (PE-006, D-107-06, "Known pre-existing
  issues").
- **D-107-03 — the wire shape is pinned by the schema, the runtime stays
  defensive.** `data` and `results` are declared required (the endpoint's own
  examples always send them, PE-006) while the tool-side reads keep their
  `?? []` guard: a summary that says `0 item(s)` must never become a `TypeError`
  because of a proxy or a future schema change. The types describe the contract;
  the tool does not trust the wire.
- **D-107-04 — no batching, no pacing, no retry, no new timeout knob** (S7, and
  S5's option list). `fetchImpl` and `signal` are the only transport controls,
  and the existing `NAN_TIMEOUT_MS` default still applies through `nanRequest`.
  A consumer that needs per-attempt pacing wraps `fetchImpl`, which is exactly
  what the downstream preset already does.
- **D-107-05 — the export surface is the package root, not a new subpath.**
  `package.json` `main` is `./src/index.ts`, and this package already documents a
  bare-root import for programmatic consumers (`NAN_MODEL_FACTS`,
  README.md:503). Adding an `exports` map would change how pi's loader resolves
  `./src/index.ts`, which is a bigger change than the issue asks for; the raw
  pair joins the existing re-export block instead.
- **D-107-06 — the `encoding_format` default is the schema's, not an
  invention.** The request schema states `"default": "float"`, and the current
  code already omits the field unless the caller passes one. `nanEmbedRaw` does
  the same: omitting it and passing `"float"` are wire-distinguishable today and
  stay so, so no existing caller's bytes move (C2).
- **D-107-07 — no `NanMediaApi` wrapper object.** S2 offers it as an
  alternative ("or one typed `NanMediaApi` export"). Two named exports plus
  their types are the smaller surface, they tree-shake per function, and the
  issue's own reference shapes are two functions. Nothing is lost: a consumer
  that wants a namespace can import it as one.
- **D-107-08 — nothing else is exported.** `nanRequest`, `capText`, the TTS/STT
  runtimes and the read gate stay module-level: the issue asks for the two
  embedding/rerank primitives, and widening the root surface beyond that is
  scope the request did not authorize.

## Risk tier

Computed, never chosen (owner: `skills/execute-phase/references/risk-tiers.md`),
produced by the resolved pin
`@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1`:

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "4 path(s) carry executable content: package.json, src/index.ts, src/nan-tools.ts, …",
	"reason_kind": "executable-content",
	"task_size": {
		"understood": true,
		"contained_risk": "contained",
		"resumable_from_diff": true,
		"ceremony": "unit-doc",
		"verification": "gates"
	},
	"signals": [],
	"paths": {
		"changed": [
			"src/nan-tools.ts",
			"src/index.ts",
			"test/issue-107-raw-media-api.test.ts",
			"test/decisions.md",
			"README.md",
			"README.es.md",
			"CHANGELOG.md",
			"package.json",
			"AGENTS.md",
			"docs/LOGS.md"
		],
		"escalating": ["package.json", "src/index.ts", "src/nan-tools.ts", "test/issue-107-raw-media-api.test.ts"],
		"inert": ["AGENTS.md", "CHANGELOG.md", "README.es.md", "README.md", "docs/LOGS.md", "test/decisions.md"]
	}
}
```

### Planning evidence

| id     | authority-kind         | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | source                                                                                                                                                     | freshness                 | affected-decision-or-obligation |
| :----- | :--------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------ | :------------------------------ |
| PE-001 | measurement            | Baseline gates on `c601c4d`: 1020 pass / 0 fail / 6446 expect / 72 files in 8.61 s (host load 5.60), `bun run typecheck` exit 0, `package.json` 1.10.0, npm's newest published version is 1.10.0                                                                                                                                                                                                                                                                                                                                   | `bun test`, `bun run typecheck`, `bun -e 'console.log(require("./package.json").version)'`, `npm view @gtrabanco/pi-nan-provider version`, `/proc/loadavg` | 2026-12-12 (this unit)    | O10, O12, C9                    |
| PE-002 | pinned-code            | The gap exists as reported: `nanEmbed` parses `{ data, usage }` and returns only a summary string (`src/nan-tools.ts:423-455`), `nanRerank` maps `{ results }` to text lines (`src/nan-tools.ts:457-487`); neither is exported from the package root                                                                                                                                                                                                                                                                               | `src/nan-tools.ts:423-487`, `src/index.ts:131-161`                                                                                                         | 2026-12-12 (this tree)    | O1, O2, O3, C1                  |
| PE-003 | pinned-code            | `nanRequest` is the single transport: Bearer from `NAN_API_KEY`, `resolveValidatedBaseUrl()` (https-only), timeout + caller-signal combination, bounded+capped error bodies (`src/nan-tools.ts:137-196`)                                                                                                                                                                                                                                                                                                                           | `src/nan-tools.ts:137-196`, `src/base-url.ts`                                                                                                              | 2026-12-12 (this tree)    | O7, C7                          |
| PE-004 | pinned-code            | `NanToolOptions` is exactly the transport seam (`fetchImpl`, `signal`) every media runtime already accepts (`src/nan-tools.ts:336-343`), so the raw functions reuse it instead of shaping a second, identical options type                                                                                                                                                                                                                                                                                                         | `src/nan-tools.ts:336-343`                                                                                                                                 | 2026-12-12 (this tree)    | O2, O4, D-107-04                |
| PE-005 | pinned-code            | The package root already re-exports programmatic data for consumers (`NAN_MODEL_FACTS` and friends, and `src/model-facts.ts:45` documents the bare-root import), and `package.json` `main` is `./src/index.ts` with `files: ["src/"]` — the bare-root import is the established surface                                                                                                                                                                                                                                            | `src/index.ts:139-159`, `src/model-facts.ts:45`, `package.json` (`main`, `files`), README.md:503                                                           | 2026-12-12 (this tree)    | O6, O11, D-107-05               |
| PE-006 | docs (upstream schema) | `POST /embeddings` accepts `encoding_format` `enum ["float","base64"]` with `"default": "float"`; the 200 body is `EmbeddingList` (`data[]` of `Embedding {object, index, embedding: number[]}`, `usage {prompt_tokens,total_tokens}`); `POST /rerank` returns `RerankResponse` (`id`, `results[]` of `RerankResult {index, relevance_score, document{text}}`, `meta {billed_units.total_tokens, tokens.input_tokens}`) — the response schema types `embedding` as an array only, so the base64 payload shape is not in the schema | https://nan.builders/openapi.json (`components.schemas.EmbeddingList`, `.Embedding`, `.RerankResponse`, `.RerankResult`, `.Usage`), fetched 2026-12-12     | 2026-12-12                | O2, O4, D-107-02, D-107-06      |
| PE-007 | measurement            | The existing #85 suite pins the two presentation outputs this unit must not move: the embed summary (`2 item(s)`, `4096`, `42`) and the rerank line (`[0.9876] … orig index 1`)                                                                                                                                                                                                                                                                                                                                                    | `test/issue-85-native-media-tools.test.ts:240-283`                                                                                                         | 2026-12-12 (this tree)    | O3, O5, C3, C4                  |
| PE-008 | pinned-code            | The media gate is read live by the registration path only (`registerNativeMediaTools` returns early when `mediaToolsEnabled()` is false, `src/index.ts:88-107`), and nothing in `src/nan-tools.ts` consults it — so an exported runtime is outside the gate by construction, which is what S8 asks for                                                                                                                                                                                                                             | `src/index.ts:88-107`, `src/media-gate.ts`                                                                                                                 | 2026-12-12 (this tree)    | O8, C6                          |
| PE-009 | measurement            | The downstream consumer is real and hand-rolls the request: `makeOpenAIProvider` POSTs `${baseUrl}/embeddings` itself in `@gtrabanco/pi-nan-agentic-workflow` (`packages/agentic-workflow/src/doc/embeddings.mjs:171-186`), and the package declares `@gtrabanco/pi-nan-provider` as a dependency                                                                                                                                                                                                                                  | `/home/agent/projects/agentic-workflow/packages/agentic-workflow/src/doc/embeddings.mjs:171-186`, `packages/pi-nan-agentic-workflow/package.json:56`       | 2026-12-12 (read locally) | O1, C1                          |
| PE-010 | measurement            | `tsconfig.json` typechecks `test/` too (`exclude: ["node_modules", "docs"]`, `strict`, `noUncheckedIndexedAccess`), so a typed read placed in the suite body is compiled by `bun run typecheck` — the compile-time half of C1/C2 lives in the corpus                                                                                                                                                                                                                                                                               | `tsconfig.json`                                                                                                                                            | 2026-12-12 (this tree)    | O1, O6, C1                      |
| PE-011 | measurement            | No `exports` map exists in `package.json`, so a subpath import would need the `.ts` extension and bypass the documented surface; the bare root resolves through `main`                                                                                                                                                                                                                                                                                                                                                             | `package.json` (no `exports` key)                                                                                                                          | 2026-12-12 (this tree)    | O6, D-107-05                    |
| PE-012 | unknown                | Whether the live gateway actually returns string vectors for `encoding_format: "base64"` was **not** measured: the request schema documents the field and its default, the response schema documents only the float shape. The unit forwards whichever format the caller asks for and pins the pass-through with an injected fixture, so no claim about the live payload is made. Owner: this unit (a live probe would spend quota on a pass-through)                                                                              | no local run; `nan.builders/openapi.json` (PE-006)                                                                                                         | 2026-12-12                | D-107-02, D-107-06              |
| PE-013 | tooling                | The computed risk tier for the planned path set is `standard` / `executable-content`, produced by the resolved pin `@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1`                                                                                                                                                                                                                                                                                                                                                           | `bunx @gtrabanco/agentic-workflow@5.1.0-canary.20261211.1 ceremony tier classify --paths …`                                                                | 2026-12-12                | the `## Risk tier` block        |

### Obligations

Shape: `obligation-id | authority-source | affected-use-case-or-invariant | phase | task | implementation-owner | validator | required-evidence | status`.
Phases: `P1` corpus, `P2` embed raw, `P3` rerank raw, `P4` root export +
gate/transport, `P5` docs+version, `P6` verification. Task order is
dependency-topological: the corpus (P1) precedes the surfaces it pins, P2
precedes P3 because the shared type block lands with its first consumer, P4
closes the export surface after both functions exist, and P6 runs after docs.

| obligation-id | authority-source                                                 | affected-use-case-or-invariant                                                                                                                                                      | phase | task | implementation-owner                                                            | validator                                                                                                                                                                                                                                        | required-evidence       | status   |
| :------------ | :--------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :--- | :------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- | :------- |
| O1            | S2, S5, S6, PE-002, PE-009, PE-010                               | The corpus exists **before** the implementation and is RED on the pre-change tree, pinning the export gap                                                                           | P1    | T1   | `test/issue-107-raw-media-api.test.ts`                                          | `bun test test/issue-107-raw-media-api.test.ts` on `c601c4d` exits non-zero, failing the export/embed-raw/rerank-raw/batch groups                                                                                                                | `## Evidence` row (O1)  | verified |
| O2            | S5, PE-004, PE-006, D-107-01, D-107-06                           | `nanEmbedRaw` sends exactly today's body (`model: "qwen3-embedding"`, `input`, `encoding_format` only when passed) and returns the parsed payload instead of a summary              | P2    | T2   | `src/nan-tools.ts` (`nanEmbedRaw`)                                              | embed-raw group exits 0: recorded body deep-equals `{model:"qwen3-embedding", input:[…]}`, the returned vector deep-equals the fixture, `usage.prompt_tokens` is `42`; the base64 case records `encoding_format:"base64"` and returns the string | `## Evidence` row (O2)  | verified |
| O3            | S5, PE-007, D-107-01, D-107-03                                   | `nanEmbed`'s summary text and its vector-discarding behaviour are unchanged, now via `nanEmbedRaw`                                                                                  | P2    | T2   | `src/nan-tools.ts` (`nanEmbed`)                                                 | embed-tool regression group exits 0: the summary equals the pinned literal, no vector number appears in the result, exactly `1` call recorded; `bun test test/issue-85-native-media-tools.test.ts` exits 0                                       | `## Evidence` row (O3)  | verified |
| O4            | S6, PE-006, D-107-01                                             | `nanRerankRaw` returns the typed rows (`index`, `relevance_score`, echoed `document`) in the gateway's order with `top_n` forwarded, without the formatted lines                    | P3    | T3   | `src/nan-tools.ts` (`nanRerankRaw`)                                             | rerank-raw group exits 0: `results` deep-equals the fixture order (`index` 1 then 0), `top_n` appears in the body, and no `[score]` line exists in the return value                                                                              | `## Evidence` row (O4)  | verified |
| O5            | S6, PE-007                                                       | `nanRerank`'s line format and its `No results` fallback are unchanged                                                                                                               | P3    | T3   | `src/nan-tools.ts` (`nanRerank`)                                                | rerank-tool regression group exits 0: the text contains `[0.9876] (orig index 1) b`, and an empty `results` yields `No results`; `bun test test/issue-85-native-media-tools.test.ts` exits 0                                                     | `## Evidence` row (O5)  | verified |
| O6            | S2, S5, S6, PE-005, PE-010, PE-011, D-107-05, D-107-07, D-107-08 | Both functions and their response types are reachable from the package root the READMEs already document, and nothing else is added to that surface                                 | P4    | T4   | `src/index.ts`                                                                  | export group exits 0 (functions imported from `../src/index.ts` are `function`, a typed read of `data[0].embedding` compiles); `bun run typecheck` exits 0; `rg -c "nanEmbedRaw\|nanRerankRaw" src/index.ts` prints `2`                          | `## Evidence` row (O6)  | verified |
| O7            | S5, S6, PE-003                                                   | Both raw functions inherit `nanRequest` unchanged: Bearer auth, validated base URL, explicit no-key error, caller abort, capped error text — no new wrapper and no new error string | P4    | T4   | `src/nan-tools.ts` (delegation; `nanRequest` untouched)                         | transport group exits 0: the `Authorization: Bearer` header is recorded, a missing `NAN_API_KEY` yields the existing explicit message, a pre-aborted signal records `0` calls, a `401` body surfaces as `NaN API 401: …`                         | `## Evidence` row (O7)  | verified |
| O8            | S8, PE-008                                                       | The media gate governs the tool surface only: gate off → `0` registered tools, while a raw call in the same process still reaches the transport                                     | P4    | T4   | `src/index.ts` (registration path untouched), `src/nan-tools.ts` (no gate read) | gate group exits 0: `NAN_MEDIA_MCP=0` → the recorded tool list is empty and `nanEmbedRaw` still performs `1` call; `rg -c "mediaToolsEnabled" src/nan-tools.ts` prints nothing (exit 1)                                                          | `## Evidence` row (O8)  | verified |
| O9            | S7, D-107-04                                                     | One POST per call with every input in it: no batching, no pacing, no retry inside the provider                                                                                      | P4    | T4   | `src/nan-tools.ts`                                                              | batch group exits 0: 8 inputs → exactly `1` recorded call whose body carries all 8, and the call count equals 1 for a single input too                                                                                                           | `## Evidence` row (O9)  | verified |
| O10           | S9, PE-001                                                       | Both deterministic gates are clean and the previously shipped media-tool suites are untouched                                                                                       | P6    | T6   | none (constraint)                                                               | `bun test` exits 0 with 0 fail (wall time and host load reported); `bun run typecheck` exits 0; `git diff --name-only main...HEAD` lists neither `test/issue-85-native-media-tools.test.ts` nor `test/issue-88-media-tool-read-controls.test.ts` | `## Evidence` row (O10) | verified |
| O11           | S9, PE-005                                                       | The programmatic surface is documented in **both** READMEs with identical heading levels, and the suite justification row exists where the repo requires it                         | P5    | T5   | `README.md`, `README.es.md`, `test/decisions.md`                                | `rg -c "nanEmbedRaw" README.md README.es.md` matches both; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0; `rg -c "issue-107-raw-media-api" test/decisions.md` prints `1`                                         | `## Evidence` row (O11) | verified |
| O12           | S9, PE-001                                                       | The version moves to the next unpublished patch, `1.10.1`, with its `CHANGELOG.md` entry and the README badges, and `AGENTS.md` records the durable fact                            | P5    | T5   | `package.json`, `CHANGELOG.md`, `README.md`, `README.es.md`, `AGENTS.md`        | `bun -e 'console.log(require("./package.json").version)'` prints `1.10.1`; `rg -c "1.10.1" CHANGELOG.md README.md README.es.md package.json` matches all four; `rg -c "issue #107" AGENTS.md` prints `1`                                         | `## Evidence` row (O12) | verified |

## Tasks

- **P1** — cut the corpus: `test/issue-107-raw-media-api.test.ts` + the
  `test/decisions.md` row, RED on the pre-change tree (validator:
  `bun test test/issue-107-raw-media-api.test.ts` exits non-zero, failing the
  export, embed-raw, rerank-raw, batch and gate groups while the regression pins
  already pass)
- **P2** — `nanEmbedRaw` + `NanEncodingFormat`/`NanEmbeddingVector`/
  `NanEmbeddingRow`/`NanEmbedRawResponse`/`NanTokenUsage`, and `nanEmbed`
  delegating to it (validator: embed-raw, batch and embed-tool groups exit 0)
- **P3** — `nanRerankRaw` + `NanRerankParams`/`NanRerankRow`/
  `NanRerankRawResponse`, and `nanRerank` delegating to it (validator: rerank-raw
  and rerank-tool groups exit 0)
- **P4** — root re-export in `src/index.ts` and the gate/transport contract
  (validator: export, gate and transport groups exit 0; typecheck exit 0)
- **P5** — docs and version: README EN/ES mirrored programmatic-API section,
  `CHANGELOG.md` `1.10.1`, `package.json` `1.10.1`, `AGENTS.md` bullet
  (validator: C8's `rg`/`diff` checks)
- **P6** — whole-unit verification and the untouched-suites pass (validator:
  `bun test` exits 0, `bun run typecheck` exits 0, the two media-tool suites are
  absent from the diff)

## Evidence

| date       | work                                               | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | checks    |
| :--------- | :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------- |
| 2026-12-12 | baseline (pre-change)                              | `c601c4d`, tree clean: `bun test` → **1020 pass / 0 fail / 6446 expect / 72 files** (8.61 s at host load 5.60); `bun run typecheck` → exit 0; `package.json` 1.10.0; npm newest 1.10.0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ok        |
| 2026-12-12 | §3 fixtures before the real tree                   | The pre-change behaviour the regression groups assert was captured on a `git archive c601c4d` copy in `mktemp -d` scratch before `src/` moved: the embed summary for a 3-float fixture text IDENTICAL to the pinned literal (`Embedded 2 item(s), 3 dimensions, 42 input tokens. Use a dedicated tool to inspect or store the vectors (truncated here for context).`), the base64 summary (`…, 20 dimensions, …` — the pre-existing quirk), both request bodies, `Bearer sk-107`, the rerank lines, `No results`, the no-key message and the 401 message. Scratch removed after the differential                                                                                               | ok        |
| 2026-12-12 | O1 — RED corpus                                    | `bun test test/issue-107-raw-media-api.test.ts` on the unmodified tree → **0 pass / 1 fail / 1 error**, `SyntaxError: Export named 'nanEmbedRaw' not found in module …/src/nan-tools.ts`: the file cannot even link, which is exactly the export gap S2 describes                                                                                                                                                                                                                                                                                                                                                                                                                              | ok        |
| 2026-12-12 | O2/O3 — embed raw + tool regression                | embed-raw group green: one call to `/v1/embeddings`, body deep-equals `{model:"qwen3-embedding", input:["a","b"]}`, `data[0].embedding` deep-equals the fixture, `usage.prompt_tokens` is 42, and the return has no `content` field; the base64 case records `encoding_format:"base64"` and returns the encoded string. embed-tool group green: the summary equals the pinned literal, no vector number appears in it, exactly one call                                                                                                                                                                                                                                                        | ok        |
| 2026-12-12 | O4/O5 — rerank raw + tool regression               | rerank-raw group green: body `{model:"rerank",query,documents,top_n:2}`, `results` indices `[1,0]` in the gateway order with `relevance_score` 0.9876 and the echoed `document.text`, `top_n` omitted when not passed, no formatted lines. rerank-tool group green: `[0.9876] (orig index 1) b\n[0.1234] (orig index 0) a`, and `No results` on an empty list                                                                                                                                                                                                                                                                                                                                  | ok        |
| 2026-12-12 | O6/O7/O8/O9 — export, transport, gate, per-request | export group green: both functions are the same references on `../src/nan-tools.ts` and `../src/index.ts`, and the typed reads of `NanEmbedRawResponse["data"][number]["embedding"]`, `NanEmbedRawResponse<"base64">` and `NanRerankRawResponse["results"][number]["relevance_score"]` compile. transport group green: `Authorization: Bearer sk-107`, the no-key case records 0 calls and names `NAN_API_KEY`, a pre-aborted signal records 0 calls, a 401 surfaces as `NaN API 401: {…}`. gate group green: `NAN_MEDIA_MCP=0` registers 0 tools while `nanEmbedRaw` still performs 1 call; gate on registers the five. batch group green: 8 inputs → 1 call carrying all 8; 1 input → 1 call | ok        |
| 2026-12-12 | §6 differential vs the base commit                 | A probe over every behaviour this unit does not change, run against `git archive c601c4d` and against the working tree, printed **byte-identical** JSON (0 lines differ): embed summary (3-float and base64 cases), both request bodies, the Bearer header, the rerank lines, `No results`, the no-key message and the 401 message                                                                                                                                                                                                                                                                                                                                                             | ok        |
| 2026-12-12 | O11/O12 — docs + version                           | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; `rg -c "nanEmbedRaw" README.md README.es.md` → 4/4; `rg -c "1.10.1" package.json README.md README.es.md CHANGELOG.md` → 1/2/2/1; `bun -e 'console.log(require("./package.json").version)'` → `1.10.1`; `rg -c "issue #107" AGENTS.md` → 1; `rg -c "issue-107-raw-media-api" test/decisions.md` → 1                                                                                                                                                                                                                                                                                                             | ok        |
| 2026-12-12 | O10 — gates                                        | `bun test` → **1038 pass / 0 fail / 6497 expect / 73 files** (3.59 s at host load 2.84); `bun run typecheck` → exit 0; `git diff --name-only c601c4d HEAD` lists neither `test/issue-85-native-media-tools.test.ts` nor `test/issue-88-media-tool-read-controls.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                       | ok        |
| 2026-12-12 | Repository indexes — empty                         | No roadmap and no fix index exist in this clone: `rg -l "ROADMAP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | FIX_INDEX | fix-index" --iglob '!node_modules' -g '!bun.lock' .`matches only`docs/LOGS.md`and three unit-doc/external-verify prose files — no index file and no emitter to run. Recorded as`empty`: nothing was hand-written and nothing was removed | ok  |

## Progress log

2026-12-12 05:07 — intent resolved from repository state (issue #107 OPEN, no unit dir, no branch, gap present at `src/nan-tools.ts:423-487`) → `proceed` — next: freeze the ledgers and the computed risk tier

2026-12-12 05:08 — ledgers cut (`S1..S10`, `C1..C9`, `PE-001..PE-013`, `O1..O12`) and `unit-doc validate` green → `4c10245` (P1 corpus + ledgers) — next: prove the corpus RED, then implement `nanEmbedRaw`

2026-12-12 05:09 — RED proven (`0 pass / 1 fail / 1 error`, the export cannot link) and P2–P4 implemented with every group green → `9e01a21` — next: docs, version and the ledger closure

2026-12-12 05:12 — §6 differential byte-identical against the base tree, READMEs mirrored, CHANGELOG/version/AGENTS updated, obligations closed → the commit after `9e01a21` — next: owner review as the external verifier

## Next

Hand the diff to the owner as the external verifier: three commits (`4c10245`
test corpus + ledgers, `9e01a21` implementation, the docs/version commit), the
gates above, and the differential receipt. Push and the PR are the owner's call;
nothing is pending inside the unit.

## References

- Issue: https://github.com/gtrabanco/pi-nan-provider/issues/107
- Applying workflow: `skills/aw-local-apply/SKILL.md` (train 5.0.1), portable
  projection; resolved CLI pin
  `@gtrabanco/agentic-workflow@5.1.0-canary.20261211.1`.
- Ledger row contracts: `skills/pre-execution-review/references/LEDGERS.md`;
  risk tiers: `skills/execute-phase/references/risk-tiers.md`.
- Upstream schema: https://nan.builders/openapi.json (`/embeddings`, `/rerank`).
- Consumer: `@gtrabanco/pi-nan-agentic-workflow`
  `packages/agentic-workflow/src/doc/embeddings.mjs` (`makeOpenAIProvider`).
