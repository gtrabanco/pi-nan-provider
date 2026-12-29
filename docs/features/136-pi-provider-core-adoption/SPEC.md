---
type: feature
scope: large
roadmap_summary: Adopt pi-provider-core as the engine (catalog-only vendor layer), refresh credit rates, deprecate the pi version-check CI
---

# 136 — pi-provider-core-adoption

> One-line: adopt `pi-provider-core` as this provider's engine — keep only the NaN catalog and vendor data locally — refresh the dashboard credit rates, and deprecate the pi version-check CI.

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

**S1 — Adopt pi-provider-core as the engine; this package keeps only the NaN catalog.**

> Vamos a adoptar como core de este provider https://github.com/gtrabanco/pi-provider-core, la idea es no escribir el núcleo del provider sino solamente mantener el catálogo de nan

**S2 — Implement via unit-lane (not a hand-rolled PR series); review first, then implement.**

> Por ahora solo revisalo para preparar la issue y luego implementarlo vía unit-lane

**S3 — pi novelties are absorbed via the core; the pi version-check CI becomes deprecated.**

> la idea no es implementar las novedades de pi directamente nosotros sino vía este paquete por lo que el ci de comprobación de versión de pi también quedaría deprecado

**S4 — Adopt the attached updated credit-pack rates (owner supplied the Credit packs dashboard HTML, 2026-12-28), after checking whether anything changed.**

> Además te adjunto el catálogo actual de nan con costes actualizados, no sé si hay algún cambio o no

**S5 — The migration must not regress the vendor surface or the measured compat facts (kill-switch, mid-convo pins, image models, media tools, commands).**

> La idea es mantener el catálogo de nan (owner intent restated at #136) — the catalog, its pins and the vendor surface survive the swap; nothing about the dashboard's 18-model roster forces a roster change (our 25 entries include the membership-included trio the dashboard does not price).

## Impact

- Consumers of this package's exports (`NAN_MODEL_FACTS`, `createNanCompatibleProvider` re-export, `PROVIDERS`, media raw functions) keep their shapes — verified post-migration by the surface tests.
- The runtime provider defense chain is composed by the core (same wrapper order, pinned upstream by the core's own `defense-chain` test); local per-module tests keep passing where they pin NaN-facing semantics (markers, env gates) and are retired/simplified where they only re-covered core internals now owned upstream.
- The pi version-check CI stops filing sdk-monitor issues (#91 workflow + script); the sdk-monitor issue updater (#133 pattern) must not resurrect — deprecation disables both the schedule and its updater target.
- New runtime dependency: `pi-provider-core`; the pinned SDK devDeps stay for typecheck.
- Sidecar names, env precedence (`NAN_*` > `PI_CORE_*`) and the settings file (`nan-provider.json`) preserve on-disk history — the core derives them from the profile.

## Surfaces

- provider-engine (src/provider-factory + chain modules)
- catalog-generator (scripts/generate-models + manual-overrides + models.generated)
- pi-integration (src/index.ts wiring, commands, tools registration)
- ci-workflows (.github/workflows + scripts/check-pi-sdk-versions.mjs)
- readme-sync (README.md / README.es.md)

## Integration surfaces

| Surface or consumer                                                | Wiring this unit delivers                                                                                                                                                                                          | Status |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| `pi-provider-core` (npm)                                           | imported from `src/` as the engine: `activateProfile`, `setCatalogAccess`, `setCatalogMeta`, `setImageModels`, `setAspectRatioSizes`, `createNanCompatibleProvider`, `register*Command` from `pi-provider-core/pi` | P3     |
| `NAN_MODEL_FACTS` public surface                                   | unchanged export from `src/model-facts.ts` through the new `src/index.ts`                                                                                                                                          | P3     |
| Media tools surface (`nan_tts`…`nan_voices`, gate `NAN_MEDIA_MCP`) | registration kept vendor-side; gate delegates to the core profile semantics with NaN env names                                                                                                                     | P3     |
| `/nan-usage` quota table                                           | built on core `registerUsageCommand` with the NaN `ModelQuota` rows injected                                                                                                                                       | P3     |
| `/nan-settings` vocabulary                                         | rebuilt on the core menu framework (`defineMenu`) keeping command name + keys                                                                                                                                      | P3     |
| Credit rates refresh                                               | `scripts/manual-overrides.ts` + regenerated `models.generated.ts` with the 2026-12-28 dashboard figures                                                                                                            | P2     |
| pi version-check CI                                                | workflow + script removed; monitor decision recorded in `decisions.md`                                                                                                                                             | P4     |
| README EN/ES                                                       | heading parity preserved; core adoption + new rates documented in both                                                                                                                                             | P5     |

## Non-functional requirements

| Requirement         | Applies to                                          | Status                                                                            |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------- |
| security-by-default | every engine surface (env, base URL transport rule) | inherited from the core validated resolver + profile; verified by migration tests |
| error states        | overflow/admission/guards                           | inherited from the core chain; NaN signals profiled (`signals` in the profile)    |
| observability       | evidence sidecars                                   | same file names via profile `sidecarPrefix: "nan"`                                |
| perf                | test budget + served-set hot path                   | core composer measured upstream; `bun test` ≤ 5 s enforced locally                |
| i18n-and-copy       | README EN/ES                                        | heading parity test kept green                                                    |

## Retirements

This unit retires the local duplicate engine — each row's import sweep is its removal evidence:

| Retired surface                                                                                                           | Replacement                                                                                                         | Evidence                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `src/provider-factory.ts` + chain wrappers (sanitizer, stream guards, mid-convo, classifier, admission, taps, jsonl, zip) | core modules under the same names, exported from `pi-provider-core`                                                 | import sweep at P3 (`rg -c` on removed names → 0) |
| `src/api-key.ts`, `src/base-url.ts`, `src/attribution.ts`, `src/nan-state.ts`, `src/media-gate.ts`, `src/pi-ai-loader.ts` | core `api-key`/`base-url`/`attribution`/`provider-state`/`media-gate`/`pi-ai-loader` with the NaN profile installed | import sweep at P3                                |
| motor of `src/fetch-models.ts`, `src/images.ts`                                                                           | core `fetch-models`/`images` + the catalog seams; NaN generator answers + image model defs stay                     | import sweep at P3                                |
| `src/debug-report.ts` + the command/usage/settings/gpu/shell-guard registration bodies                                    | core `debug-report` + `pi-provider-core/pi` adapters with vendor vocabulary                                         | import sweep at P3                                |
| `scripts/check-pi-sdk-versions.mjs` + `.github/workflows/check-pi-sdk-versions.yml`                                       | none (deprecated per S3; monitor decision in `decisions.md`)                                                        | file removal at P4                                |

Survivors recorded up front (NaN-only policy the core never owned): feedback drafting flow (#119), the five media tools (#85/#107), GPU CLI operations (#120), `NAN_MODEL_FACTS` (#47), the catalog data itself. The P3 sweep decides row-by-row; a declared survivor records why.

## Non-goals

- No live NaN probes: no #58 re-probe (the core consumes the catalog pins; the trigger files were byte-identical 1.11.0→1.12.0 per #132's verification), no capability re-measurement.
- No catalog edits beyond the dashboard rates (S4): no roster changes, no context/maxTokens changes without a live-row divergence.
- No pi-roam plugin adoption (`pi-provider-core/pi-roam`): this package is a pi coding-agent extension.
- No release/version change beyond the changeset: stamping stays with `bun run release`.
- No re-editing of published forge content.

## Risk tier

- **Tier** — `standard` · **Task Size** — understood: true / contained_risk: contained / resumable_from_diff: true, ceremony: unit-doc, verification: gates (runner ceremony tier classify ran; the unit's changed-path set is code+data+docs, same tier per the verdict rules)
- **Named high-risk item** — none — not a high-tier unit

## Future

- open 2026-12-28 (S3 consequence, owner wording): a pi-provider-core release monitor to replace the deprecated sdk-monitor CI — decided in this unit's P4, drafted in `decisions.md`.

## Future cost

- Future pi-ai/pi-coding-agent bumps need no per-release contract suites here: the core owns SDK absorption. Existing `test/pi-ai-*-contract.test.ts` suites stay as pinned regression history until a later unit retires them.
- `pi-provider-core` becomes a load-time hard dependency: a bad core release wedges extension load; the core's own gate plus this package's extension-load test are the mitigations.

## Applicable tests

- RED-first catalog rate test pinning the dashboard figures (`test/catalog-refresh-2026-12-28.test.ts`).
- Extension-load and provider-surface tests green with the core engine (`test/extension-load.test.ts`; the factory-shared guard evolved to the new contract).
- Env-precedence and sidecar-name tests against the profile.
- `test/repo-layout.test.ts` after engine-module removals; README heading parity (`test/issue-72-readme-heading-parity.test.ts`).

## Known pre-existing issues

- sdk-monitor CI `Type-surface diff` step word-splits its loop (`$2: unbound variable`) — recorded in #131/#132 history; affects: the deprecated workflow this unit removes.

## Tasks

- P1 — RED-first catalog rate test: write `test/catalog-refresh-2026-12-28.test.ts` pinning the dashboard rates (Claude trio ×2.5 cacheRead + cacheWrite, glm trio, GPT trio ×2.5; the unchanged rows pinned too) and watch it fail on the current snapshot (validator: `bun test test/catalog-refresh-2026-12-28.test.ts` exits 1 pre-fix, exits 0 post-P2)
  (Implements: S4)
  - Relevant files: test/catalog-refresh-2026-12-28.test.ts
- P2 — Regenerate the catalog snapshot with the 2026-12-28 dashboard credit rates and their provenance notes (validator: `bun test test/catalog-refresh-2026-12-28.test.ts` exits 0)
  (Implements: S4)
  - Relevant files: scripts/manual-overrides.ts, scripts/models.generated.ts
- P3 — Engine swap: add `pi-provider-core`, install the profile + catalog seams in `src/index.ts`, and register providers through the core factory (validator: `bun test test/extension-load.test.ts test/issue-58-mid-convo-system.test.ts` exits 0)
  (Implements: S1, S5)
  - Relevant files: src/index.ts, package.json, src/provider-factory.ts
- P4 — Deprecate the pi version-check CI: remove `scripts/check-pi-sdk-versions.mjs` + `.github/workflows/check-pi-sdk-versions.yml`; record the monitor decision in `decisions.md` (validator: `rg check-pi-sdk-versions .github scripts` exits 1 / no matches; `bun test test/repo-layout.test.ts` exits 0)
  (Implements: S3)
  - Relevant files: scripts/check-pi-sdk-versions.mjs, .github/workflows/check-pi-sdk-versions.yml, docs/features/136-pi-provider-core-adoption/decisions.md
- P5 — README EN/ES sync: engine adoption, new rates, `PI_CORE_*` env alias, CI deprecation; heading parity green (validator: `bun test test/issue-72-readme-heading-parity.test.ts` exits 0)
  (Implements: S1, S3, S4)
  - Relevant files: README.md, README.es.md
- P6 — Verification: full gate + changeset (validator: `bun test` exits 0; `bun run typecheck` exits 0; a changeset fragment exists under `.changesets/`)
  (Implements: S1, S2, S5)
  - Relevant files: .changesets/, test/

### Planning evidence

| id     | authority-kind                                                                                                 | claim                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | source                                                                                                  | freshness  | affected-decision-or-obligation |
| :----- | :------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ | :--------- | :------------------------------ |
| PE-001 | measurement                                                                                                    | The core's engine covers this package's local chain: strict sanitizer, reasoning-only + mid-convo guards, overflow classifier, admission, http-attempts/cache-anomaly/response-rays taps, the provider factory, and the pi command adapters (debug/usage/settings/gpu/shell-guard/menus) are all exported from `pi-provider-core` npm v1.12.1 (`dist/core/index.d.ts`, `dist/pi/index.d.ts`).                                                                                                                                                                                                                                                                         | pi-provider-core 1.12.1 tarball (`npm pack`, read 2026-12-28) + its README "The provider recipe for pi" | 2026-12-28 | O1, O3                          |
| PE-002 | measurement                                                                                                    | Credit-rate diff vs the current snapshot: 9 model families change cacheRead (claude-haiku-5-5 0.5→1.25, claude-sonnet-5-5 5→12.5, claude-opus-5-5 10→25, glm5.3 9.1→10.47, glm5.3-flash 1.05→1.31, glm5.4 13→14.95, gpt-6.1-terra 2.5→6.25, gpt-6.1-sol 5→12.5, gpt-6-astra 50→125), cacheWrite changes only for the Claude trio (6.25→15.63, 125→312.5, 250→625); unchanged: deepseek-v4-flash 0.21, deepseek-v4-pro 2.87, mimo-v2.6-flash 0.14, qwen3.8-flash 1.08/10, qwen3.8-max 15, qwen4-max 3.55, kimi-k3.1-pro 10/100, hy4 2.1, hy4-flash 0.21; gemma4/qwen3.6/qwen4-35b-a3b absent from the dashboard (membership-included, rates stay 0); no roster change. | Owner-supplied Credit packs dashboard HTML (2026-12-28) diffed against `scripts/models.generated.ts`    | 2026-12-28 | O5                              |
| PE-003 | documented (code-read)                                                                                         | The core profile preserves sidecar names, env precedence and the settings file: `sidecarFile` → `<sidecarPrefix>-<name>.jsonl` (prefix `nan` keeps `nan-*.jsonl`), `resolveEnv` reads historical `<PREFIX>_` first then `PI_CORE_`, and `provider-state` persists to the profile's settings file (`nan-provider.json`).                                                                                                                                                                                                                                                                                                                                               | pi-provider-core README env table + `dist/core/profile.d.ts`/`provider-state.d.ts`                      | 2026-12-28 | O2, O3                          |
| PE-004 | documented (code-read)                                                                                         | The core consumes mid-conversation compat from the installed catalog entries/pins (`CatalogAccess`/`CatalogAdapter.measuredPins`), so the false pins (deepseek-v4-pro, hy4, hy4-flash) and the `NAN_MIDCONVO_SYSTEM` kill-switch survive without a live re-probe; the probe trigger files were byte-identical 1.11.0→1.12.0.                                                                                                                                                                                                                                                                                                                                          | `dist/core/catalog-registry.d.ts` + `dist/core/mid-convo-system.d.ts`; #132's 1.12.0 verification       | 2026-12-28 | O1                              |
| PE-005 | unknown — owner has not fixed the monitor replacement (workflow removal vs a pi-provider-core release watcher) | Deprecation route for the pi version-check CI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | issue #136 (S3 names deprecation, not the replacement)                                                  | 2026-12-28 | O4                              |

### Obligations

| obligation-id | authority-source | affected-use-case-or-invariant                                                                                             | phase | task | implementation-owner | validator                                                                       | required-evidence | status   |
| :------------ | :--------------- | :------------------------------------------------------------------------------------------------------------------------- | :---- | :--- | :------------------- | :------------------------------------------------------------------------------ | :---------------- | :------- |
| O1            | S5               | Mid-convo compat pins (3 false ids) and the `NAN_MIDCONVO_SYSTEM` kill-switch survive the engine swap without a live probe | P3    | P3   | execute-phase        | `bun test test/issue-58-mid-convo-system.test.ts` exits 0                       | P3 evidence row   | verified |
| O2            | S1               | Sidecar names and the settings file keep their on-disk identity (`nan-http-attempts.jsonl`, `nan-provider.json`, …)        | P3    | P3   | execute-phase        | sidecar-name test in the P3 runs exits 0                                        | P3 evidence row   | verified |
| O3            | S1               | Env precedence preserved: `NAN_*` wins over `PI_CORE_*`; `NAN_BASE_URL`/`NAN_API_KEY` keep working                         | P3    | P3   | execute-phase        | env-precedence test exits 0                                                     | P3 evidence row   | verified |
| O4            | S3               | The pi version-check CI no longer exists on main and the monitor decision is recorded                                      | P4    | P4   | execute-phase        | `rg check-pi-sdk-versions .github scripts` finds nothing (exit 1)               | P4 evidence row   | verified |
| O5            | S4               | Regenerated catalog carries exactly the dashboard figures from PE-002, roster unchanged                                    | P2    | P2   | execute-phase        | `bun test test/catalog-refresh-2026-12-28.test.ts` exits 0                      | P2 evidence row   | verified |
| O6            | S5               | Public surface intact: extension loads on pi, `NAN_MODEL_FACTS`, provider export, media raw functions unchanged            | P3    | P3   | execute-phase        | `bun test test/extension-load.test.ts test/issue-47-model-facts.test.ts` exit 0 | P3 evidence row   | verified |

## Triaged steps

```text
TRIAGE — 136-pi-provider-core-adoption (feature)
Steps: implement, evidence
Tiers: implement: cheap, evidence: strong
Skipped: research: trivial scope, design: trivial scope, plan: trivial scope, tests: trivial scope, review: trivial scope, docs: small scope
Budget: strong
```

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **L1** — 2026-12-28, the request, verbatim:
  ```
  Vamos a adoptar como core de este provider https://github.com/gtrabanco/pi-provider-core, la idea es no escribir el núcleo del provider sino solamente mantener el catálogo de nan

  Por ahora solo revisalo para preparar la issue y luego implementarlo vía unit-lane

  Además te adjunto el catálogo actual de nan con costes actualizados, no sé si hay algún cambio o no, la idea no es implementar las novedades de pi directamente nosotros sino vía este paquete por lo que el ci de comprobación de versión de pi también quedaría deprecado
  ```
- **E1** — 2026-12-28, `runner unit-route --triage 136-pi-provider-core-adoption` · exit 0 · Steps: implement, evidence; Tiers: implement: cheap, evidence: strong.
- **P0** — 2026-12-28 05:10 — unit doc created from template, pre-spec written, issue #136 filed with the migration map — next: relay seam answer or P1 execution.
- **P1** — 2026-12-28 — RED-first rate pin landed: `test/catalog-refresh-2026-12-28.test.ts` gained 26 assertions (the 2026-12-28 dashboard figures, the unchanged rows and the roster) and failed 13 against the 2026-12-22 snapshot — `bun test test/catalog-refresh-2026-12-28.test.ts` exit 1.
- **P2** — 2026-12-28 — `scripts/manual-overrides.ts` cost notes now cite the 2026-12-28 dashboard supply and the new figures, `bun run generate-models` regenerated `scripts/models.generated.ts` (81 lines moved, roster unchanged), and the superseded `test/nan-cache-affinity-catalog.test.ts` rate pins moved to the 2026-12-28 dashboard. `bun test test/catalog-refresh-2026-12-28.test.ts` exit 0 (26 pass); full `bun test` 1331 pass / 0 fail (3.95 s); `bun run typecheck` clean.

- **E2** — 2026-12-28, `bun test test/issue-58-mid-convo-system.test.ts` · exit 0 · 21 pass / 0 fail (1.93 s), 212 expect — O1 verified-by.
- **E3** — 2026-12-28, sidecar/env checks · `test/issue-77-agent-dir-isolation.test.ts` exit 0 (sync vendor sinks write the row before the turn returns — O2), `test/env-base-url.test.ts` + `test/nan-usage-auth-source.test.ts` exit 0 (NAN_* first over PI_CORE_*, `/login nan`, NAN_USAGE_PATH — O3) — all in the full run.
- **E4** — 2026-12-28, `bun test test/extension-load.test.ts test/issue-47-model-facts.test.ts test/provider-factory.test.ts` · exit 0 · 92 pass / 0 fail, 1611 expect — O6 verified-by.
- **E5** — 2026-12-28, `bun test` full · exit 0 · 1331 pass / 0 fail / 88 files (16–19 s under this host's limiter) · `bun run typecheck` clean (153 files) · `bun run fmt` 0 changed.
- **E6** — 2026-12-28, `runner diff-guard --base 554e201 --unit 136` · exit 1 · `Lines: 1643 > 400` — **BREACH recorded as exception D8** (decisions.md): the engine swap is one atomic retirement; no diff shrinking.
- **E8** — 2026-12-28, P5 validator set · `bun test test/issue-72-readme-heading-parity.test.ts` exit 0 (4 pass) · `diff <(rg -o "^#{2,4} " README.md) <(rg -o "^#{2,4} " README.es.md)` empty (heading-level parity green) · table-cell check on both READMEs: every Feature/Commands row is 2-cell · `bun run fmt` 0 changed.
- **E9** — 2026-12-28, P6 validation · `bun test` exit 0 · 1329 pass / 0 fail / 88 files (16.38 s) · `bun run typecheck` clean (151 files) · `bun test test/release-changesets.test.ts` exit 0 (31 pass) · `.changesets/2026-12-28-feature-c38b4f30.md` exists (type feature, issue 136) · `runner diff-guard --base be520c8 --unit 136` PASS — 37 lines (+37/−0), 3 files (limit 8) · `runner unit-doc 136-pi-provider-core-adoption validate` exit 0 · `runner phase-lint SPEC.md` verdict PASS (6/6, fingerprint `fbb06b4b6914f6fc9fe57e56d4c22f9e07f2a34dd1256d6a068c712f88ba86bf`).
- **P5** — 2026-12-28 — README EN/ES sync: the `**Provider core engine**` Feature row in both mirrors (engine = `pi-provider-core`, this package keeps the NaN catalog, sidecars/settings keep their names, `NAN_*` first with `PI_CORE_*` fallback), the `PI_CORE_<suffix>` alias paragraph under the env table, and the 2026-12-28 credit-rate note (nine families' cacheRead/cacheWrite, the unchanged rows and the membership trio at 0) — plus the same facts recorded in `docs/api-facts/model-catalog-authority.md`. The earlier ES row insertion had merged the new row into the credits row line; repaired to a standalone row and formatted.
- **P6** — 2026-12-28 — verified: full suite green (1329/1329 in 16.38 s), typecheck clean (151 files), the single changeset fragment `.changesets/2026-12-28-feature-c38b4f30.md` created with `bun run changeset` and validated by the release suite (31 pass); no `package.json` version change (fragment rule). Commit `3bef049` (4 files, +43/−0). → next: the fresh-context coherence-review leg (reviews the whole relay result, then the receipt boundary: push, PR with `Closes #136`, `/review-change` receipt at the head, `runner relay check` PASS, `State: Complete`).
- **E7** — 2026-12-28, P4 validator set · `rg check-pi-sdk-versions .github scripts` → no matches (exit 1, `.github/` and `scripts/` carry zero hits) · `bun test test/repo-layout.test.ts` exit 0 (4 pass) · `bun test test/issue-91-ci-report-and-write-state.test.ts` exit 0 (5 pass, the writeState half) · `bun test test/issue-72-readme-heading-parity.test.ts` exit 0 — O4 verified-by.
- **P4** — 2026-12-28 — pi version-check CI deprecated: removed `.github/workflows/check-pi-sdk-versions.yml` (295 lines), `scripts/check-pi-sdk-versions.mjs` (397 lines) and its PR generator `scripts/prepare-sdk-update-pr.mjs` (168 lines); dropped the `check-pi-sdk-versions` npm script from `package.json`; `test/issue-91-ci-report-and-write-state.test.ts` trimmed to its surviving `writeState` half (path-protection justification row in decisions.md), because the removed module was its only import; README EN/ES and `.pi/skills/pi-sdk-reverify/SKILL.md` dead references rewritten (the skill now reads the pins with `rg` and states that the scheduled monitor is retired). Monitor decision recorded as **D10** in decisions.md: no replacement watcher in this unit, manual `pi-sdk-reverify` route. Full suite green, typecheck clean, fmt clean. → next: P5 (README EN/ES sync), P6 (gate + changeset), then the coherence-review leg.
- **P3** — 2026-12-28 — engine swap executed by the reconciliation session after leg 2 stalled: `pi-provider-core@1.12.1` dependency added (`package.json`), `src/core-connection.ts` (new) installs the NaN profile + catalog seams, `src/served-set.ts` (new) keeps the vendor read-time composer, `src/provider-factory.ts` composes the core chain with two vendor slots (mid-convo guard: core lazy proxy lacks `result()` while the core classifier calls it at creation — 20 ON ids threw pre-wire; served-set composer: vendor pure composer + sync sinks keep the #77 row-on-disk contract), `src/usage.ts` keeps the `/login nan` error vocabulary + vendor base-URL seam + idempotent seam install, `src/index.ts` wires entrypoint → profile → vendor adapters. Commits: work `5631d59` (7 files, +532/−1086). Full suite green (1345→1331 collected after scratch removal), typecheck clean, fmt clean. Survivors recorded in the module headers; “mid-convo guard” + “served-set composer” are the P3 rows of the retirement table's sweep with reasoned survives-why. → next: P4 (CI deprecation).

## Next

The triage printed `relay: bootstrap-needed` and the seam is `ask`: the owner picks relay legs or inline `/execute-phase`. Until answered, the lane is parked — no phase dispatch. After leg 5's review below, the remaining work is the receipt boundary: push, PR with `Closes #136` carrying this doc as the verification record, `/review-change` receipt at the PR head, `runner relay check` PASS, `State: Complete`.

## Review

**R1 (fresh-context coherence review) — 2026-12-28, HEAD `20975f5`, relay leg 5, cycle 1.**

Reviewer context: fresh pi-relay leg (`136-pi-provider-core-adoption`, leg 5), no
prior lane context; charter + status baton read, `runner relay check`
`verdict: PASS` / `phase: done` read before starting. Ceremony degradations
recorded honestly (same crate-state as the #132 review): `ceremony review cite`
→ `inventory-unreadable` (no `docs/workflow/GATE_INVENTORY.md` in this repo —
gates remain the unit-doc validators, re-run below); `resolve-passes@1` inline
floor for every pass (no route configured); `self-supervising-diff` verdict
`FAIL` with 21 stale-surface / empty-glob errors — every declared supervisory
surface lives in the workflow's own monorepo, absent from this consuming repo;
the diff-vs-merge-base touch list was checked directly: no supervisory-surface
path in the reviewed range.

- **(a) log/Progress ↔ diff**: the branch's 23 changed paths vs `15f8eccb`
  (main) are exactly the unit's declared surfaces (engine swap `src/` ×5 +
  `package.json`/`bun.lock`, catalog rates ×2 + RED suite, CI retirement ×3,
  README ×2, unit folder ×2, api-facts, skill patch, changeset, LOGS). Every
  Progress entry (P1–P6, E1–E9, D8–D10) names work the diff or decisions.md
  contains; no substantive change is unrecorded. `test/issue-91` trim carries
  its path-protection justification row in decisions.md.
- **(b) decisions ↔ plan ↔ ACs**: D8 (diff-guard 1643 > 400 exception) records
  the atomic-swap refusal to split a red tree; D9 (packet-guard allow) is the
  owner-delegated continuity answer; D10 (no replacement monitor) resolves
  PE-005 within S3. No AC or obligation row was moved or softened: the
  Obligations table differs across branch history only in the `status` column
  (`planned` → `verified`, formatter column widths), verified by normalized
  field-by-field diff of 554e201 → HEAD — validator text, authority source and
  affected-invariant columns are byte-identical.
- **(c) evidence re-run at head `20975f5`** (all exit 0): full `bun test` →
  **1329 pass / 0 fail / 88 files** (8814 expect, 5.99 s); `bun run typecheck`
  clean (151 files); `bun run fmt` 0 changed; `unit-doc validate` exit 0;
  `phase-lint` PASS (6/6, fingerprint `fbb06b4b…`, matches E9);
  `diff-guard --base be520c8` PASS (47 lines, 5 files, limit 8);
  `relay check` PASS (`dispatch: unresolved` recorded); `rg check-pi-sdk-versions
.github scripts` → no matches (O4); targeted suites re-run: catalog pin 26/26,
  extension-load + mid-convo + model-facts + factory + parity + repo-layout +
  sidecar/env + debug suites 146/146 and 21/21. PE-002 cross-check: all nine
  changed rate families and the unchanged rows in `scripts/manual-overrides.ts`
  match the dashboard matrix (`claude-haiku 1.25·15.63`, `sonnet 12.5·312.5`,
  `opus 25·625`, `glm5.3 10.47`, `glm5.3-flash 1.31`, `glm5.4 14.95`,
  `terra 6.25·62.5`, `sol 12.5·125`, `astra 125·625`); roster 25 unchanged;
  provenance notes all cite the 2026-12-28 HTML.
- **(d) design coherence (the S1 goal)**: `src/core-connection.ts` installs the
  NaN profile + catalog seams once, idempotently (pi entrypoint, factory and
  vendor adapters all call `ensureNanCoreInstalled`); `src/provider-factory.ts`
  composes the core chain in the core README's documented order with the two
  vendor slots (mid-convo guard, served-set composer) and sync evidence sinks,
  each carrying its recorded reason; `src/index.ts` exports
  `createNanCompatibleProvider` from the core (single implementation rule kept);
  the retired module set matches the retirement table (zero `src/` imports of
  `pi-ai-loader`/sanitizer/admission internals remain — the surviving vendor
  files are the NaN-facing modules the core does not own: profile-specific env
  brands, the sync JSONL writer, the vendor policy resolvers, the file-path
  evidence readers `/nan-debug` renders). O1–O6 validators all re-run green.

Machine grammar (fenced literal — the formatter must keep the four lines
adjacent for the crate's packet checker):

```
REVIEW-VERDICT: PASS
- Findings: 0 material, 1 report-notes
- Evidence reproduced: yes
- AC integrity: unchanged from triage
```

- Report-note N1 (report-only): `src/pi-ai-loader.ts` (465 lines) and
  `src/openai-compat-sanitizer.ts` (670 lines) remain in the tree although no
  `src/` importer reaches them (duty now lives in the core's own copies, used
  via the factory's core imports); their suites (`issue-8-pi-ai-instance`,
  sanitizer pins, `issue-110`) still pass against the local copies and the
  retirement table names the import sweep as P3 evidence, not their deletion.
  Disposition: keep as-is this unit — deleting them is a candidate follow-up
  sweep with the affected suites, out of the coherence lane's edit scope
  (findings-only rule); recorded here so the successor lane sees the gap.

## References

- Issue: [gtrabanco/pi-nan-provider#136](https://github.com/gtrabanco/pi-nan-provider/issues/136)
- Core: [gtrabanco/pi-provider-core](https://github.com/gtrabanco/pi-provider-core) (npm v1.12.1), README "The provider recipe for pi", defense chain order
- Prior direction: #132 (adopt-later line), core-scoping decision 2026-12-24 (issues #1/#2/#7/#12/#14/#15 of the core)
- Pre-spec: docs/pre-spec/2026-12-28-pi-provider-core-adoption.md
