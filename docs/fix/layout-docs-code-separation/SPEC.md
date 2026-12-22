# Layout — `docs/` is documentation, code lives in `bench/`

Owner instruction, 2026-12-09. Follows the review of merge `22258ba`, which found
the performance skill naming `bun docs/fix/issue-64-per-turn-serialization/bench-issue64.ts`:
a file that exists on one workstation only, because `docs/*` is gitignored and
that harness was never committed.

## Objective

Take every runnable file out of `docs/`, put the harnesses in a tracked code
directory (`bench/<unit>/`) where the compiler and the gates reach them, and pin
both rules structurally so the tree cannot drift back.

## Why

- `docs/*` is gitignored. A committed harness there needs `git add -f`, and an
  uncommitted one is a command no clone can run — which is exactly how a skill
  shipped with a broken instruction.
- Documentation that names a command must name a command that exists. That is a
  property a test can check, and it was not checked.
- Nothing of this ships: `package.json` `files` covers `src/`, `scripts/`, the
  READMEs, `AGENTS.md`, `CONTRIBUTING.md` and `LICENSE`.

## User outcome

A contributor (or an agent) cloning this repository can run every harness the
guidance names, from the repository root, with no arguments and no missing file.
A user installing the npm package sees no change at all.

## What moved

| before                                                                                                     | after                                                           |
| :--------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts` (untracked)                                    | `bench/issue-64-per-turn-serialization/bench.ts`                |
| `docs/fix/issue-68-shared-helpers/diff-probe.ts`                                                           | `bench/issue-68-shared-helpers/diff-probe.ts`                   |
| `docs/fix/issue-69-sanitizer-single-pass/bench.ts`                                                         | `bench/issue-69-sanitizer-single-pass/bench.ts`                 |
| `docs/fix/issue-69-sanitizer-single-pass/diff-probe.ts`                                                    | `bench/issue-69-sanitizer-single-pass/diff-probe.ts`            |
| `docs/fix/issue-69-sanitizer-single-pass/single-pass-candidate.ts`                                         | `bench/issue-69-sanitizer-single-pass/single-pass-candidate.ts` |
| `docs/fix/issue-70-skills-perf-ts/probe.ts`                                                                | `bench/issue-70-skills-perf-ts/probe.ts`                        |
| `docs/fix/63-reasoning-only-circuit-breaker/{diff-guard,diff-guard-compare,wording-probe}.mjs` (untracked) | `bench/issue-63-reasoning-only-circuit-breaker/` (same names)   |

Each harness lost its workstation-specific residue while moving: the issue #64
bench imported `./src/...` (resolving next to the file, so it never ran where it
sat) and now imports `../../src/...`; the issue #63 breaker harness hardcoded
`/home/agent/projects/pi-nan-provider` and the issue #70 probe hardcoded a
`/home/agent/...` fallback, both now resolved from the file's own location; the
sanitizer bench/probe take no required arguments (defaults: this tree's shipped
module and its sibling candidate).

## Acceptance criteria

| id  | criterion                                                                                                 | check                                                                                                                                                                                                                                                                                                                                                                                                                        |
| :-- | :-------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | No runnable file under `docs/`                                                                            | `test/repo-layout.test.ts` "docs/ carries documentation only" exits 0                                                                                                                                                                                                                                                                                                                                                        |
| C2  | Every `bun <path>` command named in `AGENTS.md`, `README.md`, `README.es.md` and `.pi/skills/**` resolves | the suite's second case exits 0                                                                                                                                                                                                                                                                                                                                                                                              |
| C3  | `bench/` is tracked, typechecked and not shipped                                                          | `bun run typecheck` exits 0; the suite's third case exits 0                                                                                                                                                                                                                                                                                                                                                                  |
| C4  | No orphan harness: every file under `bench/` is named by the guidance                                     | the suite's fourth case exits 0                                                                                                                                                                                                                                                                                                                                                                                              |
| C5  | Each harness still runs                                                                                   | `bench/issue-70-skills-perf-ts/probe.ts` prints both skills, `diagnostics: []`, screen `PASS`; `bench/issue-69-sanitizer-single-pass/diff-probe.ts` prints `identical across 4152 cases`; `bench/issue-69-sanitizer-single-pass/bench.ts --rounds 2` prints both medians; `bench/issue-68-shared-helpers/diff-probe.ts` writes the same 16,013-byte blob; `bench/issue-64-per-turn-serialization/bench.ts` prints both turns |
| C6  | No gate regresses                                                                                         | `bun test` and `bun run typecheck` exit 0                                                                                                                                                                                                                                                                                                                                                                                    |

## Impact

- `test/repo-layout.test.ts` is new (4 cases); no existing expectation changes.
- `docs/` loses nine runnable files, gains none; `bench/` gains eleven files.
- `package.json` `files` is untouched, but both READMEs gain a Development line,
  so the change carries one `### Changed` bullet in the existing `[1.8.3]`
  section and no version bump (decisions `D-LAYOUT-04`).

## Non-goals

- Not restructuring `docs/` further, and not moving the unit ledgers (they are
  documentation and stay).
- Not adding the harnesses to `bun test`: they are long-running measurements, and
  the suite has a 5 s budget.
- Not publishing anything: no `files` entry, no `pi.skills` manifest.

## Evidence

| date       | work        | proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | checks |
| :--------- | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| 2026-12-09 | RED receipt | the new suite on a pristine `git archive HEAD` copy → 3 fail / 1 pass: `docs/` carried nine runnable files, the guidance named `docs/fix/issue-64-per-turn-serialization/bench-issue64.ts` (absent from the archive), and `bench/` did not exist                                                                                                                                                                                                                                                                                    | ok     |
| 2026-12-09 | C5 probes   | `bun bench/issue-70-skills-perf-ts/probe.ts` → `typescript-patterns`, `performance-patterns`, `diagnostics: []`, screen `verdict: PASS`; `bun bench/issue-69-sanitizer-single-pass/diff-probe.ts` → `identical across 4152 cases (38 curated × 4 option sets + 4000 fuzz)`; `bench.ts --rounds 2` → tool-turn/tool-dense/array-heavy medians; `bench/issue-68-shared-helpers/diff-probe.ts` → 16,013 bytes (the figure the issue #68 entry records); `bench/issue-64-per-turn-serialization/bench.ts` → 5.23 ms and 3.02 ms medians | ok     |
| 2026-12-09 | C6 gates    | `bun test` and `bun run typecheck` exit 0 (see the session entry for the counts)                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ok     |

## Next

Owner review of the diff. No issue number: the instruction is the authority and
the record is `decisions.md` plus the session log.
