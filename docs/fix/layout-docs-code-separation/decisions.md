# Decisions — `docs/` is documentation, code lives in `bench/`

Owner instruction (2026-12-09): *"Nada de código debe vivir en `docs` pues es
documentación"* — and *"Arreglalo"* after the review of merge `22258ba` found the
performance skill instructing a `bun` command whose file was not in the clone.

## Path protection records

`test/repo-layout.test.ts` is a new protected path (`**/*.test.*`). It was
written against the pre-fix tree and fails there (3 fail / 1 pass), which is the
RED receipt:

```text
path-protection-records@1
kind | paths | phase | date | authority | justification
justification | test/repo-layout.test.ts | P1 | 2026-12-09 | execute-phase | Two layout rules were broken in this tree: nine runnable files lived under the gitignored `docs/` (four of them committed through `git add -f`), and `AGENTS.md` named `bun docs/fix/issue-64-per-turn-serialization/bench-issue64.ts`, a file that exists on one workstation only. The suite pins the rule instead of restating it: no runnable file under `docs/`, every `bun <path>` command in `AGENTS.md`/`README*`/`.pi/skills` resolves, `bench/` is not shipped, and no harness is an orphan.
approval | test/repo-layout.test.ts | P1 | 2026-12-09 | human-owner | The owner's instruction in this session ("Nada de código debe vivir en `docs`" + "Arreglalo") is the authority for both the rule and its mechanical guard; the review finding it fixes is recorded in the session log.
```

Justification rows for the paths this change touches outside `test/`:

```text
justification | AGENTS.md | P2 | 2026-12-09 | execute-phase | states the layout rule (`docs/` documents, `src//scripts//test//bench/` run) and repoints the four harness citations at `bench/`
justification | .pi/skills/performance-patterns/SKILL.md | P2 | 2026-12-09 | execute-phase | its "Measuring here" block named four harnesses under the gitignored `docs/`; it now names the `bench/` paths that exist in a clone
justification | .pi/skills/performance-patterns/references/PATTERNS.md | P2 | 2026-12-09 | execute-phase | same citations, plus the re-run of the issue #64 harness on this head (20.6 → 5.2 ms, RSS 8.93 → 2.56 MB)
justification | .pi/skills/typescript-patterns/SKILL.md | P2 | 2026-12-09 | execute-phase | the "`as any` — none in the tree" claim is scoped to `src/` and `scripts/`, the tree now carries one documented `bench/` boundary cast
justification | bench/** | P1 | 2026-12-09 | execute-phase | the harnesses moved out of `docs/`, with portable tree resolution instead of one workstation's absolute path
justification | docs/fix/issue-68-shared-helpers/SPEC.md, docs/fix/issue-69-sanitizer-single-pass/SPEC.md, docs/fix/issue-69-sanitizer-single-pass/decisions.md, docs/fix/issue-70-skills-perf-ts/SPEC.md | P2 | 2026-12-09 | execute-phase | the unit ledgers cite the harness paths as validators; a stale path is a command that cannot run
```

## D-LAYOUT-01 — why `bench/` and not `docs/fix/<unit>/`

`docs/*` is gitignored, so a harness kept there is either untracked (invisible to
every clone, which is how `bench-issue64.ts` was missing) or a force-added
exception that the ignore rule exists to prevent. `bench/<unit>/` gives the same
per-unit grouping with three properties `docs/` cannot: it is tracked without an
escape hatch, it is typechecked by `bun run typecheck` like the rest of the tree,
and it is outside `package.json` `files`, so no harness reaches a user install.

## D-LAYOUT-02 — the harnesses became real code, so they had to compile

Moving them under the compiler exposed ten type errors that the `docs/` exclusion
had hidden (`never` property access on a self-referencing fixture, indexed reads
under `noUncheckedIndexedAccess`, two signatures that accepted `undefined`).
They are fixed by typing the fixtures, not by re-excluding the directory: a
harness that stops compiling is a receipt nobody can re-run, and the point of the
move is that a benchmark stays executable.

## D-LAYOUT-03 — the harnesses take no required arguments

The sanitizer pair compared two modules passed on the command line, which is how
the old usage line became a wall of two paths. They now default to this tree's
shipped module and the sibling candidate, so the bare `bun
bench/issue-69-sanitizer-single-pass/bench.ts` reproduces the unit's comparison;
the same two positional arguments still override it. `diff-probe.ts` for issue
#68 resolves `TREE` to this repository when the variable is unset, and the issue
#63 breaker harness resolves `CHANGE` the same way, so no committed harness
depends on one workstation's absolute path.

## D-LAYOUT-04 — one CHANGELOG bullet inside the still-unpublished `1.8.3`, no bump

The harnesses ship nothing: `package.json` `files` lists `src/`, `scripts/`, the
READMEs, `AGENTS.md`, `CONTRIBUTING.md` and `LICENSE` — not `bench/`, not
`test/`. The Development section of both READMEs *is* shipped, though, so the
change is documented: one bullet under the existing `[1.8.3]` `### Changed`
section, next to the performance entries it belongs with. No version bump —
npm serves `1.8.2`, so `1.8.3` is unpublished, and the owner's recorded
instruction for this window (issues #63, #65, #77: "este issue forma parte de la
versión 1.8.3") is that work rides in it instead of cutting a new marker. Both
badges stay `1.8.3`. An intermediate cut of this change had no CHANGELOG row at
all and one tried `1.8.4`; both were wrong for the same reason, in opposite
directions.

## D-LAYOUT-05 — one honest re-run replaces a nine-times-stale timing

The issue #64 harness had never been runnable from a clone (it imported
`./src/...`, which resolves next to the file). After the move it runs, and on
this head it reports 5.2 ms/turn where the skill quoted 46.9 ms. The base tree
was measured the same way to check the harness, not the number: `96da5f7^`
answers 20.6 ms against the head's 5.2 ms with the RSS figures replicating
(8.93 → 2.56 MB vs the recorded 9.63 → 2.00 MB). The skill keeps the issue's
snapshot in the table — that is what #64 measured — and carries this re-run with
its date, engine and host load beside it.
