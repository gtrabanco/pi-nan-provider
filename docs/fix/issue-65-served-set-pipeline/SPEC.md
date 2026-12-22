# Issue #65 — one pass per served set

https://github.com/gtrabanco/pi-nan-provider/issues/65

Baseline: `main` @ `ccc0793` (PR #62 merged, tree clean), `package.json` 1.8.3,
`devDependencies` pinned to pi 1.8.0 / pi-ai 1.8.0. Baseline gates on an
`git archive` copy of that commit: `bun test` → **696 pass / 0 fail / 3871
expect / 51 files**; `bun run typecheck` → exit 0 (PE-001, evidence row 1).

This unit applies the issue as written — restructure the read path only. No
new configuration surface, no catalog value change, no wire change, no live
NaN call (the issue's CPU figures are µs-scale per read and its own §Goal
calls the latency win "modest"; nothing here is measured against a probe).

## Verbatim request (frozen)

- **S1** (live instruction): "Apply to this repository: issue #65".

- **S2** (issue header): "**Type:** performance · **Scope:**
  `src/provider-factory.ts` (`withStaleCatalogOverlay`), `src/fetch-models.ts`
  (live-capability composition) · **Bump:** PATCH (`1.8.z`) — lockstep with the
  verified pi line · **Status:** proposal — **rebases on PR #62**; do not start
  before it merges."

- **S3** (issue §Goal): "Today every served model runs its own side work on
  each `getModels()`/`getAllModels()` read:" — bullets: "`policy()` →
  `providerAttributionEnabled()` → pi's `getSettings()` — one closure call per
  model;", "`applyMidConvoSystemSetting(m, resolveMidConvoSystemSetting())` —
  the default argument evaluates the env parse **once per model**, although the
  module comment says the kill-switch \"is read once per served set\";", "after
  PR #62, one more per-model step: `applyLiveCapabilities` (`Map.get` +
  spread)."

- **S4** (issue §Goal): "Each is µs in isolation; the real fix is making the
  code do what its own comment claims and building exactly one object per
  served id instead of up to 3-4 intermediates (overlay rebuild → live-caps
  spread → kill-switch spread → attribution strip). Reads happen at startup,
  `/model` switching and catalog refreshes — not per chunk — so this is
  intent-correctness first and a modest latency/mem win second; it composes
  with the middleware stack instead of piling spreads."

- **S5** (issue §Proposed shape 1): "Resolve **once per read call**:
  attribution gate value and `NAN_MIDCONVO_SYSTEM` setting."

- **S6** (issue §Proposed shape 2): "**Skip the pipeline when nothing can
  change** (env unset + gate enabled): return the provider's list untouched —
  the common case for every healthy session. Zero imports, zero spreads."

- **S7** (issue §Proposed shape 3): "When something _can_ change (env set, gate
  disabled, stale-store entries present), compose in one pass per model in the
  fixed precedence already documented: `overlay` → live caps (PR #62) →
  kill-switch → attribution strip (last: it must strip the header the
  baked/overlay entries carry)."

- **S8** (issue §Proposed shape, closing): "Behavior-identical: same served
  entries, same precedence (kill-switch applies after the #19 overlay and
  before pi's `mergeCompat`; policy runs last). This also fixes the doc/code
  mismatch (the comment already promises \"once per served set\")."

- **S9** (acceptance 1): "Equivalence test: old per-model composition vs new
  per-set composition produce identical outputs over a mixed set (catalog chat
  entries, stale stored entries without cap data, image entries, non-chat stale
  chat entries)."

- **S10** (acceptance 2): "Env unset + gate enabled → returned list is the
  exact base object (identity check; no allocations)."

- **S11** (acceptance 3): "Mid-session env/gate flips still take effect on the
  next read (existing tests keep passing)."

- **S12** (acceptance 4): "`bun test` + `bun run typecheck` clean; PR rebased on
  #62 (live caps applied inside the single pass, not stacked as a 4th
  wrapper)."

- **S13** (acceptance 5): "Version bump in the same PR (PATCH)."

- **S14** (issue §Related): "Blocking dependency: PR #62
  (`applyLiveCapabilities`/`withLiveCaps` live in the same code path). …
  this one only restructures the read path."

- **S15** (live instruction, supersedes S13): "Don't update package.json
  version, next version will be the current one".

- **S16** (live instruction, already discharged): "Puedo aterrizar 62 pero está
  incompleta, la voy a mergear pero añade una nueva issue declarando las partes
  incompletas (porque necesitan contestación del equipo de nan y que pongan
  ciertos parámetros disponibles en el endpoint." → filed as
  https://github.com/gtrabanco/pi-nan-provider/issues/73.

- **S17** (live instruction): "#62 está en main".

- **S18** (live instruction, 2026-12-08, amends the CHANGELOG clause C7
  carried): "Apply to this repository: issue #65 don't change package.json
  version all the changes of this issue will be in the 1.8.3". The version
  half restates S15. The release half is binding: the in-flight `[1.8.3]`
  section must record this issue. C7's original "no `CHANGELOG.md` in the
  diff" clause is superseded here (same pattern as S15 superseding S13); C7
  keeps the version constraint and C11 carries the release note.

## Acceptance criteria

| id  | S#                         | Criterion                                                                                                                                                                                                                              | Check                                                                                                                                                                                                                                                        |
| :-- | :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | S9, S14                    | The new per-set composition produces output identical to the pre-change per-model chain over a mixed set (catalog chat entry, stale stored chat entry without cap data, image entry, non-chat stale chat entry, uncatalogued live id). | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0, equivalence group: the reference `legacyCompose` and the composer agree element-by-element (`toStrictEqual` over the whole list) for every one of the five entry kinds and for both read paths |
| C2  | S10, S6                    | With env unset and the gate enabled, a healthy served set is returned as the exact input array (identity) with identical element objects, and a set that needs work is not.                                                            | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0, identity group: `compose(base) === base` and `compose(base)[i] === base[i]` for all i; a stale-store base returns a different array with rebuilt values                                        |
| C3  | S5, S3                     | The attribution gate and the `NAN_MIDCONVO_SYSTEM` resolution run exactly once per read call, not once per model, over a set larger than one model.                                                                                    | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0, resolution group: injected counters read 1 and 1 after one read of a 16-model set, and 2/2 after two reads; the pre-change chain reads 16/16                                                   |
| C4  | S7, S8                     | Precedence is preserved: overlay → live caps → kill-switch → attribution strip, with the strip last so a baked header never survives a disabled gate.                                                                                  | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0, precedence group: with gate disabled every served entry loses the header including ones rebuilt by the overlay, and the kill-switch result survives the strip                                  |
| C5  | S11                        | Mid-session flips of both controls take effect on the next read, and a live-caps change re-applies on the next read.                                                                                                                   | `bun test test/issue-65-served-set-pipeline.test.ts` exits 0, flip group: gate on→off→on and `NAN_MIDCONVO_SYSTEM` unset→0→1 change the next read both ways; a `setLiveCapabilities` between reads changes the served limits                                 |
| C6  | S12                        | Live capabilities are applied inside the single pass (no fourth wrapper) and the gates stay clean.                                                                                                                                     | `bun test` exits 0 with ≥696 pass; `bun run typecheck` exits 0; `rg -c "withLiveCaps                                                                                                                                                                         | applyLiveCapabilities" src/provider-factory.ts`prints no output (the composer calls`applyOverlay`, which owns caps)                                                                                                                           |
| C7  | S15                        | No version bump and no release-marker drift in `package.json` or the README badges.                                                                                                                                                    | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git diff --name-only origin/main...HEAD` lists no `package.json`, no `README*.md`                                                                                                      |
| C8  | S1 (EXT-VERIFY advisory 1) | The correction batch leaves the factory lines as one statement each (the jam introduced by this unit is gone).                                                                                                                         | `rg -n "imageModels\);[[:space:]]+const midConvoSink" src/provider-factory.ts` matches nothing (exit 1)                                                                                                                                                      |
| C9  | S1 (EXT-VERIFY advisory 2) | A provider created while endpoint live-caps already exist serves those caps on its first reads — base-parity for the one divergent scenario of the external-verify differential.                                                       | `bun test test/issue-65-cross-provider-caps.test.ts` exits 0; the same file run against a `git archive ccc0793` scratch copy also exits 0 (the expectation is the base behaviour)                                                                            |
| C10 | S1 (EXT-VERIFY advisory 3) | PE-005 states the pre-change chain in the order `origin/main` actually ran it.                                                                                                                                                         | `rg -c "applyOverlay.*policy.*applyMidConvoSystemSetting" docs/fix/issue-65-served-set-pipeline/planning-evidence.md` prints `1`                                                                                                                             |
| C11 | S18                        | The in-flight `[1.8.3]` release record names this issue and describes the change as shipped, without a version bump.                                                                                                                   | `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md                                                                                                                                                                                                      | rg -c '\[#65\]'`prints`1`and`rg -c '\[#65\]' CHANGELOG.md`also prints`1`(the only mention sits inside the section);`bun -e 'console.log(require("./package.json").version)'`→`1.8.3`; `git status --porcelain -- package.json` prints nothing |

## Scope notes

- **Identity is earned, not assumed.** pi-ai hands back the same `chatModels`
  array until a publish (`getModels: () => chatModels`, PE-002), so returning
  the input array is observable. It is only correct because the overlay stage
  can prove a served entry already carries catalog data — see D-65-02.
- **The overlay stage keeps owning live caps** (PE-004): the issue forbids
  stacking them as a fourth wrapper, and today's `applyOverlay` already applies
  them, so the pass calls one stage, not two (S7, S12).
- **No new configuration surface**: the composer's dependencies default to the
  real `providerAttributionEnabled` / `resolveMidConvoSystemSetting`; injection
  exists so a test can count resolutions (C3) without reading `process.env`.
- **`getAllModels` is optional** on the provider type; the pre-change wrapper
  returns `[]` when it is absent and the composer keeps that (PE-007).

## Evidence

| date       | work                                             | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | checks |
| :--------- | :----------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-08 | PE-001 baseline (pre-change)                     | `git archive ccc0793` → `mktemp -d` copy + `node_modules` symlink: `bun test` → **696 pass / 0 fail / 3871 expect / 51 files**; `bun run typecheck` → exit 0; `package.json` 1.8.3                                                                                                                                                                                                                                                                                                                                    | ok     |
| 2026-12-08 | PE-002…PE-008 pinned code                        | `node_modules/@earendil-works/pi-ai/dist/models.js:565,607` (`let chatModels` … `getModels: () => chatModels`); `src/fetch-models.ts:135-160,366` (single `toModel` builder); `src/fetch-models.ts:641-652` (`applyOverlay` → `applyLiveCapabilities`); `src/provider-factory.ts:236-256` (pre-change per-model chain); `src/fetch-models.ts:284-294,450-470` (caps swapped only at publish)                                                                                                                          | ok     |
| 2026-12-08 | RED receipt (S1 corpus first)                    | `bun test test/issue-65-served-set-pipeline.test.ts` on the unmodified tree → **0 pass / 1 fail / 1 error**: `SyntaxError: Export named 'createServedSetComposer' not found in module '.../src/provider-factory.ts'`                                                                                                                                                                                                                                                                                                  | ok     |
| 2026-12-08 | RED detection proof (fixtures first, §3)         | scratch `/tmp/nan65shim-aPhr` (archive of HEAD + `createServedSetComposer` aliased to the pre-change chain) → **18 pass / 5 fail**: the two resolution cases (16/16 instead of 1/1), exact-array identity, empty-set identity and cross-read value stability fail; every equivalence case passes — the corpus measures the property, not the export name                                                                                                                                                              | ok     |
| 2026-12-08 | O1, O2, O3, O4, O7                               | `bun test test/issue-65-served-set-pipeline.test.ts` → **24 pass / 0 fail / 63 expect**: resolution 1/1 and 2/2 for a 16-model set (legacy 16/16), identity `compose(base) === base` with per-element identity plus stale-set non-identity, equivalence against `legacyCompose` for 5 entry kinds × gate/kill-switch/live-caps variants, precedence with the strip last, empty-set/drop/image edges                                                                                                                   | ok     |
| 2026-12-08 | O5                                               | same run, flip group: `setLiveCapabilities` changes the served `contextWindow`/`maxTokens` on the next read and `resetLiveCapabilities` restores the catalog value; `rg -c "withLiveCaps\|applyLiveCapabilities" src/provider-factory.ts` → no output, exit 1 (caps stay inside the overlay stage, no fourth wrapper)                                                                                                                                                                                                 | ok     |
| 2026-12-08 | O6                                               | `bun test test/issue-58-mid-convo-system.test.ts test/attribution.test.ts test/issue-19-stale-catalog-overlay.test.ts` → **55 pass / 0 fail / 380 expect**; `bun test test/live-model-capabilities.test.ts` → **15 pass / 0 fail / 37 expect**; the flip group proves unset→`0`→`1` and gate on→off→on both ways                                                                                                                                                                                                      | ok     |
| 2026-12-08 | O7 (guard)                                       | `rg -n "if \(!all\) return \[\]" src/provider-factory.ts` → line 229 (the absent-`getAllModels` guard kept verbatim)                                                                                                                                                                                                                                                                                                                                                                                                  | ok     |
| 2026-12-08 | O8                                               | `bun test` → **720 pass / 0 fail / 3934 expect / 52 files** (696 before, +24); `bun run typecheck` → exit 0; `git status --porcelain -- test/` lists only `?? test/issue-65-served-set-pipeline.test.ts` and `git diff --name-only origin/main -- test/` prints nothing (no existing test file touched)                                                                                                                                                                                                               | ok     |
| 2026-12-08 | differential (§6)                                | one script driving the real provider on the base archive and on this tree — gate on/off × `NAN_MIDCONVO_SYSTEM` unset/`0`/`1` × (fresh, stale store with 4 entry kinds, stale + live caps, gate off after restore) → 16 JSON emissions, `diff` exit 0 (byte-identical; no unasked stdout/stderr/exit difference)                                                                                                                                                                                                      | ok     |
| 2026-12-08 | O9                                               | `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git diff --name-only origin/main` → `AGENTS.md`, `src/fetch-models.ts`, `src/provider-factory.ts` only (no `package.json`, `CHANGELOG.md`, `README*.md`)                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-08 | O10                                              | `AGENTS.md` read-path bullet added (issue #65), `docs/LOGS.md` session entry, this unit's Evidence/Log and obligation statuses                                                                                                                                                                                                                                                                                                                                                                                        | ok     |
| 2026-12-08 | correction batch, O11                            | `rg -n "imageModels\);[[:space:]]+const midConvoSink" src/provider-factory.ts` → no match (exit 1); the jammed line is split back into two statements                                                                                                                                                                                                                                                                                                                                                                 | ok     |
| 2026-12-08 | correction batch, O12 (RED → GREEN + base proof) | corpus `test/issue-65-cross-provider-caps.test.ts` on head before the fix → **0 pass / 1 fail** (`Expected: 300000, Received: 1048576`); after the fix → **1 pass / 0 fail / 5 expect**; same file on a `git archive ccc0793` scratch copy → **1 pass** (the expectation is the base behaviour, not an invention); full `bun test` → **721 pass / 0 fail / 3939 expect / 53 files**; `bun run typecheck` → exit 0                                                                                                     | ok     |
| 2026-12-08 | correction batch, O12 differential               | base-vs-head lifecycle probe (13 scenarios, including the new A9 "refresh failure while endpoint caps exist") → `diff` exit 0, byte-identical content; B1 now serves `glm5.3` 300,000/111,000 on head = base; A9 serves the snapshot on both (no baked-caps leak); META differs only by the by-design S10 identity flag                                                                                                                                                                                               | ok     |
| 2026-12-08 | correction batch, O13                            | `rg -c "applyOverlay.*policy.*applyMidConvoSystemSetting" docs/fix/issue-65-served-set-pipeline/planning-evidence.md` → `1` (the pre-correction text matched 0)                                                                                                                                                                                                                                                                                                                                                       | ok     |
| 2026-12-08 | O14 (S18 restated intent, fresh session)         | state re-checked at `b419125` before touching anything: unit suite **25 pass / 0 fail / 68 expect** (both `issue-65` files), `bun test` → **767 pass / 0 fail / 4401 expect / 57 files**, `bun run typecheck` → exit 0, C6/C8 no match, O7 guard at line 229, C10 `1`, version `1.8.3`. The single open row was the release record: `rg -c '\[#65\]' CHANGELOG.md` → **0** before, while #63/#64/#66/#77 all carry a `[1.8.3]` bullet                                                                                 | ok     |
| 2026-12-08 | O14                                              | `awk '/^## \[1\.8\.3\]/,/^## \[1\.8\.2\]/' CHANGELOG.md \| rg -c '\[#65\]'` → `1`; `rg -c '\[#65\]' CHANGELOG.md` → `1` (the only mention sits inside the section); `bun -e 'console.log(require("./package.json").version)'` → `1.8.3`; `git status --porcelain -- package.json README.md README.es.md` → no output; `bun test` → **767 pass / 0 fail / 4401 expect / 57 files**; `bun run typecheck` → exit 0 (docs-only change, no `src/`/`test/` byte moved, so the §6 differential stands on the untouched code) | ok     |

## Log

- 2026-12-08 — Intent resolved from state: no unit dir, issue #65 `Status: proposal` with an unmet precondition (PR #62 open) → `mismatch` reported before any action; owner merged #62 (`ccc0793`) and instructed no version bump, plus one new issue for #62's incomplete parts (filed as #73).
- 2026-12-08 — P0: ledgers cut (`SPEC.md`, `planning-evidence.md`, `planning-obligations.md`, `decisions.md` with the path-protection records) before the first line of code.
- 2026-12-08 — P1: RED corpus written first (`test/issue-65-served-set-pipeline.test.ts`, 24 cases) and validated twice — missing export on the unmodified tree, then 5 real failures against a scratch tree where the new name was aliased to the pre-change chain.
- 2026-12-08 — P2: `src/fetch-models.ts` gains the catalog-built marker + live-caps generation (D-65-02) and `applyOverlay` serves a current marked entry untouched; `src/provider-factory.ts` gains `createServedSetComposer` (one resolution per read, one pass per set, identity when nothing changes, D-65-01/03).
- 2026-12-08 — P3: `withStaleCatalogOverlay` installs the composer for both read paths; the image baseline array is built once and shared with the overlay map (D-65-04), which is what makes the real wiring identity-stable.
- 2026-12-08 — P4: `AGENTS.md` read-path bullet, `docs/LOGS.md` entry, differential against the base archive, both gates in the foreground, every obligation flipped to `verified`.

- 2026-12-08 — Handoff: branch `perf/65-served-set-pipeline` pushed and PR **#74** opened against `main` (title: "perf(models): one pass per served set — hoist kill-switch/attribution/live-caps out of the per-model loop (#65)"). `mergeable: MERGEABLE`. The repository ships no `pull_request` workflow (only a manual `workflow_dispatch` publish plus two weekly checks), so GitHub reports no checks on the PR by design; the gate evidence is the local foreground run recorded above.
- 2026-12-08 — Correction batch cut (S1, post-EXTERNAL-VERIFY): ledgers O11–O13 / PE-011–PE-013 / C8–C10 frozen `planned` before code; triage verdict — all three advisories deserve fixing (A1 formatting, A2 base-parity for the cross-provider caps window, A3 PE-005 order).
- 2026-12-08 — Correction batch applied: RED corpus first (head 0 pass / base 1 pass), then A2 fixed by baking current live caps into `baselineModels` inside `src/fetch-models.ts` (re-marking the capped copy — `catalogBuilt` is identity-keyed; `provider-factory.ts` stays free of `applyLiveCapabilities` so O5/C6 holds), A1 by splitting `src/provider-factory.ts:373`, A3 by correcting PE-005's order. Full gates green (721 pass / 0 fail / 3939 expect / 53 files; typecheck exit 0); base-vs-head differential byte-identical over 13 scenarios incl. the new failed-refresh case; O11–O13 flipped `verified`. Loop check: nothing else broke — the batch ends here.
- 2026-12-08 — Intent re-resolved from state (fresh session; S1 restated with the release constraint as S18): the code is applied and merged (`f3b2d48`, PR #74 `MERGED`), `package.json` already reads `1.8.3` with npm `latest` at `1.8.2` (in-flight, not published), and O1–O13 all re-validate green at `b419125`. The one incomplete row was the release record: `CHANGELOG.md` carried a `[1.8.3]` bullet for #63/#64/#66/#77 and none for this issue. C7's "no `CHANGELOG.md` in the diff" clause was the reason it stayed out; S18 supersedes that clause (recorded in the SPEC, same pattern as S15 superseding S13), so the row belongs in the release, not in a second unit.
- 2026-12-08 — O14 applied: `CHANGELOG.md` `[1.8.3] → ### Changed` now opens with this issue's bullet (composer, one resolution per read, single pass, precedence with the strip last, identity via the generation-tagged marker, behaviour-identical, the two pinning test files). `package.json`, `README.md` and `README.es.md` untouched — no version bump; the publish workflow is manual `workflow_dispatch`, so a docs commit cannot ship anything. Gates: `bun test` → 767 pass / 0 fail / 4401 expect / 57 files; `bun run typecheck` → exit 0; O14's validator prints `1` section match and `1` file-wide match. No `src/` or `test/` byte moved, so the earlier differential still describes head.
- 2026-12-09 — Closure: the owner asked for a PR for the release-record commit, but `64861d0` was already the tip of `origin/main` (pushed at 00:00:47Z by something outside this session — no push was issued here, and the repo carries no auto-push hook), so a branch had zero commits over `main` and the PR was impossible without fabricating a diff. Recorded as `mismatch`, asked once, owner answered "Close with comment and commit": issue #65 (still OPEN — PR #74's Spanish "Cierra #65" does not trigger GitHub's English auto-close keywords) closed with the delivered-comment, and the event logged in `docs/LOGS.md`. No source, test or ledger row changed by the closure.
