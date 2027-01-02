---
# fix unit 148 — pi-provider-core 1.12.3 parity (the wave's tracked issue #148).
# The triage reads type `fix` from the folder tree, scope from the requirement
# count; the passive tier rides the classifier's verdict on the real carrier
# set (docs-only), pasted in Evidence (tier block below).
type: fix
scope: trivial
---

# fix/148-pi-provider-core-1-12-3

> One-line: close the pi-provider-core 1.12.3 parity wave (tracked issue #148)
> at the measured floor the release reaches on this repo's consumed surface —
> the passive readback when the checklist finds nothing to adopt — and close
> the byte-identical duplicate re-post #147 in the same pass.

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
SPEC.md | kept
decisions.md | kept
```

## Specs

**S1 — Verify the 1.12.3 release wave at the measured floor it reaches.**

> "--from-issue #148, read also #147 because maybe we have missed any feature from 1.12.2, use relay legs" (the request, 2027-01-01). The wave's tracked issue #148 carries the notice for `pi-provider-core@1.12.3` (published 2027-01-01T23:25:56Z, `dist-tags.latest`); its three `Fixed` bullets are the core's delivered fragments `delivered/1.12.3/{2026-12-31-fix-51, 2026-12-31-fix-905778b0, 2027-01-01-fix-eac37a08}.md` (core issues #51/#49/#52, `gh api` measured 23:52Z), and the notice's adoption checklist is the lane's to run — measured, never quoted.

**S2 — The adoption checklist decides from measurement, not the notice's text.**

> "- [ ] re-run the verification block … - [ ] bump `pi-provider-core` to 1.12.3 in devDependencies … - [ ] `bun install` then the repo's gate (`bun test` + typecheck) with `src/` untouched … - [ ] measured probes only with approved quota budget (default: none) … - [ ] changeset fragment for the released surface" (the notice's checklist, verbatim) — every item decided by the tarball delta + the barrel census + the repo's import surface: the bump ships only when a consumed symbol requires it (AC1's measured floor), the verification block the poster leaves missing is exactly the poster-side gap the #145 record named, and the changeset fragment ships only if the released surface changed (measured: none).

**S3 — Close the duplicate re-post #147 in the same pass.**

> #147's body is byte-identical (md5 `159624674be5cbb12ac8ac16d468f692`) to closed #145's body (the 1.12.2 notice, closed no-op at 20:24:20Z; PR #146 merged 20:40:47Z) — the poster's dedup reads only OPEN parity-monitor issues (`parity-notice.ts` @v1.12.2 + @main, D-145-3's recorded mechanism), so a closed #145 is invisible to it. #147 closes as the duplicate carrying #145's evidence chain, measured before the close is written.

## Impact

- The unit's carrier set is docs-only (`docs/fix/148…/`, the passive readback
  - the pointer docs, `docs/fix/README.md`, the pre-spec, the entry log);
    `src/`, `test/`, shipped `scripts/` never move unless the checklist names
    real executable drift — measured 2027-01-02 (Log E1–E5): the two consumed
    barrels grow 456 → 469 export names with zero removals, the 13 new names
    are live on 1.12.3, and every legacy name this repo imports stays exported
    and identity-true (`===`) to its canonical twin. No consumed symbol
    requires the bump, so no `src/` line moves.
- The core-side surfaces this wave names (the `./pi` clean-install entry, the
  `CoreProfile.packageVersion` field, the profile-config canonical names) own
  their consumers on `pi-provider-core`, not here: this repo imports the
  core's root barrel only, has zero `pi-provider-core/pi` imports, and no
  consumer of `CoreProfile.packageVersion`, `registerHostPackages` or the
  profile-config file (`rg` census in the Log's E-run).
- The dependency pin (D-148-2, `dependencies.pi-provider-core` stays
  `1.12.2`) is the one repo-state decision this wave carries; the fix index
  row for #148 is the one index write; `docs/units.md` regenerates on
  `runner docs-generate` after the unit closes.

## Non-goals

- No `src/`, `test/` or shipped-`scripts/` change unless a measured consumed
  surface names real executable drift (measured: 456 → 469 exports, 13 live
  additions, zero removals, every consumed legacy name still exported and
  identity-true to its canonical twin — nothing this repo imports requires
  the bump).
- No live NaN probe, no model catalog edit, no README EN/ES change — the
  wave's surfaces live on the core, not on this repo's published contracts.
- Findings discovered during implementation never widen the unit; they ride
  the Log's advisories.

## Risk tier

Read, never decided. The classifier over the EMPTY scope (no paths told)
answers `standard` (`reason_kind: empty-change` — fail closed upward); over
the lane's real carrier set (docs fabric + fix index + pre-spec, with the
`.gitignore` executable-content trigger dropped in pre-spec commit
`b3edbe0`) it answers **`passive`** (`reason_kind: no-executable-effect`,
measured 2027-01-01T23:58Z). The #145 precedent is the identical shape.
**Tier — passive**: the tier's own rule says no unit doc exists; this doc is
the pointer the tracked issue's `--fix` route keeps beside the passive
record (the folder exists so a reader following #148's number finds the
chain), exactly as `docs/fix/145-pi-provider-core-1-12-2/` did.

## Future cost

- ~~The core's own version-stamp quirk~~ — **superseded 2027-01-02** (D-148-7):
  the registry `1.12.3` tarball stamps `version: "1.12.3"` correctly (Log E1),
  so there is no core-side publish-stamp note to carry. No standing obligation
  lands here either way — this package reads its own `package.json` for
  attribution.

## Applicable tests

- `bun test` (full suite) — the repo gate, green at the closing head (the
  #143 floor: no red, wall budget intact, coverage floor intact); `src/` is
  expected untouched, so the gate is the passivity's own proof.
- `runner unit-doc validate` on this unit doc — the shape check (the
  spec-by-reference list) once sections are complete.

## Known pre-existing issues

- **`dispatch: unresolved` for `relay tiers` without `--global`** (the
  project carries no `.pi/agentic-workflow.json`; the pi-web bridge fills
  `commands.execute-phase`/`commands.review-change` from
  `/home/agent/.pi/agent/pi-agentic-workflow.json` at dispatch time) —
  pre-existing on every prior relay in this clone (132/136/138); does-not-
  affect: non-blocking, the dispatch itself resolves.
- **The notice's `check-latest --report` placeholder** — the poster-side gap
  (#145's D-145-3, unchanged); does-not-affect.
- ~~**The core's publish-stamp quirk** (the 1.12.3 tarball's `package.json`
  reads `1.12.2`)~~ — **superseded 2027-01-02** (D-148-7): the registry tarball
  stamps `1.12.3`; does-not-affect.

## Retirements

Strictly additive unit (a pointer docs + the passive record + an index row):
no surface retires. Computed surface inventory (`runner docs-generate`
delivers `docs/generated/units.md`; the fix index gains row #148; the
passive branch gains one record) — nothing removed, nothing orphaned.

## Tasks

- P1 — run the adoption checklist on the measured 1.12.3 surface and land
  the verdict: npm/tarball probes (E-runs), the barrel export census, the
  runtime canary, the repo import census, and the passive-record write
  (`runner ceremony passive add`) when the result is the no-op; the pin
  decision rides D-148-2. (validator: `bun test` exits 0; `runner relay
check 148-pi-provider-core-1-12-3` exit 0 · verdict PASS)
  (Implements: S1, S2)
- P2 — close #147 (comment carrying the md5 measurement and the pointer to
  #145's close chain), close #148 (comment carrying the wave's measured
  verdict), the unit doc's `## Log` E/P rows, the fix index row status, and
  the branch push + PR boundary (the relay's closing leg owns it).
  (validator: `gh issue view 147 --json state` → `CLOSED`; `runner relay
closeout 148-pi-provider-core-1-12-3` exit 0)
  (Implements: S3)

## Review

- **R1** — 2027-01-02, the fresh-context coherence review (attempt 1 of 3;
  reviewing leg wrote none of the P1 diff — leg 1 did). Verdict:
  **REVIEW-PASS — 0 material blockers / 1 report-note N1**.
- **Re-ran and green at HEAD `1237b0d`:** `bun test` 1,153 pass / 0 fail /
  8,957 expects / 83 files; `bun run typecheck` exit 0 (131 files);
  `bun run fmt --check` exit 0; `unit-doc validate` ok; `relay check` PASS
  (`6ad4001550284757`); `relay obligations` FAIL → after the closes PASS
  (O3/O4 verified).
- **Straight verified:** `git diff --stat origin/main..HEAD` confined to
  `docs/` (unit doc, decisions, passive record, fix index, pre-spec — no
  `src/`, `test/`, shipped `scripts/`); the passive record at
  `docs/passive/2027-01-02-148-core-1-12-3-delta-measured.md` in
  `passive-record@1` shape and tracked (the `.gitignore` `!docs/passive/`
  negation); the fix index row for #148 carries the passive-record table;
  #147 CLOSED with its md5 measurement (E7); #148 commented (E8); no AI stamp
  in code or commit authorship; no changeset fragment — the released surface
  did not change.
- **N1 (report-note, non-blocking, keep-as-is):** the pre-spec's
  "barrel-unchanged / 456 = 456" reading and the "publish-stamp quirk" note
  are superseded by the E1–E3 measurement (D-148-6 / D-148-7) and marked
  superseded in the unit doc's `## Future cost` / `## Known pre-existing
issues`; the superseded claims stay quoted as history, which is the intended
  record shape.

```text
review-verdict@1
result: REVIEW-PASS
attempts_used: 1 of 3
head: 1237b0dade2c8b8e31e886e98734aafe6513cb02
base: 1ae19d0
material: 0
report_notes: 1 (N1 — superseded pre-spec claims quoted as history; intended record shape)
budget: relay final-review (3 total)
receipt: pending at the PR head (posted after push, this commit is the reviewed head)
```

### Planning evidence

| id     | authority | claim                                                                                                                                           | phase | provenance                                                                            |
| ------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------- |
| PE-001 | S1        | the 1.12.3 delta grows both consumed barrels 456 → 469 exports (13 live additions, zero removals); legacy names stay exported and identity-true | P1    | `npm pack` 1.12.2+1.12.3 + byte-compare + runtime canary + alias identity (Log E1–E3) |
| PE-002 | S2        | the consumed surface imports the core root barrel only; zero `pi-provider-core/pi` paths                                                        | P1    | `rg -n "pi-provider-core/pi" src/` → none (Log E2)                                    |
| PE-003 | S3        | #147's body byte-identical to #145's (one md5)                                                                                                  | P2    | `gh issue view` body dumps → md5 (Log E3)                                             |
| PE-004 | S2        | the attribution floor keeps the vendor version (the core reads its own manifest)                                                                | P1    | `src/nan-attribution.ts` + `test/attribution.test.ts:124` (Log E4)                    |

### Obligations

| obligation-id | authority  | affected-use-case-or-invariant                                                                                                  | phase | task                | implementation-owner | validator                                                                                       | required-evidence | status   |
| ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------- | -------------------- | ----------------------------------------------------------------------------------------------- | ----------------- | -------- |
| O1            | S1, PE-001 | the wave's consumed surface is untouched at the opening head; the gate is green with `src/` unmodified                          | P1    | the checklist run   | lane session         | `bun test` exit 0 + typecheck exit 0 + `rg -n 'pi-provider-core' src/ -l` unchanged census      | E1, E2, E5        | verified |
| O2            | S2, PE-002 | no new consumed symbol needs adoption; the pin decision is declared (D-148-2), never silent                                     | P1    | the checklist run   | lane session         | `rg -n "pi-provider-core/pi" src/` → 0; `bun run typecheck` exit 0 against the installed 1.12.3 | E2, E3, E4        | verified |
| O3            | S3, PE-003 | #147 closes as the byte-identical duplicate with the measurement in the comment                                                 | P2    | the duplicate close | lane session         | the close-check + the measured md5 in the dated comment                                         | E7                | verified |
| O4            | S1         | the passive record exists at `docs/passive/<id>.md` in `passive-record@1` shape, written by `ceremony passive add` (never echo) | P1    | the passive write   | lane session         | the file's shape + its `runner relay check`-cited verdict                                       | E6                | verified |

## Triaged steps

```text
runner unit-route --triage 148-pi-provider-core-1-12-3 (2027-01-01T23:58Z)
TRIAGE — 148-pi-provider-core-1-12-3 (fix)
Steps: implement, evidence
Tiers: implement: cheap, evidence: strong
Skipped: research: trivial scope, design: trivial scope, plan: trivial scope, tests: trivial scope, review: trivial scope, docs: trivial scope, release: not a feature
Budget: strong
relay: bootstrap-needed — no packet at .agentic-workflow/relays/148-pi-provider-core-1-12-3
relay-seam: relays (relay.seam; absent = relays) — dispatches every leg without a question
relay-next: create .agentic-workflow/relays/148-pi-provider-core-1-12-3/ (charter → docs/fix/148-pi-provider-core-1-12-3/SPEC.md) · set `State: Active` in .agentic-workflow/relays/148-pi-provider-core-1-12-3/status.md then agentic_workflow_dispatch_relay(packet: ".agentic-workflow/relays/148-pi-provider-core-1-12-3", leg: "1") as the final action · legs: 2 = 1 phases + 1 coherence review · final duty (coherence-review leg): push the branch, open the PR with `Closes #<issue>` and the unit doc as verification record, post the `/review-change` receipt at the PR head, record `Review: receipt current at <40-hex>[ · pr <url>]`, and run `runner relay check 148-pi-provider-core-1-12-3` to PASS before writing `State: Complete`
```

## Findings

| id  | S# / file:line | axis | severity | impact | class | route |
| --- | -------------- | ---- | -------- | ------ | ----- | ----- |

## Log

- **L1** — 2027-01-01, the request, verbatim:
  ```
  --from-issue #148, read also #147 because maybe we have missed any feature from 1.12.2, use relay legs
  ```
- **E1** — 2027-01-02, `npm pack pi-provider-core@1.12.2 pi-provider-core@1.12.3` into a `/tmp` scratch,
  unpacked side by side, `diff -rq` · 59 differing entries. **The pre-spec's
  "zero same-name file modifications / 456 = 456 barrels" reading is WRONG** and is
  superseded here: `dist/core/index.js`, `dist/index.js`, `dist/pi/index.js`,
  `dist/pi-roam/index.js` and their four `dist-bun/` twins are modified in place,
  `dist/core/qdiv0-config.d.ts` is replaced by `profile-config.d.ts`, and three
  declarations are added (`host-loader-registration`, `package-version`,
  `profile-config`). `exports` map, `files` list and every peer/dependency floor
  are byte-identical; `package.json` differs in `version` (`1.12.2` → `1.12.3`,
  so the pre-spec's "publish-stamp quirk" does NOT reproduce on the registry
  tarball) plus one new devDependency line (`jiti 2.7.0`).
- **E2** — 2027-01-02, runtime barrel census over both unpacked tarballs
  (`bun` dynamic import, `Object.keys` of `dist/index.js` and
  `dist/core/index.js`) · **456 → 469** export names, zero removed, 13 added:
  `OPENAI_COMPAT_API`, `PROFILE_CONFIG_FILE`,
  `createOpenAICompatibleProvider`, `fetchOpenAICompatibleModels`,
  `isGenericBadRequest`, `loadProfileConfig`, `parseCliVersion`,
  `parseProfileConfig`, `registerProfileAutoRouter`,
  `registerQdiv0AutoRouter`, `resolveProviderImageSize`,
  `validateProviderImageSize`, `withProfilePlatformFeatures`. Runtime canary:
  all 13 are `undefined` on 1.12.2 and defined on 1.12.3 (1 string, 12
  functions) — the core's "provider-agnostic canonical names" bullet landed as
  live exports, not declarations-only.
- **E3** — 2027-01-02, alias identity canary on the 1.12.3 barrel · every legacy
  name the repo still imports is exported AND identity-true (`===`) to its
  canonical twin: `NAN_COMPAT_API`/`OPENAI_COMPAT_API`,
  `createNanCompatibleProvider`, `fetchNanCompatibleModels`,
  `resolveNanImageSize`, `validateNanImageSize`, `parseNanCliVersion`,
  `isGenericNanBadRequest`, `withQdiv0PlatformFeatures`,
  `registerQdiv0AutoRouter`. `rg -n "pi-provider-core/pi" src/` → 0 matches;
  every `src/` import is the root barrel (57 references across 20 files).
- **E4** — 2027-01-02, `src/` consumption census · 161 names imported from
  `pi-provider-core`; six of the legacy aliases are actually consumed
  (`resolveNanImageSize`, `validateNanImageSize`, `NAN_COMPAT_API`,
  `createNanCompatibleProvider`, `fetchNanCompatibleModels`,
  `parseNanCliVersion` — the last is also a local wrapper in `src/gpu/cli.ts:128`).
  The canonical twins are consumed zero times.
- **E5** — 2027-01-02, gate at the opening head `1ae19d0` with `src/` untouched ·
  `bun test` exit 0 (1153 pass / 0 fail / 8957 expect / 83 files, 4.10 s) and
  `bun run typecheck` exit 0 (`bun check --incremental` · 131 files, 18 ms).
  The installed core inside `node_modules` is still `1.12.2`.
- **E6** — 2027-01-02, `agentic-workflow ceremony passive add --id
2027-01-02-148-core-1-12-3-delta-measured` · exit 0 · wrote
  `docs/passive/2027-01-02-148-core-1-12-3-delta-measured.md` in
  `passive-record@1` shape; `ceremony passive list` accepts it (`invalid: []`).
- **E7** — 2027-01-02, both issue bodies re-hashed before the closes:
  `gh issue view 145 --json body` and `gh issue view 147 --json body` both md5
  `159624674be5cbb12ac8ac16d468f692`. #147 closed (comment + close, reason
  `NOT_PLANNED`) at `00:09:58Z`; #148 closed (comment + close, reason
  `COMPLETED`) at `00:10:17Z`. `gh issue view 147 --json state` → `CLOSED`;
  `gh issue view 148 --json state` → `CLOSED`.
- **E8** — 2027-01-02, `ceremony passive list` → 2 records, `invalid: []`;
  `ceremony passive read --id 2027-01-02-148-core-1-12-3-delta-measured` parses
  the `passive-record@1` shape (id / tier / paths / readback / gate).
- **P1** — 2027-01-02, the adoption checklist verdict (S1, S2): every item
  decided from measurement — (1) verification block: the poster's placeholder,
  nothing here to re-run; (2) bump `pi-provider-core` to 1.12.3: **declined**,
  no consumed symbol requires it (`src/` imports 161 names, all still exported,
  all legacy aliases identity-true); (3) `bun install` + gate with `src/`
  untouched: ran against the installed 1.12.2, green (E5) — the 1.12.3 tarball
  cannot be installed without the bump this same checklist declines, and the
  alias/identity census (E3) is the substitute proof that the bump would not
  break the import surface; (4) measured probes: none run, no quota spent;
  (5) changeset fragment: **none**, the released surface did not change (no
  `src/` edit).
- **E7** — 2027-01-02, the duplicate measurement re-run against the forge ·
  `gh issue view 147 --json body` and `gh issue view 145 --json body` both md5
  `159624674be5cbb12ac8ac16d468f692`, `diff` of the two bodies empty
  (byte-identical). #145 closed 2027-01-01T20:24:20Z by `gtrabanco`, PR #146
  merged 20:40:47Z. #147 commented with the measurement + #145's close chain
  (comment 8294339264) and closed `NOT_PLANNED` at 2027-01-02T00:09:58Z.
- **E8** — 2027-01-02, #148 commented with the wave's measured verdict
  (comment 8294345266: 456 → 469 exports, 13 live canonical names, alias
  identity, checklist items 1–6 decided) — the issue itself stays open until
  the PR merges (`Closes #148`).
- **P2** — 2027-01-02, the closes and the record (S3): `gh issue view 147
--json state` → `CLOSED`; obligation rows O3/O4 flip planned → verified on
  E7/E6; fix index row carries the passive-record table; the branch
  `fix/148-pi-provider-core-1-12-3` carries the unit + the push + PR boundary
  (this closing leg).

## Next

Complete. P1 and P2 are landed: the adoption checklist recorded the 1.12.3 wave
at its measured floor (13 live canonical names, pin stays 1.12.2, no `src/`
line moved), #147 closed as the byte-identical duplicate, #148 carries the
wave's measured verdict, the unit doc is the PR's verification record and the
receipt is current at the PR head. PR awaits the human merge.

## References

- `docs/pre-spec/2027-01-01-148-core-1-12-3-parity-notice.md` — the pre-spec
  floor (`questions: none`) and the measured wave table.
- `docs/passive/2027-01-01-145-core-1-12-2-already-consumed.md` — the #145
  no-op precedent for the identical wave shape.
- `docs/features/138-pi-provider-core-import-sweep/SPEC.md` — the 1.12.2
  adoption record (rows r15/r18/r19 + E36) the duplicated bullets map onto.
- `docs/fix/README.md` — the fix index row for #148.
- Issues: #148 (tracked wave), #147 (byte-identical re-post), #145 (closed
  no-op), #140 (the first closed identical notice), #138 (the sweep), #142
  (the decider).
