# NaN decision classifier (`qwen4-35b-a3b-decide`) — verified 2026-12-29

Source: issue #139 provider-side verification against
`https://nan.builders/openapi.json` (schemas `DecisionRequest` /
`SystemOneRequest`) and the live `GET https://api.nan.builders/v1/models` row
`{ id: "qwen4-35b-a3b-decide", mode: "decision", owned_by: "nan" }`; docs
`https://nan.builders/docs/api` checked 2026-12-29. No live probe is re-run by
the test suite.

## Facts

| Cell | Value | Provenance |
| :--- | :---- | :--------- |
| id | `qwen4-35b-a3b-decide` | live `/v1/models` row (2026-12-29) |
| mode / catalog type | `mode: "decision"`; generated `type: "classifier"` | openapi + live row; not a chat model |
| endpoints | `POST /v1/decisions`, `POST /v1/systemone` | openapi.json (2026-12-29) |
| context window | 262,144 tokens | issue #139 measurement (2026-12-29) |
| output | `output_tokens` always `0` | issue #139 measurement (2026-12-29) |
| input | text, image (≤ 8 inline base64 images on `/v1/systemone`) | openapi `SystemOneRequest` |
| billing `/v1/decisions` | 12 credits/M uncached input · 1.2 credits/M cached input · 0 output; reports `usage.input_tokens_details.cached_tokens` | issue #139 measurement (2026-12-29) |
| billing `/v1/systemone` | 12 credits/M input · 0 output; usage carries no `input_tokens_details` | issue #139 measurement (2026-12-29) |
| question types | `choice` (2–26 options), `predicate`/`noul` (binary bool), `score` (0–10 levels) | issue #139 measurement (2026-12-29) |
| body / concurrency | 4 MiB body cap, ≤ 64 questions/request, 5 concurrent per member (`429 rate_limit_exceeded`, `Retry-After: 1`) | issue #139 measurement (2026-12-29) |

## Provider registration contract

- `pi-provider-core@1.12.2` owns the classifier catalog contract: a
  generated `GeneratedModelEntry` with `type: "classifier"` is converted by
  `baselineClassifierModels()` into a pi-ai `ClassifierModel` with
  `api: DECIDER_API` (`"typesafe-system-one"`), `compat: { imageInput: "images", sendImageOptInHeader: false }`,
  and `inputLimits.images.maxPerRequest: 8` forwarded verbatim.
- NaN's `/v1/systemone` is Clef-compatible and accepts both text and image
  questions with `model` mandatory, so the single System One classifier covers
  both routes (`POST {baseUrl}/systemone` with `{ model, state, questions }`;
  images travel as `data:image/...;base64,...` in `images`).
- The provider factory wires
  `classifiers: { "typesafe-system-one": resolveTypesafeSystemOneApi()() }`
  and adds `nanBaselineClassifierModels(source)` to the provider's `models`;
  `getModels()` remains chat-only while `getAllModels()` /
  `findOfType("classifier", "nan", "qwen4-35b-a3b-decide")` resolve the
  classifier. `resolveTypesafeSystemOneApi()` is a soft host-anchored loader —
  a host build without the classifier factory keeps the model listed without a
  `classify` implementation.
- `qwen4-35b-a3b-decide` is also an explicit `NON_CHAT_MODEL_IDS` row (citing
  `https://nan.builders/docs/api`, checked 2026-12-29): the live
  `mode: "decision"` row and the snapshot fallback both keep it out of every
  chat surface (`getModels`, `filterModels`, overlay, served set).
- Fact row: `NAN_MODEL_FACTS["qwen4-35b-a3b-decide"]` carries
  `billingClass: "decision"`, `cost: { input: 12, output: 0, cacheRead: 1.2, cacheWrite: 0 }`,
  context 262,144, input text+image, and the endpoint/billing notes above.

## Config and preference

The core profile names the config file `pi-nan-config.json` (workspace upward,
then pi's agent dir). Defaults are core-owned (`defaultModel: "auto"`,
`router.policy: "default"`, decider `provider: "auto"`): the resolver prefers
an explicit `router.decider` pin, then configured decider candidates, then any
available classifier — so NaN's classifier serves automatically when no other
provider's classifier is configured. Kill-switch without code:
`router.policy: "never"` (no classification spend) or `defaultModel: "off"`;
pin another provider's classifier with
`router.decider: { provider: "<provider>", model: "<classifier-id>" }`.
`/nan-settings` prints the effective values and the resolved config path.
Environment variables follow the core's family pattern: the provider prefix
`NAN_*` first, `PI_CORE_*` as the generic fallback.

## Regression tests

- `test/issue-139-nan-decider-classifier.test.ts` — classifier catalog row,
  provider resolution/wire fixtures, 8-image cap, non-chat exclusion, core
  decider resolution/config vocabulary, `/nan-settings` status, facts and
  docs/changeset checks.
- `test/issue-47-model-facts.test.ts` — facts record includes the classifier
  row; `test/generated-catalog.test.ts`, `test/provider-factory.test.ts`,
  `test/fetch-models.test.ts`, `test/tier-detection.test.ts` pin the unchanged
  25-id chat surface.
