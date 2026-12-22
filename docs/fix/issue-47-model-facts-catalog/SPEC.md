# Issue #47 — exported, typed, provenance-carrying model-facts catalog

https://github.com/gtrabanco/pi-nan-provider/issues/47

The provider already knows the NaN fleet's limits and quirks, but most of that
knowledge lives in README prose and comments. This unit promotes it into a
frozen, typed, per-model facts record exported from the package entry point, and
adds the capability facts the catalog never carried (tool-calling protocol,
`max_tokens` semantics, thinking-budget support, cache mode, billing class,
cold-prompt ceiling, parallel tool calls, structured output).

Applied inline under the repo's own workflow. Intent resolved `proceed`
(fresh application, no prior phase state) on the latest verified base — see
`## Log`.

## Verbatim request (frozen)

Only change applied to the quoted text: markdown table pipe escapes (`\|`) are
rendered as `|`. No wording, ordering or punctuation was altered.

- **S1**: "Apply to this repository: issue #47"
- **S2**: "The package already knows a lot about the NaN fleet — context windows, max output, costs, reasoning ladders, per-model compat quirks — but a big part of that knowledge lives in **README prose and inline comments**, not as data a consumer can read. Issues like #16, #18, #34/#36 or the thinkingLevelMap work (#16/#19) turned measured NaN behaviour into _words_; that is enough for pi itself, but not for the growing set of consumers that want to make run-level decisions from model facts: agent harnesses, cost planners, context packers, lane schedulers, dashboards."
- **S3**: "This issue proposes promoting that knowledge into an **exported, typed, provenance-carrying model-facts catalog**, and adding the missing capability facts (tool calling protocol, structured output, caching mode, billing class…) that enable any user to optimize their own runs — not just pi, and not just one downstream package."
- **S4**: "**Facts only, no policy.** The package exports what a model _is_ (context window, tool protocol, billing class). How a consumer _uses_ it (batches N phases per context, picks a routing ladder) is the consumer's vocabulary and stays theirs — exporting policy here would couple the provider to one downstream project's grammar."
- **S5**: "**Provenance per cell**, the same rule `scripts/generate-models.ts` already enforces: every number traces to models.dev, the NaN docs, or a dated measurement. New facts enter through the existing manual-override path (the one that carried `compat` and `thinkingLevelMap`) with their source note attached."
- **S6**: "**Two-layer contract stays intact.** Everything below is generated-fallback data re-applied by the read-time overlay (the #19/#32 guarantee). No new runtime dependency on the live endpoint beyond what the provider already has."
- **S7**: "`contextWindow`, `maxTokens`, `cost` pair (input/cacheRead/cacheWrite)" … "✅ carried; needs a public export path (see "Public export" below)"
- **S8**: "reasoning (`reasoning`, `reasoningEffortValues`, `thinkingLevelMap`)" … "✅"
- **S9**: "`compat` (max-token field, streaming usage, finish-reason, escape hatches)" … "✅ documented in README §How it works"
- **S10**: "| `toolCalling` | `"openai-tools" | "xml" | "unmeasured"` | Which tool protocol the model's tool calling rides on. OpenAI `tools` is the harness executor loops drive; XML-only models fare fine for single-shot text but not for native tool loops. | NaN docs / OpenAPI `capabilities[]`; today spelled out in downstream consumers' tables, transcribed **by hand** from the same public docs |"
- **S11**: "| `maxTokensSemantics` | `"bounds-total" | "bounds-visible-answer" | "unmeasured"` | Whether `max_tokens` caps reasoning+answer or only the visible answer (reasoning bills on top). Pairs with `compat.maxTokensField`. Today: README notes for `qwen3.8-max`, the #34→#36 history, and the measured 13,376-token reasoning overrun on `deepseek-v4-flash`. | issues #16, #34, #36; docs 2026-11-17 |"
- **S12**: "| `thinkingBudget` | `"honoured" | "ignored" | "unmeasured"` | Whether the gateway honours a `thinking_budget` on the model. Today: prose only (honoured on `qwen3.8-flash`, not on `qwen3.8-max`). | README §Reasoning controls |"
- **S13**: "| `coldCeilingTokens` | `number | "unmeasured"` (per model) | Measured token ceiling for **cold** (uncached) requests before the Cloudflare 120 s Proxy Read Timeout answers `524`. Measured once globally (~208k tokens answered / ~220k and ~286k → 524, 2026-10-01) and applied to every model via the `NAN_COLD_CACHE_CEILING_TOKENS` constant; promote to a per-model field and keep the measurement date attached. | issue #18 |"
- **S14**: "| `cacheMode` | `"automatic" | "opt-in" | "unsupported" | "unmeasured"` | Whether the prompt cache engages automatically (then `cost.cacheRead < cost.input` means a real discount) or needs an opt-in (`prompt_cache_key`-style). Combined with the existing rate pair, this lets a consumer tell _real savings_ from _flat caching_. Evidence in repo: cold/warm measurements of #18 and `/nan-usage` cached-token reporting. | issue #18, #35, `src/usage.ts` |"
- **S15**: "| `billingClass` | `"quota-only" | "credit-standard" | "credit-larger"` | NaN bills "larger model" credits faster; the quota-only cluster models bill nothing. Today this map lives in README prose and is **re-transcribed by hand** in at least one downstream package. | README §Models (larger models note), NaN quota docs |"
- **S16**: "| `parallelToolCalls` | `boolean | "unmeasured"` | Whether the model can emit several tool calls per assistant turn — decides whether an agent loop can fan out per turn. Not measured yet: ship as `unmeasured` rather than a guess. | — |"
- **S17**: "| `structuredOutput` | `boolean | "unmeasured"` | Whether the model honours a `response_format` JSON constraint (machine envelopes, extractors, evals). Same posture: `unmeasured` until measured per model. | — |"
- **S18**: "Deliberately **not** exported as data: rate limits / concurrency (NaN does not document them and a guessed value is worse than none — noted as a future field the day the gateway publishes them), and per-token USD cost (the credit-pool decision documented in §Models stands)."
- **S19**: "`ts\n// facts only — plain data, no pi-ai Model objects\nexport { NAN_MODEL_FACTS } from "./model-facts.ts";\nexport type { NanModelFacts } from "./model-facts.ts";\n`"
- **S20**: "A single frozen record keyed by model id, one entry per billed model, every field typed and membership-pinned. Anyone can then do `import { NAN_MODEL_FACTS } from "@gtrabanco/pi-nan-provider"` and read the fleet without reaching into `scripts/` internals. Optionally also emit a `model-facts.json` at pack time for consumers in other runtimes."
- **S21**: "1. `toolCalling`: confirm the docs/OpenAPI `capabilities[]` as the authoritative source for every id, and whether any current model is truly XML-only vs merely unpublished — the value list above assumes the docs distinguish the two."
- **S22**: "2. `cacheMode`/`coldCeilingTokens`: are per-model measurements wanted, or is the global ceiling + a per-model `unmeasured` acceptable until each model is actually probed?"
- **S23**: "3. Naming: `NAN_MODEL_FACTS` vs a JSON snapshot vs both — any existing consumer in mind that would pin one shape?"

## Acceptance criteria

One observable criterion per `S#`, each naming the check that proves it.

| id  | S#                       | Criterion                                                                                                                                                                                                                                                                                               | Check                                                                                                                                                                                        |
| :-- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1                       | The issue is applied on the latest verified base, no unrequested behaviour change: full suite and typecheck green on a branch cut from the published pi 1.6.0 head.                                                                                                                                     | `bun test` exits 0; `bun run typecheck` exits 0                                                                                                                                              |
| C2  | S2, S3                   | The facts live as data, not prose: a consumer reads every carried and new fact per model from the exported record with no README parsing and no `scripts/` internals.                                                                                                                                   | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C3  | S4                       | Facts only: the record carries no policy (no batching/routing/ladder fields) and no pi Model plumbing (`api`, `baseUrl`, `provider`, `type`); the exported key set is pinned exactly.                                                                                                                   | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C4  | S5                       | Every exported cell has a provenance id from the closed source set, and every source id resolves in `NAN_MODEL_FACTS_META.sources` to a citation naming a URL and/or a dated measurement; a new fact cannot be declared without a source (build-time guard).                                            | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C5  | S6                       | The catalog is derived from the shipped generated catalog plus the manual facts layer: importing it performs no network call, and the provider registration path (`baselineModels`/`toModel`) is byte-identical to base.                                                                                | `bun test test/issue-47-model-facts.test.ts` exits 0; differential vs base in `## Evidence`                                                                                                  |
| C6  | S7                       | `contextWindow`, `maxTokens`, `cost` (all four rates), `input`, `reasoning` per entry are exactly the generated-catalog values.                                                                                                                                                                         | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C7  | S8                       | `reasoningEffortValues` and `thinkingLevelMap` per entry equal the generated-catalog values (empty array / empty map where none is declared).                                                                                                                                                           | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C8  | S9                       | `compat` per entry equals the generated-catalog compat object, including the per-model `maxTokensField`.                                                                                                                                                                                                | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C9  | S10, S21                 | `toolCalling` is populated for all 13 models from the docs' own `capabilities` wording: `xml` for `qwen3.8-flash`, `qwen3.6`, `gemma4`; `openai-tools` for the other ten; no `unmeasured` cell.                                                                                                         | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C10 | S11, S12                 | `maxTokensSemantics` is `bounds-visible-answer` on `qwen3.8-max` and `bounds-total` everywhere else (including `qwen3.8-flash`, whose 2026-11-18 probe beats the stale docs); `thinkingBudget` is `honoured` on `qwen3.6`/`gemma4`/`qwen3.8-flash`, `ignored` on `qwen3.8-max`, `unmeasured` elsewhere. | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C11 | S13, S22                 | Per the owner's answer (option A): `coldCeilingTokens` is `"unmeasured"` on every entry, and the measured endpoint-wide ceiling is exported separately as `NAN_ENDPOINT_FACTS.coldCacheCeilingTokens = 200000` with its `2026-10-01` date and a scope note saying it is not a model capability.         | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C12 | S14                      | `cacheMode` is `automatic` on the eleven models with a published cache rate in the NaN model guide and `unmeasured` on `qwen3.6`/`gemma4`; no cell claims `opt-in` or `unsupported` without evidence.                                                                                                   | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C13 | S15                      | `billingClass` is `credit-larger` on exactly the six models the docs label "credits · larger model" and `credit-standard` on the other seven.                                                                                                                                                           | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C14 | S16, S17                 | `parallelToolCalls` is `unmeasured` on every entry (nothing measured); `structuredOutput` is `true` only where the docs document `json_object`/`json_schema` for that model and `unmeasured` where they are silent.                                                                                     | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C15 | S18                      | The record exports no rate-limit/concurrency field and no per-token USD price beyond the pinned-zero `cost` rates the catalog already carries.                                                                                                                                                          | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C16 | S19                      | `NAN_MODEL_FACTS` and `NanModelFacts` are exported from the package entry point (`src/index.ts`), not only from an internal module.                                                                                                                                                                     | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C17 | S20                      | One entry per billed chat model (13), keyed by id, deep-frozen so a consumer cannot mutate the catalog; no non-chat endpoint id appears.                                                                                                                                                                | `bun test test/issue-47-model-facts.test.ts` exits 0                                                                                                                                         |
| C18 | S20, S23                 | No `model-facts.json` snapshot is emitted: the typed export is the shipped surface (S23 leaves the shape open, no consumer pins a JSON file).                                                                                                                                                           | `bash -c '! rg -q "model-facts.json" package.json scripts src'` exits 0                                                                                                                      |
| C19 | repo AGENTS.md           | The generated catalog still regenerates with the facts guards in place and the committed catalog is unchanged by this unit.                                                                                                                                                                             | `bun run generate-models` on a scratch copy leaves `scripts/models.generated.ts` values identical; `bun test` exits 0                                                                        |
| C20 | repo AGENTS.md + D-47-01 | README.md and README.es.md document the export with the same structure; CHANGELOG carries the entry; `package.json` is 1.6.1 with matching badges; full gate green.                                                                                                                                     | `bash -c 'rg -q "NAN_MODEL_FACTS" README.md README.es.md && rg -q "1.6.1" package.json CHANGELOG.md'` exits 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0 |

## Scope notes (assumptions marked as assumptions)

- **Owner decision A (S13/S22, answered 2026-11-23):** the cold ceiling is
  endpoint-wide, so `coldCeilingTokens` is `"unmeasured"` per model and the
  measured number ships as `NAN_ENDPOINT_FACTS` with its date and scope. The
  package's own classifier already says the ceiling is "NOT a model capability"
  (`src/context-overflow-classifier.ts`), so a per-model number would be a
  fabricated per-model claim.
- **S21 resolved by research, not by a new assumption:** the docs _do_
  distinguish the protocols ("Tool calling (function calling)" vs "Tool calling
  (XML format)"), so no `unmeasured` cell is needed.
- **S17 (structured output) posture revised by evidence:** the issue wrote
  "`unmeasured` until measured per model"; the NaN docs now document
  `json_object`/`json_schema` per model, so a documented boolean is a fact, not
  a guess. Where the docs are silent the cell stays `unmeasured`.
- **S23 resolved to the typed export only:** S20's `model-facts.json` is
  explicitly optional and no consumer is named; adding a packed file would be
  surface nobody asked for.
- **Assumption:** `reasoningEffortValues` keeps its existing catalog meaning
  (empty array = the parameter is accepted but the model manages its depth), so
  the facts record exports it unchanged rather than inventing a new sentinel.
- **Assumption:** "one entry per billed model" means the 13 chat models the
  generated catalog carries; the seven non-chat endpoints (embedding, rerank,
  TTS, STT, image, video) stay out, exactly like the runtime catalog (issue
  #15's `NON_CHAT_MODEL_IDS` invariant).
- No live gateway probe is run for this unit; every value traces to the docs,
  the model guide, or a measurement already recorded in the repo (`#36`).

## Log

- 2026-11-23 — Unit opened from issue #47. Intent resolved `proceed`: fresh
  application, no prior unit dir. Base resolved from state: `main` (`b8fcdd9`,
  package 1.5.8, pi 1.5.1) is two commits behind the verified pi 1.6.0 head
  `origin/chore/pi-sdk-1.6.0` (`6fcc0b1`, package 1.6.0 on npm, `node_modules`
  already 1.6.0); branching on stale `main` would publish below the registry, so
  the unit branches from that head. Baseline gate green there: `477 pass / 0
fail / 2185 expect / 40 files`, typecheck exit 0.
- 2026-11-23 — Ambiguity resolved before code: the issue's open question 2
  (`coldCeilingTokens`) was put to the owner with the repo evidence that the
  200,000 is not a model capability; owner chose **A** (per-model `unmeasured`
  - exported endpoint fact). Research settled questions 1 and 3 (docs
    distinguish the tool protocols; naming is pinned by S19/S20, no JSON snapshot).
- 2026-11-23 — Ledgers frozen at cut (`planning-obligations.md` O1–O12,
  `planning-evidence.md` PE-001–PE-012), criteria C1–C20, version target 1.6.1.

- 2026-11-23 — P1 (RED): `test/issue-47-model-facts.test.ts` failed before any
  implementation (`Cannot find module '../scripts/model-facts.ts'`; 0 pass /
  1 fail / 1 error). Two corpus defects were corrected in the same RED phase,
  before implementation: the builder call sites were missing the override-keys
  argument, and the citation check asserted a URL/date for the three
  note-pointing ids (`override`, `compat`, `catalog-cost`), whose citation is
  the entry's own `notes` by design. One validator defect was corrected: C20/O13
  froze a literal-title heading diff, which cannot pass on a translated README
  (it diffs at base too); it now compares the heading level sequence.
- 2026-11-23 — P2/P3: `src/model-facts-core.ts` (value unions, `NAN_FACT_SOURCES`
  citation table, builder guards, deep freezer — kept free of catalog imports so
  the generator can never validate against a stale generated file),
  `scripts/model-facts.ts` (13 declarations), and the generator validation hook.
- 2026-11-23 — P4: `src/model-facts.ts` projection (single frozen record +
  `NAN_ENDPOINT_FACTS` + meta) and the `src/index.ts` export; corpus green.
- 2026-11-23 — P5: README EN/ES section and Features row, CHANGELOG 1.6.1,
  `package.json` 1.6.1, both badges, AGENTS bullet.
- 2026-11-23 — P6: full gate green, scratch regeneration validates the facts
  layer without touching the committed catalog, base-vs-head registration
  capture identical except the package version header.

- 2026-11-23 — Correction batch D-47-02 (owner order: "triage and fix those
  that deserve to fix"; external-verify receipt of the same date, 0 blockers /
  4 advisories): A1 the `NanModelFacts` comment drops the false "NaN does not
  publish rate limits" premise (the docs' Rate limits section exists, checked
  2026-11-23) and states the absence as the S18/C15 scope decision; A2/A3 amend
  PE-001/PE-006 wording to the actual card bullets/rows (exported values
  unchanged); A4 freezes `NAN_FACT_SOURCES`, red-first. Unit `decisions.md`
  created with the `path-protection-records@1` justification+approval rows the
  checkpoint gate required (it did not exist at cut) and with D-47-01
  reconstructed from the cut evidence — O13/C20 cited it but it was never
  recorded. Frozen S18 text keeps its stale premise by contract (verbatim
  request) and is reported in the handoff, not edited.

## Evidence

| date       | work                                      | proof                                                                                                                                                                                                                                                                                                                                   | checks |
| :--------- | :---------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-11-23 | baseline (pre-change)                     | `bun test` → 477 pass / 0 fail / 2185 expect / 40 files; `bun run typecheck` → exit 0 at `6fcc0b1`                                                                                                                                                                                                                                      | ok     |
| 2026-11-23 | RED corpus                                | `bun test test/issue-47-model-facts.test.ts` → 0 pass / 1 fail / 1 error (`Cannot find module '../scripts/model-facts.ts'`) before implementation                                                                                                                                                                                       | ok     |
| 2026-11-23 | O1–O11                                    | `bun test test/issue-47-model-facts.test.ts` → 52 pass / 0 fail / 822 expect (export path, key-set pin, carried cells, documented matrix, provenance, freezing, builder guards, determinism)                                                                                                                                            | ok     |
| 2026-11-23 | O11 guards (build path)                   | scratch copy with one declaration renamed: `bun run generate-models` → exit 1, message names both sides (`hy4-flash: catalog model has no facts declaration in scripts/model-facts.ts` and `hy4-flash-removed-for-guard-check: declared in scripts/model-facts.ts but absent from the catalog`), and the catalog file was not rewritten | ok     |
| 2026-11-23 | O12 differential                          | base `6fcc0b1` copy vs head: `baselineModels`/`toModel`/`mergeLiveWithGenerated` JSON capture identical after normalising the package version in `X-Pi-Provider` (the only diff); base copy `bun test` → 477 pass / 0 fail / 2185 expect / 40 files                                                                                     | ok     |
| 2026-11-23 | O14 full gate                             | `bun test` → 529 pass / 0 fail / 3007 expect / 41 files (delta = exactly the 52 new tests, zero base test changed or lost); `bun run typecheck` → exit 0                                                                                                                                                                                | ok     |
| 2026-11-23 | C19 regeneration                          | scratch `bun run generate-models` → `model-facts catalog validated (13 models)`; diff against the committed catalog = `fetchedAt` plus models.dev's renamed `extras.family` values only, no capability value changed; the committed `scripts/models.generated.ts` was left untouched                                                    | ok     |
| 2026-11-23 | O13 docs validators                       | `bash -c 'rg -q "NAN_MODEL_FACTS" README.md README.es.md && rg -q "1.6.1" package.json CHANGELOG.md'` → exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → exit 0; both badges `version-1.6.1`                                                                                                             | ok     |
| 2026-11-23 | C18 no JSON snapshot                      | `bash -c '! rg -q "model-facts.json" package.json scripts src'` → exit 0                                                                                                                                                                                                                                                                | ok     |
| 2026-11-23 | correction batch D-47-02 (A4 red-first)   | RED before the freeze: `bun test test/issue-47-model-facts.test.ts` → 52 pass / 1 fail, the failure being the new `the citation table itself is frozen…` case; GREEN after → 53 pass / 0 fail / 824 expect                                                                                                                              | ok     |
| 2026-11-23 | correction batch full gate                | `bun test` → 530 pass / 0 fail / 3009 expect / 41 files (delta = exactly the 1 new test); `bun run typecheck` → exit 0                                                                                                                                                                                                                  | ok     |
| 2026-11-23 | correction batch shared-code differential | scratch copy (mktemp) `bun run generate-models` → exit 0, `model-facts catalog validated (13 models)`; regenerated-vs-committed diff = the same `fetchedAt` + models.dev `extras.family` hunks as the pre-batch scratch run, no capability value; live tree untouched throughout                                                        | ok     |
| 2026-11-23 | correction batch validators re-run        | O13 rg pair → exit 0; heading-level diff → exit 0; C18 → exit 0; sibling sweep: `does not publish them` absent from code, the only remaining `NaN does not document` hit is the frozen S18 verbatim quote (SPEC.md:38)                                                                                                                  | ok     |
