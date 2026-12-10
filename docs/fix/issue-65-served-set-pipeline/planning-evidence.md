# Planning evidence — issue #65

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-001 | measurement | Baseline gates on the base commit: 696 pass / 0 fail / 3871 expect / 51 files, typecheck exit 0, `package.json` 1.8.3 | `git archive ccc0793` → `mktemp -d` copy + `node_modules` symlink; `bun test`, `bun run typecheck` | 2026-12-08 (this unit) | O6, C6 |
| PE-002 | pinned-code | pi-ai returns the **same** array object from `provider.getModels()` until a publish: `let chatModels = chatModelsOf(allModels)` … `getModels: () => chatModels` | `node_modules/@earendil-works/pi-ai/dist/models.js:565,607` (1.8.0) | 2026-12-08 (pinned 1.8.0) | O2 (identity is observable), D-65-01 |
| PE-003 | pinned-code | `toModel` is the single chat-model builder; `baselineModels` and `mergeLiveWithGenerated` both produce entries through it (the latter then via `withLiveCaps`) | `src/fetch-models.ts:135-160,366` | 2026-12-08 (this tree) | D-65-02 |
| PE-004 | pinned-code | Live caps already live **inside** the overlay stage: `applyOverlay` calls `applyLiveCapabilities(entry.chat)` for catalog chat ids, so the pass needs one stage, not a fourth wrapper | `src/fetch-models.ts:641-652` | 2026-12-08 (this tree) | O5, C6 |
| PE-005 | pinned-code | The pre-change chain per model is `filter(isStoredNonChatChatEntry)` → `applyOverlay` → `policy` → `applyMidConvoSystemSetting(resolve…)` (evaluation order of `midConvo(policy(applyOverlay(…)))` in `origin/main`); the env parse is a per-model default argument and the gate is called per model. Corrected 2026-12-08: the row previously listed `applyMidConvoSystemSetting` before `policy`; the two stages touch disjoint fields (`compat` vs `headers`) and commute, so no behaviour follows from the order — the composer-vs-base-chain probe (6 variants) is equal either way | `src/provider-factory.ts:236-256` (base `ccc0793`) | 2026-12-08 (this tree) | O1, O3, O5 |
| PE-006 | pinned-code | The live-caps map is swapped only from `resolveCatalog` (`setLiveCapabilities` / `resetLiveCapabilities`), i.e. at publish time; a generation counter is therefore sufficient to invalidate built entries | `src/fetch-models.ts:284-294,450-470` | 2026-12-08 (this tree) | D-65-02 |
| PE-007 | pinned-code | `getAllModels` is optional on `Provider`; the wrapper returns `[]` when absent | `src/provider-factory.ts:250-252`, `src/fetch-models.ts` overlay types | 2026-12-08 (this tree) | O7 |
| PE-008 | pinned-code | `providerAttributionEnabled()` wraps the installed gate in try/catch and falls back to enabled; the gate itself is installed by the extension entrypoint over `pi.getSettings()` | `src/attribution.ts:88-108`, `src/index.ts:152` | 2026-12-08 (this tree) | D-65-03, O3 |
| PE-009 | measurement | The per-read work is µs-scale per model and reads happen at startup, `/model` switching and refreshes — not per chunk, so the change is intent-correctness first | issue #65 §Goal (S4) | 2026-12-08 (issue text) | O1 |
| PE-010 | unknown | The absolute µs cost of `pi.getSettings()` inside the attribution gate is **not measured** in this unit (no probe, no benchmark requested by the issue). The claim "µs" is the issue's, not this unit's. Owner: follow-up benchmark if a regression is ever suspected. | — | 2026-12-08 | O1 (scope bound: this unit removes the per-model call, it does not quantify it) |

## Correction batch (2026-12-08, post-EXTERNAL-VERIFY)

| id | authority-kind | claim | source | freshness | affected-decision-or-obligation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| PE-011 | measurement | In the advisory-2 reproducer the base tree serves `glm5.3` 300,000/111,000 (endpoint caps) on a provider's first reads while head `38748a5` serves 1,048,576/131,072 (snapshot); every other lifecycle scenario in the same differential was byte-identical | EXTERNAL VERIFY receipt (`external-verify.md`, 2026-12-08) + base/head probe runs in `mktemp` scratch | 2026-12-08 | O12 |
| PE-012 | pinned-code | pi's extension loader re-imports extension modules fresh on every reload/session switch (`moduleCache: false` + generation-bumped `extensionCache`), and all providers of one load are created before any `fetchModels` runs — so no documented host flow reaches the advisory-2 window with a non-empty caps map at provider creation | `node_modules/@earendil-works/pi-coding-agent/dist/core/extensions/loader.js:492-520` | 2026-12-08 | O12 (why the finding is an advisory, kept as the triage record) |
| PE-013 | pinned-code | `applyLiveCapabilities` returns its input unchanged when the id has no caps or the api is not `openai-completions`, so applying it inside `baselineModels` is a no-op in every caps-empty flow; `catalogBuilt` is a `WeakMap` keyed by object identity, so a capped copy must be re-marked or it silently loses the fast path | `src/fetch-models.ts` (`applyLiveCapabilities`, `markCatalogBuilt`) | 2026-12-08 | O12 |

## Notes

- PE-002 and PE-006 are the two facts the identity fast path (S6/C2) rests on:
  without PE-002 an identity return would be unobservable, without PE-006 a
  marked entry could survive a live-caps change.
- PE-010 is deliberately `unknown`: no number from training memory or from the
  issue's prose is promoted to a measurement by this unit.
