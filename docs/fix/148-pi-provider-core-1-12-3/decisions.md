# 148-pi-provider-core-1-12-3 — decisions (append-only)

- **D-148-1 · 2027-01-01 · the wave's tracked carrier is the `docs/fix/` unit; the tier is read on the path set, never on the issue number.**
  The bare-scope `ceremony tier classify` (empty paths) fails closed upward to
  `standard`; the classifier's verdict on the real carrier set — the docs
  fabric, the fix index and the passive record — is `passive`
  (`reason_kind: no-executable-effect`, measured 23:58Z). The #145 precedent
  carries the identical shape, and the unit doc's `## Risk tier` pastes both.
- **D-148-2 · 2027-01-01 · the `pi-provider-core` dependency pin stays `1.12.2` (the notice's bump bullet is decided, not silently skipped).**
  The measured delta says the 1.12.3 wave's runtime barrels are unchanged
  (456 = 456 export names in both consumed barrels, zero same-name file
  modifications) and the three new `dist/core/*.d.ts` files are
  declaration-only surfaces this repo neither imports nor reads
  (`rg -n "pi-provider-core/pi" src/` → 0; no `CoreProfile.packageVersion`
  consumer; no `registerHostPackages` usage; no profile-config file reader).
  The pin follows AC2's rule: adopted the minute a consumed symbol requires
  it, never preemptively-costed. The next core release that touches the
  consumed surface re-opens the pin decision.
- **D-148-3 · 2027-01-01 · #147 closes as the byte-identical duplicate, not as a new unit.**
  Measured 2027-01-01T23:40Z: `gh issue view 145 --json body` md5
  `159624674be5cbb12ac8ac16d468f692` = `gh issue view 147 --json body` md5
  `159624674be5cbb12ac8ac16d468f692` — byte-for-byte the same body as the
  closed no-op notice #145, at the same `1.12.2` dedup marker. The poster's
  dedup reads only OPEN parity-monitor issues, so a closed #145 is invisible
  to it — the same mechanism D-145-3 recorded. The closer comment carries the
  measurement and points to #145's close chain.
- **D-148-4 · 2027-01-01 · the pause-and-report contract stays on the core's shoulders.**
  The notice's `Fixed` bullets map one-to-one onto the core's own delivered
  fragments (`.changesets/delivered/1.12.3/{2026-12-31-fix-51, 2026-12-31-fix-905778b0,
2027-01-01-fix-eac37a08}.md` = core issues #51/#49/#52, measured via
  `gh api repos/gtrabanco/pi-provider-core/contents/.changesets/delivered/1.12.3`
  23:52Z): the vendor attribution floor stays the vendor seam — the core
  still reads its own manifest's version for the header value, so this
  package's `packageVersion` floor (test/attribution.test.ts:124) continues
  to use `src/nan-attribution.ts`'s vendor value. Nothing in the wave moves
  the header contract.
- **D-148-5 · 2027-01-01 · the banner rows ride the #145 passive-record route with a 2-leg relay, served by `relay.seam: relays`.**
  The triage relayed at `bootstrap-needed` (`legs: 2 = 1 phases + 1 coherence
review`, seam `relays` — the recorded default that dispatches without a
  question). Execute tier resolved `qdiv0/subscription:deepseek/deepseek-v4.1-flash-1214/off`,
  coherence tier `qdiv0/unlimited:z.ai/glm-5.3-flash/high`, resolved from
  `commands.execute-phase` / `commands.review-change` in
  `/home/agent/.pi/agent/pi-agentic-workflow.json`
  (source lines recorded in `relay tiers` output). The bare-runner check
  (`relay tiers` without `--global`) refuses with
  `$.commands.execute-phase: the cheap tier's route is not configured` — the
  project repo carries no `.pi/agentic-workflow.json`; the pi-web bridge is
  what fills the routes at dispatch time. Pre-existing for every prior unit
  (132/136/138 relays recorded the same refusal); non-blocking.
- **D-148-6 · 2027-01-02 · the pre-spec's "barrel-unchanged" reading is superseded by measurement; the wave is NOT a passive no-op.**
  Leg 1 re-packed both versions and measured a 456 → 469 export delta in both
  consumed barrels plus 13 live canonical names where the pre-spec claimed
  declarations-only/`undefined` (unit doc `## Log` E1–E3). The consequence is a
  verdict change, not a scope change: the unit's carrier set stays docs-only
  (nothing in `src/` needs the bump to compile, the aliases are identity-true,
  and the repo's 161 imported names all still resolve), so no `src/`/`test/`
  edit is licensed by AC1. What changes is the baseline the pin decision rests
  on: D-148-2 stays `1.12.2` for capability reasons, not because the tarball
  was inert — the canonical names are adoptable surface this wave should note
  for the next core-touching unit.
- **D-148-7 · 2027-01-02 · the 1.12.3 tarball's publish stamp is correct; the pre-spec's "version-stamp quirk" does not reproduce.**
  Registry `1.12.3` ships `package.json` `version: "1.12.3"` (E1). The child
  `## Future cost` note and the `## Known pre-existing issues` bullet are kept
  as history, marked superseded — this package reads its own manifest for
  attribution, so nothing here ever depended on the value.

- **path-protection-records@1**

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/issue-148-no-deprecated-core-aliases.test.ts | P1 | 2027-01-02 | execute-phase | New regression guard for the re-scoped unit, written before the src/ migration lines landed: src/ binds no deprecated pi-provider-core alias from the core module (issue #148 re-scope, owner request 2027-01-02). No pre-existing assertion is touched, relaxed, deleted or skipped.
```

- **D-148-8 · 2027-01-02 · the pin moves to 1.12.3 and the consumed deprecated aliases migrate to their canonical twins (owner re-scope, supersedes D-148-2/D-148-6 as the current pin decision).**
  The owner re-scoped the unit via issue comment 8294789476: any implementation this
  package needs goes upstream through pi-provider-core, and this package stays
  catalog-only — so the deprecated vendor-named aliases are consumed differently
  than the wave measured. The migration is import-only against 1.12.3's canonical
  twins (identity-true values, compile-time verified by typecheck): NaN vanishes
  from the core-module binding set of `src/fetch-models.ts`, `src/images.ts`,
  `src/provider-factory.ts`, `src/index.ts` and `src/feedback-command.ts`, and
  the tests stop pinning the aliases (`issue-110`, `nan-images`,
  `nan-image-provider`, `context-overflow-classifier`, `issue-18`,
  `issue-139`, `fetch-models`). The repo-local helpers that share a name with a
  core deprecated alias stay: `parseNanCliVersion` (gpu/cli.ts — local regex
  parser, never a core import) and the `createNanCompatibleProvider` wrapper
  (provider-factory.ts — the NaN composition seam over the core's factory;
  it retains its name as this package's own API, its doc comment now names the
  core function it composes). A new regression guard
  (`test/issue-148-no-deprecated-core-aliases.test.ts`, path-protection row
  above) fails the suite the moment src/ re-binds a deprecated core alias.
  Gate at the branch head: bun test 1154/0/84 files ≈ 4.3 s, typecheck 132
  files clean, fmt clean.
