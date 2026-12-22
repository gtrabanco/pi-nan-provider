# Issue #101 — consume `/v1/models` capability rows (phase A of #73)

https://github.com/gtrabanco/pi-nan-provider/issues/101

Baseline: `main` @ `1f3dfba`, package **1.9.4** (npm `latest` = 1.9.4, tree
clean), devDependencies pi / pi-ai **1.9.1**, `bun test` 940 pass in 3.79 s.

## Verbatim request (frozen)

Quoted from the issue body, unedited.

- **S1** — "`GET /v1/models` publica ahora la fila de capacidades completa por
  modelo (anuncio del equipo NaN, verificado 2026-12-11): `display_name`,
  `context_window`, `max_input_tokens`, `max_output_tokens`,
  `max_tokens_semantics`, `mode` (con `image_generation`/`video_generation`),
  `reasoning_effort_levels` y los flags `supports_*`."
- **S2** — "**RED corpus** `test/issue-73-live-capability-rows.test.ts`: fixtures
  capturados de la wire (2026-12-11) en el repo, sin red en tests
  (`bunfig.toml`/network-guard). Cubre: parse tri-state, placeholders desde wire,
  no-chat por `mode`, pin medido de mimo, regeneración del snapshot."
- **S3** — "**`parseLiveRow`/`LiveModelCapabilities`**: ampliar con
  `display_name`, `reasoning_effort_levels`, `max_tokens_semantics` y todos los
  `supports_*`. Tri-state: `true` se registra; `null`/ausente = _unmeasured_,
  **nunca `false`** (contraejemplo medido: kimi-k3.1-pro es `null` en la wire y
  `true` upstream; GLM 5.3 `null` resultó soportar IN-PLACE). El parser sigue
  tolerante — `openapi.json` sigue sin documentar los campos (Q10 pendiente, #73)."
- **S4** — "**Placeholders desde la wire** en `mergeLiveWithGenerated`: ids no
  catalogados tâman `reasoning` de `supports_reasoning`, `input` de
  `supports_vision` (`text+image` / `text`), y el esfuerzo de
  `reasoning_effort_levels`. Esto cierra el \"modelo nuevo → sin release\".
  `thinkingLevelMap` derivado por regla citada: `supports_none_reasoning_effort:
true` → `{ off: \"none\" }`; `false` → `{ off: \"minimal\" }` (medido en GLM,
  #16 + probe 2026-12-11); `null`/sin niveles → sin mapa (kimi, deepseek-v4-pro)."
- **S5** — "**Fix de escape en `NON_CHAT_MODES`**: añadir `image_generation` y
  `video_generation` (hoy el Set solo trae `embedding/rerank/audio_*`; un modelo
  de imagen sin fila en `NON_CHAT_MODEL_IDS` escaparía como chat)."
- **S6** — "**Pin medido: mimo `context_window`** — la wire dice 1.050.000 pero 4
  probes de frontera truncaron en `prompt_tokens: 1.048.570` (2^20). Mapa
  `MEASURED_PINS` al estilo del caso deepseek #20: la medición gana a la wire
  solo aquí, con cita y fecha."
- **S7** — "**Regenerar snapshot** (`bun run generate-models`): escalera completa
  de glm5.3-flash (`none` incluido; medido: aceptado, aplicado como `minimal`),
  escalera completa de mimo y qwen4-35b-a3b, límites como pins datados
  2026-12-11. El snapshot sigue siendo necesario para el arranque offline."
- **S8** — "**`NAN_MODEL_FACTS`**: las celdas `unmeasured` con dato en la wire
  (`tool_choice`, `parallel_function_calling`, `response_schema`/`json_object`,
  vision/reasoning) pasan a valor medido con procedencia `GET /v1/models`
  (fecha). Regenera y valida con las guardas del generador."
- **S9** — "**Gates y release**: `bun test` (≤5 s, sin red) + `bun run typecheck`
  - pre-push hook; READMEs EN/ES sincronizados (features, tabla de modelos, peer
    range intacto); bump **MINOR** (nuevas capacidades entre líneas de pi); sin
    stamps de AI en código."
- **S10** (out of scope, frozen) — "Significado real de `max_tokens_semantics:
\"visible_answer\"` … → el override `max_completion_tokens` de qwen3.8-max **se
  mantiene** hasta respuesta"
- **S11** (out of scope, frozen) — "Default mid-convo de los 5 modelos `null`
  restantes (hy4, hy4-flash, deepseek-v4-pro, qwen3.8-max, qwen4-max): sin
  cambios hasta medición propia o dato NaN."
- **S12** (out of scope, frozen) — "Población de `max_input_tokens`, política de
  `null`, autoridad docs↔wire, schema de `openapi.json`, coste: preguntas
  Q1/Q5/Q8/Q10/Q11 en #73."
- **S13** — Acceptance criteria of the issue, verbatim: "Catálogo y placeholders
  reflejan la wire medida 2026-12-11; divergencias esperadas: solo el pin de
  mimo"; "Un id nuevo en `/v1/models` (fixture) produce placeholder con
  `reasoning`/`input`/esfuerzo reales y límites reales — sin tocar el paquete";
  "Ningún campo `null`/ausente se convierte en `false`; los tests lo pinan";
  "`NON_CHAT_MODES` cubre los 6 modos no-chat observados"; "`bun test` verde sin
  red; typecheck limpio; `bun run generate-models` reproducible idempotente".

### Assumptions (marked, not requirements)

- **A1** — S2 names the corpus file `test/issue-73-live-capability-rows.test.ts`;
  the unit is #101, so the file ships as
  `test/issue-101-live-capability-rows.test.ts` with the #73 name recorded in its
  header. The corpus content is what S2 describes, unchanged.
- **A2** — S9's "bump **MINOR**" is read against the repo's own version policy:
  the verified line is pi 1.9.x, so MINOR within it is `1.10.0`. Recorded as
  D-101-05 because #99 resolved the identical wording to PATCH (D-99-05) and the
  two must not disagree silently.

## Acceptance criteria

| id  | S#            | Criterion                                                                                                                                                                                    | Check                                                                                                                        |
| :-- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| C1  | S3, S13       | `parseLiveRow` keeps `true` and drops `null`/absent; no field ever becomes `false` from a missing value                                                                                      | tri-state group of `test/issue-101-live-capability-rows.test.ts` exits 0                                                     |
| C2  | S4, S13       | An uncatalogued live row yields a placeholder carrying wire `reasoning`, `input`, effort ladder and derived `thinkingLevelMap`                                                               | placeholder group exits 0                                                                                                    |
| C3  | S4            | The `thinkingLevelMap` rule is the cited one: `supports_none_reasoning_effort: true` → `off: "none"`, `false` → `off: "minimal"`, missing → no map                                           | map-rule group exits 0                                                                                                       |
| C4  | S5, S13       | `NON_CHAT_MODES` classifies all six observed non-chat modes, `image_generation`/`video_generation` included                                                                                  | non-chat group exits 0                                                                                                       |
| C5  | S6            | `mimo-v2.6-flash` contextWindow is the measured 1,048,576, with the pin and its date recorded in code                                                                                        | pin group exits 0                                                                                                            |
| C6  | S7            | The regenerated snapshot carries the full `glm5.3-flash`, `mimo-v2.6-flash` and `qwen4-35b-a3b` ladders as dated 2026-12-11 pins, and regeneration is idempotent                             | `bun run generate-models` twice leaves `scripts/models.generated.ts` byte-identical except `fetchedAt`; ladder group exits 0 |
| C7  | S8            | `NAN_MODEL_FACTS` cells that the wire measures become measured values with `GET /v1/models` provenance; unmeasured stays unmeasured                                                          | facts group exits 0; `bun run generate-models` exits 0                                                                       |
| C8  | S9, S13       | Gates clean, suite inside budget, READMEs in parity, no AI stamp in code                                                                                                                     | `bun test` exits 0 ≤ 5 s; `bun run typecheck` exits 0; heading diff empty                                                    |
| C9  | S10, S11, S12 | No out-of-scope behaviour moved: `qwen3.8-max` keeps `max_completion_tokens`, the five `null` models keep their current mid-convo value, no `max_input_tokens` population policy is invented | out-of-scope group exits 0                                                                                                   |

## Decisions (frozen at cut, cited by the obligations below)

- **D-101-01 — the wire is a capability source, the snapshot stays the offline
  truth (S3/S4/S7).** `parseLiveRow` grows the row fields; the read path applies
  them over the snapshot until the snapshot is regenerated. Both layers must
  agree — a divergence is a defect, with the single exception the measurement
  records (D-101-03).
- **D-101-02 — tri-state, never `boolean | undefined` (S3).** A `null` or absent
  `supports_*` is _unmeasured_: the field is omitted from `LiveModelCapabilities`
  and nothing downstream reads it as `false`. Consequence: a placeholder for an
  uncatalogued model claims a capability only when the wire asserted it.
- **D-101-03 — `MEASURED_PINS` beats the wire for `mimo-v2.6-flash`
  `context_window` (S6).** The measured clamp is 2^20 = 1,048,576 (4 boundary
  probes, `prompt_tokens: 1,048,570`, recorded in #73's second comment); the
  wire advertises 1,050,000. This is the inverse of the usual endpoint-wins rule
  and is confined to that one cell, with its citation in code.
- **D-101-04 — no new public surface beyond what the wire proves (S8).**
  `NAN_MODEL_FACTS` gains measured values only for cells the wire actually
  reports, sourced by a new `live-models` provenance id. Anything the wire leaves
  `null` keeps its current cell.
- **D-101-05 — version (S9/A2), superseded 2026-12-11 by the owner's corrected
  version policy.** D-101-05 originally cut `1.9.4 → 1.10.0` (MINOR for new
  capabilities). The owner then clarified the policy — MAJOR.MINOR MUST match
  the verified pi line (pi 1.9.1), PATCH is the package's own cadence and never
  follows pi — so the release was renumbered **`1.9.5`** before publishing. The
  version-policy block in AGENTS.md now registers that decision; this decision
  is kept as history and the renumbering is also recorded in the CHANGELOG
  entry's version note. `1.10.0` was never published, so no number was burned.
- **D-101-06 — the corpus file is issue-numbered for this unit (A1).**

## Risk tier

```
$ ceremony tier classify --paths src/fetch-models.ts scripts/manual-overrides.ts \
    scripts/generate-models.ts src/model-facts-core.ts scripts/model-facts.ts \
    test/issue-101-live-capability-rows.test.ts README.md README.es.md \
    package.json CHANGELOG.md docs/fix/issue-101-live-capability-rows/
{ "contract": "risk-tier-verdict@1", "tier": "standard",
  "reason": "1 path(s) carry executable content: src/fetch-models.ts",
  "task_size": { "ceremony": "unit-doc", "verification": "gates" } }
```

Computed, not chosen: `standard` — one executable path, contained risk,
resumable from the diff.

## Tasks

- **P1** — RED corpus `test/issue-101-live-capability-rows.test.ts` against the
  frozen wire fixture `test/fixtures/nan-models-wire-2026-12-11.json`.
- **P2** — `src/fetch-models.ts`: `parseLiveRow`/`LiveModelCapabilities` (tri-state
  fields), `MEASURED_PINS`, placeholder fill, `NON_CHAT_MODES`.
- **P3** — `scripts/manual-overrides.ts` + regenerate the snapshot (dated 2026-12-11
  pins; the three ladders and the mimo limits).
- **P4** — `src/model-facts-core.ts` (`live-models` provenance) +
  `scripts/model-facts.ts` (measured cells) + regenerate.
- **P5** — READMEs EN/ES, CHANGELOG, version `1.10.0`.
- **P6** — gates, differential against `1f3dfba`, hand-off.

## Scope notes

- Out of scope, per S10–S12: `max_tokens_semantics` meaning (the `qwen3.8-max`
  override stays), the five `null` mid-convo models, `max_input_tokens`
  population policy, `null` policy, docs↔wire authority, `openapi.json` schema
  and cost. All of those stay in #73.
- `models.dev` is never consulted: the snapshot's single source is
  `scripts/manual-overrides.ts` (maintainer decision 2026-12-04).
- The wire fixture is committed because `bunfig.toml`'s network guard makes any
  un-injected `fetch` throw: the parser is tested against the captured payload,
  never the live endpoint.

## Evidence

| date       | work                                | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | checks |
| :--------- | :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-11 | O1 — RED corpus first               | corpus + frozen wire fixture copied onto a `git archive 1f3dfba` tree (export-only shims for the two new exports, no logic): **17 fail / 23 pass** on the base tree, where the 23 are the out-of-scope guards that must hold on both sides; after the change **40 pass / 0 fail**                                                                                                                                                                                     | ok     |
| 2026-12-11 | O2 — tri-state parse                | tri-state group passes: full row parsed field-for-field; `null`/absent/ill-typed produce no key (`[{"id":"nulled","mode":"chat"},{"id":"absent","mode":"chat"},{"id":"wrong-types","mode":"chat"}]`); empty and mixed-type ladders dropped; an explicit wire `false` survives (both GLM models `supports_none_reasoning_effort: false`, `qwen3.6` `true`)                                                                                                             | ok     |
| 2026-12-11 | O2b — `context_window` fallback     | found by the base-vs-change differential: the parser read only `max_input_tokens`, and three chat rows (`mimo-v2.6-flash`, `qwen3.6`, `gemma4`) publish only `context_window`. New RED case failed, then passed once the parser preferred `max_input_tokens ?? context_window`                                                                                                                                                                                        | ok     |
| 2026-12-11 | O3 — placeholder from the wire      | placeholder group passes: a synthetic new chat row yields `name` from `display_name`, `reasoning: true`, `input: ["text","image"]` and `{ off: "none", xhigh: "xhigh", max: "max" }`; a text-only row yields `input: ["text"]` with `off: "minimal"`; a row claiming nothing keeps `reasoning: false`, text-only, no map                                                                                                                                              | ok     |
| 2026-12-11 | O4 — the cited map rule             | map-rule group passes for all four shapes (`true` → `none`, `false` → `minimal`, no flag → no map, no ladder → no map), and identity entries appear only for the opt-in levels the row declares                                                                                                                                                                                                                                                                       | ok     |
| 2026-12-11 | O5 — non-chat modes                 | `NON_CHAT_MODES` covers all six observed non-chat modes; the full wire resolves `nonChatIds` to the seven non-chat rows and serves none of them as chat; synthetic `image_generation`/`video_generation`/`audio_speech` ids with no `NON_CHAT_MODEL_IDS` entry cannot escape                                                                                                                                                                                          | ok     |
| 2026-12-11 | O6 — mimo measured pin              | the wire advertises 1,050,000, the merge and the read-time overlay both serve 1,048,576, a full `resolveCatalog` over the frozen wire serves 1,048,576, and no other model is pinned                                                                                                                                                                                                                                                                                  | ok     |
| 2026-12-11 | O7 — snapshot ladders + idempotency | `bun run generate-models` exits 0 (`model-facts catalog validated (21 models)`); two consecutive runs differ only in the `fetchedAt` stamp (`diff` over the file with that line filtered → no output); the two ladders carry their 2026-12-11 note                                                                                                                                                                                                                    | ok     |
| 2026-12-11 | O8 — facts from the wire            | `live-models` provenance id resolves with its date; `parallelToolCalls` is `true` on exactly the seven rows that assert it and `"unmeasured"` elsewhere; `structuredOutput` becomes measured on eleven models; `deepseek-v4-pro`'s half-negative pair (`response_schema: false`, `json_object` absent) stays `"unmeasured"`                                                                                                                                           | ok     |
| 2026-12-11 | O9 — version                        | `bun -e 'console.log(require("./package.json").version)'` → `1.10.0`; `rg -c "version-1.10.0-blue" README.md README.es.md` → `1` and `1`                                                                                                                                                                                                                                                                                                                              | ok     |
| 2026-12-11 | O10 — README mirrors                | `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` → no output; both carry the capability-row feature, the non-chat mode guard, the mimo pin note and the three reasoning rows                                                                                                                                                                                                                                                                     | ok     |
| 2026-12-11 | O11 — out of scope frozen           | `bun test ./test/issue-99-seven-new-models.test.ts ./test/issue-58-mid-convo-system.test.ts` exits 0; the corpus's out-of-scope group asserts the `max_completion_tokens` override, the five wire-`null` mid-convo values, and that `qwen3.6`/`gemma4` keep their documented windows while the wire omits them                                                                                                                                                        | ok     |
| 2026-12-11 | O12 — gates + differential          | `bun test` → **980 pass / 0 fail / 69 files**, wall **3.68 s** (foreground); `bun run typecheck` exit 0; base `1f3dfba` vs head differential of `NAN_GENERATED_MODELS` + `NAN_MODEL_FACTS`: exactly two ladders moved and the authorized `parallelToolCalls`/`structuredOutput` cells — **no unauthorized movement**, no model added or removed, and the served pre-wing surface (`baselineModels`, the full `resolveCatalog` over the frozen wire) is byte-identical | ok     |

| 2026-12-11 | O14 — per-field overlay (advisory 1) | 6 cases: a window-only model takes the live window and does NOT get an invented output ceiling, a ceiling-only model takes the live ceiling, the mimo pin engages through a partially declared model, an embedding row with a window cannot touch a chat model, a limits-less model keeps object identity, non-chat api models pass through | ok |
| 2026-12-11 | O15 — mid-convo propagation (advisory 3) | 5 cases: a `true` row sets the compat flag on a placeholder and on a catalogue entry, a silent row claims nothing, `hy4`'s recorded `false` survives a silent row, and a wire `false` never overturns the probe-backed `true` | ok |

| 2026-12-11 | O16 — probe closes advisory 3 | 12 live calls (≈8k input / <200 output): `hy4` warm1/warm2 200, COLLAPSE 200 cached 1,408/1,507, IN-PLACE 200 cached 1,408/1,507, IN-PLACE replay 1,408; `hy4-flash` warm2 1,024/1,173, COLLAPSE cached 0/1,507, IN-PLACE 1,024/1,507; `hy4` effort none/minimal/omitted → reasoning 0 / 45 / 48. Both ids moved to ON, `hy4`'s off map confirmed | ok |

| 2026-12-11 | O17 — issue #59 closure probe | 12 models across three stages (≈400k prompt tokens total, ~35 credits): all 200 on IN-PLACE. `glm5.4` 448 vs 0; `gpt-6.1-terra`/`gpt-6.1-sol` 5,619 vs 0; `claude-haiku-5-5` 6,932 vs 0; `claude-sonnet-5-5`/`claude-opus-5-5` 0/0 with warm-up 6,895 (metric proven); `gpt-6-astra` 0 on every shape (metric silent); `glm5.3` 384/384, `qwen4-max` 256/256, `kimi-k3.1-pro` 512/512, `qwen3.8-flash`/`qwen3.8-max` 3,328/3,328 and 5,120/5,120 at scale. `hy4`/`hy4-flash` coherence 4/4 each with `reasoning_effort: none`, and the tools leg accepted on both | ok |

| 2026-12-14 | O18 — `function_calling_endpoints` tri-state | endpoints group passes: the 2026-12-14 capture carries the field on 21 of 28 rows; the three GPT ids parse `["/v1/responses"]`, the Claude trio `["/v1/chat/completions","/v1/messages"]`, a veteran both routes; absent/empty/ill-typed carry no key; a mixed list keeps its string members | ok |
| 2026-12-14 | O19 — tools-less serving | tools-less group passes: the live lookup answers `false` for the three GPT ids, `true` for a chat-completions row and `undefined` for an unknown id; the sanitizer deletes `tools`/`tool_choice` only under `dropTools`; the wrapper drops them for `gpt-6.1-terra` and keeps them for `deepseek-v4-flash`; a stale cache and a placeholder id follow their own row; the merge and the read path agree | ok |
| 2026-12-14 | O20 — the precedence ladder | precedence group passes: a `null`/absent cell leaves the catalog object identical (identity), a present `false` flips `reasoning`/`input`/mid-convo, a `true` adds image input, the wire widens the offered ladder without changing a mapped value, the mimo pin still wins, and the merge path behaves like the read path; `test/issue-58-mid-convo-system.test.ts` 21 pass / 0 fail (the `false`-wins case updated under D-101-13) | ok |
| 2026-12-14 | O21 — `qwen3.8-max` retirement | `bun test ./test/issue-34-max-completion-tokens.test.ts ./test/larger-models-2026-11-17.test.ts` → 70 pass / 0 fail; the facts cell is `bounds-total` citing `nan-73-answers`; the new case proves a `models.json` opt-in still preserves the field | ok |
| 2026-12-14 | O22 — facts from the 2026-12-14 wire | `bun run generate-models` exits 0 twice (`model-facts catalog validated`), the two runs differ only in `fetchedAt`; the facts group asserts the three GPT ids `responses-only`, `parallelToolCalls` measured on the seven December ids (false on the GPT trio, true on the rest) and `structuredOutput: false` on the Claude trio | ok |
| 2026-12-14 | O23 — two dated captures | `git diff --stat test/fixtures/nan-models-wire-2026-12-11.json` → no output; the addendum corpus parses the 2026-12-14 capture (28 rows, 21 with the field) | ok |
| 2026-12-14 | O24 — gates, docs and differential | `bun test` → **1063 pass / 0 fail / 74 files**, wall **12.11 s** at load 14.06 on 6 cores (the ≤5 s budget is host-load bound, issue-99 advisory A4); `bun run typecheck` exit 0; heading-parity `diff` empty; `rg -c "version-1.10.2-blue" README.md README.es.md` → `1` and `1`; differential against `37319d9` with the same fixture: ids/`liveIds`/`nonChat` identical, only the authorized movements (qwen3.8-max compat field, the seven facts cells, the four `off` maps D-101-17) | ok |

## Log

- 2026-12-11 — Intent resolved from state: no unit dir for #101, issue `OPEN`
  with the phase-A checklist; the live wire was captured once (token-free read,
  HTTP 200, 28 rows) and frozen as the fixture. Ledgers cut before the first
  line of code.
- 2026-12-11 — P1 corpus written and run on a `git archive` copy of `1f3dfba`:
  17 fail / 23 pass. The 23 passes are the frozen out-of-scope guards.
- 2026-12-11 — D-101-07: one corpus assertion contradicted the frozen payload
  (`glm5.3-flash` publishes `supports_none_reasoning_effort: false`); corrected
  to the payload with the reason recorded, subject unchanged.
- 2026-12-11 — P2/P3/P4 implemented; the full suite caught eight pre-existing
  pins (two ladders, six fact cells) exactly as PE-101-07 predicted, and each
  was updated with its justification row rather than relaxed.
- 2026-12-11 — Differential found a real gap the corpus had missed: the parser
  ignored `context_window`, so the mimo pin could not engage through the real
  wire. New RED case, then the fallback; corpus 40/40.
- 2026-12-11 — P5 docs, version `1.10.0`, and the `AGENTS.md` verified-facts
  block corrected: it still claimed no endpoint publishes `supports_vision` /
  `supports_reasoning`.
- 2026-12-11 — P7 (owner-directed): the #99 advisory-A1 scope remainder folded
  into this unit — the pre-existing `minimal` gap. Cards re-fetched
  (https://nan.builders/docs/models, 2026-12-11): `mimo-v2.6-flash`/`hy4`
  forward `minimal` to `low`; `qwen3.6`/`gemma4`/`qwen4-35b-a3b` forward it to
  `none` ("minimal turns it off too" carries to the same Qwen 4 family);
  `hy4-flash`, `qwen3.8-max`, `qwen4-max`, `kimi-k3.1-pro`, `deepseek-v4-pro`
  stay unmapped by design. RED first (`test/issue-101-minimal-map-fold.test.ts`
  2 fail → 5 pass), snapshot regenerated, gates green.
- 2026-12-11 — P8 (owner correction): the release renumbered `1.10.0 → 1.9.5`
  under the corrected version policy (MAJOR.MINOR follows pi; PATCH is the
  package's own cadence). package.json, both README badges (now
  `version-1.9.5-blue`), the CHANGELOG heading (plus a version note), the
  AGENTS.md policy block and the pi-aligned records (D-101-05 supersession,
  O9 outcome) were updated together; `1.10.0` was never published.
- 2026-12-11 — P8 (owner instruction): verdict advisories 1 and 3 folded in the
  same release. Advisory 1: per-field limit application behind the wire's `mode`
  guard. Advisory 3: `supports_mid_conversation_system` now propagates to
  `compat` (was parsed and dropped), so the endpoint's own measurement reaches a
  model without a release. Residual — `hy4`'s null `none_reasoning_effort` and
  the `hy4`/`hy4-flash` mid-convo flags — needs a live probe (issue #59 queue).
- 2026-12-11 — P9: owner-authorized live probe (~8k input tokens) resolved the
  last advisory-3 cells. `hy4`/`hy4-flash` → mid-convo ON with the battery
  numbers in their notes; `hy4`'s `off: "none"` confirmed (0 reasoning tokens vs
  45/48). `deepseek-v4-pro` stays `false` (upstream #12658). S11's escape clause
  ("hasta medición propia") is the authority for the move — recorded as D-101-10.
- 2026-12-11 — P10: issue #59 closed. Twelve models probed (five re-verified,
  seven first-time), `deepseek-v4-pro` resolved by upstream decision. The §3
  growth rule forced a scale re-run on eight of them, which turned four into
  measured cache gains. Total ≈400k prompt tokens; the estimate at ask time
  (~205k) was low because it assumed the 4-call battery per model.

---

# Addendum 2026-12-14 — post-delivery scope (frozen)

Issue #101 was closed with PR #102 merged, then the owner appended two
comments that extend the unit and one tracking comment (#73, 2026-12-14) that
names #101 actions. The ledgers are amended here, before the first line of the
addendum's code, instead of being retrofitted afterwards.

Baseline for the addendum: `main` @ `37319d9`, package **1.10.1** (tree clean,
`main` == `origin/main`), pi / pi-ai **1.10.0**.

## Verbatim request (addendum)

Quoted from the issue comments, unedited.

- **S14** — the 2026-12-11 (evening) addendum, re-verified against the live
  gateway after NaN's deployment:
  - "**New wire field `function_calling_endpoints`** (string[]): add to
    `parseLiveRow`/`LiveModelCapabilities` with the same tri-state tolerance.
    Values observed: `["/v1/responses"]` (gpt-6-astra, gpt-6.1-sol,
    gpt-6.1-terra — `supports_function_calling: false` on chat completions),
    `["/v1/chat/completions","/v1/messages"]` (Claude trio),
    `["/v1/chat/completions","/v1/responses"]` (glm5.4 + all veterans)."
  - "**Consume it in the merge**: a chat model whose `function_calling_endpoints`
    lacks `/v1/chat/completions` must be served tools-less (pi-ai
    `openai-completions` only speaks that route). Capability is "not reachable
    by this client", never invented as false silently — record the distinction
    so `NAN_MODEL_FACTS`/placeholders can carry it."
  - "**Checklist item 1 fixtures**: refresh from tonight's capture — the 7 new
    ids (claude-haiku/sonnet/opus-5-5, gpt-6-astra, gpt-6.1-sol, gpt-6.1-terra,
    glm5.4) now publish full rows; they are the live proof that
    placeholders-from-wire works (28 ids total, 21 chat)."
  - "**`null` population progressed** on the new ids (mid-convo, parallel fn,
    etc. concrete values) — keep the tri-state corpus asserting `null` stays
    unmeasured, never false."
- **S15** — the 2026-12-14 precedence contract:
  - "Owner directive: the live wire must have precedence over `MANUAL_OVERRIDES`
    for anything it _measures_, so a model stays current without a package
    release — when a `null` on the wire becomes `true`/`false`/a number
    tomorrow, the wire value must win over any persisted manual value."
  - Ladder, item 1: "**User configuration** — `models.json` overrides and the
    `NAN_MIDCONVO_SYSTEM` kill-switch / env vars. User intent always beats
    provider truth (this is what composes last today via pi's `mergeCompat`)."
  - Item 2: "**`MEASURED_PINS`** — our own live _behavior_ measurements (mimo
    2^20). These beat the wire because a measured failure mode outranks an
    advertised number".
  - Item 3: "**Wire-measured values** — `GET /v1/models` fields that are
    `true`/`false`/a number. These beat the generated catalog:
    `context_window`/`max_output_tokens` (already the case via
    `applyLiveCapabilities`), and after #101 also `supports_*` flags,
    `reasoning_effort_levels`, `function_calling_endpoints`,
    `max_tokens_semantics`-derived semantics."
  - "**a `null`/absent wire value must NOT overwrite the manual override** —
    step 3 only fires on a present, well-typed value. Absence = fall through to
    step 4."
  - "Validation hook for tests: assert the merge ignores a `null` wire cell
    while adopting a `false` wire cell for the same field, without touching the
    catalog value."
- **S16** — the #73 2026-12-14 answers that name #101 actions:
  - "**Until then, treat qwen3.8-max as `total`.**"
  - "**New item: retire `qwen3.8-max`'s `maxTokensField:
"max_completion_tokens"`** — replace with `total` semantics (classic
    `max_tokens`). NaN's answer + our 32/32 probe both point the same way. This
    also removes the sanitizer exemption for that model (preserved by the
    retired `maxTokensField` only)."
  - "Item 2 provenance upgraded: tri-state `null` = unmeasured, by NaN policy,
    not just our inference. Fixture may cite the answer."
  - "Item 5/mimo stays: the pin is temporary — when NaN corrects
    `context_window` to 1,048,576, `MEASURED_PINS` retires with a dated note."

### Assumptions (marked, not requirements)

- **A3** — S15's "`reasoning_effort_levels` beat the generated catalog" is read
  as _which levels the served model offers_ (the wire's acceptance list), not as
  replacing the applied value a level maps to. D-101-08 (the catalog's map
  records the applied value, e.g. `mimo` `minimal` → `low`) stays in force: the
  wire widens the offered set, the map keeps each level's meaning.
- **A4** — `function_calling_endpoints` absent on a row is _unmeasured_, exactly
  like a `null` `supports_*`; only a present list that omits
  `/v1/chat/completions` may drop tools (S15's null rule applied to a list).
  `supports_function_calling: false` alone does not drop tools, because NaN's
  answer (#73 Q3, 2026-12-14) distinguishes "the model supports tools" from
  "this endpoint accepts tools".

## Decisions (addendum)

- **D-101-12 — the wire's precedence over the catalog is applied at serve time,
  not by rewriting the snapshot (S15).** `applyLiveCapabilities` (the read path)
  and `withLiveCaps` (the merge path) apply the same `applyWireCapabilities`
  helper: limits, `reasoning`, `input`, the offered thinking levels and
  `compat.supportsMidConvoSystemMessages` move only when the wire publishes a
  present, well-typed value that differs from the catalog; a `null`/absent cell
  changes nothing. `MEASURED_PINS` still applies last (S15 item 2), and
  `models.json` still composes above the provider (S15 item 1).
- **D-101-13 — a wire `false` now beats a probe-backed `true` (S15), reversing
  the advisory-3 rule.** The old rule ("`true` only; a `false` or absent key adds
  nothing") is superseded by the owner's contract: "no manual pin survives a
  measured wire value either way". The pinned advisory-3 case changes its
  expectation for that reason, not to make a failure pass; the null half of the
  rule is unchanged and still pinned.
- **D-101-14 — tools are dropped at the payload boundary, because pi-ai has no
  "tools unsupported" model flag (S14).** `wrapApiForStrictSanitization` reads
  the live row for the streaming model and asks the sanitizer to delete `tools`
  and `tool_choice` when the row's `function_calling_endpoints` excludes
  `/v1/chat/completions`. The model itself still carries the wire's facts; pi
  keeps its system prompt, and a mixed-history model switch is not rewritten —
  the distinction the addendum demands is recorded in `NAN_MODEL_FACTS`
  (`toolCalling`), not invented as a silent `false`.
- **D-101-15 — `gpt-6.1-terra` becomes `responses-only` and the three Claude
  models become `structuredOutput: false` (S15, S16).** The 2026-12-11 cards said
  terra accepts function tools on `/v1/chat/completions` when reasoning is off
  (`openai-tools-reasoning-only`) and that the Claude trio supports structured
  output. The 2026-12-14 wire measures the opposite for the route pi drives:
  terra publishes `function_calling_endpoints: ["/v1/responses"]` and
  `supports_function_calling: false`, and the Claude trio publishes
  `supports_response_schema: false` with `supports_json_object: false`. The wire
  wins for a measured cell; both divergences carry their dates in the entry
  notes and in this record.
- **D-101-16 — the historical capture stays; the addendum adds a second dated
  fixture (S14).** `test/fixtures/nan-models-wire-2026-12-11.json` is the
  phase-A record its facts cite; the addendum's corpus parses
  `test/fixtures/nan-models-wire-2026-12-14.json`, the capture whose 21 rows
  carry `function_calling_endpoints` and whose seven December ids carry full
  rows. Two dated captures, each cited, instead of rewriting a dated file.

## Acceptance criteria (addendum)

| id  | S#            | Criterion                                                                                                                                                                                                                                     | Check                                                                                                                                      |
| :-- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| C10 | S14, S15      | `parseLiveRow` carries `functionCallingEndpoints` when the row publishes a well-typed non-empty string list, and omits the key for absent/empty/ill-typed values                                                                              | endpoints tri-state group of `test/issue-101-tool-endpoints-precedence.test.ts` exits 0                                                    |
| C11 | S14           | A served chat model whose row excludes `/v1/chat/completions` sends no `tools`/`tool_choice`; a row that includes it, or publishes nothing, keeps them; the facts record the distinction                                                      | tools-less + facts groups exit 0                                                                                                           |
| C12 | S15           | A present wire `true`/`false` overrides the catalog on `reasoning`, `input`, mid-conversation compat and the offered ladder; a `null`/absent cell leaves the catalog value untouched; `models.json` and `MEASURED_PINS` keep their precedence | precedence group exits 0                                                                                                                   |
| C13 | S16           | `qwen3.8-max` sends the classic `max_tokens` (no catalog entry opts out), and its `NAN_MODEL_FACTS.maxTokensSemantics` is `bounds-total` with the answer cited                                                                                | `bun test ./test/issue-34-max-completion-tokens.test.ts ./test/issue-99-seven-new-models.test.ts` exits 0; facts group exits 0             |
| C14 | S14, S15, S16 | Gates clean, READMEs in parity, version bumped under the pi-aligned policy, no AI stamp in code, no out-of-scope movement                                                                                                                     | `bun test` exits 0 in budget; `bun run typecheck` exits 0; heading diff empty; `rg "version-1.10.2-blue" README.md README.es.md` → 1 and 1 |

## Tasks (addendum)

- **P11** — RED: `test/issue-101-tool-endpoints-precedence.test.ts` against the
  2026-12-14 fixture (endpoints tri-state, tools-less serving, wire precedence,
  null never competing).
- **P12** — `src/fetch-models.ts` (parse + `applyWireCapabilities`), the
  sanitizer option, the wrapper wiring, the facts layer and the `qwen3.8-max`
  retirement; regenerate.
- **P13** — READMEs EN/ES, AGENTS.md, CHANGELOG, version `1.10.2`; gates and the
  base-vs-change differential; hand-off.

## Risk tier (addendum)

```
$ ceremony tier classify --paths src/fetch-models.ts src/openai-compat-sanitizer.ts \
    src/provider-factory.ts src/model-facts-core.ts scripts/model-facts.ts \
    scripts/manual-overrides.ts test/issue-101-tool-endpoints-precedence.test.ts \
    README.md README.es.md AGENTS.md package.json CHANGELOG.md
{ "contract": "risk-tier-verdict@1", "tier": "standard",
  "reason": "1 path(s) carry executable content: src/fetch-models.ts",
  "task_size": { "ceremony": "unit-doc", "verification": "gates" } }
```

Computed, not chosen: `standard`.

## Scope notes (addendum)

- In scope: S14, S15, and the S16 items that name #101 (`qwen3.8-max`'s
  `maxTokensField`, the tri-state provenance wording, the mimo pin's temporary
  status). S16's other consequences are #73's triggers and stay there.
- Out of scope, unchanged: S10–S12's remaining cells (`max_input_tokens`
  population policy, the `null` policy itself, docs↔wire schema authority,
  cost) and the two "no field yet" asks (mid-conversation tools, cost on the
  wire).
- The live read used to capture the fixture is a token-free `GET /v1/models`
  (HTTP 200, 28 rows); no chat completion was called for this addendum.

- 2026-12-14 — Addendum resolved from state: issue #101 was closed and PR #102
  merged, then two owner comments (2026-12-11 evening, 2026-12-14) and one #73
  answer extended the unit. S14/S15/S16 frozen, obligations O18–O24 cut
  `planned`, risk tier recomputed `standard`, before the first line of code.
- 2026-12-14 — P11: the 2026-12-14 wire captured once (token-free `GET
/v1/models`, HTTP 200, 28 rows, 21 with `function_calling_endpoints`) and the
  addendum corpus written RED first. The phase-A corpus showed three expected
  failures (the populated `parallelToolCalls` cells, the retired override, the
  reversed advisory-3 rule), each updated with its justification row.
- 2026-12-14 — P12: `applyWireCapabilities` shared by the merge and the read
  path, `dropTools` at the payload boundary, the facts cells moved to
  `live-models`/`nan-73-answers`, `qwen3.8-max`'s `max_completion_tokens`
  retired. `bun run generate-models` reproducible.
- 2026-12-14 — P13: READMEs EN/ES (endpoint-scoped tools row, the three-GPT
  correction, the qwen3.8-max retirement, the facts precedence), AGENTS.md
  verified-facts block, CHANGELOG `1.10.2`, version `1.10.2` (the badges already
  said so — the previous downgrade left them ahead of `package.json`).
- 2026-12-14 — differential base `37319d9` vs head over the same fixture: no id,
  limit, `input` or `reasoning` movement; the four `off` maps D-101-17 records
  are the only capability surface that moved beyond the requested cells.
