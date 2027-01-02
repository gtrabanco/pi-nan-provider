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
>
> **Re-scoped 2027-01-02 (owner, S1bis/S4, D-148-8):** the wave's floor is
> the migration — pin 1.12.3 with zero deprecated-alias consumption, the
> package catalog-only, every capability gap the migration exposes reported
> upstream at gtrabanco/pi-provider-core (#58). The docs-only verdict below
> (S1/S2, P1) stays quoted as history.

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

**S1bis — Re-scope (owner 2027-01-02, supersedes S1/S2's pin verdict as the wave's current truth): migrate the pin to 1.12.3 with zero deprecated-alias consumption, and report to the core what is missing.**

> "Me da igual que el alias no caduque, hay que actualizar, la idea era eliminarlo pero en la implementación decidió dejarlo pi-provider-core, ha sido un error. La migración es la única vía y hay que reportar aquellas funcionalidades que falten en el core. Relanza la nueva implementación usando unit-lane y usa relay legs para aplicar la migración." (owner, 2027-01-02, chat). The core's decision to keep the vendor-named aliases as identity-true deprecated exports is re-read as an error by the owner; this unit's floor is `src/` binding zero deprecated core aliases while pinned to 1.12.3, the package staying catalog-only, and every capability gap the migration exposes reported upstream at gtrabanco/pi-provider-core.

**S4 — Own the re-scope's carrier record: the executed migration write-up, the core-gap report, and the PR boundary.**

The migration itself landed on branch `fix/148-pi-provider-core-1-12-3-remigration` (pin `package.json` → 1.12.3; canonical names in `src/fetch-models.ts`, `src/images.ts`, `src/provider-factory.ts`, `src/index.ts`, `src/feedback-command.ts`; seven test files migrated; regression guard `test/issue-148-no-deprecated-core-aliases.test.ts`; decisions D-148-8; gate green: bun test 1154/0 at 84 files ≈ 4.3 s, typecheck 132 clean, fmt clean). PR #150 opened with Closes #148. The lane owns: the unit doc's Log re-cut (the migration's E rows), the core-gap issue at `gtrabanco/pi-provider-core` (deprecated-alias retirement + the pairing generator recommendation), and the relay legs that take the close-out to the merged PR.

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
    requires the bump, so no `src/` line moves. **Superseded 2027-01-02 by the
    owner re-scope (S1bis, D-148-8):** the migration is the only route, so the
    carrier set now includes `src/`, `test/` and the changeset (P2's receipt).
- The core-side surfaces this wave names (the `./pi` clean-install entry, the
  `CoreProfile.packageVersion` field, the profile-config canonical names) own
  their consumers on `pi-provider-core`, not here: this repo imports the
  core's root barrel only, has zero `pi-provider-core/pi` imports, and no
  consumer of `CoreProfile.packageVersion`, `registerHostPackages` or the
  profile-config file (`rg` census in the Log's E-run).
- The dependency pin (D-148-2, `dependencies.pi-provider-core` stays
  `1.12.2`) is the one repo-state decision this wave carries — **superseded
  2027-01-02 by D-148-8**: the pin moved to `1.12.3` and the consumed
  deprecated aliases migrated to their canonical twins (P2); the fix index
  row for #148 is the one index write; `docs/units.md` regenerates on
  `runner docs-generate` after the unit closes.

## Non-goals

- No `src/`, `test/` or shipped-`scripts/` change unless a measured consumed
  surface names real executable drift (measured: 456 → 469 exports, 13 live
  additions, zero removals, every consumed legacy name still exported and
  identity-true to its canonical twin — nothing this repo imports requires
  the bump). **Superseded 2027-01-02 by the owner re-scope (S1bis, D-148-8):**
  the migration to the canonical twins is the route, and the package stays
  catalog-only — nothing is implemented here that belongs on the core (the
  gap report is gtrabanco/pi-provider-core#58).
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
  #143 floor: no red, wall budget intact, coverage floor intact). Under the
  re-scope (S1bis) the migration moved `src/`, `test/` and the changeset, so
  the gate also proves the migration: the `#148` guard,
  `test/issue-148-no-deprecated-core-aliases.test.ts`, is in the suite.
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
- P3 — the re-scope's carrier record: the unit doc's Log re-cut for the
  migration (S1bis/S4), the core-gap issue filed at
  `gtrabanco/pi-provider-core` (deprecated-alias retirement surface this
  package consumed + the pairing-generator recommendation), and the relay
  legs that carry the fresh-context coherence review and the PR #150 receipt
  boundary (Closes #148).
  (validator: the core-gap issue url recorded in `## References`; `bun test`
  exit 0; `runner relay check 148-pi-provider-core-1-12-3` exit 0 · verdict PASS)
  (Implements: S1bis, S4)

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
  #147 CLOSED with its md5 measurement (E9); #148 commented and CLOSED (E10);
  no AI stamp in code or commit authorship; no changeset fragment — the
  released surface did not change.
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
head: b54001225bcd250f72eb6c952634e7f34d9a569c
base: 1ae19d0
material: 0
report_notes: 1 (N1 — superseded pre-spec claims quoted as history; intended record shape)
budget: relay final-review (3 total)
receipt: current at b54001225bcd250f72eb6c952634e7f34d9a569c · pr https://github.com/gtrabanco/pi-nan-provider/pull/149
```

- **R2** — 2027-01-02, the receipt boundary at the PR head: the first receipt
  named `7780b60`; the follow-up commit `b540012` (evidence rows renumbered
  E9/E10, no substantive change) left it stale, so a fresh receipt for
  `b540012` was emitted through `review-receipt emit --pr 149 --scope-base
origin/main` (which derives the affecting-path manifest) and verified:
  `status: current`, `reason: receipt current at
b54001225bcd250f72eb6c952634e7f34d9a569c`.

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
| O3            | S3, PE-003 | #147 closes as the byte-identical duplicate with the measurement in the comment                                                 | P2    | the duplicate close | lane session         | the close-check + the measured md5 in the dated comment                                         | E7, E8            | verified |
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

## Review

- **R2** — 2027-01-02, the leg-2 fresh-context coherence review of the
  re-scoped result (attempt 1 of 3 at this result; R1 at the pre-re-scope head
  `42a778b` reviewed a result the migration replaced, so it stands as history
  and does not count against this budget). Reviewing context wrote none of the
  diff: the migration is P2/`b16d5a3`, the P3 record is leg 1/`0518e23`.
  Verdict: **REVIEW-PASS — 0 material blockers / 2 report-notes**.
- **Independently re-measured at `0518e23`:** `npm pack` 1.12.2 + 1.12.3 side
  by side (`diff -rq` 59 entries), barrel `Object.keys` census **456 → 469**
  (13 added, 0 removed: `OPENAI_COMPAT_API`, `PROFILE_CONFIG_FILE`,
  `createOpenAICompatibleProvider`, `fetchOpenAICompatibleModels`,
  `isGenericBadRequest`, `loadProfileConfig`, `parseCliVersion`,
  `parseProfileConfig`, `registerProfileAutoRouter`,
  `registerQdiv0AutoRouter`, `resolveProviderImageSize`,
  `validateProviderImageSize`, `withProfilePlatformFeatures`); the installed
  core's 18 `@deprecated` markers across nine `dist/core/*.d.ts`, 0 in
  `dist/index.d.ts`; all twelve alias/canonical pairs identity-true (`===`) at
  runtime, each canonical member defined.
- **S1bis/S4 satisfied, checked from the tree rather than from the record:**
  pin `package.json` `1.12.3` and `node_modules/pi-provider-core` `1.12.3`; a
  full extraction over `src/` against the 17 deprecated alias names in the
  guard's own `DEPRECATED_NAMES` returns **zero core-module bindings** (the
  `rg` hits are this package's own helpers — `src/gpu/cli.ts:128` local regex
  parser, `src/provider-factory.ts:113` composition wrapper, and the
  `resolveProviderApiKeyFromRegistry as resolveNanApiKeyFromRegistry` local
  aliases, which bind the canonical name); the guard
  `test/issue-148-no-deprecated-core-aliases.test.ts` passes standalone (1
  pass / 1 expect); 133 runtime-bound core names resolve on the installed
  barrel and 0 are missing.
- **Gates re-run at this head:** `bun test` **1,154 pass / 0 fail / 8,958
  expect / 84 files / 4.96 s wall** (≤ 5 s budget intact); `bun run typecheck`
  exit 0 (`bun check --incremental`, 132 files); `bun run fmt --check` clean
  (349 files); `unit-doc validate` `{"ok":true,"violations":[]}`; `relay
check` PASS.
- **Record coherence:** the changeset fragment parses through `bun run release
--dry-run` (6 fragments, `v1.11.0 -> v1.11.1`, the #148 `fix` row listed,
  nothing written); `package.json` version untouched at `1.11.0`; no AI stamp
  in code, docs or commit authorship; the diff touches 20 paths (5 `src/`, 7
  `test/` incl. the new guard, `package.json` + `bun.lock`, `.changesets/`,
  the unit doc + decisions, `docs/fix/README.md`, the passive record, the
  pre-spec) — every path inside the unit's declared carrier set; the P3
  upstream report is real (gtrabanco/pi-provider-core#58, OPEN, its body
  carrying the 18-alias census and the three asks); #147 is CLOSED, #148
  stays OPEN by construction (it closes on the PR merge via `Closes #148`).
- **N1 (report-note, non-blocking, record):** the P2/P3 log rows name the
  migration's deprecation set as "ten deprecated aliases" while enumerating
  twelve consumed names/aliases (E9's census is 18 total on the core). The
  landed fact — zero deprecated bindings — is measured and correct; only the
  prose count in two narrative rows is loose. Disposition: keep-as-is this
  unit (the findings-only lane does not edit narrative rows, and no gate reads
  that count).
- **N2 (report-note, non-blocking, record):** `docs/features/138-…/SPEC.md`
  and its `decisions.md` still name the pre-migration export
  `nanFetchNanCompatibleModels`, which this unit renamed to
  `nanFetchOpenAICompatibleModels` (`src/fetch-models.ts:322`; the module is
  imported directly and is not re-exported from `src/index.ts`, and no README
  names it). Historical unit docs are not retro-edited; recorded so the next
  reader is not misled.
- **Obligations:** O3/O4 were the P2-era rows whose evidence ids were renamed
  when the log was re-cut; both closes exist (E7/E8 for #147, E6 for the
  passive record) and the rows now cite them. `relay obligations` → **PASS
  (4 verified / 0 open)**.

```text
review-verdict@1
result: REVIEW-PASS
attempts_used: 1 of 3
head: 0518e233ee3ba23224ad0234d4d7ff01db29c789
base: 1ae19d019735f5d1802e6c3ae3ba5b3d1cafc9de
material: 0
report_notes: 2 (N1 — log prose "ten" vs twelve enumerated migrated aliases, record only, keep-as-is; N2 — docs/features/138 still names the pre-rename nanFetchNanCompatibleModels, historical unit doc, keep-as-is)
budget: relay final-review (3 total)
receipt: pending at the PR head (posted after this commit)
```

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
  `src/` edit). Historical record — **superseded 2027-01-02** by the owner
  re-scope (S1bis): the aliases stay on the core's surface and the pin module
  1.12.3 no longer says anything new, so the consume base moves to the
  canonical twins (P2 below) instead of reading the "no consumed symbol
  requires it" verdict as a stopping rule.
- **P2** — 2027-01-02, the re-scope migration (S1bis/S4, owner request; executed on
  branch `fix/148-pi-provider-core-1-12-3-remigration` @ `b16d5a3`, PR #150):
  pin `package.json` 1.12.2 → 1.12.3; all ten deprecated aliases this package
  consumed migrated to their canonical twins (`OpenAICompatibleProviderOptions`,
  `OPENAI_COMPAT_API`, `fetchOpenAICompatibleModels`, `OpenAIChatApi`,
  `resolveProviderImageSize`/`validateProviderImageSize`,
  `CreateProviderImagesApiOptions`, `isGenericBadRequest`,
  `parseProfileConfig`/`loadProfileConfig`, `PROFILE_CONFIG_FILE`, and the
  `src/index.ts` re-export of `createOpenAICompatibleProvider`); repo-local
  same-name helpers kept (`parseNanCliVersion` at `src/gpu/cli.ts`, the
  `createNanCompatibleProvider` composition wrapper at
  `src/provider-factory.ts`) — this package's own code, never core imports.
  Gate: `bun test` 1154 pass / 0 fail (84 files, ≈4.3 s) · `bun run typecheck`
  exit 0 (132 files) · `bun run fmt` clean. Changeset
  `2027-01-02-fix-ec7be23b.md` (fix) pending for the next release wave.
  Next: P3 (the core-gap report + the coherence-review leg + the PR #150
  receipt boundary).
- **E9** — 2027-01-02, the deprecated-alias census on the installed
  `pi-provider-core@1.12.3` (`node_modules/pi-provider-core/dist/core/*.d.ts`
  after `bun install`): `rg -c "@deprecated"` → 18 markers across nine
  declarations, every one an identity-true alias of a canonical twin
  (`parseNanCliVersion`→`parseCliVersion`, `isGenericNanBadRequest`→
  `isGenericBadRequest`, `validateNanImageSize`/`resolveNanImageSize`→
  `validateProviderImageSize`/`resolveProviderImageSize`,
  `CreateNanImagesApiOptions`→`CreateProviderImagesApiOptions`,
  `Qdiv0ParanoidMode`→`GatewayParanoidMode`,
  `withQdiv0PlatformFeatures`→`withProfilePlatformFeatures`,
  `NanCompatibleProviderOptions`→`OpenAICompatibleProviderOptions`,
  `createNanCompatibleProvider`→`createOpenAICompatibleProvider`,
  `registerQdiv0AutoRouter`→`registerProfileAutoRouter`,
  `QDIV0_CONFIG_FILE`→`configFileName` (same `configFileName()` value),
  `Qdiv0Config`→`ProfileConfig`, `parseQdiv0Config`→`parseProfileConfig`,
  `loadQdiv0Config`→`loadProfileConfig`, `NAN_COMPAT_API`→`OPENAI_COMPAT_API`,
  `NanChatApi`→`OpenAIChatApi`, `fetchNanCompatibleModels`→
  `fetchOpenAICompatibleModels`, `resolveNanApiKey`→`resolveProviderApiKey`).
  `dist/index.d.ts` carries 0 deprecated markers (the root barrel re-exports
  the core's set).
- **E10** — 2027-01-02, the repo's consumption side after the migration
  (`b16d5a3`): `rg -n "NAN_COMPAT_API|createNanCompatibleProvider|
fetchNanCompatibleModels|resolveNanImageSize|validateNanImageSize|
isGenericNanBadRequest|registerQdiv0AutoRouter|withQdiv0PlatformFeatures|
parseNanCliVersion" src/` → only `src/index.ts:38/68` (this package's own
  composition wrapper, a local module import), `src/gpu/cli.ts:128/330` (the
  local regex parser) and `src/provider-factory.ts:29/113` (the wrapper's own
  definition/doc) — zero bindings from `pi-provider-core` itself. The guard
  `test/issue-148-no-deprecated-core-aliases.test.ts` pins that set: it scans
  every `src/**.ts` core-module binding and fails on any of the 17 names, and
  it passes at the branch head. `package.json` `pi-provider-core` → `1.12.3`
  and `node_modules/pi-provider-core/package.json` `version` → `1.12.3`.
- **P3** — 2027-01-02, the core-gap report (S1bis/S4): filed
  **gtrabanco/pi-provider-core#58** — “1.12.3 deprecated vendor-named alias
  surface: dated removal plan + a single pairing producer (18 identity-true
  aliases, no expiry)” (`enhancement`, the issue's own measure table = E9).
  The three asks: (1) a dated removal plan (or a frozen-forever decision) for
  the 18 `@deprecated` aliases, since a consumer cannot price a pin bump while
  the expiry is worded per-consumed-symbol; (2) derive the alias set from one
  `profileToLegacyAlias()` producer so the pairing is machine-readable and a
  guard can import the table instead of hard-coding 18 names; (3) confirm the
  12 canonical names this package now consumes are the intended stable
  contract (`registerProfileAutoRouter` rides pi's ExtensionAPI and the 1.12.3
  soft loader already resolves it — no capability gap known).

## Next

Complete. P1 landed (E1–E6); P2 landed (the re-scope migration on branch
`fix/148-pi-provider-core-1-12-3-remigration` @ `b16d5a3`, PR
https://github.com/gtrabanco/pi-nan-provider/pull/150, Closes #148, D-148-8);
P3 landed in leg 1 (`0518e23`: the core-gap issue
gtrabanco/pi-provider-core#58, the migration's E/P rows, the re-scope
supersede notes); leg 2 closed the record: **R2** fresh-context coherence
review REVIEW-PASS (0 material / 2 report-notes), obligations O3/O4 pointed at
their real evidence rows (`relay obligations` PASS, 4 verified / 0 open), and
the PR #150 receipt boundary — `review-change:pass` receipt current at
`ce2a0ffc062fa895a0b8af0dc29d658145ebc73b`.

Remaining: nothing on the relay side. PR #150 awaits the human merge (it
carries `Closes #148`); the 13 canonical names the guest core added in 1.12.3
stay recorded adoption surface for the next core-touching unit, and the 18
deprecated aliases' disposal rides the upstream report #58.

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
- Core gap (P3, upstream): https://github.com/gtrabanco/pi-provider-core/issues/58
  — the 18 deprecated vendor-named aliases (dated removal plan + one
  `profileToLegacyAlias()` producer) and the 12 canonical names this package
  now consumes (measured 2027-01-02, E9/E10).
- **PR:** https://github.com/gtrabanco/pi-nan-provider/pull/150 (Closes #148) —
  receipt current at `ce2a0ffc062fa895a0b8af0dc29d658145ebc73b`.
