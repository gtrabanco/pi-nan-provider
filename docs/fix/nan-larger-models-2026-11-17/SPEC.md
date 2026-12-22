# NaN catalog update — `qwen4-max` and `hy4-flash`, plus the 2026-11-17 documented limits

Applied with `/aw-local-apply` (owner instruction S4). No GitHub issue exists
for this change: the ledger lives in this topic directory (`nan-larger-models-2026-11-17`),
the first unit in `docs/fix/` not named after an issue.

Source of truth: <https://nan.builders/docs/models> (fetched 2026-11-17), which
now documents **every** chat model NaN serves — including the four larger models
that entered the catalog on 2026-11-10 as "external, undocumented" — plus two
models the catalog never had: `qwen4-max` and `hy4-flash`. The live
`GET /v1/models` (2026-11-17, token-free) lists both, and the OpenAPI `model`
description names them, but models.dev provider `nan` lists neither.

The catalog therefore needs: the two new ids, and corrected limits/capabilities
for the ones the docs now pin down (`glm5.3` is text-only, `qwen3.8-max` and
`qwen4-max` bound the answer differently, `kimi-k3.1-pro`/`deepseek-v4-pro`
declare real max answers).

## Verbatim request (frozen)

- **S1**: "Hay nuevos modelos disponibles en NaN por lo que hay que ajustar parámetros: https://nan.builders/docs/models"
- **S2**: "Está Qwen3.8 y un nuevo hy4"
- **S3**: "Necesito que verifiques si necesitamos lanzar una nueva versión para que aparezcan los nuevos modelos y sobre todo que los parámetros de contexto y demás, estén bien para estos nuevos modelos."
- **S4**: "Utiliza el comando `/aw-local-apply` para aplicar los cambios"
- **S5**: "Los nuevos modelos son qwen4-max y hy4-flash"
- **S6**: "en docs/models si aparecen, te paso el html" (followed by the rendered `docs/models` HTML, 2026-11-17)

## Frozen values (docs → catalog)

`K` = 1,024. Every cell cites S1/S6 unless marked.

| id                    |   context |       maxTokens | input       | `reasoningEffortValues`                      | `thinkingLevelMap.off` | `maxTokensField`        |
| :-------------------- | --------: | --------------: | :---------- | :------------------------------------------- | :--------------------- | :---------------------- |
| `qwen4-max` **(new)** | 1,000,000 |         131,072 | text, image | none, minimal, low, medium, high, xhigh, max | `none`                 | `max_tokens`            |
| `hy4-flash` **(new)** | 1,048,576 |          65,536 | text, image | none                                         | `none`                 | `max_tokens`            |
| `hy4`                 | 1,048,576 |          65,536 | text, image | none                                         | `none`                 | `max_tokens`            |
| `qwen3.8-max`         | 1,000,000 |         131,072 | text, image | none                                         | `none`                 | `max_completion_tokens` |
| `qwen3.8-flash`       | 1,048,576 |         131,072 | text, image | none, minimal, low, medium, high, xhigh, max | `none`                 | `max_completion_tokens` |
| `kimi-k3.1-pro`       | 1,048,576 |       1,048,576 | text, image | _(none declared)_                            | _(none)_               | `max_tokens`            |
| `deepseek-v4-pro`     | 1,048,576 |         393,216 | text        | _(none declared)_                            | _(none)_               | `max_tokens`            |
| `glm5.3`              | 1,048,576 |         131,072 | **text**    | minimal, low, medium, high, xhigh, max       | `minimal`              | `max_tokens`            |
| `glm5.3-flash`        | 1,048,576 |         131,072 | text, image | minimal, low, medium, high, xhigh, max       | `minimal`              | `max_tokens`            |
| `mimo-v2.6-flash`     | 1,048,576 |         131,072 | text, image | none, low, medium, high, max                 | `none`                 | `max_tokens`            |
| `deepseek-v4-flash`   | 1,048,576 |          32,768 | text, image | none, minimal, low, medium, high, xhigh, max | `none`                 | `max_tokens`            |
| `qwen3.6`, `gemma4`   |   262,144 | 65,536 / 32,768 | text, image | none, minimal, low, medium, high, xhigh, max | `none`                 | `max_tokens`            |

Rationale for the non-obvious cells:

- `qwen4-max` context 1,000,000: the docs say "1M token context" (S6) and every
  first-party vendor entry on models.dev (vercel/alibaba, openrouter) says
  1,000,000 — the smaller of that and NaN's 1,048,576 convention
  (<https://nan.builders/docs/pi>), same rule already used for `qwen3.8-max`.
- `qwen4-max` maxTokens 131,072: "Max answer 131K tokens" (S6) and the reasoning
  section's "`max_tokens` bounds the total, reasoning plus answer, up to 131,000".
  131K = 131,072 is the convention already used for `qwen3.8-flash`/`glm5.3-flash`.
- `hy4-flash`/`hy4` maxTokens 65,536: "Max answer 64K tokens" (S6); models.dev
  nan/tencent-tokenhub (hy4) and openrouter (hy4-flash) agree at 65,536.
- `kimi-k3.1-pro` maxTokens 1,048,576: "Max answer 1M tokens" (S6) and models.dev
  nan `limit.output` 1,048,576. pi-ai clamps the outgoing budget with
  `clampMaxTokensToContext` (`node_modules/@earendil-works/pi-ai/dist/api/simple-options.js:29`),
  so declaring the documented maximum never sends an over-context budget.
- `deepseek-v4-pro` maxTokens 393,216: "Max answer 393K tokens" (S6); the
  documented 393,216 is the same figure the docs clamp `deepseek-v4-flash` to.
- `qwen3.8-max` → `max_completion_tokens`: the docs state `max_tokens` "only
  bounds the visible answer: the reasoning comes on top of it. To cap the total
  … use `max_completion_tokens`" (S6) — the same failure mode issue #34 fixed
  for `qwen3.8-flash` (unbounded reasoning billed against the quota).
- `qwen4-max`, `qwen3.8-flash`, `hy4`, `hy4-flash`, `qwen3.8-max` → `off: "none"`:
  the docs' off switch, stated globally ("To turn reasoning off, send `none`.
  That is the whole switch. It works on every model except GLM") and repeated
  per model in the 2026-11-17 reasoning section (S6).
- `kimi-k3.1-pro`, `deepseek-v4-pro` → no map and no declared values: the docs
  keep them out of the reasoning contract and state that the `none` aliases are
  **not mapped** on those two (S6).
- `glm5.3` input text only: the model card says "Text only … a request carrying
  one answers 400, earlier turns of the conversation included" and the pi page
  repeats it (`"input": ["text"]`); models.dev now agrees. The catalog shipped
  text+image (stale 2026-10-14 docs).
- `glm5.3`/`glm5.3-flash` `off: "minimal"`: "always reasons, `none` is applied
  as `minimal`" (S6) — narrower than the previous `off: "low"` for `glm5.3`,
  whose justification was "low is the shallowest documented level".
- `deepseek-v4-flash` effort ladder widened back to the documented
  `minimal`…`max` "steer how much it reasons — hints, not hard caps" (S6). The
  measurement that keeps `none` as the only _suppression_ value (issue #16,
  0 vs 57 reasoning tokens) is untouched and still drives `thinkingLevelMap.off`.

Out of scope: any live gateway probe (permission-gated per AGENTS.md; nothing
here needs one — the docs state every value), and `gemma4` maxTokens 32,768 →
65,536 (models.dev's vendor limit is 32,768; the docs' 65,536 in the pi/OpenCode
blocks is explicitly "a client-side budget rather than a server cap", so the
smaller value stays).

## Obligations

| obligation-id | authority-source | affected-use-case-or-invariant                                                                                                                                      | phase | task | implementation-owner                       | validator                                                                                                                   | required-evidence                        | status   |
| :------------ | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---- | :--- | :----------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------- | :------- |
| O1            | S1, S5, S6       | `qwen4-max` and `hy4-flash` exist in the catalog with the frozen values and a provenance note                                                                       | P1    | T1   | scripts/manual-overrides.ts                | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | generated entry dump                     | verified |
| O2            | S1, S3, S6       | every larger model carries its documented context/maxTokens/input (kimi 1,048,576; deepseek-v4-pro 393,216; hy4/hy4-flash 65,536; qwen3.8-max/qwen4-max 131,072)    | P1    | T1   | scripts/manual-overrides.ts                | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | generated entry dump                     | verified |
| O3            | S3, S6           | `thinking: "off"` reaches the wire as `reasoning_effort: "none"` for qwen4-max, hy4-flash, hy4, qwen3.8-flash, qwen3.8-max and `"minimal"` for glm5.3/glm5.3-flash  | P1    | T1   | src/fetch-models.ts (catalog → Model)      | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | captured request bodies                  | verified |
| O4            | S3, S6           | a model outside the reasoning contract (kimi-k3.1-pro, deepseek-v4-pro) sends no `reasoning_effort` and declares no map                                             | P1    | T1   | scripts/manual-overrides.ts                | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | captured request body                    | verified |
| O5            | S1, S6           | `qwen3.8-max` sends `max_completion_tokens` (not `max_tokens`) so reasoning is bounded by the client budget, and the strict-schema sanitizer leaves the field alone | P1    | T1   | src/provider-factory.ts + generator compat | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | captured request body + sanitizer output | verified |
| O6            | S1, S6           | `glm5.3` declares text-only input (images → 400 per the docs) and `glm5.3`/`glm5.3-flash` map `off` to `minimal` with the documented ladder                         | P1    | T1   | scripts/manual-overrides.ts                | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | generated entry dump                     | verified |
| O7            | S3, S6           | the live `/v1/models` chat set (2026-11-17 snapshot) is fully covered by the catalog — no id falls back to the 128K/4K placeholder                                  | P1    | T1   | src/fetch-models.ts                        | `bun test test/larger-models-2026-11-17.test.ts` exits 0                                                                    | merge dump                               | verified |
| O8            | S3               | the reasoning-effort ladder has ONE source (`MANUAL_OVERRIDES`), no duplicate map in the generator                                                                  | P1    | T2   | scripts/generate-models.ts                 | `rg 'REASONING_EFFORT_VALUES' scripts/` returns no match                                                                    | grep receipt                             | verified |
| O9            | S1, S6           | both READMEs, AGENTS.md, CHANGELOG and `package.json` document the new catalog (model tables, reasoning table, version badge)                                       | P2    | T3   | docs                                       | `diff <(rg -o '^#{2,4} .*' README.md) <(rg -o '^#{2,4} .*' README.es.md)` exits 0 and `rg 'qwen4-max' README.es.md` matches | diff + grep receipts                     | verified |
| O10           | repo AGENTS.md   | the full gate stays green                                                                                                                                           | P2    | T4   | repo                                       | `bun test` and `bun run typecheck` exit 0                                                                                   | command output                           | verified |

## Planning evidence

| id     | authority-kind                    | claim                                                                                                                                        | source                                                             | freshness      | affected-decision-or-obligation                         |
| :----- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- | :------------- | :------------------------------------------------------ |
| PE-001 | docs                              | docs/models now lists qwen4-max and hy4-flash with context, max answer, modalities and reasoning behaviour                                   | https://nan.builders/docs/models                                   | 2026-11-17     | O1, O2, O3                                              |
| PE-002 | docs                              | qwen3.8-max caps cost with `max_completion_tokens`; `max_tokens` bounds only the answer; qwen4-max/hy4-flash bound the total in `max_tokens` | https://nan.builders/docs/models#controlling-reasoning             | 2026-11-17     | O5, O2                                                  |
| PE-003 | docs                              | `glm5.3` is text-only ("a request carrying one answers 400") and both GLM models apply `none` as `minimal`                                   | https://nan.builders/docs/models + https://nan.builders/docs/pi    | 2026-11-17     | O6                                                      |
| PE-004 | live API (token-free)             | `GET /v1/models` lists qwen4-max and hy4-flash (owned_by openai) among the chat ids                                                          | https://api.nan.builders/v1/models                                 | 2026-11-17     | O1, O7                                                  |
| PE-005 | docs + models.dev                 | kimi-k3.1-pro max answer 1,048,576 and deepseek-v4-pro 393,216; hy4 65,536; qwen3.8-max 131,072                                              | docs/models + models.dev provider nan                              | 2026-11-17     | O2                                                      |
| PE-006 | source code (devDependency 1.5.1) | pi-ai clamps the outgoing budget: `maxTokens: clampMaxTokensToContext(model, context, options?.maxTokens ?? model.maxTokens)`                | node_modules/@earendil-works/pi-ai/dist/api/simple-options.js:29   | pi-ai 1.5.1    | O2 (large documented maxima are safe)                   |
| PE-007 | source code (devDependency 1.5.1) | `reasoningEffortValues` is not read by pi or pi-ai — it is catalog documentation; the wire behaviour comes from `thinkingLevelMap`           | `rg reasoningEffortValues node_modules/@earendil-works` → no match | pi-ai/pi 1.5.1 | O3, O8                                                  |
| PE-008 | docs                              | the pi/OpenCode blocks publish `limit.output` as "a client-side budget rather than a server cap"                                             | https://nan.builders/docs/opencode                                 | 2026-11-17     | gemma4 stays at models.dev's 32,768 (out of scope note) |

## Acceptance criteria

| id  | S#         | Criterion                                                                                                                                                                                                               | Check                                                    |
| :-- | :--------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------- |
| C1  | S1, S5, S6 | `qwen4-max` and `hy4-flash` are in the generated catalog with the frozen values, `reasoning: true`, cost 0 and a provenance note citing docs/models on 2026-11-17                                                       | `bun test test/larger-models-2026-11-17.test.ts` exits 0 |
| C2  | S3, S6     | the larger models carry their documented context/maxTokens/input; `glm5.3` is text-only                                                                                                                                 | same                                                     |
| C3  | S3, S6     | through the real provider, `thinking: off` emits `reasoning_effort: "none"` (qwen4-max, hy4-flash, hy4, qwen3.8-flash, qwen3.8-max) / `"minimal"` (glm5.3, glm5.3-flash), and nothing for kimi-k3.1-pro/deepseek-v4-pro | same                                                     |
| C4  | S3, S6     | `qwen3.8-max` emits `max_completion_tokens` on the wire and the sanitizer preserves it                                                                                                                                  | same                                                     |
| C5  | S3         | every chat id from the 2026-11-17 live list resolves through `mergeLiveWithGenerated` to catalog capabilities                                                                                                           | same                                                     |
| C6  | S3         | a new release is published-ready: `package.json` version bumped, CHANGELOG entry, both READMEs and AGENTS.md updated, badge matching                                                                                    | `rg` receipts + `bun run typecheck`                      |

## Log

- 2026-11-17 — Unit opened from S1–S6. Intent resolved `proceed`: no prior
  phase state, clean tree at `d8c9339`, intent names a catalog change with two
  new ids (S5). Ledgers frozen at cut: O1–O10 `planned`.
- 2026-11-17 — Confirmed against sources before touching code: docs/models
  (S6 HTML), docs/pi, docs/opencode, openapi.json `model` description,
  `GET /v1/models` (token-free) and models.dev provider `nan`. models.dev lists
  the four 2026-11-10 larger models now, but not `qwen4-max`/`hy4-flash`, so
  those two enter through `MANUAL_ONLY_MODEL_IDS`; the rest are corrected by
  `MANUAL_OVERRIDES`.
- 2026-11-17 — P1 (RED): `test/larger-models-2026-11-17.test.ts` failed on the
  missing ids and on every frozen value before implementation.
- 2026-11-17 — P1: `scripts/manual-overrides.ts` rewritten for the documented
  set (larger-model block, GLM text-only, effort ladders, off maps, the two
  `max_completion_tokens` models); `scripts/generate-models.ts` lost its
  duplicate effort map (O8). Recatalogued with `bun run generate-models`.
- 2026-11-17 — P2: README/README.es (model + reasoning tables), AGENTS.md,
  CHANGELOG, version `1.5.6`, `docs/LOGS.md`.

## Evidence

| id  | obligation | command / artifact                                                                            | observed                                                                                                                                                                                                                                                                                                                                                                                    |
| :-- | :--------- | :-------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E1  | O1–O7      | `bun test test/larger-models-2026-11-17.test.ts`                                              | RED before implementation: `3 pass / 25 fail / 39 expect() calls`. GREEN after: `28 pass / 0 fail / 145 expect() calls`.                                                                                                                                                                                                                                                                    |
| E2  | O1–O3, O6  | `bun -e 'import("./scripts/models.generated.ts")'` dump of the 11 catalog entries             | `qwen4-max 1000000/131072 text+image ["none","minimal","low","medium","high","xhigh","max"] {off:"none"} max_tokens`; `hy4-flash 1048576/65536 text+image ["none"] {off:"none"} max_tokens`; `hy4 1048576/65536`; `kimi-k3.1-pro 1048576/1048576`; `deepseek-v4-pro 1048576/393216 text`; `qwen3.8-max 1000000/131072 max_completion_tokens`; `glm5.3 1048576/131072 text {off:"minimal"}`. |
| E3  | O3, O4     | wire capture through `createNanCompatibleProvider` (test file above)                          | `reasoning_effort: "none"` for qwen4-max, hy4-flash, hy4, qwen3.8-flash, qwen3.8-max; `"minimal"` for glm5.3 and glm5.3-flash; absent for kimi-k3.1-pro and deepseek-v4-pro; `"high"` forwarded verbatim.                                                                                                                                                                                   |
| E4  | O5         | same suite, `maxTokens: 16384` on qwen3.8-max                                                 | body carries `max_completion_tokens: 16384` and no `max_tokens`; qwen4-max/hy4-flash keep `max_tokens`.                                                                                                                                                                                                                                                                                     |
| E5  | O7         | `mergeLiveWithGenerated` over the 2026-11-17 `/v1/models` snapshot (13 chat + 7 non-chat ids) | `unknown: []`, `matched` = the 13 chat ids, `nonChat` = the 7 endpoint ids; no model keeps the 128K/4K placeholder.                                                                                                                                                                                                                                                                         |
| E6  | O8         | `rg 'REASONING_EFFORT_VALUES' scripts/`                                                       | no match (exit 1): the generator's duplicate map is gone, effort values come only from `MANUAL_OVERRIDES`.                                                                                                                                                                                                                                                                                  |
| E7  | O9         | `rg -c 'qwen4-max' README.md README.es.md`; heading diff; badge grep                          | `README.md:4`, `README.es.md:4`; heading structure matches (24 H2–H4 lines each, same order/levels); both badges read `version-1.5.6-blue` and `package.json` is `1.5.6`.                                                                                                                                                                                                                   |
| E8  | O10        | `bun test`; `bun run typecheck`                                                               | `409 pass / 0 fail / 1953 expect() calls / 36 files`; `bunx tsc --noEmit` exit 0.                                                                                                                                                                                                                                                                                                           |
| E9  | O1, O2     | `rg -o '"qwen4-max"                                                                           | "hy4-flash"' scripts/models.generated.ts`                                                                                                                                                                                                                                                                                                                                                   | both ids present with their provenance notes citing `https://nan.builders/docs/models` and `2026-11-17`. |

## Handoff notes (for the external verifier)

- Pinned suites moved to the new documented contract: `generated-catalog`,
  `fetch-models`, `issue-16`, `issue-19`, `issue-34`. Every edit carries a
  `path-protection-records@1` row in `decisions.md`; none relaxes, deletes or
  skips an assertion. `issue-16`'s "no map sends nothing" case was re-pointed
  from `qwen3.8-flash` (now switchable off) to `kimi-k3.1-pro` (still outside
  the contract), and a new case proves `qwen3.8-flash` now sends `none`.
- No live probe was run; the only network calls were the docs fetches, the
  token-free `GET /v1/models`, and `bun run generate-models` (models.dev).
- Advisory, out of scope: pi-ai's `getSupportedThinkingLevels` only exposes
  `xhigh`/`max` when `thinkingLevelMap` declares them, so the level picker stops
  at `high` for every model whose map carries only `off` (pre-existing).
- Differential check: the base commit's catalog cannot serve the two new ids at
  all (they fall back to the 128K/4K placeholder), so the only comparable
  surfaces are the 9 previously catalogued models. Their entries changed exactly
  where a `S#` requires it: `glm5.3` (input, off-map, effort ladder),
  `glm5.3-flash` (`xhigh`), `deepseek-v4-flash` (effort ladder),
  `mimo-v2.6-flash` (effort ladder), `qwen3.6`/`gemma4` (`xhigh`),
  `qwen3.8-flash` (effort ladder + off-map), `qwen3.8-max`/`hy4`/
  `kimi-k3.1-pro`/`deepseek-v4-pro` (documented limits). `deepseek-v4-flash`'s
  `maxTokens: 32768` and every `compat` flag except the two documented
  `max_completion_tokens` models are untouched.

## Correction history

- 2026-11-17 — One self-caught defect during P1: the first draft of the new
  suite drove the level through `reasoning: "high"` on `provider.stream`, which
  is the raw API (it takes `reasoningEffort`), so pi-ai ignored it and the off
  map produced `"none"`. The test now passes `reasoningEffort` explicitly, and
  the typecheck error it surfaced (`string` not assignable to the level union)
  was fixed in the same pass. No implementation change was involved.

## Differential check (base `d8c9339` vs head)

Base catalog exported from a `git archive HEAD` copy in `/tmp`, compared field by
field against the head catalog. Every difference is claimed by an `S#`:

| id                       | fields that changed                                                                                                                         | why                                              |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------- |
| `qwen4-max`, `hy4-flash` | new entries                                                                                                                                 | S5                                               |
| `glm5.3`                 | `input` text+image → text; `reasoningEffortValues` + `minimal`, `xhigh`; `off` `low` → `minimal`                                            | S6 (text-only + GLM applies `none` as `minimal`) |
| `glm5.3-flash`           | `reasoningEffortValues` + `xhigh`                                                                                                           | S6 (docs ladder)                                 |
| `qwen3.8-flash`          | `reasoningEffortValues` `[]` → full ladder; `thinkingLevelMap` → `{off:"none"}`                                                             | S6 (`none` turns it off)                         |
| `qwen3.8-max`            | `maxTokens` 32,768 → 131,072; `reasoningEffortValues` → `["none"]`; map → `{off:"none"}`; `compat.maxTokensField` → `max_completion_tokens` | S6 (Max answer 131K + reasoning contract)        |
| `hy4`                    | `maxTokens` 32,768 → 65,536; `reasoningEffortValues` → `["none"]`; map → `{off:"none"}`                                                     | S6                                               |
| `kimi-k3.1-pro`          | `maxTokens` 32,768 → 1,048,576                                                                                                              | S6 ("Max answer 1M tokens")                      |
| `deepseek-v4-pro`        | `maxTokens` 32,768 → 393,216                                                                                                                | S6 ("Max answer 393K tokens")                    |
| `mimo-v2.6-flash`        | `reasoningEffortValues` `[]` → `none`/low…max                                                                                               | S6 (`minimal`→`low`, `xhigh`→`max`)              |
| `qwen3.6`, `gemma4`      | `reasoningEffortValues` + `xhigh`                                                                                                           | S6 (contract table names `xhigh`)                |
| `deepseek-v4-flash`      | `reasoningEffortValues` `["none"]` → full ladder                                                                                            | S6 (docs: the other values steer)                |

Two differences the regeneration produced that no `S#` asked for were handled
explicitly:

- **`cost`**: models.dev began publishing a derived USD conversion for provider
  `nan` (deepseek-v4-flash 0.29484/1.17936, glm5.3 1.37592/4.32432, …). Adopting
  it would silently start showing a USD estimate for a credit-based gateway, so
  the generator now pins `NAN_CATALOG_COST` = 0 with a recorded note and a
  regression test (D-06).
- **`deepseek-v4-flash` display name**: models.dev renamed it "DeepSeek V4.1
  Flash" → "DeepSeek V4.1 Flash 1017". `name` has always come from models.dev and
  no rule pins it, so the mirror's current label is kept; it is display-only.

Nothing else changed: `compat` flags, `contextWindow` and `maxTokens` of the
models no `S#` touches are byte-identical to base.

## Correction history (2)

- 2026-11-17 — The differential surfaced the two side effects above. The cost one
  was fixed (one constant + note + test); the name was accepted and recorded.

## Extension (owner instruction, 2026-11-17): opt-in `xhigh`/`max`

The owner asked to fold the advisory into this unit ("Metelo dentro de pr #42")
after the mechanism was reproduced:

- **Frozen fact**: pi-ai treats `xhigh`/`max` as opt-in. `getSupportedThinkingLevels`
  lists them only when `thinkingLevelMap` carries a non-null entry and
  `clampThinkingLevel` degrades a request for either to `high` otherwise
  (pi-ai 1.5.1 `dist/models.js:701-713`; README: "opt-in and require a non-null
  map entry"). Reproduced before the change: every NaN model exposed
  `["off","minimal","low","medium","high"]`, `clamp("max") === "high"`, and the
  outgoing body carried `reasoning_effort: "high"` for a `max` request.
- **Change**: identity entries `{ xhigh: "xhigh", max: "max" }` on the eight
  models whose docs declare a ladder up to `max` — `deepseek-v4-flash`,
  `gemma4`, `qwen3.6`, `glm5.3`, `glm5.3-flash`, `qwen3.8-flash`, `qwen4-max`,
  `mimo-v2.6-flash` (NaN applies `xhigh` as `max` there). `hy4`, `hy4-flash` and
  `qwen3.8-max` (docs document only the off switch) and `kimi-k3.1-pro`,
  `deepseek-v4-pro` (outside the contract) keep `off` alone.
- **Obligations added**: O11 (the eight models expose the two levels and the wire
  carries them verbatim), O12 (the five undocumented ones stay at `off`…`high`
  and clamp to `high`), O13 (the docs/CHANGELOG surface records the opt-in rule). All `verified`.
- **Evidence**: `bun test test/larger-models-2026-11-17.test.ts` → 43 pass / 0
  fail / 210 expect(); full gate → 424 pass / 0 fail / 2018 expect() / 36 files;
  `bun run typecheck` exit 0. Consequence recorded for users: a stored
  `thinkingLevel: "max"` on one of those eight models now reasons at `max`
  instead of silently degrading to `high` (more latency and credits there).
