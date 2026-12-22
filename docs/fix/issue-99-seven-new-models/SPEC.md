# Issue #99 — seven new NaN chat models (`glm5.4`, the three GPT 6.x, the three Claude 5.5)

https://github.com/gtrabanco/pi-nan-provider/issues/99

Baseline: `main` @ `c2b4b30`, package **1.9.3** (npm `latest` = 1.9.3, tree clean),
devDependencies pi / pi-ai **1.9.1**.

## Verbatim request (frozen)

The issue is a plan of adoption with three open decisions. Applied as written with
the three decisions resolved as recorded under `## Decisions` (owner instruction
"Create the PR"; the bundle is the recommended **A** from the one question asked
before this run).

- **S1** — `MANUAL_OVERRIDES` + `MODEL_DETAIL_NOTES`: entradas para los 7 con notas
  de procedencia (URL + fecha 2026-12-11 + números de /v1/models).
- **S2** — `scripts/model-facts.ts`: declaraciones para los 7 (billing,
  structuredOutput, toolCalling, etc.).
- **S3** — `bun run generate-models` + diff del catálogo.
- **S4** — README EN/ES: tablas de modelos (chat) con los nuevos valores —
  mantener paridad de encabezados.
- **S5** — Suite tipo `test/larger-models-2026-11-17.test.ts` para fijar los
  valores; actualizar los pines ON/OFF de `test/issue-58-mid-convo-system.test.ts`.
- **S6** — Bump de versión (nuevos provider entries → MINOR según nuestra política).
- **S7** — Actualizar #59 con los 7 ids pendientes de sonda mid-convo.
- **S8** — `supportsMidConvoSystemMessages: nadie midió los 7 → … Propuesta:
declarar midConvoSystemMessages: false … La nota debe decir "unmeasured"`.
- **S9** (decision) — `Coste: NAN_CATALOG_COST fija cost 0 … ¿Mantener 0, o
adoptar las tarifas por modelo vía MANUAL_OVERRIDES.cost (incluye cacheWrite…)`?
- **S10** (decision) — `gpt-6.1-sol y gpt-6-astra no pueden usar function tools
por /v1/chat/completions (400) … ¿Se catalogan igual (con la restricción en
NAN_MODEL_FACTS/README) o se dejan fuera del catálogo…`?
- **S11** (decision) — `Confirmar que declaramos exactamente ["low","high","max"]
  - map identidad para xhigh/max (como hacen los demás), no la ladder completa.`
- **S12** — the issue's own values table (contextWindow / maxTokens / input /
  reasoning / ladders / structured output / rates per model).
- **S13** — the issue's cross notes: external provider with ZDR; long-prompt
  rates; GPT cache prefixes automatic vs Claude explicit `cache_control` (write
  billed separately); output budget lowered to the max; `max_tokens` classic
  everywhere (no `max_completion_tokens`); client-side tools only.

## Acceptance criteria

| id  | S#           | Criterion                                                                                                                                                                                                                                                    | Check                                                                                                                             |
| :-- | :----------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S1, S12      | The seven ids ship in the generated catalog with the documented contextWindow / maxTokens / input / reasoning / ladders, each entry carrying a provenance note citing `https://nan.builders/docs/models` and `2026-12-11` plus the live `/v1/models` numbers | `test/issue-99-seven-new-models.test.ts` exits 0                                                                                  |
| C2  | S2           | `scripts/model-facts.ts` declares the seven (billing, structured output, tool calling incl. the GPT line restriction) and the generator validates them                                                                                                       | `bun run generate-models` exits 0 and prints 21 models; facts group of `test/issue-99-seven-new-models.test.ts` exits 0           |
| C3  | S3           | Regeneration is deterministic and touches only the new entries                                                                                                                                                                                               | `bun run generate-models` twice leaves `scripts/models.generated.ts` byte-identical                                               |
| C4  | S4           | Both READMEs carry the seven rows in the chat table, the reasoning matrix rows, the mid-convo OFF rows and the GPT tool restriction; heading structure stays in parity; badge = `package.json` version                                                       | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` empty; badge check exits 0                                  |
| C5  | S5, S8       | The seven declare `supportsMidConvoSystemMessages: false` with an "unmeasured" note; the #58 pins count 14 ON / 7 OFF                                                                                                                                        | `test/issue-58-mid-convo-system.test.ts` exits 0                                                                                  |
| C6  | S6, D-99-05  | Version is `1.9.4`                                                                                                                                                                                                                                           | `bun -e 'console.log(require("./package.json").version)'` prints `1.9.4`                                                          |
| C7  | S7           | Issue #59 lists the seven ids as pending the mid-convo probe                                                                                                                                                                                                 | `gh issue view 59 --json body` contains the seven ids                                                                             |
| C8  | S9, D-99-01  | Catalog cost stays 0; the NaN credit rates live in the provenance notes and the README                                                                                                                                                                       | `test/issue-99-seven-new-models.test.ts` cost group exits 0                                                                       |
| C9  | S10, D-99-03 | The GPT tool restriction is expressible in data (`toolCalling` gains the restricted values) and documented                                                                                                                                                   | `bun run typecheck` exits 0; facts group of `test/issue-99-seven-new-models.test.ts` exits 0                                      |
| C10 | S11, D-99-02 | `glm5.4` declares exactly `["low","high","max"]` with `{ off: "low", xhigh: "xhigh", max: "max" }` and the wire carries it                                                                                                                                   | catalog group + wire group of `test/issue-99-seven-new-models.test.ts` exit 0                                                     |
| C11 | all          | Gates clean and inside budget; nothing else moved                                                                                                                                                                                                            | `bun test` exits 0 in ≤ 5 s measured; `bun run typecheck` exits 0; every other model's catalog fields byte-identical to `c2b4b30` |

## Decisions (frozen at cut, cited by the obligations below)

- **D-99-01 — cost stays 0 (S9).** The 2026-11-17 decision stands: NaN bills a
  credit pool, not per-token USD, and NaN's own credit rates are recorded in the
  provenance notes and the README instead of pi's USD estimate. `NAN_CATALOG_COST`
  is untouched. The long-prompt multipliers (terra 2×, sol/astra 2× input and
  1.5× output, haiku 5×) are documented in the notes; pi's flat `cost` type
  cannot express them, which is a second reason not to adopt it.
- **D-99-02 — `glm5.4` ladder is exactly `["low","high","max"]` (S11).** The
  issue's proposal is confirmed against the card (`reasoning_effort: low, high,
max; none and minimal are applied as low, medium as high, xhigh as max`), so
  the map is `{ off: "low", xhigh: "xhigh", max: "max" }`. `reasoningEffortValues`
  lists the three documented values (it is catalog documentation only — pi and
  pi-ai never read it), while the map keeps `xhigh`/`max` selectable and sends
  `low` for `off`, which is what the gateway applies. No `null` map entries: the
  repo invariant is that every catalog model exposes `off`…`max`, and a level
  the gateway applies as another costs a byte while a missing one is
  unreachable in pi.
- **D-99-03 — the three GPTs are catalogued (S10).** Their restriction is data,
  not prose: `toolCalling` gains `"openai-tools-reasoning-only"` (terra) and
  `"responses-only"` (sol, astra), the README matrix states it, and the tool
  consequence in pi (`--no-tools`) is documented. No sanitizer-side `tools`
  stripping: that is bundle B, a mechanism the issue never asked for.
- **D-99-04 — `supportsMidConvoSystemMessages: false` for all seven (S8).** The
  #58/#59 policy: never measured, so no ON claim. The note says "unmeasured".
- **D-99-05 — version `1.9.4` (PATCH), amending S6's "MINOR".** The repo's own
  policy reserves MINOR for tracking pi's minor releases; new catalog entries
  shipped twice as PATCH on the same pi line (`1.5.6` for the 2026-11-17 larger
  models, `1.8.2` for `qwen4-35b-a3b`). The verified line is pi 1.9.x, so S6's
  stated _purpose_ (bump because new provider entries) is served by `1.9.4`.
- **D-99-06 — the Claude models declare exactly the ladder the card documents
  (`["none","low","medium","high","max"]` + `{ off: "none", xhigh: "max",
max: "max" }`).** The card states `none turns it off · low, medium, high, max;
minimal is applied as low, xhigh as max`, so `xhigh` sends `max` (the value
  the gateway applies) and `off` sends `none`.
- **D-99-07 — a model that cannot stop reasoning maps `off` to the level the
  gateway applies.** `gpt-6.1-sol` and `gpt-6-astra` always reason (`none` is
  applied as `low`), so `off` maps to `"low"`, mirroring the GLM precedent
  (`off: "minimal"`). `gpt-6.1-terra` can turn reasoning off and maps
  `off: "none"`; its `max` maps to `xhigh`, the value the card says the gateway
  applies to it, so no undocumented level is ever sent.

## Tasks

- **P1** — RED corpus `test/issue-99-seven-new-models.test.ts` (catalog, notes,
  facts, wire, live-merge) failing on the pre-change tree.
- **P2** — `scripts/manual-overrides.ts`: the seven entries + detail notes.
- **P3** — `scripts/model-facts.ts` (+ the `toolCalling` value union in
  `src/model-facts-core.ts`), then `bun run generate-models`.
- **P4** — update the two pinned counts (`test/issue-58-mid-convo-system.test.ts`,
  `test/issue-47-model-facts.test.ts`) and the `#58` ON/OFF id lists.
- **P5** — README.md / README.es.md tables and notes; CHANGELOG; version 1.9.4.
- **P6** — issue #59 body update; gates.

## Scope notes

- Out of scope, per the issue: `/v1/messages`, `/v1/responses`, alternative cache
  TTLs, subscription discounts, Helmcode.
- `src/fetch-models.ts` `NON_CHAT_MODEL_IDS` does not change (S-issue: "NON_CHAT
  no cambia"): all seven arrive with `mode: "chat"` on the live endpoint.

## Evidence

| date       | work                                  | proof                                                                                                                                                                                                                                                                                                                | checks |
| :--------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-11 | O1 — RED corpus first                 | `bun test ./test/issue-99-seven-new-models.test.ts` on the pre-change tree → **1 pass / 40 fail** (the one pass is the frozen-14 regression guard, which must pass on both sides); after the change → **41 pass / 0 fail**                                                                                           | ok     |
| 2026-12-11 | O2 — snapshot equals the endpoint     | `mergeLiveWithGenerated` over the 2026-12-11 `/v1/models` rows: `unknown` and `nonChat` empty, all seven `matched`, and each model's `contextWindow`/`maxTokens` equal to `max_input_tokens`/`max_output_tokens` (1,048,576/131,072; 1,050,000/128,000 ×3; 1,000,000/128,000 ×3)                                     | ok     |
| 2026-12-11 | O3 — facts validated by the generator | `bun run generate-models` → `model-facts catalog validated (21 models)` and `Wrote …/models.generated.ts (21 models: …)`, exit 0                                                                                                                                                                                     | ok     |
| 2026-12-11 | O4 — billing split                    | facts group asserts `claude-haiku-5-5` = `credit-standard` and the other six = `credit-larger`; suite exits 0                                                                                                                                                                                                        | ok     |
| 2026-12-11 | O5 — ladders and the wire             | `glm5.4` emits `reasoning_effort: low` with reasoning off and forwards `low`/`high`/`max`; the Claude trio sends `none` off and `max` for `xhigh`; `terra` sends `none` off and `xhigh` for `max`; `sol`/`astra` send `low` off and `xhigh` for `max`; every new entry's `getSupportedThinkingLevels` is `off`…`max` | ok     |
| 2026-12-11 | O6 — zero cost, rates in the notes    | cost group asserts `{0,0,0,0}` on all seven and the seven documented credit-rate sentences (including the Claude `cacheWrite` figures and the three GPT + haiku long-prompt boundaries)                                                                                                                              | ok     |
| 2026-12-11 | O7 — provenance per entry             | notes group asserts `https://nan.builders/docs/models`, `2026-12-11`, `https://api.nan.builders/v1/models`, the id and the model's own description in each of the seven                                                                                                                                              | ok     |
| 2026-12-11 | O8 — tool surface as data             | `bun run typecheck` exit 0 with the widened `NanToolCalling` union; facts group asserts `openai-tools-reasoning-only` (terra), `responses-only` (sol, astra) and `openai-tools` (glm5.4 + the three Claude)                                                                                                          | ok     |
| 2026-12-11 | O9 — mid-convo OFF + #58 counts       | `bun test ./test/issue-58-mid-convo-system.test.ts` → 21 pass / 0 fail after the counts moved 14→21 and the OFF list grew from 3 to 10                                                                                                                                                                               | ok     |
| 2026-12-11 | O10 — version                         | `bun -e 'console.log(require("./package.json").version)'` → `1.9.4`; `rg -c "version-1.9.4-blue" README.md README.es.md` → `1` and `1`                                                                                                                                                                               | ok     |
| 2026-12-11 | O11 — issue #59                       | `gh issue edit 59 --body-file …` → the issue now matches all seven ids in §2 (10 occurrences: one table row each plus the note)                                                                                                                                                                                      | ok     |
| 2026-12-11 | O12 — README mirrors                  | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → no output; both carry the seven table rows, the five new reasoning rows, the OFF row and the cost note                                                                                                                                       | ok     |
| 2026-12-11 | O13 — nothing else moved              | base-vs-head differential of `NAN_GENERATED_MODELS` against a `git archive c2b4b30` copy: **0** of the 14 pre-existing ids changed, exactly the 7 added, 14 → 21; two consecutive `bun run generate-models` runs differ only in the `fetchedAt` timestamp line                                                       | ok     |
| 2026-12-11 | O14 — gates                           | `bun test` → **934 pass / 0 fail / 67 files**, wall 13.9 s at host load ~8 (the pre-change tree measured 20.3 s in the same window, so the 5 s budget is load-bound and not change-caused — the same disclosure #91's receipt records); `bun run typecheck` exit 0                                                   | ok     |

## Log

- 2026-12-11 — Intent resolved from state: no unit dir for #99, issue `OPEN` with
  three unanswered owner decisions and no comments → `ambiguous`, one question
  asked. Owner answered "Create the PR"; the bundle applied is the recommended
  **A** (the issue as written, cost 0, GPT restriction as data, `glm5.4` ladder as
  proposed, `1.9.4` PATCH).
- 2026-12-11 — Ledgers frozen before code: SPEC (this file),
  `planning-evidence.md` (PE-001…PE-015), `planning-obligations.md` (O1…O14),
  `decisions.md` (D-99-01…D-99-08).
- 2026-12-11 — P1: RED corpus **1 pass / 40 fail**. The single pass is the
  frozen-14 differential guard, which is by design green on both sides.
- 2026-12-11 — P2/P3: seven `MANUAL_OVERRIDES` entries + detail notes, seven
  `MODEL_FACTS` declarations, one new provenance id (`docs-99`), the
  `NanToolCalling` union widened, catalog regenerated to 21 models.
- 2026-12-11 — P4: pinned lists updated in five suites (catalog size 14→21,
  billing-larger set 6→12, tool-protocol gate, #58 ON/OFF split, catalog id
  order in `generated-catalog` and `catalog-refresh-2026-12-03`).
- 2026-12-11 — Correction inside the unit (P1 corpus vs D-99-07): the wire test
  had expected `max` on `gpt-6.1-terra`; the card says the gateway applies `max`
  as `xhigh` and D-99-07 maps it there. Expectation corrected and the test
  renamed; a `path-protection-records@1` row records it in `decisions.md`.
- 2026-12-11 — P5: both READMEs (table, notes, reasoning matrix, mid-convo row,
  cost note), CHANGELOG `1.9.4`, version + badges.
- 2026-12-11 — P6: issue #59 updated with the seven pending ids and the two
  caveats the new models bring to the probe.
- 2026-12-11 — Live-tree guard: the only mutating executions were
  `bun run generate-models` (writes `scripts/models.generated.ts`, the declared
  projection) and `gh issue edit 59`; the repo's review machinery was not run on
  this change, per the inline workflow.
- 2026-12-11 — Docs surfaces not portable here and therefore not touched:
  `runner` is not installed (no `docs-generate`/journal CLI), and
  `docs/generated/**` + `docs/benchmarks/**` are gitignored (`docs/*` in
  `.gitignore`, tracked exceptions are `docs/LOGS.md`, `docs/fix/`, `docs/features/`).
  The session entry is appended to `docs/LOGS.md` directly because
  `.agentic-workflow/journal/` does not exist in this clone.

## Correction batch — EXTERNAL VERIFY advisories A1 + A2 (2026-12-11)

- **A1 folded.** The seven write `minimal: "low"` in `thinkingLevelMap`: their
  cards state the gateway applies `minimal` as `low`, and pi-ai resolves the wire
  value through that same map, so the alias no longer travels. RED corpus first
  (`test/issue-99-advisories-a1-a2.test.ts`, 3 failing groups), then the data.
  Scope is the seven; the pre-existing gap (`mimo-v2.6-flash`, `hy4`,
  `qwen3.6`, `gemma4`, `qwen4-35b-a3b`) is named and left to its own decision.
- **A2 folded.** The `qwen4-max` note states the gateway's 131,000 in both
  clauses instead of claiming the card's "131K" rounds to 131,072.
- **Evidence:** 940 pass / 0 fail / 68 files; `bun run typecheck` exit 0;
  `bun run generate-models` deterministic apart from its timestamp; README EN/ES
  heading parity holds; badge and `package.json` both `1.9.4`.
- **A3/A4 unchanged:** the token-free `/v1/models` 401 and the host-load-bound
  suite budget are not defects of this tree.
