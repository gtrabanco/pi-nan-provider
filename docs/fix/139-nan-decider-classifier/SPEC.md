---
type: feature
scope: large
roadmap_summary: Register NaN's qwen4-35b-a3b-decide decision model as a pi-provider-core classifier (never a chat model), with facts, config docs and tests (#139)
---

# 139 — nan-decider-classifier

> One-line: use `pi-provider-core`'s classifier catalog contract to register NaN's `qwen4-35b-a3b-decide` as a `nan` classifier, excluded from every chat surface, with facts, config documentation and offline tests.

```text
doc-provenance@1
written_by: agentic-workflow@5.1.0-canary.20261230.1
schema: @gtrabanco/agentic-workflow-schema@5.1.0-canary.20261230.1
format: unit-doc@2
grammars: {"findings-table":1,"log-kind":1,"obligations":1,"unit-doc":1}
created_by: {"tool":"pi coding agent (write/edit + resolved CLI)","model":{"name":"DeepSeek V4-Flash","version":"nan/deepseek-v4-flash"}}
```

```text
retention-declaration@1
path | disposition
TASKS.md | trimmable · legacy carrier
PLAN.md | trimmable
progress.md | trimmable · legacy carrier
ACCEPTANCE.md | trimmable · legacy carrier
testing.md | trimmable
CHECKLIST.md | trimmable
BRIEF.md | trimmable
pr-body.md | trimmable
external-verify.md | trimmable
review-findings.md | trimmable
planning-findings.md | trimmable
SPEC.md | kept
decisions.md | kept
known-issues.md | kept
planning-obligations.md | kept
planning-evidence.md | kept
architecture-notes.md | kept
sources.md | kept
research.md | kept
```

## Issue

`#139` — tracked issue in `gtrabanco/pi-nan-provider`: "Decisor nativo NaN: qwen4-35b-a3b-decide como clasificador del router de decisiones (parte provider)". The PR must close it via `Closes #139` in the body. The owner instruction this unit applies is `#139 use pi-provider-core for classifier`; `pi-provider-core@1.12.2` (issue #42) now owns the classifier catalog contract and decider primitive, so this provider declares a catalog classifier row and consumes the core's conversion/resolution seams instead of writing a custom classifier engine.

## Specs

**S1 — Owner instruction (verbatim).**

> #139 use pi-provider-core for classifier

**S2 — Issue title (verbatim).**

> Decisor nativo NaN: qwen4-35b-a3b-decide como clasificador del router de decisiones (parte provider)

**S3 — Scope row 1: register the NaN classifier through the shared factory.**

> | 1 | Clasificador NaN en el provider | Registrar en el provider NaN un `ClassifierModel` id `qwen4-35b-a3b-decide` (provider `nan`, baseUrl `https://api.nan.builders/v1`) vía el mapa `classifiers` de `createProvider` (pi-ai `providers.classifiers`), api `openai-decisions` para texto; opcional segundo registro/variante con api `typesafe-system-one` + `compat.imageInput: "images"` e `inputLimits.images.maxPerRequest: 8` para las decisiones con imagen vía `/v1/systemone`. `contextWindow: 262144`, coste `input: 12 créditos/M ⇒` tarifa en la unidad de pi-ai, `output: 0`. La factory compartida (`src/provider-factory.ts`) es el único punto — nada de fichero provider-paralelo (regla AGENTS). |

**S4 — Scope row 2: never a chat model.**

> | 2 | No-catálogo-chat | `qwen4-35b-a3b-decide` **NO** entra como chat model: la fila live publica `mode: "decision"` y `mergeLiveWithGenerated` del core ya excluye `mode !== "chat"` (medido). Añadirfila `NON_CHAT_MODEL_IDS` explícita con cita a la doc (`https://nan.builders/docs/api`, checked 2026-12-29) para cubrir el caso snapshot-fallback sin live. Verificar que el served-set no lo filtra como desconocido en `/nan-mcp` y que no aparece en el selector. |

**S5 — Scope row 3: preference and kill-switch through the core config.**

> | 3 | Preferencia + kill-switch por config | Documentar y, si el core lo permite tras su design+plan, escribir defaults en `pi-nan-config.json`: `defaultModel: "auto"`, `router.decider: { provider: "nan", model: "qwen4-35b-a3b-decide" }`. Desactivación sin tocar código: `router.policy: "never"` (router sin gasto) o `defaultModel: "off"` (sin router); pin de OTRO decisor = `router.decider: { provider: "<otro>", model: "<id>" }` (p.ej. volver a `qdiv0`/`clef-2`). Superficie visible en `/nan-settings` junto al bloque GPU/media. Env override coherente con el patrón del core (`NAN_*` → `PI_CORE_*`). |

**S6 — Scope row 4: no conflicts with other providers.**

> | 4 | Sin conflictos | El decisor vive Bajo el namespace `nan` (registro por provider en pi): no colisiona con `qdiv0/auto` ni con los classifiers clef del host. `qwen4-35b-a3b-decide` no existe como chat id físico en el catálogo generado ⇒ `registerVirtualModel`/classifier no chocan con el registry (`findOfType("classifier", "nan", …)` resuelve único). Documentar la precedencia acordada con el core: providers ya configurados con classifier propio siguen sirviéndolo; NaN solo aporta el suyo cuando nadie más tiene uno o se clava por config. |

**S7 — Scope row 5: facts, docs and changeset.**

> | 5 | Facts + docs | Añadir la fila a `NAN_MODEL_FACTS` (billing class `decision`, endpoints `/v1/decisions` + `/v1/systemone`, pricing 12/1.2/0) y a `docs/api-facts/` (nueva celda en `model-catalog-authority.md` o fichero propio). README EN/ES: registrar el decisor en Features/Models tablas y la sección de configuración `pi-nan-config.json`, con regla de paridad de encabezados. Changeset fragment (surface `src/` + catálogo). |

**S8 — Scope row 6: test-first, zero network, suite ≤ 5 s.**

> | 6 | Tests | Test-first por fila: el clasificador se resuelve (`findOfType("classifier","nan","qwen4-35b-a3b-decide")`) con la forma wire correcta (`openai-decisions` payload contra fixture local, `network-guard` activo); el NO-chat se mantiene (un test que aserta que la fila live `mode: "decision"` no produce chat model y que el id NO está en el set servido); el pin `decider.model` ajeno a un candidato se cubre como caso core (reportar upstream, no test local del core). Suite ≤ 5 s, inyectando `fetchImpl` — cero red real. |

**S9 — Done criteria (verbatim).**

> - `findOfType("classifier", "nan", "qwen4-35b-a3b-decide")` resuelve desde el provider NaN con api `openai-decisions` y base NaN.
> - El id no aparece como chat model en pi bajo ningún estado (live, snapshot-only, ni overlay).
> - Config: activar (default), apagar (`router.policy: never` / `defaultModel: off`) y pin a otro decisor documentados en ambos README y `/nan-settings`.
> - `bun test` ≤ 5 s verde, `bun run typecheck` limpio, `bun run fmt`, changeset, paridad README EN/ES.
> - Los 3 gaps del core reportados upstream (mismo patrón del reporte S4 de #138) — bloqueantes solo para el wiring del router virtual, no para las filas 1–2, 5–6.

**S10 — Owner re-verification directive for the lane (comment, verbatim excerpt).**

> **Re-verificar en diseño+plan**: la cara System One de pi-provider-core se va a ampliar (owner, 2026-12-29): el carril es #42 (primitiva `decider.ts` + helpers + 7 hooks), y al ejecutarse creepará cobertura. Cuando este lane arranque, VUELVER A REVISAR qué más de lo expuesto por System One/decisions puede integrarse por esa vía en la parte provider, más allá del clasificador ya descrito arriba. Pistas concretas sobre las que revisar contra el core vigente en ese momento:
>
> - Nuevos helpers tipados (`decideRetry`, `decideBlock`, `decideContinue`, `decideCompaction`) y hooks nuevos que #42 añada, p.ej. prefilter de tool-calls con escalada a `ui.confirm` o skill de recomendaciones vía codemode `models.classify()`: cada uno es un punto donde `nan/qwen4-35b-a3b-decide` pasa a usarse automáticamente — verificar que la resolución por catálogo los cubre y que la config de preferencia/kill-switch de este issue sigue aplicando a TODOS los puntos, no solo al router.
> - Cobertura de las dos rutas del modelo: texto (`/v1/decisions`, api `openai-decisions`) e imagen (`/v1/systemone`, api `typesafe-system-one`, ≤8 imágenes base64) — cualquier hook nuevo con input de imagen debe poder resolverse por la variante systemone.
> - Nuevos transitivos de pi-ai (si aparecen más apis classifier o campos de pregunta nuevos en pi), y nuevos endpoints de decisiones del gateway NaN si los publica (revisar `GET /v1/models` y openapi.json en ese momento).
> - Actualizar en consecuencia: clasificador(es) registrados, `NAN_MODEL_FACTS`, `NON_CHAT_MODEL_IDS`, defaults de `pi-nan-config.json`, README×2 y tests.

**S11 — Core-side gaps stay out of scope (verbatim excerpt).**

> ## Fuera de alcance (pertenece al diseño+plan de pi-provider-core)
>
> - Publicar `decision-router`/`auto-router` en el barrel del core (gap 1).
> - Generalizar `DECIDER_MODEL_CANDIDATES`/`DECIDER_API` para aceptar decisores de otros providers, y la precedencia viva multi-provider (gaps 2–3).
> - Registrar el router virtual `<id>/auto` desde el core (`registerQdiv0AutoRouter` renombrado a profile-neutro) y su wiring con `ctx.modelRegistry`.

## Impact

- **Core classifier contract (re-verified 2026-12-31 against the installed `pi-provider-core@1.12.2`):** `GeneratedModelEntry.type: "classifier"` is converted by `baselineClassifierModels(source, generated?)` into `ClassifierModel`s with `api: DECIDER_API` (`"typesafe-system-one"`), `compat: { imageInput: "images", sendImageOptInHeader: false }`, and `inputLimits` forwarded verbatim; the core's `createNanCompatibleProvider` resolves that classifier API through `resolveTypesafeSystemOneApi()` and wires it under `createProvider({ classifiers: { [DECIDER_API]: api } })`. pi-ai 1.12.0 has no `openai-decisions` lazy-factory export on its root/compat and the core exports no resolver for it; NaN's `/v1/systemone` is Clef-compatible and accepts both text and image questions (up to 8 images), so the single core classifier row covers both routes. This supersedes S9's `api openai-decisions` cell: the provider follows S1 (`use pi-provider-core for classifier`) and S10 (re-verify against the current core), registering api `typesafe-system-one` through the core contract instead of inventing a parallel loader.
- **Vendor wrapper (`src/provider-factory.ts`):** this package still builds its own provider to keep the three recorded vendor slots (vendor mid-convo guard D-138-04, pure served-set composer D-138-05, vendor attribution/mid-convo sink), so the classifier wiring mirrors the core factory's documented shape: `nanBaselineClassifierModels(source)` (core `baselineClassifierModels` + vendor attribution) added to the baseline `models`, and `classifiers: { [DECIDER_API]: resolveTypesafeSystemOneApi()() }` when the host pi-ai build exposes the factory (soft `undefined` when it does not — startup never fails).
- **Catalog split:** `scripts/generate-models.ts` emits chat rows in `NAN_GENERATED_MODELS` (unchanged 25-id chat surface) and classifier rows in `NAN_CLASSIFIER_MODELS`; `src/core-connection.ts` installs their concatenation into the core catalog access so `baselineModels`/`mergeLiveWithGenerated`/`buildOverlayMap` exclude classifiers while `baselineClassifierModels` sees them. `NAN_MODEL_FACTS` gains the classifier row (billing class `decision`, cost 12/0/1.2/0, endpoints in its provenance note) so the exported facts record covers both billed surfaces.
- **Consumers:** `src/fetch-models.ts` (`NON_CHAT_MODEL_IDS` row, `NAN_CLASSIFIER_MODELS` re-export, `nanBaselineClassifierModels`), `src/core-connection.ts` (combined catalog install), `src/index.ts` (`registerDeciderHooks(pi)` so core's tool-call prefilter and compaction hooks resolve the NaN classifier), `src/feedback-command.ts` (`/nan-settings` decider status from core's config loader), `src/model-facts.ts`/`src/model-facts-core.ts`/`scripts/model-facts.ts` (billing class `decision` + classifier declaration), `scripts/manual-overrides.ts` (override entry with provenance note), `scripts/generate-models.ts` (type/inputLimits/classifier split), `scripts/models.generated.ts` (regenerated).
- **Existing tests:** `test/issue-47-model-facts.test.ts` pins the facts record as chat-only and `CATALOG_IDS` as the catalog; the classifier fact row is an explicit contract change recorded in `test/decisions.md`. Count-based chat assertions (`provider.getModels().length === NAN_GENERATED_MODELS.length`, legacy `compat`, `tier-detection`, `fetch-models`) stay green because `NAN_GENERATED_MODELS` remains the chat list.
- **Docs:** `README.md`/`README.es.md` gain the classifier Features row, the Models-table note and the `pi-nan-config.json` configuration subsection (identical heading levels), `docs/api-facts/decision-classifier.md` carries the measured facts, `AGENTS.md` points to it.
- **Not touched live:** no live NaN API call and no probe spend; the wire shape is exercised against an injected `fetch` fixture under `test/network-guard.ts`.

## Surfaces

- provider-factory-classifier
- catalog-generator-classifier
- model-facts
- nan-settings-decider
- readmes
- changeset

## Integration surfaces

| Surface or consumer                                                                                                       | Wiring this unit delivers                                                                                                               | Status |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `pi-provider-core` classifier catalog contract (`baselineClassifierModels`, `resolveTypesafeSystemOneApi`, `DECIDER_API`) | imported and consumed in `src/provider-factory.ts`; generated `type: "classifier"` row installed in the core catalog access             | P2–P3  |
| pi-ai provider classifier map (`createProvider({ classifiers })`)                                                         | registered under `"typesafe-system-one"` with models added to `getAllModels` while `getModels` stays chat-only                          | P3     |
| `NON_CHAT_MODEL_IDS` / live `mode: "decision"` exclusion                                                                  | row added with citation; `mergeLiveWithGenerated`/`baselineModels`/offline snapshot tests prove the id never enters the chat served set | P2     |
| `pi-nan-config.json` (`defaultModel`, `router.policy`, `router.decider`)                                                  | documented example + kill-switch/pin; `/nan-settings` renders effective config through the core loader                                  | P4     |
| Core decider hooks (`registerDeciderHooks`)                                                                               | registered from the extension entrypoint so `tool_call` and `session_before_compact` resolve the catalog classifier                     | P3     |
| `NAN_MODEL_FACTS` + `docs/api-facts/`                                                                                     | classifier facts row (billingClass `decision`, cost 12/0/1.2/0, endpoints note) and new fact topic file; AGENTS table links it          | P4     |
| README EN/ES mirrors                                                                                                      | Features row, Models note, configuration subsection; heading-level parity green                                                         | P4     |
| `.changesets/` fragment                                                                                                   | one feature fragment citing #139; `package.json` version untouched                                                                      | P4     |

## Non-functional requirements

| Requirement         | Applies to                                                                                   | Status |
| ------------------- | -------------------------------------------------------------------------------------------- | ------ |
| security-by-default | tests inject `fetch`/`apiKey`; `network-guard` stays active; no key read or logged           | O6     |
| observability       | `/nan-settings` shows the effective decider/provider/policy/config source                    | O3     |
| perf                | classifier conversion is the core's single pass; test suite stays within the existing budget | O6     |
| i18n-and-copy       | README EN/ES stay structural mirrors; changeset in English                                   | O5     |

The project charter carries no separate `Standing requirements` slot beyond AGENTS.md; rows answer from those rules (`slot absent` degrade noted for review).

## Retirements

Strictly additive unit: no existing surface is removed. The old `NAN_GENERATED_MODELS` chat list keeps its 25 rows; the classifier arrives as the new `NAN_CLASSIFIER_MODELS` export and reuses `NAN_GENERATED_MODELS` consumers unchanged. The only behavior superseded is the previous absence of a `type: "classifier"` catalog row and of `provider.classify`. No inventory retirement is claimed.

## Non-goals

- No `openai-decisions` transport/loader in this package: `pi-provider-core@1.12.2` owns the classifier contract on `typesafe-system-one` (S1, S10), and a second custom loader would duplicate the core's host-anchored pi-ai loader.
- No virtual `<nan>/auto` router registration or `decision-router`/`auto-router` export: still upstream gaps (#139 scope "Fuera de alcance"); only the classifier row and its resolution are provider work.
- No live NaN probe of `/v1/decisions` or `/v1/systemone`: the model facts come from the issue's recorded 2026-12-29 verification; tests stay offline with injected fetch.
- No new config writer for `pi-nan-config.json` router keys: the core owns the config schema/loader; `/nan-settings` renders it and the README documents editing/kill-switches.
- No changeset version bump; no AI stamp in code.

## Risk tier

Computed with the resolved CLI over the planned set:
`bunx -y @gtrabanco/agentic-workflow@5.1.0-canary.20261230.1 ceremony tier classify --paths src/provider-factory.ts src/fetch-models.ts src/core-connection.ts src/feedback-command.ts src/index.ts src/model-facts-core.ts src/model-facts.ts scripts/generate-models.ts scripts/manual-overrides.ts scripts/model-facts.ts scripts/models.generated.ts test/issue-139-nan-decider-classifier.test.ts test/issue-47-model-facts.test.ts README.md README.es.md AGENTS.md docs/api-facts/decision-classifier.md`

```json
{
	"contract": "risk-tier-verdict@1",
	"tier": "standard",
	"reason": "1 path(s) carry executable content: src/provider-factory.ts",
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
		"changed": ["src/provider-factory.ts"],
		"escalating": ["src/provider-factory.ts"],
		"inert": []
	}
}
```

- **Tier** — `standard` · **Task Size** — `understood + contained + resumable`
- **Named high-risk item** — `none — not a high-tier unit`

## Future

none (upstream virtual-router wiring remains in pi-provider-core#42, not deferred by this unit).

## Future cost

- Any future classifier model enters `MANUAL_OVERRIDES` with `type: "classifier"` and an explicit provenance note; `bun run generate-models` splits it into `NAN_CLASSIFIER_MODELS`, and `scripts/model-facts.ts` must declare its facts row (the generator fails otherwise).
- If `pi-provider-core` later exports an `openai-decisions` classifier factory or a router config writer, re-verify `baselineClassifierModels` (`DECIDER_API`) before changing the provider registration; the `typesafe-system-one` row already covers text+image via `/v1/systemone`.

## Applicable tests

- `test/issue-139-nan-decider-classifier.test.ts` — new acceptance corpus: classifier model resolution/wire shape, no-chat exclusion, config/settings visibility, facts/docs/changeset/repo checks.
- `test/issue-47-model-facts.test.ts` — facts record shape extended with the classifier row (intentional contract change recorded in `test/decisions.md`).
- `test/provider-factory.test.ts`, `test/fetch-models.test.ts`, `test/tier-detection.test.ts`, `test/compat.test.ts`, `test/generated-catalog.test.ts`, `test/issue-70-repo-skills.test.ts`, `test/issue-72-readme-heading-parity.test.ts`, `test/issue-120-nan-gpu.test.ts`, `test/issue-123-admission.test.ts` — regression surface for chat counts, settings, catalog and README parity.

## Known pre-existing issues

- `bun test test/compat.test.ts` run alone fails at module load (`stateFile()` called before `ensureNanCoreInstalled()` at line 10); the full suite passes because another file installs the profile first. Pre-existing, does not affect this unit (frozen at the base commit); the full-suite gate is the recorded acceptance and this unit does not change `test/compat.test.ts`.
- Host load makes the full suite exceed 5 s wall clock (baseline 8.71 s on this loaded host, 1348 pass/0 fail), matching the environment note in prior units; CPU user time and test count are reported honestly in evidence.

## Tasks

- **P1** — write the RED acceptance suite `test/issue-139-nan-decider-classifier.test.ts` (classifier resolution + `/systemone` wire fixture + non-chat exclusion + config/settings + facts/docs/changeset checks) and freeze the unit ledgers; verify it fails on the base commit for the new-behaviour reasons and record the test/decisions row. (validator: `bun test test/issue-139-nan-decider-classifier.test.ts` exits 1 on base and exits 0 after implementation) (Implements: S1, S8)
  - Relevant files: test/issue-139-nan-decider-classifier.test.ts, test/decisions.md, docs/fix/139-nan-decider-classifier/planning-evidence.md, docs/fix/139-nan-decider-classifier/planning-obligations.md
- **P2** — extend `scripts/manual-overrides.ts` + `scripts/generate-models.ts` for `type: "classifier"`/`inputLimits`, add the `qwen4-35b-a3b-decide` override and `NON_CHAT_MODEL_IDS` row, regenerate the split chat/classifier catalog and extend `NAN_MODEL_FACTS` (billing class `decision`, cost 12/0/1.2/0, provenance note) with the classifier declaration. (validator: `bun run generate-models` exits 0 and `bun test test/generated-catalog.test.ts test/issue-47-model-facts.test.ts test/issue-139-nan-decider-classifier.test.ts` exits 0) (Implements: S4, S7)
  - Relevant files: scripts/manual-overrides.ts, scripts/generate-models.ts, scripts/models.generated.ts, scripts/model-facts.ts, src/fetch-models.ts, src/model-facts-core.ts, src/model-facts.ts
- **P3** — wire the core classifier contract into the shared factory and entrypoint: `nanBaselineClassifierModels` (core `baselineClassifierModels` + vendor attribution), `classifiers: { [DECIDER_API]: resolveTypesafeSystemOneApi()() }`, combined catalog access in `src/core-connection.ts`, and `registerDeciderHooks(pi)` in `src/index.ts`. (validator: `bun test test/issue-139-nan-decider-classifier.test.ts test/provider-factory.test.ts test/fetch-models.test.ts test/tier-detection.test.ts` exits 0) (Implements: S1, S3, S6, S10)
  - Relevant files: src/provider-factory.ts, src/fetch-models.ts, src/core-connection.ts, src/index.ts
- **P4** — surface the decider in `/nan-settings` (effective policy/provider/model/config path from the core loader), add `docs/api-facts/decision-classifier.md`, update `AGENTS.md`, both READMEs (Features/Models/config section with heading parity), and create the changeset fragment. (validator: `bun test test/issue-139-nan-decider-classifier.test.ts test/issue-72-readme-heading-parity.test.ts test/issue-120-nan-gpu.test.ts` exits 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` exits 0) (Implements: S5, S7, S9)
  - Relevant files: src/feedback-command.ts, README.md, README.es.md, AGENTS.md, docs/api-facts/decision-classifier.md, .changesets/
- **P5** — run the full gates in the foreground (`bun run generate-models`, `bun test`, `bun run typecheck`, `bun run fmt`), base-vs-change differential on touched suites, update evidence/obligation statuses and session log, remove any scratch files. (validator: `bun test` exits 0; `bun run typecheck` exits 0; `bun run fmt --check` exits 0; differential records no unrequested change) (Implements: S1, S9)
  - Relevant files: docs/fix/139-nan-decider-classifier/SPEC.md, docs/fix/139-nan-decider-classifier/planning-obligations.md, docs/fix/139-nan-decider-classifier/planning-evidence.md, docs/LOGS.md

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **L1** — 2026-12-31, owner instruction, verbatim:
  ```
  #139 use pi-provider-core for classifier
  ```
- **D1** — 2026-12-31, owner issue #139 + re-verification directive (2026-12-29 comment): the classifier is registered through `pi-provider-core@1.12.2`'s classifier catalog contract (`type: "classifier"` row, `baselineClassifierModels`, `DECIDER_API = "typesafe-system-one"`, `resolveTypesafeSystemOneApi`), superseding the `openai-decisions` api cell of the original done criterion because the core owns the classifier contract and NaN `/v1/systemone` covers text and image questions.
- **P1** — 2026-12-31, RED corpus + ledgers written: `bun test test/issue-139-nan-decider-classifier.test.ts` failed on base `e561e01` with `Export named 'NAN_CLASSIFIER_MODELS' not found` before implementation; unit ledgers frozen and validated. Commit `2820f52`.
- **P2** — 2026-12-31, catalog/generator/facts classifier row landed: `NAN_CLASSIFIER_MODELS` split, `NON_CHAT_MODEL_IDS` row, `NAN_MODEL_FACTS` decision row, tests extended with path-protection records. Commit `2820f52`.
- **P3** — 2026-12-31, factory/core classifier wiring + decider hooks landed: `nanBaselineClassifierModels`, `classifiers: { [DECIDER_API] }`, combined catalog access, `registerDeciderHooks(pi)`. Commit `c766eff`.
- **P4** — 2026-12-31, `/nan-settings` decider status, `docs/api-facts/decision-classifier.md`, AGENTS row, README EN/ES classifier + `pi-nan-config.json` section, feature changeset. Commit `c766eff`.
- **P5** — 2026-12-31, gates/evidence: full suite green, typecheck/fmt clean, differential base-vs-head 42/0 both sides, obligations flipped to verified in this receipt commit.
- **E1** — 2026-12-31, `bun test test/issue-139-nan-decider-classifier.test.ts` · exit 0 · 10 pass/0 fail (classifier resolution, `/systemone` wire, 8-image cap, non-chat exclusion, core decider/config, hooks, `/nan-settings`, facts/docs/changeset).
- **E2** — 2026-12-31, `bun run generate-models` · exit 0 · `Wrote .../scripts/models.generated.ts (26 models: 25 chat, 1 classifier)`; timestamp-ignored diff empty after regeneration.
- **E3** — 2026-12-31, `bun test test/issue-139-nan-decider-classifier.test.ts test/fetch-models.test.ts test/issue-15-non-chat-live-ids.test.ts test/issue-32-stale-nonchat-overlay.test.ts` (and full suite) · exit 0 · non-chat exclusion across live/snapshot/overlay green; eight `NON_CHAT_MODEL_IDS` rows pinned.
- **E4** — 2026-12-31, `bun test test/issue-139-nan-decider-classifier.test.ts` · exit 0 · unique classifier under provider `nan`; extension registers `tool_call` + `session_before_compact` core hooks.
- **E5** — 2026-12-31, `bun test test/issue-139-nan-decider-classifier.test.ts test/issue-72-readme-heading-parity.test.ts test/issue-120-nan-gpu.test.ts` · exit 0; `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` · exit 0 (parity-ok).
- **E6** — 2026-12-31, `bun test test/issue-47-model-facts.test.ts test/issue-139-nan-decider-classifier.test.ts` · exit 0 · classifier facts row `billingClass: "decision"`, cost 12/0/1.2/0, endpoints note; topic doc linked from AGENTS.md.
- **E7** — 2026-12-31, base `e561e01` RED check · `bun test test/issue-139-nan-decider-classifier.test.ts` exit 1 (`NAN_CLASSIFIER_MODELS` missing; no classifier registration); after change same command exit 0; `test/decisions.md` + unit path-protection records updated.
- **E8** — 2026-12-31, changeset `.changesets/2026-12-31-feature-61bc17ab.md` (type feature, issue 139); `git diff e561e01 -- package.json` empty; AI-stamp scan over src/scripts/test/skills empty; `bun test test/repo-layout.test.ts test/repo-layout-sweep.test.ts test/issue-70-repo-skills.test.ts test/issue-94-typebox-declaration.test.ts` exit 0 (part of full run).
- **E9** — 2026-12-31, full `bun test` · exit 0 · 1361 pass / 0 fail / 9068 expect / 90 files (8.45 s and 10.34 s wall on this loaded host; baseline was 1348/0 in 8.71 s); `bun run typecheck` · exit 0 (137 files); `bun run fmt --check` · exit 0; base-vs-change differential on provider-factory/fetch-models/tier-detection/issue-72 held 42 pass/0 fail both sides, generate-models diff only the classifier additions + timestamp.
- **E10** — 2026-12-31, `rg -n "registerQdiv0AutoRouter|decision-router" src/` · exit 1 / no matches · no virtual router wiring added; the three core gaps stay out of scope per issue #139.

## Next

Stop and hand the diff, ledger state and verification receipt to the owner as external verifier (aw-apply §8).

## References

- Issue #139: https://github.com/gtrabanco/pi-nan-provider/issues/139
- Upstream core lane: gtrabanco/pi-provider-core#42 (classifier catalog contract + decider primitive shipped in 1.12.2)
- Related units: docs/features/136-pi-provider-core-adoption/SPEC.md, docs/features/138-pi-provider-core-import-sweep/SPEC.md
- Docs: docs/api-facts/decision-classifier.md, docs/api-facts/model-catalog-authority.md

## Branch

`fix/139-nan-decider-classifier`

## Depends on

none (consumes the already-installed `pi-provider-core@1.12.2`).

## Regression scope

- Existing chat catalog/served set: `bun test test/provider-factory.test.ts test/fetch-models.test.ts test/tier-detection.test.ts test/generated-catalog.test.ts test/catalog-refresh-2026-12-03.test.ts` stays green with the 25-id chat surface unchanged (classifier only adds a classifier row + `getAllModels` entry).
- Existing `/nan-settings` behavior: `bun test test/issue-119-nan-feedback-flow.test.ts test/issue-120-nan-gpu.test.ts test/issue-123-admission.test.ts` stays green; only a new status block for the decider is added.
- Existing model facts contract: `bun test test/issue-47-model-facts.test.ts test/issue-101-live-capability-rows.test.ts` stays green with the documented classifier-row extension.
- README heading parity and repo layout/skills: `bun test test/issue-72-readme-heading-parity.test.ts test/repo-layout.test.ts test/issue-70-repo-skills.test.ts test/issue-94-typebox-declaration.test.ts` stays green.
