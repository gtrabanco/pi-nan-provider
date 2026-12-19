# Unit — release auto version mode (owner request, 2026-12-19)

## Decisions

- D1: `--auto` infers MAJOR.MINOR.PATCH from the pending fragments' types:
  any `breaking` → MAJOR (+1, MINOR.PATCH = 0); else any `feature` → MINOR
  (+1, PATCH = 0); else PATCH (+0.0.1, the package's own cadence). Zero
  fragments falls back to PATCH (the CLI's empty-PATCH guard still refuses,
  unchanged). Explicit modes keep AGENTS.md precedence — forced > pi-align >
  breaking > auto — so `--auto` never overrides a human decision.
- D2: type union is closed (scripting layer); the `feature` type already
  existed in `CHANGESET_TYPES` but no bump ever read it — `--auto` gives it
  its standard semver meaning.

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/release-changesets.test.ts | P1 | 2026-12-19 | execute-phase | New cases inside the existing `version decision` describe for decideVersion({ auto, fragments }): PATCH inference from non-feature types, feature→MINOR, breaking→MAJOR (and breaking wins over feature), zero-fragment PATCH fallback, explicit-mode precedence over auto. New cases only; no pre-existing assertion touched, relaxed, deleted or skipped.
```
