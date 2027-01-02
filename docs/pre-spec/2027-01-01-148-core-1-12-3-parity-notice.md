# Pre-spec — 148 pi-provider-core 1.12.3 parity notice (+ duplicate 147)

```text
pre-spec@1
checklist:
- [x] Risk tier probe (`runner ceremony tier classify`): standard (pre-spec
  probe run; the tier re-verdicts on the unit's own paths once the lane opens).
- [x] Provenance search performed before any verdict (owner answer arrives in
  the unit folder — ELICITATION.md order):
  - `gh issue view 148` body (0 comments) and `gh issue view 147` body
    (0 comments) — #147's body is byte-similar to closed #145 (the same
    published-1.12.2 bullets); #147 carries three extra "Fixed" bullets and
    #148 four; the poster-housekeeping gaps (no delivered fragments cited, no
    `Added` row in #148, the "Verification block missing" placeholder) repeat.
  - npm registry (measured 2027-01-01T23:30–23:47Z): versions
    [0.0.0-stage, 1.11.0, 1.12.0, 1.12.1, 1.12.2, 1.12.3]; dist-tags
    `latest=1.12.3`; `time": 1.12.2 = 2026-12-30T18:33:30.037Z, 1.12.3 =
    2027-01-01T23:25:56.294Z.
  - `npm pack` 1.12.2 + 1.12.3 side-by-side (read-only /tmp scratch):
    package.json identical except the version (both stamp "1.12.2" in the
    published 1.12.3 — a publish-tooling quirk noted in the unit doc);
    exports map unchanged; peer floors unchanged (`@earendil-works/pi-ai`
    / `pi-coding-agent` ^1.11.0); the dist trees are identical except ADDED
    hashed-chunk files and three new `dist/core/*.d.ts` declarations
    (`host-loader-registration`, `package-version`, `profile-config`); zero
    renamed or removed files, zero same-name modifications (byte compare
    clean), 456 → 456 export names in the two consumed barrels
    (`dist/index.js`, `dist/core/index.js`) with nothing added or removed.
  - Runtime canary over the freshly packed 1.12.3 `dist/core/index.js` +
    root `dist/index.js`: `loadProfileConfig`, `parseProfileConfig`,
    `PROFILE_CONFIG_FILE`, `PROFILE_CONFIG_FILE` const alias,
    `resolveRecommendedDefaultModel`, `DEFAULT_MODEL_AUTO`,
    `reportedPackageVersion`, `registerHostPackages` — all `undefined` at
    runtime. CoreProfile itself is type-only.
    > **Superseded 2027-01-02 (leg 1, unit doc `## Log` E1–E3):** this canary
    > and the "zero same-name modifications / 456 → 456" line above do not
    > reproduce. Re-measured: the barrels grow 456 → 469 export names (13 live
    > additions, zero removals), `dist/core/index.js` and its twins are
    > modified in place, and the registry `1.12.3` tarball stamps
    > `version: "1.12.3"` correctly. The verdict is unchanged — every legacy
    > name this repo imports stays exported and identity-true (`===`) to its
    > canonical twin — but the reasoning rests on the unit doc's E-rows, not
    > on the lines above.
  - Repo probes: `src/` imports the `pi-provider-core` root barrel only
    (twenty files; zero paths import `pi-provider-core/pi`
    `rg -n "pi-provider-core/pi" src/` → none); the attribution seam
    `src/nan-attribution.ts` stamps the vendor value (test
    `test/attribution.test.ts` line 124 pins the floor
    `gtrabanco/pi-nan-provider@<package version>`); no
    `CoreProfile.packageVersion` consumer; no `registerHostPackages` usage;
    README EN/ES mirrors carry no core version-claims of the kind this wave
    touches.
- [x] Tool choice re-made: bun before node, rg before grep (web content read
  via the browser fetch tools).
- [x] Every claim carries its source (the probes above; no invented values).
- [x] One open question at most (see handbook).
- [x] questions: none — the two recorded advisories are decisions the issue's
  own verdict, not the checklist, owns; no question the owner could answer
  changes behaviour this turn.
```

## What arrived

| Carrier                                  | Posted               | Wave                                                                      |
| ---------------------------------------- | -------------------- | ------------------------------------------------------------------------- |
| issue #145 (parity-monitor, no comments) | 2027-01-01T20:02Z    | 1.12.2 — closed as no-op (`passive` readback, PR #146 merged 20:40Z)      |
| issue #147 (parity-monitor, no comments) | 2027-01-01T20:37:36Z | 1.12.2 — the poster's re-post of the same wave, byte-similar body to #145 |
| issue #148 (parity-monitor, no comments) | 2027-01-01T23:24:07Z | 1.12.3 — published today at 23:25:56Z; the live fix wave                  |

#147's own bullets:

1. the eight-#41 contract deviations (the four vendor repair modules delete
   themselves), 2. the mid-convo lazy stream `result()` fix (#40), 3. the
   omitted fetch-models barrel exports (#43). Each of these is step 1 of the
   "What changed for you", delivered for the identical 1.12.2 notice (#140,
   closed as a no-op before the poster posted #145), and unit 138's
   P5 adopts them (`docs/features/138-pi-provider-core-import-sweep/SPEC.md`
   rows r15/r18/r19 + E36). The extra triplet (#51 + #49 + #52) is for the
   1.12.3 tier: "clean Pi installs so published provider plugins on the core
   load, list models and handle stored credentials, host versions and chat
   turns without host packages in the plugin tree. The `./pi` entry now needs
   Pi at load time, and provider plugins must import it." — a live runtime
   surface the repo has no `src/` line for (one `d.ts` proof of applicability,
   zero runtime consumers yesterday; the `dist/core/index.js` bundle is
   byte-identical between both tarballs).

## Verdict chain

- #147 walks the #145 route: close as a duplicate of the identical no-op wave.
  The only deliverable #147 adds is the "clean Pi install" consumer bullet
  (#51), which lands with the 1.12.3 fix unit the poster's own release names.
- #148 opens the lane's tracked fix unit (`docs/fix/148-pi-provider-core-1-12-3/`),
  the adoption checklist runs there, `Closes #148` ships the info.
- The 1.12.3 `Fixed` block of the dup wave is closed #145's own record, and
  the `./pi` bullet is the new wave only. The `Added` block the poster's
  surface in #147 carries the #42 decider bullet which the repo already
  adopted (PR #142). Nothing else delivered in either wave reaches `src/`.

A `ceremony tier classify` instance would answer `standard` for the fix unit
(shape "fix, standard scope" — the host files in `docs/fix/` are not
`passive`-only: the classifier gate re-probes on the unit's own paths). The
lane reads `docs/fix/<n>-<topic>` for the fix unit's 1.12.3 tier; the #145
`docs/passive/` route stays available if the tier or the owner finds the wave
inert.

## Next steps

1. **#147 first** — close it as the byte-undeliverable duplicate (#147's
   `Closes` precedent on #145; the poster's dedup vs CLOSED carried the whole
   response; the timestamp-gap close-check inside the #145 passive record).
2. **Then the fix unit** `docs/fix/148-pi-provider-core-1-12-3/` — the lane's
   `--fix 148` order; the adoption checklist carries the story (`Closes #148`).
3. The unit doc will land one way (named design becomes the fix unit's tier,
   the passive folder stays the `docs/passive/` readback) — the relay seam's
   own decision (relays/never) runs inside the unit doc's turn, per turn
   contract.
4. The 1.12.3 `package.json` "1.12.2" version-stamp quirk, `#51`'s clean-pi
   `./pi` bullet, and the no-`Added`-row gap ride the unit doc's
   `## Log` advisories (nothing to do per the checklist).
