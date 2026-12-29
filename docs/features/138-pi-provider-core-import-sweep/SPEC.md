---
type: feature
scope: large
roadmap_summary: Complete #136 engine adoption — delete the local duplicate engine rows and consume pi-provider-core seams (import sweep)
---

# 138 — pi-provider-core-import-sweep

> One-line: execute the retirement table #137 left undone — delete the local duplicate engine rows (dead loader/sanitizer, sinks/env family, composer, motors) and consume the `pi-provider-core` seams, keeping only the NaN vendor layer (catalog, media tools, GPU, feedback, `NAN_MODEL_FACTS`).

```text
doc-provenance@1
written_by: agentic-workflow@5.0.3
schema: @gtrabanco/agentic-workflow-schema@5.0.3
format: unit-doc@2
grammars: {"findings-table":1,"log-kind":1,"obligations":1,"unit-doc":1}
created_by: {"tool":"pi-web codemode (agentic-workflow runner)","model":{"name":"GLM 5.3 Flash","version":"unlimited:z.ai/glm-5.3-flash"},"reasoning_effort":"high"}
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

## Specs

Requirements cut one per distinct ask, in the issue's order: the sweep itself (S1), the five-row per-row criterion (S2), survivors untouched (S3), test-first validators (S4), the upstream report (S5), and the done criteria (S6). Corrections carry their own id (none yet).

**S1 — Execute the leftover retirement table of #136: delete the local duplicate engine.**

> «#136 se adoptó vía PR #137: el wiring del engine (`pi-provider-core@1.12.1`) está instalado y verde … Pero la tabla `## Retirements` del SPEC de #136 quedó ejecutada solo en la fila factory/usage/CI. La revisión R1 lo registró como report-note: _"deleting them is a candidate follow-up sweep … recorded here so the successor lane sees the gap"_. Este es ese issue.»

**S2 — Per-row criterion: five groups, each row names its action and its core seam.**

> «| Muertos: `pi-ai-loader.ts`, `openai-compat-sanitizer.ts` | borrar + migrar sus suites … | Sinks/env: `admission.ts`, `api-key.ts`, `base-url.ts`, `attribution.ts`, `nan-state.ts`, `cache-anomaly.ts`, `response-rays.ts`, `http-attempts.ts`, `jsonl-sink.ts`, `zip.ts`, `value-utils.ts`, `reasoning-only-stream-guard.ts` | consumir del core; los sinks vendor del contrato #77 … pasan por `composeDefenseChain({ sinkMode: "own-sink", sinks })` … | Composer: `served-set.ts` | disolver si `ServedSetDeps` del core cubre los casos de test de #65; si no, queda el único survivor con razón escrita | Motores: `fetch-models.ts` (motor, no respuestas NaN), `images.ts` (motor, no defs), `context-overflow-classifier.ts`, `debug-report.ts`, `debug-command.ts` | mover al core; aquí quedan `manual-overrides.ts`, `models.generated.ts`, defs de imágenes, quota table de `/nan-usage`, vocabulario NaN | Slot mid-convo guard (`mid-convo-system.ts`) | decidir: reportar el bug del core … y mantener el wrap vendor hasta fix upstream, o fix en el core primero.»

(elided: the issue's full table — carried row-by-row in the unit's `## Retirements` below with the seam verification of this session.)

**S3 — Test-first validators: one existence/import assertion per retirement row.**

> «Cada fila ⇒ un test de existencia/import en la suite, **test-first**: `expect(existsSync("src/pi-ai-loader.ts")).toBe(false)` + `rg "from \"./pi-ai-loader\"" src/` = 0. Una aserción por fila, never behavioral suites de comportamiento globales — fue el hueco que hizo invisible el sweep en #137.»

**S4 — Upstream report: the 3 hallazgos of #136's leg 2 to pi-provider-core (parallel, blocks only the guard row).**

> «Reportar a `pi-provider-core` los 3 hallazgos reales del leg 2 de #136: (1) self-recursión del catalog-seam si los wrappers del core se pasan por el propio seam, (2) `lazyStream` sin `result()` consumido síncronamente en create-time por su classifier, (3) sinks file asíncronos por defecto vs el contrato #77 de fila-en-disco.»

**S5 — Done criteria.**

> «`wc -l src/*.ts` baja de ~12.900 a ~3.500–4.000 (solo vendor: catálogo, tools, feedback, GPU, wiring). Gate completo verde: `bun test` ≤ 5 s, `bun run typecheck`, `bun run fmt`. README EN/ES paridad + changeset. SPEC del unit con tabla de retiradas donde **cada fila done ⇄ deletión es bidireccional** (lo que dijo #136 y no hizo #137).»

## Impact

- **Consumers of this unit's deliverables:** every `src/` module that still imports a retired local row (measured importers per file in `## Retirements` — PE-003); `src/index.ts` re-exports, `src/provider-factory.ts` chain composition; `test/` suites importing the local paths (`issue-8-pi-ai-instance`, `openai-compat-sanitizer`, `issue-110`, `issue-89`, `issue-52`, the sanitizer-pin suites, `attribution.test.ts`, `issue-65-served-set-pipeline`).
- **What this unit consumes:** `pi-provider-core@1.12.1` seams verified in the installed tarball this session (PE-002): `composeDefenseChain(..., { sinkMode: "own-sink", sinks })`, `createServedSetComposer(overlayMap, deps?)`, `resolveCatalog`/`baselineModels`/`buildOverlayMap`, `buildDebugReport`, `withMidConvoSystemGuard` + the collapse sink, the `pi-ai-loader`, `provider-state` (the profile-backed replacement for the local `nan-state` — the core module's name), `media-gate`, `api-key`, `base-url`, `attribution`, `http-attempts`, `cache-anomaly`, `response-rays`, `jsonl-sink`, `zip`, `value-utils`, `reasoning-only-stream-guard`, `context-overflow-classifier`, `images`, `debug-command`.
- **What stops being true:** `src/pi-ai-loader.ts` and `src/openai-compat-sanitizer.ts` disappear (0 src/ importers today, measured); the vendor chain wrappers inside `src/provider-factory.ts` (own-sink sink wiring, mid-convo slot, composer) reduce to core calls or written-reason survivors; `src/index.ts` re-export targets move to the core; `test/attribution.test.ts` and `test/issue-65-served-set-pipeline.test.ts` re-point from local to core modules.
- **Ask before touching live surfaces:** none — all consumers are inside this repo; forge-side writes (the upstream report) are new public content, signed per the AI-content rule, never re-edits.

## Surfaces

- src-engine-sweep
- test-migration
- readmes
- changeset

## Integration surfaces

| Surface or consumer                                                                                      | Wiring this unit delivers                                              | Status |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------ |
| `pi-provider-core` seams (defense chain, composer, catalog, debug, guards, loaders)                      | imported — every retired local row replaced by the core import         | P2–P5  |
| `test/` suites for the migrated rows (`issue-8`, sanitizer pins, `issue-110`, `attribution`, `issue-65`) | linked — imports re-pointed to the core's modules, semantics unchanged | P2–P5  |
| README EN/ES parity (engine adoption section)                                                            | updated — import-sweep note reflecting the final vendor layer          | P6     |
| `.changesets/` fragment                                                                                  | linked — user-facing src deletion recorded for the release             | P6     |

## Non-functional requirements

| Requirement         | Applies to                                                                                 | Status |
| ------------------- | ------------------------------------------------------------------------------------------ | ------ |
| security-by-default | evidence sinks keep the #77 on-disk-row-when-turn-ends contract via `sinkMode: "own-sink"` | O2     |
| observability       | sidecar names, `/nan-debug`, http-attempts evidence keep identity                          | O3     |
| perf                | `bun test` ≤ 5 s; the served-set composer keeps one-pass-per-read (#65)                    | O4     |
| i18n-and-copy       | README EN/ES stay mirrors; changeset in English                                            | P6     |

The charter carries no separate `Standing requirements` slot beyond the repo AGENTS.md rules; rows above answer from those rules (`slot absent` degrade noted for review).

## Retirements

Each row: the retired local surface, its core replacement (verified in the installed `pi-provider-core@1.12.1` tarball, PE-002), the measured importers it has today (PE-003), and the sweep-suite row that proves it. **Bidirectional rule (the #137 lesson): a row is done only when the file is deleted AND the src/ import count is 0 — and the SPEC row flips to done in the same commit as the deletion.**

| #   | Retired surface                                                                                                   | Replacement (core seam)                                                                                                                                                                                    | Local importers today                                                 | Sweep-suite row                              | Status              |
| --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------- | ------------------- |
| 1   | `src/pi-ai-loader.ts` (465 lines) — dead                                                                          | core `pi-ai-loader`                                                                                                                                                                                        | none in src/                                                          | r1: `existsSync` false + src/ import count 0 | done                |
| 2   | `src/openai-compat-sanitizer.ts` (670) — dead                                                                     | core `openai-compat-sanitizer` / `wrapApiForStrictSanitization`                                                                                                                                            | none in src/ (test suites only)                                       | r2                                           | done                |
| 3   | `src/admission.ts` (839)                                                                                          | core `admission` + own-sink wiring                                                                                                                                                                         | `feedback-command`, `http-attempts` (import loop), `provider-factory` | r3                                           | done                |
| 4   | `src/api-key.ts` (107), `src/base-url.ts` (~63)                                                                   | core `api-key` / `base-url` behind the installed profile                                                                                                                                                   | api-key: 8 src files; base-url: 4                                     | r4                                           | done                |
| 5   | `src/attribution.ts` (152)                                                                                        | core `attribution`                                                                                                                                                                                         | 5                                                                     | r5                                           | done                |
| 6   | `src/nan-state.ts` (182)                                                                                          | core `provider-state` (profile-backed; NaN settings file kept by profile)                                                                                                                                  | 5                                                                     | r6                                           | done                |
| 7   | `src/media-gate.ts` (~172)                                                                                        | core `media-gate`                                                                                                                                                                                          | 2                                                                     | r7                                           | done                |
| 8   | `src/http-attempts.ts` (609)                                                                                      | core `http-attempts` + `createHttpAttemptFileSink` (own-sink)                                                                                                                                              | `debug-report`, `provider-factory`                                    | r8                                           | done                |
| 9   | `src/cache-anomaly.ts` (347), `src/response-rays.ts` (~115)                                                       | core `cache-anomaly` / `response-rays`                                                                                                                                                                     | cache-anomaly: 4; response-rays: 4                                    | r9                                           | done                |
| 10  | `src/jsonl-sink.ts` (107), `src/zip.ts` (114), `src/value-utils.ts` (105)                                         | core `jsonl-sink` / `zip` / `value-utils`                                                                                                                                                                  | jsonl-sink: 5; zip: 1; value-utils: 6                                 | r10                                          | done                |
| 11  | `src/reasoning-only-stream-guard.ts` (572)                                                                        | core `withReasoningOnlyStreamGuard`                                                                                                                                                                        | 1 (`debug-report`)                                                    | r11                                          | done                |
| 12  | `src/context-overflow-classifier.ts` (364)                                                                        | core `context-overflow-classifier`                                                                                                                                                                         | 1 (`mid-convo-system`)                                                | r12                                          | done                |
| 13  | `src/mid-convo-system.ts` (315) — the guard slot row                                                              | core `withMidConvoSystemGuard` + collapse sink — **if** the upstream `lazyStream`/`result()` bug is reported and the vendor wrap must stay, this row survives with its written reason (decisions.md D-row) | 2 (`served-set`, `provider-factory`)                                  | r13                                          | survivor (D-138-04) |
| 14  | `src/served-set.ts` (119) — the composer row                                                                      | dissolve if core `ServedSetDeps` composer passes the #65 suite (compose without catalog install, injected deps, one-pass-per-read); else stays the single survivor with written reason                     | 1 (`provider-factory`)                                                | r14                                          | survivor (D-138-05) |
| 15  | engine of `src/fetch-models.ts` (of 1294; NaN answers, `isDedicatedModelId`, tool policy, generator command stay) | core `resolveCatalog`/`baselineModels`/`buildOverlayMap`/`mergeLiveWithGenerated`                                                                                                                          | 5 src files                                                           | r15                                          | pending             |
| 16  | engine of `src/images.ts` (of 523; `NAN_IMAGE_MODELS`, sizes, rule, `NAN_IMAGE_API` surface stay)                 | core `images` + `pi` adapters                                                                                                                                                                              | 2 src files                                                           | r16                                          | done (D-138-09)     |
| 17  | `src/debug-report.ts` (1658) + `src/debug-command.ts` (247)                                                       | core `buildDebugReport` + core `debug-command` with NaN vocabulary                                                                                                                                         | debug-report: 3; debug-command: 1                                     | r17                                          | done (D-138-10)     |

Survivors with written reason (never touched): media tools #85/#107, GPU CLI #120 (`src/gpu/`), feedback flow #119 (`feedback-flow`/`nan-feedback`/`feedback-command`/`usage` quota table/`commands`), `NAN_MODEL_FACTS` #47 (`model-facts-core.ts`/`model-facts.ts`), catalog (`scripts/manual-overrides.ts`, `scripts/models.generated.ts`), `src/core-connection.ts` (the install seam), `src/providers.ts`, `src/provider-factory.ts` (composition shell), `src/index.ts`, `src/nan-tools.ts`/`nan-tool-defs.ts`, `src/model-facts.ts`.

## Non-goals

- No live NaN probes (no #58 re-probe, no capability re-measurement) — the mid-convo row's bug report is a forge write, never a live call.
- No catalog data changes: roster, rates, pins stay byte-identical to the #137 state.
- No `pi-roam` adapter adoption.
- No release/version change here: `bun run release` owns stamping; only the changeset fragment lands.
- No re-editing of published forge content; upstream reports are new, signed content.
- No new vendor features; the sweep is deletion + import re-point, zero intended behavior change.

## Risk tier

- **Tier** — `standard` · **Task Size** — understood: true / contained_risk: contained / resumable_from_diff: true, ceremony: unit-doc, verification: gates (`runner ceremony tier classify` ran 2026-12-29 on main, empty-change → fail-closed `standard`; the changed-path set is code+test+docs, same tier per the verdict rules)
- **Named high-risk item** — none — not a high-tier unit

## Future

- open 2026-12-29: pending upstream fixes in `pi-provider-core` (the S4 findings), tracked forge-side by the report itself; this unit never fixes the core.

## Future cost

- Future core releases must keep the seams this unit consumes (defense chain own-sink, composer deps, catalog exports, debug builder, loader); the core's gate + this package's extension-load suite are the mitigations.
- The sweep suite (r1–r17) stands as the guard: a future PR re-adding a local engine copy fails it.

## Applicable tests

- New `test/repo-layout-sweep.test.ts`: one existence/import assertion per retirement row r1–r17 (RED-first on main: rows fail pre-sweep, flip green row-by-row as deletions land).
- Migrated suites re-pointed to core imports: `test/issue-8-pi-ai-instance.test.ts`, `test/openai-compat-sanitizer.test.ts`, `test/issue-110-gpt-tools-responses.test.ts`, `test/issue-89-minted-id-collision.test.ts`, `test/issue-52-empty-tool-call-ids.test.ts`, `test/attribution.test.ts`, `test/issue-65-served-set-pipeline.test.ts`, sanitizer-pin suites (`issue-4-token-usage`, `issue-34-max-completion-tokens`, `issue-68-shared-helpers`, `issue-101-tool-endpoints-precedence`, `issue-112-responses-reasoning-status`, `nan-cache-affinity-catalog`, `issue-121-dedicated-models`).
- Standing gates: `test/extension-load.test.ts` (public surface intact), `test/repo-layout.test.ts`, `test/issue-72-readme-heading-parity.test.ts`, the provider-factory-shared guard.

## Known pre-existing issues

- Memory probe degraded (session-ambiguity, 2026-12-29) — does-not-affect this unit (tooling note only).
- #136's R1 report-note (the unfinished retirement table) — that IS this unit; affects: the whole unit.

## Tasks

- P1 — RED-first sweep test: write `test/repo-layout-sweep.test.ts` with one existence/import assertion per retirement row r1–r17; watch rows fail on main (validator: `bun test test/repo-layout-sweep.test.ts` exits 1 pre-sweep, 0 post-P5)
  (Implements: S3)
  - Relevant files: test/repo-layout-sweep.test.ts
- P2 — Dead files: delete `src/pi-ai-loader.ts` + `src/openai-compat-sanitizer.ts`; re-point their 7 test suites to the core imports (validator: r1–r2 green; `bun test test/issue-8-pi-ai-instance.test.ts test/openai-compat-sanitizer.test.ts test/issue-110-gpt-tools-responses.test.ts` exits 0)
  (Implements: S1, S2, S3)
  - Relevant files: src/pi-ai-loader.ts, src/openai-compat-sanitizer.ts, test/issue-8-pi-ai-instance.test.ts, test/openai-compat-sanitizer.test.ts, test/issue-110-gpt-tools-responses.test.ts
- P3 — Sinks/env family: delete the 13 local files (admission, api-key, base-url, attribution, nan-state, media-gate, cache-anomaly, response-rays, http-attempts, jsonl-sink, zip, value-utils, reasoning-only-stream-guard) and re-point all src/ importers to the core; wire the vendor sinks through `composeDefenseChain({ sinkMode: "own-sink", sinks })` in `provider-factory.ts` (validator: r3–r11 green; `bun run typecheck` exits 0; `bun test test/attribution.test.ts test/issue-58-mid-convo-system.test.ts` exits 0)
  (Implements: S1, S2, S3)
  - Relevant files: src/admission.ts, src/api-key.ts, src/base-url.ts, src/attribution.ts, src/nan-state.ts, src/media-gate.ts, src/cache-anomaly.ts, src/response-rays.ts, src/http-attempts.ts, src/jsonl-sink.ts, src/zip.ts, src/value-utils.ts, src/reasoning-only-stream-guard.ts, src/provider-factory.ts, src/nan-feedback.ts, src/feedback-flow.ts, src/feedback-command.ts, src/commands.ts, src/nan-tools.ts, src/usage.ts, src/index.ts, src/debug-command.ts
- P4 — Composer + guard slot decisions: measure the core `ServedSetDeps` composer against the #65 suite; decide the composer row (dissolve vs written-reason survivor) and the mid-convo slot row (file the S4 upstream report first if the wrap stays); both decisions recorded as D-rows in `decisions.md` (validator: r13–r14 verdicts recorded; `bun test test/issue-65-served-set-pipeline.test.ts` exits 0)
  (Implements: S2, S4)
  - Relevant files: src/served-set.ts, src/mid-convo-system.ts, src/provider-factory.ts, docs/features/138-pi-provider-core-import-sweep/decisions.md
- P5 — Motors: move the `fetch-models.ts`/`images.ts` engines to the core (NaN answers, image defs/sizes/rule, `NAN_IMAGE_API` surface stay) and delete the `debug-report.ts`/`debug-command.ts` bodies in favor of core builders with NaN vocabulary (validator: r15–r17 green; `bun test` exits 0, ≤ 5 s)
  (Implements: S1, S2, S3)
  - Relevant files: src/fetch-models.ts, src/images.ts, src/debug-report.ts, src/debug-command.ts, src/index.ts, src/nan-feedback.ts, src/feedback-flow.ts, src/model-facts-core.ts
- P6 — README EN/ES sync + changeset + size check: engine-sweep note in both mirrors, fragment under `.changesets/`, `wc -l src/*.ts` inside the 3.500–4.000 band (validator: `bun test test/issue-72-readme-heading-parity.test.ts` exits 0; fragment exists (`runner changeset list` or ls); gate green)
  (Implements: S5)
  - Relevant files: README.md, README.es.md, .changesets/

### Planning evidence

| id     | authority-kind         | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | source                                                                     | freshness                                 | affected-decision-or-obligation |
| :----- | :--------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- | :---------------------------------------- | :------------------------------ |
| PE-001 | measurement            | Both dead files have 0 importers in `src/` (`rg -l 'pi-ai-loader                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | openai-compat-sanitizer' src/` → 0 hits); 7 test suites import them today. | tree read vs `main` (7b65b2f), 2026-12-29 | 2026-12-29                      | O1  |
| PE-002 | measurement            | Core seams verified in the installed `pi-provider-core@1.12.1` tarball: `composeDefenseChain` + `sinkMode: "own-sink"` (core/defense-chain.d.ts), `createServedSetComposer(overlayMap, deps?)` (core/provider-factory.d.ts:117), catalog exports (core/catalog-export.d.ts:5), `buildDebugReport` (core/debug-report.d.ts:340), mid-convo guard (core/mid-convo-system.d.ts:147), plus module files for every sink/env row: admission, api-key, attribution, base-url, provider-state, media-gate, http-attempts, cache-anomaly, response-rays, jsonl-sink, zip, value-utils, reasoning-only-stream-guard, context-overflow-classifier, pi-ai-loader, images, fetch-models, debug-command. | `node_modules/pi-provider-core/dist/core/index.d.ts` read 2026-12-29       | 2026-12-29                                | O2, O5                          |
| PE-003 | measurement            | Importers per retired file measured this session (rg over src/, excluding self): admission 3, api-key 8, base-url 4, attribution 5, nan-state 5, media-gate 2, http-attempts 2, cache-anomaly 4, response-rays 4, jsonl-sink 5, zip 1, value-utils 6, ROSG 1, classifier 1, mid-convo 2, served-set 1, fetch-models 5, images 2, debug-report 3, debug-command 1.                                                                                                                                                                                                                                                                                                                          | this session's rg sweep over src/                                          | 2026-12-29                                | O1, O5                          |
| PE-004 | documented (code-read) | The vendor pieces the chain keeps today have measured reasons in the `src/provider-factory.ts` header: (1) the core lazy bridge lacks `result()` at create time while the core classifier calls it synchronously (20 catalog ids ON throw pre-wire), (2) the core composer reaches the catalog registry on every compose (no pure compose without install), (3) core file sinks resolve paths async vs the #77 row-on-disk contract. These are P4's pinned decision inputs, measured in #136's leg 2.                                                                                                                                                                                      | `src/provider-factory.ts` lines 14–27                                      | 2026-12-28 (leg 2), re-read 2026-12-29    | O4, O6                          |
| PE-005 | documented (issue)     | The upstream report (S4) fires only if the vendor wrap stays (r13/r14 outcome = survivor); if the core composer/guard satisfy the suites, the report narrows to what remains true.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | issue #138 (S4)                                                            | 2026-12-28                                | O6                              |

### Obligations

| obligation-id | authority-source | affected-use-case-or-invariant                                                                                                                            | phase | task | implementation-owner | validator                                                                                        | required-evidence                                                                   | status   |
| :------------ | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :---- | :--- | :------------------- | :----------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :------- |
| O1            | S3               | Every retirement row is test-first: the RED suite fails on main and each row flips green in the same commit as its deletion (done⇄deletion bidirectional) | P1    | P1   | execute-phase        | `bun test test/repo-layout-sweep.test.ts` exits 1 on main, 0 after P5                            | P1–P5 evidence rows (P1 E5–E8, P2 E9–E13, P3 E14–E17, P5 r12 E22, r16 E30, r17 E31) | planned  |
| O2            | S2               | The #77 evidence contract holds via core `sinkMode: "own-sink"` wiring (a turn's sidecar rows exist on disk when the turn ends)                           | P3    | P3   | execute-phase        | sink-contract assertion green in the migrated suites                                             | P3 E14–E17; vendor sync seam `nan-sidecar.ts` (D-138-03)                            | verified |
| O3            | S2               | Sidecar names, settings file and env precedence keep identity (`nan-*.jsonl`, `nan-provider.json`, `NAN_*` over `PI_CORE_*`)                              | P3    | P3   | execute-phase        | env/sidecar assertions in the migrated suites green                                              | P3 E17; `nan-sidecar.ts` keys + `nan-attribution.ts`                                | verified |
| O4            | S2               | The served-set one-pass-per-read contract (#65 C3) survives the composer decision                                                                         | P4    | P4   | execute-phase        | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0                                     | P4 evidence row                                                                     | verified |
| O5            | S3               | Survivors untouched: media tools, GPU, feedback, `NAN_MODEL_FACTS`, catalog — byte-identical beyond import re-points                                      | P5    | P5   | execute-phase        | `git diff --stat` on survivor paths shows no semantic edits; `test/extension-load.test.ts` green | P5 evidence rows (E34: survivor paths untouched; `extension-load` green)            | verified |
| O6            | S4               | If the vendor mid-convo wrap stays, the 3 upstream findings are reported to pi-provider-core (signed forge writes) before unit close                      | P4    | P4   | owner (forge)        | issue links recorded in decisions.md                                                             | decisions.md D-rows                                                                 | verified |

## Triaged steps

> Verbatim paste of `runner unit-route --triage 138-pi-provider-core-import-sweep` (2026-12-29). This block is the machine's authoritative step list; the lane never re-derives, reorders or invents steps.

```text
TRIAGE — 138-pi-provider-core-import-sweep (feature)
Steps: research, design, plan, implement, tests, evidence, review, docs, release
Tiers: research: cheap, design: strong, plan: cheap, implement: cheap, tests: strong, evidence: strong, review: strong, docs: cheap, release: strong
Skipped: none
Budget: strong
Fused: design + plan — one investigate→orient→ask→decide pass, carriers separated (activity-fusion@1)
relay: bootstrap-needed — no packet at .agentic-workflow/relays/138-pi-provider-core-import-sweep
relay-seam: ask (relay.seam; absent = ask) — the question stays open
relay-next: create .agentic-workflow/relays/138-pi-provider-core-import-sweep/ (charter → docs/features/138-pi-provider-core-import-sweep/SPEC.md) · ASK the owner: relay legs, or inline `/execute-phase 138-pi-provider-core-import-sweep P1` · STOP for the answer · on "relay" set `State: Active` in .agentic-workflow/relays/138-pi-provider-core-import-sweep/status.md then agentic_workflow_dispatch_relay(packet: ".agentic-workflow/relays/138-pi-provider-core-import-sweep", leg: "1") as the final action · legs: 7 = 6 phases + 1 coherence review · final duty (coherence-review leg): push the branch, open the PR with `Closes #<issue>` and the unit doc as verification record, post the `/review-change` receipt at the PR head, record `Review: receipt current at <40-hex>[ · pr <url>]`, and run `runner relay check 138-pi-provider-core-import-sweep` to PASS before writing `State: Complete`
```

Note (execution reading, not an edit of the block): the `Tiers:` line is the catalog's per-step tier table; the phase hand-off tier is the `implement` entry — `cheap`. The addendum's `relay-seam: ask` matches the resolved config: the crate CLI (`agentic-workflow.mjs config get relay.seam`) prints `ask` and the raw scope file (`/home/agent/.pi/agent/agentic-workflow.json:247`) reads `"seam": "ask"`; a pi-extension `config get relay.seam` answered `relays` this session and is contradicted by both — recorded as a tooling discrepancy, never trusted here. Under `ask` the turn next asks the owner the one bootstrap question (relay legs, or inline `/execute-phase 138-pi-provider-core-import-sweep P1`) and stops for the answer; the owner's 2026-12-28 #136 choice (relay legs) is context, never a preselection (RELAY.md §Bootstrap step 3).

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **L1** — 2026-12-29, the request (issue #138, opened by the owner 2026-12-28; verbatim opener):
  ```
  #136 se adoptó vía PR #137: el wiring del engine (`pi-provider-core@1.12.1`) está instalado y verde — `src/core-connection.ts` instala el profile + catalog seams, `src/provider-factory.ts` compone la cadena defensiva del core, rates 2026-12-28 y retirada del CI de versión de pi incluidas.

  Pero la tabla `## Retirements` del SPEC de #136 quedó ejecutada solo en la fila factory/usage/CI. La revisión R1 lo registró como report-note: *"deleting them is a candidate follow-up sweep … recorded here so the successor lane sees the gap"*. Este es ese issue.
  ```
- **E1** — 2026-12-29, `runner memory probe` · exit 0 · **degraded** — session-ambiguity failed (3 ambiguous_active_runtime_sessions, 20 closed-space findings); recorded once, work proceeds.
- **E2** — 2026-12-29, `runner ceremony tier classify` · exit 0 · tier `standard` (empty-change fail-closed); the unit's real changed path set is code+test+docs, same tier.
- **E3** — 2026-12-29, `runner unit-route --triage 138-pi-provider-core-import-sweep` · exit 0 full list pasted verbatim into `## Triaged steps` (research, design, plan, implement, tests, evidence, review, docs, release; fused design+plan; 7 relay legs on the pi-web addendum).
- **E4** — 2026-12-29, `agentic-workflow.mjs config get relay.seam` · exit 0 · **`ask`** (receipts: the raw scope file `/home/agent/.pi/agent/agentic-workflow.json:247` = `"seam": "ask"`; the router's `relay-seam: ask` line agrees). A pi-extension `config get` answered `relays` — contradicted by the crate CLI and the raw file; tooling discrepancy recorded, the `ask` value governs. Under `ask`: seed the packet as draft, ask the owner the one bootstrap question (relay legs vs inline), stop for the answer.
- **P0** — 2026-12-29 03:35 — unit folder + SPEC created (from template, provenance stamped), pre-spec written (`questions: none`), retirements table measured row-by-row (PE-001..005), triage pasted verbatim, ACs cut from the issue's done criteria — next: relay bootstrap ask to the owner (decided seam `ask`), stop for the answer.
- **P1** — 2026-12-29 04:10 — RED-first sweep suite landed on branch `feat/138-pi-provider-core-import-sweep` @ main `ddbdf35`: `test/repo-layout-sweep.test.ts` carries one existence/import assertion per retirement row r1–r17 (delete rows: file gone AND 0 `src/` importers; engine rows 15–17: NaN vendor surface stays, retired engine symbols no longer exported locally, core seam declared in the installed `pi-provider-core@1.12.1` barrel; r13/r14: vendor guard/composer still local pending the P4 verdict). Against main it is **RED as required** — `bun test test/repo-layout-sweep.test.ts` exit 1, 15 fail / 2 pass (r13, r14), the only failures in the full suite. `bun test` exit 1 (1331 pass / 15 fail / 89 files, 24.82 s host-limited); `bun run typecheck` clean (152 files); `bun run fmt` 1 changed. Next: P2 (delete the two dead files + re-point their test suites).
- **E5** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` on main · **exit 1** · 15 fail / 2 pass, 28 expect — the RED receipt for O1 (rows r1–r12, r15–r17 fail; r13/r14 pass by design, their verdict is P4's).
- **E6** — 2026-12-29, `bun test` full on main+suite · exit 1 · 1331 pass / 15 fail / 89 files (24.82 s) — every failure is a sweep row, nothing else moved.
- **E7** — 2026-12-29, `bun run typecheck` · exit 0 · 152 files clean · `bun run fmt` · exit 0 · 1 file formatted.
- **E8** — 2026-12-29, `path-protection-records@1` justification recorded in `decisions.md` for `test/repo-layout-sweep.test.ts` (new P1 deliverable per `## Applicable tests`).
- **P2** — 2026-12-29 — the two dead files are gone (`src/pi-ai-loader.ts`, `src/openai-compat-sanitizer.ts`; −1135 lines) and their 11 test suites + 3 bench harnesses re-point to `pi-provider-core`. Sweep rows **r1 and r2 flip green in this commit** (`test/repo-layout-sweep.test.ts`: 4 pass / 13 fail — the remaining rows are P3/P5's). Re-pointing exposed **two proven defects in the installed `pi-provider-core@1.12.1` dedicated pass** (D-138-01): the dedicated constraints are skipped whenever the strict pass changed something, and even when they run they never drop tools/`tool_choice`. The NaN vendor layer carries the narrow repair in the new `src/nan-sanitizer.ts` (11 lines of decision, no core change, no second 670-line duplicate); `provider-factory.ts` re-exports it under the core name so the factory chain and consumers keep one entrypoint. The migrated suites that now read the core's profile/catalog call `ensureNanCoreInstalled()` at load (D-138-02). Bench harnesses re-pointed off the deleted paths; `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` reports identical across 4152 cases. Next: P3 (13 sinks/env modules).
- **E9** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` · exit 1 · **4 pass / 13 fail** (r1, r2, r13, r14 green) — the P2 receipt for O1.
- **E10** — 2026-12-29, `bun test` full · exit 1 · **1333 pass / 13 fail / 89 files**; every failure is a remaining sweep row (r3–r12, r15–r17), no other suite moved.
- **E11** — 2026-12-29, `bun run typecheck` · exit 0 · 151 files clean · `bun run fmt` · exit 0.
- **E12** — 2026-12-29, `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` · exit 0 · identical across 4152 cases (38 curated × 4 option sets + 4000 fuzz) — the re-pointed bench harnesses still work.
- **E13** — 2026-12-29, upstream-defect measurement (D-138-01): `sanitizeOpenAICompatPayload` from the installed `pi-provider-core@1.12.1` returns the dedicated payload with `reasoning_effort` and `tools` intact through both the dist-bun and `./core` entrypoints; the local implementation deleted them. `bun test test/issue-121-dedicated-models.test.ts` went 14/14 green only after the vendor repair.
- **P3** — 2026-12-29 — the 13 sinks/env modules are gone (`admission`, `api-key`, `base-url`, `attribution`, `nan-state`, `media-gate`, `cache-anomaly`, `response-rays`, `http-attempts`, `jsonl-sink`, `zip`, `value-utils`, `reasoning-only-stream-guard`; −3,000 lines of engine) and every importer reads `pi-provider-core@1.12.1`. Sweep rows **r3–r11 flip green in this commit** (`test/repo-layout-sweep.test.ts`: 13 pass / 4 fail — r12, r15–r17 remain, P4/P5's). Four measured core drifts (D-138-03) are repaired in the vendor layer, no core change: `src/nan-attribution.ts` (the opt-out env name it reads is `NO_ATTRIBUTION`, the header value carries a leading `@`), `src/nan-sidecar.ts` (the core file sinks write after a tick, and the core persists the GPU shell block as `gpuShellBlocked`). `.d.ts` fixes: `provider-factory.ts` now wires the core sinks; `debug-report.ts` awaits the core readers; the `/nan-settings`, `/nan-mcp`, `tool_call` guard and `index.ts` paths await the core's async state/env readers. `bun test` exit 1 — 1342 pass / 4 fail / 89 files (only r12, r15–r17 left). `bun run typecheck` clean (140 files); `bun run fmt` 23 formatted.
- **E14** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` · exit 1 · **13 pass / 4 fail** (r3–r11 green; r12, r15, r16, r17 remain) — the P3 receipt for O1.
- **E15** — 2026-12-29, `bun test` full · exit 1 · **1342 pass / 4 fail / 89 files**; every remaining failure is a sweep row.
- **E16** — 2026-12-29, `bun run typecheck` · exit 0 · 142 files clean · `bun run fmt` · exit 0.
- **E17** — 2026-12-29, D-138-03 drift measurements against `pi-provider-core@1.12.1`: attributed opt-out (`providerAttributionOptedOut({NAN_NO_ATTRIBUTION:"1"})` → `false`), attribution value (`providerAttributionHeaderValue()` → `@gtrabanco/pi-nan-provider@1.12.1`), async file sink (`existsSync` false immediately after `record()`, true a tick later), state key (`writeState({gpuShellBlocked:true})` → `readState()` shape).
- **P4** — 2026-12-29 — both slot rows decided as documented survivors in `decisions.md` (D-138-04, D-138-05) and the S4 upstream report filed. **r13 (mid-convo guard) SURVIVES**: the installed core's `withMidConvoSystemGuard` streams fine alone, but the core's own `withContextOverflowClassification` wrapper calls `stream.result()` on the `lazyStream()` substitute the core guard returns for a repair candidate → `TypeError: n.result is not a function` at create time. Measured: `core.core.withContextOverflowClassification(core.withMidConvoSystemGuard(fakeApi,{sink})).stream(model,ctx,{})` throws; `core.withContextOverflowClassification(vendorGuard(fakeApi,{sink})).stream(model,ctx,{})` succeeds. The same defect is already **gtrabanco/pi-provider-core#40** (OPEN, 2026-12-29). **r14 (served-set composer) SURVIVES**: the core composer passes once-per-read but (a) throws `no catalog access installed` with no catalog installed (it reads the registry on every compose), and (b) returns a product new array with every one of the 25 entries rebuilt on a healthy set — losing the #65 C2 same-array/same-element fast path and the `getModels`/`getAllModels` identity stability. The vendor composer keeps all three. **S4 report**: eight un-reported findings — D-138-01's two dedicated-pass defects, D-138-03's four drifts, D-138-05's two composer findings — are filed as **[gtrabanco/pi-provider-core#41](https://github.com/gtrabanco/pi-provider-core/issues/41)** (Spanish, signed "Redactada automáticamente con ayuda de una IA.") with measured reproductions; the ninth (mid-convo `result()`) is #40. Next: P5 (motors r15–r17, plus the classifier r12 deletion).
- **E18** — 2026-12-29, D-138-04 mid-convo measurement: `core.withContextOverflowClassification(core.withMidConvoSystemGuard(fakeApi, {sink:{record(){}}})).stream(model, ctx, {})` → **TypeError: `n.result is not a function`** at create (`withMidConvoSystemGuard` alone OK, `withContextOverflowClassification` alone OK, vendor guard + core classifier OK) — the guard wrap stays (r13 survivor).
- **E19** — 2026-12-29, D-138-05 composer measurement: `bun test test/issue-65-served-set-pipeline.test.ts` exit 0 (24 pass / 0 fail / 74 expect) — the vendor composer keeps the suite green; the core composer was separately measured (`createServedSetComposer` with catalog cleared throws `no catalog access installed`; with it installed it composes but returns a fresh array with 25/25 elements rebuilt — `compose(base) !== base`, `compose(base)[i] !== base[i]`).
- **E20** — 2026-12-29, `gh issue create --repo gtrabanco/pi-provider-core` → **#41** filed: <https://github.com/gtrabanco/pi-provider-core/issues/41> (the eight un-reported findings); the ninth (mid-convo `result()`) is **#40** (OPEN, verified `gh issue view 40`). Decisions recorded as D-138-04/05/06 in `decisions.md`; the unit's `## Retirements` rows 13/14 read `survivor (D-138-04/05)` and obligations O4/O6 read `verified`.
- **E21** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` exit 1 — **13 pass / 4 fail** (r13/r14 green by the survivor rows; r12, r15–r17 remain, P5's) — unchanged count, no assertion weakened.
- **P5 (partial)** — 2026-12-29 — **r12 landed**: `src/context-overflow-classifier.ts` deleted and every importer re-pointed at the core's `context-overflow-classifier` (`src/mid-convo-system.ts` reads `isGenericNanBadRequest`/`memoizedRequestTokens`; the six suites and the `#64` bench read the core's `withContextOverflowClassification`, `classifyContextOverflowError`, `classifyStreamContextOverflow`, `estimateRequestTokens`, `ESTIMATED_BYTES_PER_TOKEN`, `isGenericNanBadRequest`, and the two constants now come from the active profile — `genericBadRequest()` / `coldCacheCeilingTokens()` after `ensureNanCoreInstalled()` — instead of local `NAN_*` exports). Commit `45cb67e`. **r15 is blocked by a measured core barrel gap (D-138-07)**: the core declares 31 `fetch-models` exports in `.d.ts` but its published barrel exposes only 12; `mergeLiveWithGenerated`, `setLiveCapabilities`, `resetLiveCapabilities`, `applyLiveCapabilities`, `listLiveModels`, `NON_CHAT_MODES`, … are `undefined` at runtime (`typeof core.mergeLiveWithGenerated === "undefined"` on both builds; deep import blocked by the exports map), and ~15 suites import them. r16/r17 carry the measured drifts recorded in D-138-08 (core `baselineImageModels` applies the `@`-prefixed core attribution; core `buildDebugReport` adds a 6th `size_limit` error class to `byClass`, which `#44`/`#116` pin at 5). No sweep row weakened, no second engine copy resurrected. The gap is filed upstream as [gtrabanco/pi-provider-core#43](https://github.com/gtrabanco/pi-provider-core/issues/43) (signed Spanish issue, 2026-12-29).
- **E22** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` exit 1 — **14 pass / 3 fail** (r12 flips green; r15–r17 remain) — the P5 partial receipt for O1.
- **E23** — 2026-12-29, core fetch-models barrel measurement (D-138-07): `dist/core/fetch-models.d.ts` declares 31 exports; `Object.keys(await import("pi-provider-core"))` has 407 names and exposes only 12 of the 31; the 19 missing include `mergeLiveWithGenerated`, `setLiveCapabilities`, `resetLiveCapabilities`, `applyLiveCapabilities`, `listLiveModels`, `NON_CHAT_MODES`, `UNKNOWN_MODEL_LIMITS`, `NAN_COMPAT_API`, `isCatalogCurrent`, `chatCompletionsToolsFor`, `catalogToolPolicyPins`, `fetchNanCompatibleModels`, `buildGeneratedCatalogMap`. Reproduce: `bun -e 'import * as c from "pi-provider-core"; console.log(typeof c.mergeLiveWithGenerated, typeof c.setLiveCapabilities)'` → `undefined undefined`.
- **E24** — 2026-12-29, `bun test` full — **1343 pass / 3 fail / 89 files**; every failure is a remaining sweep row (r15–r17). `bun run typecheck` clean (139 files); `bun run fmt` clean.
- **E26** — 2026-12-29, `gh issue create --repo gtrabanco/pi-provider-core` → **#43** filed: <https://github.com/gtrabanco/pi-provider-core/issues/43> — the fetch-models barrel gap (19 of 31 declared exports missing).
- **E25** — 2026-12-29, r16/r17 drift measurement (D-138-08): core `baselineImageModels` returns `headers["X-Pi-Provider"] = "@gtrabanco/pi-nan-provider@1.12.1"` vs the published `gtrabanco/pi-nan-provider@1.11.0`; core `buildDebugReport` emits `errors.byClass` with a 6th key `size_limit: 0` where the local report and `#44`/`#116` pin the 5-key object.
- **P5 (r16)** — 2026-12-29 — **r16 landed**: `src/images.ts` shrinks from 523 to 161 lines — the engine (`createNanImagesApi`/`baselineImageModels`/the resolvers) re-points at `pi-provider-core`'s `createProviderImagesApi`/`baselineImageModels`/`imageSizeForAspectRatio`/`resolveNanImageSize`/`validateNanImageSize`; the NaN vendor data stays (`NAN_IMAGE_MODELS`, `NAN_IMAGE_API`, `NAN_IMAGE_SIZE_RULE`, `NAN_ASPECT_RATIO_SIZES`). The measured attribution drift (D-138-08 #1) is repaired in a vendor seam `nanBaselineImageModels` (re-applies the published `gtrabanco/pi-nan-provider@<version>` header through `nan-attribution.ts`), and the retired names (`createNanImagesApi`, `baselineImageModels`) are no longer exported locally (D-138-09). `provider-factory.ts` wires the core seams; `test/nan-images.test.ts` installs the core at load (D-138-02) and its issue #66 source pin now targets the vendor seam + core types (no assertion weakened). Commit `feat/sweep r16`.
- **E27** — 2026-12-29, core image-engine seam probe: `typeof` `createProviderImagesApi`, `baselineImageModels`, `imageSizeForAspectRatio`, `resolveNanImageSize`, `validateNanImageSize`, `setImageModels`, `setAspectRatioSizes`, `imageApiId` all `function` — the row's `coreSeams` present in the published barrel.
- **E28** — 2026-12-29, r16 equivalence probe (D-138-09): `baselineImageModels(source)` bodies byte-identical (2 models; every field equal except the header); `validateNanImageSize`/`imageSizeForAspectRatio`/`resolveNanImageSize` answer identical values and error texts on valid, `auto`, off-grid, out-of-range, ratio and non-string inputs; `createProviderImagesApi` produces the same JSON-body/FormData request shapes, error texts and never-throws contract.
- **E29** — 2026-12-29, r16 attribution probe: `nanBaselineImageModels(SOURCE)[0].headers["X-Pi-Provider"] === "gtrabanco/pi-nan-provider@1.11.0"` (the vendor header value, not the core's `@`-prefixed value) — the D-138-08 #1 drift is repaired without touching the core.
- **E30** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` exit 1 — **15 pass / 2 fail** (r16 flips green; r15, r17 remain) — the r16 receipt for O1.
- **P5 (r17)** — 2026-12-29 — **r17 landed**: `src/debug-report.ts` shrunk 1669 → 224 lines and `src/debug-command.ts` 247 → 57 lines, both now the NaN vendor layer over `pi-provider-core@1.12.1`'s debug engine (D-138-10). `src/debug-report.ts` re-exports the core's types/constants, wraps the profile-reading entrypoints with `ensureNanCoreInstalled()` (`debugReportPrefix`, `debugCommandName`, `debugUsageLine`, `debugReportDirName`, `debugReportZipName`, `parseDebugArgs`, `parseFlexibleTime`, `nanBuildDebugReport`), and owns the two measured repairs: `nanBuildDebugReport`/`nanRenderDebugReport` fold the core's sixth `size_limit` class into `other` (5-key `byClass` in `counts` and `metadata.json`, the `#44`/`#116` pin) and re-apply the published `catalog provenance` README phrase; `classifyErrorMessage` maps `size_limit` to `other`. The retired engine names (`buildDebugReport`, `renderDebugReport`) are gone from the module. `src/debug-command.ts` re-registers the core's `registerDebugCommand` as `nanRegisterDebugCommand` (command name from the profile, `feedbackPath` mapped from the vendor dep); `registerNanDebugCommand` is gone. `src/index.ts` calls `nanRegisterDebugCommand`; `src/feedback-flow.ts` calls `nanBuildDebugReport`. 13 debug-touching suites re-point to the vendor seam names; `issue-67`'s structural pin now asserts the local seam carries no `.find(`/`.filter(` scan loop and the core's `findTerminalAttempt`/`summarizeAttempts` seams stay exported; `issue-68`'s two `debug-report.ts` source pins assert the retired bodies are gone (no assertion weakened). Commit `feat/sweep r17`.
- **E31** — 2026-12-29, `bun test test/repo-layout-sweep.test.ts` exit 1 — **16 pass / 1 fail** (r17 flips green; only r15 remains) — the r17 receipt for O1.
- **E32** — 2026-12-29, r17 equivalence probe (D-138-10): on the fixture the local and core `buildDebugReport`/`renderDebugReport` outputs differ only in (1) the 6th `size_limit: 0` key in `errors.byClass`/`metadata.error_summary.byClass` (core) vs the 5-key object (published), (2) the README phrase `catalog generation metadata` (core) vs `catalog provenance` (published), and (3) `metadata.versions.provider` = `1.12.1` (core) vs the package version (only the semver shape is pinned). File set and preview are byte-identical.
- **E33** — 2026-12-29, r17 vendor-repair probe: `nanBuildDebugReport` yields 5-key `counts.errors.byClass` and `metadata.error_summary.byClass` (`{overflow, rate_limited, invalid_request, transport, other}`), `nanRenderDebugReport` writes the 5-key `metadata.json` and the `catalog provenance` README phrase (no `catalog generation metadata`), and `classifyErrorMessage("… gateway limit")` → `other`.
- **D-138-11 / owner decision (2026-12-29)** — r15 route: **WAIT** for the `pi-provider-core` release that closes #43 (owner answer "wait and I will say continue when it is done and published"). r15 stays `pending`, no survivor D-row, no row-15/AC1 amendment. The chain pauses until the owner says continue; see `decisions.md` D-138-11 for the resume procedure.
- **E34** — 2026-12-29, full `bun test` — **1345 pass / 1 fail / 89 files** (4.11–4.84 s; the only failure is sweep row r15, blocked by D-138-07); `bun run typecheck` clean (139 files); `bun run fmt` exit 0; `bun test test/extension-load.test.ts test/repo-layout.test.ts test/issue-72-readme-heading-parity.test.ts test/provider-factory.test.ts` exit 0 (23 pass / 0 fail); 37 debug-command/feedback suites (`issue-35-nan-debug-command`, `issue-49-nan-debug-command`, `issue-103`) exit 0 (37 pass / 0 fail). Full `bun test` exit 1 — **1344 pass / 2 fail / 89 files** (4.12–4.55 s, the only failures are sweep rows r15/r17); `bun run typecheck` clean (139 files); `bun run fmt` exit 0; image suites `bun test test/nan-images.test.ts test/attribution.test.ts test/issue-65-served-set-pipeline.test.ts test/nan-image-provider.test.ts` exit 0 — **90 pass / 0 fail**.

## Acceptance criteria

Cut from the issue's `## Criterio de done` (S5), one AC per observable outcome:

- **AC1** — `wc -l src/*.ts` lands in the 3.500–4.000 band (from ~12.886): only the vendor layer remains (catalog, tools, feedback, GPU, wiring).
- **AC2** — every retirement row r1–r17 of `## Retirements` is bidirectionally done: file deleted (or engine moved) AND its src/ import count is 0, proven by the green row of `test/repo-layout-sweep.test.ts` in the same state.
- **AC3** — full gate green: `bun test` exits 0 in ≤ 5 s, `bun run typecheck` exits 0, `bun run fmt` clean.
- **AC4** — README EN/ES parity holds (`test/issue-72-readme-heading-parity.test.ts` exit 0) with the engine-sweep note in both mirrors, and exactly one changeset fragment exists under `.changesets/`.
- **AC5** — the row-13/row-14 decisions (mid-convo guard slot, served-set composer) are recorded in `decisions.md` with their measured evidence, and the S4 upstream report is filed to pi-provider-core if (and only if) the vendor wrap stays.

## Next

P3 is done (13 sinks/env modules deleted, every importer on the core, r3–r11 green; D-138-03 records the four measured core drifts the vendor layer repairs: async file sinks, the attribution opt-out name, the attribution value prefix, the persisted GPU shell key). P4 is done (r13/r14 decided as documented survivors in D-138-04/05; S4 report filed as pi-provider-core#41, the mid-convo defect already #40). P5 has **r12, r16 and r17 landed**: r12 deleted the classifier and re-pointed it (commit `45cb67e`), r16 re-pointed the image engine at the core and repaired the attribution drift in a vendor seam (D-138-09), r17 re-pointed the debug engine (`src/debug-report.ts` 1669 → 224 lines, `src/debug-command.ts` 247 → 57) at the core with a vendor seam for the 5-key `byClass` shape and the README phrase (D-138-10; `test/repo-layout-sweep.test.ts` **16 pass / 1 fail** — only r15 remains). **r15 is blocked by a measured core barrel gap** (D-138-07 — 19 of the 31 declared `fetch-models` exports are absent from the published barrel, including `mergeLiveWithGenerated` and the whole live-capability set/reset/apply family the `#65`/`#101` suites drive; filed as pi-provider-core#43). Next: decide r15's route (upstream fix vs written-reason survivor), then P6 (README/changeset/size band: `wc -l src/*.ts` is 6,674 lines, above the 3.5–4.0k band until r15 lands) and the coherence-review leg.

## References

- Issue: #138 (this unit's request; the PR carries `Closes #138`)
- Parent: #136 / PR #137 — the adoption unit whose retirement table this sweep executes (`docs/features/136-pi-provider-core-adoption/SPEC.md`, its `## Retirements` and decisions)
- Pre-spec: `docs/pre-spec/2026-12-29-pi-provider-core-import-sweep.md`
- Core: `pi-provider-core@1.12.1` (npm) — seams verified in the installed tarball (PE-002); the 3 findings of S4 are the upstream report candidates, plus the two dedicated-pass defects proven in D-138-01
- Facts: `docs/api-facts/served-set-pipeline.md` (#65/#19 composer pipeline), `docs/api-facts/sanitizer-history-repair.md` (#52/#69/#89), `docs/api-facts/diagnostics-sidecars.md` (#77 row-on-disk contract, http-attempts)
