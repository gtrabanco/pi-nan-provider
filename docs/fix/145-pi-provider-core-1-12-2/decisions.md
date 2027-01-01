# 145-pi-provider-core-1-12-2 — decisions

Append-only ledger. One block per decision, each citing its evidence source.

- **D-145-1 · 2027-01-01 · disposition = close as no-op (passive).**
  The notice's published-1.12.2 bullets were consumed _before_ the notice was
  posted: unit 138's P5 adopted `pi-provider-core` 1.12.2 on 2026-12-30 (rows
  r15/r18/r19 of the sweep table, E36 probes) and PR #141 (merged
  2026-12-31T06:47Z) closed both #138 and the identical notice issue #140; the
  System One decider bullet landed via PR #142 the same day. The adoption
  checklist therefore has zero open items: deps already pin 1.12.2
  (`package.json` `dependencies.pi-provider-core`), `src/` is already the
  vendor layer over it, and the gate is green at HEAD `6be7e1c`. Evidence:
  issue #140 timeline (closed by commit `e561e01`), docs/features/138
  SPEC.md P5/E36, npm `dist-tags.latest=1.12.2`.
- **D-145-2 · 2027-01-01 · evidence sources = core's delivered-fragment archive + ≥3 probes.**
  The three extra bullets in the notice (clean-install `./pi` load-time
  requirement, `CoreProfile.packageVersion`, provider-agnostic canonical
  names) are core fixes #51/#49/#52 — commits `40b288a5`, `0ea89619`,
  `cf1d97da` merged on the core's main **after** the v1.12.2 tag; none is in
  1.12.2, none in `.changesets/delivered/1.12.2/` (which carries exactly
  fix-41, 68e24020, dfa4a8b6, 4434131a), none on any npm dist-tag. Measured
  (gh api on gtrabanco/pi-provider-core, 2027-01-01): main `package.json`
  still `1.12.1`; next published version will carry them.
- **D-145-3 · 2027-01-01 · the round-trip contract stays unopened; this repo consumes the release, not the notice body.**
  The body's `check-latest --report` block is missing and this repo ships no
  `check-latest` script (`rg -n "check-latest" scripts/ .github/` → nothing);
  the block is the poster's own gap and no item of this lane can fill it.
  Equally, the re-notice mechanics are the poster's: it searches open
  `parity-monitor` issues for the body's dedup marker
  (`parity-notice.ts` @v1.12.2 + @main, `noticeMarker`),
  so closing #145 does not suppress future notices — a 1.12.3 wave posts a
  new issue carrying its own `1.12.3` marker. Nothing here edits the issue
  body that the poster keys on.
