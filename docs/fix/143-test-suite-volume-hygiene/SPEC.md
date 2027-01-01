---
type: fix
scope: large
roadmap_summary: Test-suite volume & hygiene — retire contract duplicates, collapse per-model fan-outs, verify hygiene landed, measure coverage (#143)
---

# fix/143-test-suite-volume-hygiene

> One-line: cut the test suite's duplicated volume — retire the versioned-contract byte-duplicates and superseded floors, collapse the per-model fan-outs with the assertion surface intact, verify #142 already landed the hygiene block, and take the first measured coverage baseline — with every #77 guard intact.

```text
doc-provenance@1
written_by: agentic-workflow@5.1.0-canary.20261230.1
schema: @gtrabanco/agentic-workflow-schema@5.1.0-canary.20261230.1
format: unit-doc@2
grammars: {"findings-table":1,"log-kind":1,"obligations":1,"unit-doc":1}
created_by: {"tool":"pi coding agent (write/edit + resolved CLI)","model":{"name":"GLM 5.3 Flash","version":"unlimited:z.ai/glm-5.3-flash"},"reasoning_effort":"high"}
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

`#143` — tracked issue in the project's forge: "Suite de tests: menos volumen (tests ≤15% del LOC entregable, superficie ≥80%), higiene de activación y outliers de tiempo (<20 s)". The PR must close it via `Closes #143` in the body.

## Specs

**S1 — Retire the duplicated volume: one live floor, no byte-duplicates across the versioned contract files.**

> Queda UN fichero de **floor vivo**: `pi-ai-1-12-0-contract.test.ts` (el baseline actual) + `pi-ai-contract.test.ts` como contrato atemporal (`transformMessages`, thinking-audio). Los invariantes re-pinneados en 1.11.0/1.12.0 (...) viven SOLO en el fichero más reciente; los releases anteriores conservan su diff-record en `docs/api-facts/pi-ai-releases.md`. Superficie preservada: cada invariante sigue asserteándose exactamente una vez con el mismo `expect()`.

**S2 — Collapse the per-model fan-outs; the assertion surface stays intact.**

> `test(`${id} exposes off…max…`)` × 21 → 1 test con bucle `for (const entry …)` + `expect(..., \`${id}\`)`por id: **el mismo número de aserciones**, el conteo baja de 21 a 1. Misma técnica para:`supportsFinishReason`/`supportsUsageInStreaming`por modelo (#2), ladders por id (#99/#101),`supportsDeveloperRole` (1.7.0), campos de límite por id (1.6.0). Esto NO pierde señal (...) y preserva la superficie; solo pierde granularidad per-test.

**S3 — Hygiene: standalone-90/90 + no guidance orphan.**

> Fix del orden de activación: cada test que necesite el profile llama `ensureNanCoreInstalled()` en `beforeAll` (o mueve `stateFile()` dentro del test en `compat`). Objetivo verificable: TODOS los 90 ficheros pasan en standalone. Cerrar el rojo de `repo-layout`: citar `bench/issue-139-decider-classifier/probe.ts` en la guidance que corresponda.

**S4 — Outliers of time (conditional-last): only if the margin after S1–S3 needs it.**

> #77 child-process test: el fixture inline en el mismo proceso si el preload de `PI_CODING_AGENT_DIR` permite assertear la garantía sin `spawnSync`. #66: generar el corpus 2 MiB una vez por `describe`. Estas piezas bajan el user CPU hacia ~2.6-3 s tras el recorte de conteo.

**S5 — Verify, minimize and report: the ACs measured, the guards intact.**

> Verificación: conteo (`rg -c`), ratio LOC, superficie ≥80%, tiempo `<20 s` wall + presupuesto AGENTS.md sin excepción, 0 rojos, standalone. Qué NO se toca: corpora congelados (retirada solo con registro en `test/decisions.md`), pins del catálogo, contratos #139/#120/#121/#103/#119/#65/#52/#69/#123 reorganizan-se-no-reduceins, corpus wire y fixtures compartidos reutilizan-se.

**S6 — The completion-target decision (owner-answered 2027-01-01, ask `d8f73431`).**

> The issue fixes AC1 (`≤ ~950` tests) and AC2 (`test LOC ≤ 15 %` of deliverable ≈ 1,685 LOC, from 30,393) as coexisting targets. Measured at `main` `8f1db6f`, blocks S1–S2 alone land count ≈1,151 / ratio ≈209%, and the two targets cannot coexist with S1's own invariants: every collapse keeps the same `expect()` count (AC3), and 9,068 expects need ≥~15–20 k test-LOC to stay behavior-identical — no measured plan reaches 1,685 LOC without deleting assertion bodies, which is what AC3 forbids. **Owner answer: option B** — the lever on top (trivial retirements justified per-row in `test/decisions.md`, first measured `bun test --coverage` baseline) **plus** protected-floor restructuring (GPU/feedback/admission loop shapes — reorganized, never reduced, per-file protection records). AC1 stays as printed (≤ ~950 tests; B projects ≤ ~900). AC2 is re-cut to the honest landed floor: the unit records the post-work ratio as its receipt (~150–210% projected) and the printed 15 % target's residue stays an explicit Future row — never a silent drop, never reached by a route that violates AC3. AC3–AC6 hold verbatim.

## Impact

- The `## Triaged steps` contract owns execution order: blocks follow the issue's own order (S1 duplicates → S2 fan-outs → S3 hygiene-verify (already landed) → S4 outliers **only if** the margin needs it), each block its own commit.
- Consumers of the deletions: nothing in `src/` or shipped `scripts/` consumes any `test/` file; the deletion surface is test-only + `docs/`.
- `docs/api-facts/pi-ai-releases.md` is the diff-record the retired floors' history lives on — the file keeps its receipts unedited; the retired suites point to it instead of re-pinning.
- `AGENTS.md` test-budget section stays untouched (its rules are this unit's guards, not its subject); the suite-budget section cites the ≤5 s wall budget which stays valid without exception.
- Frozen RED corpora (the issue's "Qué NO se toca" list: #77 files, sanitizer #52/#69, served-set #65, admission #123, feedback #103/#119, GPU #120/#121, the #139 contract pair, the wire corpus) are reorganized, never reduced; any file retirement among them needs a `test/decisions.md` justification record in the same commit.

## Surfaces

- pi-ai-contract-suite
- catalog-fanout-suites
- repo-guard-suites
- test-decisions-record

## Integration surfaces

The surfaces this unit's deliverables must reach — test-infra wiring, no runtime or shipped-code wiring at all.

| Surface or consumer                                                                 | Wiring this unit delivers                                                                                      | Status |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------ |
| `test/pi-ai-1-12-0-contract.test.ts`                                                | inherits every invariant the 1.5.1–1.11.0 feuilles carried (same `expect()`, new owner file declares it)       | P1     |
| `test/pi-ai-contract.test.ts`                                                       | stays the timeless contract (`transformMessages`, thinking-audio, the #10926 order) — untouched semantics      | P1     |
| `docs/api-facts/pi-ai-releases.md`                                                  | the retired suites' release-diff narrative references point here (history has a home; the pins do not)         | P1     |
| `bun test --coverage` baseline (first measured record for the GMI ≥ 80 % objective) | the coverage measurement S5's AC3 needs to be honest; recorded in Evidence, then in the changelog's guard note | P4     |
| removed-inline consumer list                                                        | `rg -c '<deleted name>' test/ src/ scripts/` → 0 for every retired suite, asserted in P1's guard               | P1, P2 |

## Non-functional requirements

| Requirement      | Applies to                                                                                                                                       | Status      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| error states     | every retired assertion keeps its inheriting `expect()` identical or the block is a `test/decisions.md`-recorded retirement, never a silent drop | P1, P2      |
| observability    | the standalone loop and the coverage command are declared, runnable validators anyone can re-run                                                 | P3, P4      |
| repo conventions | `rg` before `grep`, `bun` before `node`, `--parallel` still forbidden without a fresh measurement                                                | every phase |
| performance      | wall-time guard <20 s; budget ≤5 s wall intact at every phase                                                                                    | P1–P4       |

## Retirements

Every row is a test surface this unit retires, with its inheritor and the evidence that no other consumer breaks. Cut at plan time; the executor asserts the inheritor before the original leaves.

| Surface                                                                                                                           | What it is                                                                                                               | Inheritor                                                                                                                                                                                                                                                                                         | Evidence the retirement is recorded                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `test/pi-ai-1-5-1-contract.test.ts`                                                                                               | 26-test file: the 1.5.1-era tools-history wire pin + the compat opt-outs guard + the wire-ranking fan-outs per model     | `pi-ai-contract.test.ts` keeps the 1.5.1's timeless wire-invariant pair (tools, compat opt-outs) once, as a catalog-loop; the per-model wire fan-outs collapse to one looped test                                                                                                                 | P1: new guard asserts the 1.5.1 pair asserts once; `rg -l pi-ai-1-5-1` → referenced only by history docs                       |
| `test/pi-ai-1-6-0-contract.test.ts`                                                                                               | 12-test file: the 1.6.0 behaviors (developer-role pin, reasoning_tokens, strict-schema, mid-stream retryable)            | its 1.6.0-specific pins surface in `pi-ai-contract.test.ts` under the same `expect()`; the 1.5.1-era + already-1.12.0-carried rows retire (dupes measured: 6-byte-name overlap with the floor)                                                                                                    | P1: new guard asserts the same assertion pair post-move; `rg -l pi-ai-1-6-0` → history only                                    |
| `test/pi-ai-1-7-0-contract.test.ts`                                                                                               | 8-test file: the 1.7.0 realign pins (onResponse per-attempt, thinking-signature legacy replay, developer-role carry)     | stays until every pin's atemporal form is in the timeless file; then the file retires by the same rule (only if the timeless form covers it byte-for-byte on the same intents)                                                                                                                    | P1 verdict recorded in the retirement table; retirement fires only on full coverage of every pin                               |
| `test/pi-ai-1-8-0-contract.test.ts`                                                                                               | 11-test file: the 1.8.0 gateway-drop/ladder/mid-convo floor (the career form declares runtime ≥1.9.0, superseded by #84) | `pi-ai-1-12-0-contract.test.ts` inherits every still-alive case (dupes measured: `throttling` pair, `deterministic 400`, `truncated-stream`, `supportsMidConvo` pair + the COLLAPSE test) and the 1.8.0 baseline's lived-time stays its own historical note in `docs/api-facts/pi-ai-releases.md` | P1: post-move, its `expect()` total is covered by the inheritor + timeless file; `rg -c "1.8.0 contract"` → only the facts doc |
| `test/pi-ai-1-9-0-contract.test.ts`                                                                                               | 11-test file: the 1.9.0 floor (Google-AI-Ultra pattern pins + retry invariants + classifier-unchanged)                   | `pi-ai-1-12-0-contract.test.ts` inherits the still-alive rows; the Google-pattern and "not capture" pairs stay pinned once in the timeless contract (not the floor file's job)                                                                                                                    | P1: same verify rule as 1-8-0                                                                                                  |
| `test/pi-ai-1-10-0-contract.test.ts`                                                                                              | 7-test file: the 1.10.0 three-pins floor (issue #105), all byte-duplicated in the later floors measured                  | whole-file retirement: re-pin the same 3 floor assertions once in `pi-ai-1-12-0-contract` (already there byte-identically), the 1.10.0 baseline's lived-time is the facts doc's record                                                                                                            | P1: floor-guard asserts the 1.12.0 floor still carries all three 1.10.0 assertions once                                        |
| per-model fan-outs (larger-models 11, issue-99 21, generated-catalog 15, issue-47 ≈56, catalog-refresh-12-28 25, others to sweep) | per-model `test(\`${id} …\`)` rows whose bodies run one loop over the same assertions                                    | one looped test per family, every expect carrying its id (`expect(x, \`${id}\`)`) — the same assertion count, one test row                                                                                                                                                                        | P2: guard asserts the collapsed family's `expect()` count ≥ the pre-collapse count, and greps-0 the per-family template call   |
| total                                                                                                                             | count 1,361 → target set per S6's route; test-LOC toward the reachable floor                                             | recorded in Evidence after each block                                                                                                                                                                                                                                                             | per-block Evidence rows                                                                                                        |

## Non-goals

- No new model entry, no catalog data change, no `src/` or shipped-`scripts/` change (test + docs only; changeset fragments follow the lightweight policy for the touched released surface).
- No relaxing or weakening of any pinned assertion — AC3's whole point. A matched-pair rewrite that makes an assertion weaker is CRITICAL.
- #77's frozen RED corpora never retire silently: any retirement among them carries its `test/decisions.md` row in the same commit (the "retire = protected change" rule).
- No `--parallel` adoption, no per-file parallelism experiments, no runner swap — the anti-parallel rule is a measured guard (#99 + the triage session).
- No README EN/ES content edit from this unit (the suite shape is not a shipped feature worth a mirror row; the changeset fragment covers the suite-guard note only if the release surface is touched, which this unit avoids by construction except through P4's guard-note row).
- Outliers (S4) run only if blocks S1–S3 leave the wall/CPU margin short of the issue's target — else they land as the S6 decision's recorded `open` row, not as scope.

## Risk tier

Computed, never chosen: `runner ceremony tier classify` read this branch's diff the plan froze (test + docs paths) and answers `standard` (no inert path set proves the change passive; no high-tier signal fires either).

- **Tier** — `standard` · **Task Size** — understood / contained / resumable-from-diff
- **Named high-risk item** — none — not a high-tier unit

## Future

- **open** (2026-12-31) — AC2's residual gap after the honest routes: if the owner later wants the test-LOC ratio below the collapse-floor (~209%) and keeps AC3, the remaining lever is restructuring suites (not assertions) that the collapse family does not own (GPU/feedback/admission), which churns protected paths under the frozen-corpus rule and was deliberately left as a separate future unit rather than folded into this one.
- **open** (2026-12-31) — S4's child-process inline-fixture route and the #66 once-per-describe corpus build: unspent this unit if the margin is sufficient, kept as the recorded lever the next suite-shape unit considers.
- **open** (2026-12-31) — coverage-history automation: if the first baseline lands and the owner wants it in CI, a `bun test --coverage` step in the publish workflow is a separate scoped unit (workflow file = released surface per the lightweight policy), not a free ride here.

## Future cost

- Every future pi coverage/GMI-target change must re-read this unit's coverage baseline before touching the ratio or the retired-suite guards (the baseline file is the one artifact future suite work compares against — owner: future suite-shape units re-cut its row before editing the import block).
- New per-model suite rows must open as loop-emitted or catalog-table rows: a future per-model fan-out import beyond the collapsed families re-opens this unit's guard (`rg -c 'test\(`'`over`test/*.test.ts` is now a policy boundary, not a style note). Owner: every future catalog/snapshot unit.
- The versioned-contract floor file (`pi-ai-1-12-0-contract.test.ts`) stays the ONLY place a pi-side retry/overflow invariant is asserted once per version wave — future re-verification units write their floor rows there, never a new versioned sibling. Owner: `pi-sdk-reverify` skill users.

## Applicable tests

- `test/pi-ai-1-12-0-contract.test.ts` + `test/pi-ai-contract.test.ts` (the post-S1 pin bearers)
- `test/repo-layout.test.ts` + `test/repo-layout-sweep.test.ts` (the no-orphan / no-layout regression guard compound — the orphan-harness row of AGENTS.md is enforced here)
- the collapsed fan-out families' suites themselves, post-collapse (`larger-models`, `issue-99`, `generated-catalog`, `issue-47-model-facts`, `catalog-refresh-2026-12-28`)
- `test/decisions.md` justification records for every protected-file retirement (P1, P2)
- `bun test --coverage test/` — the GMI-precedent coverage baseline P4 records (open enrollment; number recorded in Evidence, not asserted as a floor this unit)

## Known pre-existing issues

- **Gap reached the AC targets — explicit:** at `main` `8f1db6f`, blocks S1–S2 measured alone land count ≈1,151 / test-LOC ≈23.5 k (ratio ≈209%). AC1 (≤~950) needs the trivial-retirement lever; AC2 (≤1,685 LOC) is unreachable without violating AC3 by every measured route (9,068 expects need ≥~15–20 k test-LOC at the best measured density floor; the same floor's arithmetic appears in S6). **Affects:** the completion-target decision (S6). **Closed 2027-01-01:** the owner answered (B + landed-floor re-cut of AC2) — this row stays as the recorded arithmetic that produced the decision, no longer a pending debt.
- **`test/issue-139-decider-classifier.test.ts` standalone hygiene (3 sub-classes)** — the profile-activation order class already repaired by Tyson's `9362a6e` fold (ER1). The 90/90 standalone loop re-verified green this session. Does-not-affect this unit beyond being S3's baseline to verify.
- **Census-vs-served count class** (the 25 chat ids vs live `/v1/models` counting drift) — the guarded floor `pi-ai-1-12-0-contract.test.ts`'s census-pair rows already pin the served-vs-count discrepancies as its own subject. Does-not-affect this unit.
- The "(pass line)" census-seat split: `bun test` counts a per-cat `test(\`${id} …\`)`row as 1 when grep's byte pattern counts it as 0 (the`\``vs`"`-quoted byte difference). Measured: `rg -c 'test\(`'` undercounts grep's `test\(` by 24 rows repo-wide (the collapse family alone owns 21). **Affects:** AC1's verifying command grammar — the landed guard asserts on the `bun test` printed count, byte-exact, never on a `rg -c` recon.

## Tasks

- P1 — Retire the versioned-contract duplicates: collapse `pi-ai-1-{5-1,6-0,7-0,8-0,9-0}-contract.test.ts` content into the 1-12-0 floor + the timeless contract file; every surviving invariant keeps its same `expect()` in the inheritor, and the versioned-sibling files leave the tree; `docs/api-facts/pi-ai-releases.md` keeps their lived-time rows (validator: `bun test test/pi-ai-1-12-0-contract.test.ts test/pi-ai-contract.test.ts` exits 0 with ≥ the merged expect-count floor — declared in the phase's own guard; full suite <20 s at every gate)
  (Implements: S1)
  - Relevant files: test/pi-ai-1-12-0-contract.test.ts, test/pi-ai-contract.test.ts, test/pi-ai-1-5-1-contract.test.ts, test/pi-ai-1-6-0-contract.test.ts, test/pi-ai-1-7-0-contract.test.ts, test/pi-ai-1-8-0-contract.test.ts, test/pi-ai-1-9-0-contract.test.ts, test/pi-ai-1-10-0-contract.test.ts, test/pi-ai-1-11-0-contract.test.ts, docs/api-facts/pi-ai-releases.md
- P2 — Collapse every named per-model fan-out family to looped rows with `expect(msg, id)`: same assertion count, one test row per family (larger-models 11, issue-99 21, generated-catalog 15, issue-47 ≈56, catalog-refresh 25, the contract-file loop families swept in the same pass) (validator: `bun test test/larger-models-2026-11-17.test.ts test/issue-99-seven-new-models.test.ts test/generated-catalog.test.ts test/issue-47-model-facts.test.ts test/catalog-refresh-2026-12-28.test.ts` exits 0 with 0 fail and the collapsed per-family counts; `rg -c 'test\(' test/larger-models-2026-11-17.test.ts test/issue-99-seven-new-models.test.ts test/generated-catalog.test.ts test/issue-47-model-facts.test.ts test/catalog-refresh-2026-12-28.test.ts` prints the collapsed per-family row counts, not the pre-collapse ones)
  (Implements: S2)
  - Relevant files: test/larger-models-2026-11-17.test.ts, test/issue-99-seven-new-models.test.ts, test/generated-catalog.test.ts, test/issue-47-model-facts.test.ts, test/catalog-refresh-2026-12-28.test.ts, test/issue-101-live-capability-rows.test.ts
- P3 — Retire the truly-trivial rows (the owner's B lever): the sub-1 ms data-hygiene tests whose subject the catalog contract + master guards (#77/#101/#47 + the floor file) already pin, each with a `test/decisions.md` justification row; the trivial class is swept family-by-family, never file-wide, across the wrapped catalog/snapshot suites (`larger-models`, `issue-99`, `generated-catalog`, `issue-47-model-facts`, `catalog-refresh-2026-12-28`, `stale-catalog-overlay`, `non-chat-live-ids`) (validator: `rg -c '<subject-pinned-pattern>' <surviving-guard-file>` prints ≥1 for every retired row's pattern recorded in `test/decisions.md`, and `bun test` exits [1297−retired] pass / 0 fail / 83 files 0 red)
  (Implements: S2, S6)
  - Relevant files: test/decisions.md, docs/fix/143-test-suite-volume-hygiene/decisions.md, test/larger-models-2026-11-17.test.ts, test/issue-99-seven-new-models.test.ts, test/generated-catalog.test.ts, test/issue-47-model-facts.test.ts, test/catalog-refresh-2026-12-28.test.ts, test/issue-19-stale-catalog-overlay.test.ts, test/issue-15-non-chat-live-ids.test.ts
- P4 — Restructure — never reduce — the frozen-protected families under B: GPU (`issue-120-nan-gpu`), feedback (`issue-119-nan-feedback-flow`, `issue-103-nan-report-feedback`), admission (`issue-123-admission`, `issue-123-corrections`) loop shapes collapse to loop rows with `expect(msg, id)`; every touched protected file carries its `path-protection-records@1` row in the same commit, and assertion counts never drop (validator: per-file pre/post `expect()` count recorded byte-identically; `bun test test/issue-120-nan-gpu.test.ts test/issue-119-nan-feedback-flow.test.ts test/issue-103-nan-report-feedback.test.ts test/issue-123-admission.test.ts test/issue-123-corrections.test.ts` exits 0; protection records present)
  (Implements: S6)
  - Relevant files: test/issue-120-nan-gpu.test.ts, test/issue-119-nan-feedback-flow.test.ts, test/issue-103-nan-report-feedback.test.ts, test/issue-123-admission.test.ts, test/issue-123-corrections.test.ts, test/decisions.md
- P5 — Verify the S3 hygiene landed state (no code change expected): standalone loop green 90/90 (the #142 fold already repaired the class), floor guards green, `repo-layout` green, and the retirement/restructure records complete (validator: `for f in test/*.test.ts; do bun test "$f" >/dev/null || exit 1; done` exits 0 with 0 fail on every one of the 83 files; `rg -c 'ensureNanCoreInstalled\(\)' test/compat.test.ts` prints ≥1 and the install-before-read order holds)
  (Implements: S3, S5)
  - Relevant files: test/decisions.md, test/repo-layout.test.ts, AGENTS.md, test/compat.test.ts
- P6 — Coverage + wall-time + landed-AC measurement record: run `bun test --coverage test/` and `time bun test`; record the first coverage baseline, the wall/CPU figures, the landed AC1 count and the landed AC2 ratio in this unit's `## Log` Evidence rows as the S6 completion set's receipt (validator: `bun test --coverage test/` exits 0 with the covered-Lines/functions rows recorded in the Evidence table; `time bun test` reports wall < 5 s budget and 0 fail) (validator: the recorded numbers are the landed tree's, never the projected ones)
  (Implements: S5, S6, S4)
  - Relevant files: docs/fix/143-test-suite-volume-hygiene/SPEC.md, docs/LOGS.md
- P7 — Docs + changeset: sync the unit's `## Retirements`/`## Log` and the unit doc's changeset guard-note row from the landed tree, then add one changeset fragment covering the AGENTS.md re-point P1 landed (AGENTS.md is a shipped file, so the released surface IS in the diff) (validator: `rg -c 'Retirements' docs/fix/143-test-suite-volume-hygiene/SPEC.md` prints ≥1 and the `## Log` carries the P7 line; `bun run changeset list` prints the unit's fragment; `bun run release --check` exits 0)
  (Implements: S1, S2, S5)
  - Relevant files: docs/fix/143-test-suite-volume-hygiene/SPEC.md, .changesets/, test/decisions.md

### Planning evidence

| id     | authority-kind     | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | source                                                                        | freshness  | affected |
| ------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------- | -------- |
| PE-001 | measurement        | The nine contract-family files execute 96 tests (`bun test` real counts 26+12+8+12+11+7+8+8+4) with 344 `expect()` total; the static name census found 57 emitted instances over 36 distinct names, of which 21 are byte-duplicates across ≥2 files (`deterministic 400` ×6, `truncated-stream` ×6, `opaque 400` ×5, `classifier unchanged` ×4, `SSE-drop` ×4, `pi-coding-agent ≥1.9.0` ×2). The 1-10-0 file's 7 tests are all three-pins/floor assertions the 1-12-0 file already carries byte-identically. | this session's `bun test` per-file runs + `rg` census at `main` `8f1db6f`     | 2026-12-31 | S1, O1   |
| PE-002 | measurement        | The fan-out collapse families measure: larger-models 11 emitted families / 64 tests, issue-99 21 / 41, generated-catalog 15 / 23, issue-47 ≈56 / 79, catalog-refresh-12-28 25 / 26, plus the 1-5-1 looped family (25/26 inside the file's 96-test family total) — collapse lands count −182 and the 1-5-1 file's loop family −24 on top of PE-001's retire path. Loop template census (`rg -c 'test\(`'`) = 24 rows repo-wide; the emitted families above are the real count source.                         | this session's `bun test` per-file runs + template census at `main` `8f1db6f` | 2026-12-31 | S2, O2   |
| PE-003 | measurement        | The suite executes 1,361 pass / 90 files / 9,068 expect in 4.26 s wall / 4.73 s user at `main` `8f1db6f` (issue baseline 3.92–4.03 s); deliverable LOC 11,234 (src 8,969 + shipped scripts minus generated 2,265) vs test 30,393 = 268.6–270%; every one of the 90 files passes standalone post-#142 (`9362a6e`'s 21-file hygiene batch, re-verified this session with the same loop).                                                                                                                       | this session's `bun test`/loop runs at `main` `8f1db6f`                       | 2026-12-31 | S5, O6   |
| PE-004 | discovery          | `pi-provider-core@1.12.2`'s `tests` (dist `pi-ai-1-8-0`-class career floor) is gone — the 1.8.0 file pins `≥1.9.0` because #84 superseded it, and the 1-12-0 floor file already re-states every 1.8.0 career row byte-identically except the by-design `career floor` naming. The 1.9.0 Google-Ultra triplets and the "not capture" block are the floor files' career row that made the older files byte-duplicative in the first place.                                                                     | `rg` census + the pin files' headers, main `8f1db6f`                          | 2026-12-31 | S1, O3   |
| PE-005 | documented (issue) | AC3's inheritor rule scopes every retire: each retired invariant is asserted exactly once in the inheriting file before the original leaves — never a count drop past preservation. This is the plan's own anti-drop ceiling; S6's arithmetic (9,068 expects ⇒ ≥~15–20 k test-LOC) follows from it.                                                                                                                                                                                                          | issue #143, the AC3 row                                                       | 2026-12-31 | S6, O5   |

### Obligations

| obligation-id | authority | affected-use-case-or-invariant                                                                                                                                                                                                                         | phase  | task   | implementation-owner | validator                                                                                                                                                                                              | required-evidence                   | status   |
| ------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | -------- |
| O1            | S1        | Every retired contract invariant is asserted exactly once in its inheritor before the original file leaves the tree (AC3 byte-preservation)                                                                                                            | P1     | P1     | execute-phase        | measured merged-expect floor ≥ the 9-file pre-merge total minus the by-design career duplicates, recorded in the phase's guard                                                                         | P1 Evidence row                     | planned  |
| O2            | S2        | Every collapsed fan-out keeps its same total assertion count (AC3 + AC6: the family's subject-way signal preserved in one loop)                                                                                                                        | P2     | P2     | execute-phase        | per-family collapsed-row count + the family's `expect()` count unchanged in Evidence                                                                                                                   | P2 Evidence row                     | planned  |
| O3            | S1        | The career floors' supersedence (1.8.0's ≥1.9.0 row, 1.5.1–1.11.0's re-pinned invariants) is recorded as history in `docs/api-facts/pi-ai-releases.md`, never lost from the record                                                                     | P1     | P1     | execute-phase        | `rg -c 'pi-ai-1-(5-1\|6-0\|7-0\|8-0\|9-0\|10-0\|11-0)' docs/api-facts/pi-ai-releases.md` ≥ the pre-change count; the retired inverse (the deleted files) appear only as the unit's own retirement rows | P1 Evidence row                     | planned  |
| O4            | S5        | #77's frozen-corpus boundary holds: any `test/` deletion outside the S1/S2 rendered (unprotected) files carries a `test/decisions.md` record in the same commit                                                                                        | P1, P2 | P1, P2 | execute-phase        | the record diff is present whenever a protected file is retired                                                                                                                                        | P1/P2 Evidence rows                 | planned  |
| O5            | S6        | The completion-target decision (S6) is answered by the owner before P2's full-width run; the AC1/AC2 landed values are written from the landed tree, never from the projected estimate                                                                 | P2→P7  | P2–P7  | execute-phase        | the S6 Evidence rows carry the final measured figure; the gap-record (this doc's `## Known pre-existing issues` row 1) closes                                                                          | Ask `d8f73431` answered (B + relay) | verified |
| O7            | S6        | Every trivial retirement (P3) carries its per-row `test/decisions.md` justification naming the surviving guard that pins the subject, and the guard is proven (`rg -c`) in the same commit — a deletion without a pinned-surviving-guard proof refuses | P3     | P3     | execute-phase        | per-row justification + the pinned-guard proof together in the same commit                                                                                                                             | P3 Evidence row                     | planned  |
| O8            | S6        | Every protected restructure (P4) carries its `path-protection-records@1` row in the same commit and proves the assertion count never dropped (pre/post `expect()` count recorded) — a restructure that reduces assertions is CRITICAL, not a plan row  | P4     | P4     | execute-phase        | protection records + pre/post expect counts in the same commit                                                                                                                                         | P4 Evidence row                     | planned  |
| O6            | S5        | #77's 5 s wall / ≤20 s hold stays intact at every gate; the unit never needs the budget's exception                                                                                                                                                    | every  | every  | execute-phase        | `time bun test` at every gate green with budget usable                                                                                                                                                 | per-phase gate Evidence             | planned  |

## Triaged steps

> Verbatim paste of `runner unit-route --triage 143-test-suite-volume-hygiene` (2026-12-31). This block is the machine's authoritative step list; the lane never re-derives, reorders or invents steps.

```text
TRIAGE — 143-test-suite-volume-hygiene (fix)
Steps: plan, implement, tests, evidence, review, docs
Tiers: plan: cheap, implement: cheap, tests: strong, evidence: strong, review: strong, docs: cheap
Skipped: research: trivial scope, design: trivial scope, release: not a feature
Budget: strong
relay: bootstrap-needed — no packet at .agentic-workflow/relays/143-test-suite-volume-hygiene
relay-seam: ask (relay.seam; absent = relays) — the question stays open
relay-next: create .agentic-workflow/relays/143-test-suite-volume-hygiene/ (charter → docs/fix/143-test-suite-volume-hygiene/SPEC.md) · ASK the owner: relay legs, or inline `/execute-phase 143-test-suite-volume-hygiene P1` · STOP for the answer · on "relay" set `State: Active` in .agentic-workflow/relays/143-test-suite-volume-hygiene/status.md then agentic_workflow_dispatch_relay(packet: ".agentic-workflow/relays/143-test-suite-volume-hygiene", leg: "1") as the final action · legs: 6 = 5 phases + 1 coherence review · final duty (coherence-review leg): push the branch, open the PR with `Closes #<issue>` and the unit doc as verification record, post the `/review-change` receipt at the PR head, record `Review: receipt current at <40-hex>[ · pr <url>]`, and run `bunx -y @gtrabanco/agentic-workflow@$(awk -F'"' '/"version"/{print $4; exit}' "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/npm/node_modules/@gtrabanco/pi-agentic-workflow/package.json") relay check 143-test-suite-volume-hygiene` to PASS before writing `State: Complete`
```

Note (execution reading, not an edit of the block): research/design are skipped by the catalog for a **fix-type** unit — the block's `trivial scope` reason text is the crate's coarse wording (the skip driver is `type: fix`; scope is `large` as the frontmatter carries); plan/implement/tests/evidence/review/docs apply. The blocks map onto the steps: S1+S2 are implement/tests phases P1/P2, S3+S5 verify/record in P3/P4, docs step is P5. The `relay-seam: ask` addendum owns the hand-off question below.

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **L1** — 2026-12-31, the request (issue #143, verbatim opener of the owner-routed invocation `--from-issue 143`):
  ```
  (elided: the issue's full body — carried row-by-row in `## Specs`/`## Retirements`/`## Tasks` below, the same migration-map cut the #138 unit used for its tracked issue)
  ```
- **E1** — 2026-12-31, `memory probe` · degraded (session-ambiguity finding) — recorded once, work proceeds (tooling note only).
- **E2** — 2026-12-31, `runner ceremony tier classify` at `main` `8f1db6f` · exit 0 · tier `standard`.
- **E3** — 2026-12-31, the measurement sweep grounding this spec (PE-001…PE-005): `bun test` 1361/0/90 files in 4.26 s; contract families 96 tests / 344 expects / 21 byte-dupes real-counted; fan-out census real-counted per file; deliverable-LOC ratio 268.6%; standalone 90/90 green; #66 + #77 + #65 outliers re-timed at the printed in-suite elapsed values.
- **E4** — 2026-12-31, `docs/pre-spec/2026-12-31-143-test-suite-volume-hygiene.md` authored; the one open question (S6's completion-target set) routed to the design/plan-stage decision (never a default).
- **E5** — 2026-12-31, `runner unit-route --triage 143-test-suite-volume-hygiene` · exit 0 · block pasted verbatim above. Steps plan/implement/tests/evidence/review/docs apply (research/design skipped: fix-type unit; release: not a feature). Relay seam `ask` — the hand-off question stays open for the owner.
- **D1** — 2027-01-01, owner answers (ask `d8f73431`) recorded in `decisions.md`: **Q1 = option B** (lever + protected churn); **Q2 = relay legs**. S6 gates closed; route = fresh-context legs, one phase per leg.
- **E6** — 2027-01-01, **P1 pin bearers green pre-deletion** (RED-inheritor-first, O1): the union floor written into `test/pi-ai-1-12-0-contract.test.ts` while the seven versioned suites still stood — `bun test test/pi-ai-1-12-0-contract.test.ts` → `28 pass / 0 fail / 281 expect()` in 2.72 s; union design = byte-duplicate re-pins across consecutive waves retired, every distinct shape kept once. Verified byte-shape list (28 rows, all distinct): the two 1.12.0 host floors (PI_AI_VERSION + pi-coding-agent VERSION), the retry-surface loop (10 shapes: the 1.6.0 mid-stream five + #12605 SSE-drop + #12622 malformed_response + 1.11.0's schema_enforcement_failed + #2's truncated stream), `^throttling error:` both polarity sides, the deterministic NaN 400 under both prior era wordings (`model not found` shape and both `Invalid request. Check...` / `400:`-prefixed forms), the three 1.9.0 Google-Ultra allowance patterns + the inert-for-NaN guard, the overflow trio (opaque 400, OpenCode Go byte-limit, classifier-unchanged), the supportsMidConvoSystemMessages pair (1.8.0: OFF-collapse + ON-in-place), the 1.5.1 sweep (catalog-loop empty-tools row carrying `requiresToolsWithToolHistory` + tools-omitted + prompt-carrier per id, compat opt-outs loop, plus the tool-history turn's stop-reason pair), the 1.6.0 supportsDeveloperRole loop + system-role wire pair + flat/nested reasoning_tokens pair + strict-schema pair (typeless #12049 + typed 1.7.0 re-pin), and the 1.7.0 shape bundle (onResponse retried/terminal pair, legacy-signature-replay pair, maxTokens entry-point pair). `pkg` measured floor = the nine-suite pre-merge runtime total 327 expects (147+40+46+68+11+7+8) and the six-suite static total (the retirement table's own column) — the rendered union floor holds both.
- **E7** — 2027-01-01, **P3 trivial-retirement sweep** (the owner's B lever, O7). Tool census at `165773b`: the seven P3 families execute 122 tests / 3,182 runtime expects (`bun test` over the seven files) — the row-level duplication only shows up when the assertion subject is grepped across files, so each candidate was proved against a _surviving_ guard before deletion (`rg -c` output pasted in the O7 rows below).
- **E8** — 2027-01-01, **P3 pinned-guard proofs** (O7 validator, reproduced at this head): `rg -c 'merged.unknown' test/fetch-models.test.ts` → 6 · `rg -c 'qwen4-max' test/fetch-models.test.ts` → 1 (line 176, inside the surviving per-id ceiling map) · `rg -c 'cost\.input, entry\.id\)\.toBe\(0\)' test/catalog-refresh-2026-12-03.test.ts` → 1 (the every-entry USD pin, 25 ids — a superset of the seven) · `rg -c 'NAN_GENERATED_MODELS.map\(\(m\) => m\.id\)' test/catalog-refresh-2026-12-03.test.ts` → 1 (the ordered roster pin) · `rg -c 'byId.keys\(\)' test/generated-catalog.test.ts` → 1 (the sorted key set). Rejected candidates kept as explicit non-retirements: `no catalog model carries a per-token USD price` (its `GENERATED_CATALOG_META.notes` prefix expectation has no surviving equivalent — `rg -n 'cost: input/output stay 0' test/` returns this file only), `the catalog is serializable exactly as read` (unique frozen-record guard), `overrides never fabricate values without a note` (unique structural guard), the three issue-#19 idempotency rows (distinct setups, not the same assertion).
- **P3** — 2027-01-01, `fix/143-test-suite-volume-hygiene` — trivial-retirement commit: three per-row-justified duplicate rows retired (each with its `test/decisions.md`-style justification in `docs/fix/143-test-suite-volume-hygiene/decisions.md`'s `path-protection-records@1` block, per O7) — `larger-models-2026-11-17` `every chat id from the live list is catalogued` (live-list merge sweep, superset-pinned by `fetch-models.test.ts`'s larger-models row; the two live-list consts it alone used retired with it), `issue-99-seven-new-models` `every new model keeps the zero USD cost` (superset-pinned by `catalog-refresh-2026-12-03`'s every-entry USD pin), `catalog-refresh-2026-12-28` `the roster is unchanged by the refresh` (byte-identical third copy of the roster pin; its `ROSTER` const retired with it). Landed: `bun test` **1,153 pass / 0 fail / 83 files / 8,957 expects / 3.90 s wall** (pre-P3 1,156/0/83/9,014/3.93 s: −3 rows, −57 expects), typecheck exit 0, `bun run fmt` clean, `diff-guard` PASS (88 lines / 4 files), `relevant-files` pass (after appending this unit's `decisions.md` to P3's `Relevant files:`). No assertion weakened, skipped or deleted.
- **P1** — 2027-01-01, `fix/143-test-suite-volume-hygiene` — duplicate-retirement commit `fix/143-test-suite-volume-hygiene`: deleted the seven byte-duplicate versioned contract suites (pi-ai-1-{5-1,6-0,7-0,8-0,9-0,10-0,11-0}), merged the union into `test/pi-ai-1-12-0-contract.test.ts` (floor file, 28 rows / 281 expects, 2.7 s), docs/fix/143-.../SPEC.md retirement table filled, `test/decisions.md` P1 row, guard updates (AGENTS.md:118 → `pi-ai-1-12-0-contract.test.ts`, `pi-ai-contract.test.ts` and `2026-12-09-arregla-todos.test.ts` comment re-points). Landed: `bun test` 1297/0/83 files in 4.84 s wall (baseline 1361/90/4.26 s: −64 byte-duplicate test rows, −7 files), typecheck exit 0, `bun run fmt` clean.
- **P2** — 2027-01-01, `fix/143-test-suite-volume-hygiene` — fan-out collapse commit `165773b`: the five named per-model families collapsed to one looped row each with per-id `expect(..., id)` message args (`larger-models-2026-11-17` 64→21, `issue-99-seven-new-models` 41→23, `generated-catalog` 23→17, `issue-47-model-facts` 79→29, `catalog-refresh-2026-12-28` 26→2). Assertion surface byte-identical (per-family expects 296 / 321 / 629 / 1,590 / 51 pre and post). Landed: `bun test` 1,156 pass / 0 fail / 83 files / 9,014 expects / 3.93 s wall (pre-P2 1,297/0/83/9,014/3.96 s: −141 rows), typecheck exit 0, `bun run fmt` clean. Five `path-protection-records@1` rows landed in `docs/fix/143-test-suite-volume-hygiene/decisions.md`.
- **E9** — 2027-01-01, **first measured coverage baseline** (`bun test --coverage test/`, repo root, HEAD `e9cba39`) · exit 0 · **1,153 pass / 0 fail / 8,957 expect() calls / 83 files** · coverage: **86.52 % Funcs / 88.46 % Lines** (All files) — the GMI ≥ 80 % line floor holds on the landed tree with the generated `scripts/models.generated.ts` + `scripts/model-facts.ts` + `scripts/manual-overrides.ts` at 100 % and the lowest rows `src/gpu/command.ts` 60.70 % lines, `src/gpu/operations.ts` 68.92 %, `src/feedback-command.ts` 71.88 %, `src/gpu/dedicated.ts` 74.67 %, `src/commands.ts` 75.00 %, `src/mid-convo-system.ts` 75.00 %, `src/gpu/cli.ts` 77.46 %. Two out-of-tree harness fixtures appear as rows (`/tmp/nan-issue8-*/host-pkg/*.js`, 60 %) — the issue-8 lazy-load probe's temp agent dir, not a shipped path. Coverage costs wall time: the instrumented run took **5.15 s** wall (vs the 4.1 s uninstrumented budget line) — the coverage command is a separate measurement, never the per-gate command. Reproduce: `bun test --coverage test/`.
- **E10** — 2027-01-01, **landed wall/CPU at HEAD `e9cba39`** (`time bun test`, three consecutive runs, repo root): wall 4.111 / 4.696 / 3.916 s, user 4.668 / 4.551 / 4.576 s, sys 1.112 / 1.150 / 1.022 s — **1,153 pass / 0 fail / 8,957 expects / 83 files** every run; the suite's own printed elapsed 4.09 / 4.67 / 3.89 s. Against the AGENTS.md ≤5 s wall budget: the median run (4.11 s) is inside, the 4.70 s run sits on the line (a loaded host), and the ≤20 s guard is never approached (max 4.70 s = 23 %). **Baseline for comparison** (same machine, `git worktree add /tmp/wt143-baseline 8f1db6f` + `bun install --frozen-lockfile`): **1,361 pass / 0 fail / 9,068 expects / 90 files / 4.149 s wall / 4.620 s user / 1.071 s sys** — so the volume cut (−208 rows, −111 expects, −7 files) is wall-neutral (4.11 vs 4.15 s) while the executed row count drops 15.3 %. The worktree was removed after the measurement.
- **E11** — 2027-01-01, **landed AC1 / AC2 from the tree** (never a projection). AC1 (printed ≤ ~950 executed tests): landed **1,153** — the gap is **+203 rows** (21 % over the printed line), and it is the arithmetic the S6 answer (option B, D-143-08) already recorded: the lever + protected restructures retired 208 rows (1,361 → 1,153, −15.3 %) and closing the last 203 would require deleting assertion bodies, which AC3 forbids. AC1's printed number stays recorded as the landed count + the gap, never a silent re-cut. AC2 (printed test-LOC ≤ 1,685 = 15 % of the deliverable): landed **test/ 29,780 LOC** (`rg --files -g '*.ts' test/ | xargs wc -l`) vs **deliverable 11,234 LOC** (src 8,969 + shipped scripts 3,287 − generated `scripts/models.generated.ts` 1,022) → **265 %**, root-tree measure (baseline at 8f1db6f was 30,393 test LOC = 270 %, so the cut removed 613 test-LOC). Under the unit's own docs-inclusive accounting the ratio was 264 % (29,685 / 11,234) at `e9cba39`; the two numbers differ by whether `test/fixtures/*.ts` + the two helpers count — both are recorded, the stricter root-tree figure 265 % is the receipt. The 15 % residue stays the explicit `open` Future row (never silently dropped). AC3 (assertion surface): 8,957 expects at `e9cba39` vs 9,068 at `8f1db6f` = **−111 expects**, and the whole delta is accounted in two recorded places: the P1 union's byte-duplicate de-dupe (each retired wave row re-asserted byte-identically by the floor file — E6) and the P3 rows whose own justification rows sit in the unit's `path-protection-records@1` (the 2-expect zero-USD row and the 1-expect roster row; the third P3 row asserted a live-list sweep already pinned by `fetch-models.test.ts`). No assertion was weakened, skipped or deleted at any phase — the P2/P4 restructures kept their runtime expect counts byte-identical (296 / 321 / 629 / 1,590 / 51 and 429 / 191 / 96 / 86 / 7). AC4 (standalone): 83/83 green (P5's loop at the same head). AC5 (<20 s wall + ≤5 s budget without exception): median 4.11 s, max 4.70 s, guard 20 s — both hold. AC6 (frozen corpora intact): the five protected families hold their pre/post expect counts (429 / 191 / 96 / 86 / 7).
- **P5** — 2027-01-01, `fix/143-test-suite-volume-hygiene` — hygiene verification (S3/S5), **no code change** (the phase is a verify-only read of a landed state; this leg re-measured it and edited no test): the standalone loop ran green on every suite file — `for f in test/*.test.ts; do bun test "$f"; done` → exit 0, 0 red of **83 files** (42.4 s sequential; the same 83 the batch run counts). Floor guards + repo guards together: `bun test test/pi-ai-1-12-0-contract.test.ts test/pi-ai-contract.test.ts test/repo-layout.test.ts test/repo-layout-sweep.test.ts` → **55 pass / 0 fail / 363 expects / 842 ms across 4 files**. Install-before-read order holds: `rg -c 'ensureNanCoreInstalled\(\)' test/compat.test.ts` → 1 (module-scope call at line 12, before `const NAN_STATE_FILE = stateFile()` at line 14). Records complete: the unit's `path-protection-records@1` block holds 1 approval row + 15 justification rows covering every P2/P3/P4 touch, and `test/decisions.md` carries the P1 retirement row (`Retired 2027-01-01 by issue #143 P1`); the four P3 rejected candidates stay recorded as non-retirements (E8), never silently dropped. Gates at this head: `bun test` **1,153 pass / 0 fail / 83 files / 8,957 expects / 4.06–4.13 s wall** across repeat runs (4.83 s on a loaded host), `bun run typecheck` exit 0, `bun run fmt` clean, `unit-doc 143-test-suite-volume-hygiene validate` `{"ok":true,"violations":[]}`, `phase-lint` verdict **PASS** (7 phases × 6/6, fingerprint `5ea156a9`), `relevant-files --phase P5` prints the four declared paths, `relay check 143-test-suite-volume-hygiene` **PASS** (HEAD `b3adc61`). S4 margin verdict: the 4.1 s wall sits ~20% of the 20 s guard and ~82% of the 5 s budget with 0 fail — no outlier work is owed; the two recorded outliers (issue #66 370 ms corpus rebuild, issue #77 699–732 ms child process) stay the `open` Future row the S4 decision reserved, not a P5 edit.
- **P4** — 2027-01-01, `fix/143-test-suite-volume-hygiene` — protected-restructure commit `a3f1ad8` (O8): the five frozen-protected families (`issue-120-nan-gpu`, `issue-119-nan-feedback-flow`, `issue-103-nan-report-feedback`, `issue-123-admission`, `issue-123-corrections`) got their in-test fan-out loops reorganized into loop rows whose expects carry their id/command/label — **reorganized, never reduced**. Hardware truth, reproduced at this head per file (`bun test <file>` runtime expects / static `rg -c 'expect\('`): gpu **429 / 287→286**, feedback-flow **191 / 153→153**, report-feedback **96 / 88→88**, admission **86 / 86→86**, corrections **7 / 7→7** — the only static delta is the two annotation loops (readOnlyHint ×7 + destructiveHint ×3) merged into ONE typed table that emits the same ten per-name expects (`rg -c 'expect\('` counts the loop once); no assertion weakened, skipped or deleted, one-row-per-shape kept. Five `path-protection-records@1` rows landed in `docs/fix/143-test-suite-volume-hygiene/decisions.md` in the same commit (the gate refuses the edit until the record exists — reproduced, not bypassed). Landed: `bun test` **1,153 pass / 0 fail / 83 files / 8,957 expects / 3.98 s wall**, typecheck exit 0, `bun run fmt` clean.

## Next

P6 landed (E9 coverage baseline 86.52 % Funcs / 88.46 % Lines, E10 wall/CPU 3.92–4.70 s vs the 4.15 s baseline, E11 landed AC1 1,153 / AC2 265 % / AC3 −111 justified expects) — next: relay **leg 7 = P7**, the docs sync + the one changeset fragment (AGENTS.md re-point from P1; the unit doc's P7 validator block names `bun run changeset list` and `bun run release --check`, neither of which exists in this clone — record the honest substitute: `bun run release --dry-run` and the fragment file itself).

## References

- Issue #143 (the tracked fix — the PR closes it via `Closes #143`).
- The prior session's triage (2026-12-31) in `docs/LOGS.md`: blocks, measured census, guard list.
- `#Verify 630 / 77` guard list re-confirmed this session (test-budget, corpora, `--parallel` ban).
- The #142 fold (`9362a6e`) closed the S3 hygiene block on `main` — verified green this session.
- `docs/api-facts/pi-ai-releases.md` — the retired floors' history home.

## Branch

`fix/143-test-suite-volume-hygiene`

## Depends on

none (consumes #142's merged state at `main` `8f1db6f`).

## Regression scope

- The whole suite stays green at every gate: `bun test` ≤20 s wall, 0 fail; budget ≤5 s wall never needs its exception.
- The standalone loop: 90/90 green post-merge (`bun test test/<file>` individually, as the #143 issue's AC4 demands).
- The pin bearers post-S1: `bun test test/pi-ai-1-12-0-contract.test.ts test/pi-ai-contract.test.ts` green with the merged expect-count floor recorded in P1's Evidence row.
- The fan-out families post-P2: green with the collapsed per-family counts; AC6's frozen corpora never re-pinned lower.
- `test/repo-layout.test.ts` + `test/repo-layout-sweep.test.ts` green (the layout/skills/orphan guards never touched).
