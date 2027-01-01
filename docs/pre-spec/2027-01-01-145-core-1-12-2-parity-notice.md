# Pre-spec — 145 pi-provider-core 1.12.2 parity notice

```text
pre-spec@1
checklist:
- [x] Risk tier probe (runner ceremony tier classify): passive — unit doc paths only (no executable effect) → no fix unit; readback in docs/passive/. Recorded before any verdict (spec-requirement@1 provenance: the verdict block cited verbatim in `docs/passive/2027-01-01-145-core-1-12-2-already-consumed.md`).
- [x] Provenance (DEC-1, DEC-2, DEC-3 in the pasSive folder's own record because this unit's carrier is `docs/passive/`, not `docs/fix/`): search performed before writing:
  - `gh issue view 145` body + comments (0 comments) → the notice itself, verbatim.
  - `docs/features/138-pi-provider-core-import-sweep/SPEC.md` P5 (1.12.2 adoption, 2026-12-30) rows r15/r18/r19 + E36 — the published-1.12.2 bullets' adoption record.
  - `docs/features/136-pi-provider-core-adoption/SPEC.md` S1 — the adoption decision itself.
  - core repo `gh api`: compare v1.12.1...v1.12.2 (10 commits), delivered/.changesets/1.12.2 tree (4 fragments), the three post-tag commits cf1d97da(#52)/40b288a5(#51)/0ea89619(#49).
  - `npm view pi-provider-core` dist-tags + time — latest stays 1.12.2 (2026-12-30T18:33:30Z), no newer release as of 2027-01-01.
  - parity-poster.ts/parity-notice.ts @v1.12.2 + @main — dedup key is the core version; delivered-fragment collector reads only `.changesets/delivered/<version>/`.
- [x] Tool choice re-made this turn: bun before node (`bun test`, `bun -e`, `bunx -y @gtrabanco/agentic-workflow@5.1.0-canary.20261230.1`), rg before grep; availability verified (`agentic_workflow_status` / setup-env --check earlier in the pi-web session lifecycle).
- [x] Claims cite sources: every statement in the readback carries its evidence (issue body, git/log lines, api-facts, verbose corpus above) except open question OQ-1 (verdict-routed).
- [x] One open question at most: OQ-1 — is the missing verification block detail (a textual draft, not a real gate) worth a notice comment to the owner? See below.
- [x] questions: none — OQ-1 is record-only, no decision is available from this lane; it rides the passive record for the owner to see alongside the close-up next steps
```

## What arrived

Issue [#145](https://github.com/gtrabanco/pi-nan-provider/issues/145) (parity-monitor, posted 2027-01-01T20:02Z) — the pi-provider-core 1.12.2 release notice for this repo, dedup marker `1.12.2:pi coding-agent`.

## Verdict chain (cited, not re-derived)

Published 1.12.2 already landed here **before** the notice was posted:

| Core 1.12.2 delivered fragment                                                                       | This repo's landing                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fix-41 — the eight #41 contract deviations land and the four vendor repair modules delete themselves | unit 138 P5 (1.12.2 adoption, 2026-12-30): `nan-sanitizer.ts`/`nan-sidecar.ts` deleted, attribution repair dissolved, sync-sidecar seam retired, composer + mid-convo `result()` confirmed (E36) — PR #141 merged 2026-12-31 06:47Z closes #138 and #140 |
| 68e24020 (issue #40) — mid-convo lazy stream exposes `result()`                                      | same P5: `src/mid-convo-system.ts` 315→86, seam over the core guard (D-138-12)                                                                                                                                                                           |
| dfa4a8b6 (issue #43) — the 19 declared `fetch-models` exports reach the barrel                       | same P5 r15: `src/fetch-models.ts` 1294→331                                                                                                                                                                                                              |
| 4434131a (feature, issue #42) — System One decider primitive + hooks                                 | #142 (merged 2026-12-31 21:52Z) registered the NaN classifier through the core                                                                                                                                                                           |

The notice's **three extra bullets** (clean Pi installs + `./pi` load-time Pi requirement; `CoreProfile.packageVersion` for the X-Pi-Provider header; provider-agnostic canonical names with deprecated aliases) are core fixes **#51, #49 and #52**, PRs #50/#53/#54 merged on the core's main **after** the v1.12.2 tag: none is in 1.12.2, none in the `delivered/1.12.2/` archive, the core's main `package.json` still reads 1.12.1 and **no 1.12.3 (or any newer) release is published on npm as of 2027-01-01T20:19Z**. They are tomorrow's release, not this one.

## Next steps (recorded, not executed — passive units execute nothing)

1. The core ends up publishing 1.12.3 (or a later minor) → the monitor's next wave posts a **new** notice with a `1.12.3` dedup marker (the poster lists open `parity-monitor` issues and updates the marker carrier — since #145 carries `1.12.2`, a 1.12.3-wave opens a fresh issue; #145 itself is then closable by a `Closes`-precedent unit like this one).
2. When that next release lands, re-check this repo's consumption in the same order: the adoption checklist's four bullets (verification block re-run; no direct bump — `dependencies: pi-provider-core 1.12.2` already here; gate green with `src/` untouched; changeset only if the released surface changes).
3. Nothing to comment on the notice's `check-latest --report` placeholder: the publishing repo does not ship that script (`rg -n "check-latest" scripts/ .github/` → no match, this clone's probe), so the block stays missing — the empty section is a poster-side gap, not something this repo can fix.
4. The three future bullets do NOT demand an early `import "pi-provider-core/pi"` switch here: this package's entry `src/index.ts` already imports the core's root barrel only, and the `./pi` entry's cleanliness was verified live from a fresh `node_modules` snapshot (root barrel loads without host packages today — the fix targets consumers of `pi-provider-core/pi`, which this repo does not consume).
5. If the owner wants one continuous record instead of a new issue per wave: the tracking-issue route lives on the core side (`universalize` items open tracking issues there), not here.
