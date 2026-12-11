# EXTERNAL VERIFY — issue #90 (loader anchor-authoritative resolution)

Recorded 2026-12-11 by an external verification session (read-only protocol:
no commit, no push, no branch, no forge mutation; live tree untouched —
`git status` clean before and after; all scratch trees under `mktemp -d`,
removed after use; no live API call, no quota spent; `npm view` read-only
registry query).

Verdict scope: **full** (no prior `EXTERNAL VERIFY` block existed for this
unit). Target bound from the branch itself: `fix/90-loader-anchor-failure`,
head `9a09727`, base `origin/main` = `8b971ef` (merge-base, 3 commits ahead),
unit dir `docs/fix/issue-90-loader-anchor-failure/` with SPEC + decisions +
frozen ledgers. No corrections landed since the unit's own receipt, so this
is the first full verdict, run once.

```
EXTERNAL VERIFY — base: 8b971ef · head: 9a09727
Blockers: 0
Advisories: 3
  1. docs/fix/issue-90-loader-anchor-failure/SPEC.md:124 (O7 row) — the
     suite-budget gate (`bun test ≤ 5 s`, S11) is recorded `in-progress`,
     not `verified`: the #77 child-process case was SIGKILLed by Bun's 5 s
     per-test timeout at host load 18–28 on 6 cores, and it reproduces on
     the base archive. Verifier re-ran: full suite on head 858 pass /
     1 fail (22.10 s wall), the single failure being exactly that case at
     5.12 s; the same case passes in isolation (4.92 s) on the base scratch
     tree and is flaky in isolation on head (4.92 s pass, then one timeout)
     under load 16–26. Per §1, defects present at base and
     load-environment effects are advisories, not blockers — but this is an
     OPEN obligation, so the verdict cannot be VERIFIED.
  2. test/issue-94-typebox-declaration.test.ts:36-39 — the scratch-archive
     base tree (and only it) fails "the specifier resolves into this
     package's own dependency tree": `git archive` materializes the repo
     root without `node_modules` as a real directory, so `pkgRoot` = the
     scratch parent and `require.resolve("typebox")` escapes the tree.
     Verified to be the symlinked-deps scratch artifact, not a base-vs-head
     difference: the HEAD archive in an identical scratch reproduces the
     same failure, the test file is byte-identical between base and head
     (`git diff` on the path is empty), and the live tree passes. No
     action; recorded so the next scratch run does not misattribute it.
  3. src/pi-ai-loader.ts:223 — the no-anchor branch reaches
     `console.warn` in production via the default sink; under pi's TUI this
     prints to stderr. Deliberate per D-90-02 (the branch exists so the
     extension keeps loading on `bun -e`/compiled-binary entrypoints, and a
     warning is the documented contract), pre-#90 surfaces never warned at
     all — a new, intended, one-line diagnostic. Informational.
Sibling sweep: clean — every mention of the removed fallback survives only
  as history or as the new truth: AGENTS.md #8 bullet names the reverted
  pin and states the anchor-authoritative contract; CHANGELOG 1.9.3 entry
  states it; both READMEs (line 104) mirror it; test/decisions.md and the
  unit decisions.md record the reversal with path-protection records;
  module header and test header all state the same contract. No surface
  asserts the old "anchored → bare → createRequire ladder" as current
  behaviour (src/pi-ai-loader.ts:143 keeps the historical pre-#90 note in
  readImportMetaResolve's docstring — reworded, not asserting the ladder).
Completeness: S1–S10 resolved — S1 (apply) drives the whole unit;
  S2→C7/O7 (1.9.3 kept, npm latest 1.9.2 confirms unpublished);
  S3→C1/O1 (+P2 empty-result cause, P3 non-string); S4→C3/O3;
  S5→C4/O4 (`rg -c "createRequire\\(import\\.meta\\.url\\)"` → 1, at
  :264, the no-anchor return); S6→C2/O2 (+ test/decisions.md row +
  path-protection records + A1 recorded in SPEC);
  S7→C5/O5 (success control + no-factory typed error, both green);
  S8→C6/O6; S9→S2 (no-op, evidenced); S10 covered by O1/O2 both sides.
  S11 (suite ≤ 5 s) is the open half of O7 — advisory 1.
Spot check: bun test ./test/issue-8-pi-ai-instance.test.ts → 14 pass /
  0 fail / 51 expect() calls — matches the reported 14/0/51. Cross-checks
  all reproduced: RED-first corpus on the `8b971ef` scratch → 9 pass /
  5 fail with exactly the recorded failure set; O4 rg count → 1; C6 counts
  (#90 AGENTS.md 1, decisions 1, README 1/1, heading-parity exit 0, badges
  1.9.3); `bun -e` version → 1.9.3; `bun run typecheck` → exit 0;
  `npm view` → 1.9.2.
Verdict: NEEDS-DECISION (O7 / S11 — suite-budget gate unmeasurable on this
  host: a pre-existing, base-reproducing load flake holds the ≤ 5 s gate
  open; the code contract itself is fully verified)
```

Evidence run by the verifier (every command executed on this clone,
2026-12-11; defect base proved in `mktemp -d` scratch from `8b971ef` via
`git archive`, `node_modules` symlinked, scratch removed after use):

- Corpus on head: `bun test ./test/issue-8-pi-ai-instance.test.ts` → 14
  pass / 0 fail / 51 expect() calls, 371 ms.
- RED-first proven independently: the same corpus on the `8b971ef` scratch
  → 9 pass / 5 fail / 36 expect() calls, failing exactly: the u3
  stale-decoy end-to-end case (bound `STALE-0.85-DECOY` and returned
  normally — the silent stale bind), the anchored-rejection throw case,
  the empty-result case, and both no-anchor warning cases (`warnings=0`
  vs required 1). The anchored-success-silence and hostAnchorUrl pins pass
  at base, as they must. Matches the SPEC's Planning evidence and
  differential record byte for byte in shape.
- Verifier's own probes from the S# wording (beyond the shipped corpus):
  (a) anchor present + no `import.meta.resolve` in the runtime → typed
  error (the third D-90-01 failure mode, no shipped test covers it);
  (b) anchored resolve returning `undefined` → typed error; (c) no-anchor
  + successful resolve → exactly one warning naming the specifier;
  (d) anchor present + resolver throwing + a `fallback` that WOULD succeed
  → throw with the fallback never invoked (S5's "only in the no-anchor
  branch" holds even against a tempting fallback); (e) success control
  returns the anchored URL verbatim with zero warnings; (f)
  `hostAnchorUrl("sessiond.js")` → a `file:///tmp/...` URL (relative
  entrypoints resolve against cwd — consistent with `pathToFileURL`
  semantics, no defect).
- Node v26.13.0 parity for PE-005 / the module header's "Known bound":
  without `--experimental-import-meta-resolve` the resolver's parent
  argument is silently ignored (an anchor inside the project tree did not
  redirect a resolve launched from /tmp; `resolve.length === 2`); with the
  flag the same anchored call resolves into the project tree. The bound is
  measured, not assumed, and the module header documents it.
- Mutation-path audit: the diff touches no command, flag, hook or emitter
  — only the loader's control flow, its error type, tests and docs; all
  executed validators are pre-existing and read-only. `git status` clean
  before and after the whole run.
- Gates: `bun run typecheck` → exit 0. Full `bun test` on head → 858
  pass / 1 fail (22.10 s wall; the failure is the pre-existing #77
  child-process case at 5.12 s under load ~25, reproduced on the base
  scratch tree where it timed out at 5.08 s while passing in isolation at
  4.92 s). Two full-suite runs on head both show exactly this single
  failure; user time 3.9 s is inside the suite's own budget, so the
  timeout is scheduler starvation on a 6-core host at load 16–28, not a
  change-caused regression — advisory 1, and the reason the verdict is
  not VERIFIED.
- Docs validators (O6): `rg -c "#90" AGENTS.md` → 1 (the #8 bullet,
  dated 2026-12-11 with the reversal reason); `rg -c
  "issue-90-loader-anchor-failure" test/decisions.md` → 1; `rg -c
  "issues/90" README.md README.es.md` → 1/1 (line 104 in each);
  heading-parity diff → exit 0; both README badges read `version-1.9.3`.
  The CHANGELOG 1.9.3 entry exists under the already-open `[1.9.3]`
  section — correct for S2's "ships inside the unpublished 1.9.3".

Verdict is NEEDS-DECISION with zero code blockers: every S# whose
validator could run here ran green, the base-vs-head differential is
exactly the three asked-for behaviour changes, and no sibling surface
contradicts the new contract. The single open item is O7's suite-budget
gate (S11), which this host cannot measure honestly right now — the owner
decides whether to accept the environment disclosure (as the prior #77
unit already recorded the same flake class), re-measure on a quieter
host, or re-baseline the budget. Corrections and that decision belong to
the owner / `/aw-local-apply`; this session changes nothing.

---
↳ triaged 2026-12-11 (correction batch 2, owner `Arregla 1, 2 y 4, ignora 4`):
  advisory 1 fixed — the O8 timeout correction plus a quiet-window measurement
  close O7/S11 (best of 6 runs 2.99–3.40 s at load ≤ 1.5, 859 pass / 0 fail;
  O7 → `verified`, evidence in both the #90 and #77 SPECs); advisory 2 fixed —
  the #94 installed-tree tests now guard on `node_modules/typebox` being a
  real, in-tree copy (realpath check), so archive/symlinked scratch trees skip
  them visibly instead of failing (O11); advisory 3 stands as documented
  design (D-90-02), no action; the concurrent-revert incident got the
  `AGENTS.md` `## Concurrent sessions on one checkout` rule (O12).
↳ re-triaged 2026-12-11 (owner S6: `Quería decir, arregla 1, 2 y 3. Ignora el
  error 4`): advisory 3 fixed — the anchor-absent notice's default sink moved
  from `console.warn` to `console.log` (stdout, never stderr; the S4
  never-silent contract and the injected seam are untouched, 14/14 corpus,
  live probe confirms stderr empty). The O12 AGENTS.md concurrent-session
  rule shipped under the misread A3 was reverted; finding 4 stays ignored by
  owner decision, its incident record remains as history.
